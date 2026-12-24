// Control room. The server decides what each role may see and do.
const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ROLES = { ocp: 'OCP', helper: 'OC Coach or OC VP', agenda: 'Agenda Manager', faci: 'FACI' };
const FOOT = `<footer class="foot">Built by Mohammed Tamer, LCVP F&amp;L 26.27 &amp; OCP Genesis’27</footer>`;

let D = null, version = '', page = 'home', draft = null, err = '', armed = '', poster = '', toastUndo = null, busy = false;
let ticks = [], day = 0, from = '', nCrews = 3, ch = { name: '', out: [], win: '' }, cap = '', msg = '', find = '', link = '', who = '';

async function request(action, args) {
  const res = await fetch('/api?r=admin', { method: 'POST', headers: { 'content-type': 'application/json', 'x-g27': '1' }, body: JSON.stringify({ action, args }) });
  const data = await res.json().catch(() => ({ error: 'Something went wrong. Try again.' }));
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Try again.');
  return data;
}
/** Send one change. Returns the server's answer, or null when it refused (the reason is shown). */
async function act(action, args, keepDraft) {
  if (busy) return null;
  busy = true; err = '';
  try {
    const out = await request(action, args);
    if (out.text) toast(out.text, out.log);
    return out;
  } catch (e) {
    err = e.message; toast(e.message, null);
    return null;
  } finally {
    await sync(true);
    busy = false;
    if (!keepDraft || err) draw(true);
  }
}
function toast(text, id) {
  const t = $('#toast');
  t.hidden = false; t.querySelector('span').textContent = text; toastUndo = id;
  t.querySelector('button').hidden = !id;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 6000);
}
function arm(k) { if (armed === k) { armed = ''; return true; } armed = k; draw(true); return false; }

const can = {
  arrivals: ['ocp', 'helper'], signups: ['ocp', 'helper'], jfdi: ['ocp', 'helper'], voting: ['ocp'], people: ['ocp', 'helper'], member: ['ocp', 'helper'], team: ['ocp', 'helper'], mate: ['ocp', 'helper'], quests: ['ocp', 'helper'], task: ['ocp', 'helper'], stars: ['ocp', 'helper', 'faci'], games: ['ocp', 'helper'], deduct: ['ocp', 'helper'], announce: ['ocp', 'helper'], agenda: ['ocp', 'helper', 'agenda'], session: ['ocp', 'helper', 'agenda'], crews: ['ocp'], controls: ['ocp'], memories: ['ocp', 'helper'], points: ['ocp'], organisers: ['ocp'], log: ['ocp', 'helper', 'agenda', 'faci'],
};
const TITLE = { home: 'Control room', arrivals: 'Arrivals', signups: 'New accounts', jfdi: 'JFDI', voting: 'Voting', people: 'People', member: 'Account', team: 'Team page', games: 'Mini games', mate: 'Team card', quests: 'Side quests', task: 'Edit task', stars: 'FACI stars', deduct: 'Deductions', announce: 'Announcement', agenda: 'Agenda', session: 'Edit item', crews: 'Crews', controls: 'Big switches', memories: 'Memories album', points: 'Points', organisers: 'Organisers', log: 'History' };
const tile = (to, img, name, sub, count, cls) => (can[to].includes(D.me.role) ? `<button class="tile ${cls || ''}" data-go="${to}"><img src="${ART[img]}" alt="">${count ? `<span class="count">${count}</span>` : ''}<b>${name}</b><small>${sub}</small></button>` : '');
const delegatesList = () => D.people.filter(p => p.role === 'delegate' && !p.off);
const byName = list => list.slice().sort((a, b) => a.n.localeCompare(b.n));
const field = (id, label, value, extra = '') => `<label for="${id}">${label}</label><input class="f" id="${id}" dir="auto" value="${esc(value)}" ${extra}>`;
const empty = text => `<p class="note">${text}</p>`;
const linkBox = () => (link ? `<div class="box pad"><h3>One-time link</h3><p class="note">Send it to them privately. It works for 48 hours and lets them choose a password.</p><input class="f" id="linkv" readonly value="${esc(link)}"><div style="height:8px"></div><button class="btn go wide" data-a="copy">Copy the link</button></div>` : '');

