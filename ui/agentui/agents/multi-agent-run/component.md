# Multi-Agent Run

Several lead agents working on one goal at once, each with its own subagents on a line below it, in a list of fixed height that follows the newest work.

Our own build from the public docs and the rendered page; no source was read. `run.ts` holds the types and the clock's format, `RunAvatar.vue` the round marks, `RunItem.vue` one lead with its subagents.

**Compared with the original** (Clean preview, dark at 1280 over a whole run; light with a lead folded, the run stopped and the list scrolled; light at 390): card size and place, rows, lines, tags, status marks, the timing of the demo and the gliding list are the same. The goal, the tasks and the results are our own.

**Checked on its own:** focus and the wheel stop the list from following, the arrow button picks it up again, folding a lead while it glides, a run that opens with 90 subagents, 200 to 380px wide, right to left, reduced motion, leaving the page while it runs.

**Differs**

- Logos and stat icons are an Iconify name, `{ icon, color, class }` or a component; `class: 'dark:invert'` is for black marks that don't follow the text colour.
- `onStop` and `onRestart` are props, because the button is only there when they are set; `@stop` and `@restart` do the same.
- The Tokens icon in the demo and the arrow button are Lucide icons.

## Open points

- Touch scrolling was not tested on a phone.
- Not tried with a real screen reader.
