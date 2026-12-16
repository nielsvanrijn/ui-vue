<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AgentFlameGraph from './AgentFlameGraph.vue'
import type { FlameNode } from './flame'

const CLAUDE = 'i-logos-claude-icon'
const OPENAI = 'i-simple-icons-openai'
const GEMINI = 'i-simple-icons-googlegemini'
const s = (x: number) => Math.round(x * 1000)

const agent = (id: string, name: string, mark: string, a: number, b: number, children: FlameNode[], model?: string): FlameNode =>
  ({ id, name, kind: 'agent', mark, model, start: s(a), end: s(b), children })
const llm = (id: string, model: string, icon: string, a: number, dur: number, tokens: number, cost: number, detail: string, children?: FlameNode[]): FlameNode =>
  ({ id, name: model, kind: 'llm', model, icon, start: s(a), end: s(a + dur), tokens, cost, detail, children })
const tool = (id: string, name: string, a: number, dur: number, extra?: Partial<FlameNode>): FlameNode => {
  const [svc] = name.split('.')
  const meta: Record<string, [string, string]> = {
    linear: ['Linear', 'i-logos-linear-icon'],
    notion: ['Notion', 'i-logos-notion-icon'],
    github: ['GitHub', 'i-simple-icons-github'],
    shell: ['Shell', 'shell'],
    slack: ['Slack', 'i-logos-slack-icon'],
  }
  const [toolName, icon] = meta[svc!] ?? ['Tool', 'i-lucide-wrench']
  return { id, name, kind: 'tool', tool: toolName, icon, start: s(a), end: s(a + dur), ...extra }
}

// The whole run – the demo plays its last stretch back against a clock
const FULL: FlameNode = agent('orchestrator', 'Orchestrator', '000111101', 0, 133.9, [
  llm('o-1', 'claude-opus-4.5', CLAUDE, 0.3, 3.9, 6200, 0.608, 'Split "Ship v2.4" into tasks', [
    tool('o-1a', 'linear.list_issues', 1.4, 1.2),
  ]),
  agent('planner', 'Planner', '000111111', 4.5, 21, [
    llm('p-1', 'claude-sonnet-4.5', CLAUDE, 4.8, 6.4, 14800, 0.212, 'Read the open issues for v2.4', [
      tool('p-1a', 'notion.fetch_page', 7, 1.6),
      tool('p-1b', 'linear.list_issues', 8.9, 1.4),
    ]),
    llm('p-2', 'claude-sonnet-4.5', CLAUDE, 11.6, 9, 11600, 0.168, 'Write the plan', [
      tool('p-2a', 'linear.update_issue', 17.6, 1.6),
    ]),
  ], 'claude-sonnet-4.5'),
  agent('researcher', 'Researcher', '111111101', 21.5, 52, [
    tool('r-1', 'github.search_code', 22, 3.5),
    llm('r-2', 'gpt-5', OPENAI, 25.8, 7.2, 18400, 0.292, 'Compare three reconnect strategies', [
      tool('r-2a', 'github.get_file', 29.5, 1.1),
      tool('r-2b', 'github.get_file', 30.9, 1.3),
    ]),
    agent('docs', 'Docs Scout', '010111111', 33.3, 45, [
      tool('d-1', 'notion.search', 33.6, 1.8),
      llm('d-2', 'gemini-2.5-pro', GEMINI, 35.7, 6.1, 40100, 0.576, 'Summarise the stream client docs', [
        tool('d-2a', 'notion.fetch_page', 37.2, 1.4),
        tool('d-2b', 'notion.fetch_page', 38.9, 1.4),
      ]),
      agent('links', 'Link Checker', '101010111', 42, 44.8, [
        llm('l-1', 'gpt-5-mini', OPENAI, 42.2, 2.4, 1800, 0.0054, 'Check the links in the docs', [
          tool('l-1a', 'github.get_file', 43, 1.2),
        ]),
      ], 'gpt-5-mini'),
    ], 'gemini-2.5-pro'),
    tool('r-3', 'github.get_file', 45.3, 1.9),
    llm('r-4', 'gpt-5-mini', OPENAI, 47.5, 4.1, 6100, 0.024, 'Hand the findings to the orchestrator'),
  ], 'gpt-5'),
  agent('coder', 'Coder', '101101010', 52.5, 123.5, [
    llm('c-1', 'claude-sonnet-4.5', CLAUDE, 53, 11, 30900, 0.584, 'Write the patch for 9 files', [
      tool('c-1a', 'github.get_file', 55, 1.4),
      tool('c-1b', 'github.search_code', 57, 2),
      tool('c-1c', 'github.update_file', 61, 2),
    ]),
    tool('c-2', 'github.create_branch', 64.2, 1.2),
    tool('c-3', 'shell.run', 65.6, 6.4, { detail: 'pnpm build' }),
    agent('tests', 'Test Runner', '101111010', 72.5, 112, [
      tool('t-1', 'shell.run', 73, 7, { status: 'failed', detail: 'pnpm test', error: '3 tests failed in stream.test.ts – timeout after 5000ms' }),
      agent('fixer', 'Fixer', '010101111', 80.3, 106, [
        agent('repro', 'Repro', '000111111', 80.5, 95, [
          llm('x-1', 'claude-haiku-4.5', CLAUDE, 80.7, 3.8, 2600, 0.012, 'Reproduce the timeout', [
            tool('x-1a', 'shell.run', 81.4, 2.8),
          ]),
          agent('bisect', 'Bisect', '101101111', 84.8, 94.8, [
            llm('b-1', 'claude-haiku-4.5', CLAUDE, 85, 3, 2100, 0.009, 'Pick the commits to test', [
              tool('b-1a', 'shell.run', 85.9, 1.8),
            ]),
            agent('shard-1', 'Shard 1', '010111101', 88.3, 91.4, [
              llm('s1-1', 'claude-haiku-4.5', CLAUDE, 88.4, 2.8, 1400, 0.0052, 'Test the first half', [
                tool('s1-1a', 'shell.run', 89, 2),
              ]),
            ], 'claude-haiku-4.5'),
            agent('shard-2', 'Shard 2', '000101111', 91.6, 94.6, [
              llm('s2-1', 'claude-haiku-4.5', CLAUDE, 91.7, 2.7, 1400, 0.0051, 'Test the second half', [
                tool('s2-1a', 'shell.run', 92.3, 1.9),
              ]),
            ], 'claude-haiku-4.5'),
          ], 'claude-haiku-4.5'),
        ], 'claude-haiku-4.5'),
        llm('x-2', 'claude-sonnet-4.5', CLAUDE, 95.3, 6.7, 8200, 0.109, 'Patch the reconnect timer', [
          tool('x-2a', 'github.get_file', 96.4, 1.2),
          tool('x-2b', 'github.update_file', 100, 1.6),
        ]),
        tool('x-3', 'shell.run', 102.3, 3.5, { detail: 'pnpm test stream' }),
      ], 'claude-sonnet-4.5'),
      tool('t-2', 'shell.run', 106.3, 5.5, { detail: 'pnpm test' }),
    ], 'claude-haiku-4.5'),
    agent('linter', 'Linter', '111111111', 112.2, 117.6, [
      tool('li-1', 'shell.run', 112.4, 2.6, { detail: 'pnpm lint' }),
      llm('li-2', 'claude-haiku-4.5', CLAUDE, 115.2, 2.2, 4100, 0.011, 'Fix the lint warnings'),
    ], 'claude-haiku-4.5'),
    llm('c-4', 'claude-sonnet-4.5', CLAUDE, 117.8, 4, 19700, 0.474, 'Write the pull request', [
      tool('c-4a', 'github.get_file', 118.4, 1.2),
    ]),
    tool('c-5', 'github.create_pr', 122, 1.3),
  ], 'claude-sonnet-4.5'),
  agent('writer', 'Writer', '111000111', 124, 133.8, [
    llm('w-1', 'gemini-2.5-flash', GEMINI, 124.3, 3.7, 9800, 0.022, 'Draft the changelog', [
      tool('w-1a', 'notion.fetch_page', 125.2, 1.2),
    ]),
    agent('notes', 'Release Notes', '010111111', 128.2, 131.4, [
      llm('n-1', 'gemini-2.5-flash', GEMINI, 128.4, 2.8, 3200, 0.0048, 'Write the release notes', [
        tool('n-1a', 'notion.update_page', 129.8, 1.2),
      ]),
    ], 'gemini-2.5-flash'),
    tool('w-2', 'slack.post_message', 131.6, 2),
  ], 'gemini-2.5-flash'),
], 'claude-opus-4.5')

