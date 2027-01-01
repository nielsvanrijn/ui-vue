// Capture hints for scripts/previews.mjs, for items whose still needs more than the defaults.
//
//   until     Expression evaluated in the page until it is true: the moment worth capturing.
//             Demos that loop should name a step, so the still is the same on every run.
//   settle    ms to wait after `until` (or after the demo has mounted). Default 1500, or 600 with `until`.
//   minFrame  Narrowest frame in CSS px, 560 by default; smaller enlarges a small demo further.
//   pad       Room around what the demo draws, 40 by default.
//   frame     Fixed crop { x, y, width } instead of framing what the demo draws; the height follows.
//   units     Width of the stage in the units of `frame`. Default: its width in CSS px.

const text = value => `document.querySelector('[data-preview-stage]').innerText.includes(${JSON.stringify(value)})`

/** Per category folder; an item's own hint is merged over it */
export const categories = {
  // Whole app layouts on a 1440 × 900 canvas: the top of the main column, past the sidebar
  'agentui/screens': { units: 1440, frame: { x: 272, y: 0, width: 800 } },
}

const frame = (x, y, width) => ({ frame: { x, y, width } })
// The settings screens share one centred column
const settings = ['general', 'models', 'notifications', 'preferences', 'privacy', 'profile', 'security']

export const items = {
  // A step's label has faded in well before the next one replaces it
  'agentui/agent-island': { until: text('Reading session.ts'), settle: 1000, minFrame: 400 },
  // The test run is over
  'agentui/flow-builder': { until: '(document.querySelector("[data-preview-stage]").innerText.match(/Passed/g) ?? []).length >= 6', settle: 1500 },

  // Screens whose telling part is not at the top left of the main column
  ...Object.fromEntries(settings.map(s => [`agentui/settings-${s}`, frame(440, 0, 760)])),
  'agentui/agent-chat-rail': frame(336, 0, 800),
  'agentui/agent-investigation': frame(360, 0, 860),
  'agentui/agent-orchestration': frame(340, 30, 1080),
  'agentui/agent-step-inspector': frame(540, 60, 760),
  'agentui/agent-thread': frame(480, 20, 760),
  'agentui/agent-tool-calls': frame(400, 60, 900),
  'agentui/agent-workload': frame(380, 0, 800),
  'agentui/ai-chat-agents': { ...frame(440, 0, 1000), settle: 8000 },
  'agentui/ai-chat-connection': frame(440, 0, 800),
  'agentui/ai-chat-workflow': { ...frame(440, 0, 1000), settle: 8000 },
  // The shells are about their sidebar
  'agentui/app-shell': frame(0, 0, 900),
  'agentui/app-shell-flat': frame(0, 0, 900),
  'agentui/app-shell-floating': frame(0, 0, 900),
  'agentui/app-shell-island': frame(0, 0, 900),
  'agentui/assistant-home': frame(500, 190, 712),
  'agentui/assistant-overview': frame(456, 150, 800),
  'agentui/brand-regions': frame(272, 0, 1000),
  'agentui/integrations': frame(340, 0, 800),
  'agentui/onboarding': frame(360, 0, 800),
  'agentui/onboarding-brand': frame(40, 180, 680),
  'agentui/onboarding-ready': frame(40, 210, 680),
  'agentui/onboarding-tone': frame(0, 190, 760),
  'agentui/onboarding-website': frame(40, 180, 680),
  'agentui/prompt-explorer': frame(376, 0, 960),
  'agentui/settings-members': frame(400, 0, 800),
  'agentui/settings-subscription': frame(400, 0, 800),
  'agentui/workflow-builder': frame(560, 40, 700),

  // The camera has settled and the list has come in
  'agentui/screen-reveal': { until: `!!document.querySelector('.ui-srv[data-state="done"]')`, settle: 1200 },

  // The card without the controls at the bottom of the stage
  'labs/liquid-pool': frame(57, 115, 780),
  // The beads have run together into the coupon
  'labs/mercury-beads-reward-b': { settle: 5000 },

  // The picture is complete after about six seconds
  'librariesdev/image-generation': { settle: 7000 },
  'untitledui/loading-indicator': { minFrame: 400, pad: 24 },
  'untitledui/pagination-dots': { minFrame: 360, pad: 24 },
  'untitledui/rating-badge': { minFrame: 360, pad: 24 },
  'untitledui/tags': { minFrame: 360, pad: 24 },

  // The pill opened into its card
  'uiarc/agent-crew': { until: `(() => { const pill = document.querySelector('.acw-pill'); if (pill?.getAttribute('aria-expanded') === 'false') pill.click(); return pill?.getAttribute('aria-expanded') === 'true' })()`, settle: 5000 },
  // The query is on its way
  'uiarc/dns-resolution': { settle: 8500 },
  'uiarc/race-bar-chart': { settle: 6000 },
  // The whole trace is drawn, before it starts over
  'uiarc/observability-trace': { settle: 6500 },
  'uiarc/realtime-stream': { settle: 6000 },
  // Small demos
  ...Object.fromEntries(['text-morph', 'text-reveal', 'text-shimmer', 'theme-switch-rise', 'theme-switch-split', 'wave-text'].map(s => [`uiarc/${s}`, { minFrame: 400 }])),
}
