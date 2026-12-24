# Computer Use

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

I've rebuilt the component and demo, but haven't compared any frames yet: the :3123 dev server went down partway through and is still down. No nuxt or vite process is running and `curl` gets nothing back. I waited about 15 minutes, and the brief says not to start it myself.

**What differed from the original, measured on the live page:**
- **Card:** the original is 600×416 with a 14px radius, 14px padding and a thin 0.5px edge shadow. Ours was 424px tall with a ring and different spacing.
- **Header:**
  - The badge spinner is an SVG arc with a faint track (12px, turns every 0.9s), and the badge is smaller (20px tall, 11.5px text).
  - The 3×3 mark pulses in a wave from one corner.
  - The model logo is 12px.
- **Window:**
  - Radius 6, a 22px title bar with its own colours and a 15px URL bar.
  - The page is 960×480, scaled to fit.
  - The cursor's name tag can spill past the window edge. Near the right edge it is cut off with "…" at the card edge.
- **Cursor and tag:** different arrow shape and offsets. The tag has a pink-purple-blue gradient edge on its bottom side, and it is light in dark mode and dark in light mode.
- **Step bar:**
  - The spinner is replaced by a progress ring that fills step by step (e.g. 2/6).
  - The shimmer runs over both the label and the detail (2.2s).
  - Each new step fades in from 3px below.
  - The Take over button is 28px tall with a 6px radius.
  - The step icons are different.
- **The fake page:**
  - Our page was a different layout.
  - On the left are three screens, vertically centred:
    - Company name: the input has a coloured glow behind it, and short forms appear as chips.
    - Tone and reply length: two segmented pickers.
    - "Your assistant is ready": a summary list.
  - On the right is a dashboard behind a fade-out mask. It scrolls down 138px and back, and its placeholders fill in with a short fade and blur: the assistant name and greeting, "Also answers to Lumen", tab labels, the "L" logo, and Draft changing to Live.
- **Loop (12.5s):**
  - It starts on a blank `about:blank` page and fades the page in.
  - The cursor hits fixed points: field, +, arrow, Friendly, Continue, Open dashboard.
  - At Done the cursor fades out and drifts back to the top right.
  - The + button is dimmed while the field is empty.

**What I changed:**
- **`ComputerUse.vue`:**
  - Rebuilt to the measurements above, with separate light and dark colours taken from the original's light mode too.
  - The props, emits and screen-reader list are unchanged.
  - The cursor moved to its own layer above the clipped page.
- **`demo.vue`:** new 960×480 fake page and a script that follows the original's 12.5-second sequence.
- **Pro-item rules:** I built everything from measured sizes, colours, timings and visible text only. I read none of the original's scripts or registry files. Icons are Iconify (`i-hugeicons-*`, `i-lucide-*`, the Claude logo); the few small SVGs (plus, lock, cursor) are my own.

**Not yet verified, so likely to need tuning once frames can be compared:**
- the cursor arrow shape
- the step icons for "Open the setup" and "Choose the tone"
- the colour of "All steps done"
- the light-mode page background (#fff and #f8f8f8 are guesses)
- the button press animation
- crossfades between screens

```
```
After that, split both recordings into frames, match them, fix what differs, and do the light-mode screenshot pair.

- ComputerUse.vue
- demo.vue

## Follow-up run

Computer Use now matches the original frame for frame in dark mode. The average diff went from 2.50 to 1.73 over 150 matched frames (max 4.33).
**What differed and what I changed** (only in `ui/agentui/agents/computer-use/`):

- **Step icons:** the original doesn't use Lucide here. It draws its own small 16px glyphs with a 1.25 stroke: a globe, a flat keyboard, a select box and a small pointer. I drew matching glyphs myself, built from what the live page renders. This breaks the brief's `i-lucide-*` rule, because no Lucide icon matched. To keep Iconify usable, I added an optional `icon` field on a step that swaps in any Iconify icon.
- **Cursor shape:** ours was narrower and more tilted. I traced the original's rounded arrow into my own path and checked it against an 8× screenshot of theirs.
- **First setup screen sat 8px too high:** in the original, the "The first name is…" hint hangs below the block and doesn't count when the block is centred. It also only appears after the second name chip. Ours now does both.
- **Submit arrow:** it's dimmed until something is typed or a chip has been added.
- **Greeting preview:** it now switches to the friendly greeting only on the "ready" screen, not as soon as "Friendly" is clicked.
- **Ending sequence:**
  - After the "Open dashboard" click, the cursor fades out where it is (it used to jump to its resting spot first).
  - The app on the right scrolls down, the card turns Live, then it scrolls back up. Before, it scrolled before the click.
  - On restart the cursor glides from the dashboard button to its resting spot.
- **Page transitions:** the fake page disappears instantly at restart and only fades in. The right-hand app starts scrolling when step 1 begins.

The remaining worst frames are all mid-motion: the cursor or scroll is at a slightly different point in its glide, since timing is allowed to differ. The light-mode pair matches: the "done" state differs by 0.51 on average, and the running state shows the black cursor and dark name tag like the original.

**Icons (Hugeicons pass):** the demo's sidebar toggle and arrows now use the original's Hugeicons (`sidebar-left`, `arrow-right-02`) instead of inline copies; the demo's close cross is Lucide's `x`, as in the original. The plus keeps its inline SVG at the original's 1.6 stroke (the original draws Lucide's plus there). The step glyphs and the hand / undo buttons are not Hugeicons in the original, so they are unchanged.

## State chip

"You're in control" is neutral grey, as on the original's own page and its workflow monitor (measured after Take over in dark and light). The background is 4% black / 6% white, the text 88% / 90% and the hand 45% / 46%. It was amber before.

Narrow widths compared with the original inside Workflow Monitor: the page aspect can be set with `--cuse-aspect` (Workflow Monitor uses 16:10 on cards up to 448px).

## Open points

- The step icons and the cursor are our own SVGs (no Lucide match); an optional `icon` per step accepts any Iconify icon.
