// The conference state, time rules, points and the undoable change recorder.
export const STAFF = ['ocp', 'helper', 'agenda', 'faci'];
export const ROLE_NAMES = { delegate: 'Delegate', ocp: 'OCP', helper: 'OC Coach or OC VP', agenda: 'Agenda Manager', faci: 'FACI' };
export const OPEN_AT = '2027-01-28T09:00:00+02:00';
const DATES = ['2027-01-28', '2027-01-29', '2027-01-30'];

export class Fail extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

export function initial() {
  const roles = ['Chair', 'Chair', ...Array(9).fill('FACI'), 'OCP', 'OC Coach', 'OC VP', 'OC VP', 'OC VP', 'Agenda Manager', 'Agenda Manager'];
  return {
    open: { site: false, d2: false, d3: false, vote: false, results: false, ended: false },
    clock: null, users: {}, agenda: [], tasks: [], queue: [], ledger: [], answers: {}, letters: {}, news: [],
    crews: null, published: false, votes: { end: 0, by: {}, top: null },
    games: { dock: true, flags: true, cargo: true }, help: { venue: '', contact: '' },
    team: roles.map((role, i) => ({ id: i + 1, role, name: '', age: '', fact: '', photo: '' })),
    photos: [], arrivals: {}, log: [], seq: 100, stageToken: '',
  };
}

/** Cairo date and time, or the rehearsal clock set by the OCP. day 0 is before the conference, 4 after it. */
export function now(state, at = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(at).map(p => [p.type, p.value]));
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  if (state.clock) return { day: state.clock.day, time: state.clock.time, rehearsal: true };
  const i = DATES.indexOf(date);
  return { day: i >= 0 ? i + 1 : date < DATES[0] ? 0 : 4, time: `${parts.hour}:${parts.minute}` };
}

export const unlocked = s => (s.open.d3 ? 3 : s.open.d2 ? 2 : 1);
/** The programme day delegates are on: the calendar day, never past what is unlocked. */
export const today = s => Math.min(Math.max(now(s).day, 1), unlocked(s));

export const forTrack = (item, type) => item.tr === 'All' || !type || (item.tr === 'MMs') === (type === 'MM');

export function current(state, type) {
  const day = today(state), { time } = now(state);
  const list = state.agenda.filter(a => a.day === day && forTrack(a, type)).sort((a, b) => a.t.localeCompare(b.t));
  const cur = list.find(a => a.t <= time && time < a.e) || null;
  const next = list.find(a => a.t > time) || null;
  return { day, time, list, cur, next, breakTime: !cur || cur.k === 'Break' };
}

export const ended = (state, item) => {
  const day = today(state);
  return item.day < day || (item.day === day && item.e <= now(state).time);
};

export const points = (s, uid) => s.ledger.reduce((t, e) => (e.uid === uid ? t + e.p : t), 0);
export const delegates = s => Object.values(s.users).filter(u => u.role === 'delegate' && u.status === 'active');

export function table(s) {
  const rows = delegates(s).map(u => ({ id: u.id, n: u.name, type: u.type, p: points(s, u.id) }))
    .sort((a, b) => b.p - a.p || a.n.localeCompare(b.n));
  rows.forEach((r, i) => { r.r = i && rows[i - 1].p === r.p ? rows[i - 1].r : i + 1; });
  return rows;
}

export function entry(s, uid, k, p, note, key) {
  return { id: ++s.seq, uid, k, p, note, ts: Date.now(), day: today(s), key: key || '' };
}

// ---- undoable changes --------------------------------------------------
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const at = (s, path) => path.reduce((o, k) => (o == null ? o : o[k]), s);
const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

/** Every admin change goes through these three, so each one can be undone safely. */
export function recorder(s) {
  const ops = [];
  return {
    ops,
    set(path, value) {
      const parent = at(s, path.slice(0, -1)), k = path[path.length - 1];
      ops.push({ t: 'set', path, had: k in parent, old: copy(parent[k]), val: copy(value) });
      if (value === undefined) delete parent[k]; else parent[k] = value;
    },
    add(path, item) {
      at(s, path).push(item);
      ops.push({ t: 'add', path, id: item.id, val: copy(item) });
    },
    remove(path, id) {
      const list = at(s, path), i = list.findIndex(x => x.id === id);
      if (i < 0) throw new Fail('That item is no longer there.');
      ops.push({ t: 'del', path, id, i, val: copy(list[i]) });
      list.splice(i, 1);
    },
  };
}

/** Returns false, leaving the state untouched, when a newer change sits on top. */
export function revert(s, ops) {
  const next = copy(s);
  for (const op of [...ops].reverse()) {
    if (op.t === 'set') {
      const parent = at(next, op.path.slice(0, -1)), k = op.path[op.path.length - 1];
      if (!parent || !same(parent[k], op.val)) return false;
      if (op.had) parent[k] = op.old; else delete parent[k];
    } else {
      const list = at(next, op.path);
      if (!list) return false;
      const i = list.findIndex(x => x.id === op.id);
      if (op.t === 'add') { if (i < 0 || !same(list[i], op.val)) return false; list.splice(i, 1); }
      else { if (i >= 0) return false; list.splice(Math.min(op.i, list.length), 0, op.val); }
    }
  }
  if (delegates(next).some(u => points(next, u.id) < 0)) return false;
  Object.assign(s, next);
  return true;
}
