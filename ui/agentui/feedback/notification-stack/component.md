# Notification Stack

Comparison with the original, an MIT port of its clean React source.
Method: a 15 s dark-mode screenshot loop of both versions, about 10 fps. Both use the same scripted dismiss clicks at 2 s, 5 s and 8 s. Frames are matched closest-to-closest, and a light-mode screenshot pair is compared too. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Notification Stack is frame-identical to the original in dark mode, and the light-mode pair matches too.

- **Dark mode:** final average diff over 151 matched frames is **0.06** (max 1.5). Every still state has a diff of 0: the full stack, each card after a dismiss, the empty stack and the stack after the reset.
- **Light mode:** the static pair has a diff of 0.001.
- **Typecheck:** `pnpm typecheck` passes.

**What differed and what I changed** (all in `ui/agentui/feedback/notification-stack/`):

- **The component:** card layout, type, colours, line art, shadows and the dismiss motion already matched pixel for pixel. I changed nothing in `NotificationStack.vue`.
- **Demo reset:** after the last notice was dismissed, the original keeps the stack mounted and passes the notices back in. The stack's height grows from 0 and the cards rise into place. Ours remounted the stack with a `:key`, so it reappeared at full size in a single frame.
  - The demo now keeps the stack mounted. Each round it passes the same notices under fresh ids (`<id>-<round>`), because the stack drops ids it has already dismissed.
  - The reset delay went from 900 ms to about 1200 ms after the last dismiss, like the original.

## Open points

- **Timing:** the only frames above about 0.5 are mid-transition ones: a card sliding out, the reset growing in, and the first frame while the page mounts. Our dev-server loop captured fewer frames per second, so it caught different moments.
- **Not checked:** hover and focus states (close button wash, button hover shadow, press scale), touch sizes (`pointer: coarse`), narrow container sizes and the reduced-motion setting. These come straight from the MIT source, but I didn't compare them frame by frame.
