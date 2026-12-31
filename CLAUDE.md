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
lib/day.ts              puts a station's day together: timetable, simulation, events
lib/gtfs/               parsing, station index, daily train list
lib/sim/                seeded random, platforms, delays, disruptions, their events, `boardAt`
lib/api.ts              request and response types shared by the server and the page
lib/player/             plays back a day: `player.ts` the logic, `browser-voice.ts` the sound
lib/announce/           event types, timing, queue, display and speech text
lib/announce/languages/ one file per language, with its numbers as words, and the registry
lib/clock/              virtual clock, clock times, dates
lib/tts/                ElevenLabs client, cache
lib/net.ts              the address ranges allowed to connect
scripts/                gtfs-fetch.ts, voice-test.ts, sample-gtfs.ts, day.ts, release-prepare.sh
tests/                  all tests
data/sample/            invented sample timetable, committed
data/gtfs/              real data, gitignored
config/stations.json    platform count per station, optional override
```

## Commands

`gtfs:fetch` is a planned name. Remove this note once it exists.

- `npm run dev`, `npm run build`, `npm start`
- `npm run typecheck`, `npm test`, or both: `npm run check`
- `npm run voice:test`: render all sentences to `.cache/voice-test/` (uses paid credits). `-- --dry-run` only counts characters. The ElevenLabs plan allows 3 requests at a time
- `npm run sample:gtfs`: rewrite `data/sample/`, always with the same content
- `npm run release:prepare [patch|minor|major]`: bump the version. It commits, so only the developer runs it
- `npm run day -- --station "<name>" [--date <YYYY-MM-DD>]`: print a station's day as text
- `npm run gtfs:fetch`: download the MÁV timetable. At most 10 ZIP downloads an hour, never retry automatically

## Conventions

- `lib/sim`, `lib/announce` and `lib/clock` are pure: no network, file system, `Date.now()` or `Math.random()`.
- Times are seconds from the start of the service day and can exceed 24:00. No `Date` for calculations within a day.
- The feed is parsed on the first request and kept in memory. Restart the server after changing `data/`.
- The same seed, station and date always give the same day.
- The board shows only what is known at the current virtual time. Every announcement agrees with the board at its `announceAt`.
- Clicking a train on the board repeats its valid announcement, or moves the clock to its next one. Never play an announcement ahead of its time: it would give away what is still to come.
- Only `lib/sim` adds delays, cancellations and platforms, so real-time data can replace it later.
- Displayed text uses digits, spoken text uses words.
- Destinations take „felé”. Never inflect Hungarian town names.
- A new language is one file in `lib/announce/languages/` and one registry entry in its `index.ts`. Events carry data, such as a train's type and name, never words.
- `lib/player/player.ts` knows nothing of React or audio, so it is tested with fake timers and a fake voice.
- Tests never call ElevenLabs.
- The four bands fit on a laptop screen without scrolling. On phones the announcement comes before the board.
- The app must start and work without a `.env`.

## Workflow

- Work in phases and stop after each one for approval.
- Before committing, run the type check and tests.
- Only the developer commits, pushes, merges and releases. Never do it, not even when asked to finish a phase. Always suggest a commit message instead.
- All work happens on `develop`. `main` holds releases only and changes only through a pull request from `develop`.
- Every such pull request is a release: its title is the subtitle, its description the release notes. `.github/workflows/release.yml` checks it, then tags and publishes it after the merge.
- Versions stay at `0.x` during development. The first release is `0.1.0`.
- When behavior, commands or environment variables change, update the README, `.env.example` and this file in the same commit.
