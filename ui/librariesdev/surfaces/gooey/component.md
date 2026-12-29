# Gooey

Port of [`liquid-gooey`](https://github.com/Jakubantalik/Libraries.dev/tree/main/packages/liquid-gooey) 0.2.2 by Jakub Antalik (MIT). Liquid surfaces behind your own UI: pieces merge, change shape, trail, bow and melt into each other. The liquid is an SVG layer below the content, so text, icons and pictures stay sharp and usable.

```vue
<Liquid fill="var(--ui-bg-inverted)" shadow="0 2px 6px rgb(0 0 0 / 0.1)" class="h-36 w-60">
  <LiquidItem v-for="(a, i) in actions" :key="a.label" :x="open ? a.x : 0" :y="open ? a.y : 0" transition="bouncy" :delay="i * 40" style="position: absolute; bottom: 0; left: 96px">
    <button class="size-12 rounded-full">…</button>
  </LiquidItem>
  <LiquidItem style="position: absolute; bottom: 0; left: 96px">
    <button class="size-12 rounded-full" @click="open = !open">+</button>
  </LiquidItem>
</Liquid>
```

Give each item one element, with a size and a border radius and no background: the liquid is its surface. Make the group as large as its items travel. Neighbours merge once `blur` is about as large as the gap between them.

## From React

| React | Vue |
| --- | --- |
| `<Liquid>` | `<Liquid>` |
| `<Liquid.Item>` | `<LiquidItem>` |
| `children` | default slot |
| `ref` on `Liquid` | exposed `element` |
| `className`, `style`, other `div` props | `class`, `style` and attributes, passed on to the root |
| `useGooeyContext` (internal) | `provide` / `inject` in `context.ts` |
| Named exports (presets, defaults, types) | The same names from `index.ts` |

## Liquid

| Prop | Default | |
| --- | --- | --- |
| `blur` | `6` | Goo blur in px: how far apart pieces start to bridge |
| `contrast` | `18` | Sharpness of the liquid's edge |
| `fill` | `'#fff'` | Any CSS colour, `var()` too |
| `shadow` | – | `box-shadow` syntax with layers, drawn on the merged shape; `inset` follows the inside of the edge |
| `filterPadding` | `24` | Extra room in px for pieces that travel outside the group |
| `waviness` | `0` | Most px the edge undulates |
| `wavinessFreq` | `0.018` | Frequency of that; lower gives longer waves |
| `filter` | – | Raw SVG filter primitives that replace the goo filter. Inserted as HTML: never pass user input |

## LiquidItem

| Prop | Default | |
| --- | --- | --- |
| `effect` | `'morph'` | `morph`, `move`, `bend` or `melt` |
| `x`, `y`, `scale` | `0`, `0`, `1` | Position: the item and its liquid move there together |
| `transition` | `'smooth'` | `snappy`, `smooth`, `bouncy`, `{ stiffness, damping, mass }` or `{ duration, ease }` |
| `delay` | `0` | Delay of that transition in ms |
| `observe` | – | The liquid follows an element you move yourself. Implied by `morph.shape`, `dissolve`, `move` and `bend`, and then `x`, `y` and `scale` do nothing |
| `radius` | measured | A number or `[tl, tr, br, bl]` |
| `dissolve` | – | `true`, 0 to 1 or `DissolveOptions`: pictures melt into a neighbour they touch. For `morph` items |
| `morph` | – | `shape` (`false`), `speed` (`1`), `bounce` (`0.5`), `contentBlur` (`7`), `advanced: { evolve, blobInset, bridgeGrow }` |
| `move` | – | `springiness` (`0.5`), `wobble` (`0.5`), `stretch` (`0.36`), `trail` (`0.575`), `advanced` |
| `bend` | – | `vertical` (`0.6`), `horizontal` (`0.35`), `advanced`. The bend is on the element as `--lg-bend-x`, `--lg-bend-y` (px), `--lg-bend-xn` and `--lg-bend-yn` (unitless) |
| `melt` | – | `src` and `blur` (`7`), `contrast` (`40`), `reach` (`0.8`), `fade` (`17`), `warp` (`0`), `mix` (`1`), `mixBlur` (`8`), `gravity` (`1.9`), `waviness` (`12`). The picture is the first `<img>` in the item, or `src` |

All raw options are in `tuning.ts` (`DissolveOptions`) and `observer.ts` (`EvolveOptions`, `MoveOptions`).

## Coming, going and moving

- `v-if` and `v-show` work on an item and on the element in it.
- `<Transition>`: put it inside an item with `observe`, around the element. The liquid follows it in and out, also when you animate `scale`.
- `<Transition>` around an item: an item with `observe` has no box of its own (`display: contents`), so aim the classes at its child (`.pop-leave-to > *`) and pass `:duration`.
- `<TransitionGroup>`: give it plain elements with an item with `observe` in each. Its own children need a box to slide to their new place.
- For a shape change, keep one element in the item and swap what is inside it. Another element starts at its own size, without the morph.
- Bind styles on the element as an object. A `:style` string replaces the whole attribute, with what the liquid wrote in it (`filter`, `mask-image`, `--lg-bend-*`).

## Differences from the original

- The shapes are made by the items' own code, not portalled. They stay until the element has left the page, so a leaving `<Transition>` keeps its liquid.
- An item follows its first visible element when that is swapped, and an item placed with `x` and `y` is measured again when something around it comes, goes or changes class. The original measures only on mount and on resize.
- A `melt` item without a partner stays visible. In the original it disappears, since its card is hidden and nothing paints it. A changed `src` is picked up.
- Dissolving pictures are masked by the liquid's alpha. The original masks by brightness, so on a dark `fill` they turn into a dark smudge.
- Items placed with `x` and `y` always draw a path, where the original uses a rect for equal corners. That shifts some anti-aliasing at the edge.
- Out of view and in a hidden tab a group rests, and `melt` stops measuring; the original goes on. `observer.ts` got a `rest()` method for it, checked in `wake()` and in its interval. Visibility comes from `ui/motion.ts`.
- The engine files (`observer.ts`, `spring.ts`, `geometry.ts`, `shadow.ts`) are otherwise the original's, with only type assertions (`!`) added.

## Limits

- `melt` works in pairs: the first two items in a group. It measures them every frame while both are there and the group is in view.
- `dissolve` needs images from your own origin, or with CORS, to scale them down; others are used at full size. It uses the picture that was there when the item was measured.
- Rotation is not followed, and a group inside a scaled element draws the shapes that follow an element at the wrong size.
- With reduced motion `x`, `y` and `scale` jump to their end. `move`, `bend` and `melt` follow the motion you give them, so tone that down yourself.
- Every group runs an SVG filter, which Safari draws on the CPU: keep groups small and few.
- Compared with the original in Chromium at 13 moments over the four effects, shape and dissolve: the same but for that anti-aliasing. Not tested in Safari and Firefox, or on a phone.
