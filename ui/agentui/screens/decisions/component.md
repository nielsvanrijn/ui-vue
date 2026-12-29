# Agent / Decisions

A full-page inbox for what your agents need decided. The list is on the left; the open item is on the right at full size (an email, a code change, pictures, a contract or your own component), with the answer always in the bar below it. Built from the public docs and the rendered live page.

## Files

- `DecisionsScreen.vue`: the screen (inside `../app-shell/AppShell.vue`): list, item, keyboard, answer and undo.
- `AnswerBar.vue`: the note and the two answers.
- `EmailContent.vue`, `CodeContent.vue`, `ImagesContent.vue` (with `ImageFrame.vue`), `DocumentContent.vue`: one per kind of content.
- `FilterButton.vue`: Filter with its menu; `../pull-requests` uses it too.
- `decisions.ts`: types and helpers. `sample.ts`, `SampleArt.vue`, `SampleBudget.vue`: our own example items; the screenshots are drawn as SVG.

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `items` | `DecisionItem[]` | sample items | `id`, `question`, `context`, `agent`, `at` (ms), `content[]`, `primary` and `secondary` (`label`, `done`). Watched: answers and drafts stay with their id |
| `defaultSelected` | `string` | first item | The item open at the start; on a phone it opens at once |
| `workspace`, `user` | | as App Shell | |
| `loading`, `empty` | `boolean` | | Gray shapes; nothing asked yet |

Content is `email`, `code` (a diff per file), `images` (`single`, `compare` or `pick`), `document` (parts with changes) or `custom` (`node`: a Vue component). Several contents show as tabs.

## Events

- `decide(item, answer)`: at once on the click. `answer.verdict` is `primary`, `secondary` or `changes`; with it come the note, the picked image, the email as edited and the rejected changes, where they apply. The screen sends nothing itself.
- `undo(item)`, `navigate(label)`.

## Keyboard

J / K next and previous · A and D the two answers · R write · Enter asks for changes (Shift+Enter a new line) · 1–9 pick a picture · Z undo · / search · ↑ ↓ Home End in the list · Enter into the item · Esc one step back. The keys rest while you type, while a menu is open and while focus is outside the screen.

## Differences from the original

- React nodes and callbacks are a component (`node`) and events.
- Names, texts, pictures and the contract are our own.
- In a `document`, all changes start as kept, and the head counts them.

## Checked against the original

Full-screen page at 1280 × 860 in dark (all five items, note, compare, filter, answered, all decided, undo, loading, empty) and light (three items), and at 390 in dark. Also: the answer motion frame by frame, the keyboard path, reduced motion, an RTL subtree, no sideways overflow, unmounting during an answer.

## Open points

- Touch sizes and the room for the on-screen keyboard are built but not tried on a real phone.
- The App Shell itself stays left to right.
