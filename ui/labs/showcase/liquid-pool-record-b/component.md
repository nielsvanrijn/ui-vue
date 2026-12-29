# Record · B

A record player whose LP is a disc of oil, with grooves and a paper label. Press it and the label turns and the colours flow once there is sound; press again and both slow down and stand still while the music dies away.

```vue
<LiquidRecordB title="Slow water" artist="Tilde Voss" note="side A" :tracks="tracks" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model:track` | `0` | Index of the current track |
| `title`, `artist` | required | |
| `note` | – | After the artist, e.g. the side |
| `tracks` | required | `{ title, length, src }`: length in seconds, and an address or `() => Promise<string>` that fetches one on the first play |
| `liquid` | `petrol` | One of the effect's liquids |
| `volume` | `1` | 0–1 |
| `playLabel`, `pauseLabel`, `seekLabel`, `loadingText`, `errorText` | | Texts |
| `disabled` | `false` | |

Events: `play(track)`, `pause(track)`, `ended` after the last track, `error(track, reason)`. Exposed: `play()`, `pause()`.

## The effect

One `LiquidPool` that is always full, with `drift` at 4 while there is sound and 0 otherwise. A press sends its ring through the oil. The film does not move while a track loads or after it failed, so motion always means sound.

The grooves and the label lie over the film as SVG. The smooth rings between the grooves follow the lengths of the tracks, and `title`, `artist` and `note` are printed on the label, which turns once in 3.6 seconds. The wedges of light in the grooves stay put, as on a real record.

## Accessibility

The disc and the tracks are buttons, and the line under the current track is a slider. A new track and a failure are announced. With reduced motion the film and the label stand still and the glyph and the time show that it plays. From 42rem of its own width the tracks stand beside the disc.

The music in the demo is rendered in the browser (`music.ts`); a track does not load while the browser is offline.
