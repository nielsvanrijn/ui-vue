# Agent / Skills

What your agent knows how to do. Installed skills are cards with a switch. Discover lists skills to install, with category filters and a search. The skill you pick opens on the right with its 14-day runs, the phrases that trigger it, its steps, what it needs (with a link to Permissions) and where it ran lately. Our own build from the public docs and the rendered live page, inside the shared App Shell.

## Files

- `AgentSkillsScreen.vue`: the screen.
- `NewSkillModal.vue`: New skill, with four ways in:
  - Describe it: a stand-in draft while the pixel mark twinkles.
  - Write it yourself.
  - Upload a SKILL.md: name and description come from the front matter, the steps from the list items.
  - Browse skills: closes the window and focuses Discover.
- `skills.ts`: types, labels, `SAMPLE_SKILLS`.

## API

Props:

| Prop | Default | Notes |
| --- | --- | --- |
| `skills: Skill[]` | | |
| `defaultSelected` | `'voice'` | |
| `onInstall(id)` | | May return a promise. The ring fills for at least 1.4 s and until the promise settles. |
| `labels` | | |
| `active` | | |

Emits: `toggle(id, enabled)`, `remove(id)` (yours and community skills only), `create(skill)`, `select(id)`, `navigate(label)`.

`Skill`: `{ id, name, description, category, icon?, tone?, source: 'builtin' | 'yours' | 'community', author?, version?, installed?, enabled?, uses?, installs?, triggers?, steps?, daily?, needs?, usedIn? }`.

## Keyboard and accessibility

- J/K and the arrow keys step through Installed, then Discover. ↑/↓ move by the number of grid columns. Enter opens a skill; Space toggles a switch (`role="switch"`).
- `/` focuses the search. Esc clears it, and ↓ steps into the results.
- The category filters are one Tab stop, moved with ←/→.
- Install is announced in a polite live region ("Installing PDF forms", then "PDF forms: Installed").

## Motion

- Install shows a filling ring, then a check that pops in. 0.8 s later the card fades in Discover and lands among Installed out of a blur with a blue glow and a ring wave, while the count ticks up.
- The chart's bars grow in one after another, 24 ms apart.
- New skill fades in its backdrop and rises its box; switching how to start swaps the form in. It closes at once.
- With reduced motion the ring is simply full, and nothing glows or grows.

## Comparison with the original

Checked against the original's full-screen page in dark and light. The header, filters, 3-column tiles (233 × 118), switches, Discover cards with their install button and the whole panel match closely. Motion was compared frame by frame (bars, install from click to landing, hover, switches, filters, the New skill dialog) in dark and light.

Narrow widths (390, 768, 1024) were compared too: below 560px of page search folds to an icon, New skill is icon-only and the padding tightens.

## Open points

- Describe it fills in a local stand-in draft; wire it to your agent for a real one.
- The shell header's padding at narrow widths is 4px off the original (shell-owned).
