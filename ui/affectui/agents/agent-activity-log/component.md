# Agent Activity Log

Comparison with the affectUI original (https://www.affectui.com/components/agent-activity-log), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair.

## Comparison report

This was the first component compared and the one the method was worked out on. After several rounds the frames matched the original apart from timing. Motion was also reviewed with Gemini.

The demo chips use real brand icons from Iconify instead of hand-drawn marks; up close they look the same as the original's:

| Chip | Iconify name | Compared with the original |
|---|---|---|
| Slack | `i-logos-slack-icon` | same |
| Figma | `i-logos-figma` | same |
| Stripe | `i-selfhst-stripe` (purple square, white S) | same |
| Notion | `i-simple-icons-notion`, white | same shape, about 1px larger |
| GitHub | `i-simple-icons-github`, white | same shape, about 1px larger |

`BrandMark.vue` was removed; the demo passes these names in each chip's `icon` field.

## Open points

- Compared before the theme moved to zinc and before the page background matched affectUI; worth a fresh recording with the same tooling as the later components.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
