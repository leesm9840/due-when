// Due When? — core: parse a deadline sentence, list every reasonable reading, pick the earliest.
// No dependencies. Time zone math uses the browser's / Node's own Intl database.

const MIN = 60000, HOUR = 3600000, DAY = 86400000;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dtfCache = new Map();

export function offsetAt(zone, utcMs) {
  let f = dtfCache.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    dtfCache.set(zone, f);
  }
  const p = {};
  for (const x of f.formatToParts(new Date(utcMs))) p[x.type] = +x.value;
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - utcMs) / MIN);
}

// wall clock (y, m, d, minutes after 00:00; may be 1440 for "end of day") -> UTC ms
export function wallToUtc(y, m, d, mins, tz) {
  const wall = Date.UTC(y, m - 1, d, 0, mins);
  if (tz.off !== undefined) return wall - tz.off * MIN;
  const guess = wall - offsetAt(tz.zone, wall) * MIN;
  return wall - offsetAt(tz.zone, guess) * MIN;
}

export function validZone(z) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: z }); return true; } catch { return false; }
}

const fmtOff = (off) => {
  const s = off < 0 ? '−' : '+', a = Math.abs(off);
  return 'UTC' + s + Math.floor(a / 60) + (a % 60 ? ':' + String(a % 60).padStart(2, '0') : '');
};

// Abbreviations. Each entry: list of meanings. `region` + `kind` let us notice "EST" written on a summer date.
const Z = (name, off, region, kind) => ({ name, off, region, kind });
export const ABBR = {
  UTC: [Z('UTC', 0)], GMT: [Z('Greenwich Mean Time', 0, 'Europe/London', 'std')],
  EST: [Z('Eastern Standard Time', -300, 'America/New_York', 'std')],
  EDT: [Z('Eastern Daylight Time', -240, 'America/New_York', 'dst')],
  CST: [Z('Central Standard Time (US)', -360, 'America/Chicago', 'std'), Z('China Standard Time', 480)],
  CDT: [Z('Central Daylight Time (US)', -300, 'America/Chicago', 'dst')],
  MST: [Z('Mountain Standard Time', -420, 'America/Denver', 'std')],
  MDT: [Z('Mountain Daylight Time', -360, 'America/Denver', 'dst')],
  PST: [Z('Pacific Standard Time', -480, 'America/Los_Angeles', 'std')],
  PDT: [Z('Pacific Daylight Time', -420, 'America/Los_Angeles', 'dst')],
  AKST: [Z('Alaska Standard Time', -540, 'America/Anchorage', 'std')], HST: [Z('Hawaii Standard Time', -600)],
  AST: [Z('Atlantic Standard Time', -240), Z('Arabia Standard Time', 180)],
  BST: [Z('British Summer Time', 60, 'Europe/London', 'dst'), Z('Bangladesh Standard Time', 360)],
  IST: [Z('India Standard Time', 330), Z('Israel Standard Time', 120, 'Asia/Jerusalem', 'std'), Z('Irish Standard Time', 60, 'Europe/Dublin', 'dst')],
  CET: [Z('Central European Time', 60, 'Europe/Berlin', 'std')], CEST: [Z('Central European Summer Time', 120, 'Europe/Berlin', 'dst')],
  EET: [Z('Eastern European Time', 120, 'Europe/Helsinki', 'std')], EEST: [Z('Eastern European Summer Time', 180, 'Europe/Helsinki', 'dst')],
  MSK: [Z('Moscow Time', 180)], PKT: [Z('Pakistan Standard Time', 300)], ICT: [Z('Indochina Time', 420)],
  WIB: [Z('Western Indonesia Time', 420)], SGT: [Z('Singapore Time', 480)], HKT: [Z('Hong Kong Time', 480)],
  PHT: [Z('Philippine Time', 480)], KST: [Z('Korea Standard Time', 540)], JST: [Z('Japan Standard Time', 540)],
  AEST: [Z('Australian Eastern Standard Time', 600, 'Australia/Sydney', 'std')],
  AEDT: [Z('Australian Eastern Daylight Time', 660, 'Australia/Sydney', 'dst')],
  NZST: [Z('New Zealand Standard Time', 720, 'Pacific/Auckland', 'std')], NZDT: [Z('New Zealand Daylight Time', 780, 'Pacific/Auckland', 'dst')],
  BRT: [Z('Brasília Time', -180)], ART: [Z('Argentina Time', -180)],
};
const GENERIC = { ET: ['Eastern Time', 'America/New_York'], CT: ['Central Time', 'America/Chicago'],
  MT: ['Mountain Time', 'America/Denver'], PT: ['Pacific Time', 'America/Los_Angeles'] };
