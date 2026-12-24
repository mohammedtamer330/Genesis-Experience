// Delegate site. Everything shown here comes from /api; nothing is decided in the browser.
const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const SIGN = `<footer class="sign"><small>Built by</small><b>Mohammed Tamer</b><span>LCVP F&amp;L 26.27 &amp; OCP Genesis’27</span></footer>`;
const FOOT = `<footer class="foot">Built by Mohammed Tamer, LCVP F&amp;L 26.27 &amp; OCP Genesis’27</footer>`;
const SRC = { arrive: 'Arrived on time', quiz: 'Quiz', star: 'FACI star', jfdi: 'JFDI', side: 'Side quest', game: 'Mini game', vote: 'Final vote', crew: 'Crew challenge', fix: 'Correction', deduct: 'Deduction' };
const medal = i => `<img src="${ART['badge' + i]}" alt="">`;

let D = null;                       // last server state
const resetToken = new URLSearchParams(location.search).get('reset');
const S = {
  gate: 'welcome', tab: 'Today', day: 0, view: 'list', play: 'now', team: 'crew', all: false, card: '', arrived: false,
  games: {}, ranks: {}, prevRank: {}, seen: 0, sail: undefined, pick: '', shown: 0,
  newsSeen: +(store.get('g27-news') || 0), newsShown: 0,
};
const form = { name: '', mail: '', type: 'New Member', fn: '', err: '', busy: false };

async function api(action, args) {
  const res = await fetch('/api', { method: 'POST', headers: { 'content-type': 'application/json', 'x-g27': '1' }, body: JSON.stringify({ action, args }) });
  const data = await res.json().catch(() => ({ error: 'Something went wrong. Try again.' }));
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Try again.');
  return data;
}
/** Run an action, show the server's message if it refuses, then reload. */
async function act(action, args, ok) {
  try { await api(action, args); if (ok) say(ok, true); await sync(true); return true; }
  catch (e) { say(e.message, true); await sync(true); return false; }
}
const sendScore = (game, score) => api('game', { game, score }).then(() => sync()).catch(e => say(e.message, true));

const total = () => (D?.ledger || []).reduce((a, e) => a + e.p, 0);
const myRank = () => D.rank?.find(r => r.id === D.me.id) || { r: '-', p: total() };
const levelAt = p => LEVELS.reduce((l, x, i) => (p >= x[1] ? i : l), 0);
/** Levels are never lost after a deduction, so use the best total reached. */
const bestLevel = () => { let t = 0, best = 0; for (const e of D.ledger || []) { t += e.p; best = Math.max(best, t); } return levelAt(best); };

function say(msg, quiet) {
  const a = $('#alert');
  a.querySelector('span').textContent = msg;
  a.classList.toggle('on', !!msg);
  const bl = $('#bell');
  bl.classList.remove('ring');
  if (msg && !quiet) { void bl.offsetWidth; bl.classList.add('ring'); }
  clearTimeout(say.t);
  if (msg) say.t = setTimeout(() => say(''), 6000);
}

/** Shrink a picked photo before it leaves the phone. */
function shrink(file, max = 900) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('That file is not a picture.')); };
    img.src = url;
  });
}

// ---- screens before the site -------------------------------------------
const cover = (title, sub) => `<section class="cover full"><img src="${ART.hero}" alt="A ship dressed with signal flags, moored in the port of Suez at sunrise"><i class="glint"></i><div class="title"><h2>${title}</h2><p>${sub}</p></div></section>`;
const band = `<div class="band gband" style="background-image:url(${ART.banner})"></div>`;
const field = (id, label, type, val, ac) => `<label for="${id}">${label}</label><input id="${id}" type="${type}" dir="auto" value="${esc(val || '')}" autocomplete="${ac || 'off'}">`;
const signout = '<button class="link" data-a="signout">Sign out</button>';

function gate() {
  const g = S.gate, back = '<button type="button" class="link" data-a="gate" data-v="welcome">Back</button>';
  const err = form.err ? `<p class="warn" role="alert">${esc(form.err)}</p>` : '';
  const submit = label => `<button class="cta" ${form.busy ? 'disabled' : ''}>${form.busy ? 'One moment' : label}</button>`;
  if (g === 'welcome') {
    return `${cover('Genesis’27', 'Suez, 28 to 30 January')}<div class="gatebtns"><button class="cta" data-a="gate" data-v="signin">Sign in</button><button class="cta sun" data-a="gate" data-v="signup">Sign up</button>${D?.setup ? '<button class="link" data-a="gate" data-v="setup">First time: create the OCP account</button>' : ''}</div>`;
  }
  if (g === 'wait') return `${band}<div class="gbody wait"><img class="bob" src="${ART.anchor}" alt=""><h2>Waiting for approval</h2><p>${esc(D.me.name)}, your sign up reached the team. This screen opens by itself as soon as someone confirms you.</p>${signout}</div>`;
  if (g === 'locked') return `${cover('You’re aboard', 'The site opens on Thursday 28 January')}<div class="gbody wait"><p>Your account is confirmed, ${esc(D.me.name)}. Come back when we sail.</p>${signout}</div>`;
  if (g === 'blocked') return `${band}<div class="gbody wait"><img class="bob" src="${ART.anchor}" alt=""><h2>This account is not active</h2><p>If you think this is a mistake, ask the OC team.</p>${signout}</div>`;
  if (g === 'reset') return `${band}<form class="gbody" data-a="reset" novalidate><h2>Choose a password</h2>${field('gpass', 'New password, 8 characters or more', 'password', '', 'new-password')}${err}${submit('Save and sign in')}</form>`;
  if (g === 'setup') return `${band}<form class="gbody" data-a="setup" novalidate><h2>OCP account</h2><p class="note">Works once. The setup code is the SETUP_CODE you added in Vercel.</p>${field('gcode', 'Setup code', 'password')}${field('gname', 'Your name', 'text', form.name, 'name')}${field('gmail', 'Email', 'email', form.mail, 'email')}${field('gpass', 'Password', 'password', '', 'new-password')}${err}${submit('Create the account')}${back}</form>`;
  const up = g === 'signup';
  return `${band}<form class="gbody" data-a="${g}" novalidate><h2>${up ? 'Join the crew' : 'Welcome back'}</h2>${up ? field('gname', 'Your name', 'text', form.name, 'name') : ''}${field('gmail', 'Email', 'email', form.mail, 'email')}${field('gpass', 'Password', 'password', '', up ? 'new-password' : 'current-password')}${up ? `<label>You are</label><div class="seg">${['New Member', 'MM'].map(t => `<button type="button" class="${form.type === t ? 'sel' : ''}" aria-pressed="${form.type === t}" data-a="type" data-v="${t}">${t}</button>`).join('')}</div>${form.type === 'MM' ? field('gfn', 'Your function', 'text', form.fn) : ''}` : ''}${err}${submit(up ? 'Send my sign up' : 'Sign in')}${up ? '' : '<p class="note" style="margin-top:10px">Forgot your password? Ask the OC team for a reset link.</p>'}${back}</form>`;
}

