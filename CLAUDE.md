# TIMEA

*Többnyelvű Információs és Menetrendi Asszisztens.* A local web demo that plays back one day at a railway station from a GTFS timetable, showing and speaking announcements in Hungarian, then English. Learning project, public repo, MIT license. Simplicity comes first.

## Language

- Talk to the developer in Hungarian.
- UI text and the README are in Hungarian. The README also has a short English summary.
- Code, comments, commit messages and this file are in English.

## Hard boundaries

- Real MÁV data never enters the repo, not even as test data or an excerpt. It lives only in `data/gtfs/`, which is gitignored. Tests use `data/sample/` or handmade fixtures.
- No MÁV feeds from third-party mirrors, and no credentials found elsewhere.
- API keys stay on the server. They never reach the browser, logs, error messages or commits. Never print the contents of `.env`.
- No generated audio in the repo.
- No database and no language model in the app. Sentences come from templates.
- No MÁV logo or branding, and no imitation of the current station announcer's voice. The label „Szimuláció” is always visible.
- The server accepts connections only from `127.0.0.0/8` and `192.168.0.0/16`, checked on `socket.remoteAddress`, never on headers.
- `/api/tts` accepts an event ID, never free text.

## Stack

Next.js (App Router), React, strict TypeScript, CSS Modules, Vitest, `tsx`. One npm package. A new dependency needs a reason and the developer's approval.

## Structure

```
server.ts               custom server with the address filter
app/                    page and API routes
components/             React components
lib/gtfs/               parsing, station index, daily train list
lib/sim/                seeded random, platforms, delays, disruptions
lib/announce/           events, queue, hu.ts, en.ts, numbers as words
lib/clock/              virtual clock
lib/tts/                ElevenLabs client, cache
scripts/                gtfs-fetch.ts, voice-test.ts, sample-gtfs.ts, day.ts
data/sample/            invented sample timetable, committed
data/gtfs/              real data, gitignored
config/stations.json    platform count per station, optional override
```

## Commands

These are the planned names. Remove this note once all of them exist.

- `npm run dev`, `npm run build`, `npm start`
- `npm run typecheck`, `npm test`
- `npm run voice:test`: render all sentences to `.cache/voice-test/` (uses paid credits)
- `npm run day -- --station "<name>" --date <YYYY-MM-DD>`: print a station's day as text
- `npm run gtfs:fetch`: download the MÁV timetable. At most 10 ZIP downloads an hour, never retry automatically

## Conventions

- `lib/sim`, `lib/announce` and `lib/clock` are pure: no network, file system, `Date.now()` or `Math.random()`.
- Times are seconds from the start of the service day and can exceed 24:00. No `Date` for calculations within a day.
- The same seed, station and date always give the same day.
- The board shows only what is known at the current virtual time.
- Displayed text uses digits, spoken text uses words.
- Destinations take „felé”. Never inflect Hungarian town names.
- A new language is one template file and one registry entry.
- The app must start and work without a `.env`.

## Workflow

- Work in phases and stop after each one for approval.
- Before committing, run the type check and tests.
- Always suggest a commit message.
- Do not commit and/or push on your own. Always ask the developer first.
- When behavior, commands or environment variables change, update the README, `.env.example` and this file in the same commit.
