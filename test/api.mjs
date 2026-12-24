// End to end through HTTP against an embedded Postgres.
process.env.PGLITE = '1';
process.env.SETUP_CODE = 'test-setup-code';
const { server } = await import('../dev.mjs');
await new Promise(r => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;
let failed = 0;
const ok = (cond, name) => { if (!cond) failed++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}`); };

function client() {
  let cookie = '';
  const call = async (path, body) => {
    const res = await fetch(base + path, body ? { method: 'POST', headers: { 'x-g27': '1', 'content-type': 'application/json', cookie }, body: JSON.stringify(body) } : { headers: { cookie } });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ...data };
  };
  return {
    pub: (action, args) => call('/api', { action, args }),
    adm: (action, args) => call('/api?r=admin', { action, args }),
    state: () => call('/api?r=state'),
    admin: () => call('/api?r=admin'),
    get: call,
  };
}
const boss = client(), faci = client(), agm = client(), a = client(), b = client(), c = client(), anon = client();
const pw = 'local-test-pass';

ok((await anon.state()).setup === true, 'fresh install asks for setup');
ok((await boss.pub('setup', { code: 'wrong-code-here', email: 'o@t.co', password: pw, name: 'Boss' })).status === 401, 'wrong setup code refused');
ok((await boss.pub('setup', { code: 'test-setup-code', email: 'o@t.co', password: pw, name: 'Boss' })).ok, 'OCP created');
ok((await c.pub('setup', { code: 'test-setup-code', email: 'x@t.co', password: pw, name: 'X' })).status === 400, 'setup works once');
const noHeader = await fetch(base + '/api', { method: 'POST', body: '{"action":"signout"}' });
ok(noHeader.status === 403, 'post without custom header refused');

for (const [cl, mail, name, type] of [[a, 'a@t.co', 'Amira', 'New Member'], [b, 'b@t.co', 'Badr', 'New Member'], [c, 'c@t.co', 'Cherif', 'MM']]) ok((await cl.pub('signup', { email: mail, password: pw, name, type, fn: 'OGX' })).ok, 'signup ' + name);
ok((await a.pub('signup', { email: 'a@t.co', password: pw, name: 'again' })).status === 400, 'same email refused');
ok((await a.state()).me.status === 'pending', 'pending until approved');
ok((await a.adm('approve', { id: 2, ok: true })).status === 403, 'delegate cannot use admin');
ok((await a.admin()).gate === 'notstaff', 'delegate cannot read admin');
let s = await boss.admin();
ok(s.signups.length === 3, 'three waiting');
for (const u of s.signups) await boss.adm('approve', { id: u.id, ok: true });
const [A, B, C] = (await boss.admin()).people.filter(p => p.role === 'delegate').map(p => p.id);

const link = await boss.adm('organiser', { role: 'faci', name: 'Farah', email: 'f@t.co' });
ok(link.link?.startsWith('/?reset='), 'organiser gets a one-time link');
ok((await faci.pub('reset', { token: link.link.split('=')[1], password: pw })).ok, 'faci sets password');
ok((await faci.pub('reset', { token: link.link.split('=')[1], password: pw })).status === 400, 'link works once');
const l2 = await boss.adm('organiser', { role: 'agenda', name: 'Agm', email: 'g@t.co' });
await agm.pub('reset', { token: l2.link.split('=')[1], password: pw });
ok((await faci.adm('deduct', { id: A, reason: 'late' })).status === 403, 'faci cannot deduct');
ok((await agm.adm('star', { id: A })).status === 403, 'agenda manager cannot give stars');
ok((await faci.admin()).signups === undefined, 'faci sees no sign ups');

s = await a.state();
ok(s.rank === undefined && s.agenda === undefined, 'site is locked: no data before opening');
ok((await a.pub('seal', { text: 'x' })).status === 403, 'no actions before opening');
ok((await boss.adm('switch', { key: 'site' })).ok, 'open site');
await boss.adm('clock', { day: 1, time: '08:45' });

const quiz = [0, 1, 2].map(i => ({ q: 'Q' + i, o: ['x', 'y', 'z'], c: 1 }));
ok((await agm.adm('saveItem', { item: { id: 0, day: 1, t: '09:00', e: '10:00', n: 'Session 1', k: 'Session', tr: 'All', f: ['FACI 1'], quiz, act: { type: 'letter', title: 'Write' } }, publishQuiz: true })).ok, 'agenda manager adds a session with quiz');
ok((await agm.adm('saveItem', { item: { id: 0, day: 1, t: '10:00', e: '10:30', n: 'Break', k: 'Break', tr: 'All', quiz: [] } })).ok, 'break added');
ok((await agm.adm('saveItem', { item: { id: 0, day: 1, t: '09:30', e: '10:00', n: 'Clash', k: 'Session', tr: 'All', quiz: [] } })).status === 400, 'overlap refused');
s = await boss.admin();
const item = s.agenda.find(x => x.n === 'Session 1');
await boss.adm('saveItem', { item, publishAct: true });
await boss.adm('saveTask', { task: { id: 0, kind: 'JFDI', title: 'Selfie', how: 'Take one' }, publish: true });
await boss.adm('saveTask', { task: { id: 0, kind: 'Side quest', title: 'Riddle', how: '?', mode: 'answer', answer: 'anchor', first: '1' }, publish: true });

ok((await boss.adm('arrivals', { ids: [B, A] })).ok, 'arrivals saved');
ok((await boss.adm('arrivals', { ids: [C] })).status === 400, 'arrivals only once a day');
s = await a.state();
ok(s.ledger[0].p === 60 && s.quizzes.length === 0, 'arrival points; quiz hidden before session ends');
ok((await a.pub('game', { game: 'dock', score: 10 })).status === 200, 'game allowed when nothing is running');

await boss.adm('clock', { day: 1, time: '09:20' });
s = await a.state();
ok(s.quests.length === 0 && s.games.flags.open === false, 'quests and games closed in session');
ok((await a.pub('game', { game: 'flags', score: 10 })).status === 400, 'game refused in session');
ok((await a.pub('seal', { text: 'dear me secret-letter' })).ok, 'letter sealed');

await boss.adm('clock', { day: 1, time: '10:05' });
s = await a.state();
ok(s.quizzes.length === 1 && !('c' in s.quizzes[0].q), 'quiz open after session, no right answer sent');
const qid = s.quizzes[0].id;
for (let i = 0; i < 3; i++) await a.pub('answer', { item: qid, choice: 1 });
ok((await a.pub('answer', { item: qid, choice: 1 })).status === 400, 'no fourth answer');
s = await a.state();
ok(s.quizzes[0].right === 3 && s.ledger.some(e => e.k === 'quiz' && e.p === 15), 'quiz gives 15');
const riddle = s.quests[0].id, jf = s.jfdis[0].id;
ok((await a.pub('task', { id: riddle, answer: 'ship' })).status === 422, 'wrong riddle answer');
ok((await a.pub('task', { id: riddle, answer: 'The Anchor!' })).ok, 'right riddle answer');
ok((await b.pub('task', { id: riddle, answer: 'anchor' })).status === 400, 'first-only quest is full');
const px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
ok((await a.pub('task', { id: jf, proof: px })).ok, 'jfdi with photo');
s = await boss.admin();
const proof = s.queue[0].proof;
ok((await b.get(proof)).status === 403, 'another delegate cannot open the proof');
ok((await anon.get(proof)).status === 401, 'proof needs sign in');
ok((await fetch(base + '/api?r=state')).ok && !JSON.stringify(await anon.state()).includes('Amira'), 'anonymous sees no names');
await boss.adm('confirm', { ids: [s.queue[0].id], ok: true });
ok(!JSON.stringify(await boss.admin()).includes('secret-letter') && !JSON.stringify(await b.state()).includes('secret-letter'), 'letter never reaches others');

const star = await faci.adm('star', { id: A });
await faci.adm('star', { id: A }); await faci.adm('star', { id: A });
ok((await faci.adm('star', { id: A })).status === 400, 'max 3 stars a day');
const before = (await a.state()).rank.find(r => r.id === A).p;
ok((await faci.adm('undo', { id: star.log })).ok, 'faci undoes own star');
ok((await a.state()).rank.find(r => r.id === A).p === before - 10, 'undo removes points');
for (let i = 0; i < 3; i++) await boss.adm('deduct', { id: A, reason: 'left' });
const lost = (await a.state()).ledger.filter(e => e.k === 'deduct').reduce((t, e) => t + e.p, 0);
ok(lost === -30, 'deductions capped at 30 a day');

ok((await boss.adm('mix', { n: 2 })).ok && (await a.state()).crew === null, 'crews hidden until published');
await boss.adm('publishCrews', {});
ok((await a.state()).crew?.members.length > 0, 'crew visible');
ok((await boss.adm('challenge', { name: 'Raft', out: [], win: 0 })).ok, 'crew challenge');
ok((await boss.adm('challenge', { name: 'raft', out: [], win: 0 })).status === 400, 'challenge once');

await boss.adm('openVote', {});
ok((await a.state()).vote.people.every(p => p.id !== A), 'cannot vote for yourself');
ok((await a.pub('vote', { pick: A })).status === 400, 'self vote refused');
await a.pub('vote', { pick: B }); await c.pub('vote', { pick: B }); await b.pub('vote', { pick: C });
ok((await a.pub('vote', { pick: C })).status === 400, 'one vote each');
ok((await boss.adm('switch', { key: 'results' })).status === 400, 'results only after closing');
await boss.adm('closeVote', {});
const bBefore = (await b.state()).rank.find(r => r.id === B).p;
ok((await boss.adm('switch', { key: 'results' })).ok, 'results on');
s = await a.state();
ok(s.results.top[0].n === 'Badr' && s.results.final.find(r => r.id === B).p === bBefore + 90, 'winner gets 90');
await boss.adm('switch', { key: 'ended' });
ok((await a.state()).letter === 'dear me secret-letter', 'owner reads the letter at the end');

const st = await boss.adm('stageLink', {});
const token = (await boss.admin()).stageToken;
ok(st.ok && (await anon.get('/api?r=stage&token=' + token)).names.length === 3, 'stage screen with link');
ok((await anon.get('/api?r=stage&token=nope')).status === 401, 'stage needs the link');
ok((await boss.adm('clear', { word: 'CLEAR' })).status === 400, 'cannot clear while open');
await boss.adm('toggleAccount', { id: C });
ok((await c.state()).gate === 'off', 'turned off account is shut out');

// concurrent writes must not lose points
const results = await Promise.all([1, 2, 3].map(() => boss.adm('adjust', { id: B, v: 10 })));
ok(results.every(r => r.ok) && (await b.state()).rank.find(r => r.id === B).p === bBefore + 90 + 30, 'parallel changes all kept');

for (let i = 0; i < 10; i++) await anon.pub('signin', { email: 'o@t.co', password: 'wrong-password' });
ok((await anon.pub('signin', { email: 'o@t.co', password: pw })).status === 429, 'sign in is rate limited');

console.log(failed ? `${failed} FAILED` : 'all passed');
server.close();
process.exit(failed ? 1 : 0);
