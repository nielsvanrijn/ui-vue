# Tags

Comparison with the original, an MIT port of `components/base/tags/tags.tsx` (with `tag-checkbox.tsx` and `tag-close-x.tsx`) from the Untitled UI React repo.
Method: dark and light 2x screenshots of the default preview on untitledui.com/react/components/tags and of ours, cropped to the same 800 × 640 band around the stage's centre, at 1440 and 390. Selection, removal and keyboard checked with Playwright on a temporary demo. Diffs are mean RGB difference on a 0–255 scale.

## Comparison report

The default preview (four `md` tags: plain, flag, avatar, dot) matches in size, padding, ring, radius and text; mean diff is **0.17** in light and dark, and all of it sits in the flag and avatar images.

- **Variants:** three sizes, avatar (with the contrast outline and a user-icon fallback when the image fails), status dot (`dotClass` recolours it), count, close button and checkbox, with the original's padding per combination.
- **Behaviour:** React Aria's TagGroup is rebuilt: the group is a `grid` with one `row` per tag and roving tabindex. Arrow keys, Home and End move focus (arrows flip in RTL); Space or Enter toggles selection in `single` / `multiple` mode (`single` never empties, as `disallowEmptySelection` does); Delete or Backspace removes and moves focus to the neighbour. The close button stays out of the tab order, as in the original.
- **React → Vue:** `TagGroup` + `TagList` are one `TagGroup` component (put the layout classes on it); `selectedKeys`/`onSelectionChange` are `v-model:selected` (an id array) with `defaultSelected`; `onRemove` and the tag's `onClose` stay function props because their presence adds the close button.
- **Colours:** `bg-default`, `text-toned`, `ring-accented`, `bg-elevated` for the count; their fg-quaternary (close icon) and the green dot are mapped in the component.

## Open points

- The demo's flag is a simplified Australian flag drawn in SVG (the original loads a flag image from untitledui.com) and the avatar is one of the agentui demo portraits, so those two images differ.
- Icons are Lucide (`x`, `user`) instead of Untitled's XClose and User01.
- The focus outline uses `outline-primary` (their focus-ring is brand-500; ours is primary, 600 in light).
- Only the default preview was compared visually; sizes `sm`/`lg`, count, close and checkbox were checked in the browser but not diffed against the original's other examples.
