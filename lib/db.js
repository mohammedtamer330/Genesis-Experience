// Postgres access. Production: DATABASE_URL (Neon). Local tests: embedded PGlite.
let impl;

const SCHEMA = [
  `create table if not exists accounts(id serial primary key, email text unique not null, pass text not null, reset_hash text, reset_exp timestamptz, created timestamptz default now())`,
  `create table if not exists sessions(token_hash text primary key, account_id int not null references accounts(id) on delete cascade, exp timestamptz not null)`,
  `create table if not exists doc(id int primary key, version bigint not null, data jsonb not null)`,
  `create table if not exists files(id text primary key, owner int, staff_only boolean not null default false, mime text not null, data bytea not null, created timestamptz default now())`,
  `create table if not exists attempts(key text not null, at timestamptz not null default now())`,
];

async function connect() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10000 });
    return {
      query: async (q, p) => (await pool.query(q, p)).rows,
      tx: async fn => {
        const c = await pool.connect();
        try {
          await c.query('begin');
          const out = await fn(async (q, p) => (await c.query(q, p)).rows);
          await c.query('commit');
          return out;
        } catch (e) {
          await c.query('rollback');
          throw e;
        } finally {
          c.release();
        }
      },
    };
  }
  if (process.env.PGLITE) {
    const name = '@electric-sql/pglite';
    const { PGlite } = await import(name);
    const db = new PGlite();
    return {
      query: async (q, p) => (await db.query(q, p)).rows,
      tx: fn => db.transaction(t => fn(async (q, p) => (await t.query(q, p)).rows)),
    };
  }
  throw Object.assign(new Error('The database is not connected yet. Add DATABASE_URL in Vercel and redeploy.'), { status: 503 });
}

export function db() {
  if (!impl) {
    impl = connect().then(async d => {
      for (const s of SCHEMA) await d.query(s);
      return d;
    }).catch(e => { impl = null; throw e; });
  }
  return impl;
}
