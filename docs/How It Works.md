# How It Works

Waypoint is three files and a seed: `index.html` (the shell), `app.js` (the whole app, plain JavaScript, no dependencies), `app.css` (all styling) and `seed.json` (the starting data).

## Where data lives

When the page starts, `boot()` in `app.js` picks a store:

1. **Inside a Claude artifact** (`window.claude.use` exists), it asks for the artifact database. If it gets one, it listens to five collections (`cards`, `pages`, `notes`, `log`, `meta`) and redraws when all have answered.
2. **Anywhere else** (a plain web server, or a database that can't be reached), it uses this browser's localStorage, under the key `waypoint:v1`. A banner says so when the database couldn't be reached.

## The empty check

A new, empty planner is filled from `seed.json`. The risk is the opposite case: a full database that looks empty for a moment (a cached answer, a slow connection) must never be filled, or the seed would overwrite real cards. So before seeding, the app asks the database directly for `meta/main`, waits and retries while the answer comes from cache, and seeds only on a confirmed "missing". `tests/test_empty_check.py` checks this.

## Saving

One user action is one commit: it updates the card index, records an undo step (the last 20), saves each changed document and redraws. Writes to the same document are chained so two saves never race.

## Per-browser choices

The Design (look, background, accent), density, view, connection lines and mini-map are kept per browser. A new browser starts with the planner's saved Design.
