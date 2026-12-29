# Burn to delete · B

A one-time secret. Revealing it lights a fuse along the top edge of the note; when the flame reaches the corner, or on "Burn now", the note burns down and leaves an empty frame.

```vue
<BurnNoteB v-model:state="state" :secret="password" title="Staging password" :duration="12" @burned="erase" />
```

## How the fire is used

- The fuse is a `FireEmbers` with `smoulder` 1 on its tip: one small flame that travels with the time left.
- Over the last stretch the note's own `smoulder` rises, so its edge starts to glow.
- Burning: `burn.ts` gives a ragged edge that clips the note and is stroked as char and glow. A row of thin, invisible elements follows it, each a `target` for `blaze` bursts at uneven moments.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model:state` | `sealed` | `sealed`, `open`, `burning` or `burned` |
| `secret` | required | Only in the DOM between revealing and the end of the fire |
| `title` / `description` | `One-time secret` / `Opens once, then burns.` | |
| `duration` | `12` | Seconds from revealing to the fire; 0 leaves out the fuse |
| `intensity` | `0.6` | Strength of the fire, 0–2 |
| `color` | fire palette | Any CSS colour to tint the fire |
| `revealLabel`, `burnLabel`, `timerLabel`, `goneTitle`, `goneText` | | Texts |

Events: `reveal`, `copy`, `burned` (erase the secret here). Slots: `default({ secret })`, `gone`. Exposed: `reveal()`, `burn()`, `reset()`.

The component only hides the secret; opening it once has to be enforced on the server. Give readers enough time with `duration`: the time limit is announced on reveal. The flames need about 140 px above the note. With reduced motion the note glows and disappears.

On a slow device the front has fewer burning stretches and moves about 30 times a second, on top of the lighter version of the fire.