// ---- site sections -----------------------------------------------------
function quizBox(q) {
  if (q.given === q.total) return `<div class="box"><div class="in"><img class="prop" src="${ART.bottle}" alt=""><span class="tag rust">${esc(q.title)} quiz</span><h2>${q.right} of ${q.total} correct</h2><p class="note" style="margin:0">+${q.right * 5} points.</p></div></div>`;
  return `<div class="box"><div class="in"><img class="prop tall" src="${ART.bottle}" alt=""><div class="row lead"><span class="tag rust">${esc(q.title)} quiz</span><span class="note" style="margin:0">${q.given + 1} of ${q.total}, open until tonight</span></div><h2 dir="auto">${esc(q.q.q)}</h2></div>${q.q.o.map((t, j) => `<button class="opt" dir="auto" data-a="ans" data-v="${q.id}" data-c="${j}">${esc(t)}</button>`).join('')}</div>`;
}

function taskBox(t, quest) {
  const art = quest ? ART.chest : ART.wheel;
  const head = `<div class="box"><div class="in"><img class="prop" src="${art}" alt=""><div class="row lead"><span class="tag ${quest ? '' : 'sage'}">${quest ? 'Side quest' : 'JFDI'}</span><span class="num" style="font-size:24px">+20</span></div><h2 dir="auto">${esc(t.title)}</h2><p style="font-weight:700" dir="auto">${esc(t.how)}</p>${t.first ? `<p class="note" style="margin:4px 0 0">Only the first ${esc(t.first)} get the points.</p>` : ''}</div>`;
  if (t.status === 'ok') return `${head}<button class="cta" disabled>Done. +20 points.</button></div>`;
  if (t.status === 'wait') return `${head}<button class="cta" disabled>Waiting for an admin to confirm</button></div>`;
  if (t.full) return `${head}<button class="cta" disabled>Others got there first</button></div>`;
  if (t.mode === 'answer') return `${head}<form data-a="riddle" data-id="${t.id}"><input name="answer" dir="auto" aria-label="Your answer" placeholder="Type your answer" autocomplete="off"><button class="cta rust">Send answer</button></form></div>`;
  return `${head}<label class="proof">${S['proof' + t.id] ? 'Photo attached. Tap to change' : 'Attach a photo as proof (optional)'}<input type="file" accept="image/*" data-proof="${t.id}" aria-label="Attach proof for ${esc(t.title)}"></label><button class="cta" data-a="done" data-v="${t.id}">I did it</button></div>`;
}

function actBox(item) {
  const a = item.act;
  if (a.type === 'link') return `<div class="box"><div class="in"><img class="prop" src="${ART.boat}" alt=""><span class="tag">From your session</span><h2 dir="auto">${esc(a.title)}</h2></div><a class="cta" href="${esc(a.url)}" target="_blank" rel="noopener">Open the website</a></div>`;
  return `<div class="box"><div class="in"><img class="prop tall" src="${ART.bottle}" alt=""><span class="tag rust">Message in a bottle</span><h2 dir="auto">${esc(a.title)}</h2><p class="note" style="margin:0">${D.sealed ? 'Sealed. It opens after the closing plenary.' : 'Write to the you of three days from now. It is not shown to anyone on the site.'}</p></div>${D.sealed ? '' : `<textarea id="letter" dir="auto" maxlength="600" aria-label="Your letter" placeholder="Dear me">${esc(store.get('g27-letter') || '')}</textarea><button class="cta rust" data-a="seal">Seal the bottle</button>`}</div>`;
}

const jfLink = () => {
  const n = D.jfdis.filter(j => j.status === 'open').length;
  return D.jfdis.length ? `<button class="teamlink" data-a="play" data-v="jfdi">${n ? `${n} ${n === 1 ? 'JFDI' : 'JFDIs'} waiting for you` : 'Your JFDIs'}</button>` : '';
};
const notice = (art, title, text) => `<div class="box"><div class="in"><img class="prop" src="${art}" alt=""><h2>${title}</h2><p>${text}</p></div></div>`;
const isDelegate = () => D.me.role === 'delegate';
const openGames = () => Object.entries(D.games).filter(([, g]) => g.open);

function gamesList() {
  const list = openGames();
  if (!list.length) return notice(ART.anchor, 'Games are closed', 'Phones away in sessions. They open in the breaks.');
  return `<p class="note">Up to 10 points each, from your first round only. After that it is practice.</p>` + list.map(([k]) => {
    const g = GAMES[k], done = S.games[k] !== undefined;
    return `<div class="box"><div class="in"><img class="prop" src="${ART[g.art]}" alt=""><div class="row lead"><span class="tag">${done ? 'You scored ' + S.games[k] : 'Up to 10 points'}</span></div><h2>${g.name}</h2><p class="note" style="margin:0">${g.how}</p></div><button class="cta" data-a="game" data-v="${k}">${done ? 'Practise' : 'Play'}</button></div>`;
  }).join('');
}

const items = day => D.agenda.filter(a => a.day === day);
const sessions = day => items(day).filter(a => a.k !== 'Break');

