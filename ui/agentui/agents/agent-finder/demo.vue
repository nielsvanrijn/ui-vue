<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentFinder from './AgentFinder.vue'
import type { FinderAgent } from './finder'

const CLAUDE = 'i-logos-claude-icon'
const OPENAI = 'i-simple-icons-openai'
const GITHUB = 'i-simple-icons-github'
const LINEAR = 'i-logos-linear-icon'
const NOTION = 'i-simple-icons-notion'
const SHELL = 'i-lucide-square-terminal'
const WEB = 'i-lucide-globe'

function build(planner: number, coder: number): FinderAgent[] {
  return [
    {
      id: 'planner', name: 'Planner', status: 'running', progress: planner, model: 'Claude Opus 5.5', logo: CLAUDE,
      task: 'Ship v2.4 – the invoice rounding fix, its changelog and the help article.', tokens: 48_834, cost: 1.42, updated: 'Now',
      children: [
        {
          id: 'researcher', name: 'Researcher', status: 'done', model: 'Claude Sonnet 5.5', logo: CLAUDE, task: 'Find where invoice totals get rounded.', tokens: 18_240, cost: 0.31, updated: 'Today, 09:06',
          files: [
            { id: 'search', name: 'search_code.json', logo: GITHUB, tool: 'github.search_code', size: '18 KB', duration: '1.2 s', updated: 'Today, 09:04', detail: '14 places that round money in billing/.', request: '{ "q": "round( path:billing/" }', response: '{\n  "total_count": 14,\n  "items": [\n    { "path": "billing/invoice.ts", "line": 88 },\n    { "path": "billing/tax.ts", "line": 31 }\n  ]\n}' },
            { id: 'blame', name: 'git-blame.log', logo: SHELL, tool: 'shell.run', size: '4 KB', duration: '0.8 s', updated: 'Today, 09:05', detail: 'Who last touched the rounding.', request: 'git blame -L 80,96 billing/invoice.ts', response: 'a91c2e3 (Mara 2026-10-02) const total = round(sum, 2)\n…' },
          ],
        },
        {
          id: 'spec', name: 'Spec Writer', status: 'done', model: 'Claude Sonnet 5.5', logo: CLAUDE, task: 'Write the fix as a short spec.', tokens: 9120, cost: 0.14, updated: 'Today, 09:12',
          files: [
            { id: 'spec-md', name: 'rounding-spec.md', logo: NOTION, tool: 'notion.create_page', size: '9 KB', duration: '1.9 s', updated: 'Today, 09:11', detail: 'Round once, at the end, half-even.', request: '{ "title": "Invoice rounding" }', response: '{ "id": "pg_81a", "url": "notion.so/pg_81a" }' },
          ],
        },
      ],
      files: [
        { id: 'plan', name: 'Release plan.pdf', logo: NOTION, tool: 'notion.create_page', size: '212 KB', duration: '2.1 s', updated: 'Today, 08:58', detail: 'Three steps: fix, changelog, help article.', request: '{ "title": "Release plan v2.4" }', response: '{ "id": "pg_77c", "pages": 3 }' },
        { id: 'issue', name: 'BIL-482.json', logo: LINEAR, tool: 'linear.get_issue', size: '6 KB', duration: '0.4 s', updated: 'Today, 08:53', detail: 'Invoice totals off by 1¢ when a line has three decimals.', request: '{ "id": "BIL-482" }', response: '{\n  "title": "Invoice total off by 1¢",\n  "priority": "High",\n  "reports": 3,\n  "label": "billing"\n}' },
      ],
    },
    {
      id: 'coder', name: 'Coder', status: 'running', progress: coder, model: 'GPT-6 Sol', logo: OPENAI, task: 'Fix the rounding in billing/invoice.ts and add tests.', tokens: 61_002, cost: 0.88, updated: 'Now',
      children: [
        {
          id: 'tester', name: 'Tester', status: 'failed', model: 'GPT-6 Mini', logo: OPENAI, task: 'Run the billing tests.', tokens: 7310, cost: 0.04, updated: 'Today, 10:31',
          files: [
            { id: 'login-log', name: 'staging-login.log', logo: SHELL, tool: 'shell.run', size: '31 KB', duration: '12.4 s', updated: 'Today, 10:30', failed: true, detail: 'Staging login timed out before the tests ran.', request: 'pnpm test --filter billing', response: 'Error: login to staging timed out after 10000ms\n    at auth.ts:42' },
          ],
        },
      ],
      files: [
        { id: 'pr', name: 'pull-request.json', logo: GITHUB, tool: 'github.create_pr', size: '3 KB', duration: '0.9 s', updated: 'Today, 10:12', detail: 'Draft PR #1284.', request: '{ "title": "Round invoice totals once" }', response: '{ "number": 1284, "draft": true }' },
        { id: 'diff', name: 'invoice.diff', logo: GITHUB, tool: 'github.get_diff', size: '2 KB', duration: '0.3 s', updated: 'Today, 10:13', request: '{ "pr": 1284 }', response: '- const total = round(sum, 2)\n+ const total = roundHalfEven(sum, 2)' },
      ],
    },
    {
      id: 'writer', name: 'Writer', status: 'waiting', model: 'Claude Sonnet 5.5', logo: CLAUDE, task: 'Write the changelog entry.', tokens: 12_410, cost: 0.19, updated: 'Today, 10:02',
      children: [{ id: 'editor', name: 'Editor', status: 'waiting', model: 'Claude Haiku 5', logo: CLAUDE, task: 'Tighten the wording.', tokens: 2040, cost: 0.01 }],
      files: [{ id: 'cl', name: 'changelog.md', logo: GITHUB, tool: 'github.get_file', size: '11 KB', duration: '0.5 s', updated: 'Today, 10:01', request: '{ "path": "CHANGELOG.md" }', response: '## 2.3.4\n- Faster exports\n…' }],
    },
    {
      id: 'reviewer', name: 'Reviewer', status: 'waiting', model: 'GPT-6 Sol', logo: OPENAI, task: 'Review the fix once the tests pass.', tokens: 3880, cost: 0.06, updated: 'Today, 10:20',
      files: [{ id: 'checks', name: 'checks.json', logo: GITHUB, tool: 'github.list_checks', size: '5 KB', duration: '0.6 s', updated: 'Today, 10:19', request: '{ "pr": 1284 }', response: '{ "pending": 2, "passed": 9 }' }],
    },
    {
      id: 'release', name: 'Release', status: 'idle', model: 'Claude Haiku 5', logo: CLAUDE, task: 'Tag v2.4 and post the notes.', tokens: 0,
      children: [{ id: 'notes', name: 'Notes', status: 'idle', model: 'Claude Haiku 5', logo: CLAUDE, task: 'Post the release notes.', tokens: 0 }],
    },
    {
      id: 'support', name: 'Support Agent', status: 'done', model: 'Claude Sonnet 5.5', logo: CLAUDE, task: 'Update the help article on invoices.', tokens: 18_640, cost: 0.27, updated: 'Today, 09:40',
      children: [
        { id: 'kb', name: 'KB Search', status: 'done', model: 'Claude Haiku 5', logo: CLAUDE, task: 'Find the article.', tokens: 2100, cost: 0.01, files: [{ id: 'kb-hit', name: 'help-search.json', logo: WEB, tool: 'web.search', size: '7 KB', duration: '0.7 s', request: '{ "q": "invoice rounding" }', response: '{ "hits": 3 }' }] },
        { id: 'kb-edit', name: 'Article Editor', status: 'done', model: 'Claude Sonnet 5.5', logo: CLAUDE, task: 'Rewrite the rounding section.', tokens: 5300, cost: 0.08 },
      ],
      files: [{ id: 'article', name: 'invoices-help.md', logo: NOTION, tool: 'notion.update_page', size: '14 KB', duration: '1.4 s', updated: 'Today, 09:39', request: '{ "page": "pg_12" }', response: '{ "ok": true }' }],
    },
  ]
}

const planner = ref(0.42)
const coder = ref(0.55)
const agents = ref<FinderAgent[]>(build(planner.value, coder.value))
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    planner.value = planner.value >= 0.95 ? 0.3 : planner.value + 0.01
    coder.value = coder.value >= 0.95 ? 0.4 : coder.value + 0.015
    agents.value = build(planner.value, coder.value)
  }, 1200)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="mx-auto max-w-[820px]">
    <AgentFinder title="Launch v2.4" subtitle="Started today, 08:52 · running for 1 h 48 min" :agents="agents">
      <template #logo="{ logo }">
        <UIcon :name="logo" class="size-3.5 shrink-0" />
      </template>
    </AgentFinder>
  </div>
</template>
