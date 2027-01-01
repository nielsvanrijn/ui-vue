# Tree table

A table whose rows nest, a port of the [Tree table](https://uiarc.dev/components/tree-table) of Arc (MIT): rows open and close on a spring with guides per level, a parent's checkbox follows its children, sorting reorders siblings within their parent, and children can load when a row first opens.

## Props

| Prop | Default | |
| --- | --- | --- |
| `rows` | required | `{ id, data, children?, hasChildren? }[]` with stable ids. `hasChildren` without `children` marks a row to load |
| `columns` | required | `{ id, header, cell?, sortValue?, width?, align?, hideBelow? }[]`. `cell(data)` gives the text, `width` is a grid track, `hideBelow` hides the column in a narrower table. The first column shown holds the tree |
| `label` | required | Names the table for screen readers |
| `v-model:expanded`, `defaultExpanded` | `[]` | Ids of open rows |
| `selectable` | `false` | Adds checkboxes; a parent checks everything under it |
| `v-model:selected`, `defaultSelected` | `[]` | Ids of selected rows, parents included when all their children are |
| `v-model:sort`, `defaultSort` | `null` | `{ columnId, direction }`; a header goes through ascending, descending and off |
| `loadChildren` | – | `(row) => Promise<rows>`; a rejection shows a row to try again |
| `rowLabel` | – | `(data) => string`, names a row's checkbox |
| `maxHeight` | – | Caps the height; the header stays in place |

Emits `rowActivate(row)` when a row without children is clicked or gets Enter.

Slots: `cell-<column id>` with `data`, `row`, `depth` and `expanded`, and `empty`. `collectExpandableIds(rows, loaded?)` in `tree.ts` gives the ids for an expand all from outside.

Colours: `--arc-accent`, `--arc-link`, `--arc-accent-subtle` and `--arc-danger` on any ancestor.

## Keyboard

Up and down move through the rows, right opens a row or goes to its first child, left closes it or goes to its parent, Home and End go to the first and last row, Page Up and Page Down move ten rows, `*` opens every sibling, Space selects, Enter toggles a parent, retries a failed load or activates a row, Cmd or Ctrl with A selects or clears everything.

## Differences from the original

- The controlled props and their callbacks are `v-model`s, `cell` nodes and `emptyState` are slots, `onRowActivate` is an emit, `className` is Vue's own `class`.
- After a click on a checkbox, the arrow or Retry, focus goes to the row, so the keys go on from there.
- A link or control inside a cell does not toggle its row.
- A selection that names only a parent counts for everything under it.
- The focus ring of a row lies inside it, where the table does not cut it off.
- Until the width is measured, as in server-rendered HTML, a narrow table shows only its first and last column.

## Limits

Every visible row is rendered, so keep open trees to a few hundred rows. In Safari a check changes into a dash without the morph. Not tested with a screen reader, on a real phone or in Firefox.
