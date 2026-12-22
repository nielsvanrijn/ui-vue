# Model Orbit

AI model makers sit on a wide slanted ring as app tiles, nearer ones larger and the far ones paler, each beamed to a hub with a pixel mark. Short blue sparks run along random beams. Drag sideways (or use ← / →) to turn the ring; it glides to a stop. Pointing at a tile shows its name in a small tip. Port of the original's free source.

- **Props:** `models` (`{ name, mark? }[]`, up to 12; `mark` is one of the built-in brand marks `openai | claude | gemini | mistral | meta | deepseek | qwen | grok`), `labels` (numbers, true), `draggable` (true), `label`.
- **Slots:** `logo` (`{ model, index }`) for any other mark, drawn in SVG in a 24 × 24 box centred on (0, 0). This replaces the original's `logo: ReactNode`.
- **Keyboard:** Tab focuses the illustration, ← / → turn it by half a step.
- **Reduced motion:** no sparks, and no glide after a drag.

Checked against the original page in dark and light: stage screenshots side by side at the same size (560 px wide demo). Demo is 760 px wide like the original's. Track, glow, ripples, beams, tiles, numbers and the hub match in both modes; drag, arrow keys and the hover tip were checked in the browser. Re-checked over time with screenshot sequences in dark and light: the sparks' timing (random 0–2.5s start, 0.9–1.6s runs, 0.3–2.5s rests), glide and tip fade are the original's code; no differences.

Open points: none.
