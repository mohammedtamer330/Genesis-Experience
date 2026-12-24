// The control room: what each organiser role sees and may change.
import { Fail, ROLE_NAMES, now, today, unlocked, table, points, delegates, entry, recorder, revert } from './core.js';
import { randomBytes } from 'node:crypto';

const all = ['ocp', 'helper', 'agenda', 'faci'], team = ['ocp', 'helper'], boss = ['ocp'];
const file = id => (id ? `/api?r=file&id=${id}` : '');
const clean = (v, n = 80) => String(v ?? '').trim().slice(0, n);
const nameOf = (s, uid) => s.users[uid]?.name || 'Removed account';
const need = (cond, msg) => { if (!cond) throw new Fail(msg); };
const isTime = v => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const mins = v => +v.slice(0, 2) * 60 + +v.slice(3);
const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const delegate = (s, id) => { const u = s.users[id]; need(u && u.role === 'delegate' && u.status === 'active', 'That account is not active.'); return u; };
const TRACKS = ['All', 'New Members', 'MMs'], KINDS = ['Session', 'Plenary', 'Break'];
const clash = (s, x, skip) => s.agenda.find(o => o.id !== x.id && o !== skip && o.day === x.day && x.t < o.e && o.t < x.e && (o.tr === x.tr || o.tr === 'All' || x.tr === 'All'));
const todays = (s, k, uid) => s.ledger.filter(e => e.uid === uid && e.k === k && e.day === today(s));

export function view(s, me) {
  const can = r => r.includes(me.role);
  const day = today(s), t = now(s);
  const out = {
    me: { id: me.id, name: me.name, role: me.role }, day, time: t.time, clock: s.clock, unlocked: unlocked(s), open: s.open,
    aboard: delegates(s).length,
    log: s.log.filter(e => me.role === 'ocp' || e.by === me.id).slice(-80).reverse().map(e => ({ id: e.id, text: e.text, who: e.who, ts: e.ts, done: e.done })),
  };
  if (can([...team, 'agenda'])) out.agenda = [...s.agenda].sort((a, b) => a.day - b.day || a.t.localeCompare(b.t));
  if (can([...team, 'agenda'])) out.faci = s.team.filter(m => /^(chair|faci)/i.test(m.role)).map((m, i, list) => m.name || `${m.role} ${list.slice(0, i + 1).filter(x => x.role === m.role).length}`);
  if (can([...team, 'faci'])) {
    out.people = Object.values(s.users)
      .filter(u => u.status !== 'pending' && u.status !== 'rejected' && (u.role === 'delegate' || can(team)))
      .map(u => ({ id: u.id, n: u.name, type: u.type, fn: u.fn, role: u.role, off: u.status === 'off', pts: points(s, u.id), stars: todays(s, 'star', u.id).length }))
      .sort((a, b) => a.n.localeCompare(b.n));
  }
  if (!can(team)) return out;

  const tasks = Object.fromEntries(s.tasks.map(x => [x.id, x]));
  out.signups = Object.values(s.users).filter(u => u.status === 'pending').map(u => ({ id: u.id, n: u.name, type: u.type, fn: u.fn }));
  out.queue = s.queue.map(q => ({ id: q.id, who: nameOf(s, q.uid), task: tasks[q.taskId]?.title || 'Deleted task', kind: tasks[q.taskId]?.kind || 'JFDI', proof: file(q.proof) }));
  out.tasks = s.tasks;
  out.arrivals = s.arrivals[day] || null;
  out.news = s.news.slice(-10).reverse();
  out.games = s.games;
  out.help = s.help;
  out.team = s.team.map(m => ({ ...m, url: file(m.photo) }));
  out.photos = s.photos.map(p => ({ ...p, url: file(p.fileId) }));
  if (can(boss)) {
    out.crews = s.crews && s.crews.map(c => ({ ...c, url: file(c.logo), m: c.m.filter(id => s.users[id]).map(id => ({ id, n: nameOf(s, id), type: s.users[id].type })) }));
    out.published = s.published;
    const voters = Object.keys(s.votes.by).map(Number);
    out.votes = { end: s.votes.end, done: voters.length, left: delegates(s).filter(u => !voters.includes(u.id)).map(u => ({ n: u.name, type: u.type })) };
    out.stageToken = s.stageToken;
  }
  return out;
}

