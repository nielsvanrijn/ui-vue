<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import ToolCallsNetwork from './ToolCallsNetwork.vue'
import type { NetworkAgent, NetworkCall } from './tool-calls-network'

const agents: NetworkAgent[] = [
  { id: 'planner', name: 'Planner' },
  { id: 'researcher', name: 'Researcher' },
  { id: 'coder', name: 'Coder' },
  { id: 'tests', name: 'Test Runner' },
  { id: 'writer', name: 'Writer' },
]

const ICONS: Record<string, string> = {
  'claude': 'i-logos-claude-icon',
  'gemini': 'i-simple-icons-googlegemini',
  'gpt': 'i-simple-icons-openai',
  'notion': 'i-simple-icons-notion',
  'github': 'i-simple-icons-github',
  'browser': 'i-lucide-globe',
  'shell': 'i-lucide-square-terminal',
  'linear': 'i-simple-icons-linear',
  'slack': 'i-logos-slack-icon',
}

// [start s, name, detail, agent, size (K tokens or bytes), duration s, code?]
type Row = [number, string, string, string, number, number, (number | string)?]
const RUN: Row[] = [
  [0, 'claude-opus-5.5', 'plan the release', 'planner', 6.1, 7.4],
  [7.6, 'notion.fetch_page', 'Release checklist', 'planner', 24_800, 1.1],
  [8.9, 'claude-opus-5.5', 'split into tasks', 'planner', 7.4, 5.2],
  [14.3, 'gemini-3-pro', 'find the rounding bug', 'researcher', 4.4, 4.6],
  [19.1, 'github.search_code', 'round( in billing/', 'researcher', 18_400, 1.3],
  [19.2, 'github.search_code', 'toFixed( in billing/', 'researcher', 9_600, 1.1],
  [19.3, 'github.search_code', 'taxRate in billing/', 'researcher', 31_200, 1.6],
  [21.0, 'notion.fetch_page', 'Billing rules', 'researcher', 142_000, 1.8],
  [21.2, 'browser.open', 'stripe.com/docs/currencies', 'researcher', 486_000, 3.4],
  [25.0, 'gemini-3-pro', 'summarize the findings', 'researcher', 13.9, 6.1],
  [31.6, 'gpt-5.5-codex', 'read billing/totals.ts', 'coder', 10, 5.4],
  [37.2, 'shell.run', 'git checkout -b fix/rounding', 'coder', 312, 0.6],
  [37.9, 'github.search_code', 'callers of lineTotal', 'coder', 12_100, 1.2],
  [39.4, 'gpt-5.5-codex', 'write the fix', 'coder', 16.3, 12],
  [51.4, 'shell.run', 'apply patch – 5 files', 'coder', 1_800, 0.9],
  [52.6, 'shell.run', 'npm test -- billing', 'tests', 64_200, 9.8, 'exit 1'],
  [62.6, 'gpt-5.5-mini', 'read the failures', 'tests', 8.16, 3.1],
  [66.0, 'gpt-5.5-codex', 'fix half-to-even', 'coder', 10.76, 6.4],
  [72.6, 'shell.run', 'apply patch – 1 file', 'coder', 420, 0.5],
  [73.4, 'shell.run', 'npm test -- billing', 'tests', 61_800, 8.9],
  [82.6, 'browser.open', 'staging.acme.dev/invoices', 'tests', 1_200, 1.4, 401],
  [84.2, 'gpt-5.5-mini', 'skip the visual check', 'tests', 3.4, 2.2],
  [86.6, 'github.create_pull_request', '#482 Round once per invoice', 'coder', 24_100, 2.6, 201],
  [89.4, 'claude-sonnet-5.5', 'draft the changelog', 'writer', 8.7, 7.6],
  [89.6, 'notion.fetch_page', 'Changelog template', 'writer', 8_200, 0.9],
  [89.6, 'github.search_code', 'merged since v2.3', 'writer', 14_600, 1.4],
  [89.8, 'claude-opus-5.5', 'review PR #482', 'planner', 18.8, 9.6],
  [92.0, 'gemini-3-pro', 'check the edge cases', 'researcher', 9.8, 5.8],
  [97.4, 'claude-sonnet-5.5', 'write the help article', 'writer', 12, 10],
  [98.0, 'browser.open', 'en.wikipedia.org/wiki/Rounding', 'researcher', 312_000, 2.1],
  [99.6, 'github.search_code', 'tests touching tax', 'planner', 7_900, 1.0],
  [101.0, 'linear.create_issue', 'BIL-519 Backfill rounded totals', 'planner', 2_100, 0.9, 201],
  [101.2, 'linear.create_issue', 'BIL-520 Staging login for bots', 'planner', 2_000, 0.8, 201],
  [101.6, 'gpt-5.5-codex', 'address the review', 'coder', 11.4, 7.2],
  [107.8, 'notion.fetch_page', 'Help center – Invoices', 'writer', 56_000, 1.3],
  [109.0, 'shell.run', 'git push', 'coder', 640, 1.6],
  [109.4, 'claude-sonnet-5.5', 'tighten the copy', 'writer', 6.4, 4.8],
  [110.8, 'shell.run', 'npm test -- billing', 'tests', 62_400, 8.4],
  [111.9, 'slack.post_message', '#releases – draft', 'writer', 1_200, 0.7],
  [119.4, 'claude-opus-5.5', 'go / no-go', 'planner', 12.5, 6.2],
  [119.6, 'shell.run', 'npm run build', 'coder', 9_400, 7.8],
  [120.0, 'gemini-3-pro', 'final check', 'researcher', 6.8, 4.4],
  [125.8, 'slack.post_message', '#releases – Ship v2.4', 'planner', 1_400, 0.8],
  [126.0, 'linear.create_issue', 'BIL-521 Watch rounding', 'planner', 2_100, 0.7, 201],
  [126.0, 'claude-sonnet-5.5', 'summary for the team', 'writer', 5.6, 5.6],
  [126.4, 'slack.post_message', '#support – heads-up', 'writer', 1_300, 0.9],
  [127.2, 'shell.run', 'smoke test', 'tests', 12_600, 4.1],
  [128.4, 'claude-opus-5.5', 'wrap up', 'planner', 10, 5.6],
]

