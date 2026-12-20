# Venn

A daily guessing game built on the "the Venn diagram of X and Y is a circle" meme.

1. **Where you fit**: tap your spot in yesterday's Venn diagram (skipped if you voted yesterday).
2. **Guess the overlap**: drag the circles to guess how much of a circle it is, in one guess.
3. **Results**: see the real breakdown, share your score and vote on tomorrow's questions.

Answers stay private by default. Saturdays are Spicy Saturday: anonymous questions, nothing about you is saved or shown.

## How it works

- **Every day's result comes from votes cast before it starts.** After guessing, players answer tomorrow's two yes/no questions. Votes are anonymous: each phone gets a random id, and the database only keeps a one-way hash of it per question pair, so one phone votes once per pair and its answers can't be linked.
- **A new puzzle starts at midnight Central time** (`TZ` in `lib/game.js`).
- **Each day's category follows the weekday** (Spicy on Saturdays). A new day takes the next hand-picked pair queued for its category in the `pairs` table, or a random pair if none is queued. Random picks skip questions used in the last two weeks.
- **Before launch, the site is a survey.** Testers answer the questions for the first week: the first 2 debate, 2 habits, 2 wild and 1 spicy queued pairs, which is what any 7 days in a row will use. Those answers become week one's results, whatever day you launch.
- **Thin days fall back to an estimate.** Under 5 votes (`MIN_VOTES`), a day uses its estimate and says so on screen.

## Launch

Until a launch date is set, the site shows the pre-launch survey. To launch, set the date of puzzle #1 (it starts at midnight Central that day):

```bash
npx wrangler d1 execute overlap --remote --command "INSERT OR REPLACE INTO settings (key, value) VALUES ('launch_date', '2027-01-05')"
```

Don't change the date after launch: it would renumber the days.

## Queue a pair

```bash
npx wrangler d1 execute overlap --remote --command "INSERT INTO pairs (category, q_a, q_b) VALUES ('habits', 'car-singers', 'sock-sleepers')"
```

The question ids come from the `questions` table. Before launch, changing the first 7 queued pairs changes the survey.

## Code

- `public/index.html`: the whole game page.
- `functions/api/day.js`: `GET /api/day` returns today's puzzle and results, and tomorrow's questions.
- `functions/api/vote.js`, `functions/api/play.js`: record anonymous votes and plays.
- `functions/api/submit.js`: question ideas and feedback.
- `lib/game.js`: the daily clock, puzzle picking and vote counting.
- `migrations/`: the Cloudflare D1 database tables and the question pool.

## Run locally

```bash
npx wrangler d1 migrations apply overlap --local
```

```bash
npx wrangler pages dev
```

Locally, set a launch date in the local database (same command with `--local`), then add `?n=3` to the address to play any day.

## Add or change questions

```bash
npx wrangler d1 execute overlap --remote --command "INSERT INTO questions (id, category, text, group_name, est_yes) VALUES ('sock-sleepers', 'habits', 'Do you sleep with socks on?', 'Sock sleepers', 0.3)"
```

To schedule a specific pair, insert a row into `puzzles` for that day before it starts.

## Read question ideas and feedback

Players send these from the links at the bottom of the page. They're saved in the `submissions` table.

```bash
npx wrangler d1 execute overlap --remote --command "SELECT id, created_at, kind, text, group_name, contact FROM submissions WHERE status = 'new' ORDER BY id"
```

Mark one as handled (`read`, `used` or `ignored`):

```bash
npx wrangler d1 execute overlap --remote --command "UPDATE submissions SET status = 'read' WHERE id = 1"
```

## Deploy (Cloudflare Pages)

```bash
npx wrangler d1 migrations apply overlap --remote
```

```bash
npx wrangler pages deploy --branch main
```
