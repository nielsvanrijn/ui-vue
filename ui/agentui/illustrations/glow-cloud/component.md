# Glow Cloud

The sibling of Frost Cloud. The cloud has a bright coloured body with a white glow along its edge, which reaches further in at the top and stays subtle at the bottom. It has light eyes with a coloured inner shade. The motion is the same: it floats, breathes, glances, blinks, follows the pointer and bounces on click.

It shares its shape and motion with Frost Cloud through `../frost-cloud/cloud.ts`. Copy both folders together.

- **Props:**
  - `background` (default true)
  - `color` (`'blue' | 'orange'`, default orange)
  - `followPointer` (default true)
  - `label`
- **Emits / slots:** none.
- **Accessibility:** one `role="img"`.
- **Motion:** the same as Frost Cloud.

## Check against the original

Ported from the original's MIT source. Compared as a frame sequence against its preview, in dark and light: the first frame, the float, the pointer follow and the click bounce with its wink. Body gradient, rim, eyes, sky and the motion's tempo match. The glances and blinks are random in both, so they never line up frame for frame.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the demo still bleeds to the preview's edges at every width (`stage-bleed`), and a scan found no content running past the preview.

## Open points

None.
