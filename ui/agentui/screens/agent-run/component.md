# AI Chat / Run

One agent run as a page inside the App Shell. The bar shows crumbs, a status pill, Stop run and a menu (Run again, Copy link, Delete run). Below it come the goal, a progress bar, the apps it uses and four figures. The plan uses Agent Plan, and the activity list holds a Tool Call Group per step, with a Thinking State while the agent works. The simulation runs through five steps. At the send step it stops for approval: the work area opens on **Needs your input** (count 1), with an Approval Card that has the risk and the To / Subject / Attachment details. Under it are the draft (Inline Diff) and the files (Artifact Chips, each opens in its own tab). Approving finishes the run ("Done in Ns"). Denying stops it at that step. Our own build from the public docs and the rendered live page.

## Props / events

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `title` | `string` | `'Prepare the Q3 board update'` | Goal of the run |
| `steps` | `RunStep[]` | `defaultRunSteps` | Steps with their tool calls; a step may carry an `approval` |
| `draft` | `RunDraft` | `defaultRunDraft` | Text shown as an inline diff |
| `files` | `Record<string, ShellArtifact>` | `defaultRunFiles` | Files the run wrote or pulled |
| `agent` | `string` | `'Board prep'` | Name of the agent |
| `autoRun` | `boolean` | `true` | Plays the simulation on mount |
| `workspace` | `string` | `'Acme'` | |
| `user` | `ScreenUser` | `{ name: 'Alex Morgan' }` | |
| `loading` | `boolean` | `false` | Skeletons in the shape of the run; the simulation waits |
| `empty` | `boolean` | `false` | "No runs yet" with New run |

Events: `approve(stepId)`, `deny(stepId)`, `stop()`, `done()`, `navigate(label)` (sidebar items, and New run in the empty state goes to `'Chat'`).

`run.ts` holds the types, the sample data, the nav (`RUN_NAV`, `RUN_GROUPS`) and the app logos.

## Checked against the original

Full-screen page at 1440 × 900 in dark (frame at 9 s) and light (12 s), plus the approval at about 7 s, the approved end state, Loading and Empty. Layout, type sizes, plan rail, activity list, the input tab with its amber ring, the draft and the files all match. The approval uses Approval Card's `compact` option (label row with "Step 4", a `gmail.send` chip and "Medium risk"; details on a tinted panel; outlined Deny and Approve with a tick), as the original's screen draws it. Re-checked at 1440 × 900 in dark and light at the approval.

The demo's Data / Loading / Empty switch sits with a Light / Dark switch in a 52px bar under the screen (`../_demo/ScreenStateBar.vue`), which leaves it 848px tall, as on the original's full-screen page.

Differences:
- The risk badge keeps Approval Card's amber; the original's screen uses a more orange tone. The Gmail tile has no white fill.
- The end time reads 0:13 where the original reads 0:14.

Motion compared as frame sequences of the whole run and the approval, in dark and light: the step pacing (tool calls about 0.2s apart, 0.25s to finish a step, 0.3s to the next) now matches within a few tens of ms, new activity entries rise in, the thinking label swaps per step, and a finished run shows Run again. After Approve or Deny the card stays with its details and a line in place of the buttons, swapped at once as on the original: "You approved this step" (#1e8a4f) or "You denied this step – the run stopped" (#c4320a) (Approval Card's `resolved="note"`). The orange 3px ring (12%) shows only while it waits.

The draft's diff marks whole figures ("$4.2M" → "$4.3M", "stayed flat at 2.1" → "fell to 1.8"). The original's live page splits them at the dot ("$4.[2M]", "[stayed flat at 2.] 1[.8]"); ours keeps them whole on purpose, since a half-marked number reads as a typo.

Narrow widths (390, 768, 1024) were compared too: the bar makes room for the shell's buttons, and with the shell at 590px or less the Runs crumb goes, the status shows as a dot, the padding tightens and the figures take two columns.

## Open points

- The Workflows group icon is the closest Hugeicons (`flow`), not compared glyph by glyph.
- The shared InlineDiff in the panel uses 13px where the original uses 12.5px (all widths).
