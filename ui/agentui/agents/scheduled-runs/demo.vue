<script setup lang="ts">
import ScheduledRuns, { type ScheduledAgent } from './ScheduledRuns.vue'
import type { ScheduledTask } from './scheduled-runs'

const CLAUDE = 'Claude Code'
const CODEX = 'Codex'
const GEMINI = 'Gemini CLI'

const agents: ScheduledAgent[] = [
  { name: CLAUDE, logo: 'i-logos-claude-icon' },
  { name: CODEX, logo: 'i-simple-icons-openai' },
  { name: GEMINI, logo: 'i-simple-icons-googlegemini', logoColor: 'linear-gradient(to top right, #1c7dff, #1c69ff 52%, #b04dff)' },
]

const github = 'i-simple-icons-github'
const notion = 'i-simple-icons-notion'
const linear = 'i-simple-icons-linear'
const files = (n: number) => ({ icon: 'i-lucide-file', value: n, label: 'files changed' })
const prs = (n: number) => ({ icon: 'i-lucide-git-pull-request', value: n, label: n === 1 ? 'pull request' : 'pull requests' })

const tasks: ScheduledTask[] = [
  { id: 'react', title: 'Upgrade to React 19', agent: CLAUDE, detail: 'Bump every package and fix the breaking changes across the app', usage: 30, logo: github, stats: [files(48), prs(1)], at: { day: 0, session: 0 } },
  { id: 'triage', title: 'Triage 120 open issues', agent: CODEX, detail: 'Label, size and route every issue older than 30 days', usage: 25, logo: linear, logoColor: '#5E6AD2', stats: [{ icon: 'i-lucide-circle-dot', value: 120, label: 'issues' }], at: { day: 1, session: 0 } },
  { id: 'release', title: 'Ship the v3.0 release', agent: CLAUDE, detail: 'Changelog, migration guide, tags and the npm publish', usage: 60, logo: github, stats: [prs(14), files(22)], at: { day: 2, session: 0 } },
  { id: 'metrics', title: 'Q4 metrics report', agent: CLAUDE, detail: 'Signups, activation and churn with a one-page summary for the board', usage: 40, logo: 'i-simple-icons-googledrive', logoColor: '#1FA463', stats: [{ icon: 'i-lucide-file', value: 6, label: 'sheets' }, { icon: 'i-lucide-message-square', value: 3, label: 'comments' }], at: { day: 0, session: 1 } },
  { id: 'search', title: 'Rebuild help center search', agent: GEMINI, detail: 'Index 340 articles and tune ranking on the top 50 queries', usage: 20, logo: notion, stats: [{ icon: 'i-lucide-file', value: 340, label: 'articles' }, { icon: 'i-lucide-link', value: 50, label: 'queries' }], at: { day: 1, session: 2 } },
  { id: 'oauth', title: 'Migrate auth to OAuth 2.1', agent: CLAUDE, detail: 'Move every login to PKCE and keep the old tokens working', usage: 140, logo: github, stats: [files(63), { icon: 'i-lucide-circle-check', value: 210, label: 'tests' }] },
  { id: 'api', title: 'Public API reference', agent: CODEX, detail: 'Every endpoint with a curl and an SDK example', usage: 45, logo: notion, stats: [{ icon: 'i-lucide-file', value: 38, label: 'pages' }, { icon: 'i-lucide-link', value: 52, label: 'endpoints' }] },
  { id: 'flaky', title: 'Fix the flaky checkout suite', agent: CLAUDE, detail: 'Find why 12 tests fail one run in twenty and fix them', usage: 35, logo: github, stats: [{ icon: 'i-lucide-circle-dot', value: 12, label: 'flaky tests' }, prs(1)] },
  { id: 'themes', title: 'Support themes for October', agent: GEMINI, detail: 'Cluster 480 tickets into themes, with quotes for each', usage: 25, logo: 'i-logos-slack-icon', stats: [{ icon: 'i-lucide-message-square', value: 480, label: 'tickets' }] },
  { id: 'billing', title: 'Split billing into a service', agent: CLAUDE, detail: 'Move invoices, usage and webhooks out of the monolith', usage: 90, logo: linear, logoColor: '#5E6AD2', stats: [files(112), prs(3)] },
  { id: 'changelog', title: 'November changelog', agent: GEMINI, detail: 'Everything merged since November 1, grouped for skimmers', usage: 20, logo: notion, stats: [prs(46)] },
]

const days = [{ name: 'Tue', date: '27' }, { name: 'Wed', date: '28' }, { name: 'Thu', date: '29' }]
</script>

<template>
  <div class="mx-auto w-full max-w-[804px] py-6">
    <ScheduledRuns
      :tasks="tasks"
      :agents="agents"
      :days="days"
      :sessions="['07:00', '12:00', '17:00']"
      :now="{ day: 0, session: 1 }"
      note="5-hour sessions"
      :auto-run="1200"
      loop
    />
  </div>
</template>
