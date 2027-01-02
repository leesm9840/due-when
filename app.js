import { analyze, scan, formatIn, spreadText, question, toICS, toICSMany, validZone, clearText, clearHtml, likelyMeant } from './src/core.js';

const $ = (s) => document.querySelector(s);
const q = $('#q'), z = $('#z'), out = $('#out');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let timer = null, last = null, list = null, pick = null;

// time zone list
const mine = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
let zones = [];
try { zones = Intl.supportedValuesOf('timeZone'); } catch { zones = []; }
for (const x of [mine, 'UTC', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'Asia/Kolkata', 'Asia/Seoul']) if (!zones.includes(x)) zones.push(x);
zones.sort();
z.innerHTML = zones.map((x) => `<option${x === mine ? ' selected' : ''}>${esc(x)}</option>`).join('');

function ago(ms) {
  const a = Math.abs(ms), d = Math.floor(a / 864e5), h = Math.floor((a % 864e5) / 36e5), m = Math.floor((a % 36e5) / 6e4), s = Math.floor((a % 6e4) / 1e3);
  const t = d ? `${d}d ${h}h ${m}m` : h ? `${h}h ${m}m ${String(s).padStart(2, '0')}s` : `${m}m ${String(s).padStart(2, '0')}s`;
  return ms >= 0 ? `${t} from now` : `passed ${t} ago`;
}

function axis(res, zone) {
  const rs = res.readings, a = rs[0].at, b = rs[rs.length - 1].at, span = b - a || 1;
  const short = (t) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t));
  let lastX = -99, low = false;
  const dots = rs.map((r, i) => {
    const x = 3 + ((r.at - a) / span) * 94;
    low = x - lastX < 4.5 ? !low : false; lastX = x;
    return `<i class="dot${i === 0 ? ' first' : ''}${low ? ' low' : ''}" style="left:${x.toFixed(2)}%"><b>${i + 1}</b></i>`;
  }).join('');
  const label = `Timeline of ${rs.length} readings, ${spreadText(res.spreadMs)} from first to last.`;
  return `<div class="ax" role="img" aria-label="${esc(label)}"><div class="ln"></div>${dots}</div>`
    + `<div class="ends"><span><b>1</b> ${esc(short(a))}</span><span class="gap">${esc(spreadText(res.spreadMs))}</span><span><b>${rs.length}</b> ${esc(short(b))}</span></div>`;
}

