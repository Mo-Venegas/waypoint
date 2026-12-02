# Working With AI

Waypoint treats an AI chat as a named collaborator, not a hidden helper.

## In a Claude artifact

Publish `src/` as an artifact with the database capability. A Claude chat that can open the artifact reads `AI-START.md` first. It says how to load only the cards a chat needs, how to write results back (summaries, pages, notes, one log line), and the rules: never delete, real clock times, and never pass an AI note off as the owner's words.

## Anywhere else

Open an idea and press **Handoff**. It builds one document with that idea's card, pages and open notes, plus a short instruction, to paste into any chat. Bring the answer back by hand as notes or edits.

## The notes bar

The bar in the toolbar adds a note for the next chat, either on the whole planner (General) or on one idea. Notes marked For Review are what you want the next chat to look at first.

## Who wrote what

Every note, page and log line carries `by`. The app shows yours as "me" (or the owner name in Settings) and the AI's as "Claude", so a suggestion never reads like a decision you made.