// name: [roles, apply(state, args, changes, me) => log text]
const A = {
  approve: [team, (s, { id, ok }, c) => {
    const u = s.users[id];
    need(u && u.status === 'pending', 'Someone already handled this sign up.');
    c.set(['users', id, 'status'], ok ? 'active' : 'rejected');
    return `${ok ? 'Approved' : 'Rejected'} ${u.name}`;
  }],

  arrivals: [team, (s, { ids }, c) => {
    const day = today(s);
    need(!s.arrivals[day], 'Arrivals are already saved for today. Undo them from History first.');
    need(Array.isArray(ids) && ids.length && new Set(ids).size === ids.length, 'Tick at least one person.');
    ids.forEach((id, i) => c.add(['ledger'], entry(s, delegate(s, id).id, 'arrive', i < 5 ? 60 : 30, 'Arrived before the start', `arrive:${day}`)));
    c.set(['arrivals', day], ids);
    return `Saved ${ids.length} arrivals for day ${day}`;
  }],

  confirm: [team, (s, { ids, ok }, c) => {
    need(Array.isArray(ids) && ids.length, 'Nothing to confirm.');
    const names = [];
    for (const id of ids) {
      const q = s.queue.find(x => x.id === id);
      need(q, 'Someone already handled this one.');
      const task = s.tasks.find(x => x.id === q.taskId);
      c.remove(['queue'], id);
      if (ok && task) {
        const key = `task:${task.id}`;
        need(!task.first || s.ledger.filter(e => e.key === key).length < +task.first, `${task.title} is already full.`);
        c.add(['ledger'], entry(s, q.uid, task.kind === 'JFDI' ? 'jfdi' : 'side', 20, task.title, key));
      }
      names.push(`${task?.title || 'task'} for ${nameOf(s, q.uid)}`);
    }
    return `${ok ? 'Confirmed' : 'Refused'} ${names.length === 1 ? names[0] : `${names.length} tasks`}`;
  }],

  star: [[...team, 'faci'], (s, { id }, c) => {
    const u = delegate(s, id);
    need(todays(s, 'star', u.id).length < 3, `${u.name} already has 3 stars today.`);
    c.add(['ledger'], entry(s, u.id, 'star', 10, 'FACI star'));
    return `Star for ${u.name}`;
  }],

  deduct: [team, (s, { id, reason }, c) => {
    const u = delegate(s, id);
    const list = { late: ['Late to a session', 10], phone: ['Phone during a session', 10], left: ['Left without permission', 20] };
    need(list[reason], 'Choose a reason.');
    const used = -todays(s, 'deduct', u.id).reduce((t, e) => t + e.p, 0);
    const v = Math.min(list[reason][1], 30 - used, points(s, u.id));
    need(v > 0, used >= 30 ? `${u.name} already lost 30 today.` : `${u.name} has 0 points, nothing to remove.`);
    c.add(['ledger'], entry(s, u.id, 'deduct', -v, list[reason][0]));
    return `−${v} for ${u.name}: ${list[reason][0]}`;
  }],

  adjust: [boss, (s, { id, v }, c) => {
    const u = delegate(s, id);
    need(v === 10 || v === -10, 'Corrections are 10 points at a time.');
    need(points(s, u.id) + v >= 0, 'A total never goes below 0.');
    c.add(['ledger'], entry(s, u.id, 'fix', v, 'Correction by the OCP'));
    return `Correction ${v > 0 ? '+' : '−'}10 for ${u.name}`;
  }],

  announce: [team, (s, { text }, c) => {
    const t = clean(text, 140);
    need(t, 'Write the message first.');
    c.add(['news'], { id: ++s.seq, msg: t, ts: Date.now() });
    return `Banner sent: ${t}`;
  }],

  saveTask: [team, (s, { task, publish }, c) => {
    const old = s.tasks.find(x => x.id === task.id);
    const n = {
      id: old ? old.id : ++s.seq, kind: task.kind === 'JFDI' ? 'JFDI' : 'Side quest', title: clean(task.title, 60), how: clean(task.how, 240),
      mode: task.mode === 'answer' ? 'answer' : 'team', answer: clean(task.answer, 60), first: task.first ? String(Math.max(1, parseInt(task.first, 10) || 1)) : '',
      pub: publish ? true : !!old?.pub,
    };
    if (n.kind === 'JFDI') { n.mode = 'team'; n.first = ''; }
    need(n.title && n.how, 'Add a title and what they have to do.');
    need(n.mode !== 'answer' || n.answer, 'Write the right answer.');
    if (old) c.set(['tasks', s.tasks.indexOf(old)], n); else c.add(['tasks'], n);
    return `${publish && !old?.pub ? 'Published' : old ? 'Edited' : 'Added'} ${n.kind}: ${n.title}`;
  }],
  toggleTask: [team, (s, { id }, c) => {
    const i = s.tasks.findIndex(x => x.id === id);
    need(i >= 0, 'That task is gone.');
    const x = s.tasks[i];
    c.set(['tasks', i, 'pub'], !x.pub);
    return `${x.pub ? 'Published' : 'Hid'} ${x.kind}: ${x.title}`;
  }],
  delTask: [team, (s, { id }, c) => {
    const x = s.tasks.find(t => t.id === id);
    need(x, 'That task is gone.');
    s.queue.filter(q => q.taskId === id).forEach(q => c.remove(['queue'], q.id));
    c.remove(['tasks'], id);
    return `Deleted ${x.kind}: ${x.title}`;
  }],

  saveItem: [[...team, 'agenda'], (s, { item, publishQuiz, publishAct }, c) => {
    const old = s.agenda.find(a => a.id === item.id);
    const kind = KINDS.includes(item.k) ? item.k : 'Session', session = kind === 'Session';
    const q = (item.quiz || []).slice(0, 3).map(x => ({ q: clean(x.q, 200), o: [0, 1, 2].map(i => clean(x.o?.[i], 120)), c: [0, 1, 2].includes(x.c) ? x.c : 0 }));
    const filled = q.some(x => x.q || x.o.some(Boolean)), full = q.length === 3 && q.every(x => x.q && x.o.every(Boolean));
    const type = ['link', 'letter'].includes(item.act?.type) ? item.act.type : '';
    const n = {
      id: old ? old.id : ++s.seq, day: [1, 2, 3].includes(item.day) ? item.day : 1, t: item.t, e: item.e, n: clean(item.n), k: kind,
      tr: TRACKS.includes(item.tr) ? item.tr : 'All', room: clean(item.room, 60), f: session ? (item.f || []).slice(0, 2).map(x => clean(x, 60)) : [],
      quiz: session && full ? q : null,
      act: { type, title: type ? clean(item.act.title, 40) : '', url: type === 'link' ? clean(item.act.url, 400) : '' },
    };
    n.pub = !!n.quiz && (publishQuiz ? !old?.pub : !!old?.pub);
    n.apub = !!type && (publishAct ? !old?.apub : !!old?.apub);
    need(n.n && isTime(n.t) && isTime(n.e), 'Add a title, a start time and an end time.');
    need(n.e > n.t, 'The end time has to be after the start time.');
    need(!type || n.act.title, 'Give the activity button a title.');
    need(type !== 'link' || /^https:\/\/[^\s/]+\.[^\s]+$/.test(n.act.url), 'The link has to be a full address that starts with https://');
    const other = clash(s, n, old);
    need(!other, other && `Overlaps with ${other.n} (${other.t} to ${other.e}, ${other.tr}). Only New Members and MMs can run at the same time.`);
    const busy = s.agenda.find(o => o !== old && o.day === n.day && n.t < o.e && o.t < n.e && o.f.some(f => n.f.includes(f)));
    need(!busy, busy && `${n.f.find(f => busy.f.includes(f))} is already in ${busy.n} at that time.`);
    need(!(session && filled && !full), 'Finish all 3 questions and their answers, or leave the quiz empty.');
    need(!(publishQuiz && !old?.pub && !full), 'Write the 3 questions before you publish.');
    if (old) c.set(['agenda', s.agenda.indexOf(old)], n); else c.add(['agenda'], n);
    const verb = publishAct ? (n.apub ? 'Published the activity of' : 'Hid the activity of') : publishQuiz ? (n.pub ? 'Published the quiz for' : 'Unpublished the quiz for') : old ? 'Edited' : 'Added';
    return `${verb} ${n.n} (day ${n.day}, ${n.t})`;
  }],
  delItem: [[...team, 'agenda'], (s, { id }, c) => {
    const x = s.agenda.find(a => a.id === id);
    need(x, 'That item is gone.');
    c.remove(['agenda'], id);
    return `Deleted ${x.n}`;
  }],
  late: [[...team, 'agenda'], (s, { day, from, m }, c) => {
    need([5, 10, 15].includes(m), 'Choose 5, 10 or 15 minutes.');
    const list = s.agenda.map((a, i) => [a, i]).filter(([a]) => a.day === day && a.t >= from);
    need(list.length, 'Nothing to move.');
    need(!list.some(([a]) => mins(a.e) + m > 1439), 'That would push the day past midnight.');
    for (const [a, i] of list) { c.set(['agenda', i, 't'], hm(mins(a.t) + m)); c.set(['agenda', i, 'e'], hm(mins(a.e) + m)); }
    return `Moved ${list.length} items from ${from} by ${m} minutes (day ${day})`;
  }],

  game: [team, (s, { game }, c) => {
    need(game in s.games, 'Unknown game.');
    c.set(['games', game], !s.games[game]);
    return `${s.games[game] ? 'Opened' : 'Closed'} a mini game: ${game}`;
  }],

  account: [team, (s, { id, type, fn }, c) => {
    const u = s.users[id];
    need(u && u.role === 'delegate', 'That account is not a delegate.');
    c.set(['users', id, 'type'], type === 'MM' ? 'MM' : 'New Member');
    c.set(['users', id, 'fn'], type === 'MM' ? clean(fn, 40) : '');
    return `Edited account of ${u.name}`;
  }],
  toggleAccount: [team, (s, { id }, c, me) => {
    const u = s.users[id];
    need(u && ['active', 'off'].includes(u.status), 'That account cannot be changed.');
    need(u.id !== me.id, 'You cannot turn off your own account.');
    need(u.role === 'delegate' || me.role === 'ocp', 'Only the OCP can turn off organiser accounts.');
    c.set(['users', id, 'status'], u.status === 'off' ? 'active' : 'off');
    return `Turned ${s.users[id].status === 'off' ? 'off' : 'on'} the account of ${u.name}`;
  }],

  help: [team, (s, { venue, contact }, c) => {
    c.set(['help'], { venue: clean(venue, 300), contact: clean(contact, 300) });
    return 'Edited the help card';
  }],
  saveMate: [team, (s, { mate }, c) => {
    const old = s.team.find(m => m.id === mate.id);
    const n = { id: old ? old.id : ++s.seq, role: clean(mate.role, 40), name: clean(mate.name, 60), age: clean(mate.age, 3), fact: clean(mate.fact, 120), photo: clean(mate.photo, 40) };
    need(n.role, 'Write the role.');
    if (old) c.set(['team', s.team.indexOf(old)], n); else c.add(['team'], n);
    return `${old ? 'Updated' : 'Added'} team card: ${n.role}`;
  }],
  delMate: [team, (s, { id }, c) => {
    const x = s.team.find(m => m.id === id);
    need(x, 'That card is gone.');
    c.remove(['team'], id);
    return `Removed team card: ${x.role}`;
  }],

  addPhoto: [team, (s, { fileId, cap }, c) => {
    need(fileId, 'Choose a photo.');
    c.add(['photos'], { id: ++s.seq, fileId, cap: clean(cap, 80) });
    return 'Added a photo to the album';
  }],
  delPhoto: [team, (s, { id }, c) => { c.remove(['photos'], id); return 'Removed a photo from the album'; }],

  mix: [boss, (s, { n }, c) => {
    need(!s.published, 'Crews are already published.');
    need([2, 3, 4, 5, 6].includes(n), 'Choose between 2 and 6 crews.');
    const people = delegates(s);
    need(people.length >= n, 'Approve more accounts before mixing crews.');
    const shuffle = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
    const order = [...shuffle(people.filter(p => p.type === 'MM')), ...shuffle(people.filter(p => p.type !== 'MM'))];
    const words = ['one', 'two', 'three', 'four', 'five', 'six'];
    c.set(['crews'], words.slice(0, n).map((w, i) => ({ name: `Crew ${w}`, logo: '', m: order.filter((_, k) => k % n === i).map(p => p.id) })));
    return `Mixed ${n} crews`;
  }],
  move: [boss, (s, { id, to }, c) => {
    need(s.crews && s.crews[to], 'Mix the crews first.');
    delegate(s, id);
    s.crews.forEach((cr, i) => { if (i !== to && cr.m.includes(id)) c.set(['crews', i, 'm'], cr.m.filter(x => x !== id)); });
    if (!s.crews[to].m.includes(id)) c.set(['crews', to, 'm'], [...s.crews[to].m, id]);
    return `Moved ${nameOf(s, id)} to ${s.crews[to].name}`;
  }],
  crew: [boss, (s, { i, name, logo }, c) => {
    need(s.crews && s.crews[i], 'Mix the crews first.');
    if (name !== undefined) c.set(['crews', i, 'name'], clean(name, 30) || s.crews[i].name);
    if (logo !== undefined) c.set(['crews', i, 'logo'], clean(logo, 40));
    return `Edited ${s.crews[i].name}`;
  }],
  publishCrews: [boss, (s, _, c) => {
    need(s.crews && !s.published, 'Mix the crews first.');
    c.set(['published'], true);
    return 'Published the crews';
  }],
  challenge: [boss, (s, { name, out, win }, c) => {
    const title = clean(name, 40);
    need(s.published, 'Publish the crews first.');
    need(title, 'Name the challenge.');
    need(s.crews[win], 'Choose the winning crew.');
    const key = `challenge:${title.toLowerCase()}`;
    need(!s.ledger.some(e => e.key === key), 'This challenge already has points. Undo it from History first.');
    const took = s.crews.flatMap(cr => cr.m).filter(id => !(out || []).includes(id) && s.users[id]?.status === 'active');
    need(took.length, 'Nobody is marked as taking part.');
    took.forEach(id => c.add(['ledger'], entry(s, id, 'crew', s.crews[win].m.includes(id) ? 50 : 20, title, key)));
    return `Challenge ${title}: ${took.length} took part, ${s.crews[win].name} won`;
  }],

  openVote: [boss, (s, _, c) => {
    need(!s.open.results, 'Results are already showing.');
    need(!s.open.vote || s.votes.end <= Date.now(), 'Voting is already open.');
    c.set(['open', 'vote'], true);
    c.set(['votes'], { end: Date.now() + 300000, by: {}, top: null });
    return 'Opened voting for 5 minutes';
  }],
  moreVote: [boss, (s, _, c) => {
    need(s.open.vote, 'Voting is closed.');
    c.set(['votes', 'end'], Math.max(s.votes.end, Date.now()) + 120000);
    return 'Added 2 minutes to voting';
  }],
  closeVote: [boss, (s, _, c) => {
    need(s.open.vote, 'Voting is already closed.');
    c.set(['open', 'vote'], false);
    return 'Closed voting';
  }],

  switch: [boss, (s, { key }, c) => {
    const o = s.open, on = !o[key];
    need(key in o && key !== 'vote', 'Unknown switch.');
    if (on) {
      need(!(key === 'd2' && !o.site), 'Open the site first.');
      need(!(key === 'd3' && !o.d2), 'Unlock day 2 first.');
      need(!(key === 'ended' && !o.site), 'Open the site first.');
      need(!(key === 'results' && ((o.vote && s.votes.end > Date.now()) || !Object.keys(s.votes.by).length)), 'Close a vote with at least one ballot first.');
    } else {
      need(!(key === 'site' && o.d2), 'Turn off day 2 first.');
      need(!(key === 'd2' && o.d3), 'Turn off day 3 first.');
    }
    if (key === 'results') {
      if (on) {
        const count = {};
        Object.values(s.votes.by).forEach(id => { count[id] = (count[id] || 0) + 1; });
        const sum = (id, k) => s.ledger.filter(e => e.uid === id && e.k === k).reduce((t, e) => t + e.p, 0);
        // most votes, then more quiz points, then fewer deductions
        const top = delegates(s).filter(u => count[u.id])
          .sort((a, b) => count[b.id] - count[a.id] || sum(b.id, 'quiz') - sum(a.id, 'quiz') || sum(b.id, 'deduct') - sum(a.id, 'deduct') || a.name.localeCompare(b.name))
          .slice(0, 3).map((u, i) => ({ uid: u.id, bonus: [90, 60, 30][i] }));
        top.forEach((x, i) => c.add(['ledger'], entry(s, x.uid, 'vote', x.bonus, 'The final vote', `vote:${i}`)));
        c.set(['votes', 'top'], top);
      } else {
        s.ledger.filter(e => e.key.startsWith('vote:')).forEach(e => c.remove(['ledger'], e.id));
        c.set(['votes', 'top'], null);
      }
    }
    c.set(['open', key], on);
    const names = { site: 'the site', d2: 'day 2', d3: 'day 3', results: 'the results', ended: 'the end of the voyage' };
    return `${on ? 'Turned on' : 'Turned off'} ${names[key]}`;
  }],

  clock: [boss, (s, { day, time }, c) => {
    if (!day) { c.set(['clock'], null); return 'Back to the real clock'; }
    need([1, 2, 3].includes(day) && isTime(time), 'Choose a day and a time.');
    c.set(['clock'], { day, time });
    return `Rehearsal clock: day ${day}, ${time}`;
  }],
  stageLink: [boss, (s, _, c) => {
    c.set(['stageToken'], randomBytes(12).toString('hex'));
    return 'Made a new stage screen link';
  }],
};

