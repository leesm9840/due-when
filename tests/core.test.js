import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, parse, wallToUtc, offsetAt, toICS, question, scan, sentences, toICSMany, clearText, clearHtml, likelyMeant } from '../src/core.js';

const NOW = Date.UTC(2027, 0, 2, 3, 0); // 2 Jan 2027 03:00 UTC
const A = (t, o = {}) => analyze(t, { now: NOW, viewerZone: 'Asia/Seoul', ...o });
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + 'Z';

test('zone math: New York winter and summer', () => {
  assert.equal(offsetAt('America/New_York', Date.UTC(2027, 0, 17, 12)), -300);
  assert.equal(offsetAt('America/New_York', Date.UTC(2027, 6, 17, 12)), -240);
  assert.equal(iso(wallToUtc(2027, 1, 17, 17 * 60, { zone: 'America/New_York' })), '2027-01-17T22:00Z');
});

test('a fully specified deadline has one reading', () => {
  const r = A('Jan 17, 2027 @ 5:00pm EST');
  assert.equal(r.readings.length, 1);
  assert.equal(iso(r.earliest.at), '2027-01-17T22:00Z');
  assert.equal(r.issues.length, 0);
});

test('EST written on a summer date gives two readings one hour apart', () => {
  const r = A('July 10, 2027 5:00 PM EST');
  assert.deepEqual(r.readings.map((x) => iso(x.at)), ['2027-07-10T21:00Z', '2027-07-10T22:00Z']);
  assert.ok(r.issues.some((i) => i.id === 'dst'));
});

test('PT follows daylight saving by itself', () => {
  assert.equal(iso(A('Jan 31, 2027 11:45 PM PT').earliest.at), '2027-02-01T07:45Z');
  assert.equal(iso(A('Jul 31, 2027 11:45 PM PT').earliest.at), '2027-08-01T06:45Z');
  assert.equal(A('Jul 31, 2027 11:45 PM PT').readings.length, 1);
});

test('midnight on a date is two moments 24 hours apart', () => {
  const r = A('midnight on March 5, 2027 UTC');
  assert.deepEqual(r.readings.map((x) => iso(x.at)), ['2027-03-05T00:00Z', '2027-03-06T00:00Z']);
  assert.equal(r.spreadMs, 86400000);
});

test('12:00 AM and 12 PM are flagged', () => {
  assert.ok(A('Due 12:00 AM Feb 1, 2027 UTC').issues.some((i) => i.id === '12am'));
  const r = A('closes 12pm Feb 1, 2027 UTC');
  assert.deepEqual(r.readings.map((x) => iso(x.at)), ['2027-02-01T12:00Z', '2027-02-02T00:00Z']);
});

test('no time zone: four readings, 26 hours apart', () => {
  const r = A('Submit by January 20, 2027 23:59');
  assert.equal(r.spreadMs, 26 * 3600000);
  assert.equal(iso(r.earliest.at), '2027-01-20T09:59Z'); // UTC+14
  assert.ok(r.issues.some((i) => i.id === 'no-zone'));
});

test('no time: by a date, and before a date', () => {
  const by = A('Applications due by Jan 20, 2027 (UTC)');
  assert.deepEqual(by.readings.map((x) => iso(x.at)), ['2027-01-20T00:00Z', '2027-01-20T17:00Z', '2027-01-21T00:00Z']);
  const before = A('Send it before Jan 20, 2027 UTC');
  assert.equal(before.readings.length, 2);
  assert.ok(before.readings[0].asWritten);
});

test('numeric dates: both orders when both are possible', () => {
  const r = A('Deadline 03/04/2027 17:00 UTC');
  assert.deepEqual(r.readings.map((x) => iso(x.at)), ['2027-03-04T17:00Z', '2027-04-03T17:00Z']);
  assert.equal(A('Deadline 13/04/2027 17:00 UTC').readings.length, 1);
  assert.equal(iso(A('Deadline 2027-04-13 17:00 UTC').earliest.at), '2027-04-13T17:00Z');
});

test('ambiguous abbreviations: IST and CST', () => {
  const ist = A('Jan 20, 2027 9:00 PM IST');
  assert.deepEqual(ist.readings.map((x) => iso(x.at)), ['2027-01-20T15:30Z', '2027-01-20T19:00Z', '2027-01-20T20:00Z', '2027-01-20T21:00Z']);
  const cst = A('Jan 20, 2027 9:00 PM CST');
  assert.deepEqual(cst.readings.map((x) => iso(x.at)), ['2027-01-20T13:00Z', '2027-01-21T03:00Z']);
});

