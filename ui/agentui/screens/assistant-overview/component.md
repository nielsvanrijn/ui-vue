# AI Chat / Overview

The start page for people who come back every day: the workspace name as a brand line, the Chat Composer, and a board under it: Activity (40 weeks day by day), Recent chats, Usage (credits meter), Files made for you and This month (with trends). Sending turns it into a chat like AI Chat / Start (it reuses `../assistant-home/ChatStart.vue` and `chat.ts`; the sidebar is the shell's own chat list). Our own build from the public docs and the rendered live page.

## Files

- `AssistantOverview.vue`: the screen.
- `ActivityGrid.vue`: the heat grid (`days: { date, count }[]`, `sampleActivity()`, `level()`): one `role="img"` with the total as its label; hover or ←/→ (a week), ↑/↓ (a day), Home/End show a tip with the day and its chats (also read out), Esc hides it.

## Props / events

`workspace`, `user` as in AI Chat / Start; `loading` (the board as Skeleton shapes, sending waits); `empty` (the board gives way to one Empty State, "Nothing here yet", whose Start a chat button focuses the composer). `navigate(label)`: sidebar items, and `Chat` / `Folders` from the cards' rows and "N more".

## Checked against the original

Full-screen page at 1440 × 900 in dark and light. Grid of four 214px columns with 8px gaps, card padding 10/12, heads 12px, rows 24px with 18px marks, meta 11px, numbers 18px, the heat colours per level measured in both themes, the meter and the trend colours match. Cards are sections named by their heading; the meter has its value text; trends carry their sign and an aria-label ("+12 on last month").

Motion was compared with getAnimations() and frame sequences in dark and light. The board has no entrance animation, as in the original. Sending matches AI Chat / Start: the board fades and the composer glides about 498px down. The activity tip is inverted (ink background, 11px, "6 chats · Wed, Sep 2") and appears without a transition. The hovered day gets a ring with a gap, and the weeks run Sunday to Saturday up to Sat, Nov 7, as in the original.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; the board goes to two columns below 640px and one below 420px, with This month before Files.

## Open points

- The brand line is the workspace's letter tile and name, not the original's logo (deliberate).
- The activity squares and total come from a seeded sample, so they differ from the original's (deliberate).
