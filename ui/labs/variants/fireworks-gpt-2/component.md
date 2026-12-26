# Weeping willow

A canopy of coloured comets rains down fine gold sparks that drift together on a breeze.

- `rocket` (default) launches a high arch of falling gold with coloured tips.
- `pop` makes a small upward fan at the press.
- `celebrate` launches a pair of wide canopies followed by two taller ones.

Wrap a control in `FireworksGpt2`. A change to `triggerOn` fires the selected `preset`. Set `target` to a selector inside the slot, or leave it out for the first element. Set `disabled` to ignore triggers.

`color` accepts a CSS colour (default `var(--ui-primary)`). The `palette` array supplies the celebration colours in order, defaulting to `color`, warning, success and error. `intensity` scales density and size from 0 to 2 (default 1). Leave `spread` pixels free around the element (default 120).

The exposed `trigger(origin?, burst?)` accepts client coordinates `{ x, y }` and overrides for `preset`, `color`, `intensity` and an element as `target`. Without coordinates it uses a press from the past 800 ms or the target centre. `start` and `end` mark the active period, including overlapping bursts. Reduced motion gives a stationary glow that fades away.