const NAMES = [
  [/anywhere on earth|\baoe\b/i, { aoe: true }],
  [/pacific (?:standard |daylight )?time/i, { zone: 'America/Los_Angeles', name: 'Pacific Time' }],
  [/mountain (?:standard |daylight )?time/i, { zone: 'America/Denver', name: 'Mountain Time' }],
  [/central european (?:summer )?time/i, { zone: 'Europe/Berlin', name: 'Central European Time' }],
  [/central (?:standard |daylight )?time/i, { zone: 'America/Chicago', name: 'Central Time (US)' }],
  [/eastern (?:standard |daylight )?time/i, { zone: 'America/New_York', name: 'Eastern Time' }],
  [/korean? (?:standard )?time|한국\s*시간|한국\s*표준시/i, { zone: 'Asia/Seoul', name: 'Korea Standard Time' }],
  [/japan(?:ese)? (?:standard )?time|일본\s*시간/i, { zone: 'Asia/Tokyo', name: 'Japan Standard Time' }],
  [/india(?:n)? (?:standard )?time/i, { zone: 'Asia/Kolkata', name: 'India Standard Time' }],
  [/china standard time|beijing time/i, { zone: 'Asia/Shanghai', name: 'China Standard Time' }],
  [/(?:uk|london|british) time/i, { zone: 'Europe/London', name: 'UK time' }],
  [/coordinated universal time|universal time/i, { zone: 'UTC', name: 'UTC' }],
];

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const monthNo = (s) => MONTHS.indexOf(s.slice(0, 3)) + 1;
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const okDate = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m);
const okYear = (y) => y >= 1990 && y <= 2100;

function inferYear(m, d, now) {
  const n = new Date(now), y = n.getUTCFullYear();
  if (Date.UTC(y - 1, m - 1, d) >= now - 7 * DAY) return y - 1; // passed a few days ago, across New Year
  return Date.UTC(y, m - 1, d) < now - 7 * DAY ? y + 1 : y;
}

