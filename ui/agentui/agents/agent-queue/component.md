# Agent Queue

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

agent-queue now matches the original's layout, colours and motion in dark mode. A frame-for-frame match isn't possible, though: their demo plays a fixed script that ours only imitates. The final average diff is **3.76/255** (gray, 150 frames each, max 4.92). The leftover diff is mostly the depth-chart line and which job names are on screen at a given moment. The rate-limit bands and their timing line up exactly. Light mode looks near-identical in a static pair. `pnpm typecheck` shows no errors in agent-queue; the one remaining error is in `agent-sequence`, outside my folder.

**What differed and what I changed** (`AgentQueue.vue`, `demo.vue`, `queue.ts`):
- **Card size:** ours was 768×545 with a 16px radius and a full 1px ring. It's now 756×540 with a 12px radius, the #1c1c1f surface and their 0.5px ring plus shadow. Every section now measures the same as theirs: header 53, stats 67, flow 236, chart 184.
- **Header:**
  - Badges are now 20px tall with a 5px radius, in their blue (Live) and amber (Rate limited) colours.
  - Pause and the − 4 + stepper are now raised 28px controls at exactly their positions.
- **Stats:** their padding, 0.08 dividers, 10px uppercase labels and 15px values.
- **Flow:**
  - Columns are 197 / 387 / 92px; worker rows are 40px with a 139px name block and a 28px slot.
  - Queue items are 28px with a 4px gap; Done and Failed boxes are 85px.
  - Overflow chips are 12px squares, 10 per row.
- **Colours by job kind:** LLM jobs are purple with sparkles; tool jobs are cyan with a brand or lucide icon on a raised tile; agent jobs are grey.
- **Rate limit:** running bars now stay in their kind's colour and show "Paused", instead of turning amber.
- **Idle slots:** a faint diagonal hatch plus "Idle".
- **Depth chart:**
  - The top is now twice the backpressure value (24), with a dashed 3/3 line at 12.
  - The line is a smooth curve, 1.25px; the fill fades from clear to 22% at the bottom.
  - Amber bands are 7%. The labels and gridlines sit at their offsets, and the end dot has a 3px ring.
- **Motion:**
  - A finished job turns green and shows "Done" in place, nudges right, then shrinks into a 10px chip on the Done icon. The count rises as it lands, with a ring pulse.
  - A job moving from the queue to a worker now grows to the slot's width on the way. I removed the fade-in that made moving items look ghosted.
- **Demo:**
  - The panel is 756 wide and shows 96 seconds of history.
  - There's a 9-second rate limit every 34 seconds, the first starting 3 seconds after load, as on theirs. Six "Classify support emails · n/6" jobs arrive 3.5 seconds into each limit.
  - Job names and icons are theirs: Slack, Notion, GitHub, HubSpot, Stripe, database, search, globe, bot. Gemini is now the solid blue mark.
  - Done/Failed start at 133/3, and a high-priority "Acme VIP" job carries the arrow badge.
- **API addition:** `QueueJob` gets an optional `iconClass`, for brand colours.

**Known small gaps:**

**Icons (Hugeicons):** the header icon is `i-hugeicons-queue-02`; Pause/Play, minus/plus, the done/failed chips, the priority arrow and the LLM and agent job icons are Hugeicons (`pause`, `play`, `minus-sign`, `add-01`, `tick-02`, `multiplication-sign`, `arrow-up-02`, `sparkles`, `bot`), as in the original. The database, search and globe tool icons stay Lucide; the original draws its own.

**Icon strokes:** header, Pause/Play and stepper icons at 1.8, job icons at 2 (the search tool 2.2, set in the demo), the Done/Failed chips at 2.4 and the priority arrow at 2.8, as measured on the original.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- Not frame-identical: the original plays a fixed script that our demo only imitates, so the depth chart and the jobs on screen differ at a given moment (too big for this pass).
- The original's retry badge is a refresh icon plus the attempt number on a red tint; ours shows "retry N" in amber, and our demo never retries, so it can't be compared yet (do it with the scripted demo).

Responsive review (Dec 2026): the header controls wrap to a second line before the title truncates. This may deviate from the original on tablets and phones.
