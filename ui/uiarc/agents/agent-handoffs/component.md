# Agent handoffs

Who passed the work to whom, after the [Agent handoffs](https://uiarc.dev/components/agent-handoffs) of Arc: bands of dots between agents and tools, above the row for work passed on and below it for work sent back, wider for more tokens. Play the job back or scrub through it. Own build from the public page and docs; it contains no Arc Pro source.

## Props

| Prop | Default | |
| --- | --- | --- |
| `agents` | required | `{ id, name, icon?, glyph? }[]`, from left to right |
| `handoffs` | required | `{ from, to, note, tokens, seconds }[]`, in order |
| `defaultTime`, `v-model:time` | `0` | Position in seconds. Reported on every key, while dragging, and once per handoff while playing |
| `speed` | `14` | Seconds of the job per real second |
| `title` | `Handoffs` | Head and accessible name |

`glyph` is a dot glyph for an agent without a logo: `merge`, `split`, `check`, `search` or `spark`. The slot `mark` (with `agent`) replaces both. Without any of them a phone shows the first letter.

Colours: `--arc-accent` for work passed on, `--ahx-back` for work sent back.

## Keyboard

On the rail: right and up go to the next handoff, left and down to the start of this one or the one before, Home and End to the ends. Play at the end starts over.

## Differences from the original

- `time` is a `v-model` instead of a value with a callback. Playing and dragging move on even if the parent keeps the old value.
- Logos are an `icon` name or a slot instead of a node. `className` is Vue's own `class`.
- Narrow bands on a phone keep a round top; the original's come to a point.
- Which dots carry a packet differs, since that is chance.
- Greys follow Nuxt UI's tokens, so they are slightly cooler in dark.

## Limits

Up to about six agents, five on a phone, where only the logos show. Two bands between the same agents in the same direction are stacked, but their legs overlap. Not tested on a real phone or in Firefox.
