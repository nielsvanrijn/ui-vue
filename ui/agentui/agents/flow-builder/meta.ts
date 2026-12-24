import type { ComponentMeta } from '../../../types'

export default {
  name: 'Flow Builder',
  description: 'An automation drawn as a top-down flow you build in place – a + on every line adds a step, If / else forks into named paths, and a test run sends a light down the line.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 640, tablet: { height: 0 } },
} satisfies ComponentMeta
