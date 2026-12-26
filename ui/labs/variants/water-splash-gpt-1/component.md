# Water splash · GPT 1

A fan of luminous spray breaks into fine mist and skips across the lower edge in tiny pools of light. The canvas blends light additively on dark backgrounds and uses saturated colour on light ones. Reduced motion gives a stationary glow that fades away.

```vue
<WaterSplashGpt1 :trigger-on="on" target="button">
  <USwitch v-model="on" />
</WaterSplashGpt1>
```

- `triggerOn` fires on change. `preset` defaults to `splash`. Choose `drip` for beads running off the outline, `rain` for a shower on the top edge or `ripple` for expanding waves at the press.
- `color` accepts CSS colours and defaults to `var(--ui-info)`. `intensity` scales particle count from 0 to 2 (default 1). `spread` reserves 64 px around the wrapper by default. Ancestors with hidden overflow can clip the effect.
- `target` selects a child inside the slot and defaults to its first element. `disabled` ignores triggers.
- Call `trigger(origin?, { preset?, color?, intensity?, target? })` for one burst. Pass client coordinates `{ x, y }` or omit them to use the last press within 800 ms, then the centre. The target override takes an element. The wrapper emits `start` when drawing begins and `end` when the last effect fades.
