# AI Chat / Fix Connection

The assistant repairs a broken API connection. On the left is the assistant pane. On the right is the connection with a health chip (Not tested, Testing…, Couldn't connect, Works – not saved, Connected), three fields (API key, Organization, Base URL) and five checks that run one after another. The opening message runs the test. Three checks fail, and the assistant explains why and offers a fix (**Apply and test** / Not now). The fixed field shows the old value struck through next to the new one, glows once, and the checks run again. When all five pass, the assistant offers **Save connection** / Not yet. Test connection runs the checks by hand at any time. Our own build from the public docs and the rendered live page. It reuses `AssistantPane`, `ChatSplit` and `PixelMark` from `../ai-chat-agents/`.

## Props / events

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `prompt` | `string` | the 401 question | The message the screen opens with |
| `chats` | `ShellChat[]` | sample chats | Sidebar chats |
| `loading` | `boolean` | `false` | Gray lines in the chat and the connection |
| `empty` | `boolean` | `false` | Nothing asked yet; the assistant offers to test |
| `workspace` | `string` | `'Acme'` | |
| `user` | `ScreenUser` | `{ name: 'Alex Morgan' }` | |

Events: `prompt(text)`, `test()`, `apply(field, value)` (a fix was taken but not yet saved), `save()`, `navigate(label)`.

## Checked against the original

Full-screen page at 1440 × 900 in dark at 8 s (nearly identical), light, the whole flow (apply, retest, all pass, save, Connected), Loading and Empty. The field rows, the struck-through fix, the check badges and the shimmer, the chip states and the chat cards all match. The demo's Data / Loading / Empty switch sits with a Light / Dark switch in a 52px bar under the screen (`../_demo/ScreenStateBar.vue`), which leaves it 848px tall, as on the original's full-screen page. Motion was compared as frame sequences and text timelines in dark and light:
- The check timings (about 0.55 s each), the delays before each assistant reply and before the retest.
- The field glow and the badge pop.
- The follow-up prompts after Not now, Not yet and Save.

Narrow widths (390, 768 and 1024) were also compared with the original's full page. Rechecked at 390 and 768 after the shared ChatSplit and AssistantPane changes: the amber dot now shows only on the tab that isn't open, as on the original.

## Open points

- The chat column is resizable here; the docs don't say whether the original's is.
