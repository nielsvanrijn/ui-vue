# Dialog

Comparison with the original, an MIT port of the free item.
Method: a 15 s dark-mode screenshot-loop recording of both demo frames (Chrome's screencast gave empty files), split into frames and matched; the delete flow (alert, busy, deleted row) captured step by step on both; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The Dialog demo now looks frame-identical to the original in dark and light mode. Final average diff over 233 matched frames is **0.05** at reduced scale (max 0.42); a full-resolution pair is **0.10**, the deleted-row state **0.05** and the light pair **0.16**. What's left is anti-aliasing noise (the row icons were Lucide when measured; now the original's Hugeicons glyphs at its 1.6 and 1.9 strokes). The original demo doesn't animate by itself (the edit dialog just stays open), so every frame matches the same still. `pnpm typecheck` passes with 0 errors.

The dialog components themselves (layer, panel, header, body, footer, AlertDialog buttons) already matched to the pixel: same positions, sizes, colours and shadows. The close button now uses `i-hugeicons-multiplication-sign` instead of an inline copy of that glyph. All other changes are in `demo.vue`:

- **Agent marks:** ours showed a full 3×3 grid of dots. The original shows a fixed pattern per agent, with some dots left out. Each agent now has its own `dots` pattern.
- **Row icons:** the original draws Hugeicons; the demo now uses the same glyphs, `i-hugeicons-pencil-edit-02` and `i-hugeicons-delete-02`.
- **Delete alert:**
  - It was contained in the frame. Like the original, it's now a window modal (400px, centred in the viewport).
  - New copy: "It stops running, and its N past runs are deleted with it. This can't be undone." (14 and 212 runs).
  - The safe button now says "Keep it".
  - The title and copy stay in place while the alert fades out.
- **Delete flow:**
  - The confirm stays busy for 800ms (was 700).
  - The row then stays in place as "<name> was deleted" with a ghost Undo button. It isn't removed any more.
  - The header count drops, the focus moves to Undo once the alert has gone, and Undo brings the agent back.

## Screen options

Three opt-in props, for screens whose original draws its own modal (Kanban's Create task, Agent Inbox Board's New task). Measured there in dark and light: the layer fades in as a whole over 180ms, the card comes from `translateY(-6px) scale(.98)` (Kanban) or `translateY(8px) scale(.98)` (Inbox) over 240ms, and Escape closes it at once. The component's own original keeps the defaults, which are unchanged.

- `motion="fade"`: the whole layer fades in (opacity, 180ms ease) and closes at once, without a way out.
- `enterFrom`: the card's starting transform; default `translateY(6px) scale(0.97)`.
- `scrim`: the backdrop colour; by default 0.16 black, 0.5 in dark mode.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- The modal alert sits higher relative to the frame because our docs page is too short to scroll the frame to mid-viewport. Needs a change outside this folder (docs page).
- Not compared: saving an edited name on the original, the phone sheet below 520px, and hover/press states.
