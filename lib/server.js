// HTTP layer: sessions, accounts, files and one locked transaction per change.
import { randomBytes, scrypt as _scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { db } from './db.js';
import { Fail, STAFF, initial, now, delegates } from './core.js';
import * as delegate from './delegate.js';
import * as admin from './admin.js';

const scrypt = promisify(_scrypt);
const sha = v => createHash('sha256').update(v).digest('hex');
const COOKIE = 'g27';

async function hash(password) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await scrypt(password, salt, 64)).toString('hex')}`;
}
async function verify(password, stored) {
  const [salt, key] = stored.split(':');
  return timingSafeEqual(Buffer.from(key, 'hex'), await scrypt(password, Buffer.from(salt, 'hex'), 64));
}

// The state is only fetched again when its version moved, which keeps database traffic tiny.
let cache = { version: 0, json: '' };

async function load(q, lock) {
  const head = () => q(`select version from doc where id=1${lock ? ' for update' : ''}`);
  let rows = await head();
  if (!rows.length) {
    await q('insert into doc(id, version, data) values(1, 1, $1) on conflict do nothing', [JSON.stringify(initial())]);
    rows = await head();
  }
  let version = Number(rows[0].version);
  if (version !== cache.version) {
    const [row] = await q('select version, data from doc where id=1');
    version = Number(row.version);
    cache = { version, json: JSON.stringify(row.data) };
  }
  return { version, s: JSON.parse(cache.json) };
}

/** Read the state, change it, save it. Concurrent changes wait their turn. */
async function change(fn) {
  const d = await db();
  return d.tx(async q => {
    const { version, s } = await load(q, true);
    const out = await fn(s, q);
    await q('update doc set version=$1, data=$2 where id=1', [version + 1, JSON.stringify(s)]);
    return out;
  });
}

const cookie = (value, age) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${process.env.VERCEL ? '; Secure' : ''}`;

async function startSession(q, res, id) {
  const token = randomBytes(32).toString('hex');
  await q(`insert into sessions(token_hash, account_id, exp) values($1, $2, now() + interval '12 days')`, [sha(token), id]);
  res.setHeader('set-cookie', cookie(token, 12 * 86400));
}

const tokenOf = req => (req.headers.cookie || '').split(/;\s*/).map(c => c.split('=')).find(c => c[0] === COOKIE)?.[1];

async function who(req) {
  const token = tokenOf(req);
  if (!token) return null;
  const d = await db();
  const rows = await d.query('select account_id from sessions where token_hash=$1 and exp > now()', [sha(token)]);
  return rows[0]?.account_id ?? null;
}

async function limit(key, max) {
  const d = await db();
  await d.query(`delete from attempts where at < now() - interval '15 minutes'`);
  const [{ n }] = await d.query('select count(*)::int as n from attempts where key=$1', [key]);
  if (n >= max) throw new Fail('Too many tries. Wait 15 minutes and try again.', 429);
  await d.query('insert into attempts(key) values($1)', [key]);
}

const email = v => {
  const e = String(v || '').trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(e) || e.length > 120) throw new Fail('Write a valid email.');
  return e;
};
const password = v => {
  if (typeof v !== 'string' || v.length < 8 || v.length > 200) throw new Fail('Use a password of 8 characters or more.');
  return v;
};
const personName = v => {
  const n = String(v || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!n) throw new Fail('Write your name.');
  return n;
};

async function createAccount(s, q, mail, pass) {
  const rows = await q('insert into accounts(email, pass) values($1, $2) on conflict (email) do nothing returning id', [mail, await hash(pass)]);
  if (!rows.length) throw new Fail('This email already has an account.');
  return rows[0].id;
}

async function storeFile(q, owner, dataUrl, staffOnly) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Fail('Choose a picture (JPG, PNG or WebP).');
  const data = Buffer.from(m[2], 'base64');
  if (data.length > 700_000) throw new Fail('That picture is too large.');
  const id = randomBytes(16).toString('hex');
  await q('insert into files(id, owner, staff_only, mime, data) values($1, $2, $3, $4, $5)', [id, owner, staffOnly, m[1], data]);
  return id;
}

