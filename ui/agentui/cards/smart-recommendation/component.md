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

- The original's stage keeps a fixed height and re-centres the collapsed card; ours shrinks with it (needs `DemoStage`).
- The footer signal bars stay grey at every level, as in the original (its `data-level` sits on the wrapper); lighting them is the owner's call.
- Hover, press and focus states were not compared frame by frame.
