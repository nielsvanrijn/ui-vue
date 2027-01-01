# Table of contents progress

After [Table of contents progress](https://uiarc.dev/components/toc-progress) of Arc by Elia Kuratli, an item of Arc Pro: written from scratch from the public page and its docs, none of the source. A line bends through the nested headings and fills as the article scrolls, a marker rides its tip, and choosing a heading scrolls there while the line traces the way.

```vue
<TocProgress
  :items="[{ id: 'install', label: 'Installation' }, { id: 'install-cli', label: 'With the CLI', level: 2 }]"
  :offset="88"
  @navigate="id => history.replaceState(null, '', `#${id}`)"
/>
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `items` | required | `{ id, label, level?: 1 \| 2 \| 3 }[]` in document order; `id` is that of the heading element |
| `scrollContainer` | found | The element that scrolls the article. By default the nearest scrolling ancestor of the first heading, or the page |
| `offset` | `96` | Pixels from the top at which a heading counts as reached, and to which a jump scrolls. Usually the sticky header plus some air |
| `v-model:activeId` | – | The current heading. Given without a listener it stays as it is; the line follows the scroll either way |
| `readingTime` | an estimate | Minutes for the whole article, at 230 words a minute by default |
| `title` | `'On this page'` | Heading above the list and name of the navigation; empty hides it |
| `showTimeLeft` | `true` | Minutes left beside the title, ending on Finished |
| `label` | `'On this page'` | Name of the navigation when `title` is empty |

Emits `navigate(id)` when a heading is chosen, before the scroll. `--toc-accent` recolours the line, the marker and the current heading.

## Keyboard

Every heading is a link in the tab order. Up and Down, Home and End move the focus; Enter scrolls to the heading and moves the focus there. Modified clicks keep their browser meaning.

## How it reads

- The reading line sits at `offset` and sinks to the bottom edge over the last screen, so short last sections get their turn before the scroll ends.
- A chosen heading that the scroll ends past stays current until the reader scrolls on.
- Layout is read on mount and on resize only. At rest and out of view nothing runs, though the current heading stays right.

## Differences from the original

- `onActiveChange` is `update:activeId`, `onNavigate` is `navigate`, `scrollContainer` takes the element itself, `className` and `style` are plain attributes.
- The time left rolls up with a short blur, as the docs describe; the live preview only fades.
- The time left follows the length of the sections. In the original every section seems to count as equally long.
- The estimate for a page that scrolls itself counts the words of the surrounding `article` or `main`.
- The title row keeps its height when Finished appears; in the original the list moves down 2px.

## Limits

- The article ends where the scrolled content ends: a tall footer on the page counts as part of the last section.
- When everything fits without scrolling, the first heading stays current until another is chosen.
