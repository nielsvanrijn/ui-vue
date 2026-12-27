# Voice assistant · A

One round button and the smoke above it. The smoke shows the state: a quiet wisp when idle, fuller with the voice while listening, winding round the button while thinking, and a cloud the answer settles out of.

```vue
<SmokeVoiceA v-model:state="state" :level="level" :question="transcript" :answer="answer" />
```

The component draws; the microphone and the model are yours. Watch `state`: `listening` means start recording, `thinking` means send it off. Set `answer` and then `state = 'answered'` when it is there. The demo simulates both.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model:state` | `'idle'` | `idle`, `listening`, `thinking` or `answered` |
| `level` | `0` | Loudness, 0–1 |
| `question` | `''` | What was heard so far |
| `answer` | `''` | |
| `greeting` | `What would you like to know?` | |
| `color` | muted text | Any CSS colour for the smoke |
| `labels` | | Text under the button per state |
| `disabled` | `false` | |

The button goes from idle to listening, thinking (stop and ask) and back to idle (cancel); after an answer it listens again.

## The effect

- `drift` per state, following `level` while listening.
- `swirl` on the button every 850 ms while thinking.
- For the answer, `vanish` on five empty round shapes: smoke appears where the words will be, and rises off as they settle.
- The text lies above the smoke, which steps back once there is an answer.

## Accessibility

The button's name says what it does in each state; state and answer are announced. With reduced motion the text appears at once.
