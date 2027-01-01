import { analyze, formatIn, spreadText, question, toICS, validZone } from './src/core.js';

const $ = (s) => document.querySelector(s);
const q = $('#q'), z = $('#z'), out = $('#out');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let timer = null, last = null;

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

function render() {
  clearInterval(timer);
  const text = q.value.trim(), zone = validZone(z.value) ? z.value : 'UTC';
  if (!text) { out.innerHTML = ''; last = null; return; }
  const res = analyze(text, { viewerZone: zone });
  last = res;
  if (!res.ok) { out.innerHTML = `<div class="err"><b>Could not read a date in that.</b><br>${esc(res.error)}</div>`; return; }
  const n = res.readings.length, many = n > 1, e = res.earliest;
  const rows = res.readings.map((r, i) => `<tr><td>${i + 1}${i === 0 && many ? '<span class="tag keep">keep</span>' : ''}${r.asWritten && many ? '<span class="tag lit">as written</span>' : ''}</td>`
    + `<td class="t">${esc(formatIn(zone, r.at))}</td><td>${r.why.map(esc).join('<br>')}</td>`
    + `<td class="d">${new Date(r.at).toISOString().slice(0, 16).replace('T', ' ')}Z</td><td class="d">${i ? '+' + esc(spreadText(r.at - e.at)) : '–'}</td></tr>`).join('');
  const msg = question(res);
  out.innerHTML = `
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
  <div class="acts">
    <button type="button" id="ics">Add the earliest to my calendar</button>
    ${msg ? '<button type="button" id="ask">Copy a question for the organiser</button>' : ''}
    <button type="button" id="link">Copy a link to this result</button>
  </div>
  ${msg ? `<pre class="msg" id="msg" hidden>${esc(msg)}</pre>` : ''}<p class="sr" id="said" role="status"></p>`;
  const cd = $('#cd'), tick = () => { cd.textContent = ago(e.at - Date.now()); };
  tick(); timer = setInterval(tick, 1000);
  history.replaceState(null, '', '#d=' + encodeURIComponent(text) + (zone !== mine ? '&z=' + encodeURIComponent(zone) : ''));
}

async function copy(text, btn, done) {
  try { await navigator.clipboard.writeText(text); } catch {
    const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  const old = btn.textContent; btn.textContent = done; $('#said').textContent = done; setTimeout(() => { btn.textContent = old; }, 1600);
}

out.addEventListener('click', (ev) => {
  const b = ev.target.closest('button'); if (!b || !last || !last.ok) return;
  if (b.id === 'ics') {
    const url = URL.createObjectURL(new Blob([toICS(last)], { type: 'text/calendar' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'deadline-earliest-reading.ics' });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  } else if (b.id === 'ask') { $('#msg').hidden = false; copy(question(last), b, 'Copied'); }
  else if (b.id === 'link') copy(location.href, b, 'Link copied');
});
$('#f').addEventListener('submit', (ev) => { ev.preventDefault(); render(); });
z.addEventListener('change', render);
q.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); render(); } });
document.querySelectorAll('.chips button').forEach((b) => b.addEventListener('click', () => { q.value = b.dataset.x; render(); out.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));

// open from a shared link
const h = new URLSearchParams(location.hash.slice(1));
if (h.get('z') && zones.includes(h.get('z'))) z.value = h.get('z');
if (h.get('d')) { q.value = h.get('d'); render(); }