// ---- parse -----------------------------------------------------------------
export function parse(text, now = Date.now()) {
  const raw = String(text || '').replace(/[\u2012-\u2015\u2212]/g, '-').replace(/\u00a0/g, ' ')
    .replace(/a\.m\.?/gi, 'am').replace(/p\.m\.?/gi, 'pm');
  let s = raw.toLowerCase();
  const out = { raw, dates: [], time: null, tz: null, prep: null, notes: [] };
  const cut = (m) => { s = s.slice(0, m.index) + ' '.repeat(m[0].length) + s.slice(m.index + m[0].length); };
  let m;

  // time zone (found on the original text so that case can help)
  out.tz = findZone(raw, out.notes);

  // date
  const Y = (y, mm, dd) => (y ? +y : inferYear(mm, dd, now));
  if ((m = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/)) && okDate(+m[1], +m[2], +m[3])) {
    out.dates = [{ y: +m[1], m: +m[2], d: +m[3] }]; cut(m);
  } else if ((m = s.match(/(?:(\d{4})\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일/))) {
    const mm = +m[2], dd = +m[3], y = Y(m[1], mm, dd);
    if (okDate(y, mm, dd)) { out.dates = [{ y, m: mm, d: dd, noYear: !m[1] }]; cut(m); }
  } else if ((m = s.match(new RegExp('\\b' + MON + '\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4})\\b)?')))) {
    const mm = monthNo(m[1]), dd = +m[2], yr = m[3] && okYear(+m[3]) ? m[3] : null, y = Y(yr, mm, dd);
    if (okDate(y, mm, dd)) { out.dates = [{ y, m: mm, d: dd, noYear: !yr }]; cut(m); }
  } else if ((m = s.match(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MON + '\\b\\.?(?:,?\\s+(\\d{4})\\b)?')))) {
    const mm = monthNo(m[2]), dd = +m[1], yr = m[3] && okYear(+m[3]) ? m[3] : null, y = Y(yr, mm, dd);
    if (okDate(y, mm, dd)) { out.dates = [{ y, m: mm, d: dd, noYear: !yr }]; cut(m); }
  } else if ((m = s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/) || s.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})\b/))) {
    const a = +m[1], b = +m[2], yr = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : null;
    const us = { m: a, d: b }, intl = { m: b, d: a }, c = [];
    for (const [k, how] of [[us, 'month/day (US order)'], [intl, 'day/month (most of the world)']]) {
      const y = yr || inferYear(k.m, k.d, now);
      if (okDate(y, k.m, k.d) && !c.some((x) => x.m === k.m && x.d === k.d)) c.push({ y, m: k.m, d: k.d, noYear: !yr, how });
    }
    if (c.length) { out.dates = c; cut(m); }
  }
  if (!out.dates.length) {
    const n = new Date(now), base = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate());
    const at = (ms, how) => { const x = new Date(ms); return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate(), how, relative: true }; };
    if ((m = s.match(/\b(today|tonight)\b|오늘/))) { out.dates = [at(base, 'today')]; cut(m); }
    else if ((m = s.match(/\btomorrow\b|내일/))) { out.dates = [at(base + DAY, 'tomorrow')]; cut(m); }
    else if ((m = s.match(/\b(sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?\b/))) {
      const want = DOW.indexOf(m[1].slice(0, 3)), diff = (want - n.getUTCDay() + 7) % 7;
      out.dates = diff === 0 ? [at(base, 'today'), at(base + 7 * DAY, 'a week from today')] : [at(base + diff * DAY, 'the coming ' + DOW[want] + '.')];
      cut(m);
    }
  }

  // time
  if (/\b12(?::00)?\s*(?:noon|midday)\b/.test(s)) out.time = { h: 12, min: 0, ap: 'pm', word: 'noon' };
  else if ((m = s.match(/\b(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?(?![a-z])/))) {
    out.time = { h: +m[1], min: +m[2], ap: m[3] || null };
  } else if ((m = s.match(/\b(\d{1,2})\s*(am|pm)\b/))) {
    out.time = { h: +m[1], min: 0, ap: m[2] };
  } else if ((m = s.match(/(오전|오후)\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/))) {
    out.time = { h: +m[2], min: +(m[3] || 0), ap: m[1] === '오전' ? 'am' : 'pm' };
  } else if ((m = s.match(/(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/))) {
    out.time = { h: +m[1], min: +(m[2] || 0), ap: null };
  } else if (/\bmidnight\b|자정/.test(s)) out.time = { word: 'midnight' };
  else if (/\b(noon|midday)\b|정오/.test(s)) out.time = { h: 12, min: 0, ap: 'pm', word: 'noon' };
  else if (/\b(eod|end of (?:the )?day)\b/.test(s)) out.time = { word: 'eod' };
  else if (/\b(cob|close of business|end of business)\b/.test(s)) out.time = { word: 'cob' };
  if (out.time && out.time.h !== undefined && (out.time.h > 24 || out.time.min > 59)) out.time = null;

  if (/\bbefore\b|전까지|이전/.test(s)) out.prep = 'before';
  else if (/\b(by|until|till|through|due|no later than)\b|까지/.test(s)) out.prep = 'by';
  return out;
}

function findZone(raw, notes) {
  let m;
  if ((m = raw.match(/\b(?:UTC|GMT)\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?\b/i))) {
    const off = (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +(m[3] || 0));
    if (Math.abs(off) <= 14 * 60) return { alts: [{ off, label: fmtOff(off) }] };
  }
  for (const [re, z] of NAMES) {
    if (re.test(raw)) return z.aoe ? { alts: [{ off: -720, label: 'Anywhere on Earth (UTC−12)' }] } : { alts: [{ zone: z.zone, label: z.name }] };
  }
  if ((m = raw.match(/\b([A-Z][a-z]+\/[A-Z][A-Za-z_]+(?:\/[A-Z][A-Za-z_]+)?)\b/)) && validZone(m[1])) return { alts: [{ zone: m[1], label: m[1] }] };
  const hits = [];
  const keys = [...Object.keys(ABBR), ...Object.keys(GENERIC)];
  for (const k of keys) {
    const strict = new RegExp('\\b' + k + '\\b').exec(raw);
    const loose = new RegExp('(?:\\d|am|pm)\\s*(' + k + ')\\b', 'i').exec(raw);
    const at = strict ? strict.index : loose ? loose.index : -1;
    if (at >= 0) hits.push({ k, at });
  }
  if (!hits.length) return null;
  hits.sort((a, b) => a.at - b.at || b.k.length - a.k.length);
  const k = hits[0].k;
  if (hits.length > 1 && hits[1].k !== k) notes.push(`More than one time zone is written (${hits.map((h) => h.k).join(', ')}). This page reads the first one, ${k}.`);
  if (GENERIC[k]) return { abbr: k, alts: [{ zone: GENERIC[k][1], label: GENERIC[k][0] }] };
  return { abbr: k, meanings: ABBR[k] };
}

// ---- readings ----------------------------------------------------------------
const hm = (mins) => String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');

function timeAlts(p, issues) {
  const t = p.time;
  if (!t) {
    if (p.prep === 'before') {
      issues.push({ id: 'no-time', title: 'No time of day is given', detail: '"Before" a date normally means the day itself is too late, but many people write it to mean "by the end of that day".',
        ask: 'Is the deadline the start of that day, or the end of it?' });
      return [{ mins: 0, label: 'before the day starts (00:00)' }, { mins: 1440, label: 'by the end of that day (24:00)' }];
    }
    issues.push({ id: 'no-time', title: 'No time of day is given', detail: 'A date alone can mean the end of that day, the end of the working day, or that the day itself is already late.',
      ask: 'What time of day does the deadline fall on?' });
    return [{ mins: 1440, label: 'end of that day (24:00)' }, { mins: 1020, label: 'end of the working day (17:00)' }, { mins: 0, label: 'start of that day (00:00)' }];
  }
  if (t.word === 'midnight') {
    issues.push({ id: 'midnight', title: '"Midnight" belongs to two days', detail: 'Midnight on a date can be the moment that date begins or the moment it ends. The two are 24 hours apart.',
      ask: 'Does midnight mean the start of that date (00:00) or the end of it (24:00)?' });
    return [{ mins: 0, label: 'midnight at the start of that date (00:00)' }, { mins: 1440, label: 'midnight at the end of that date (24:00)' }];
  }
  if (t.word === 'eod') {
    issues.push({ id: 'eod', title: '"End of day" is not a clock time', detail: 'Some people mean the end of the working day, others mean midnight.', ask: 'What clock time is "end of day"?' });
    return [{ mins: 1020, label: 'end of the working day (17:00)' }, { mins: 1440, label: 'end of the calendar day (24:00)' }];
  }
  if (t.word === 'cob') {
    issues.push({ id: 'cob', title: '"Close of business" is not a clock time', detail: 'Usually 17:00, but offices differ, and it depends on whose office.', ask: 'What clock time is "close of business"?' });
    return [{ mins: 1020, label: 'close of business taken as 17:00' }, { mins: 1080, label: 'close of business taken as 18:00' }];
  }
  if (t.ap) {
    const h = (t.h % 12) + (t.ap === 'pm' ? 12 : 0), mins = h * 60 + t.min;
    if (t.h === 12 && t.min === 0 && !t.word) {
      if (t.ap === 'am') {
        issues.push({ id: '12am', title: '"12:00 AM" is often misused', detail: '12:00 AM is the first minute of the date. It is often written when the end of that date is meant.',
          ask: 'Is 12:00 AM the start of that date, or the end of it?' });
        return [{ mins: 0, label: '12:00 AM as written: the start of that date' }, { mins: 1440, label: '12:00 AM meant as the end of that date' }];
      }
      issues.push({ id: '12pm', title: '"12:00 PM" is sometimes written for midnight', detail: '12:00 PM is noon. Some deadlines that say 12 PM were meant to close at midnight.',
        ask: 'Is 12:00 PM noon, or was midnight meant?' });
      return [{ mins: 720, label: '12:00 PM as written: noon' }, { mins: 1440, label: '12:00 PM meant as midnight at the end of that date' }];
    }
    return [{ mins, label: hm(mins) }];
  }
  const mins = (t.h % 24) * 60 + t.min;
  if (t.h >= 1 && t.h <= 12) {
    const other = ((t.h % 12) + 12) * 60 + t.min, first = (t.h % 12) * 60 + t.min;
    issues.push({ id: 'ampm', title: 'The time has no AM or PM', detail: `${t.h}:${String(t.min).padStart(2, '0')} could be in the morning or in the evening.`, ask: 'Is that time AM or PM?' });
    return [{ mins: t.h === 12 ? 720 : first, label: `${hm(t.h === 12 ? 720 : first)} (read as a 24-hour time)` }, { mins: t.h === 12 ? 0 : other, label: `${hm(t.h === 12 ? 0 : other)} (the other half of the day)` }];
  }
  return [{ mins: t.h === 24 ? 1440 : mins, label: hm(mins) }];
}

function zoneAlts(p, date, viewerZone, issues) {
  const z = p.tz;
  if (!z) {
    issues.push({ id: 'no-zone', title: 'No time zone is given', detail: 'Without a zone the same words cover a 26-hour window around the world. Only the earliest place on Earth (UTC+14) is safe for everyone.',
      ask: 'Which time zone is the deadline in?' });
    return [{ zone: viewerZone, label: `your own time zone (${viewerZone})` }, { off: 0, label: 'UTC' },
      { off: -720, label: 'Anywhere on Earth (UTC−12), the latest reading' }, { off: 840, label: 'UTC+14, the earliest place on Earth' }];
  }
  if (z.alts) return z.alts;
  const alts = [];
  for (const g of z.meanings) {
    alts.push({ off: g.off, label: `${z.abbr} as ${g.name} (${fmtOff(g.off)})` });
    if (g.region) {
      const real = offsetAt(g.region, Date.UTC(date.y, date.m - 1, date.d, 12));
      if (real !== g.off) {
        const city = g.region.split('/')[1].replace(/_/g, ' ');
        alts.push({ zone: g.region, label: `local time in ${city} on that date (${fmtOff(real)})`, mismatch: true });
        issues.push({ id: 'dst', title: `"${z.abbr}" (${g.name}) is not the clock in use on that date`, detail: `${g.name} is ${fmtOff(g.off)}, but on this date clocks in ${city} are on ${fmtOff(real)}. The writer probably meant local time, which is one hour away from the literal reading.`,
          ask: `${z.meanings.length > 1 ? `If "${z.abbr}" means ${g.name}: that clock` : `"${z.abbr}"`} is not in use on that date. Is the deadline in local ${city} time?` });
      }
    }
  }
  if (z.meanings.length > 1) {
    issues.push({ id: 'abbr', title: `"${z.abbr}" is more than one time zone`, detail: z.meanings.map((g) => `${g.name} (${fmtOff(g.off)})`).join(', ') + ' all use these letters.',
      ask: `Which "${z.abbr}" is meant? A UTC offset would settle it.` });
  }
  return alts;
}

export function analyze(text, opts = {}) {
  const now = opts.now ?? Date.now();
  const viewerZone = opts.viewerZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const p = parse(text, now);
  const res = { parsed: p, readings: [], issues: [], notes: [...p.notes], ok: false };
  if (!p.dates.length) { res.error = 'No date found. Try something like "Jan 17, 5:00pm EST" or "midnight on 3/4".'; return res; }
  if (p.dates.length > 1 && p.dates[0].how && !p.dates[0].relative) {
    res.issues.push({ id: 'numeric', title: 'The date can be read two ways', detail: 'A date written with only numbers is month/day in the United States and day/month in most other countries.',
      ask: 'Is the date written month/day or day/month?' });
  } else if (p.dates.length > 1) {
    res.issues.push({ id: 'weekday', title: 'Today is that weekday', detail: 'The deadline may be today or a week from today.', ask: 'Is that today or next week?' });
  }
  if (p.dates[0].noYear) res.notes.push(`No year is written. This page assumed ${p.dates[0].y}.`);
  if (p.dates[0].relative && p.dates.length === 1) res.notes.push(`"${p.dates[0].how}" was counted from today's date in UTC.`);
  const tIssues = [], times = timeAlts(p, tIssues);
  res.issues.push(...tIssues);
  const seen = new Map();
  p.dates.forEach((d, di) => {
    const zIssues = [], zones = zoneAlts(p, d, viewerZone, zIssues);
    for (const i of zIssues) if (!res.issues.some((x) => x.id === i.id)) res.issues.push(i);
    times.forEach((t, ti) => zones.forEach((z, zi) => {
      const at = wallToUtc(d.y, d.m, d.d, t.mins, z);
      const r = { at, date: d, tz: z.zone ? { zone: z.zone } : { off: z.off }, why: [d.how, t.label, z.label].filter(Boolean), asWritten: di === 0 && ti === 0 && zi === 0 };
      if (!seen.has(at)) seen.set(at, r); else if (r.asWritten) seen.get(at).asWritten = true;
    }));
  });
  res.readings = [...seen.values()].sort((a, b) => a.at - b.at);
  res.earliest = res.readings[0];
  res.latest = res.readings[res.readings.length - 1];
  res.spreadMs = res.latest.at - res.earliest.at;
  res.ok = true;
  return res;
}

// ---- output helpers -----------------------------------------------------------
export function formatIn(zone, ms, locale = 'en-GB') {
  return new Intl.DateTimeFormat(locale, { timeZone: zone, weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'shortOffset' }).format(new Date(ms));
}

export function spreadText(ms) {
  if (ms <= 0) return 'no gap';
  const d = Math.floor(ms / DAY), h = Math.floor((ms % DAY) / HOUR), m = Math.round((ms % HOUR) / MIN);
  return [d && `${d} day${d > 1 ? 's' : ''}`, h && `${h} hour${h > 1 ? 's' : ''}`, m && `${m} min`].filter(Boolean).join(' ');
}

export function question(res) {
  const asks = res.issues.map((i, n) => `${n + 1}. ${i.ask}`);
  if (!asks.length) return '';
  const iso = new Date(res.earliest.at).toISOString().replace('.000Z', 'Z');
  return `Hello, a quick question about the deadline "${res.parsed.raw.trim()}".\n\n${asks.join('\n')}\n\nUntil I hear back I will treat it as ${iso} (the earliest reading). Thank you!`;
}

// ---- for the person who writes the deadline -------------------------------------
// One moment written so that analyze() itself finds one reading: weekday, day, month in letters, year, clock time
// with am/pm and in 24-hour form, and the UTC offset as a number. A moment that falls on midnight is written as
// 11:59 pm of the day that ends there, one minute earlier, because "midnight" and "12:00 am" name two days.
// Which reading the writer most likely meant, as a starting choice only. Zone letters that are wrong for the season:
// local time (91.5 % of 66,643 summer "EST" deadlines on SAM.gov were; see github.com/leesm9840/summer-est). Otherwise
// the zone as written, and where the time is open ("midnight", no time), the end of the date.
export function likelyMeant(res) {
  const rs = res.readings, lit = rs.find((r) => r.asWritten) || rs[0];
  const local = res.issues.some((i) => i.id === 'dst') ? rs.find((r) => r.tz.zone) : null;
  const tz = JSON.stringify((local || lit).tz), same = rs.filter((r) => JSON.stringify(r.tz) === tz && r.date === (local || lit).date);
  const open = res.issues.some((i) => ['midnight', 'no-time', 'eod'].includes(i.id));
  return rs.indexOf(open ? same[same.length - 1] || lit : local || lit);
}
const place = (tz) => (tz.zone && tz.zone.includes('/') ? tz.zone.split('/').pop().replace(/_/g, ' ') : null);
export function clearText(at, tz) {
  const offAt = (ms) => (tz.off !== undefined ? tz.off : offsetAt(tz.zone, ms));
  let off = offAt(at), w = new Date(at + off * MIN), moved = false;
  if (w.getUTCHours() === 0 && w.getUTCMinutes() === 0) { at -= MIN; off = offAt(at); w = new Date(at + off * MIN); moved = true; }
  const day = (x) => `${DAYS[x.getUTCDay()]}, ${x.getUTCDate()} ${MONTH_NAMES[x.getUTCMonth()]} ${x.getUTCFullYear()}`;
  const h = w.getUTCHours(), mi = String(w.getUTCMinutes()).padStart(2, '0');
  const clock = h === 12 && mi === '00' ? '12:00 noon' : `${h % 12 || 12}:${mi} ${h < 12 ? 'am' : 'pm'} (${String(h).padStart(2, '0')}:${mi})`;
  const num = fmtOff(off).replace('\u2212', '-'), where = place(tz), u = new Date(at);
  const utc = off === 0 ? '' : `. In UTC: ${day(u)}, ${String(u.getUTCHours()).padStart(2, '0')}:${String(u.getUTCMinutes()).padStart(2, '0')}`;
  return { at, moved, text: `${day(w)}, ${clock}, ${off === 0 && !where ? 'UTC' : `${where ? where + ' time, ' : ''}${num}`}${utc}.` };
}
// The same sentence for a web page. Each visitor also sees it in their own time; without scripts the sentence still stands.
export function clearHtml(c) {
  const iso = new Date(c.at).toISOString().replace('.000Z', 'Z');
  return `<p>Deadline: <time datetime="${iso}">${c.text}</time> <span class="due-local"></span></p>
<script>
(function (s) {
  var p = s.previousElementSibling, t = new Date(p.querySelector('time').dateTime);
  p.querySelector('.due-local').textContent = 'In your time: ' + t.toLocaleString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
})(document.currentScript);
</script>`;
}

const icsTime = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = (s) => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
function icsEvent(res, title) {
  const lines = res.readings.map((r) => `${new Date(r.at).toISOString()} : ${r.why.join(' / ')}`);
  const desc = `Written as: ${res.parsed.raw.trim()}\nThis event sits on the earliest reading.\n\nAll readings (UTC):\n${lines.join('\n')}`;
  return ['BEGIN:VEVENT',
    `UID:${res.earliest.at}-${Math.abs(hash(res.parsed.raw))}@duewhen`, `DTSTAMP:${icsTime(Date.now())}`,
    `DTSTART:${icsTime(res.earliest.at - 30 * MIN)}`, `DTEND:${icsTime(res.earliest.at)}`,
    `SUMMARY:${icsText(title + ' (earliest reading)')}`, `DESCRIPTION:${icsText(desc)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Deadline in 24 hours', 'TRIGGER:-PT24H', 'END:VALARM',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Deadline in 1 hour', 'TRIGGER:-PT1H', 'END:VALARM',
    'END:VEVENT'];
}
export function toICS(res, title = 'Deadline') {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Due When//EN', ...icsEvent(res, title), 'END:VCALENDAR'].join('\r\n');
}
// one calendar file for a whole list from scan(): one event per deadline, each on its earliest reading
export function toICSMany(items) {
  const body = items.flatMap((it) => icsEvent(it.res, it.text.length > 70 ? it.text.slice(0, 67) + '...' : it.text));
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Due When//EN', ...body, 'END:VCALENDAR'].join('\r\n');
}

// ---- several deadlines in one text ---------------------------------------------
// A syllabus or an announcement holds many dated sentences. scan() cuts the text into sentences, keeps the
// ones that carry a deadline word, and reads each with analyze(). It never merges two sentences into one.
const ABBREV_END = /(?:^|[^a-z])(?:a\.m|p\.m|am|pm|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|no|vs|e\.g|i\.e|etc|approx|st|dr|mr|ms|prof|ch|sec|pp?|vol|fig|eq|wk)\.$/i;
const KEY = /\b(?:due|deadline|by|before|until|till|through|thru|no later than|closes?|closing|ends?|ending|cut-?off|submit(?:ted)?|hand(?:ed)? in|turn(?:ed)? in|expires?)\b/gi;
const KEY_KO = /까지|마감|기한|제출|접수/;

export function sentences(text) {
  const out = [];
  for (let line of String(text || '').split(/\r?\n+/)) {
    line = line.replace(/^\s*(?:[-*\u2022\u00b7\u25aa\u25e6\u2013\u2014]+|\(?\d{1,2}[.)])\s+(?=\D)/, '').trim();
    if (!line) continue;
    const re = /([.!?;])\s+(?=\S)/g; let start = 0, m;
    while ((m = re.exec(line))) {
      const head = line.slice(start, m.index + 1), next = line.slice(re.lastIndex);
      if (m[1] === '.') {
        if (!/^["'(\[]?[A-Z0-9\u3131-\uD79D]/.test(next)) continue;               // next word is lower case: not a sentence end
        if (/(?:^|[^a-z])(?:a\.m|p\.m|am|pm)\.$/i.test(head)) { if (/^[A-Z]{2,5}\b/.test(next)) continue; }   // "11:59 p.m. EST"
        else if (ABBREV_END.test(head)) continue;                                   // "Jan. 15", "No. 3"
      }
      out.push(head.trim()); start = re.lastIndex;
    }
    out.push(line.slice(start).trim());
  }
  return out.filter(Boolean).slice(0, 400);
}

// Each item: { sentence, from, to, text, res }. text = sentence.slice(from, to) is the part that was read.
export function scan(text, opts = {}) {
  const now = opts.now ?? Date.now(), found = [], seen = new Set();
  const day = (d) => d && `${d.y}-${d.m}-${d.d}`;
  const add = (sentence, from, to) => {
    const piece = sentence.slice(from, to), res = analyze(piece, opts);
    if (!res.ok) return;
    const p = res.parsed, sig = JSON.stringify([p.dates.map(day), p.time, p.tz && p.tz.abbr, sentence]);
    if (seen.has(sig)) return;
    seen.add(sig);
    found.push({ sentence, from, to, text: piece.trim().replace(/[\s.;,!?]+$/, ''), res });
  };
  for (const sentence of sentences(text)) {
    const keys = [...sentence.matchAll(KEY)].map((m) => m.index), end = sentence.length;
    if (!keys.length) { if (KEY_KO.test(sentence)) add(sentence, 0, end); continue; }
    // pieces between deadline words: a piece that holds a date opens a new deadline, a piece without one
    // ("by 5pm") stays with its neighbour
    const groups = [];
    keys.forEach((k, i) => {
      const to = keys[i + 1] ?? end, d = parse(sentence.slice(k, to), now).dates[0];
      if (d) groups.push({ from: groups.length ? k : keys[0], to, d });
      else if (groups.length) groups[groups.length - 1].to = to;
    });
    const whole = parse(sentence, now).dates[0];
    if (!groups.length) add(sentence, 0, end);                                              // the date sits before the deadline word
    else if (groups.length === 1 && day(groups[0].d) === day(whole)) add(sentence, 0, end);  // one date in the sentence: read all of it
    else groups.forEach((g, i) => {                                                          // several dates: read each part by itself
      let to = g.to;
      if (i < groups.length - 1) {   // drop a tail such as "and final paper" that leads into the next deadline
        const m = sentence.slice(g.from, to).match(/^(.*\S)(?:,?\s+(?:and|then|but|while)|,)\s+[^0-9]*$/i);
        if (m) to = g.from + m[1].length;
      }
      add(sentence, g.from, to);
    });
  }
  return found.sort((a, b) => a.res.earliest.at - b.res.earliest.at).slice(0, 80);
}
function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }
