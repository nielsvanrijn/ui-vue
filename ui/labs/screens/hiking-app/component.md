# Hiking app

A trail app on a phone: pick a trail in the valley, walk it up from stop to stop and arrive at the top. A second phone shows the lock screen of someone at home who follows along. The hike runs in fast time: a whole trail takes about half a minute, and the clock, elevation and distance run with it.

```vue
<HikingAppScreen v-model:stage="stage" v-model:trail="trail" />
```

| Model | Default | |
| --- | --- | --- |
| `stage` | `'explore'` | `'explore'`, `'hike'` or `'summit'`; set it to jump there |
| `trail` | `'corno-alto'` | Id of the chosen trail, see `hikeData.ts` |

## The effects

| Action | Effect |
| --- | --- |
| Picking a trail | Topography: its peak rises under the pin and counts up to its height, the old one sinks. The way there draws itself and the profile takes its new shape |
| Starting | The valley map zooms in on the trail and makes way for the taller map of the hike, which glides along under the walker |
| Reaching a stop | Topography: the stop gets its own peak, each higher than the last |
| Reaching the top | Topography: the highest peak rises; once it stands, Starlight draws one `constellation` round it |

## Notes

- The maps stand still (`speed` 0), so the heights that Topography writes on them match the app's figures. `power` in `hikeData.ts` is tuned for that: moving a pin or stop, or another `seed` or `density`, asks for tuning it again.
- With reduced motion peaks and stars only fade, and the walker moves in steps.
