# Observability trace

After [Observability trace](https://uiarc.dev/components/observability-trace) of Arc by Elia Kuratli, an item of Arc Pro: written from scratch from the public page and its docs, none of the source. A playhead sweeps a distributed trace and builds it span by span, while packets light up the services in a small map. At the end the slow span, the path to its service and the failed span stand out. Then the rows leave and the next round starts.

```vue
<ObservabilityTrace
  :spans="[
    { id: 'root', name: 'GET /trips/142', service: 'gateway', start: 0, duration: 876 },
    { id: 'route', name: 'maps.route', service: 'maps', parent: 'root', start: 216, duration: 541 },
  ]"
  :services="[{ id: 'gateway', label: 'Gateway', icon: 'i-hugeicons-globe-02' }, { id: 'maps', label: 'Maps' }]"
/>
```

It explains tracing, with a realistic trace of 4 to 10 spans. It is not a viewer for live data.

## Props

| Prop | Default | |
| --- | --- | --- |
| `spans` | a trace of 7 spans | `{ id, name, service, parent?, start, duration, error?, slow? }[]` in milliseconds, ordered as a tree by parent and then by start. `error` is `true` or a short text for the badge. `slow` marks the span to point out; otherwise the one with the most time of its own |
| `services` | the 7 of that trace | `{ id, label, icon?, color?, detail? }[]`. A service without an entry is named after its id. `detail` replaces the text of the hover tag |
| `title` | the first span | Name of the request |
| `labels` | `Slow`, `Error`, `spans`, `services` | `{ slow?, error?, spans?, services? }` |
| `speed` | `1` | The trace builds in 4.6 seconds and a round takes 9.5; 0 holds still |
| `paused` | `false` | Eases to rest where it is. Paused from the start it shows the finished trace |
| `accent` | the theme's | Any CSS colour. Errors keep the danger colour |
| `hideMap` | `false` | Gives the spans the full width |
| `label` | a sentence | Describes the drawing to screen readers |

`icon` is an Iconify name, path data on a 24 by 24 canvas or an image URL. Slots: `icon` (`{ service }`) for your own mark and `caption` for a visible line under the diagram.

## Behaviour

- Hovering a span or a service with a mouse highlights both, shows a tag and halves the pace.
- From 640px the map sits beside the spans, below that it moves under them.
- Out of view, in a hidden tab and when paused nothing runs. Reduced motion shows the finished trace.

## Differences from the original

- A ReactNode as `icon` is the slot `icon`, `caption` is a slot, `className` and `style` are plain attributes.
- The drawing is one image to screen readers and adds no tab stops, as the docs say. In the live preview every span and service is a tab stop.
- No replay button, scrubber or keys: the original has none either.
- In a narrow card the original's tick labels, the names of neighbouring services and the slow chip run into other text. Here there are fewer ticks, the services stand a little wider, and the chip sits beside its bar.

## Limits

- The map follows the first call to each service. A call back to an earlier service draws a line over the one that is there.
- From about five columns of services on, the map takes too much of a card under 800px: use `hideMap`.
