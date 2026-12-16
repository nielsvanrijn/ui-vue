<script setup lang="ts">
import { useId } from 'vue'
import ScrollArea from './ScrollArea.vue'

const titleId = useId()
const sources = [
  { name: 'Pricing changes for usage-based plans in 2026', meta: 'stripe.com', time: '4 min' },
  { name: 'How teams budget for LLM inference', meta: 'a16z.com', time: '9 min' },
  { name: 'Token pricing across providers, compared', meta: 'artificialanalysis.ai', time: '6 min' },
  { name: 'Seat-based vs. usage-based: what customers prefer', meta: 'openviewpartners.com', time: '7 min' },
  { name: 'Q3 billing export', meta: 'Internal · billing-q3.csv', time: '2 min' },
  { name: 'Churn after a price change – a case study', meta: 'profitwell.com', time: '5 min' },
  { name: 'Credit packs and prepaid usage', meta: 'orb.com', time: '3 min' },
  { name: 'Designing a pricing page for AI products', meta: 'growth.design', time: '8 min' },
  { name: 'Customer interviews, September', meta: 'Internal · notes.md', time: '11 min' },
  { name: 'The cost of a long context window', meta: 'anthropic.com', time: '6 min' },
  { name: 'Overage fees and how users feel about them', meta: 'nngroup.com', time: '5 min' },
  { name: 'Annual plan discounts that work', meta: 'priceintelligently.com', time: '4 min' },
]
// A file icon with a type label, or a plain glyph
const files = [
  { name: 'billing-q3.csv', label: 'CSV' },
  { name: 'pricing-draft.pdf', label: 'PDF' },
  { name: 'interviews.txt', label: 'TXT' },
  { name: 'plans-table.png', icon: 'i-lucide-image' },
  { name: 'usage_model.py', icon: 'i-lucide-code' },
]
</script>

<template>
  <section class="sad mx-auto w-full max-w-95" :aria-labelledby="titleId">
    <div class="sad-head">
      <span :id="titleId" class="sad-title">Sources</span>
      <span class="sad-muted tabular-nums">12 read</span>
    </div>
    <ScrollArea class="h-60" fade aria-label="Sources">
      <ol class="py-1">
        <li v-for="s in sources" :key="s.name" class="flex h-13 items-center gap-2.5 px-4">
          <UIcon name="i-lucide-globe" mode="svg" class="sad-icon size-4 shrink-0" />
          <span class="grid min-w-0 flex-1">
            <span class="sad-name truncate" :title="s.name">{{ s.name }}</span>
            <span class="sad-muted truncate">{{ s.meta }}</span>
          </span>
          <span class="sad-muted shrink-0 tabular-nums">{{ s.time }}</span>
        </li>
      </ol>
    </ScrollArea>
    <ScrollArea class="sad-files" orientation="horizontal" fade aria-label="Attached files">
      <ul class="flex w-max gap-1.5 px-4 pt-3 pb-3.5">
        <li v-for="f in files" :key="f.name" class="sad-chip">
          <span v-if="f.label" class="sad-type" aria-hidden="true">
            <UIcon name="i-lucide-file" mode="svg" class="sad-icon size-3.5" />
            <span>{{ f.label }}</span>
          </span>
          <UIcon v-else :name="f.icon" mode="svg" class="sad-icon size-3.5 shrink-0" />
          {{ f.name }}
        </li>
      </ul>
    </ScrollArea>
  </section>
</template>

<style>
.sad {
  --sad-fg: rgba(0, 0, 0, 0.88);
  --sad-title: rgba(0, 0, 0, 0.61);
  --sad-muted: rgba(0, 0, 0, 0.45);
  --sad-rule: rgba(0, 0, 0, 0.06);
  --sad-chip: #fff;
  --sad-chip-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  overflow: hidden;
  border-radius: 10px;
  background: #fff;
  color: var(--sad-fg);
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.dark .sad {
  --sad-fg: rgba(255, 255, 255, 0.9);
  --sad-title: rgba(255, 255, 255, 0.62);
  --sad-muted: rgba(255, 255, 255, 0.46);
  --sad-rule: rgba(255, 255, 255, 0.08);
  --sad-chip: #1f1f22;
  --sad-chip-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  background: #141416;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.sad-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 44px;
  padding: 0 16px;
  box-shadow: inset 0 -0.5px 0 var(--sad-rule);
}
.sad-title { font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.5px; text-transform: uppercase; color: var(--sad-title); }
.sad-muted { font-size: 12px; line-height: 16px; color: var(--sad-muted); }
.sad-name { font-size: 13px; line-height: 20px; }
.sad-icon { color: var(--sad-muted); }
.sad-icon :is(path, circle, rect) { stroke-width: 1.5; }
/* Only the file's top shows, its type sits under it */
.sad-type { position: relative; flex: none; width: 14px; height: 14px; color: var(--sad-muted); }
.sad-type > svg { position: absolute; inset: 0; clip-path: inset(0 0 calc(100% - 8.3px) 0); }
.sad-type > span { position: absolute; left: 0; right: 0; top: 8.7px; font-size: 5.1px; font-weight: 650; line-height: 5px; letter-spacing: 0.35px; text-align: center; }
.sad-files { box-shadow: inset 0 0.5px 0 var(--sad-rule); }
.sad-chip {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px 0 8px;
  border-radius: 6px;
  background: var(--sad-chip);
  font-size: 12px;
  line-height: 20px;
  white-space: nowrap;
  box-shadow: var(--sad-chip-shadow);
}
</style>
