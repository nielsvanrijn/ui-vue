# Agent Activity Log

Comparison with the original, our own build from the public docs and live demo.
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

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the demo still bleeds to the preview's edges at every width (`stage-bleed`), and a scan found no content running past the preview.

## Open points

None known.
