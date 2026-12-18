# Overlap

A daily guessing game built on the "the Venn diagram of X and Y is a circle" meme.

1. **Where you fit**: tap your spot in yesterday's Venn diagram (skipped if you voted yesterday).
2. **Guess the overlap**: drag the circles to guess how much of a circle it is, in one guess.
3. **Results**: see the real breakdown, share your score and vote on tomorrow's questions.

Answers stay private by default. Saturdays are Spicy Saturday: anonymous questions, nothing about you is saved or shown.

## Status

Prototype. The puzzle data is made up and votes are only saved in each player's own browser.

## Run locally

```bash
python3 -m http.server 8000 --directory public
```

## Deploy (Cloudflare Pages)

```bash
npx wrangler pages deploy public --project-name overlap --branch main
```
