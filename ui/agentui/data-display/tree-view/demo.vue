<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import TreeView from './TreeView.vue'
import type { TreeNode } from './TreeView.vue'

const F = { icon: 'i-lucide-folder', openIcon: 'i-lucide-folder-open' }
const items: TreeNode[] = [
  { id: 'prompts', label: 'prompts', meta: '3', ...F, children: [
    { id: 'prompts/system', label: 'system.md', icon: 'i-lucide-file-text', meta: '2 KB' },
    { id: 'prompts/planner', label: 'planner.md', icon: 'i-lucide-file-text', meta: '1 KB' },
    { id: 'prompts/critic', label: 'critic.md', icon: 'i-lucide-file-text', meta: '1 KB' },
  ] },
  { id: 'runs', label: 'runs', ...F, children: [
    { id: 'run-418', label: 'run-418', meta: 'Today', ...F, children: [
      { id: 'run-418/report', label: 'report.md', icon: 'i-lucide-file-text', meta: '12 KB' },
      { id: 'run-418/sources', label: 'sources.csv', icon: 'i-lucide-file-spreadsheet', meta: '48 rows' },
      { id: 'run-418/charts', label: 'charts', ...F, children: [
        { id: 'run-418/charts/latency', label: 'latency.png', icon: 'i-lucide-file-image', meta: '84 KB' },
      ] },
    ] },
    { id: 'run-417', label: 'run-417', meta: 'Yesterday', ...F, children: [
      { id: 'run-417/report', label: 'report.md', icon: 'i-lucide-file-text', meta: '9 KB' },
    ] },
    { id: 'run-409', label: 'run-409 · archived', ...F, disabled: true, children: [] },
  ] },
  { id: 'memory', label: 'memory', ...F, children: [] },
  { id: 'knowledge', label: 'knowledge', ...F, children: [
    { id: 'knowledge/pricing', label: 'pricing-2026-competitor-analysis-final-v3-reviewed.pdf', icon: 'i-lucide-file', meta: '2.4 MB' },
  ] },
  { id: 'agent', label: 'agent.yaml', icon: 'i-lucide-file-code' },
  { id: 'readme', label: 'README.md', icon: 'i-lucide-file-text' },
]

const expanded = ref<string[]>([])
const selected = ref<string | null>(null)

// The path of the picked row, e.g. runs / run-418 / report.md
const path = computed(() => {
  const find = (list: TreeNode[], trail: string[]): string[] | null => {
    for (const n of list) {
      const t = [...trail, n.label]
      if (n.id === selected.value) return t
      const hit = n.children && find(n.children, t)
      if (hit) return hit
    }
    return null
  }
  return selected.value ? find(items, [])?.join(' / ') ?? '' : ''
})

// The tree opens itself to the latest report, until someone uses it
const timers: ReturnType<typeof setTimeout>[] = []
const handsOff = () => timers.forEach(clearTimeout)
onMounted(() => {
  timers.push(
    setTimeout(() => (expanded.value = [...expanded.value, 'runs']), 900),
    setTimeout(() => (expanded.value = [...expanded.value, 'run-418']), 2000),
    setTimeout(() => (selected.value = 'run-418/report'), 3100),
  )
})
onBeforeUnmount(handsOff)
</script>

<template>
  <div class="grid w-full place-items-center px-6 py-12">
    <div class="tvcd" @pointerdown="handsOff" @keydown="handsOff">
      <div class="tvcd__head">
        <span id="tvcd-title" class="tvcd__title">Workspace</span>
        <span class="tvcd__sub">research-agent</span>
      </div>
      <div class="tvcd__scroll">
        <TreeView v-model:expanded="expanded" v-model:selected="selected" :items="items" aria-labelledby="tvcd-title" />
      </div>
      <div class="tvcd__foot" aria-live="polite">{{ path || 'Pick a file' }}</div>
    </div>
  </div>
</template>

<style>
.tvcd {
  display: flex;
  flex-direction: column;
  width: 360px;
  max-width: 100%;
  height: 380px;
  overflow: hidden;
  border-radius: 10px;
  background: #ffffff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  font-size: 13px;
}
.dark .tvcd {
  background: #1c1c1e;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.tvcd__head { display: flex; align-items: baseline; gap: 8px; height: 44px; flex: none; padding: 12px 14px 0; }
.tvcd__title { font-weight: 500; line-height: 20px; color: rgba(0, 0, 0, 0.88); }
.tvcd__sub { min-width: 0; overflow: hidden; font-size: 12px; line-height: 16px; text-overflow: ellipsis; white-space: nowrap; color: rgba(0, 0, 0, 0.45); }
.dark .tvcd__title { color: rgba(255, 255, 255, 0.92); }
.dark .tvcd__sub { color: rgba(255, 255, 255, 0.46); }
.tvcd__scroll { flex: 1; min-height: 0; padding: 2px 6px 6px; overflow-y: auto; scrollbar-width: thin; }
.tvcd__foot {
  display: flex;
  align-items: center;
  flex: none;
  height: 36px;
  padding: 0 14px;
  overflow: hidden;
  border-top: 1px solid rgba(0, 0, 0, 0.06);
  font-size: 12px;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: rgba(0, 0, 0, 0.45);
}
/* The original's glyphs are drawn with a 1.6px line */
.tvcd .tvc__icon svg [stroke-width] { stroke-width: 1.6; }
.dark .tvcd__foot { border-top-color: rgba(255, 255, 255, 0.08); color: rgba(255, 255, 255, 0.46); }
</style>
