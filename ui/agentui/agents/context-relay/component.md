# Context Relay

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

I've rewritten Context Relay to match the original's measured layout, colours and timing, but I haven't checked any frames of it. The dev server at :3123 went down right after my edits. It refused connections for about 14 minutes and I didn't restart it, per the brief. So I have no new recording, no frame comparison, no final average diff and no light-mode screenshot pair. `pnpm typecheck` passes with 0 errors.

**Baseline before my changes:** average diff 6.49 (max 7.07) over 151 frames. 95 of the original's frames matched the same one of ours, because the two demo sequences differed.

**What differed and what I changed** (only in `ui/agentui/agents/context-relay/`):
- **Layout:** cards were 118px tall with 12px radius and the tray 440px with 12px radius. They are now 115px / 8px and 450px / 14px, with a 10px gap. The whole component is now 720×575 like the original.
- **Card details:** the mark box is now 22px, the status badge 18px high with 4px radius, and the model logo 10px. The footer line always keeps its 18px.
- **Task rows:** they are now 74px tall with 10px radius and a 3px row gap. Done tasks fade the whole row to 0.6 instead of greying the title. The tokens chip and the queue header now use the original's spacing.
- **Colours:** our zinc tokens are replaced by the original's alpha whites (0.9, 0.62, 0.46, 0.07) on #1c1c1e cards and a #161618 tray. The blue, orange and green status colours, the bar fills (including the grey retired bar), the handoff-note fill and the empty-slot inset shadow now match too. Light-mode values come from the original's computed styles.
- **Handoff link:** now an SVG line with end circles on the card edges. The blue line draws in over 0.76s and the far circle pulses. While handing off, a blue streak runs along the line every 1.1s. The "Handoff" pill now always shows, lights up and gives a small scale bump.
- **Motion:** the activity line now has a 2s shimmer while working or handing off, and the spinner turns once per 0.9s. New cards fade and rise in over 420ms, and the handoff note drops in over 460ms. Moving tasks now take 720ms, start 90ms apart, and lift 14px and scale to 1.03 with a deeper shadow.
- **Mark:** squares show the instance's own pattern when not working, and all nine twinkle while working. I added a `pattern` field to instances so the demo can match: Researcher #1 shows all nine, Researcher #2 a fixed shape.
- **Demo sequence:** I removed our extra 78k opening step and changed the step times to the original's (1.3s steps, 1.5s handing off, 1.4s retire, 4.2s "All done"; 14.9s per loop). The handoff note now has the full text. The Reviews and For Mia tag colours are corrected, and the Notion icon is now white.
- **Footer text:** while handing off, the footer now shows the last finished task until the note exists, then "Passing 2 tasks on".

**Approximations still to check:** the Idle badge uses `i-lucide-loader`. The 80% tick colour and the light-mode orange shimmer colour are estimates.

## Follow-up run

context-relay now matches the original frame for frame: the average diff dropped from 6.49 to **0.55** (max 1.46) over 151 compared frames. `pnpm typecheck` passes with 0 errors.

- **What was left:** I didn't need further fixes. The earlier run's rewrite already holds. It mostly changed `ContextRelay.vue`, with small changes to `demo.vue`, `RelayMark.vue` and `relay.ts`; `meta.ts` is untouched. Layout, cards, badges, colours, handoff connector, progress bars and the demo sequence all match.
- **Worst frames (diff 1.1–1.5):** these are the two task cards in mid-flight to Researcher #2. They sit a few pixels from the original because the timing differs, which the brief allows. The resting frames are effectively identical.
- **Recording ours:** `#preview > div.stage > div` doesn't exist on our page, which is why the first attempt timed out. I recorded `.crl` instead, cropped at x−42 to the same 804×575 box.
- **Light mode:** the card content matches the original. In the original's screenshot the component sits about 130px lower because the page header is in the crop, so judge it by eye, not by pixel diff.

**Icons (Hugeicons pass):** the queue icon, the Done ticks and the reviews star now use the original's Hugeicons (`left-to-right-list-bullet`, `tick-02`, `star`). The handing-off arrow stays Lucide's `arrow-right`, which the original draws. The original's spinners, table, note and token glyphs are its own drawings, so those keep their Lucide stand-ins.

**Icon strokes:** the queue icon and last-message arrow at 1.8, task source icons at 1.6 and the spinners at 2.5, as measured on the original.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- The Idle badge icon may be 1–2 px off; the original draws its own dashed ring there.
- The 80% tick colour and the light-mode orange shimmer colour are estimates.