test('AoE, UTC offsets, zone names and IANA names', () => {
  assert.equal(iso(A('Jan 14, 2027 23:59 AoE').earliest.at), '2027-01-15T11:59Z');
  assert.equal(iso(A('Jan 14, 2027 23:59 UTC+9').earliest.at), '2027-01-14T14:59Z');
  assert.equal(iso(A('Jan 14, 2027 18:00 Korea Standard Time').earliest.at), '2027-01-14T09:00Z');
  assert.equal(iso(A('Jan 14, 2027 18:00 Europe/Paris').earliest.at), '2027-01-14T17:00Z');
  assert.equal(iso(A('Jan 14, 2027 18:00 GMT-5').earliest.at), '2027-01-14T23:00Z');
});

test('year is inferred, and said so', () => {
  const r = A('Jan 17 5pm EST');
  assert.equal(iso(r.earliest.at), '2027-01-17T22:00Z');
  assert.ok(r.notes.some((n) => n.includes('2027')));
  assert.equal(A('Dec 1 5pm UTC').parsed.dates[0].y, 2027);
  assert.equal(A('Dec 30 5pm UTC').parsed.dates[0].y, 2026); // three days ago: kept, shown as passed
});

test('a time without AM or PM gives both halves of the day', () => {
  const r = A('Friday 5:00 ET', {});
  assert.equal(r.readings.length, 2);
  assert.ok(r.issues.some((i) => i.id === 'ampm'));
  assert.equal(A('Jan 20, 2027 17:00 ET').readings.length, 1);
});

test('weekdays and day words', () => {
  assert.equal(A('Friday 5pm UTC').parsed.dates[0].d, 8); // 2 Jan 2027 is a Saturday
  assert.equal(A('Saturday 5pm UTC').parsed.dates.length, 2);
  assert.equal(iso(A('tomorrow 09:00 UTC').earliest.at), '2027-01-03T09:00Z');
});

test('Korean wording', () => {
  assert.equal(iso(A('2027년 1월 20일 오후 6시 한국시간').earliest.at), '2027-01-20T09:00Z');
  const r = A('1월 20일 자정까지');
  assert.ok(r.issues.some((i) => i.id === 'midnight'));
  assert.ok(r.issues.some((i) => i.id === 'no-zone'));
});

test('EOD and COB are not clock times', () => {
  assert.equal(A('EOD Jan 20, 2027 ET').readings.length, 2);
  assert.ok(A('by COB 20 January 2027 GMT').issues.some((i) => i.id === 'cob'));
});

test('nothing to read gives an error, not a guess', () => {
  assert.equal(A('please submit soon').ok, false);
  assert.ok(A('').error);
});

test('calendar file and organiser question', () => {
  const r = A('midnight on March 5, 2027');
  const ics = toICS(r, 'Essay');
  assert.ok(ics.startsWith('BEGIN:VCALENDAR') && ics.includes('TRIGGER:-PT24H') && ics.includes('DTEND:20270304T100000Z'));
  assert.ok(question(r).includes('start of that date'));
  assert.equal(question(A('Jan 17, 2027 5pm EST')), '');
});

test('words that look like zones are not zones', () => {
  assert.equal(parse('We met at the best cafe on Jan 3, 2027 at 5pm', NOW).tz, null);
  assert.equal(parse('Jan 3, 2027 at 5pm est', NOW).tz.abbr, 'EST');
});

// ---- several deadlines in one text ----
const S = (t) => scan(t, { now: NOW, viewerZone: 'Asia/Seoul' });

test('sentences: a zone after p.m. stays, a new sentence after pm splits', () => {
  assert.deepEqual(sentences('Final paper due March 12, 2027 11:59 p.m. EST. No extensions.'),
    ['Final paper due March 12, 2027 11:59 p.m. EST.', 'No extensions.']);
  assert.equal(sentences('Homework 1 is due Jan 15 at 5 pm. Homework 2 is due Jan 29 at 5 pm.').length, 2);
  assert.deepEqual(sentences('1. Read ch. 3 by Jan. 15\n- Quiz: due 1/20'), ['Read ch. 3 by Jan. 15', 'Quiz: due 1/20']);
});

test('scan keeps sentences with a deadline word and a date, in time order', () => {
  const r = S('CS 301 schedule\nLab report 2 due Jan 22, 5pm. Late work loses 10% per day.\nOffice hours are Tuesdays 2-4pm.\nProblem Set 3 is due Friday, Jan 15 at midnight.\nChapter 12 covers 1945 to 1991.');
  assert.deepEqual(r.map((x) => x.sentence), ['Problem Set 3 is due Friday, Jan 15 at midnight.', 'Lab report 2 due Jan 22, 5pm.']);
  assert.deepEqual(r.map((x) => x.res.readings.length), [8, 4]);
});