export function run(s, me, name, args) {
  if (name === 'undo') {
    const e = s.log.find(x => x.id === args.id);
    need(e && !e.done, 'Already undone.');
    need(me.role === 'ocp' || e.by === me.id, 'You can only undo your own changes.');
    if (!revert(s, e.ops)) throw new Fail('Undo the newer changes to this first.');
    s.log.find(x => x.id === args.id).done = true;
    return;
  }
  if (name === 'clear') {
    need(me.role === 'ocp', 'Only the OCP can do this.');
    need(!s.open.site, 'Locked once the site is open.');
    need(args.word === 'CLEAR', 'Type CLEAR to unlock.');
    Object.assign(s, { ledger: [], queue: [], arrivals: {}, answers: {}, letters: {}, votes: { end: 0, by: {}, top: null } });
    s.log.forEach(e => { e.done = true; });
    s.log.push({ id: ++s.seq, ts: Date.now(), by: me.id, who: ROLE_NAMES[me.role], text: 'Cleared rehearsal data', ops: [], done: true });
    return;
  }
  const def = Object.hasOwn(A, name) && A[name];
  need(def, 'Unknown action.');
  if (!def[0].includes(me.role)) throw new Fail('Your role cannot do this.', 403);
  const c = recorder(s);
  const text = def[1](s, args, c, me);
  const logId = ++s.seq;
  s.log.push({ id: logId, ts: Date.now(), by: me.id, who: ROLE_NAMES[me.role], text, ops: c.ops, done: false });
  if (s.log.length > 400) s.log.splice(0, s.log.length - 400);
  return { log: logId, text };
}
export { table };
