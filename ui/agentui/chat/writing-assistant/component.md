# Writing Assistant

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched, plus timed screenshots of the interaction states (typing, sending, streaming, dictation) in dark and light mode. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Writing Assistant now looks frame-identical to the original in dark mode. The average diff over 150 matched frames is **0.16** (max 0.55). The demo is a static welcome screen with drifting glow blobs, so what is left is only the blob phase between the two recordings. The interaction states match in dark and light mode too. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Glow motion:** the blobs were the right size and place but moved a little less. Their keyframes now match the original: peaks at scale 1.25 / 0.85 / 1.2, with offsets of 55%, 22%, 45% and so on.
- **Header:** the gap between title and button is now 12px. The sparkle gradient uses the mode's own pink, violet and blue (it was always the light-mode colours), and both stars sit at the original's position. The "New chat" button only fades in now, with no scale, and its plus is drawn on a 24px grid at the original's size.
- **Mic and send icons:** I redrew the mic as one outline (capsule, arc, stem) at the original's size. The send arrow is the original's Hugeicons `arrow-up-02`.
- **Send button:** dark mode uses `rgb(255 255 255 / .92)` with `#161618` ink, light mode uses `rgb(0 0 0 / .88)` with `#fcfcfc` ink.
- **Field:**
  - Typed text is white (`--wac-title`); it used to be 90% white.
  - While dictating, the placeholder reads "Listening…" (new `listeningLabel` prop).
  - The field ends 4px earlier, so long text wraps at the same word as in the original.
- **Dictation:**
  - Mic colour is blue while listening, and the pulse ring starts at 30% instead of 22%.
  - The three bars use delays of 0, −0.35 and −0.7 s.
  - Simulated dictation now follows the original's timing: the first word after about 260ms, then one word every 170ms, a 670ms pause, and the send 450ms later.
- **Replies:** the sample replies (chips and the fallback "Got it. Here's a first draft…") now use the original's text.
- **Card base:** the text is now 13px/20px in the card's ink colour, so inherited text matches the original.
- **Light icon colour:** now `rgb(0 0 0 / .447)`.

## Open points

- The original strokes the send arrow at 1.8; the Hugeicons glyph is 1.5, so ours reads a little thinner.
- Mid-animation frames only differ in where the blobs are, because the two recordings start at different moments.
- The original's "Writing…" phase and word streaming (about 700ms, then about 40ms per word) match ours. I compared them with text timelines, not frame by frame.
- Real browser speech recognition was not tested against the original. The comparison used the simulated dictation with speech recognition turned off.
- After dictation ends, the original drops the mic's hover background even when the pointer is still over it, and ours keeps it. This is probably an element remount on their side, and I left it alone.
- Hover and focus states of the chips, mic and New chat button were checked in single screenshots only. The light-mode bubble, shimmer and listening-bar colours were checked by eye.
