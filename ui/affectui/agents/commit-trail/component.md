# Commit Trail

Comparison with the affectUI original (https://www.affectui.com/components/commit-trail), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

I couldn't finish commit-trail: the dev server at :3123 went down partway through. Nothing listens on that port and no nuxt/vite process is running. I waited about 15 minutes and didn't restart it, per the brief. So my fixes are in place but I haven't checked them by re-recording yet, and there's no final average diff.

**Before the outage:** I recorded the original and our first version, 16 seconds each, and lined up the crops (component box 804×530, card offset +182,+36). Both play the same sequence. Our first version was already close on layout and row positions; the gaps were in colours and small details.

**What differed, and what I changed** (all in `ui/affectui/agents/commit-trail/`):

| Area | Original | Ours before → now |
|---|---|---|
| Card | `#1c1c1e`, 12px radius, 0.5px white ring at 10% plus a soft shadow; bottom padding 10px | `#18181b`, 16px radius, Nuxt UI ring → the project's dark-card mix (#1c1c1f), 12px radius, same shadows, bottom padding 10px. Light mode gets its own shadow. |
| Text colours | white (black in light mode) at fixed opacities: 62% for messages, 46% for the count and sub-commits, 30% for times and the chevron (61/45/27% in light) | zinc tokens, a bit too bright → `color-mix` on `--ui-text-highlighted` at the same percentages |
| Code chips | 17px tall, padding 4px left / 5px right, 3px gap, white at 5% with a 0.5px inset ring, 11px icon at 30%, sits about 1.5px lower | 20px chip with a 1px border → matched |
| Chip icons | a note with a folded corner, and a branch-with-arrow icon | file-text and git-branch → closest Lucide matches, each flipped vertically: `i-lucide-file-text` and `i-lucide-git-pull-request-arrow`. Neither is an exact match; no Lucide icon is. |
| Check circle | 16px, blue `#4fb0fe` at 18% | 18px, `#58b4fe` → 16px, same colour and wash. Light mode accent is `#0190fe`. |
| Merge branch line | short 14px bends: `M9 0 C9 8 21 6 21 14`, straight down, the same bend back, 2.5px dots | long smooth S-curves, 3px dots → rewrote the path to these bends |
| Kind tags | 7px side padding, colour at 12% (srgb). Dark: feature `#3ccb7f`, fix `#ffa04d`, release `#f472b6`; light: `#12a150`, `#e8730c`, `#e0388f`. Added/removed counts and the agent mark colour also differ. | 8px padding, 18% oklab, other colours → matched |
| Time column | 40px wide (30px in sub-commits), right-aligned, flush against the tag | 12px gap, narrower → matched; tag-to-time spacing is now 14px |
| Header chevron | 12px | 14px → 12px |
| Demo | ages show whole minutes (26m, 38m…). Commits appear at +0.6s and +7.6s and land 2.8s after appearing. When the second one lands, only the first commit's age changes (11m → 14m). | every age was 1 minute short, and a global time shift added +3m to all rows → clock now starts 30s back; commits appear at 1.2s and 8.2s and land at 4.0s and 11.0s; only that one age changes |

`pnpm typecheck` passes with 0 errors.

**Still to do once :3123 is back up:**
1. Re-record ours and run `cmp.sh` for the average diff and pairs.
2. Compare the pending row (spinner, "Committing" shine) and the landing fade up close.
3. Compare the trail's fading tail at the bottom of the card. The original's tail and list come to 14px; ours are 18px.
4. Light-mode screenshot pair.
5. Check whether the original loops after 16 seconds; our demo restarts at 17 seconds.

## Follow-up run

Commit-trail now matches the original frame for frame in dark mode. The final average diff is **0.46** (gray, 0–255 scale), and steady frames sit around 0.3–0.45. `pnpm typecheck` passes with 0 errors.

Two notes on the measurement:
- The worst frames (77 at 3.35, 7 at 2.05) both fall in the ~100ms when a new row is opening. Our 10fps capture never lands on that exact moment. The open and fade look the same in side-by-side strips.
- I left the bottom 60px out of the diff. Our docs page has a dark band below the stage there, which is outside my folder.

**Already fixed by the earlier run and confirmed by this recording:** card background and shadow, text colour steps, chip size and font, timestamps, dot size, and the shape of the branch curve.

**Fixed in this run**, all in `ui/affectui/agents/commit-trail/`:
- **Pending row entrance:** the original opens the row's height first, then fades the content in, and the rail stays visible the whole time. Ours faded the whole row in at once. It now opens the height over 300ms, then fades the content in after a 120ms delay, leaving the rail alone.
- **Pending spinner:** ours was 17px with a grey track. It is now 14px across with a 1.5px stroke, a track in the faint accent colour and no fill. The grey rail below it is a little lighter now, matching the original.
- **Rails:** ours stopped 1px short of each dot. They now touch the dot above and below, as in the original.
- **Trail tail:** the original fades straight from the last dot over about 23px, and the card is 344px tall. Ours had a short solid piece, then an 18px fade, and the card was 2px taller. It is now one 23px fade with a 14px spacer, so the heights match.
- **Loop:** I timed the original over 42s. It repeats every 18.4s: pending at +1.6s, landed at +4.4s, second pending at +8.6s, landed at +11.4s. `demo.vue` now uses those times. At the reset the original rebuilds the list, so the dots pop in and the rows rise again. The demo now does the same.

**Light mode:** the static pair matches. The only remaining difference is the small icons in the code chips. The original's branch glyph has three circles and an up-arrow, and its file glyph has two lines. No lucide icon matches either one exactly, so I kept the earlier run's closest choices: `git-pull-request-arrow` and `file-text`, both flipped vertically.

I didn't record the loop reset of our version on video. The demo now rebuilds the list at the reset, as the original does, but I haven't checked that moment frame by frame.

## Open points

- The chip icons (`git-pull-request-arrow`, `file-text`, flipped) are the closest Lucide matches, not exact.
- The loop reset was not checked frame by frame.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
