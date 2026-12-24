// What a signed-in person sees on the site, and what they can do. Right answers,
// other people's letters and vote choices never leave the server.
import { Fail, now, today, unlocked, current, ended, forTrack, table, points, entry } from './core.js';

const file = id => (id ? `/api?r=file&id=${id}` : '');
const norm = v => String(v || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function view(s, me) {
  const t = now(s), c = current(s, me.type), isDelegate = me.role === 'delegate';
  const out = {
    me: { id: me.id, name: me.name, type: me.type, fn: me.fn, role: me.role, status: me.status, photo: file(me.photo) },
    open: s.open, time: t.time, day: c.day, unlocked: unlocked(s), rehearsal: !!t.rehearsal,
  };
  if (me.status !== 'active' || (isDelegate && !s.open.site)) return out;

  const mine = s.ledger.filter(e => e.uid === me.id);
  const rows = table(s);
  out.ledger = mine.map(e => ({ id: e.id, k: e.k, p: e.p, note: e.note, day: e.day, ts: e.ts }));
  out.rank = rows.map(r => ({ id: r.id, n: r.n, p: r.p, r: r.r }));
  out.news = s.news.slice(-40).reverse();
  out.breakTime = c.breakTime;

  const day = d => s.agenda.filter(a => a.day === d && forTrack(a, isDelegate ? me.type : '')).sort((a, b) => a.t.localeCompare(b.t));
  const pub = a => ({ id: a.id, day: a.day, t: a.t, e: a.e, n: a.n, k: a.k, room: a.room, faci: a.f, act: a.apub && a.act.type ? a.act : null });
  out.agenda = [1, 2, 3].filter(d => d <= unlocked(s)).flatMap(d => day(d).map(pub));
  out.cur = c.cur && c.cur.id;
  out.next = c.next && c.next.id;

  const answers = s.answers[me.id] || {};
  out.quizzes = s.agenda
    .filter(a => isDelegate && a.pub && a.quiz && forTrack(a, me.type) && ended(s, a) && a.day === c.day)
    .map(a => {
      const given = answers[a.id] || [];
      return {
        id: a.id, title: a.n, total: a.quiz.length, given: given.length,
        right: given.length === a.quiz.length ? given.filter((x, k) => x === a.quiz[k].c).length : null,
        q: given.length < a.quiz.length ? { q: a.quiz[given.length].q, o: a.quiz[given.length].o } : null,
      };
    });
  out.rightAnswers = Object.entries(answers).reduce((n, [id, list]) => {
    const item = s.agenda.find(a => String(a.id) === id);
    return n + (item?.quiz ? list.filter((x, k) => x === item.quiz[k]?.c).length : 0);
  }, 0);

  const status = task => {
    if (mine.some(e => e.key === `task:${task.id}`)) return 'ok';
    return s.queue.some(q => q.uid === me.id && q.taskId === task.id) ? 'wait' : 'open';
  };
  const taskOut = task => ({
    id: task.id, title: task.title, how: task.how, mode: task.mode, status: status(task),
    full: task.first ? s.ledger.filter(e => e.key === `task:${task.id}`).length >= +task.first : false,
    first: task.first || '',
  });
  out.jfdis = isDelegate ? s.tasks.filter(x => x.pub && x.kind === 'JFDI').map(taskOut) : [];
  out.quests = isDelegate && c.breakTime ? s.tasks.filter(x => x.pub && x.kind === 'Side quest').map(taskOut) : [];

  out.games = Object.fromEntries(Object.entries(s.games).map(([k, on]) => {
    const e = mine.find(x => x.key === `game:${k}`);
    return [k, { open: on && c.breakTime && isDelegate, score: e ? e.p : null }];
  }));

  out.crew = null;
  if (s.published && s.crews) {
    const i = s.crews.findIndex(cr => cr.m.includes(me.id));
    if (i >= 0) {
      out.crew = { name: s.crews[i].name, flag: s.crews[i].logo ? file(s.crews[i].logo) : `/assets/flag${i % 6}.webp`, members: rows.filter(r => s.crews[i].m.includes(r.id)) };
    }
  }
  out.team = s.team.map(m => ({ id: m.id, role: m.role, name: m.name, age: m.age, fact: m.fact, photo: file(m.photo) }));
  out.help = s.help;

  if (isDelegate && s.open.vote && s.votes.end > Date.now()) {
    out.vote = {
      end: s.votes.end, voted: me.id in s.votes.by,
      people: me.id in s.votes.by ? [] : rows.filter(r => r.id !== me.id).map(r => ({ id: r.id, n: r.n, type: r.type })),
    };
  }
  if (s.open.results && s.votes.top) {
    out.results = {
      top: s.votes.top.map(x => ({ n: s.users[x.uid]?.name || 'Removed account', bonus: x.bonus })),
      final: rows.map(r => ({ id: r.id, n: r.n, p: r.p, type: r.type })),
    };
  }

  const letter = s.letters[me.id];
  out.sealed = !!letter;
  if (s.open.ended) {
    out.letter = letter || '';
    out.album = s.photos.map(p => ({ url: file(p.fileId), cap: p.cap }));
  }
  return out;
}

export const actions = {
  answer(s, me, { item, choice }) {
    const a = s.agenda.find(x => x.id === item);
    if (!a || !a.pub || !a.quiz || !forTrack(a, me.type) || !ended(s, a) || a.day !== today(s)) throw new Fail('This quiz is closed.');
    const mine = (s.answers[me.id] ||= {}), given = (mine[a.id] ||= []);
    if (given.length >= a.quiz.length) throw new Fail('You already answered this quiz.');
    if (![0, 1, 2].includes(choice)) throw new Fail('Choose one of the answers.');
    given.push(choice);
    if (given.length === a.quiz.length) {
      const right = given.filter((x, k) => x === a.quiz[k].c).length;
      if (right) s.ledger.push(entry(s, me.id, 'quiz', right * 5, `Quiz: ${a.n}`, `quiz:${a.id}`));
    }
  },

  task(s, me, { id, answer, proof }) {
    const task = s.tasks.find(x => x.id === id && x.pub);
    if (!task) throw new Fail('This task is not open.');
    if (task.kind === 'Side quest' && !current(s, me.type).breakTime) throw new Fail('Side quests open in breaks.');
    const key = `task:${task.id}`;
    if (s.ledger.some(e => e.uid === me.id && e.key === key)) throw new Fail('You already have these points.');
    if (s.queue.some(q => q.uid === me.id && q.taskId === task.id)) throw new Fail('This is already waiting for the team.');
    if (task.first && s.ledger.filter(e => e.key === key).length >= +task.first) throw new Fail('Others got there first. This one is full.');
    if (task.mode === 'answer') {
      if (!` ${norm(answer)} `.includes(` ${norm(task.answer)} `)) throw new Fail('Not yet. Try again.', 422);
      s.ledger.push(entry(s, me.id, 'side', 20, task.title, key));
    } else {
      s.queue.push({ id: ++s.seq, uid: me.id, taskId: task.id, proof: proof || '' });
    }
  },

  game(s, me, { game, score }) {
    if (!(game in s.games)) throw new Fail('Unknown game.');
    if (!s.games[game] || !current(s, me.type).breakTime) throw new Fail('Games are closed right now.');
    const key = `game:${game}`, p = Math.max(0, Math.min(10, Math.round(+score || 0)));
    // only the first round scores; a zero round is stored too so it cannot be replayed for points
    if (!s.ledger.some(e => e.uid === me.id && e.key === key)) {
      const names = { dock: 'Dock the ship', flags: 'Signal flags', cargo: 'Load the cargo' };
      s.ledger.push(entry(s, me.id, 'game', p, names[game], key));
    }
  },

  vote(s, me, { pick }) {
    if (!s.open.vote || s.votes.end <= Date.now()) throw new Fail('Voting is closed.');
    if (me.id in s.votes.by) throw new Fail('You already voted.');
    const who = s.users[pick];
    if (!who || who.role !== 'delegate' || who.status !== 'active' || who.id === me.id) throw new Fail('Choose someone else.');
    s.votes.by[me.id] = who.id;
  },

  seal(s, me, { text }) {
    const t = String(text || '').trim().slice(0, 600);
    if (!t) throw new Fail('Write something before you seal it.');
    if (s.letters[me.id]) throw new Fail('Your letter is already sealed.');
    s.letters[me.id] = t;
  },

  photo(s, me, { fileId }) {
    s.users[me.id].photo = fileId;
  },
};

export { points };
