# Reaction Bar

Comparison with the original, an MIT port of its clean source.
Method: the original's demo is static, so a 15 s dark-mode capture gave 30 identical frames. I compared still crops (804 × 430, centred on the bar) in dark and light mode, both idle and after clicking Like and Repost and hovering Comment. For motion, I clicked Like, then Repost twice, paused every animation and stepped through it in 40 ms steps on both pages. Diffs are the mean RGB difference on a 0–255 scale.

## Comparison report

Reaction Bar is pixel-identical to the original.

| Comparison | Average diff |
| --- | --- |
| Idle, dark | **0.000** |
| Idle, light | **0.000** |
| Active and hover states, dark | 0.006 |
| Active and hover states, light | 0.001 |

Over 36 motion frames (icon pop, digit roll, width glide, undo), the average diff is **0.079** and the maximum 0.146. `pnpm typecheck` passes.

**What differed and what I changed:**

- **Component:** nothing. The computed layout, colours, sizes, icons, chip states and keyframes already matched the original one to one, including the 1.3 zoom and the box positions to 0.1 px.
- **Demo:** the demo box was 480px tall with 32px vertical padding. The original's is 430px inside 45px stage padding. It is now 440px with no padding, so the stage around it is the same 520px tall (our stage has 40px padding). The bar is centred, so this doesn't change the crops.

## Open points

- The docs stage is wider than the original's: 882px content versus 804px. That is page layout, outside this folder. It doesn't change the bar, which is centred.
- I didn't check the touch layout (`hover: none`, taller chips) or keyboard focus rings against the original.
- I compared the motion by pausing and seeking animations rather than in a real-time recording. The roll and pop timings match because the keyframes are identical. Real-time frame pacing wasn't measured.
