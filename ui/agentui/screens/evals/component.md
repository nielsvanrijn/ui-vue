# Evals

A prompt evaluation dashboard inside App Shell Inset: the prompt and its version in the header, four key figures, pass rate by version (KPI Chart), the current version's prompt change to review (Inline Diff) and the test cases with their scores. Run eval re-scores every case one by one. Our own build from the public docs and the rendered live page.

## Files

- `EvalsScreen.vue`: the screen. Also exports `EVALS_NAV` and `EVALS_GROUPS` (the sidebar).
- `data.ts`: types, sample versions, cases and the prompt change; `verdict(score)`.

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `workspace` / `user` | | `'Acme'` / Alex Morgan | Passed to the shell |
| `prompt` | `string` | `'Support reply prompt'` | Name in the header |
| `model` | `string` | `'claude-sonnet-5-5'` | Model chip and chart footer |
| `versions` | `EvalVersion[]` (`{ name, date, pass }`) | v1–v12 | Oldest first; the last is current. The version menu lists the newest six |
| `cases` | `EvalCase[]` (`{ id, input, expected, output, score, latency }`) | 25 cases | Score out of 5: 4–5 pass, 3 partial, below fail |
| `changes` | `DiffSegment[]` | the v12 change | Segments for Inline Diff |
| `changeLabel` | `string` | `Changes in <current> · system prompt, edited by Mara Klein` | |
| `loading` | `boolean` | | Gray key figures, chart, diff and rows; header, filters and Run eval stay |
| `empty` | `boolean` | | A new prompt: v1, "Not run yet", only the test cases with an empty state and Add test case |

Events: `navigate(label)`, `addCase()`, `run()`.

Pass rate counts a partial as half a pass; Avg score is the mean; Latency p50 the median. The deltas against the previous version are fixed sample values.

## Keyboard and accessibility

- Rows are focusable; Enter or Space selects one (`aria-selected`).
- The diff is Inline Diff's own: Tab between changes, Y accepts, N rejects.
- The filter is Segmented Control (a radio group), the version menu a dropdown with checked items.
- The run's progress is read out in the header ("Running 5 of 25…").

## Comparison with the original

Checked against the original's full-screen page (1440 × 900) in dark and light: default, version menu, a run in progress, loading and empty. Motion was compared as frame sequences in dark and light: the entrance (key figures rise with a 35 ms stagger, verdict pills pop) and a whole run, which takes the original's per-case timing (about 5 s for 25 cases), shows waiting cases as Queued, keeps the running case selected and in view, and ends with a 2.2 s toast. Reviewing the last prompt change shows "Prompt changes reviewed".

The test case card keeps the original's height and its table scrolls inside it. Layout, sizes and colours match within a few pixels. Differences:
- The chart's middle x label is v6 (KPI Chart picks the lower middle); the original shows v7.
- The loading chart's bars are lighter than the original's.
- The diff label sits about 10px further left; the original indents it.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; the header wraps, the right column moves under the chart and the stats go two by two at the original's widths, now by the shell's width.

## Open points

- Picking an older version only relabels the chip and the output column; the original may swap the figures too.
