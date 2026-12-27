# Glitch · GPT 3

The image lifts out of its frame between cyan and magenta projections, with interference rippling through both planes.

- `glitch` pulls apart the colour planes and tears a pair of notches in the projected image.
- `boot` builds the image in bands above and below a central beam.
- `crash` briefly drops the image into columns of light before snapping back into focus.
- `scan` sends two gentle, overlapping waves out from the centre.

## API

```vue
<GlitchGpt3 :trigger-on="on" :preset="on ? 'glitch' : 'boot'" target="button">
  <USwitch v-model="on" label="Overclock" />
</GlitchGpt3>
```

- A change to `triggerOn` plays `preset` (default `glitch`). The `target` selector picks a descendant, defaulting to the first element.
- `color` sets the primary CSS tint (default `#22d3ee`) alongside magenta `#e879f9`. `intensity` ranges from 0 to 2 (default 1). `spread` reserves canvas space in pixels on each side (default 40).
- Call `trigger(origin?, { preset?, color?, intensity?, target? })` for one-off overrides. Pass an HTMLElement under the canvas for this target. The origin is a client-coordinate `{ x, y }` and defaults to the last press within 800 ms or the centre.
- `start` and `end` mark the active interval. Repeating a trigger restarts it. `disabled` cancels playback and ignores triggers.

Reduced motion gives one soft fade. The animation releases its canvas and restores the element when it stops.
