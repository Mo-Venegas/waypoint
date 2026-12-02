# Waypoint

A planner shaped like a wall. Ideas are stickies you drag into sections, connect and fold into each other. A List view and a Notes page show the same data in other ways. It is built for working with AI chats: a chat reads one idea's card instead of the whole plan, and every note says whether you or the AI wrote it.

- **Wall:** sections, loose thoughts, drag to arrange, connect, fold one idea into another, Tidy, Align and a mini-map.
- **List:** every idea in columns, grouped by any label (Horizon, Appetite, Home, Category, Hill).
- **Notes:** notes grouped into For Review, Loose, On Ideas and Done. Each one is marked as yours or the AI's.
- **Each idea:** a short summary (now and next), status, steps, links, pages (Markdown) and notes.
- **Handoff:** one button builds a document about one idea to paste into any AI chat.
- **Designs:** five looks, seven backgrounds and seven accents, light and dark.
- **Import and export:** the whole planner as one JSON file. Import merges by id and never deletes.

![The wall: ideas in sections by horizon, with loose thoughts on top](media/wall.png)

![An idea open: summary, next move, steps, where it stands, and a notes bar for the next AI chat](media/idea.png)

| List | Notes | Paper design |
|---|---|---|
| ![List view grouped by horizon](media/list.png) | ![Notes page: for review, loose and on ideas](media/notes.png) | ![The same wall in the light Paper design](media/paper.png) |

*Screenshots use the made-up demo planner that ships in `src/seed.json`.*

## Run it

```
git clone https://github.com/Mo-Venegas/waypoint.git
cd waypoint/src && python3 -m http.server 8000
```

Then open http://localhost:8000. Any static file server works; there is no build step and nothing to install. The first visit loads the demo planner from `seed.json`. Your data stays in this browser (localStorage), so use Settings, Export now and then.

## Two homes

The same files run in two places:

- **A plain web page** (above): data in your browser.
- **A Claude artifact:** publish the files in `src/` as an artifact with the database capability. The page then saves to the artifact's database, and Claude chats read and write the same data by following `src/AI-START.md`.

See [How It Works](docs/How%20It%20Works.md), [Data Model](docs/Data%20Model.md) and [Working With AI](docs/Working%20With%20AI.md).

## Test

```
python3 tests/test_empty_check.py
```

It runs the page in headless Chromium (needs Playwright for Python) against a fake database and proves the app never fills a full database with the demo seed, even when the database answers slowly, from cache or with errors.

## How this was built

Directed by its owner and written with Claude (Anthropic), first in claude.ai chats and then in Claude Code, over many short rounds of "here's what feels wrong". The owner set the direction and judged every version by looking at it; Claude wrote the code, the tests and these docs. See [How This Was Built](docs/How%20This%20Was%20Built.md).

## Licence

MIT. See `LICENSE`.
