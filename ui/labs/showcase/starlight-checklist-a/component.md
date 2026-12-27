# Constellation checklist · A

An onboarding checklist with its own night sky. Items can be done in any order; neighbours in the figure connect once both are done.

```vue
<ConstellationChecklistA v-model="done" title="Set up your observatory" :items="items" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `[]` | Ids of the items that are done |
| `items` | – | `{ id, label, description?, disabled? }[]` |
| `title`, `doneTitle` | `Get started`, `You’re all set` | Heading, before and after |
| `figure` | by count | `{ name, stars, links }` with stars in % of the sky. 3–7 items get a known constellation (Triangulum, Aries, Cassiopeia, Auriga, Big Dipper), other counts a chain |
| `color` | gold | Any CSS colour for the dust |

Emits `complete` when the last star is lit. Slots: `item({ item, done })`, `footer({ complete })`.

## The effect

- Ticking an item sends a light (the component's own) from the checkbox to its star. There a `twinkle` goes off with the list as its target, so the list is the horizon the dust falls towards. A smaller one follows where a line arrives.
- The last item runs a twinkle through the whole figure and ends in a `wish` that lands on the card.
- Items completed from outside through `v-model` play the same way; unticking withdraws the lines quietly.

## Accessibility

Native checkboxes; the sky is decorative and hidden from screen readers, progress is a status. Pointing at or focusing an item rings its star. With reduced motion the light does not travel and the star glows in place.
