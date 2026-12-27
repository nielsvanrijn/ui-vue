# Glitch · GPT 2

A grid of delayed pixels breaks the outline into bright tiles that drift apart as the image recovers.

- `glitch` splits the colours and cuts a staircase of missing pixels along the edge.
- `boot` assembles the image a column at a time with staggered rows.
- `crash` drops a frame and displaces whole blocks of the signal.
- `scan` sends a soft wave of illuminated cells across the control.

## API

```vue
<GlitchGpt2 :trigger-on="on" :preset="on ? 'glitch' : 'boot'" target="button">
  <USwitch v-model="on" label="Overclock" />
</GlitchGpt2>
```

- A change to `triggerOn` plays `preset` (default `glitch`). The `target` selector picks a descendant, defaulting to the first element.
- `color` sets the primary CSS tint (default `#22d3ee`) alongside magenta `#e879f9`. `intensity` ranges from 0 to 2 (default 1). `spread` reserves canvas space in pixels on each side (default 40).
- Call `trigger(origin?, { preset?, color?, intensity?, target? })` for one-off overrides. Pass an HTMLElement under the canvas for this target. The origin is a client-coordinate `{ x, y }` and defaults to the last press within 800 ms or the centre.
- `start` and `end` mark the active interval. Repeating a trigger restarts it. `disabled` cancels playback and ignores triggers.

Reduced motion gives one soft fade. The animation releases its canvas and restores the element when it stops.
