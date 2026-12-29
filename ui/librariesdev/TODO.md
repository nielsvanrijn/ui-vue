# TODO: librariesdev

The nine MIT libraries of Libraries.dev (https://github.com/Jakubantalik/Libraries.dev), ported from commit `3ea7a87` (2026-12-24). Read by `app/utils/progress.ts` for the collection's progress; keep the table columns.

**Done**: ✅ a folder `ui/librariesdev/<category>/<slug>/` with `meta.ts`, `demo.vue` and `component.md` · 🟡 partial · ⬜ not started · ❌ not planned.

**Not planned**: the on-device models and their kits (Magnetic UI, Voice position, Mood recognition; their own Model License, not MIT), everything from Pro and the Studio, and the SwiftUI and React Native ports.

## Libraries

Priority **high**. Source paths are under `packages/` in the repo.

| Done | Priority | Name | Tier | Group | Difficulty | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| ✅ | high | Distortion waves | free | Transitions | M | `transitions/distortion-waves` (`distortion-waves` 0.1.0) |
| ✅ | high | Image generation | free | Transitions | L | `transitions/image-generation` (`img-fx` 0.5.2); without the original's `three` |
| ✅ | high | Liquid metal | free | Surfaces | L | `surfaces/liquid-metal` (`metal-fx` 2.0.11) |
| ✅ | high | Gooey | free | Surfaces | L | `surfaces/gooey` (`liquid-gooey` 0.2.2) |
| ✅ | high | Border beam | free | Surfaces | M | `surfaces/border-beam` (`border-beam` 1.6.0); without the Pro `success` moments |
| ✅ | high | Thinking orbs | free | Agents | M | `agents/thinking-orbs` (`thinking-orbs` 0.3.2) |
| ✅ | high | Bot avatars | free | Agents | XL | `agents/bot-avatars` (`bot-avatars` 0.2.2) |
| ✅ | high | Voice glow | free | Voice | L | `voice/voice-glow` (`voice-glow` 0.5.0) |
| ✅ | high | Voice ring | free | Voice | M | `voice/voice-ring` (`voice-ring` 0.2.0) |
