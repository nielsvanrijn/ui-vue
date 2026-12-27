# Psychic force · GPT 1

A glassy pressure wave peels away from the outline, splitting into overlapping violet caustics and fading echoes.

```vue
<PsychicForceGpt1 :trigger-on="focused" :preset="focused ? 'lift' : 'pulse'" target="button">
  <USwitch v-model="focused" />
</PsychicForceGpt1>
```

## Presets

- `pulse` (default) sends a wave out from the element.
- `lift` raises the wrapper briefly while motes orbit the target.
- `focus` gathers light at the press, holds it and releases it.

## Props and controls

Change `triggerOn` to fire the selected `preset`. Set `color` to any CSS colour (default `#8b5cf6`), `intensity` to 0–2 (default 1) and `spread` to the canvas margin in pixels (default 64). The `target` selector defaults to the first child. Set `aura` from 0 (off) to 1 for a continuous field while visible. `disabled` stops both effects.

Call `trigger(origin?, { preset?, color?, intensity?, target? })` to replace the current burst. The origin is a client-coordinate `{ x, y }`, defaulting to the last press within 800 ms or the target centre. Pass an element for a one-off target. `start` and `end` mark transitions between idle and active, including the aura.

`usePsychicForceGpt1(canvas, target, options)` takes a canvas ref, a target getter and optional `color`, `intensity` and `wrapper` (the element to move). It returns `trigger`, `setAura(level, { color?, target? })`, `stop` and `active`. Reduced motion keeps a static aura and a short glow on trigger.