// ---- public actions (no session) --------------------------------------
const PUBLIC = {
  async signup(req, res, a) {
    await limit(`signup:${ip(req)}`, 150); // a whole conference can share one Wi-Fi address
    const mail = email(a.email), pass = password(a.password), name = personName(a.name);
    const type = a.type === 'MM' ? 'MM' : 'New Member';
    await change(async (s, q) => {
      if (Object.values(s.users).length > 400) throw new Fail('Sign up is full. Ask the OC team.');
      const id = await createAccount(s, q, mail, pass);
      s.users[id] = { id, name, email: mail, role: 'delegate', type, fn: type === 'MM' ? String(a.fn || '').trim().slice(0, 40) : '', status: 'pending', photo: '' };
      await startSession(q, res, id);
    });
  },

  async signin(req, res, a) {
    const mail = email(a.email);
    await limit(`signin:${mail}`, 10);
    const d = await db();
    const [acc] = await d.query('select id, pass from accounts where email=$1', [mail]);
    if (!acc || !(await verify(String(a.password || ''), acc.pass))) throw new Fail('Wrong email or password.', 401);
    await d.query('delete from attempts where key=$1', [`signin:${mail}`]);
    await startSession(d.query, res, acc.id);
  },

  async signout(req, res) {
    const d = await db();
    if (tokenOf(req)) await d.query('delete from sessions where token_hash=$1', [sha(tokenOf(req))]);
    res.setHeader('set-cookie', cookie('', 0));
  },

  /** First run only: creates the OCP account. Needs SETUP_CODE from the Vercel settings. */
  async setup(req, res, a) {
    await limit(`setup:${ip(req)}`, 8);
    const code = process.env.SETUP_CODE || '';
    if (code.length < 8) throw new Fail('Add SETUP_CODE (8 characters or more) in Vercel, then redeploy.');
    if (sha(String(a.code || '')) !== sha(code)) throw new Fail('That setup code is not right.', 401);
    const mail = email(a.email), pass = password(a.password), name = personName(a.name);
    await change(async (s, q) => {
      if (Object.values(s.users).some(u => u.role === 'ocp')) throw new Fail('The OCP account already exists. Sign in.');
      const id = await createAccount(s, q, mail, pass);
      s.users[id] = { id, name, email: mail, role: 'ocp', type: '', fn: '', status: 'active', photo: '' };
      await startSession(q, res, id);
    });
  },

  async reset(req, res, a) {
    await limit(`reset:${ip(req)}`, 20);
    const pass = password(a.password);
    const d = await db();
    await d.tx(async q => {
      const [acc] = await q('select id from accounts where reset_hash=$1 and reset_exp > now()', [sha(String(a.token || ''))]);
      if (!acc) throw new Fail('This link has expired. Ask the team for a new one.');
      await q('update accounts set pass=$1, reset_hash=null, reset_exp=null where id=$2', [await hash(pass), acc.id]);
      await q('delete from sessions where account_id=$1', [acc.id]);
      await startSession(q, res, acc.id);
    });
  },
};

const ip = req => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();

async function resetLink(q, id) {
  const token = randomBytes(24).toString('hex');
  await q(`update accounts set reset_hash=$1, reset_exp=now() + interval '48 hours' where id=$2`, [sha(token), id]);
  return `/?reset=${token}`;
}

// ---- admin actions that need the accounts table -------------------------
const ACCOUNT_ACTIONS = {
  async organiser(s, q, me, a) {
    if (me.role !== 'ocp') throw new Fail('Only the OCP adds organiser accounts.', 403);
    if (!STAFF.includes(a.role)) throw new Fail('Choose a role.');
    const mail = email(a.email), name = personName(a.name);
    const id = await createAccount(s, q, mail, randomBytes(24).toString('hex'));
    s.users[id] = { id, name, email: mail, role: a.role, type: '', fn: '', status: 'active', photo: '' };
    return { link: await resetLink(q, id) };
  },
  async resetLink(s, q, me, a) {
    const u = s.users[a.id];
    if (!['ocp', 'helper'].includes(me.role) || !u) throw new Fail('Your role cannot do this.', 403);
    if (u.role !== 'delegate' && me.role !== 'ocp') throw new Fail('Only the OCP can reset organiser passwords.', 403);
    return { link: await resetLink(q, u.id) };
  },
};

async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1_500_000) throw new Fail('That is too large.', 413);
  }
  try { return JSON.parse(raw || '{}'); } catch { throw new Fail('Bad request.'); }
}

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(data));
}

