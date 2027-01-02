# Due When?

**One deadline. How many moments?**

Paste a deadline exactly as it was written, or a whole syllabus. Due When? lists every moment each sentence could mean, shows how far apart those moments are, and gives you the earliest one in your own time zone.

Live: https://leesm9840.github.io/due-when/

## Why

Deadlines are written by people, for people in the same room. Read from another country they stop being one moment:

- "Midnight on Jan 17" is the start of Jan 17 or the end of it. 24 hours apart.
- "5:00 PM EST" on a July date: EST is the winter clock, so the literal reading is one hour away from local Eastern time.
- "9 PM IST": India, Israel or Ireland. Up to 5 hours 30 minutes apart.
- "By 03/04/2027": 4 March or 3 April. A month apart.
- "Submit by Jan 20" with no zone: a 26-hour window around the world.

The US standards body NIST says of the most common of these that 12 a.m. and 12 p.m. "are ambiguous and should not be used" ([Times of Day FAQs](https://www.nist.gov/pml/time-and-frequency-division/times-day-faqs)).

This is common. I counted it in US federal contract notices, 2021 to 2026: 76.7% of the seasonal zone labels written on summer dates (102,499 of 133,570) named the winter clock. Method, data and limits: [summer-est](https://github.com/leesm9840/summer-est).

Time zone converters answer "what is 5 PM New York in Seoul". They assume the sentence has one meaning. This tool checks that assumption first.

## What it does

1. Reads the date, the time of day and the zone from free text (English, plus common Korean wording).
2. For each part that can be read more than one way, keeps every reading instead of guessing.
3. Shows all resulting moments in your zone and in UTC, on a timeline, with the reason for each.
4. Keeps the earliest reading: being early costs an hour, being late costs the deadline.
5. Writes the question to send the organiser, exports the earliest reading as a calendar file with 24-hour and 1-hour alarms, and gives a link to the result.
6. Takes a whole page at once. Paste a syllabus or an announcement: every sentence that holds a date and a deadline word (due, by, until, closes, 까지, 마감 ...) is read by itself, listed in time order with its number of readings, and all of them go into one calendar file. Where one sentence holds two dates ("draft due Feb 10 and final due March 12", or a range "from Dec 19 through Jan 18"), each deadline is read from its own part of the sentence and that part is marked.

7. Helps the person who writes the deadline. Pick the moment you meant and copy a sentence that has one reading, for example `Sunday, 17 January 2027, 11:59 pm (23:59), New York time, UTC-5. In UTC: Monday, 18 January 2027, 04:59.` The page reads its own sentence back to check. A second button copies it as HTML that also shows each visitor the deadline in their own time.

Everything runs in the browser. Nothing typed is sent anywhere. There is no server, no account and no key.

## Try these

| Sentence | Result |
|---|---|
| `Jan 17, 2027 @ 5:00pm EST` | One reading |
| `Submissions close at midnight on Jan 17` | 8 readings, 2 days 2 hours apart |
| `Deadline: July 10, 2027, 5:00 PM EST` | 2 readings, 1 hour apart |
| `Jan 20, 2027 9:00 PM IST` | 4 readings, 5 hours 30 min apart |
| `Send your abstract by 03/04/2027` | date order, no time and no zone |
| `1월 20일 자정까지 제출` | midnight and no zone |

## Run it

It is a static site with no build step.

```
git clone https://github.com/leesm9840/due-when
cd due-when
python3 -m http.server 8000     # any static file server works
# open http://localhost:8000
```

Tests (Node 20 or later, no packages to install):

```
node --test
```

27 tests cover zone arithmetic, daylight-saving mismatches, midnight and 12 o'clock, numeric date order, shared abbreviations, year inference, weekdays, Korean wording, the calendar export, sentence splitting, the whole-page scan and the writer's sentence. For the last one, 6,000 combinations of zone and moment are written out and read back, each from two viewer zones: every one gives a single reading at the same moment (a moment on midnight is written one minute earlier, as 11:59 pm).

## Files

- `brief.pdf` (source `brief.html`): one-page business brief with a small audit of ten real deadline statements.

- `src/core.js`: parser, reading generator, zone arithmetic, calendar export. No DOM, no dependencies.
- `app.js`, `index.html`, `style.css`: the page.
- `tests/core.test.js`: the tests.

## Limits

- It cannot know what the writer meant. It lists readings; only the organiser can settle one.
- A single sentence typed by itself is read as one date and one time; a range ("Jan 5 to Jan 17") is then read as its first date. The whole-page scan reads the end of a range when a deadline word ("through", "until") stands before it.
- The whole-page scan keeps only sentences with a deadline word. It can list a dated sentence that is not a deadline ("a talk by Prof. Kim on Jan 12") and it can miss a deadline written without such a word. It says so on the page.
- The abbreviation table holds about 40 common zones. A zone it does not know is treated as missing, which is the cautious side.
- With no zone at all, the earliest reading is UTC+14. That is deliberately pessimistic.
- Zone rules come from the browser's own time zone database, so a very old browser can be out of date for recent rule changes.

## What I did not write myself

- No libraries or frameworks are used. Time zone rules come from the JavaScript `Intl` API built into the browser.
- I built this with Claude (Anthropic's AI assistant): it wrote most of the code, tests and text in this repository, working under my direction. I am responsible for the result.

## When it was built

Started on 2 January 2027 for Syntax Hacks 2026; the whole-page scan and the writer's side were added later the same day. Nothing in this repository existed before that date.

MIT licence.
