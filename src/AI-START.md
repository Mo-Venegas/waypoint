# Start here (for an AI chat)

This artifact is a planner (Waypoint). The page files (index.html, app.js, app.css) are the app; do not read them. Everything you need is in its database: read one document or query a collection, and write documents back.

## Who writes what

- **Project folders** (each with its own notes file, such as a CLAUDE.md) hold the truth for code.
- **This planner** is the middle layer, written by AI for AI: status, summaries, decisions, notes and build notes.
- **The owner's words** are notes with `by: "me"`. Everything an AI writes has `by: "claude"`. Never write `by: "me"`, and never present an AI note as something the owner decided.

## Start of a chat

1. Read `meta/main`: `settings.preamble` holds the owner's rules for AI chats, and `dims` says what the label ids mean.
2. Read `meta/index`: it gives `{cards: {id: name}}`. Find the cards this chat is about.
3. Load only what the chat needs:
   - **A quick question, or several projects:** `cards/<id>` and `pages/<id>.where-it-stands`.
   - **Working on one project:** add `pages/<id>.claude-context`.
   - **Planning one idea in depth:** query pages where `card == <id>`, notes where `card == <id>`, and cards where `parent == <id>` (ideas folded into it).
4. **Review notes:** query notes where `kind == "review"`. The open ones (`done: false`) for your cards, plus any with `card: ""`, are what the owner wants this chat to look at. A `ref` field points at a loose thought (`notes/<ref>`); read it alongside.

Card fields: `n` name, `intent`, `sum` (`{now, next}`, short), `status`, `next`, `note` (worth knowing), `src` (where the status came from), `dims`, `links`, `parent`, `steps`, `fields`.

If `meta/index` is missing, the database is empty: read `seed.json` from the artifact files instead.

## Build notes

Every project card carries two AI-written pages:

- **`pages/<id>.claude-context`** (order 1): where it lives (machine, folder, URL), files to read first, the stack in a few lines, how to test, and the rules that bite. Pointers, never copies of file contents.
- **`pages/<id>.where-it-stands`** (order 2): what's built, what's waiting on the owner (one line each), known debt.

Bold labels, short lines, no history, under about 300 words. The demo card "Waypoint (this planner)" is the example.

## Updating the plan

Only when the owner asks.

**Times:** every `updated` and `at` is the real current UTC time, like `2026-11-21T01:30:00Z`, read from a clock. Never guess or round a time: a future one sorts above everything else.

- **Idea changed:** merge into `cards/<id>` and set `updated`. If `status` or `next` changed, also rewrite `sum`: one short complete sentence each for `now` and `next`, under about 90 characters. Parked ideas leave `next` empty.
- **Shipped or decided something:** rewrite where-it-stands.
- **Review notes you handled:** set `done: true` and add a `claude` note on the same card saying what you did.
- **New page:** `pages/<cardId>.<slug>` with `{card, title, order, md, updated, by: "claude"}`.
- **A suggestion, question or lost idea:** `notes/<new id>` with `{card, text, kind, by: "claude", at, done: false}`. `kind` is note, idea, question, decision or debt (`review` is the owner's alone). A note with `card: ""` is a loose thought on the wall.
- **One log line:** `log/<new id>` with `{text, by: "claude", at}`, starting with the card's name.
- **New or renamed idea:** keep `meta/index` true.
- **Check the card last:** `status`, `next`, `sum` and `dims` must agree with where-it-stands, and `updated` must be today.

## Rules

Never delete anything. Times come from a clock, never a guess. Don't touch `meta/wall` (how the owner arranged the wall) or `meta/main` unless asked.

## If you can't reach the database

Ask the owner to open the idea in the planner, press Handoff and paste the document into the chat.
