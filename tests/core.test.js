import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, parse, wallToUtc, offsetAt, toICS, question } from '../src/core.js';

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
