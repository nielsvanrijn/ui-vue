# Case Model

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

In dark mode, case-model now matches the original nearly frame for frame: the average diff over the 150 frames is **1.23/255** (worst frame 1.63). I couldn't do the light-mode screenshot check, because the dev server on :3123 went down partway through. Nothing was listening on that port for over 10 minutes and I didn't restart it.
**What differed and what I changed** (only files in `ui/agentui/agents/case-model/`):
- **Size and scale:** ours was laid out at roughly their on-screen size, so all text was too big (13px against their effective 11.2px). Theirs is built at full size (872px wide) and shrunk to fit. I redid the geometry the same way: stages 240 wide with 60 between, cards 208×84, milestones 34 high, 28 between rows, and connectors meeting cards 42px from the top.
- **Colours:** every line and text tone in light and dark now uses the measured values, built on `--ui-text-highlighted`. That covers the folder, cards, trays, chips, dashed stage and optional outlines, stage tags, connectors, knobs and diamonds. The colours for Done, Needs approval, working, the case file and the folder icons also match.
- **Tabs:** they now overlap by 10px, have rounded tops and curve into the folder at the bottom. Each one further from the open tab is darker, its icon and text are dimmed, and the case numbers use even-width digits.
- **Cards:**
  - The heading row moved down 2px, the meta reads "0/2" and the progress ring matches theirs.
  - Agent marks show all nine squares, twinkling, while working, and the squares are the same size as theirs.
  - The demo now gives each agent a seed and colour that reproduce their exact patterns.
  - The people have photos and Stripe's step takes 1.3s.
- **Motion:**
  - When a task finishes, a light with a soft tail runs along its connector for about 1s, and the lit connector stays blue.
  - A soft blue glow sweeps through a card as it starts, coming in from where its connector enters.
  - Diamonds and milestone checks pop when they fill, and documents drift in.
- **Timing:** tasks run 2.2s by default, approvals 2.8s, and work starts 0.7s after the last thing it waits for is done. The case restarts 2.6s after it closes, which matches their sequence to within about 0.1–0.3s.

**Still different:**
- Mara's photo is a different person, because it is a local portrait from `ui/agentui/portraits/`.
- Our start-up glow is a little stronger and more even than their softer, blobby one.
- The colours for "Needs approval" in light mode are my guess; I never measured them.

## Follow-up run

Light mode now matches the original, with one exception: the two avatar photos. I fixed two differences, and the light pair's average diff went from 2.32 to 2.11. Dark mode at the same moment (15s) is 1.97 after the fix and still looks right (the 1.23 from before was the average over the whole recording).
**What I changed** (`ui/agentui/agents/case-model/CaseModel.vue`):
- **Light "Needs approval" colours:** these were the guessed values, now replaced with the ones measured on the live page. Text went from `#c2620a` to `#b25e00`, and the background from `rgb(242 161 92 / .14)` to `rgb(242 138 46 / .12)`. The other chips (Done, Waiting, Optional) already matched exactly.
- **Diamond above "Site visit":** ours turned solid blue once the step before it was done, but on the original it stays hollow while the optional step isn't planned. I added a check so it stays hollow until the step is planned. This was wrong in dark mode too, and it now matches in both.

**Still different:**
- **Avatars (the main remaining diff):** the original serves its own photos (`/avatars/mara.jpg`, `/avatars/theo.jpg`), while ours are local portraits from `ui/agentui/portraits/`, so the faces differ. I left them as they are.
- **Blue glow on "Approve the payout":** only showed in the 13.6s still. That's a difference in timing, not in how the frames look.

## Open points

- Mara's photo is a local portrait from `ui/agentui/portraits/`; the original serves its own photos.
- The start-up glow is a little stronger and more even than the original's.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
