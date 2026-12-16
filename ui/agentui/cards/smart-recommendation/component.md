# Smart Recommendation

This is a comparison with the original, which is an MIT port of the clean variant.

**Method:** I recorded both versions for 15 s in dark mode and matched the frames. A second recording clicked through every state. I also took card-aligned stills of each state in dark mode and in light mode. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

Smart Recommendation was already frame-identical to the original, so I changed nothing. The original's demo is static and has no animation loop. The final average diff over 151 matched idle frames is **0.01**.

Card-aligned stills also come out at 0.01–0.09 for these states:
- collapsed
- accepted
- an alternative picked, then collapsed
- an alternative picked, then accepted
- the alternatives menu open with an alternative selected

The light-mode stills for the default state and the open menu come out at 0.01 and 0.08.

I measured both versions in the browser and they are the same:
- the size and position of every element
- the font sizes, weights and line heights
- the colours
- the hairline shadows
- the 0.5px footer border
- the paddings

The "Alternative" pill, the "Recommended" tag, the chosen-option fill, the accepted chip and the Undo button also look the same in both versions. `pnpm typecheck` passes with 0 errors.

## Open points

- The original's docs stage keeps a fixed height and centres the card again when it collapses. Our docs stage shrinks with the card instead, so the collapsed card sits higher on the page. That comes from the docs page and is outside this folder.
- The footer signal bars stay grey at every level in both versions. The level colour only applies to the bars in the menu, because the `data-level` attribute sits on the signal wrapper, not on the bars' parent. We kept this to stay identical to the original. Moving `data-level` onto the bars would light them up.
- I compared the motion only at about 10 fps, which covers the menu drop, the swap fade, the fold and the chevron rotation. I did not check hover, press or focus states frame by frame.