// Per LLM call, in run order: [queued ms, wait for the first token ms, output tokens]
const LLM_PHASES: [number, number, number][] = [
  [120, 1400, 1900], [80, 900, 1200], [400, 1100, 620], [80, 1300, 1500], [300, 800, 940],
  [80, 1000, 4100], [80, 500, 410], [80, 900, 1600], [80, 400, 180], [80, 1200, 1320],
  [80, 2100, 2000], [80, 900, 960], [80, 900, 2800], [80, 900, 1200], [80, 900, 820],
  [80, 1600, 940], [80, 900, 380], [80, 900, 760], [80, 800, 620],
]

const ERRORS: Record<string, string> = {
  'exit 1': '3 tests failed – lineTotal rounds half up, the spec wants half to even.',
  '401': 'The staging login expired – the bot has no session for staging.acme.dev.',
}

function toolRequest(name: string, detail: string): unknown {
  if (name === 'github.search_code') {
    const q = detail.replace(/ in billing\/$/, ' path:billing/')
    return { q, repo: 'acme/billing', per_page: 30 }
  }
  if (name === 'notion.fetch_page') return { page: detail, format: 'markdown' }
  if (name === 'browser.open') return { url: `https://${detail}`, wait_for: 'networkidle' }
  if (name === 'shell.run') return { cmd: detail.startsWith('apply patch') ? 'git apply fix.patch' : detail, cwd: '/workspace/billing', timeout_ms: 120000 }
  if (name === 'linear.create_issue') return { team: 'BIL', title: detail.replace(/^BIL-\d+ /, ''), priority: 2 }
  if (name === 'slack.post_message') {
    const [channel, text] = detail.split(' – ')
    return { channel, text }
  }
  if (name === 'github.create_pull_request') return { repo: 'acme/billing', head: 'fix/rounding', base: 'main', title: detail.replace(/^#\d+ /, '') }
  return { input: detail }
}

function toolResponse(name: string, detail: string, code?: number | string): unknown {
  if (name === 'github.search_code') return { total_count: 7, items: [{ path: 'billing/totals.ts', line: 42 }, { path: 'billing/tax.ts', line: 18 }] }
  if (name === 'notion.fetch_page') return { title: detail, last_edited: '2026-12-11', blocks: 64 }
  if (name === 'browser.open') return code === 401 ? { status: 401, url: `https://${detail}`, title: 'Sign in' } : { status: 200, title: detail.split('/').pop(), text_length: 18452 }
  if (name === 'shell.run') {
    if (code === 'exit 1') return { exit_code: 1, stdout: 'Tests: 3 failed, 41 passed, 44 total', stderr: 'expected 10.12, received 10.13' }
    if (detail.startsWith('npm test')) return { exit_code: 0, stdout: 'Tests: 44 passed, 44 total' }
    return { exit_code: 0, stdout: '' }
  }
  if (name === 'linear.create_issue') return { id: detail.split(' ')[0], url: `https://linear.app/acme/issue/${detail.split(' ')[0]}` }
  if (name === 'slack.post_message') return { ok: true, ts: '1765811234.002100' }
  if (name === 'github.create_pull_request') return { number: 482, state: 'open', url: 'https://github.com/acme/billing/pull/482' }
  return { ok: true }
}

function iconFor(name: string) {
  const key = Object.keys(ICONS).find(k => name.startsWith(k))
  return key ? ICONS[key] : undefined
}

let llmIndex = 0
const FULL: NetworkCall[] = RUN.map(([s, name, detail, agent, size, dur, code], i) => {
  const llm = /^(claude|gemini|gpt)/.test(name)
  const start = Math.round(s * 1000)
  const total = Math.round(dur * 1000)
  const [queued, waiting, out] = llm ? LLM_PHASES[llmIndex++]! : [50, 0, 0]
  const failed = typeof code === 'string' ? code.startsWith('exit') && code !== 'exit 0' : (code ?? 200) >= 400
  const tokens = Math.round(size * 1000)
  const tokensIn = tokens - out
  const call: NetworkCall = {
    id: `c${i + 1}`,
    name,
    detail,
    kind: llm ? 'llm' : 'tool',
    status: failed ? 'failed' : 'done',
    agent,
    start,
    end: start + total,
    phases: llm ? { queued, waiting } : { queued },
    code: code ?? 200,
    icon: iconFor(name),
  }
  if (llm) {
    call.tokensIn = tokensIn
    call.tokensOut = tokens - tokensIn
    call.request = { model: name, max_tokens: 4096, messages: [{ role: 'user', content: `${detail[0]!.toUpperCase()}${detail.slice(1)}.` }] }
    call.response = { stop_reason: 'end_turn', usage: { input_tokens: tokensIn, output_tokens: tokens - tokensIn } }
  }
  else {
    call.bytes = Math.round(size)
    call.request = toolRequest(name, detail)
    call.response = toolResponse(name, detail, code)
  }
  if (failed) call.error = ERRORS[String(code)]
  if (name === 'claude-sonnet-5.5' && detail === 'draft the changelog') {
    call.retries = [{ start: start - 2420, duration: 320, code: 429, error: 'Too Many Requests – retry after 2s' }]
  }
  return call
})

const START = 58_000
const SPEED = 1.5
const END = Math.max(...FULL.map(c => c.end!))
const now = ref(START)
const host = ref<HTMLElement>()
useTicker(host, dt => (now.value = Math.min(END, now.value + dt * SPEED)), { active: () => now.value < END, fps: 20 })

// The list is only new when a call starts, moves on or ends, or some more tokens came in
const tokensAt = (c: NetworkCall, t: number) => {
  // output tokens stream in after the first token, bytes arrive at the end
  const from = c.start + (c.phases?.queued ?? 0) + (c.phases?.waiting ?? 0)
  return Math.round(((c.tokensOut ?? 0) * Math.max(0, (t - from) / (c.end! - from))) / 50) * 50
}
const stage = computed(() => FULL.filter(c => c.start <= now.value).map(c => (
  c.end! <= now.value ? '' : now.value < c.start + (c.phases?.queued ?? 0) ? 'q' : tokensAt(c, now.value)
)).join())
const callsAt = (at: number) => FULL
  .filter(c => c.start <= at)
  .map((c) => {
    if (c.end! <= at) return c
    const { end: _end, response: _res, error: _err, code: _code, ...rest } = c
    const queued = at < c.start + (c.phases?.queued ?? 0)
    return {
      ...rest,
      status: queued ? 'queued' as const : 'running' as const,
      tokensIn: queued ? undefined : c.tokensIn,
      tokensOut: c.tokensOut == null || queued ? undefined : tokensAt(c, at),
      bytes: undefined,
    }
  })
const calls = shallowRef(callsAt(START))
watch(stage, () => (calls.value = callsAt(now.value)))

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) now.value = END
})
</script>

<template>
  <div ref="host" class="w-full max-w-[756px]">
    <ToolCallsNetwork title="Ship v2.4 – tool calls" :calls="calls" :agents="agents" :now="now" :live="now < END">
      <template #icon="{ call, size }">
        <span v-if="call.name.startsWith('shell')" class="flex items-center justify-center rounded-[2px] bg-[#3a3a3c] text-white" :style="{ width: `${size * 0.8}px`, height: `${size * 0.66}px` }">
          <UIcon name="i-lucide-terminal" :style="{ width: `${size * 0.6}px`, height: `${size * 0.6}px` }" />
        </span>
        <UIcon
          v-else-if="call.icon"
          :name="call.icon"
          :class="{ 'text-[#0a84ff]': call.name.startsWith('browser'), 'text-[#5e6ad2]': call.name.startsWith('linear'), 'text-[#266dff]': call.name.startsWith('gemini') }"
          :style="{ width: `${size}px`, height: `${size}px` }"
        />
      </template>
    </ToolCallsNetwork>
  </div>
</template>
