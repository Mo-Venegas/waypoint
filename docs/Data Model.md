# Data Model

Five collections. The export file (Settings, Export) is the same shape: `{meta, cards, pages, notes, log}`.

- **`meta/main`:** the planner itself: `name`, `tagline`, `dims` (the labels: Horizon `h`, Appetite `size`, Home `home`, Category `cat`, Hill `hill`, each with options), `threads` (named lines through several ideas) and `settings` (`owner`, `preamble` for AI chats, `theme`, `density`, `focusLimit`, `staleDays`).
- **`meta/index`:** `{cards: {id: name}}` for every idea not archived. The app keeps it in step.
- **`meta/wall`:** the wall's sections and every sticky's position. Missing means the app lays the wall out by itself.
- **`cards/<id>`:** one idea: `n` (name), `intent`, `sum: {now, next}`, `status`, `next`, `note`, `src`, `dims`, `links`, `parent` (folded into), `steps`, `fields`, `order`, `archived`, `created`, `updated`.
- **`pages/<cardId>.<slug>`:** a Markdown page on an idea: `card`, `title`, `order`, `md`, `by`, `updated`.
- **`notes/<id>`:** `card` (empty for a loose thought), `text`, `kind` (review, note, idea, question, decision, debt), `by` (`me` or `claude`), `at`, `done`.
- **`log/<id>`:** `text`, `by`, `at`.

`review` notes and `by: "me"` are the owner's alone; an AI writes `by: "claude"`.
