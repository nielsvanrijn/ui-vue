# Agent Metro Map

Comparison with the affectUI original (https://www.affectui.com/components/agent-metro-map), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Metro Map now looks frame-identical to the affectUI original. The final average diff over 150 frames (15 s, dark mode) is **0.38**, with a worst frame of 0.57. Pairs where nothing moves sit at about 0.30, and almost all of that is how the text is rendered, since our layout boxes measure the same as theirs. Light mode also matches on a still screenshot pair. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (only files in `ui/affectui/agents/agent-metro-map/`):

- **Card and legend:** the card's radius, padding, background, shadow and spacing now match the original. So do the legend chips: height 28, radius 7, a raised background, a 12×3 colour bar and an 18×18 logo box. The Gemini logo was a multicolour icon; it is now `i-selfhst-google-gemini`, the blue gradient sparkle the original shows.
- **Map grid:** columns now share the full width with 34px side padding, rows are 88px apart, and station positions are rounded to whole pixels. Every station lands on the original's exact coordinates.
- **Lines:**
  - Each line is drawn once over its whole route, at stroke 2.25 and 24% opacity.
  - Segments already travelled are drawn solid. The segment a train is crossing draws itself in over 1.1 s.
  - Only bends in the route are rounded (radius 10); there are no corners at stations any more.
- **Stations:** circles are r=5 with a 2px ring on a raised fill. Stations not reached yet mix 30% of the line colour into the card (40% at interchanges, which use a grey ring). The waiting station turns amber and its ring pulses between 2 and 4px.
- **Station names:** these moved from SVG text to HTML labels (12/16, weight 500) with a card-coloured backing. Placement now follows each station's `labelSide` exactly, and I added `aboveLeft` and `aboveRight`; automatic placement still applies when no side is given. Label colours follow the state: current, passed, not reached or waiting.
- **Trains:**
  - Each train is a 20×20 tile with its own 3×3 pixel glyph per line, taken from the live page.
  - The pixels pulse while a train is running and hold still on its last run.
  - Trains glide 1.1 s with ease-in-out, synced to the line drawing in, with a white trail running just ahead.
  - A train that starts appears at its first stop and glides from there. A line that finishes glides to its last stop before its train disappears.
- **Demo sequence:** the run is rebuilt from the original's timeline as nine steps of 1.84 s.
  - It starts with only Planner and Researcher moving.
  - On the last step Sign-off starts waiting; after 4.2 s Production arrives, and after another 4.7 s the run restarts.
  - The demo box is now 804px wide.

Chrome's screencast goes blank after about 20 s in both recordings, so the waiting phase and the finished state were checked with still screenshots instead of video frames.

## Open points

- The waiting phase and finished state were checked with screenshots only (the screencast went blank after about 20 s).
- New `labelSide` values `aboveLeft` and `aboveRight` were added; document them in the props table.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
