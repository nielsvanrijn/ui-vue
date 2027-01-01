# Thinking field

Rings of compass needles that show what an agent is doing. Made to be read at 64, 32 and 20 px.

```vue
<ThinkingField state="searching" :size="20" />
<ThinkingField :state="state" :size="64" color="#ef4444" />
```

## States

- `thinking`: two waves run round and turn the needles from across the ring to along it.
- `searching`: every needle points at a dot that wanders about.
- `connecting`: two poles circle the rim, with the needles along the lines between them.
- `sorting`: loose needles fall in line one after the other.
- `working`: slanted needles light up in turn.
- `listening`: the needles grow and shrink like a sound level. It is an animation, not the microphone.
- `writing`: the rings fill up clockwise, line by line.
- `done`: the outer ring closes and the inner needles form a tick.

The needles swing from one state to the next, also when the state changes halfway.

## Props

| Prop | Default | |
| --- | --- | --- |
| `state` | `thinking` | One of the states above |
| `size` | `64` | Width and height in px |
| `color` | text colour | Any CSS colour; the brightest needles stay in the text colour |
| `speed` | `1` | Pace of the animation |
| `follow` | `false` | While `searching`, the dot follows the pointer over the field |

## Notes

- Each size has its own drawing: one ring of 12 thick needles up to 24 px, two rings up to 44, three up to 120 and five above that.
- It is an image with the state as its label. Beside a text that says the same, give it `aria-hidden="true"`.
- It rests out of view, and draws 30 times a second up to 32 px and 60 above.
- With `prefers-reduced-motion: reduce` each state is a still.
