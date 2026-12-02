# How This Was Built

Waypoint started as a one-page project map in a Claude chat and became a general planner over about twenty versions in a week, each one a short round: the owner looked at it, said what felt wrong, and Claude changed one thing.

Some turns that shaped it:

- **v6** had eight views. The owner called it "a bit much": a planner should be simple brainstorming and remembering ideas. **v7** cut it to Wall, List and Notes.
- **v7.2:** use the width, not the height. Loose thoughts became a wide strip, lists became columns.
- **v8.1:** the Find bar became a notes bar, because writing notes for the next chat mattered more than searching.
- **v8.3:** cut-off paragraphs were out. Every idea got a short, complete summary (now and next) instead.
- **v8.8:** the idea window became a centred dialog about two thirds of the screen, and the sharper Terminal look became the default.

The owner never wrote code. He set the direction and judged every version by looking at it. Claude (Anthropic) wrote the code, the tests and these docs, first in claude.ai chats and then in Claude Code.
