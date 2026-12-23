<script setup lang="ts">
import CriticalPath from './CriticalPath.vue'
import type { CriticalLane, CriticalSpan } from './critical'

const CLAUDE = { logo: 'i-logos-claude-icon' }
const GEMINI = { logo: 'i-simple-icons-googlegemini', logoClass: 'text-[#3b7cf6]' }
const OPENAI = { logo: 'i-simple-icons-openai', logoClass: 'text-(--cpt-t2)' }
const p = (s: string) => [...s].map(c => (c === '#' ? 1 : 0))

const lanes: CriticalLane[] = [
  { id: 'planner', name: 'Planner', model: 'Opus 5.5', ...CLAUDE, color: 'var(--cpt-planner)', pattern: p('...######') },
  { id: 'researcher', name: 'Researcher', model: 'Gemini 3.8 Pro', ...GEMINI, color: 'rgba(166, 81, 240, 0.85)', pattern: p('#######.#') },
  { id: 'coder', name: 'Coder', model: 'Sonnet 5', ...CLAUDE, color: 'rgba(20, 160, 150, 0.85)', pattern: p('#.##.#.#.') },
  { id: 'linter', name: 'Linter', model: 'GPT-5 mini', ...OPENAI, color: 'rgba(238, 62, 158, 0.8)', pattern: p('#########') },
  { id: 'tests', name: 'Test Runner', model: 'GPT-5 mini', ...OPENAI, color: 'rgba(222, 135, 20, 0.88)', pattern: p('#.####.#.') },
  { id: 'writer', name: 'Writer', model: 'GPT-5', ...OPENAI, color: 'rgba(94, 106, 210, 0.85)', pattern: p('###...###') },
  { id: 'translator', name: 'Translator', model: 'Gemini 3.8 Flash', ...GEMINI, color: 'rgba(95, 190, 120, 0.9)', pattern: p('.#.#.##.#') },
  { id: 'shots', name: 'Screenshot Bot', model: 'Sonnet 5', ...CLAUDE, color: 'rgba(166, 81, 240, 0.85)', pattern: p('#.#.#.###') },
  { id: 'reviewer', name: 'Reviewer', model: 'Opus 5.5', ...CLAUDE, color: 'rgba(20, 160, 150, 0.85)', pattern: p('#.#.#.#.#') },
]

const TERMINAL = { logo: 'i-lucide-terminal', logoClass: 'size-[7px]! text-white', logoBg: 'rgb(0 0 0 / 0.85)' }
const NOTION = { logo: 'i-simple-icons-notion', logoClass: 'text-(--cpt-t2)' }

const spans: CriticalSpan[] = [
  { id: 'plan', name: 'plan', lane: 'planner', kind: 'llm', start: 0, duration: 9100, detail: 'Split "Ship v2.4" into a fix, a changelog and screenshots' },
  { id: 'issues', name: 'read issues', lane: 'planner', kind: 'tool', logo: 'i-simple-icons-linear', logoClass: 'text-[#5e6ad2]', start: 9900, duration: 4800, deps: ['plan'], detail: 'Linear · 14 open issues for v2.4' },
  { id: 'search', name: 'search_code', lane: 'researcher', kind: 'tool', logo: 'i-simple-icons-github', logoClass: 'text-(--cpt-t2)', start: 12300, duration: 11500, deps: ['plan'], detail: 'GitHub code search · 31 hits' },
  { id: 'notes', name: 'notes', lane: 'researcher', kind: 'tool', ...NOTION, start: 24300, duration: 5600, deps: ['plan'], detail: 'Notion · the bug\'s notes page' },
  { id: 'fix', name: 'write fix', lane: 'coder', kind: 'llm', start: 26900, duration: 34400, deps: ['search', 'issues'], detail: 'Patch for 6 files' },
  { id: 'fix2', name: 'tidy up', lane: 'coder', kind: 'llm', start: 62100, duration: 5900, deps: ['fix'] },
  { id: 'lint', name: 'lint', lane: 'linter', kind: 'tool', start: 64500, duration: 4300, deps: ['fix'] },
  { id: 'lint2', name: 'lint again', lane: 'linter', kind: 'tool', start: 69300, duration: 2900, deps: ['lint'] },
  { id: 'build', name: 'build', lane: 'tests', kind: 'tool', ...TERMINAL, start: 64800, duration: 6400, deps: ['fix'] },
  { id: 'run', name: 'run tests', lane: 'tests', kind: 'tool', ...TERMINAL, start: 71700, duration: 24800, deps: ['fix'], detail: '412 tests, all green' },
  { id: 'fetch', name: 'release notes', lane: 'writer', kind: 'tool', ...NOTION, start: 12300, duration: 6700, deps: ['plan'], detail: 'Notion · last release\'s notes' },
  { id: 'draft', name: 'draft changelog', lane: 'writer', kind: 'llm', start: 20000, duration: 28600, deps: ['fetch', 'issues'], detail: 'Changelog for v2.4, 9 entries' },
  { id: 'polish', name: 'polish', lane: 'writer', kind: 'llm', start: 49300, duration: 9300, deps: ['draft'] },
  { id: 'translate', name: 'translate', lane: 'translator', kind: 'llm', start: 51700, duration: 22000, deps: ['draft'], detail: 'Changelog into German, French and Japanese' },
  { id: 'screens', name: 'screenshots', lane: 'shots', kind: 'tool', logo: 'i-lucide-globe', logoClass: 'text-[#0a84ff]', start: 76800, duration: 21300, deps: ['translate', 'fix'], detail: '12 screenshots in 4 languages' },
  { id: 'review', name: 'review', lane: 'reviewer', kind: 'llm', start: 101300, duration: 18400, deps: ['screens', 'run', 'lint2'], detail: 'Reads the diff, changelog and screenshots' },
  { id: 'approve', name: 'approve', lane: 'reviewer', kind: 'tool', start: 120300, duration: 3200, deps: ['review'] },
  { id: 'tag', name: 'tag release', lane: 'reviewer', kind: 'tool', start: 124000, duration: 2200, deps: ['approve'] },
]
</script>

<template>
  <div class="cpt-demo mx-auto w-full max-w-[756px] py-8">
    <CriticalPath title="Ship v2.4" :lanes="lanes" :spans="spans" hint="Try it: drag the end of translate to the left" />
  </div>
</template>

<style>
/* The original darkens the Planner blue in light mode */
.cpt-demo { --cpt-planner: rgba(21, 109, 228, 0.85); }
.dark .cpt-demo { --cpt-planner: rgba(77, 141, 255, 0.85); }
</style>
