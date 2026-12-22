# Project Flow

A self-playing scene on a fixed 2312 × 1644 artboard, scaled to the width of its box (the layout never reflows). A client card slides in, then the task, client notes, "Assigned Roles", project manager and UX designer build up one after another while blue connectors draw in. A hand then drags the tilted subtask cards in along a dashed guide, drops them with a small bounce (the blur clears, the cards straighten), lets go and moves away; the last connector draws into the subtasks. Plays once, from the moment it scrolls into view. Decorative: one `role="img"` with a label, the rest hidden from screen readers. Own build from the original's public docs and its rendered page (tier pro).

## Props

| Name | Type | Default | Notes |
| --- | --- | --- | --- |
| `theme` | `'light' \| 'dark'` | `undefined` | Left out it follows a `.dark` ancestor |
| `label` | `string` | "A client task branching into subtasks and assigned roles" | Accessible description |
| `avatars` | `[string, string, string]` | `undefined` | Square portraits for the yellow, purple and pink team member; a neutral user icon when left out |
| `clientIcon` | `string` | `'i-hugeicons-loader-pinwheel'` | Iconify name of the client's logo |

No emits or slots. Set `--ui-pf-fade` to the page colour so the soft blurred edges blend in (defaults to `--ui-bg`). With `prefers-reduced-motion` everything appears in its final state right away.

## Checked against the original

Rendered DOM and computed styles (positions, card sizes, borders, shadows, type sizes and colours in both themes, connector paths, every keyframe, delay and easing), screenshots of the build-up at several moments and of the end state in dark and light, plus 2× crops of the cards and tool tiles. Motion compared as a frame sequence (all animations paused at the same times from 0.3 to 5.7s, dark and light) and the reported keyframes, delays and easings: identical after these fixes. The scene now starts on mount like the original (it used to wait for scroll into view), the second subtask card starts from its own lighter shadow, and the hand is drawn at the original's size.

## Open points

- Avatars are the repo's portraits (photos) instead of the original's illustrated faces; the demo passes them in.
- Logos are Iconify icons (`i-logos-*`, `i-simple-icons-framer`), the client logo a Hugeicons pinwheel, and the hand our own drawing (the original's open hand spreads its fingers wider): close to, not the same as, the original's artwork.
- The light theme's tool rings are drawn as filled rounded squares behind the tile (the original masks them to a ring); the tiles cover the difference. Icon spacing in light is ~5 artboard px tighter.
- The original's reduced-motion state leaves the connectors undrawn and the subtasks tilted; ours shows the finished scene, as its docs describe.