const taskList = kind => {
  const l = D.tasks.filter(t => t.kind === kind);
  return `${l.length ? `<div class="box">${l.map(t => `<div class="row"><span dir="auto">${esc(t.title)}<small>${t.pub ? 'Published' : 'Draft, hidden from delegates'}${t.first ? `, first ${esc(t.first)} only` : ''}</small></span><button class="btn" data-task="${t.id}">Edit</button><button class="btn ${t.pub ? 'on' : 'go'}" data-pub="${t.id}">${t.pub ? 'Hide' : 'Publish'}</button></div>`).join('')}</div>` : ''}<button class="btn wide" data-new="${kind}">Add a ${kind === 'JFDI' ? 'JFDI' : 'side quest'}</button>`;
};
const queue = kind => {
  const l = D.queue.filter(x => x.kind === kind);
  return l.length ? `${l.length > 1 ? `<button class="btn ${armed === 'all' + kind ? 'arm' : 'go'} wide" data-all="${kind}">${armed === 'all' + kind ? 'Tap again to confirm all' : `Confirm all ${l.length}`}</button><div style="height:8px"></div>` : ''}<div class="box">${l.map(x => `<div class="row"><span dir="auto">${esc(x.who)}<small>${esc(x.task)}${x.proof ? `, <a href="${x.proof}" target="_blank" rel="noopener">see the photo</a>` : ', no photo'}</small></span><button class="btn" data-jno="${x.id}">No</button><button class="btn go" data-jok="${x.id}">+20</button></div>`).join('')}</div>` : empty('Nothing to confirm.');
};
const challenge = () => `<h3 style="margin-top:20px">Crew challenge</h3><p class="note">Everyone who took part gets 20. Those who took part in the winning crew get 30 more.</p>${field('cn', 'Challenge name', ch.name)}<label>Who took part (tap to remove)</label><div class="chips">${D.crews.flatMap(c => c.m).map(p => `<button class="btn ${ch.out.includes(p.id) ? '' : 'on'}" aria-pressed="${!ch.out.includes(p.id)}" data-part="${p.id}">${esc(p.n)}</button>`).join('')}</div><label for="cw">Winning crew</label><select class="f" id="cw"><option value="">Choose</option>${D.crews.map((c, i) => `<option value="${i}" ${ch.win === String(i) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><div style="height:10px"></div><button class="btn go wide" data-a="score">Give the points</button>`;
const clock = () => { const s = Math.max(0, Math.round((D.votes.end - Date.now()) / 1000)); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };
setInterval(() => { const v = $('#vleft'); if (v && D?.votes) v.textContent = clock(); }, 1000);
const when = ts => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' });

const P = {
  home() {
    const days = Math.max(0, Math.ceil((Date.parse('2027-01-28T09:00:00+02:00') - Date.now()) / 864e5));
    const waiting = D.signups ? D.signups.length + D.queue.length : 0;
    const q = kind => (D.queue ? D.queue.filter(x => x.kind === kind).length : 0);
    const note = D.me.role === 'faci' ? 'Give stars straight from your phone.' : D.me.role === 'agenda' ? 'You can edit the agenda only.' : D.me.role === 'helper' ? 'You can run the day. Opening, crews, voting and point edits stay with the OCP.' : 'Red numbers are waiting for you.';
    return `<section class="bridge"><div class="sky"><h2>Genesis’27</h2><p>Suez, 28 to 30 January</p></div><div class="sea"><img src="${ART.hull}" alt=""></div><dl><div><dd class="num">${D.aboard}</dd><dt>aboard</dt></div><div><dd class="num">${waiting}</dd><dt>waiting for you</dt></div><div><dd class="num">${days}</dd><dt>days to go</dt></div></dl></section>
    ${D.clock ? `<p class="warn">Rehearsal clock is on: day ${D.clock.day}, ${D.clock.time}.</p>` : ''}<p class="note">${note}</p><div class="tiles">
    ${tile('arrivals', 'anchor', 'Arrivals', D.arrivals ? 'Saved for today' : 'Tick who came on time', 0)}
    ${tile('signups', 'b0', 'New accounts', 'Approve sign ups', D.signups?.length)}
    ${tile('jfdi', 'wheel', 'JFDI', 'Create, publish, confirm', q('JFDI'))}
    ${tile('quests', 'chest', 'Side quests', 'Riddles and break tasks', q('Side quest'))}
    ${tile('stars', 'b4', 'Stars', 'Up to 3 each per day', 0)}
    ${tile('announce', 'bell', 'Announce', 'Banner and WhatsApp image', 0)}
    ${tile('agenda', 'chart', 'Agenda', 'Times and quizzes', 0)}
    ${tile('deduct', 'crate', 'Deductions', 'Late, phone, left early', 0)}
    ${tile('people', 'b1', 'People', 'Edit, turn off, reset password', 0)}
    ${tile('team', 'flag2', 'Team page', 'Photos and fun facts', 0)}
    ${tile('games', 'boat', 'Mini games', 'Open or close', 0)}
    ${tile('crews', 'flag0', 'Crews', D.published ? 'Published' : 'Mix and name', 0, 'big')}
    ${tile('voting', 'bottle', 'Voting', 'Last day', 0, 'big')}
    ${tile('memories', 'dusk', 'Memories album', 'Photos for after', 0, 'big')}
    ${tile('controls', 'b2', 'Big switches', 'Open site, days, results', 0, 'big')}
    ${tile('organisers', 'wheel', 'Organisers', 'Accounts for the team', 0, 'big')}
    ${tile('points', 'trophy', 'Points', 'See and correct', 0, 'big')}</div><button class="btn wide" data-a="signout" style="margin-top:14px">Sign out</button>`;
  },
  arrivals() {
    if (D.arrivals) return `<p class="note">Day ${D.day} is saved: ${D.arrivals.length} people were on time. To change it, undo it from History.</p>`;
    const list = delegatesList();
    return `<p class="note">Day ${D.day}. Tick names in the order they came in. The first 5 get 60, the others who were on time get 30. Late people stay unticked.</p><input class="f" id="find" type="search" placeholder="Find a name" aria-label="Find a name" autocomplete="off" value="${esc(find)}"><div class="box">${list.map(p => { const i = ticks.indexOf(p.id); return `<div class="row" ${find && !p.n.toLowerCase().includes(find.toLowerCase()) ? 'hidden' : ''}><span dir="auto">${esc(p.n)}<small>${p.type}</small></span><button class="btn ${i >= 0 ? 'on' : ''}" aria-pressed="${i >= 0}" data-arr="${p.id}">${i >= 0 ? `#${i + 1}, +${i < 5 ? 60 : 30}` : 'On time'}</button></div>`; }).join('') || '<div class="row"><span>No approved accounts yet.</span></div>'}</div><button class="btn go wide" data-a="saveArr" ${ticks.length ? '' : 'disabled'}>Save ${ticks.length} arrivals</button>`;
  },
  signups: () => (D.signups.length ? `<p class="note">They see “waiting for approval” until you confirm. Check the type before approving.</p><div class="box">${D.signups.map(x => `<div class="row"><span dir="auto">${esc(x.n)}<small>${x.type}${x.fn ? ', ' + esc(x.fn) : ''}</small></span><button class="btn" data-rej="${x.id}">Reject</button><button class="btn go" data-ok="${x.id}">Approve</button></div>`).join('')}</div>` : empty('No one is waiting.')),
  jfdi: () => `<h3>Waiting for you</h3><p class="note">Confirm only if you saw it or saw the proof.</p>${queue('JFDI')}<h3 style="margin-top:16px">All JFDIs</h3><p class="note">Keep it to five. Publish them on day 1. They stay open all 3 days, and each person gets each one once.</p>${taskList('JFDI')}`,
  quests: () => `${D.queue.some(x => x.kind === 'Side quest') ? `<h3>Waiting for you</h3>${queue('Side quest')}` : ''}<p class="note">Riddles check themselves. Real tasks wait for your confirmation. Delegates see them in breaks only.</p>${taskList('Side quest')}`,
  task() {
    const d = draft;
    return `${field('tt', (d.kind === 'JFDI' ? 'JFDI' : 'Side quest') + ' title', d.title)}<label for="th">What they have to do</label><textarea class="f" id="th" dir="auto">${esc(d.how)}</textarea>
    ${d.kind === 'Side quest' ? `<label for="tm">How it is checked</label><select class="f" id="tm"><option value="team" ${d.mode === 'team' ? 'selected' : ''}>The team confirms it</option><option value="answer" ${d.mode === 'answer' ? 'selected' : ''}>They type the answer</option></select>${d.mode === 'answer' ? field('ta', 'Right answer', d.answer) : ''}${field('tf', 'Only the first few get points (leave empty for everyone)', d.first, 'type="number" min="1"')}` : ''}
    <p class="note" style="margin-top:8px">Worth 20 points.</p>${err ? `<p class="warn">${esc(err)}</p>` : ''}<button class="btn go wide" data-a="pubTask">${d.pub ? 'Save changes' : 'Publish'}</button><div style="height:8px"></div>${d.pub ? '' : '<button class="btn wide" data-a="saveTask">Save as draft</button><div style="height:8px"></div>'}${d.id ? `<button class="btn ${armed === 'del' ? 'arm' : ''} wide" data-a="delTask">${armed === 'del' ? 'Tap again to delete' : 'Delete'}</button>` : ''}`;
  },
  games: () => `<p class="note">They only open in breaks. Turn one off to keep it closed even then.</p><div class="box">${Object.entries(D.games).map(([k, on]) => `<div class="row"><span>${{ dock: 'Dock the ship', flags: 'Signal flags', cargo: 'Load the cargo' }[k]}<small>${on ? 'Open in breaks' : 'Closed'}</small></span><button class="btn ${on ? 'on' : 'go'}" data-game="${k}">${on ? 'Close' : 'Open'}</button></div>`).join('')}</div>`,
  people: () => `<p class="note">Passwords are never shown. A reset gives a one-time link to choose a new one.</p><div class="box">${D.people.filter(p => p.role === 'delegate').map(p => `<div class="row"><span dir="auto" style="${p.off ? 'color:var(--mute)' : ''}">${esc(p.n)}<small>${p.type}${p.fn ? ', ' + esc(p.fn) : ''}${p.off ? ', turned off' : ''}</small></span><button class="btn" data-mem="${p.id}">Edit</button></div>`).join('') || '<div class="row"><span>No approved accounts yet.</span></div>'}</div>`,
  member() {
    const p = D.people.find(x => x.id === draft.id);
    if (!p) return empty('That account is gone.');
    return `<h3 dir="auto">${esc(p.n)}</h3><label for="mt">Type</label><select class="f" id="mt">${['New Member', 'MM'].map(k => `<option ${k === draft.type ? 'selected' : ''}>${k}</option>`).join('')}</select>${draft.type === 'MM' ? field('mf', 'Function', draft.fn) : ''}<div style="height:10px"></div><button class="btn go wide" data-a="saveMem">Save</button><div style="height:8px"></div><button class="btn wide" data-a="reset">Create a password reset link</button>${linkBox()}<div style="height:8px"></div><button class="btn ${armed === 'off' ? 'arm' : p.off ? 'on' : 'red'} wide" data-a="toggle">${armed === 'off' ? 'Tap again to turn off' : p.off ? 'Turn the account back on' : 'Turn off this account'}</button>`;
  },
  organisers: () => `<p class="note">Add the OC, FACI, chairs and agenda managers here. Each gets a one-time link to choose a password. They are not in the ranking.</p><div class="box pad">${field('on', 'Name', draft?.name || '')}${field('oe', 'Email', draft?.email || '', 'type="email" autocomplete="off"')}<label for="or">Role</label><select class="f" id="or">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${draft?.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select>${err ? `<p class="warn">${esc(err)}</p>` : ''}<div style="height:10px"></div><button class="btn go wide" data-a="addOrg">Create the account</button></div>${linkBox()}<div class="box">${D.people.filter(p => p.role !== 'delegate').map(p => `<div class="row"><span dir="auto">${esc(p.n)}<small>${ROLES[p.role]}${p.off ? ', turned off' : ''}</small></span>${p.id === D.me.id ? '' : `<button class="btn" data-orglink="${p.id}">New link</button><button class="btn ${p.off ? 'on' : ''}" data-orgoff="${p.id}">${p.off ? 'Turn on' : 'Turn off'}</button>`}</div>`).join('')}</div>`,
  team: () => `<h3>Help card</h3><label for="hv" style="margin-top:0">Venue and directions</label><textarea class="f" id="hv" dir="auto">${esc(draft?.venue ?? D.help.venue)}</textarea><label for="hc">Who to ask, with their number if they agree</label><textarea class="f" id="hc" dir="auto">${esc(draft?.contact ?? D.help.contact)}</textarea><div style="height:8px"></div><button class="btn go wide" data-a="saveHelp">Save the help card</button><h3 style="margin-top:16px">People</h3><p class="note">Delegates see this as photo cards. Add only what the person agreed to share.</p><button class="btn wide" data-mate="0">Add a card</button><div style="height:12px"></div>${['Chairs', 'FACI team', 'OC', 'Agenda Managers'].map((g, gi) => {
    const rank = r => (/^chair/i.test(r) ? 0 : /^faci/i.test(r) ? 1 : /^agenda/i.test(r) ? 3 : 2), l = D.team.filter(m => rank(m.role) === gi);
    return l.length ? `<h3>${g}</h3><div class="box">${l.map(m => `<div class="row"><span dir="auto">${esc(m.name || m.role)}<small>${m.name ? esc(m.role) : 'Not filled yet'}</small></span><button class="btn" data-mate="${m.id}">Edit</button></div>`).join('')}</div>` : '';
  }).join('')}`,
  mate: () => `${field('gr', 'Role', draft.role)}${field('gn', 'Name', draft.name)}${field('ga', 'Age', draft.age, 'type="number" min="16" max="60"')}<label for="gf">Fun fact</label><textarea class="f" id="gf" dir="auto" maxlength="120">${esc(draft.fact)}</textarea><label>Photo</label><div class="row box">${draft.url ? `<img class="logo" src="${draft.url}" alt="">` : '<span>No photo yet</span>'}<span></span><label class="btn file">${draft.url ? 'Change' : 'Upload'}<input type="file" accept="image/*" id="gp" aria-label="Upload photo"></label></div>${err ? `<p class="warn">${esc(err)}</p>` : ''}<button class="btn go wide" data-a="saveMate">Save</button>${draft.id ? `<div style="height:8px"></div><button class="btn ${armed === 'del' ? 'arm' : ''} wide" data-a="delMate">${armed === 'del' ? 'Tap again to remove' : 'Remove this card'}</button>` : ''}`,
  voting() {
    const v = D.votes, total = v.done + v.left.length;
    if (D.open.vote && v.end > Date.now()) return `<div class="box pad"><h3>Voting is open</h3><p class="num" style="font-size:56px" id="vleft">${clock()}</p><p class="note" style="margin:0">${v.done} of ${total} voted. Nobody, you included, sees who they chose.</p></div><button class="btn wide" data-a="more">Add 2 minutes</button><div style="height:8px"></div><button class="btn red wide" data-a="close">${armed === 'close' ? 'Tap again to close voting' : 'Close voting now'}</button><h3 style="margin-top:16px">Still to vote</h3><div class="box">${v.left.map(p => `<div class="row"><span dir="auto">${esc(p.n)}<small>${p.type}</small></span></div>`).join('') || '<div class="row"><span>Everyone voted</span></div>'}</div>`;
    return `<p class="note">Each delegate votes once, not for themselves. It stays open for 5 minutes. The top 3 get 90, 60 and 30. A tie goes to more quiz points, then fewer deductions.</p><button class="btn ${armed === 'vopen' ? 'arm' : 'go'} wide" data-a="vopen" ${D.open.results ? 'disabled' : ''}>${armed === 'vopen' ? 'Tap again, everyone can vote' : 'Open voting for 5 minutes'}</button><p class="note" style="margin-top:10px">${v.done ? `Last vote: ${v.done} of ${total}. Opening again starts a new vote. Show the results from Big switches.` : ''}</p>`;
  },
  stars: () => `<p class="note">10 points a star, 3 stars at most per person each day.</p><input class="f" id="find" type="search" placeholder="Find a name" aria-label="Find a name" autocomplete="off" value="${esc(find)}"><div class="box">${delegatesList().map(p => `<div class="row" ${find && !p.n.toLowerCase().includes(find.toLowerCase()) ? 'hidden' : ''}><span dir="auto">${esc(p.n)}<small>${'★'.repeat(p.stars)}${'☆'.repeat(Math.max(0, 3 - p.stars))}</small></span><button class="btn go" data-star="${p.id}" ${p.stars >= 3 ? 'disabled' : ''}>Give a star</button></div>`).join('') || '<div class="row"><span>No approved accounts yet.</span></div>'}</div>`,
  deduct: () => `<p class="note">At most 30 off per day, and a total never goes below 0. Only that person sees the reason.</p><label for="who">Person</label><select class="f" id="who">${delegatesList().map(p => `<option value="${p.id}" ${String(p.id) === who ? 'selected' : ''}>${esc(p.n)}</option>`).join('')}</select><label>Reason</label><div class="box">${[['late', 'Late to a session', 10], ['phone', 'Phone during a session', 10], ['left', 'Left without permission', 20]].map(([k, r, v]) => `<div class="row"><span>${r}</span><button class="btn red" data-ded="${k}">−${v}</button></div>`).join('')}</div>`,
  announce: () => `<label for="msg">Message (English or Arabic)</label><textarea class="f" id="msg" dir="auto" maxlength="140" placeholder="Lunch is served on the ground floor.">${esc(msg)}</textarea><p class="note" style="margin-top:8px">Don't send during a session, people should be listening.</p><div class="banner"><img src="${ART.bell}" alt=""><span id="prev" dir="auto">${esc(msg || 'Preview of the banner')}</span></div><button class="btn go wide" data-a="send">Show the banner to everyone</button><div style="height:8px"></div><button class="btn wide" data-a="poster">Make the WhatsApp image</button>${poster ? `<img class="poster" src="${poster}" alt="Announcement image"><a class="btn go wide" href="${poster}" download="genesis27-announcement.jpg" style="display:flex;align-items:center;justify-content:center;text-decoration:none">Download JPG</a>` : ''}${D.news.length ? `<h3 style="margin-top:16px">Sent</h3><div class="box">${D.news.map(n => `<div class="row"><span dir="auto">${esc(n.msg)}<small>${when(n.ts)}</small></span></div>`).join('')}</div>` : ''}`,
  agenda() {
    const d = day || D.day, l = D.agenda.filter(a => a.day === d);
    return `<div class="seg three">${[1, 2, 3].map(n => `<button class="${n === d ? 'sel' : ''}" data-day="${n}">Day ${n}</button>`).join('')}</div>${l.length ? `<div class="box pad"><label for="late" style="margin-top:0">Running late? Move everything from</label><select class="f" id="late">${[...new Set(l.map(a => a.t))].map(t => `<option value="${t}" ${t === from ? 'selected' : ''}>${t}, ${esc(l.find(a => a.t === t).n)}</option>`).join('')}</select><div class="opts">${[5, 10, 15].map(m => `<button class="btn" style="flex:1" data-late="${m}">+${m} min</button>`).join('')}</div></div><div class="box">${l.map(a => `<div class="row"><b class="time">${a.t}<small>${a.e}</small></b><span dir="auto">${esc(a.n)}<small>${a.k}, ${a.tr}${a.room ? ', ' + esc(a.room) : ''}${a.act.type ? `, ${a.act.type === 'link' ? 'link' : 'letter'} ${a.apub ? 'published' : 'hidden'}` : ''}${a.k === 'Session' ? `<br>${a.f.length ? esc(a.f.join(' and ')) : 'No FACI yet'}<br>${a.quiz ? (a.pub ? 'Quiz published' : 'Quiz not published') : 'No quiz yet'}` : ''}</small></span><button class="btn" data-edit="${a.id}">Edit</button></div>`).join('')}</div>` : empty('Nothing on this day yet.')}<button class="btn go wide" data-edit="0">Add an item</button>`;
  },
  session() {
    const d = draft;
    return `${field('n', `Title (day ${d.day})`, d.n)}<div class="opts"><div style="flex:1">${field('t', 'Starts at', d.t, 'type="time"')}</div><div style="flex:1">${field('e', 'Ends at', d.e, 'type="time"')}</div></div>${field('rm', 'Room', d.room)}<label for="tr">Track</label><select class="f" id="tr">${['All', 'New Members', 'MMs'].map(k => `<option ${k === d.tr ? 'selected' : ''}>${k}</option>`).join('')}</select><label for="k">Type</label><select class="f" id="k">${['Session', 'Plenary', 'Break'].map(k => `<option ${k === d.k ? 'selected' : ''}>${k}</option>`).join('')}</select>
    ${d.k === 'Session' ? `<h3 style="margin-top:16px">FACI</h3><p class="note">Pick one or two. Names come from the Team page.</p><div class="chips">${D.faci.map(f => { const on = d.f.includes(f); return `<button class="btn ${on ? 'on' : ''}" aria-pressed="${on}" data-fac="${esc(f)}" ${!on && d.f.length >= 2 ? 'disabled' : ''}>${esc(f)}</button>`; }).join('')}</div><h3 style="margin-top:16px">Quiz</h3><p class="note">3 questions, 3 answers each. Tick the right one. After you publish, it opens for this track when the session ends.</p>${d.q.map((q, i) => `<div class="box pad"><input class="f" dir="auto" data-q="${i}" placeholder="Question ${i + 1}" aria-label="Question ${i + 1}" value="${esc(q.q)}">${q.o.map((o, j) => `<div class="opts"><input type="radio" name="c${i}" data-c="${i}" value="${j}" ${q.c === j ? 'checked' : ''} aria-label="Answer ${j + 1} is right"><input class="f" dir="auto" data-o="${i}-${j}" placeholder="Answer ${j + 1}" aria-label="Question ${i + 1}, answer ${j + 1}" value="${esc(o)}"></div>`).join('')}</div>`).join('')}` : ''}
    <h3 style="margin-top:16px">Activity on phones</h3><label for="at">What opens for them</label><select class="f" id="at">${[['', 'Nothing'], ['link', 'A website link'], ['letter', 'A letter to yourself']].map(([v, l]) => `<option value="${v}" ${d.act.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select>${d.act.type ? `${field('al', 'Button title', d.act.title, `placeholder="${d.act.type === 'link' ? 'Open Future Me' : 'Write to yourself'}"`)}${d.act.type === 'link' ? field('au', 'Link', d.act.url, 'type="url" inputmode="url" placeholder="https://"') : '<p class="note" style="margin-top:6px">Sealed until the end. Nobody else sees it on the site.</p>'}<div style="height:8px"></div><button class="btn ${d.apub ? 'on' : 'go'} wide" data-a="pubAct">${d.apub ? 'Hide it from phones' : 'Save and publish it now'}</button>` : ''}
    <div style="height:16px"></div>${err ? `<p class="warn">${esc(err)}</p>` : ''}${d.k === 'Session' ? `<button class="btn go wide" data-a="pubQuiz">${d.pub ? 'Unpublish quiz' : 'Save and publish quiz'}</button><div style="height:8px"></div>` : ''}<button class="btn wide ${d.k === 'Session' ? '' : 'go'}" data-a="saveItem">Save</button>${d.id ? `<div style="height:8px"></div><button class="btn ${armed === 'del' ? 'arm' : ''} wide" data-a="delItem">${armed === 'del' ? 'Tap again to delete' : 'Delete this item'}</button>` : ''}`;
  },
  memories: () => `<p class="note">These photos show to everyone once you end the voyage. Only add photos people are happy to have shared.</p>${field('pc', 'Caption for the next photo', cap)}<label class="btn file go wide" style="display:flex;align-items:center;justify-content:center;margin:10px 0">Add photo<input type="file" accept="image/*" id="ph" aria-label="Add photo"></label>${D.photos.length ? `<div class="box">${D.photos.map(p => `<div class="row"><img class="logo" src="${p.url}" alt=""><span style="flex:1" dir="auto">${esc(p.cap || 'No caption')}</span><button class="btn" data-rmp="${p.id}">Remove</button></div>`).join('')}</div>` : empty('No photos yet.')}`,
  crews() {
    const total = D.aboard, lo = Math.floor(total / nCrews);
    return `<p class="note">Mixing spreads MMs and New Members evenly. Nobody sees the crews until you publish.</p>${D.published ? '' : `<label style="margin-top:0">How many crews?</label><div class="opts">${[2, 3, 4, 5, 6].map(n => `<button class="btn ${n === nCrews ? 'on' : ''}" style="flex:1" aria-pressed="${n === nCrews}" data-ncrew="${n}">${n}</button>`).join('')}</div><p class="note" style="margin-top:6px">${total} people, ${total % nCrews ? `${lo} or ${lo + 1}` : lo} in each crew.</p>`}<button class="btn go wide" data-a="mix" ${D.published ? 'disabled' : ''}>${D.crews ? 'Mix again' : 'Mix'} into ${D.published ? D.crews.length : nCrews} crews</button><div style="height:12px"></div>${D.crews ? D.crews.map((c, i) => `<div class="box"><div class="pad"><label for="cr${i}" style="margin-top:0">Crew name</label><input class="f" id="cr${i}" dir="auto" data-crew="${i}" value="${esc(c.name)}"></div><div class="row"><span>Crew flag<small>Upload their logo, or keep this flag</small></span><img class="logo" style="object-fit:contain;border:0;height:54px" src="${c.url || ART['flag' + i]}" alt="Flag of ${esc(c.name)}"><label class="btn file">${c.logo ? 'Change' : 'Upload'}<input type="file" accept="image/*" data-logo="${i}" aria-label="Upload logo for crew ${i + 1}"></label></div>${c.m.map(p => `<div class="row"><span dir="auto">${esc(p.n)}<small>${p.type}</small></span><select class="move" data-move="${p.id}" aria-label="Move ${esc(p.n)} to another crew">${D.crews.map((o, j) => `<option value="${j}" ${i === j ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></div>`).join('')}</div>`).join('') + `<button class="btn ${armed === 'pub' ? 'arm' : 'red'} wide" data-a="publish" ${D.published ? 'disabled' : ''}>${D.published ? 'Published' : armed === 'pub' ? 'Tap again, everyone will see them' : 'Publish crews'}</button>` : ''}${D.published ? challenge() : ''}`;
  },
  controls() {
    const c = D.clock || { day: 1, time: '09:00' };
    const stage = D.stageToken ? `${location.origin}/stage?k=${D.stageToken}` : '';
    return `<p class="note">Each switch asks twice. Everything here is recorded.</p><div class="box">${[['site', 'Open the site', 'Planned for Thu 28 Jan, 09:00'], ['d2', 'Unlock day 2', 'Day 1 stays visible'], ['d3', 'Unlock day 3', 'Days 1 and 2 stay visible'], ['results', 'Show the results', 'Top 3 by votes get 90, 60, 30'], ['ended', 'End the voyage', 'Voyage cards, letters and the album']].map(([k, n, h]) => `<div class="row"><span>${n}<small>${h}</small></span><button class="btn ${armed === k ? 'arm' : D.open[k] ? 'on' : ''}" data-sw="${k}">${armed === k ? 'Tap again' : D.open[k] ? 'On' : 'Off'}</button></div>`).join('')}</div>
    <h3 style="margin-top:20px">Stage screen</h3>${stage ? `<p class="note">Open this on the projector laptop.</p><input class="f" id="linkv" readonly value="${esc(stage)}"><div style="height:8px"></div><button class="btn wide" data-a="copy">Copy the link</button><div style="height:8px"></div>` : ''}<button class="btn wide" data-a="stage">${stage ? 'Make a new link (old one stops)' : 'Create the stage link'}</button>
    <h3 style="margin-top:20px">Rehearsal clock</h3><p class="note">Pretend it is another day and time, to test breaks, quizzes and arrivals. ${D.clock ? 'It is ON now.' : 'It is off.'}</p><div class="opts"><select class="f" id="cd1" aria-label="Rehearsal day">${[1, 2, 3].map(n => `<option value="${n}" ${c.day === n ? 'selected' : ''}>Day ${n}</option>`).join('')}</select><input class="f" id="ct" type="time" value="${c.time}" aria-label="Rehearsal time"></div><button class="btn wide" data-a="clock">Set the rehearsal clock</button>${D.clock ? '<div style="height:8px"></div><button class="btn go wide" data-a="realclock">Back to the real clock</button>' : ''}
    <h3 style="margin-top:20px">Clear rehearsal data</h3><p class="note">Removes points, arrivals, stars, deductions, answers, letters and waiting tasks. Accounts and the agenda stay. Locked once the site is open.</p>${field('clr', 'Type CLEAR to unlock', '', `autocomplete="off" ${D.open.site ? 'disabled' : ''}`)}<div style="height:8px"></div><button class="btn red wide" data-a="clear" id="clrb" disabled>Clear rehearsal data</button>`;
  },
  points: () => `<p class="note">A correction adds a new line to History. Old lines are never deleted.</p><div class="box">${delegatesList().sort((a, b) => b.pts - a.pts).map(p => `<div class="row"><span dir="auto">${esc(p.n)}<small>${p.type}</small></span><b class="num" style="font-size:24px;width:44px;text-align:right">${p.pts}</b><button class="btn" data-adj="${p.id}" data-v="-10" ${p.pts < 10 ? 'disabled' : ''}>−10</button><button class="btn" data-adj="${p.id}" data-v="10">+10</button></div>`).join('') || '<div class="row"><span>No approved accounts yet.</span></div>'}</div>`,
  log: () => (D.log.length ? `<div class="box">${D.log.map(e => `<div class="row"><span dir="auto" style="${e.done ? 'text-decoration:line-through;color:var(--mute)' : ''}">${esc(e.text)}<small>by ${e.who}, ${when(e.ts)}</small></span><button class="btn" data-undo="${e.id}" ${e.done ? 'disabled' : ''}>${e.done ? 'Undone' : 'Undo'}</button></div>`).join('')}</div>` : empty('Nothing yet. Every action you take shows here with an undo button.')),
};

function draw(keep) {
  const v = $('#view');
  if (!D || D.gate) return gate();
  if (page !== 'home' && !can[page].includes(D.me.role)) page = 'home';
  $('#title').textContent = TITLE[page];
  $('#sub').textContent = `${D.me.name}, ${ROLES[D.me.role]}`;
  $('#back').hidden = page === 'home';
  $('#hist').hidden = page === 'log';
  const y = v.scrollTop;
  v.innerHTML = P[page]() + FOOT;
  $('#app').dataset.page = page;
  v.scrollTop = keep ? y : 0;
}
function gate() {
  $('#back').hidden = $('#hist').hidden = true;
  $('#title').textContent = 'Control room';
  $('#sub').textContent = 'Genesis’27 admin';
  const text = D?.gate === 'notstaff' ? 'This account is a delegate account. The control room is for the organising team.' : 'Sign in with your organiser account.';
  $('#view').innerHTML = `<p class="note">${text}</p>${D?.gate === 'notstaff' ? '<button class="btn wide" data-a="signout">Sign out</button>' : `<form id="signin" novalidate>${field('em', 'Email', '', 'type="email" autocomplete="email"')}${field('pw', 'Password', '', 'type="password" autocomplete="current-password"')}${err ? `<p class="warn">${esc(err)}</p>` : ''}<div style="height:12px"></div><button class="btn go wide">Sign in</button></form>${D?.setup ? '<p class="note" style="margin-top:12px">No OCP account yet. <a href="/">Create it from the main page.</a></p>' : ''}`}` + FOOT;
}
function go(p) {
  const move = () => { page = p; err = ''; armed = ''; link = ''; find = ''; draft = null; ticks = []; draw(); };
  if (p === page) return move();
  FX.sweep(TITLE[p] || '', move);
}

function shrink(file, max, type = 'image/jpeg') {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL(type, 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('That file is not a picture.')); };
    img.src = url;
  });
}
function makePoster(text) {
  const c = document.createElement('canvas'), im = new Image();
  c.width = 1080; c.height = 1080;
  const x = c.getContext('2d');
  im.onload = async () => {
    await document.fonts.load("900 100px 'Big Shoulders'"); await document.fonts.load('800 60px Manrope');
    x.fillStyle = '#101a36'; x.fillRect(0, 0, 1080, 1080);
    const h = (1080 * im.height) / im.width;
    x.drawImage(im, 0, 0, 1080, h);
    x.fillStyle = '#f0b928'; x.fillRect(0, h, 1080, 16);
    x.fillStyle = '#fcfbf8'; x.font = "900 110px 'Big Shoulders'"; x.textAlign = 'center'; x.fillText('Genesis’27', 540, h + 170);
    x.direction = /[\u0600-\u06FF]/.test(text) ? 'rtl' : 'ltr';
    x.font = '800 62px Manrope, sans-serif';
    const lines = [''];
    text.split(/\s+/).forEach(w => { const t = (lines[lines.length - 1] + ' ' + w).trim(); if (x.measureText(t).width > 920 && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = t; });
    const n = Math.min(lines.length, 4);
    lines.slice(0, 4).forEach((l, i) => x.fillText(l, 540, (h + 210 + 1080) / 2 - (n - 1) * 44 + 20 + i * 88, 960));
    poster = c.toDataURL('image/jpeg', 0.9);
    draw(true);
  };
  im.src = ART.banner;
}

async function sync(force) {
  try {
    const res = await fetch('/api?r=admin' + (force || !version ? '' : '&v=' + encodeURIComponent(version)));
    const next = await res.json();
    if (!res.ok) throw new Error(next.error);
    if (next.same) return;
    const was = D;
    version = next.v || '';
    D = next;
    if (force) return;
    // never redraw over a form somebody is filling in
    const typing = document.activeElement?.matches?.('#view input:not([type=search]), #view textarea, #view select');
    const form = ['session', 'task', 'mate', 'member', 'announce', 'organisers', 'team', 'memories'].includes(page);
    if (D.gate ? !was?.gate || was.gate !== D.gate : was?.gate || (!typing && !form)) draw(true);
  } catch (e) {
    if (!D) { $('#view').innerHTML = `<p class="warn">${esc(e.message)}</p>`; }
  }
}

document.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if (t.id === 'find') { find = t.value; const q = find.trim().toLowerCase(); document.querySelectorAll('#view .box .row').forEach(r => (r.hidden = !r.querySelector('span').textContent.toLowerCase().includes(q))); return; }
  if (t.id === 'msg') { msg = t.value; $('#prev').textContent = t.value || 'Preview of the banner'; poster = ''; }
  else if (page === 'session') {
    const k = { n: 'n', t: 't', e: 'e', tr: 'tr', rm: 'room' }[t.id];
    if (k) draft[k] = t.value;
    if (t.id === 'al') draft.act.title = t.value;
    if (t.id === 'au') draft.act.url = t.value;
    if (t.id === 'k') { draft.k = t.value; draw(true); }
    if (d.q !== undefined) draft.q[+d.q].q = t.value;
    if (d.o) { const [i, j] = d.o.split('-').map(Number); draft.q[i].o[j] = t.value; }
    if (d.c !== undefined) draft.q[+d.c].c = +t.value;
  } else if (page === 'task') { const k = { tt: 'title', th: 'how', tm: 'mode', ta: 'answer', tf: 'first' }[t.id]; if (k) draft[k] = t.value; if (t.id === 'tm') draw(true); }
  else if (t.id === 'clr') $('#clrb').disabled = t.value.trim() !== 'CLEAR';
  else if (t.id === 'cn') ch.name = t.value;
  else if (t.id === 'pc') cap = t.value;
  else if (t.id === 'hv' || t.id === 'hc') draft = { venue: $('#hv').value, contact: $('#hc').value };
  else if (page === 'organisers') draft = { name: $('#on').value, email: $('#oe').value, role: $('#or').value };
  else if (page === 'member' && t.id === 'mf') draft.fn = t.value;
  else if (page === 'mate') { const k = { gr: 'role', gn: 'name', ga: 'age', gf: 'fact' }[t.id]; if (k) draft[k] = t.value; }
});
document.addEventListener('change', async e => {
  const t = e.target, d = t.dataset;
  if (t.id === 'cw') ch.win = t.value;
  if (t.id === 'late') from = t.value;
  if (t.id === 'who') who = t.value;
  if (t.id === 'at') { draft.act.type = t.value; draft.apub = false; draw(true); }
  if (t.id === 'mt') { draft.type = t.value; draw(true); }
  if (d.move !== undefined) return act('move', { id: +d.move, to: +t.value });
  if (d.crew !== undefined) return act('crew', { i: +d.crew, name: t.value });
  if (t.type === 'file' && t.files[0]) {
    try {
      const data = await shrink(t.files[0], d.logo !== undefined ? 500 : t.id === 'ph' ? 1400 : 700, d.logo !== undefined ? 'image/png' : 'image/jpeg');
      const up = await act('upload', { data }, true);
      if (!up) return;
      if (t.id === 'ph') { await act('addPhoto', { fileId: up.fileId, cap: cap.trim() }); cap = ''; draw(true); }
      else if (d.logo !== undefined) await act('crew', { i: +d.logo, logo: up.fileId });
      else if (t.id === 'gp') { draft.photo = up.fileId; draft.url = data; draw(true); }
    } catch (x) { toast(x.message, null); }
  }
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'signin') return;
  e.preventDefault();
  err = '';
  const email = $('#em').value.trim(), pw = $('#pw').value;
  try {
    const res = await fetch('/api', { method: 'POST', headers: { 'content-type': 'application/json', 'x-g27': '1' }, body: JSON.stringify({ action: 'signin', args: { email, password: pw } }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    await sync(true); draw();
  } catch (x) { err = x.message; gate(); $('#em').value = email; }
});

const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const blank = () => [0, 1, 2].map(() => ({ q: '', o: ['', '', ''], c: 0 }));

document.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset, a = d.a;
  if (a === 'signout') { await fetch('/api', { method: 'POST', headers: { 'content-type': 'application/json', 'x-g27': '1' }, body: '{"action":"signout"}' }); location.reload(); return; }
  if (!D || D.gate) return;
  if (d.go) return go(d.go);
  if (b.id === 'back') return go(page === 'member' ? 'people' : page === 'mate' ? 'team' : page === 'session' ? 'agenda' : page === 'task' ? (draft.kind === 'JFDI' ? 'jfdi' : 'quests') : 'home');
  if (b.id === 'hist') return go('log');
  if (b.closest('#toast')) { $('#toast').hidden = true; return act('undo', { id: toastUndo }); }
  if (d.undo !== undefined) return act('undo', { id: +d.undo });
  if (a === 'copy') { const i = $('#linkv'); i.select(); try { await navigator.clipboard.writeText(i.value); toast('Copied.', null); } catch { toast('Press and hold the link to copy it.', null); } return; }
  if (d.arr) { const id = +d.arr, i = ticks.indexOf(id); i >= 0 ? ticks.splice(i, 1) : ticks.push(id); return draw(true); }
  if (a === 'saveArr') { if (await act('arrivals', { ids: ticks })) ticks = []; return; }
  if (d.ok || d.rej) return act('approve', { id: +(d.ok || d.rej), ok: !!d.ok });
  if (d.jok || d.jno) return act('confirm', { ids: [+(d.jok || d.jno)], ok: !!d.jok });
  if (d.all) { if (!arm('all' + d.all)) return; return act('confirm', { ids: D.queue.filter(x => x.kind === d.all).map(x => x.id), ok: true }); }
  if (d.game) return act('game', { game: d.game });
  if (d.star) return act('star', { id: +d.star });
  if (d.ded) return act('deduct', { id: +$('#who').value, reason: d.ded });
  if (d.adj) return act('adjust', { id: +d.adj, v: +d.v });
  if (a === 'send') { if (await act('announce', { text: msg })) toast('Banner sent.', null); return; }
  if (a === 'poster') { if (!msg.trim()) return toast('Write the message first.', null); return makePoster(msg.trim()); }
  if (d.day) { day = +d.day; from = ''; return draw(true); }
  if (d.edit !== undefined) {
    const x = D.agenda.find(i => i.id === +d.edit);
    draft = x ? { ...copy(x), room: x.room || '', q: x.quiz ? copy(x.quiz) : blank() } : { id: 0, day: day || D.day, n: '', t: '15:00', e: '16:00', k: 'Session', tr: 'All', room: '', f: [], pub: false, act: { type: '', title: '', url: '' }, apub: false, q: blank() };
    page = 'session'; err = ''; armed = ''; return draw();
  }
  if (d.fac) { const i = draft.f.indexOf(d.fac); if (i >= 0) draft.f.splice(i, 1); else if (draft.f.length < 2) draft.f.push(d.fac); return draw(true); }
  if (a === 'saveItem' || a === 'pubQuiz' || a === 'pubAct') {
    if (await act('saveItem', { item: { ...draft, quiz: draft.q }, publishQuiz: a === 'pubQuiz', publishAct: a === 'pubAct' }, true)) { day = draft.day; page = 'agenda'; draw(); }
    return;
  }
  if (a === 'delItem') { if (!arm('del')) return; if (await act('delItem', { id: draft.id }, true)) { page = 'agenda'; draw(); } return; }
  if (d.late) return act('late', { day: day || D.day, from: $('#late').value, m: +d.late });
  if (d.new || d.task !== undefined) {
    const x = D.tasks.find(t => t.id === +d.task);
    draft = x ? { ...x } : { id: 0, kind: d.new, title: '', how: '', mode: 'team', answer: '', first: '', pub: false };
    page = 'task'; err = ''; armed = ''; return draw();
  }
  if (d.pub) return act('toggleTask', { id: +d.pub });
  if (a === 'saveTask' || a === 'pubTask') { const kind = draft.kind; if (await act('saveTask', { task: draft, publish: a === 'pubTask' }, true)) { page = kind === 'JFDI' ? 'jfdi' : 'quests'; draw(); } return; }
  if (a === 'delTask') { if (!arm('del')) return; const kind = draft.kind; if (await act('delTask', { id: draft.id }, true)) { page = kind === 'JFDI' ? 'jfdi' : 'quests'; draw(); } return; }
  if (d.ncrew) { nCrews = +d.ncrew; return draw(true); }
  if (a === 'mix') return act('mix', { n: nCrews });
  if (a === 'publish') { if (!arm('pub')) return; return act('publishCrews', {}); }
  if (d.part) { const id = +d.part, i = ch.out.indexOf(id); i >= 0 ? ch.out.splice(i, 1) : ch.out.push(id); return draw(true); }
  if (a === 'score') { if (ch.win === '') return toast('Choose the winning crew.', null); if (await act('challenge', { name: ch.name, out: ch.out, win: +ch.win })) { ch = { name: '', out: [], win: '' }; draw(true); } return; }
  if (d.mem) { const p = D.people.find(x => x.id === +d.mem); draft = { id: p.id, type: p.type, fn: p.fn }; page = 'member'; armed = ''; link = ''; return draw(); }
  if (a === 'saveMem') { if (await act('account', draft, true)) { page = 'people'; draw(); } return; }
  if (a === 'reset' || d.orglink) { const out = await act('resetLink', { id: a === 'reset' ? draft.id : +d.orglink }, true); if (out) link = location.origin + out.link; return draw(true); }
  if (a === 'addOrg') {
    const args = { name: $('#on').value, email: $('#oe').value, role: $('#or').value };
    draft = args;
    const out = await act('organiser', args, true);
    if (out) { link = location.origin + out.link; draft = null; toast('Account created. Send the link.', null); }
    return draw(true);
  }
  if (d.orgoff) return act('toggleAccount', { id: +d.orgoff });
  if (a === 'toggle') { const p = D.people.find(x => x.id === draft.id); if (!p.off && !arm('off')) return; armed = ''; return act('toggleAccount', { id: p.id }); }
  if (a === 'saveHelp') { if (await act('help', { venue: $('#hv').value, contact: $('#hc').value })) { draft = null; draw(true); } return; }
  if (d.mate !== undefined) {
    const m = D.team.find(m => m.id === +d.mate);
    draft = m ? { ...m } : { id: 0, role: 'Team Member', name: '', age: '', fact: '', photo: '', url: '' };
    page = 'mate'; err = ''; armed = ''; return draw();
  }
  if (a === 'saveMate') { if (await act('saveMate', { mate: draft }, true)) { page = 'team'; draft = null; draw(); } return; }
  if (a === 'delMate') { if (!arm('del')) return; if (await act('delMate', { id: draft.id }, true)) { page = 'team'; draft = null; draw(); } return; }
  if (d.rmp) return act('delPhoto', { id: +d.rmp });
  if (a === 'vopen') { if (!arm('vopen')) return; return act('openVote', {}); }
  if (a === 'more') return act('moreVote', {});
  if (a === 'close') { if (!arm('close')) return; return act('closeVote', {}); }
  if (d.sw) { if (!arm(d.sw)) return; return act('switch', { key: d.sw }); }
  if (a === 'stage') return act('stageLink', {});
  if (a === 'clock') return act('clock', { day: +$('#cd1').value, time: $('#ct').value });
  if (a === 'realclock') return act('clock', { day: 0 });
  if (a === 'clear') return act('clear', { word: $('#clr').value.trim() });
});

setInterval(() => { if (!document.hidden && !busy) sync(); }, 6000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !busy) sync(); });
FX.intro('Control room');
sync(true).then(() => draw());
