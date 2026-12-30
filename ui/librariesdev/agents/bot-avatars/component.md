# Bot avatars

Port of [`bot-avatars`](https://github.com/Jakubantalik/Libraries.dev/tree/main/packages/bot-avatars) 0.2.2 by Jakub Antalik (MIT). Small 3D characters for AI agents, in plush fur or glossy plastic, drawn on a 2D canvas without WebGL. They look around while idle, hop while they work and sleep.

```vue
<BotAvatar type="clover" :state="busy ? 'working' : 'default'" :size="44" />
<BotAvatar type="cat" face="mouth" shading="plastic" hat="beret" color="#ffb454" />
<BotAvatar :path="heart" color="#ff5c8a" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `type` | `'clover'` | `clover`, `flower`, `triangle`, `square`, `blob`, `ghost`, `circle`, `drop`, `star`, `droid`, `mech`, `alien`, `hexagon`, `cat`, `cloud`, `pill`, `pebble` or `puddle` |
| `path` | the type's own | SVG path data for your own body, in a 100×100 box centred on (50, 50) |
| `face` | `'eyes'` | `mouth` adds a mouth that follows the state |
| `state` | `'default'` | `default` (idle), `working` or `sleeping`; a change eases from one to the other |
| `size` | `64` | Pixels or a CSS length |
| `color`, `ink` | the type's, automatic | Body and face colour; the ink turns light on a dark body |
| `brightness`, `saturation` | 1 and 1.5, or the type's own | 0–2 and 0–2.5 |
| `shading` | `'fabric'` | `fabric`, `plastic`, `crisp`, `smooth` or `flat`; `true` is crisp, `false` flat |
| `hat` | `'none'` | `beret`, `beanie`, `party` or `crown` |
| `glasses` | `'none'` | `round`, `square` or `shades` |
| `headphones`, `bowTie` | `false` | |
| `accessoryColor` | `'#27272b'` | Hat, headphones and bow tie; the crown stays gold |
| `speed`, `paused` | `1`, `false` | |
| `seed` | from the instance | 0–1, offsets the blinks and glances |
| `interactive` | `true` | The eyes and head follow a pointer nearby, a click makes it jump |
| `turn` | `1` | 0–2, how far the head turns while idle |
| `pose` | – | `{ yaw, pitch, roll }` in radians: holds the body there |
| `theme` | `'auto'` | Passed to the renderer, which does not use it in 0.2.2 |

Light and form (the first default is for `fabric`, the second for the rest): `shadow` 1.15 / 0.35, `highlight` 1.45 / 1.3, `light` 295 / 300, `rim` 0.6 / 0.5, `spread` 1.6 / 1.55, `depth` 0.65, `roundness` 1. Only for `fabric`: `backLight`, `lightFront` 32, `shine` 0, `sheen` 0, `backSoftness` 1.

Fur: `furLength` 1, `furDensity` 1.6, `furFuzz` 0.9, `furClumps` 0.4, `furCurl` 0.7, `furGravity` 0.9.

Whirl round a spin: `whirl` 0 (off), `whirlSize`, `whirlWidth`, `whirlLength` and `whirlTilt` 1.

Jump: `jumpHeight` 26, `jumpTime` 0.68, `jumpStretch` 1, `jumpSpin` 1, `jumpLean` 6, `jumpEvery` 8, `jumpLand` 0, `jumpSquash` 1.15, `jumpSquashTime` 0.37, `jumpGroundTime` 0.11, `jumpRiseTime` 0.33, `jumpClickSquashTime` 0.24, and `jumpSquashEase`, `jumpGroundEase` and `jumpRiseEase` `'pulse'` (`sharp`, `soft`, `bouncy`).

`types.ts` has the range and meaning of each. Attributes and listeners go to the `<canvas>`; exposed: `element`.

## Drawing it yourself

`index.ts` exports everything the original package does, under the same names: the presets, palette, shapes and parts, `BotAvatarSim` and `drawBotAvatarFrame` for your own canvas, `warmBotAvatarPlastic` to bake ahead, and the material's building blocks.

## Accessibility

`role="img"` with a label per state ("Clover bot, working"); pass `aria-label` for the agent's name, or `aria-hidden` when the name and status stand next to it. With reduced motion the still pose of the state is drawn.

## Cost

- Each outline is baked once per size class and shared by every avatar that wears it. An avatar stays invisible until its material is ready (4 seconds at most), and all that wait appear together: a little over a second for all eighteen shapes in fur.
- The cache holds 24 piles of fur, one per combination of outline, size class, light, depth and fur style. A page with more keeps baking the same ones again and its avatars appear only after the 4 seconds, in the original too. Keep to a few sizes and styles, or use `plastic`.
- After that an avatar in fur still costs up to about a millisecond of main thread per picture. A roster is fine; use `paused` or `shading="flat"` for long lists.
- An avatar is drawn as often as its movement needs: up to 60 times a second for hops and turns, 30 for slow drift, and not at all while nothing moves visibly.
- One frame loop serves the whole page. An avatar leaves it off screen and when it is unmounted, and the loop stops in a hidden tab.

## Lighter version

On a slow device (`ui/device.ts`, `support.ts`) the avatars are drawn at most 24 times a second, their light is renewed less often, and avatars that mount as lighter have at most 1.5 device pixels per CSS pixel. Everything else works the same.

## Differences from the original

- `className`, `style` and the canvas attributes are Vue's fallthrough attributes; the `ref` is `element`.
- Reduced motion is followed live, where the original reads it when it renders. A held `pose` also shows with reduced motion; the original drops it.
- `theme="auto"` does not look up the page's theme, since nothing in the renderer reads it.
- `pace.ts` is our own: it decides which frames are drawn and when the light is renewed. The original draws every avatar on every frame of the display. While a body turns less than about four degrees, its light may be up to 40 ms old.
- The engine files are the original's with type assertions (`!`) added, `types.ts` without its React imports, and these changes:
  - `ticker.ts` runs on the page's shared clock (`ui/motion.ts`), at most 60 times a second, instead of a loop of its own.
  - `draw.ts` has one more option, `holdLight`: draw with the light of the last picture.
  - `plastic.ts` (marked `port:`) looks up its colour curves in tables, keeps the sample places of the fur's halo per form, and makes the gradients of the fur only when they are drawn. The tables round a colour by at most a few steps of 255.
  - `mesh.ts` uses `Math.sqrt` for `Math.hypot`.
- The React Native and SwiftUI ports are left out.

## Limits

- The canvas is one and a half times `size` and lies over its surroundings: a parent with `overflow: hidden` crops the jump, and a tall hat can touch the canvas's own edge at the top of one. Set `size`, not a width or height.
- Avatars mounted together with the same state hop in step; give them a slightly different `speed`.
- A paused avatar with a CSS length as `size` is not redrawn when that length changes.
- Compared pixel by pixel with the original in 55 still settings (all types in fur and plastic, the faces, states, shadings, things to wear, a custom path, light and fur settings): no differences. That was before the changes to the renderer above; these were compared with the old renderer on the demo's avatars, where a picture differs by at most 3 of 255 in any pixel, and slightly more where the light is held. Checked moving in Chromium, dark and light at 1280 and light at 390 wide. The whirl and the jump props were not compared, and Safari and Firefox, which have their own paths in the renderer, were not tested.