const V = {
  Today() {
    if (D.open.ended) return memories();
    const cur = D.agenda.find(a => a.id === D.cur), nxt = D.agenda.find(a => a.id === D.next);
    let h = '';
    if (cur) {
      const mins = v => +v.slice(0, 2) * 60 + +v.slice(3);
      const pct = Math.round(((mins(D.time) - mins(cur.t)) / Math.max(1, mins(cur.e) - mins(cur.t))) * 100);
      h += `<div class="box"><div class="in"><div class="row"><b>Now</b><b>${cur.t} to ${cur.e}</b></div><h2 dir="auto">${esc(cur.n)}</h2><p>${cur.k === 'Break' ? 'Break. Use it.' : 'Phone away. Listen now, answer later.'}${cur.room ? ` <span dir="auto">${esc(cur.room)}</span>` : ''}</p><div class="bar"><i style="width:${Math.min(100, Math.max(3, pct))}%"></i></div></div></div>`;
    } else if (nxt) {
      h += `<div class="box lift"><div class="in"><span class="tag">${nxt.t}</span><h2 dir="auto">${esc(nxt.n)}</h2><p>Arrive before it starts: the first 5 get 60 points, everyone else on time gets 30.</p></div></div>`;
    } else {
      h += notice(ART.anchor, D.agenda.length ? 'That’s the day' : 'The agenda is on its way', D.agenda.length ? 'See you at the next one.' : 'The team is filling it in.');
    }
    h += items(D.day).filter(a => a.act).map(actBox).join('');
    h += D.quizzes.map(quizBox).join('');
    if (D.breakTime) h += D.quests.filter(q => q.status === 'open').map(q => taskBox(q, true)).join('');
    if (openGames().length) h += '<button class="teamlink" data-a="play" data-v="games">Mini games are open</button>';
    if (cur && nxt) h += `<p class="note">Next: <span dir="auto">${esc(nxt.n)}</span> at ${nxt.t}.</p>`;
    return h + jfLink();
  },
  Agenda() {
    const day = S.day || D.day;
    const sw = `<div class="seg">${[['list', 'List'], ['map', 'Map']].map(([k, l]) => `<button class="${S.view === k ? 'sel' : ''}" aria-pressed="${S.view === k}" data-a="view" data-v="${k}">${l}</button>`).join('')}</div>`;
    const days = `<div class="days">${[1, 2, 3].map(d => `<button class="${d === day ? 'sel' : d > D.unlocked ? 'lk' : ''}" data-a="day" data-v="${d}">Day ${d}<small>${d > D.unlocked ? 'Locked' : 'Open'}</small></button>`).join('')}</div>`;
    if (!items(day).length) return days + notice(ART.anchor, 'Nothing here yet', 'The team is filling in this day.');
    if (S.view === 'map' && sessions(day).length) return sw + days + mapView(day);
    return sw + days + '<div>' + items(day).map(a => {
      const done = day < D.day || (day === D.day && a.e <= D.time), now = a.id === D.cur;
      const act = !a.act ? '' : a.act.type === 'link' ? `<a class="agact" href="${esc(a.act.url)}" target="_blank" rel="noopener">${esc(a.act.title)}</a>` : `<button class="agact" data-a="tab" data-v="Letter">${D.sealed ? 'Your letter is sealed' : esc(a.act.title)}</button>`;
      return `<div class="ag ${a.k === 'Break' ? 'brk ' : ''}${now ? 'now' : done ? 'done' : ''}"><span class="num">${a.t}</span><span dir="auto">${a.k === 'Break' ? `<img class="mini" src="${ART.anchor}" alt="">` : ''}${esc(a.n)}<small class="room">${[a.room, a.faci.join(' and ')].filter(Boolean).map(esc).join(', ')}</small></span><em>${now ? 'Now' : done ? 'Done' : ''}</em></div>${act}`;
    }).join('') + '</div>';
  },
  Play() {
    if (!isDelegate()) return notice(ART.wheel, 'This is where delegates play', 'Organisers run it from the control room.') + '<a class="cta" href="/admin">Open the control room</a>';
    if (G && S.play === 'games') return gameView();
    const seg = `<div class="seg three">${[['now', 'Now'], ['games', 'Games'], ['jfdi', 'JFDI']].map(([k, l]) => `<button class="${S.play === k ? 'sel' : ''}" aria-pressed="${S.play === k}" data-a="play" data-v="${k}">${l}</button>`).join('')}</div>`;
    if (S.play === 'jfdi') {
      if (!D.jfdis.length) return seg + notice(ART.wheel, 'Announced on day 1', 'The list opens with the voyage and stays open all 3 days.');
      return seg + `<p class="note">Each one counts once. Do it, tap I did it, and the team confirms. ${D.jfdis.filter(j => j.status === 'ok').length} of ${D.jfdis.length} confirmed.</p>` + D.jfdis.map(t => taskBox(t)).join('');
    }
    if (S.play === 'games') return seg + gamesList();
    const h = D.quizzes.map(quizBox).join('') + D.quests.map(q => taskBox(q, true)).join('');
    return seg + (h || notice(ART.anchor, 'Nothing open right now', 'Quizzes open when a session ends. Side quests open in breaks.'));
  },
  Letter() {
    const a = D.agenda.find(x => x.act?.type === 'letter');
    return a ? actBox(a) : notice(ART.bottle, 'No bottle yet', 'It opens during one of the sessions.');
  },
  Ranks() {
    const t = D.rank;
    if (!t.some(r => r.p > 0)) return notice(ART.trophy, 'Nobody has points yet', 'The ranking starts when the day does.');
    const me = t.find(r => r.id === D.me.id), above = me && t.filter(r => r.p > me.p).pop();
    const pod = [1, 0, 2].map(i => {
      const r = t[i];
      if (!r) return '<div></div>';
      const k = Math.min(r.r, 3) - 1;
      return `<div><div class="plinth" style="height:${[104, 78, 58][k]}px;background:${['#c8890c', 'var(--petrol)', 'var(--sage)'][k]};animation-delay:${[0.3, 0.15, 0][i]}s">${i === 0 ? `<img class="cup" src="${ART.trophy}" alt="">` : ''}${r.r}</div><div class="nm" dir="auto">${esc(r.n)}</div><div class="num pt">${r.p}</div></div>`;
    }).join('');
    const mi = t.findIndex(r => r.id === D.me.id);
    const rows = t.map((r, i) => [r, i]).slice(3).filter(([, i]) => S.all || i < 10 || (mi >= 0 && Math.abs(i - mi) <= 2)).map(([r]) => {
      const m = S.prevRank[r.id] ? S.prevRank[r.id] - r.r : 0;
      return `<div class="rk ${r.id === D.me.id ? 'me' : ''}" data-n="${r.id}"><span class="num">${r.r}</span><span class="n" dir="auto">${esc(r.n)}</span><span class="mv ${m > 0 ? 'up' : m < 0 ? 'dn' : ''}">${m > 0 ? '▲ ' + m : m < 0 ? '▼ ' + -m : ''}</span><span class="num" style="width:36px;text-align:right">${r.p}</span></div>`;
    }).join('');
    return `<div class="podium">${pod}</div><div class="quay"></div>${me ? `<p class="note">${above ? `${above.p - me.p + 1} points and you pass ${esc(above.n)}.` : 'Nobody is ahead of you.'}</p>` : ''}<div id="list">${rows}</div>${t.length > 10 ? `<button class="link" data-a="all">${S.all ? 'Show the top and my place' : 'Show everyone'}</button>` : ''}`;
  },
  Team() {
    const seg = `<div class="seg teamseg">${[['crew', 'My crew'], ['org', 'Organisers']].map(([k, l]) => `<button class="${S.team === k ? 'sel' : ''}" aria-pressed="${S.team === k}" data-a="seg" data-v="${k}">${l}</button>`).join('')}</div>`;
    if (S.team === 'crew') {
      if (!D.crew) return seg + notice(ART.anchor, 'Crews are not mixed yet', 'Your crew, its flag and its members show here once the team publishes them.');
      return seg + `<div class="box crewflag"><img src="${D.crew.flag}" alt="Crew flag"><div><small>Your crew</small><h2 dir="auto">${esc(D.crew.name)}</h2></div></div>${D.crew.members.map(r => `<div class="rk ${r.id === D.me.id ? 'me' : ''}"><span class="n" dir="auto">${esc(r.n)}</span><span class="num">${r.p}</span></div>`).join('')}<p class="note">Points stay personal. Crew challenges add to each member.</p>`;
    }
    const groups = [['Chairs', /^chair/i, 0], ['FACI team', /^faci/i, 1], ['OC', null, 2], ['Agenda Managers', /^agenda/i, 3]];
    const groupOf = m => (/^chair/i.test(m.role) ? 0 : /^faci/i.test(m.role) ? 1 : /^agenda/i.test(m.role) ? 3 : 2);
    const help = `<div class="box"><div class="in"><h2>Need help?</h2><p dir="auto">${esc(D.help.venue) || 'Find anyone from the OC.'}</p>${D.help.contact ? `<p dir="auto" style="font-weight:800;margin-top:6px">${esc(D.help.contact)}</p>` : ''}</div></div>`;
    return seg + help + groups.map(([title, , gi]) => {
      const list = D.team.filter(m => groupOf(m) === gi);
      return list.length ? `<h3>${title}</h3><div class="crewgrid">${list.map((m, i) => `<button class="mate" data-a="mate" data-v="${m.id}" style="animation-delay:${i * 0.04}s">${m.photo ? `<img class="mono" src="${m.photo}" alt="" style="width:100%;object-fit:cover">` : `<i class="mono c${gi}">${esc(m.role.split(' ').map(w => w[0]).join('').slice(0, 3))}</i>`}<b dir="auto">${esc(m.name || m.role)}</b></button>`).join('')}</div>` : '';
    }).join('');
  },
  Me() {
    const pts = total(), li = bestLevel(), lv = LEVELS[li], nx = LEVELS[li + 1];
    const pct = nx ? Math.max(0, Math.min(100, Math.round(((pts - lv[1]) / (nx[1] - lv[1])) * 100))) : 100;
    const crates = D.ledger.filter(e => e.p > 0).flatMap(e => Array(Math.max(1, Math.round(e.p / 10))).fill(e.k));
    let n = 0;
    const blocks = crates.slice(0, 64).map((k, i) => `<div class="blk ${i >= S.seen ? 'new' : ''}" style="background-image:url(&quot;${ART['crate_' + k]}&quot;);animation-delay:${i >= S.seen ? 0.3 + n++ * 0.2 : 0}s"></div>`).join('');
    S.seen = crates.length;
    const quests = [...D.jfdis, ...D.quests].filter(j => j.status === 'ok').length;
    return `<section class="id"><div class="band" style="background-image:url(${ART.banner})"></div>
    <label class="photo">${D.me.photo ? `<img src="${D.me.photo}" alt="Your photo">` : AVATAR}<span>${D.me.photo ? 'Change' : 'Add photo'}</span><input type="file" accept="image/*" id="pick" aria-label="Choose your photo"></label>
    <h2 dir="auto">${esc(D.me.name)}</h2><p class="role" dir="auto">${esc(D.me.type)}${D.me.fn ? ', ' + esc(D.me.fn) : ''}</p>
    <div class="level"><div class="row"><b class="num">Level ${li + 1}, ${lv[0]}</b><b>${nx ? `${pts} / ${nx[1]}` : pts}</b></div><div class="meter"><i style="width:${pct}%"></i></div><p>${nx ? `${nx[1] - pts} points to ${nx[0]}` : 'Top level reached'}</p></div>
    <ol class="ladder">${LEVELS.map((l, i) => `<li class="${i < li ? 'got' : i === li ? 'cur' : ''}">${medal(i)}<span>${l[0]}</span></li>`).join('')}</ol>
    <dl class="stats"><div><dd class="num">${myRank().r}</dd><dt>Rank</dt></div><div><dd class="num">${D.rightAnswers}</dd><dt>Right answers</dt></div><div><dd class="num">${quests}</dd><dt>Quests</dt></div></dl></section>
    ${D.open.ended ? '<button class="teamlink" data-a="tab" data-v="End">Your voyage card</button>' : ''}<h3>Your ship</h3><div class="hold" style="height:${180 + Math.max(0, Math.ceil(pts / 50) - 2) * 28}px"><img class="ship" src="${ART.hull}" alt=""><div class="stack" role="img" aria-label="${pts} points, shown as containers">${blocks}</div></div>
    <h3>Where your points came from</h3><div class="box">${D.ledger.length ? D.ledger.slice().reverse().map(e => `<div class="led">${e.p > 0 ? `<img class="mini" style="width:38px;height:23px" src="${esc(ART['crate_' + e.k])}" alt="">` : '<i></i>'}<span>${SRC[e.k] || e.k}<small style="display:block;font-weight:500;color:var(--mute)" dir="auto">Day ${e.day}, ${esc(e.note)}</small></span><b class="num" style="font-size:22px">${e.p > 0 ? '+' : '−'}${Math.abs(e.p)}</b></div>`).join('') : '<div class="led"><span>No points yet. Your first chance is arriving on time.</span></div>'}</div>
    ${signout}`;
  },
  News() {
    return D.news.length ? `<div class="box">${D.news.map(n => `<div class="led"><span dir="auto">${esc(n.msg)}<small style="display:block;font-weight:500;color:var(--mute)">${new Date(n.ts).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' })}</small></span></div>`).join('')}</div>` : '<div class="box"><div class="in"><b>No announcements yet.</b><p class="note" style="margin:4px 0 0">Everything the team sends stays here.</p></div></div>';
  },
  Vote() { return voteScreen(); },
  End() { return endScreen(); },
};

function voteScreen() {
  if (D.results) return resultsScreen();
  if (!D.vote) return `<div class="gbody wait"><img class="bob" src="${ART.bottle}" alt=""><h2>Voting is closed</h2><p>Results show when the team reveals them.</p><button class="link" data-a="tab" data-v="Today">Back to today</button></div>`;
  if (D.vote.voted) return `<div class="gbody wait"><img class="bob" src="${ART.bottle}" alt=""><h2>Your vote is in</h2><p>Results show when the team reveals them.</p><button class="link" data-a="tab" data-v="Today">Back to today</button></div>`;
  // a fixed random order for this phone
  S.order ||= {};
  const people = D.vote.people.slice().sort((a, b) => (S.order[a.id] ??= Math.random()) - (S.order[b.id] ??= Math.random()));
  const chosen = people.find(p => p.id === +S.pick);
  return `<div class="box"><div class="in"><div class="row"><h2>Who carried the crew?</h2><b class="num" id="cd" style="font-size:34px">${left()}</b></div><p class="note" style="margin:0">Think of who took part and helped others. One vote, and you can't pick yourself.</p></div></div><div class="ballot">${people.map(r => `<button class="${chosen === r ? 'sel' : ''}" aria-pressed="${chosen === r}" data-a="pick" data-v="${r.id}">${AVATAR}<span dir="auto">${esc(r.n)}<small>${esc(r.type)}</small></span></button>`).join('')}</div><div class="sticky"><button class="cta" data-a="cast" ${chosen ? '' : 'disabled'}>${chosen ? `Vote for ${esc(chosen.n)}` : 'Choose one person'}</button></div>`;
}
const left = () => { const s = Math.max(0, Math.round(((D.vote?.end || 0) - Date.now()) / 1000)); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };
setInterval(() => { const c = $('#cd'); if (c && D?.vote) c.textContent = left(); }, 1000);

function resultsScreen() {
  const { top, final } = D.results;
  if (S.shown < top.length) {
    const places = top.map((_, i) => i).reverse();
    return `<div class="gbody wait"><h2>The vote</h2><p>Tap to open each place.</p></div><div class="reveal">${places.map((i, k) => (k < S.shown ? `<div class="box open ${k === S.shown - 1 ? 'just' : ''}"><div class="in row"><b class="num">${i + 1}</b><b dir="auto">${esc(top[i].n)}</b><b class="num">+${top[i].bonus}</b></div></div>` : `<div class="box shut"><div class="in row"><b class="num">${i + 1}</b><span>Still sealed</span></div></div>`)).join('')}</div><button class="cta" data-a="next3">Open the next place</button>`;
  }
  const nm = final.filter(r => r.type !== 'MM').slice(0, 2), mm = final.find(r => r.type === 'MM');
  const aw = (t, r) => (r ? `<div class="box award"><img src="${ART.trophy}" alt=""><div><small>${t}</small><h2 dir="auto">${esc(r.n)}</h2><b>${r.p} points</b></div></div>` : '');
  return `<h3>Genesis’27 awards</h3>${aw('Best New Member', nm[0])}${aw('Second best New Member', nm[1])}${aw('Best MM', mm)}<h3>Final ranking</h3>${final.map((r, i) => `<div class="rk ${r.id === D.me.id ? 'me' : ''}"><span class="num">${i + 1}</span><span class="n" dir="auto">${esc(r.n)}</span><span class="num">${r.p}</span></div>`).join('')}`;
}

// ---- after the conference ----------------------------------------------
let cardBusy = false;
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
async function makeCard() {
  if (cardBusy || S.card) return;
  cardBusy = true;
  try {
    await document.fonts.load("900 100px 'Big Shoulders'");
    await document.fonts.load('800 40px Manrope');
    const pts = total(), me = myRank(), lv = bestLevel();
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
    const x = c.getContext('2d');
    const [bg, hull, badge] = await Promise.all([load(ART.cardbg), load(ART.hull), load(ART['badge' + lv])]);
    x.drawImage(bg, 0, 0, 1080, 1350);
    x.textAlign = 'center'; x.fillStyle = '#fcfbf8'; x.font = '800 40px Manrope'; x.fillText('Genesis’27, Suez', 540, 110);
    x.font = "900 130px 'Big Shoulders'"; x.direction = /[\u0600-\u06FF]/.test(D.me.name) ? 'rtl' : 'ltr'; x.fillText(D.me.name, 540, 260, 960); x.direction = 'ltr';
    const bh = (170 * badge.height) / badge.width;
    x.drawImage(badge, 455, 300, 170, bh);
    [[pts, 'points'], [me.r, 'rank'], [LEVELS[lv][0], 'level']].forEach((s, i) => {
      const cx = 210 + i * 330, y = 300 + bh + 115;
      x.fillStyle = '#f0b928'; x.font = "900 100px 'Big Shoulders'"; x.fillText(s[0], cx, y, 300);
      x.fillStyle = '#fcfbf8'; x.font = '800 32px Manrope'; x.fillText(s[1], cx, y + 48);
    });
    const hw = 880, hh = (hw * hull.height) / hull.width, hy = 1250 - hh;
    x.save(); x.globalAlpha = 0.22; x.translate(0, 2 * (hy + hh * 0.93)); x.scale(1, -1); x.drawImage(hull, 100, hy, hw, hh); x.restore();
    x.drawImage(hull, 100, hy, hw, hh);
    x.fillStyle = 'rgba(30,100,128,.55)'; x.beginPath(); x.moveTo(0, 1350); x.lineTo(0, hy + hh * 0.9);
    for (let px = 0; px <= 1080; px += 60) x.quadraticCurveTo(px + 30, hy + hh * 0.9 + ((px / 60) % 2 ? 12 : -12), px + 60, hy + hh * 0.9);
    x.lineTo(1080, 1350); x.fill();
    const crates = D.ledger.filter(e => e.p > 0).flatMap(e => Array(Math.max(1, Math.round(e.p / 10))).fill(e.k)), imgs = {};
    for (const k of new Set(crates)) imgs[k] = await load(ART['crate_' + k]);
    const base = hy + hh * 0.625;
    crates.slice(0, 48).forEach((k, i) => x.drawImage(imgs[k], 335 + (i % 8) * 70, base - (Math.floor(i / 8) + 1) * 40, 70, 40));
    S.card = c.toDataURL('image/jpeg', 0.9);
    if (S.tab === 'End') render();
  } finally { cardBusy = false; }
}
function endScreen() {
  if (!S.arrived) return `<div class="gbody wait"><img class="bob" src="${ART.anchor}" alt=""><h2>The voyage is over</h2><p>Your letter and your card are waiting.</p><button class="cta" data-a="arrive">Go to your final destination</button></div>`;
  return (S.card ? `<img class="vcard" src="${S.card}" alt="Your voyage card: ${total()} points"><a class="cta" href="${S.card}" download="genesis27-voyage.jpg">Download image</a>` : '<p class="note">Drawing your card.</p>') +
    `<div class="box" style="margin-top:14px"><div class="in"><span class="tag rust">Your bottle</span>${D.letter ? `<p dir="auto" class="letter">${esc(D.letter)}</p>` : '<p class="note" style="margin:8px 0 0">You did not seal a letter.</p>'}</div></div><button class="teamlink" data-a="tab" data-v="Today">Open your memories</button>`;
}
function memories() {
  const pts = total(), done = D.jfdis.filter(j => j.status === 'ok').length, album = D.album || [];
  return `<section class="cover mem"><img src="${ART.dusk}" alt="Boats tied up in the home port at dusk, lanterns along the quay"><div class="title"><h2>Home port</h2><p>Genesis’27, Suez</p></div></section>
  <div class="mstats"><div><b class="num">${pts}</b><small>points</small></div><div><b class="num">${myRank().r}</b><small>rank</small></div><div><b class="num">${done}</b><small>JFDIs</small></div><div><b class="num">${LEVELS[bestLevel()][0]}</b><small>level</small></div></div>
  <button class="cta" data-a="tab" data-v="End">Your voyage card and letter</button>
  ${D.results ? '<button class="teamlink" data-a="tab" data-v="Vote">The awards</button>' : ''}
  <h3>The album</h3>${album.length ? album.map((p, i) => `<figure class="snap" style="--r:${[-1.2, 1, -0.6][i % 3]}deg"><img src="${p.url}" alt="${esc(p.cap)}" loading="lazy"><figcaption dir="auto">${esc(p.cap)}</figcaption></figure>`).join('') : '<p class="note">The team adds the photos here.</p>'}
  <button class="teamlink" data-a="tab" data-v="Team">Your crew and the organisers</button>`;
}

// ---- chart view --------------------------------------------------------
function portList(day) {
  const list = sessions(day), step = Math.min(86, 516 / Math.max(1, list.length - 1));
  const at = list.reduce((n, a, i) => (day < D.day || (day === D.day && a.t <= D.time) ? i : n), -1);
  return { list, step, at };
}
function mapView(day) {
  const { list, step, at } = portList(day);
  const xAt = y => { let j = LINE.findIndex(p => p[1] >= y); j = Math.max(1, j); const a = LINE[j - 1], b = LINE[j]; return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]); };
  const d = 'M' + LINE.filter(p => p[1] < 652).map(p => p.join(' ')).join('L') + `L${xAt(652)} 652`;
  const marks = list.map((a, n) => {
    const y = 50 + n * step, x = xAt(y), now = a.id === D.cur, done = !now && n <= at, last = n === list.length - 1;
    const lft = n % 2 && !last, px = Math.max(6, Math.min(264, lft ? x - 160 : x + 30));
    const name = esc(a.n.length > 16 ? a.n.slice(0, 15) + '…' : a.n);
    return `<g class="port" data-port="${a.id}" tabindex="0" role="button" aria-label="${a.t} ${esc(a.n)}">${now ? `<circle class="pulse" cx="${x}" cy="${y}" r="11"/>` : ''}<path d="M${x} ${y}H${lft ? px + 130 : px}" stroke="#fcfbf8" stroke-width="2"/>${last ? `<image href="${ART.anchor}" x="${x - 18}" y="${y - 22}" width="36" height="44"/>` : `<circle cx="${x}" cy="${y}" r="${now ? 11 : 8}" fill="${now ? '#f0b928' : done ? '#c23a2c' : '#fcfbf8'}" stroke="#101a36" stroke-width="3"/>`}
    <rect x="${px}" y="${y - 22}" width="130" height="44" fill="${now ? '#f0b928' : done ? '#101a36' : '#fcfbf8'}" stroke="#101a36" stroke-width="2.5"/><g style="fill:${done ? '#fcfbf8' : '#101a36'}"><text class="tm" x="${px + 9}" y="${y - 2}">${a.t}</text><text x="${px + 9}" y="${y + 15}">${name}</text></g></g>`;
  }).join('');
  return `<div class="sea"><svg class="chart" viewBox="0 0 400 711" role="img" aria-label="Route of day ${day} on a sea chart"><image href="${ART.chart}" width="400" height="711"/>
  <path id="route" d="${d}" fill="none" stroke="#fcfbf8" stroke-width="2.5" stroke-dasharray="2 8" opacity=".8"/><path id="wake" d="${d}" fill="none" stroke="#fcfbf8" stroke-width="7" stroke-linecap="round" opacity=".75"/>${marks}
  <g id="boat"><image href="${ART.boat}" x="-30" y="-13" width="60" height="26"/></g></svg><div id="pinfo" role="status" hidden></div></div>`;
}
function portInfo(id) {
  const a = D.agenda.find(x => x.id === id), box = $('#pinfo');
  if (!a || !box) return;
  const st = a.id === D.cur ? 'Happening now.' : a.day < D.day || (a.day === D.day && a.e <= D.time) ? 'Finished.' : 'Not started yet.';
  box.innerHTML = `<div><b class="num">${a.t}</b> <b dir="auto">${esc(a.n)}</b><p>${st} ${esc(a.room)}</p></div><button data-a="closeport">Close</button>`;
  box.hidden = false;
}
function sail() {
  const route = $('#route'), boat = $('#boat'), wake = $('#wake');
  if (!route) return;
  const len = route.getTotalLength(), { step, at } = portList(S.day || D.day), yOf = 50 + at * step;
  let target = 20;
  if (at >= 0) { target = 0; while (target < len && route.getPointAtLength(target).y < yOf) target += 2; target -= 38; }
  const from = S.sail === undefined ? 20 : S.sail, start = performance.now(), dur = 1800;
  const place = l => {
    const p = route.getPointAtLength(l), q = route.getPointAtLength(l + 3), o = route.getPointAtLength(l - 3);
    boat.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${(Math.atan2(q.y - o.y, q.x - o.x) * 180) / Math.PI})`);
    wake.style.strokeDasharray = `${l} ${len}`;
  };
  const tick = t => {
    if (!boat.isConnected) return;
    const k = Math.min(1, (t - start) / dur), e = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k), l = from + (target - from) * e;
    place(l); S.sail = l;
    if (k < 1) requestAnimationFrame(tick);
  };
  place(from);
  requestAnimationFrame(tick);
}

// ---- frame, render, sync ------------------------------------------------
function head() {
  const title = { Today: D.open.ended ? 'Memories' : `Day ${D.day}`, Agenda: 'Agenda', Play: 'Play', Ranks: 'Ranking', Me: 'You', Team: 'The team', News: 'News', Letter: 'Your letter', End: 'Home port', Vote: 'Final vote' }[S.tab];
  const unread = S.tab === 'News' ? 0 : D.news.filter(n => n.id > S.newsSeen).length;
  $('#head').innerHTML = `<div><small>Genesis’27, Suez</small><h1>${title}</h1></div><button class="inbox" data-a="tab" data-v="News" aria-label="Announcements, ${unread} new"><img src="${ART.bell}" alt="">${unread ? `<i>${unread}</i>` : ''}</button>${isDelegate() ? `<div class="score"><b class="num">${total()}</b><small>points, rank ${myRank().r}</small></div>` : '<div class="score"><a href="/admin" style="color:inherit;font-weight:800">Control room</a></div>'}`;
}

const NAMES = { welcome: 'Genesis’27', signin: 'Welcome back', signup: 'Join the crew', wait: 'Hold on', locked: 'Soon', Today: 'Today', Agenda: 'Agenda', Play: 'Play', Ranks: 'Ranks', Team: 'The team', Me: 'Your ship', News: 'News', Letter: 'Your letter', End: 'Home port', Vote: 'Vote' };
let shown = null;

function paint(animate) {
  const app = $('#app'), v = $('#view');
  app.classList.toggle('gated', !!S.gate);
  app.classList.toggle('covered', false);
  const y = v.scrollTop;
  v.classList.remove('enter');
  if (S.gate) v.innerHTML = gate() + (S.gate === 'welcome' ? SIGN : FOOT);
  else {
    if (S.tab === 'News' && D.news.length) { S.newsSeen = Math.max(...D.news.map(n => n.id)); store.set('g27-news', S.newsSeen); }
    head();
    v.innerHTML = V[S.tab]() + FOOT;
    const names = { Today: D.open.ended ? 'Memories' : 'Today' };
    $('#nav').innerHTML = Object.keys(NAV).map(k => `<button class="${k === S.tab ? 'sel' : ''}" ${k === S.tab ? 'aria-current="page"' : ''} data-a="tab" data-v="${k}">${NAV[k]}<span>${names[k] || k}</span></button>`).join('');
  }
  if (animate) { void v.offsetWidth; v.classList.add('enter'); v.scrollTop = 0; } else v.scrollTop = y;
  if (!S.gate && S.tab === 'Agenda' && S.view === 'map') sail();
  if (!S.gate && S.tab === 'Ranks') {
    document.querySelectorAll('.rk[data-n]').forEach(el => {
      const prev = S.ranks[el.dataset.n], top = el.offsetTop;
      if (prev !== undefined && prev !== top && el.animate) el.animate([{ transform: `translateY(${prev - top}px)` }, { transform: 'none' }], { duration: 600, easing: 'ease-in-out' });
      S.ranks[el.dataset.n] = top;
    });
  }
  countdown();
  settle();
}
function render(animate) {
  const k = S.gate || S.tab;
  if (k === shown) return paint(animate);
  const first = shown === null;
  shown = k;
  if (first) return paint(true);
  FX.sweep(NAMES[k] || '', () => paint(true));
}

// ---- celebration, countdown, footer ------------------------------------
const COL = ['#f0b928', '#c23a2c', '#1e6480', '#1d3c8f', '#fcfbf8'];
function burst(x, y, n) {
  for (let i = 0; i < n; i++) {
    const s = FX.el('i', 'spark');
    s.style.cssText = `left:${x}px;top:${y}px;background:${COL[i % 5]}`;
    document.body.append(s);
    const a = Math.random() * 6.28, d = 60 + Math.random() * 150;
    s.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d - 90}px) rotate(${Math.random() * 540}deg)`, opacity: 1, offset: 0.55 }, { transform: `translate(${Math.cos(a) * d * 1.2}px,${Math.sin(a) * d + 240}px) rotate(${Math.random() * 900}deg)`, opacity: 0 }], { duration: 1300 + Math.random() * 500, easing: 'cubic-bezier(.2,.6,.6,1)' }).onfinish = () => s.remove();
  }
}
function celebrate(had, hadLevel) {
  const now = total(), li = bestLevel();
  if (now <= had) return;
  const g = FX.el('div', 'gain', '+' + (now - had));
  document.body.append(g);
  g.animate([{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: 0.25 }, { transform: 'scale(1)', opacity: 1, offset: 0.7 }, { transform: 'translateY(-220px) scale(.4)', opacity: 0 }], { duration: 1400, easing: 'ease-out' }).onfinish = () => g.remove();
  burst(innerWidth / 2, innerHeight * 0.42, 36);
  if (li > hadLevel) {
    const o = FX.el('div', 'lvlup', `<img src="${ART['badge' + li]}" alt=""><b>${LEVELS[li][0]}</b><span>New level</span>`);
    o.setAttribute('role', 'status'); o.onclick = () => o.remove(); document.body.append(o);
    setTimeout(() => burst(innerWidth / 2, innerHeight * 0.5, 50), 500);
    setTimeout(() => o.remove(), 2600);
  }
}
const OPEN = Date.parse('2027-01-28T09:00:00+02:00');
function countdown() {
  const c = $('#view .cover:not(.mem)');
  if (!c || Date.now() >= OPEN) return;
  if (!$('#view .count')) c.insertAdjacentHTML('afterend', '<div class="count" role="timer" aria-label="Time until we sail">' + ['days', 'hours', 'minutes', 'seconds'].map(u => `<div><b></b><small>${u}</small></div>`).join('') + '</div>');
  const s = Math.max(0, Math.floor((OPEN - Date.now()) / 1000)), parts = [(s / 86400) | 0, ((s / 3600) | 0) % 24, ((s / 60) | 0) % 60, s % 60];
  document.querySelectorAll('#view .count b').forEach((b, i) => {
    const v = String(parts[i]).padStart(2, '0');
    if (b.textContent !== v) { b.textContent = v; b.classList.remove('tick'); void b.offsetWidth; b.classList.add('tick'); }
  });
}
setInterval(countdown, 1000);
function settle() {
  const v = $('#view'), f = $('#view .foot');
  if (!f) return;
  f.style.marginTop = '28px';
  const free = v.clientHeight - v.scrollHeight;
  if (free > 0) f.style.marginTop = 28 + free - 2 + 'px';
}

