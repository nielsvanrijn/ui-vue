# Permission Request

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched, with per-frame motion sampled from the live page; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Permission Request now looks frame-identical to the original in dark mode, and the light-mode pair matches as well. Final average diff over 150 matched frames is **0.12** (median 0.09, max 0.69). The light-mode still has a diff of **0.15**. The only frames above ~0.3 are mid-animation ones (a card rising in, the scope cross-fade), where the two recordings caught slightly different moments. Element positions and sizes now match the original to the tenth of a pixel.

**What differed and what I changed** (all in `ui/agentui/agents/permission-request/`):

- **Scale:** the original demo renders each card at `zoom: 1.08`. Our component used measured (already scaled) values such as 30px avatars, 17px padding and 30px buttons. The component now uses the original's native sizes:
  - header padding 14/14/0/16 with 28px avatar, 16px icons and 12px tool and risk icons
  - reason at 12/18px
  - rows 30px tall
  - scope pills 24px
  - buttons 28px
  - key hints 18px
  - resolved row 56px

  The demo wraps each card in a `zoom: 1.08` box, like the original.
- **Spacing:** gaps and margins now follow the original:
  - 10px header and row gaps, with the reason indented 54px
  - section 14px down with 12/10/4 padding
  - footer padding 12/16/16 with a 12px gap
  - 8px between pills and between buttons
  - destructive note pulled up 6px
- **Colours:** in dark mode the Allow key hint is now dark-on-light (`rgba(0,0,0,.55)` on `rgba(0,0,0,.1)`). The destructive Allow button is `#f04438` with a brighter key hint. Light mode keeps the original's values. These are new CSS variables.
- **"37 more":** it is now a button aligned with the row labels, and it expands the list. It used to be a list row.
- **Diff meta:** "+12 −4" is now two tinted words separated by a space, not a flex gap.
- **Icons and logos:**
  - **Avatars:** Gemini is the blue sparkle (`i-simple-icons-googlegemini` in the original's blue).
  - **Tool marks:** Stripe is the purple square mark (`i-selfhst-stripe`) and Gmail is the gradient M.
  - **Rows:** refunds use `receipt-text`.
  - **Status mark:** the resolved-row circle has r=10 and the original's tick and cross geometry.
- **Motion:**
  - **Fold:** ours used to fade out the old face, then fade in the new one. Now the old face goes at once, and the new face fades in with a 3px rise (260ms). The card height eases over 380ms with `cubic-bezier(.4,0,.2,1)`. These curves were fitted to the live page.
  - **Card entry:** the card rises 6px and fades in over 400ms. Its preview rows stagger in 40ms apart. Cards that leave disappear at once, with no exit or move animation, as in the original.
  - **Allow label:** the new label rises 2px and fades in (220ms). The old one goes at once.
  - **Tick:** the status mark pops from 0.5 to 1.12 to 1.
  - **Scope pills:** they cross-fade over 180ms.
  - **Drain bar:** it now always follows the clock with a 1s linear transition, which gives the original's lagging, smooth drain.
- **Demo sequence:** events now fire at the original's times: scope 1.52s, grant 2.93s, mail 4.73s, deny 7.63s, refund 9.43s, allow 12.33s, loop 14.13s. A rAF clock replaces the 100ms interval. The fast clock steps one minute every 0.1s, like the original's label. The stage is now 530px tall with the stack 64px from the top.

## Open points

- **Preview icons:** the risk triangle, the user icon and the allowed/denied marks are now the original's Hugeicons. The file and rocket glyphs are the original's own 1.5px drawings, which no Hugeicons glyph matches, so they stay Lucide (2px) and look slightly heavier. The destructive-risk icon was not seen on the original and stays Lucide.
- **Gemini sparkle:** the original's has a blue-to-violet gradient. Ours is a flat blue.
- **"until" time:** it shows the viewer's clock, so recordings made at different minutes differ there.
- **Not checked:** the expired state's short transition (around 8.9s) and hover/press states were not compared frame by frame. The "N more" expand behaviour is our own guess, because the demo never clicks it.