/** Current state for this person, or {same:true} when nothing changed since `since`. */
async function state(req, asAdmin, since) {
  const d = await db();
  const { version, s } = await load(d.query, false);
  const uid = await who(req);
  const me = uid != null ? s.users[uid] : null;
  const setup = !Object.values(s.users).some(u => u.role === 'ocp');
  const t = now(s);
  if (!me || me.status === 'off' || me.status === 'rejected') {
    return { gate: me?.status === 'off' || me?.status === 'rejected' ? me.status : 'out', setup, open: s.open };
  }
  if (asAdmin && !STAFF.includes(me.role)) return { gate: 'notstaff' };
  const tag = `${version}.${t.day}.${t.time}.${me.id}.${s.votes.end > Date.now()}`;
  if (since === tag) return { same: true };
  return { v: tag, ...(asAdmin ? admin.view(s, me) : delegate.view(s, me)) };
}

async function stage(token) {
  const d = await db();
  const { s } = await load(d.query, false);
  if (!s.stageToken || token !== s.stageToken) throw new Fail('This screen link is not valid.', 401);
  const last = s.news[s.news.length - 1];
  return {
    mode: s.open.ended ? 'dock' : s.open.site ? 'sail' : 'wait',
    names: delegates(s).map(u => u.name),
    news: last && Date.now() - last.ts < 60_000 ? last : null,
  };
}

export default async function handle(req, res) {
  try {
    const url = new URL(req.url, 'http://x');
    const route = url.searchParams.get('r') || '';

    if (req.method === 'GET') {
      if (route === 'state') return send(res, 200, await state(req, false, url.searchParams.get('v')));
      if (route === 'admin') return send(res, 200, await state(req, true, url.searchParams.get('v')));
      if (route === 'stage') return send(res, 200, await stage(url.searchParams.get('token')));
      if (route === 'file') {
        const uid = await who(req);
        if (uid == null) throw new Fail('Sign in first.', 401);
        const d = await db();
        const [f] = await d.query('select mime, data, staff_only, owner from files where id=$1', [url.searchParams.get('id')]);
        if (!f) throw new Fail('Not found.', 404);
        if (f.staff_only) {
          const { s } = await load(d.query, false);
          if (!STAFF.includes(s.users[uid]?.role) && f.owner !== uid) throw new Fail('Not allowed.', 403);
        }
        res.statusCode = 200;
        res.setHeader('content-type', f.mime);
        res.setHeader('cache-control', 'private, max-age=31536000, immutable');
        res.setHeader('x-content-type-options', 'nosniff');
        return res.end(Buffer.from(f.data));
      }
      throw new Fail('Not found.', 404);
    }

    if (req.method !== 'POST') throw new Fail('Not allowed.', 405);
    // a custom header that other sites cannot send without permission
    if (req.headers['x-g27'] !== '1') throw new Fail('Not allowed.', 403);
    const { action, args = {} } = await body(req);

    if (Object.hasOwn(PUBLIC, action)) {
      await PUBLIC[action](req, res, args);
      return send(res, 200, { ok: true });
    }

    const uid = await who(req);
    if (uid == null) throw new Fail('Sign in again.', 401);

    const result = await change(async (s, q) => {
      const me = s.users[uid];
      if (!me || me.status !== 'active') throw new Fail('This account is not active.', 403);
      if (route === 'admin') {
        if (!STAFF.includes(me.role)) throw new Fail('Not allowed.', 403);
        if (Object.hasOwn(ACCOUNT_ACTIONS, action)) return ACCOUNT_ACTIONS[action](s, q, me, args);
        if (action === 'upload') {
          if (me.role !== 'ocp' && me.role !== 'helper') throw new Fail('Your role cannot do this.', 403);
          return { fileId: await storeFile(q, uid, args.data, false) };
        }
        return admin.run(s, me, action, args);
      }
      if (action === 'photo') return delegate.actions.photo(s, me, { fileId: await storeFile(q, uid, args.data, false) });
      if (!Object.hasOwn(delegate.actions, action)) throw new Fail('Unknown action.');
      if (me.role !== 'delegate') throw new Fail('Organisers follow along; points are for delegates.', 403);
      if (!s.open.site) throw new Fail('The site is not open yet.', 403);
      if (action === 'task' && args.proof) args.proof = await storeFile(q, uid, args.proof, true);
      return delegate.actions[action](s, me, args);
    });
    return send(res, 200, { ok: true, ...(result || {}) });
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    return send(res, status, { error: status === 500 ? 'Something went wrong on our side. Try again.' : e.message });
  }
}
