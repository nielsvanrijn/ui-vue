# Agent Router

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Router now matches the original frame for frame in dark mode. Over the 15 s recording the average frame diff is **0.52/255** (worst frame 1.13; it was 1.52 at the first comparison). `pnpm typecheck` gives 0 errors.
**What differed and what I changed**
- **Sizes and spacing:** cards are now 224 px wide (were 240), with 8 px radius and padding 10/10/9. Agent cards are 245 px with a 204 px task tray, and the component box is 804×670 with 22/7 px padding. Every box in the DOM measurement now lines up with the original's.
- **Colours:** text uses the original's white at 62% (body), 46% (muted) and 90% (queue titles). I also matched the card and tray backgrounds, the shadows, the line colour (#35668e, 55% opacity, full opacity on the active line), and the pink, blue, orange and red badge colours. Bar labels, percentages and header counts use tabular digits like the original, and the Gemini logo is now blue.
- **Pixel marks:** each agent and the router now has the original's 3×3 pattern instead of a hash-based one. When an agent or the router is working, all nine cells light up in a diagonal wave.
- **Moving light:** it was a coloured dash per agent; it is now a blue trail of 8 stacked dashes. Its duration scales with line length (about 350 ms down to the router, about 700 ms out to an agent).
- **Card glow:** the card the light reaches gets a colour wash from the top that ramps in and fades out. Its peak brightness was measured against the original.
- **Other motion:** a new request card fades and scales in while its line redraws. Queue items drop in when the light arrives, and the tray now fades out at the bottom. The Human pill's count slides in, and on start or loop the lines draw in more slowly.
- **Demo sequence:** I rebuilt it from the original's timeline:
  - Refund goes to Billing, the login problem to Tech, the 300-seat pricing to Sales, and "Delete all my data" to the Support lead.
  - When a request is sent, the agent that receives it shows its activity, queue count and load; the previous agent goes back to idle.
  - After the escalation, the request slot shows "Waiting for the next request" with a dashed line, the header says "1 needs you", and the loop restarts at about 23.3 s.
- **Router footer:** while routing it now shows the request being read.
- **Bug fix:** connector lines were measured while the cards were still sliding in, so they sat about 6 px off until the next update. Measuring now ignores that entrance movement, and line positions snap to half pixels so the 1.5 px strokes stay as crisp as the original's.
- **Light mode (static pair):** matches, including theme-aware tag colours via `var(--rtr-red)` and `var(--rtr-violet)`.

**Remaining differences, all small:**
- The glow is a gradient approximation of the original's blurred wavy shape; brightness and timing match.
- The original's screencast froze after about 17 s on my 25 s capture, so I checked the escalation phase with screenshot pairs instead.
- In light mode, our side of the pair was rendered about half a pixel off horizontally, which slightly softens the text edges there.

- AgentRouter.vue
- PixelMark.vue (since replaced by the shared `agents/_shared/PixelMark.vue`)
- router.ts — adds `mark`, uses the new default colours, and documents tag colours.
- demo.vue

The component also gained an `emptyText` prop for the empty request slot.

**Icons (Hugeicons):** the email, chat and ticket channel icons are `i-hugeicons-mail-01`, `i-hugeicons-message-01` and `i-hugeicons-ticket-01`, as in the original. The dashed idle circle and the call icon stay as they were.

**Icon strokes:** channel icons at 1.6, the idle ring at 2.2 and the last-message arrow at 1.8, as measured on the original.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- The dashed idle circle and the glow (a gradient instead of the original's blurred wavy shape) are our own approximations (pro item).