/** True while redrawing would throw away something the person is doing. */
const busyTyping = () => (G && !G.over) || (document.activeElement?.matches?.('#view input:not([type=file]), #view textarea') && document.activeElement.value) || $('#person').open;

let version = '', syncing = false;
async function sync(force) {
  if (syncing && !force) return;
  syncing = true;
  try {
    const res = await fetch('/api?r=state' + (force || !version ? '' : '&v=' + encodeURIComponent(version)));
    const next = await res.json();
    if (!res.ok) throw new Error(next.error);
    $('#offline').classList.remove('on');
    if (next.same) return;
    version = next.v || '';
    const prev = D;
    const had = prev?.ledger ? total() : null, hadLevel = prev?.ledger ? bestLevel() : 0;
    D = next;
    const was = S.gate;
    if (resetToken && !S.resetDone) S.gate = 'reset';
    else if (D.gate === 'out') S.gate = ['signin', 'signup', 'setup'].includes(S.gate) ? S.gate : 'welcome';
    else if (D.gate) S.gate = 'blocked';
    else if (D.me.status === 'pending') S.gate = 'wait';
    else if (D.me.role === 'delegate' && !D.open.site) S.gate = 'locked';
    else S.gate = null;
    if (!S.gate) {
      if (was) S.tab = 'Today';
      S.games = Object.fromEntries(Object.entries(D.games).filter(([, g]) => g.score !== null).map(([k, g]) => [k, g.score]));
      if (prev?.rank) {
        const before = Object.fromEntries(prev.rank.map(r => [r.id, r.r]));
        if (D.rank.some(r => before[r.id] !== r.r)) S.prevRank = before;
      }
      const latest = D.news[0];
      if (latest && latest.id > S.newsShown && latest.id > S.newsSeen && Date.now() - latest.ts < 600000) say(latest.msg);
      if (latest) S.newsShown = Math.max(S.newsShown, latest.id);
      if (D.vote && !D.vote.voted && !prev?.vote) { S.tab = 'Vote'; S.pick = ''; }
      if (D.results && prev && !prev.results) { S.tab = 'Vote'; S.shown = 0; }
    } else say('');
    // forms before the site are only redrawn when the screen itself changes
    if (S.gate && S.gate === was && ['signin', 'signup', 'setup', 'reset'].includes(S.gate)) return;
    if (!S.gate && !was && busyTyping()) { head(); version = ''; return; }
    render(false);
    if (had !== null && !S.gate) celebrate(had, hadLevel);
  } catch {
    $('#offline').classList.add('on');
    if (!D) setTimeout(() => sync(), 4000);
  } finally {
    syncing = false;
  }
}