test('scan reads the end of a range, not its start', () => {
  const r = S('Projects must be created during the build window, December 19, 2026 at 10:00 AM CST through January 18, 2027 at 4:00 PM CST.');
  assert.equal(r.length, 1);
  assert.equal(r[0].text, 'through January 18, 2027 at 4:00 PM CST');
  assert.deepEqual(r[0].res.readings.map((x) => iso(x.at)), ['2027-01-18T08:00Z', '2027-01-18T22:00Z']);   // China or Chicago
});

test('scan splits two deadlines in one sentence and keeps a stray time with its date', () => {
  const two = S('Draft due Jan 10 and final due Jan 24 at 5pm');
  assert.deepEqual(two.map((x) => x.text), ['due Jan 10', 'due Jan 24 at 5pm']);
  assert.equal(two[0].res.parsed.time, null);                 // the 5pm belongs to the second date only
  const one = S('Submit by 5pm, no later than Jan 26.');
  assert.equal(one.length, 1);
  assert.equal(one[0].res.parsed.time.h, 5);
  assert.equal(S('Quiz 4 opens Monday and closes Wednesday noon.')[0].text, 'closes Wednesday noon');
});

test('scan: Korean deadline words, nothing without a deadline word, one calendar for all', () => {
  assert.equal(S('과제 2 제출: 1월 20일 자정까지').length, 1);
  assert.equal(S('The club met on Jan 17, 2027 at 5:00pm EST').length, 0);
  const r = S('Essay due Jan 15 at 5pm KST\nPoster due Jan 22 at 5pm KST');
  const ics = toICSMany(r);
  assert.equal(ics.split('BEGIN:VEVENT').length - 1, 2);
  assert.ok(ics.includes('SUMMARY:Essay due Jan 15 at 5pm KST (earliest reading)') && ics.includes('DTEND:20270122T080000Z'));
});

test('the sentence written for organisers reads exactly one way, at the moment that was meant', () => {
  const tzs = [...['America/New_York', 'America/St_Johns', 'America/Argentina/Buenos_Aires', 'Europe/London', 'Asia/Kolkata', 'Asia/Kathmandu', 'Asia/Seoul', 'Australia/Lord_Howe',
    'Pacific/Kiritimati', 'UTC'].map((zone) => ({ zone })), { off: 0 }, { off: -720 }, { off: -300 }, { off: 330 }, { off: 840 }];
  let n = 0;
  for (const tz of tzs) for (let i = 0; i < 400; i++) {
    const at = Date.UTC(2027, 0, 1) + i * (23 * 60 + 15) * 60000, c = clearText(at, tz);   // every month, every quarter hour
    assert.equal(c.at, c.moved ? at - 60000 : at);
    for (const viewerZone of ['Asia/Seoul', 'America/Los_Angeles']) {
      const r = A('Submissions close ' + c.text, { viewerZone });
      assert.equal(r.readings.length, 1, c.text); assert.equal(r.issues.length, 0, c.text); assert.equal(r.earliest.at, c.at, c.text); n++;
    }
  }
  assert.equal(n, tzs.length * 400 * 2);
});

test('organiser sentence: midnight becomes 11:59 pm of the day that ends, noon says noon', () => {
  const end = A('Submissions close at midnight on Jan 17, 2027 EST').readings.find((r) => r.why.join().includes('end of that date'));
  const c = clearText(end.at, { zone: 'America/New_York' });
  assert.equal(c.moved, true);
  assert.equal(c.text, 'Sunday, 17 January 2027, 11:59 pm (23:59), New York time, UTC-5. In UTC: Monday, 18 January 2027, 04:59.');
  assert.equal(clearText(Date.UTC(2027, 6, 10, 16), { zone: 'America/New_York' }).text, 'Saturday, 10 July 2027, 12:00 noon, New York time, UTC-4. In UTC: Saturday, 10 July 2027, 16:00.');
  assert.equal(clearText(Date.UTC(2027, 6, 10, 16), { off: 0 }).text, 'Saturday, 10 July 2027, 4:00 pm (16:00), UTC.');
  assert.match(clearHtml(c), /<time datetime="2027-01-18T04:59:00Z">/);
});

test('starting choice for the writer: local time for wrong-season letters, end of the date for midnight', () => {
  const pick = (t) => { const r = A(t), x = r.readings[likelyMeant(r)]; return clearText(x.at, x.tz).text; };
  assert.match(pick('Deadline: July 10, 2027, 5:00 PM EST'), /^Saturday, 10 July 2027, 5:00 pm \(17:00\), New York time, UTC-4\./);
  assert.match(pick('Submissions close at midnight on Jan 17, 2027 KST'), /^Sunday, 17 January 2027, 11:59 pm/);
  assert.match(pick('Send your abstract by 03/04/2027'), /^Thursday, 4 March 2027, 11:59 pm \(23:59\), Seoul time/);
  assert.match(pick('Jan 17, 2027 @ 5:00pm EST'), /^Sunday, 17 January 2027, 5:00 pm/);
});
