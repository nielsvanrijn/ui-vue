# Decision Pipeline

This is a comparison with the original. We built our version ourselves from the public docs and the live demo.
Method: I recorded both versions for 15 s in dark mode, split the recordings into frames and matched each original frame to its closest frame of ours. I also took a light-mode screenshot pair and sampled the original's motion (positions, opacities and timings) from the live page. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

In dark mode the frames now match the original. The final average diff over 150 matched frames is **0.88** (max 1.61). The worst frames are the start of a run, where the light passes through a card and the two recordings caught different moments. On still frames almost all of the remaining diff comes from text edges that are half a pixel apart (see Open points). The light-mode still pair matches, with a diff of 1.95 at DPR 2. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/decision-pipeline/`):

- **Layout:**
  - The original is 804 × 372: three 204 × 150 cards per row, with 80px between columns and 72px between rows. Ours was 780 × 381 with cards of uneven height.
  - Cards now have a fixed height of 150px and 6px padding. Each card has a 40px header, a well 8px below it, and an 18px footer.
  - The demo now has 16px padding on each side.
- **Card styling:**
  - **Colours:** I replaced our zinc tokens with component-scoped variables in the original's neutrals:
    - card `#1c1c1e`, with a 0.5px white/8% ring and a soft drop shadow
    - well white at 4%, with a 0.5px inset ring at 14%
    - text white at 62%, 46% and 90% for body, muted and values; titles are white
    - matching light values
  - **Header:** the logo tile is now 28px with 8px corners and the same ring as the card. The name is 13/16 weight 500 and the subtitle 12/16.
  - **Rows:** labels are 11px in a 46px column with a 10px gap. Confidence chips are 11/18 with 5px corners.
  - **Status pills:** the green and amber pills are 11/20 with 7px padding. A value the step couldn't find ("Not in input") shows as an outlined pill.
- **States:**
  - A waiting card's header and well fade to 55% (its status dot included).
  - A working card shows a 12px ring spinner (1px border with a blue top).
  - A finished card shows a 12px green tick that pops in.
  - Unknown answers are 72 × 8 shimmer bars. Answers and costs come in blurred and settle within 0.42s.
- **Lines:**
  - Lines are 1.25px wide in blue at 32% (40% once used). The ports have a 3.25px radius and now sit above the cards.
  - The "to" port lights up while a value travels; the "from" port stays lit.
  - The travelling light was one dash. It is now a comet of four stacked dashes with a blue glow, timed and eased like the original.
  - Value chips (10.5px mono) fade and scale in 215ms after the light leaves.
- **Working light:**
  - Ours had a static radial fill. It is now a light that passes through the card in 1.05s: from the left, or from the top on the first card of the second row.
  - It is made of three blurred blobs that drift and rotate. Their sizes, colours and movement were sampled from the live page.
  - The input card gets the same light when a run starts.
- **Run switch:**
  - The old content lifts away (fading, blurring, moving 6px up) while the new content settles in from below, slightly delayed. This applies to the input card, every step's well and the action card's header.
  - Footers and value chips reset at once.
- **Timing:**
  - Our timings were: 520ms travel, 760ms per step, 3.4s hold.
  - They now match the original: 605ms before the first value leaves, 560ms travel, 760ms work per step, 2.8s hold.
- **Demo content:** the demo now plays the original's three runs:
  - **Refund:** Intercom → Stripe
  - **Bug report:** Gmail → Linear, "Filed ENG-2291"
  - **Human review:** Intercom → Support team, an amber "Waiting for a person", with "Not in input" on Extract
- **Logos and icons:**
  - **Brand logos:**
    - Gmail and Stripe use `i-selfhst-*`.
    - Linear is `i-simple-icons-linear` in its brand colour.
    - Intercom is `i-simple-icons-intercom` on a blue rounded badge with a white plate behind it.
    - Human review uses `i-lucide-grip`.
  - **Step icons:** Infer uses a mirrored `share-2` and Route a rotated `split`, to match how the original's icons are oriented.
- **API:** I added three optional fields:
  - `PipeAction.tone`: `success` or `warning`
  - `PipeLogo.plate`: a fill colour behind a brand mark's cut-outs
  - `KINDS[].iconClass`

## Open points

- The docs page places the component at a fractional x (~.59px), so text and 1px lines render half a pixel soft. This causes most of the diff that remains on still frames.
- The original draws its step icons itself; ours are Lucide. Extract, Check and Infer look nearly the same. Route (rotated `split`) has diagonal arrowheads where the original's are horizontal. The tick and the pause icon are slightly different shapes.
- I guessed these in light mode: the colours of the working light (it only shows while a card works) and the spinner's colour.
- The info trays (click a card) and the run picker (shown while paused) follow the original's size, colour and clip reveal. I only checked them against the original's DOM, not frame by frame.
- I didn't check the stacked layout under 720px against the original.
- The shimmer's direction and speed are a guess (1.4s, linear).