document.addEventListener('input', e => {
  if (e.target.id === 'letter') store.set('g27-letter', e.target.value);
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (!t.files?.[0]) return;
  try {
    if (t.dataset.proof) { S['proof' + t.dataset.proof] = await shrink(t.files[0]); render(); }
    else if (t.id === 'pick') await act('photo', { data: await shrink(t.files[0], 600) });
  } catch (err) { say(err.message, true); }
});
document.addEventListener('submit', async e => {
  const f = e.target, kind = f.dataset.a;
  if (f.method === 'dialog') return;
  e.preventDefault();
  if (kind === 'riddle') {
    const answer = f.elements.answer.value.trim();
    if (!answer) return;
    f.elements.answer.value = '';
    f.elements.answer.blur();
    await act('task', { id: +f.dataset.id, answer }, 'Solved.');
    return;
  }
  if (form.busy) return;
  const val = id => ($('#' + id)?.value || '').trim();
  const pass = $('#gpass')?.value || '', code = $('#gcode')?.value || '';
  if ($('#gmail')) form.mail = val('gmail');
  if ($('#gname')) form.name = val('gname');
  if ($('#gfn')) form.fn = val('gfn');
  form.err = $('#gname') && !form.name ? 'Write your name.' : $('#gmail') && !/^\S+@\S+\.\S+$/.test(form.mail) ? 'Write a valid email.' : pass.length < (kind === 'signin' ? 1 : 8) ? 'Use a password of 8 characters or more.' : kind === 'signup' && form.type === 'MM' && !form.fn ? 'Write your function.' : '';
  const redraw = () => { paint(); if ($('#gpass')) $('#gpass').value = pass; if ($('#gcode')) $('#gcode').value = code; };
  if (form.err) return redraw();
  form.busy = true; redraw();
  try {
    await api(kind, { email: form.mail, password: pass, name: form.name, type: form.type, fn: form.fn, code, token: resetToken });
    form.busy = false;
    if (kind === 'reset') { S.resetDone = true; history.replaceState(null, '', '/'); }
    await sync(true);
    if (kind === 'setup') location.href = '/admin';
  } catch (err) {
    form.busy = false; form.err = err.message; redraw();
  }
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]');
  if (!b || b.tagName !== 'BUTTON') return;
  const a = b.dataset.a, v = b.dataset.v;
  if (a === 'closeport') { $('#pinfo').hidden = true; return; }
  if (a === 'gate') { S.gate = v; form.err = ''; render(true); return; }
  if (a === 'type') {
    const pass = $('#gpass').value;
    form.name = $('#gname').value; form.mail = $('#gmail').value; form.type = v;
    paint(); $('#gpass').value = pass; return;
  }
  if (a === 'signout') { await api('signout').catch(() => {}); location.href = '/'; return; }
  if (a === 'mate') {
    const m = D.team.find(x => x.id === +v), d = $('#person');
    d.innerHTML = `<div class="pf">${m.photo ? `<img src="${m.photo}" alt="" style="display:block;width:100%;aspect-ratio:4/3;object-fit:cover">` : AVATAR}</div><div class="in"><span class="tag">${esc(m.role)}</span><h2 dir="auto">${esc(m.name || 'Name coming soon')}</h2><dl>${m.age ? `<dt>Age</dt><dd>${esc(m.age)}</dd>` : ''}${m.fact ? `<dt>Fun fact</dt><dd dir="auto">${esc(m.fact)}</dd>` : ''}</dl></div><form method="dialog"><button class="cta">Close</button></form>`;
    d.showModal(); return;
  }
  if (a === 'tab') { G = null; S.tab = v; S.day = 0; if (v === 'End' && S.arrived) setTimeout(makeCard); render(true); return; }
  if (a === 'play') { S.tab = 'Play'; S.play = v; G = null; render(true); return; }
  if (a === 'game') { startGame(v); return; }
  if (a === 'gameback') { G = null; render(true); return; }
  if (a === 'view') { S.view = v; S.sail = undefined; render(true); return; }
  if (a === 'day') { if (+v > D.unlocked) say(`Day ${v} opens when the team publishes it.`, true); else { S.day = +v; S.sail = undefined; render(true); } return; }
  if (a === 'all') { S.all = !S.all; render(); return; }
  if (a === 'seg') { S.team = v; render(true); return; }
  if (a === 'pick') { S.pick = v; render(); return; }
  if (a === 'next3') { S.shown++; render(); return; }
  if (a === 'arrive') { S.arrived = true; render(); makeCard(); return; }
  b.disabled = true;
  if (a === 'ans') await act('answer', { item: +v, choice: +b.dataset.c }, 'Answer saved.');
  else if (a === 'done') await act('task', { id: +v, proof: S['proof' + v] }, 'Sent to the team.');
  else if (a === 'cast') await act('vote', { pick: +S.pick }, 'Your vote is in.');
  else if (a === 'seal') {
    const text = $('#letter').value.trim();
    if (!text) { b.disabled = false; say('Write something before you seal it.', true); return; }
    $('#letter').blur();
    if (await act('seal', { text }, 'Sealed.')) store.set('g27-letter', '');
  }
});
document.addEventListener('click', e => { const g = e.target.closest?.('.port'); if (g) portInfo(+g.dataset.port); });
document.addEventListener('keydown', e => { const g = e.target.closest?.('.port'); if (g && e.key === 'Enter') portInfo(+g.dataset.port); });
$('#alert button').onclick = () => say('');
$('#bell').src = ART.bell;
addEventListener('offline', () => $('#offline').classList.add('on'));
addEventListener('online', () => sync(true));
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
setInterval(() => { if (!document.hidden) sync(); }, 10000);
FX.intro('Suez, 28 to 30 January');
sync(true);