const START = s(92)
const END = FULL.end!
const clock = ref(START)
const retried = ref(new Set<string>())

// Everything the run has reached by the clock; what is still open has no end yet
function upTo(n: FlameNode, t: number): FlameNode | null {
  if (n.start > t) return null
  const children = n.children?.map(c => upTo(c, t)).filter((c): c is FlameNode => !!c)
  const open = (n.end ?? Infinity) > t
  const fixed = retried.value.has(n.id)
  const part = open && n.end ? (t - n.start) / (n.end - n.start) : 1
  return {
    ...n,
    children,
    end: open ? undefined : n.end,
    status: fixed ? 'done' : open ? 'running' : n.status,
    error: fixed ? undefined : n.error,
    tokens: n.tokens && Math.round(n.tokens * part),
    cost: n.cost && n.cost * part,
  }
}
const root = computed(() => upTo(FULL, clock.value)!)

// The clock runs a little faster than real time, holds the finished run, then plays again
let timer: ReturnType<typeof setInterval> | undefined
let hold = 0
onMounted(() => {
  timer = setInterval(() => {
    if (clock.value < END) {
      clock.value = Math.min(END, clock.value + 125)
      return
    }
    if (++hold > 59) {
      hold = 0
      retried.value = new Set()
      clock.value = START
    }
  }, 100)
})
onBeforeUnmount(() => clearInterval(timer))

function retry(block: FlameNode) {
  retried.value = new Set([...retried.value, block.id])
}
</script>

<template>
  <div class="mx-auto max-w-[756px]">
    <AgentFlameGraph title="Ship v2.4" :root="root" :now="clock" @retry="retry">
      <template #icon="{ node }">
        <span v-if="node.icon === 'shell'" class="grid size-3 shrink-0 place-items-center">
          <span class="grid h-2 w-[9.5px] place-items-center rounded-[1.75px] bg-[#3a3a3c] text-white">
            <UIcon name="i-lucide-terminal" class="size-[7px]" />
          </span>
        </span>
        <UIcon v-else :name="node.icon ?? 'i-lucide-wrench'" class="size-3 shrink-0" :class="node.icon === GEMINI ? 'text-[#1c6dff]' : node.icon === OPENAI ? 'text-highlighted' : ''" />
      </template>
    </AgentFlameGraph>
  </div>
</template>
