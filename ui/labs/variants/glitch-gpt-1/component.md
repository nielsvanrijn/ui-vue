# Glitch · GPT 1

A torn video signal pulls live rows of the control sideways, leaving two coloured fringes and streaks of phosphor light.

- `glitch` offsets horizontal slices in opposite directions and brings the channels back into alignment.
- `boot` rebuilds the control from the bottom in bright raster bands.
- `crash` briefly loses the signal under patches of static, then locks on again.
- `scan` sweeps a bright horizontal line down the surface with a fading trail.

## API

```vue
<GlitchGpt1 :trigger-on="on" :preset="on ? 'glitch' : 'boot'" target="button">
  <USwitch v-model="on" label="Overclock" />
</GlitchGpt1>
```

- A change to `triggerOn` plays `preset` (default `glitch`). The `target` selector picks a descendant, defaulting to the first element.
- `color` sets the primary CSS tint (default `#22d3ee`) alongside magenta `#e879f9`. `intensity` ranges from 0 to 2 (default 1). `spread` reserves canvas space in pixels on each side (default 40).
- Call `trigger(origin?, { preset?, color?, intensity?, target? })` for one-off overrides. Pass an HTMLElement under the canvas for this target. The origin is a client-coordinate `{ x, y }` and defaults to the last press within 800 ms or the centre.
- `start` and `end` mark the active interval. Repeating a trigger restarts it. `disabled` cancels playback and ignores triggers.

Reduced motion gives one soft fade. The animation releases its canvas and restores the element when it stops.
