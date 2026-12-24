# Prompt Library

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Prompt Library now looks frame-identical to the original in dark mode, and the light-mode static pair matches too. Final average diff over 150 matched frames is **0.32** (max 1.42). The light-mode pair diffs at **0.15**. The worst frames are typing frames one character apart and mid-crossfade frames caught at different moments. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/inputs/prompt-library/`):

- **Width:** the original's card is 620px wide in the demo, ours was 640px. The demo is now capped at 620px, which also makes the sentence and preview wrap at the same words. The component still grows to 640px.
- **Divider:** the line between list and template now sits on the list's right edge, not the template's left. This moves the template content 1px to the left, as in the original.
- **Variable fields:**
  - The fields had a 1px side margin. The original has none.
  - Their text sat on a 28px line inside a 22px pill. It now uses a 22px line.
  - Punctuation right after a variable, such as the "." in "{length}.", now stays on the same line as the field in the sentence and in the preview. Before, the field could end one line and the "." start the next.
- **Small type:** the count next to "Prompts" is centred instead of baseline-aligned (1px higher). "Preview" letter spacing is 0.05em, not 0.04em. List titles fill the row, as in the original.
- **Switch motion:** the new template now comes in from blur(2px), 3px lower and transparent, over 360ms. The old one fades out to blur(2px) over 240ms. Before, both only faded.
- **Token estimate:** it no longer rolls up and down. It counts through the numbers in between, and it blurs in when the card mounts.
- **Use pulse:** the ring is a bit fainter.
- **Demo:**
  - **Sequence:** it now loops through the original's cycle: Write release notes, then Explain an error, then Summarize a meeting. The values are the original's. The first template opens after 0.4s and typing starts 2.5s later. Characters come every 80ms, with about 0.5s between fields.
  - **Reset:** a filled template holds for 3.6s. Then the card mounts again, empty, with the same blur-in. The next template follows 0.9s later.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- Typing runs at a steady 80ms per character; the original varies (about 30–100ms), so single frames can be one character apart.
- The Use pulse was only sampled for its first 200ms; its full length and end size are guesses (pro).
- Not compared (not in the demo loop): the narrow layout below 540px, touch sizes, the search focus ring, the missing-variables note and Copy's check state.
