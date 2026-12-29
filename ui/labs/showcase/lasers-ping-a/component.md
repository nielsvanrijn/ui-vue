# Ping · A

A status board of glass tiles. Ping one and its stopwatch runs until the answer lands; ping them all and the answers come in one by one, each as fast as its service.

```vue
<LasersStatusBoardA title="Services" :services="services" :check="ping" @result="log" />
```

| Prop | Default | |
| --- | --- | --- |
| `services` | required | `{ id, name, detail?, icon, history? }`, `history` being earlier answers in ms, `null` for none |
| `check` | required | `(service) => Promise<number>`: resolves with the latency in ms, rejects when there is no answer |
| `slow` | `400` | Latency from which an answer counts as slow |
| `colors` | green, amber, red | `{ ok?, slow?, down? }`, any CSS colour for the light |
| `bars` | `14` | Answers in the little chart |
| `title`, `pingLabel` | `Services`, `Ping all` | |

Event: `result(service, status, latency)`. Exposed: `pingAll()`.

## The effect

One `Lasers` round the grid fires `hit` at a tile (`target`) when its answer is in, not on the press, in the colour of the outcome. The pulse strikes where the tile was pressed; with “Ping all” it comes from the side of that button and is a little softer.

Tiles are buttons with the last result in their name, and new results are announced.

On a slow device the tiles have no backdrop blur, on top of the lighter version of the light.