const rel = (ms) => { const a = Math.abs(ms), d = Math.floor(a / 864e5), h = Math.floor((a % 864e5) / 36e5), m = Math.floor((a % 36e5) / 6e4);
  const t = d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`; return ms >= 0 ? `in ${t}` : `passed ${t} ago`; };
const marked = (it) => (it.from > 0 || it.to < it.sentence.length)
  ? `${esc(it.sentence.slice(0, it.from))}<mark>${esc(it.sentence.slice(it.from, it.to))}</mark>${esc(it.sentence.slice(it.to))}` : esc(it.sentence);
const setHash = (text, zone) => history.replaceState(null, '', '#d=' + encodeURIComponent(text) + (zone !== mine ? '&z=' + encodeURIComponent(zone) : '') + (pick !== null ? '&i=' + pick : ''));

function render() {
  clearInterval(timer);
  const text = q.value.trim(), zone = validZone(z.value) ? z.value : 'UTC';
  q.classList.toggle('long', /\n/.test(text));
  if (!text) { out.innerHTML = ''; last = null; list = null; pick = null; return; }
  const found = scan(text, { viewerZone: zone });
  list = found.length >= 2 ? found : null;
  if (!list) { pick = null; detail(text, zone); }
  else if (pick !== null && list[pick]) detail(list[pick].text, zone, list[pick]);
  else { pick = null; showList(zone); }
  setHash(text, zone);
}

// several deadlines in one paste
function showList(zone) {
  last = null;
  const n = list.length, amb = list.filter((it) => it.res.readings.length > 1).length, now = Date.now();
  const next = list.find((it) => it.res.earliest.at >= now) || list[n - 1];
  const rows = list.map((it, i) => { const k = it.res.readings.length, e = it.res.earliest.at;
    return `<tr><td>${i + 1}</td><td class="s">${marked(it)}</td>`
      + `<td class="t">${esc(formatIn(zone, e))}<small>${esc(rel(e - now))}</small></td>`
      + `<td><span class="tag ${k > 1 ? 'many' : 'one'}">${k > 1 ? k + ' readings' : 'one reading'}</span>${k > 1 ? `<small>${esc(spreadText(it.res.spreadMs))} apart</small>` : ''}</td>`
      + `<td><button type="button" class="open" data-open="${i}" aria-label="Open deadline ${i + 1}">Open</button></td></tr>`; }).join('');
  out.innerHTML = `
  <div class="verdict">
    <div class="card ${amb ? 'warn' : 'fine'}"><h3>Found in what you pasted</h3>
      <p class="big">${n} deadlines<small>${amb ? `<b>${amb}</b> of them can be read more than one way.` : 'Each of them has one reading.'}</small></p></div>
    <div class="card"><h3>Next one (earliest reading)</h3>
      <p class="when">${esc(formatIn(zone, next.res.earliest.at))}</p><p class="count" id="cd"></p><p class="utc">${esc(next.text.length > 64 ? next.text.slice(0, 61) + '...' : next.text)}</p></div>
  </div>
  <div class="block"><h2>Every deadline, earliest reading first</h2><div class="tablewrap"><table class="list">
    <thead><tr><th>#</th><th>As written</th><th>Earliest reading in ${esc(zone)}</th><th>Readings</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <ul class="notes"><li>Listed: sentences that hold a date and a deadline word such as due, by, until, closes, 까지 or 마감. Some of them may not be deadlines.</li>
    <li>Where a sentence holds two dates, the marked part is the part that was read.</li></ul></div>
  <div class="acts">
    <button type="button" id="icsall">Add all ${n} to my calendar</button>
    <button type="button" id="link">Copy a link to this list</button>
  </div><p class="sr" id="said" role="status"></p>`;
  const cd = $('#cd'), tick = () => { cd.textContent = ago(next.res.earliest.at - Date.now()); };
  tick(); timer = setInterval(tick, 1000);
}

function detail(text, zone, item) {
  const res = analyze(text, { viewerZone: zone });
  last = res;
  const back = item ? `<p class="back"><button type="button" id="back">\u2190 All ${list.length} deadlines</button><span>${marked(item)}</span></p>` : '';
  if (!res.ok) { out.innerHTML = `${back}<div class="err"><b>Could not read a date in that.</b><br>${esc(res.error)}</div>`; return; }
  const n = res.readings.length, many = n > 1, e = res.earliest;
  const rows = res.readings.map((r, i) => `<tr><td>${i + 1}${i === 0 && many ? '<span class="tag keep">keep</span>' : ''}${r.asWritten && many ? '<span class="tag lit">as written</span>' : ''}</td>`
    + `<td class="t">${esc(formatIn(zone, r.at))}</td><td>${r.why.map(esc).join('<br>')}</td>`
    + `<td class="d">${new Date(r.at).toISOString().slice(0, 16).replace('T', ' ')}Z</td><td class="d">${i ? '+' + esc(spreadText(r.at - e.at)) : '–'}</td></tr>`).join('');
  const msg = question(res);
  out.innerHTML = `${back}
  <div class="verdict">
    <div class="card ${many ? 'warn' : 'fine'}"><h3>Verdict</h3>
      <p class="big">${many ? `${n} readings` : 'One reading'}<small>${many ? `The first and the last are <b>${esc(spreadText(res.spreadMs))}</b> apart.` : 'Nothing in this sentence can be read a second way.'}</small></p></div>
    <div class="card"><h3>${many ? 'Treat it as (earliest reading)' : 'In your time'}</h3>
      <p class="when">${esc(formatIn(zone, e.at))}</p><p class="count" id="cd"></p><p class="utc">${new Date(e.at).toISOString().slice(0, 16).replace('T', ' ')} UTC</p></div>
  </div>
  ${many ? `<div class="block"><h2>Where the readings fall</h2><div class="axis">${axis(res, zone)}</div></div>` : ''}
  ${res.issues.length ? `<div class="block"><h2>Why it can be read more than one way</h2><ul class="issues">${res.issues.map((i) => `<li><b>${esc(i.title)}</b><span>${esc(i.detail)}</span></li>`).join('')}</ul></div>` : ''}
  <div class="block"><h2>${many ? 'Every reading' : 'The reading'}</h2><div class="tablewrap"><table>
    <thead><tr><th>#</th><th>In ${esc(zone)}</th><th>Read as</th><th>UTC</th><th>After #1</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${res.notes.length ? `<ul class="notes">${res.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>
  ${fixBlock(res, zone)}
  <div class="acts">
    <button type="button" id="ics">Add the earliest to my calendar</button>
    ${msg ? '<button type="button" id="ask">Copy a question for the organiser</button>' : ''}
    <button type="button" id="link">Copy a link to this result</button>
  </div>
  ${msg ? `<pre class="msg" id="msg" hidden>${esc(msg)}</pre>` : ''}<p class="sr" id="said" role="status"></p>`;
  const cd = $('#cd'), tick = () => { cd.textContent = ago(e.at - Date.now()); };
  tick(); timer = setInterval(tick, 1000);
  fillFix(zone);
}

// the writer's side: choose the moment that was meant, get a sentence with one reading
function fixBlock(res, zone) {
  const rs = res.readings, lit = likelyMeant(res);
  const opts = rs.map((r, i) => `<option value="${i}"${i === lit ? ' selected' : ''}>${i + 1}. ${esc(formatIn(zone, r.at))}: ${esc(r.why.join(', '))}</option>`).join('');
  return `<div class="block fix"><h2>Is this your deadline? Write it so nobody can misread it</h2>
    ${rs.length > 1 ? `<label class="zone" for="meant">The moment you mean (change it if this is not it)<select id="meant">${opts}</select></label>` : ''}
    <p class="clear" id="clear"></p><p class="ok" id="clearok"></p>
    <div class="acts"><button type="button" id="cpclear">Copy this sentence</button><button type="button" id="cphtml">Copy it for a web page</button></div>
    <p class="fine">The web page version also shows each visitor the deadline in their own time. It loads nothing from anywhere.</p></div>`;
}
let fixed = null;
function fillFix(zone) {
  const el = $('#meant'), r = last.readings[el ? +el.value : 0];
  fixed = clearText(r.at, r.tz);
  const back = analyze(fixed.text, { viewerZone: zone }), good = back.readings.length === 1 && back.earliest.at === fixed.at;
  $('#clear').textContent = 'Deadline: ' + fixed.text;
  $('#clearok').textContent = (good ? 'Read back by this page: one reading.' : 'Read back by this page: still more than one reading.')
    + (fixed.moved ? ' Midnight was moved one minute earlier, so that the date printed is the day the deadline belongs to.' : '');
}

async function copy(text, btn, done) {
  try { await navigator.clipboard.writeText(text); } catch {
    const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  const old = btn.textContent; btn.textContent = done; $('#said').textContent = done; setTimeout(() => { btn.textContent = old; }, 1600);
}

const save = (body, name) => {
  const url = URL.createObjectURL(new Blob([body], { type: 'text/calendar' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
};
out.addEventListener('click', (ev) => {
  const b = ev.target.closest('button'); if (!b) return;
  if (b.dataset.open !== undefined) { pick = +b.dataset.open; render(); out.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (b.id === 'back') { pick = null; render(); return; }
  if (b.id === 'icsall' && list) { save(toICSMany(list), 'deadlines-earliest-readings.ics'); return; }
  if (b.id === 'link') { copy(location.href, b, 'Link copied'); return; }
  if (!last || !last.ok) return;
  if (b.id === 'ics') save(toICS(last), 'deadline-earliest-reading.ics');
  else if (b.id === 'cpclear') copy('Deadline: ' + fixed.text, b, 'Copied');
  else if (b.id === 'cphtml') copy(clearHtml(fixed), b, 'Copied');
  else if (b.id === 'ask') { $('#msg').hidden = false; copy(question(last), b, 'Copied'); }
});
out.addEventListener('change', (ev) => { if (ev.target.id === 'meant') fillFix(z.value); });
const fresh = () => { pick = null; render(); };
$('#f').addEventListener('submit', (ev) => { ev.preventDefault(); fresh(); });
z.addEventListener('change', render);
q.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && !/\n/.test(q.value)) { ev.preventDefault(); fresh(); } });
q.addEventListener('paste', () => setTimeout(() => { if (/\n/.test(q.value)) { q.rows = Math.min(9, q.value.split('\n').length + 1); fresh(); } }, 0));
document.querySelectorAll('.chips button').forEach((b) => b.addEventListener('click', () => {
  q.value = b.dataset.x; q.rows = Math.min(9, Math.max(2, q.value.split('\n').length + 1)); fresh(); out.scrollIntoView({ behavior: 'smooth', block: 'start' });
}));

// open from a shared link
const h = new URLSearchParams(location.hash.slice(1));
if (h.get('z') && zones.includes(h.get('z'))) z.value = h.get('z');
if (h.get('d')) { q.value = h.get('d'); q.rows = Math.min(9, Math.max(2, q.value.split('\n').length + 1)); if (/^\d+$/.test(h.get('i') || '')) pick = +h.get('i'); render(); }
