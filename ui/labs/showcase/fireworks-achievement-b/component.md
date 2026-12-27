# Level badge · B

A hexagonal level badge whose edge is the XP bar. It has no trigger of its own: change `xp` and `level`, and it plays what happened.

```vue
<LevelBadgeB :level="level" :xp="xp" :goal="1500" title="Storyteller">
  <template #reward="{ level }">…</template>
</LevelBadgeB>
```

## How the effect is used

- A gain moves the bar and then pops right at its tip, with the amount floating up.
- A higher `level` fills the bar first while the badge braces, then rolls the number over, lights the halo and launches a `celebrate` from the badge's shoulders. After that the bar runs on to the new `xp`.

`engine="random"` picks from `peony`, `chrysanthemum` and `willow`. `colour-wave` lights the outline of the element's box, which a hexagon doesn't fill; it can still be pinned.

## Props

| Prop | Default | |
| --- | --- | --- |
| `level` | – | Current level |
| `xp` | – | Points earned within this level |
| `goal` | – | Points this level takes |
| `title` | – | Name of the level |
| `label`, `unit` | `Level`, `XP` | |
| `color` | `var(--ui-primary)` | Badge and pops |
| `palette` | `color`, warning, fuchsia, cyan | Shells of the level-up |
| `engine`, `spread` | `random`, `210` | Room around the badge for the fireworks |

## Events and slots

- `levelup(level)`: the new level is revealed.
- `reward` `{ level }`: under the badge after a level-up until the next gain, e.g. what it unlocked.

## Notes

- The badge is a `progressbar` with the level as its name and the XP as its value text; a new level is announced.
- Changes that arrive mid-animation take over from where the bar is.
- With reduced motion the bar and numbers jump to their values and the effect shows soft glows.
