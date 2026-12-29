# Pull Requests / List

A repository's pull requests with a git graph beside them. What goes into main sits on the main line; what builds on another pull request climbs out of it in a lane of its own. Built from the public docs and the rendered live page.

## Files

- `PullRequestsScreen.vue`: the screen (inside `../app-shell/AppShell.vue`): tabs, filter, search, table.
- `PrGraph.vue`: the graph, one drawing beside all rows. `CheckMark.vue`: the pie, tick and cross.
- `pulls.ts`: types, `reviewOf()`, `checkState()` and `layoutGraph()` (order and lanes). `sample.ts`: our own sample and what plays in it.
- The Filter button comes from `../decisions/FilterButton.vue`.

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `pullRequests` | `PullRequest[]` | sample, plays live | `id`, `number`, `title`, `state` (`open`, `draft`, `merged`, `closed`), `author`, `branch`, `base`, `label`, `checks` (`passed`, `total`, `failed`), `reviewers` (ids, or `{ id, verdict }`), `additions`, `deletions`, `updated` |
| `people` | `PrPerson[]` | sample people | `id`, `name`, `avatar`, `agent`, `color`; the id `you` is the person looking |
| `repo` | `string` | `'web'` | |
| `workspace`, `user` | | as App Shell | |
| `loading`, `empty` | `boolean` | | |

## Events

`open(pr)` (a click or Enter), `new()`, `navigate(label)`.

## Behaviour

- A `base` that is the branch of a visible pull request makes a stack; that row always comes above the one it builds on. At most two lanes sit beside main. More branches share the outer line, and their rows say "on #…".
- A pull request that joins the list grows in: its row opens, its lane draws up with a spark at the tip and its dot lands. A whole new list just shows.
- Review: draft, merged or closed first, then changes requested, needs you (you still have to review), approved, review required.
- Hovering a row keeps its stack lit; other lanes and dots fade.
- Narrow: changes and reviewers go first, then checks, then review and label.
- ↑ / ↓ from row to row, Enter opens. The graph is hidden from screen readers; the row's name has the branch and its base.
- Reduced motion: no motion, and the sample shows its end state.

## Differences from the original

- `onOpen` and `onNew` are events. The docs do not give the shape of `checks` and `reviewers`; the one above is ours.
- Names, titles and numbers are our own.

## Checked against the original

Full-screen page at 1280 × 860 in dark (rest, hover, Needs you, Closed, filter, loading, empty, the live run frame by frame), at 760 in dark, and at 390 (ours in light, the original in dark). Also: keyboard, reduced motion, an RTL subtree, no sideways overflow, unmounting while it plays.

## Open points

- Touch sizes are built but not tried on a real phone.
