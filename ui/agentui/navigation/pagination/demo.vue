<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Pagination from './Pagination.vue'

const TOTAL = 1284
const TASKS = [
  'Summarise Q3 support tickets',
  'Translate the onboarding emails',
  'Tag new tickets by product area',
  'Clean up stale feature flags',
  'Review the pricing page copy',
  'Triage failing nightly evals',
  'Check invoices against contracts',
  'Weekly competitor digest',
  'Answer the security questionnaire',
  'Draft release notes for v2.14',
  'Summarise the all-hands recording',
  'Find duplicate leads in the CRM',
]
const AGENTS = ['Research bot', 'Ops helper', 'Release notes', 'Support triage']
const fmt = new Intl.NumberFormat('en-US')

function duration(i: number) {
  const s = (18 + 37 * i) % 290
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
}

const page = ref(1)
const pageSize = ref(25)
const rows = computed(() => {
  const from = (page.value - 1) * pageSize.value
  return Array.from({ length: Math.min(pageSize.value, TOTAL - from) }, (_, k) => {
    const i = from + k
    return { id: 4821 - i, name: TASKS[i % TASKS.length]!, agent: AGENTS[i % AGENTS.length]!, time: duration(i) }
  })
})

const list = ref<HTMLElement>()
watch([page, pageSize], () => list.value?.scrollTo({ top: 0 }))
</script>

<template>
  <div class="grid w-full place-content-center px-[clamp(0px,(100%-640px)/2,24px)] py-10" style="grid-template-columns: minmax(0, 640px)">
    <section class="pgnd" aria-label="Runs">
      <header class="pgnd__head">
        <span class="pgnd__title">Runs</span>
        <span class="pgnd__count">{{ fmt.format(TOTAL) }}</span>
      </header>
      <ul ref="list" class="pgnd__rows">
        <li v-for="r in rows" :key="r.id" class="pgnd__row">
          <span class="pgnd__id">#{{ r.id }}</span>
          <span class="pgnd__name">{{ r.name }}</span>
          <span class="pgnd__agent">{{ r.agent }}</span>
          <span class="pgnd__time">{{ r.time }}</span>
        </li>
      </ul>
      <footer class="pgnd__foot">
        <Pagination v-model:page="page" v-model:page-size="pageSize" :total="TOTAL" :page-sizes="[25, 50, 100]" />
      </footer>
    </section>
  </div>
</template>

<style>
.pgnd {
  --pgnd-card: #ffffff;
  --pgnd-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --pgnd-ink: rgba(0, 0, 0, 0.88);
  --pgnd-text: rgba(0, 0, 0, 0.61);
  --pgnd-muted: rgba(0, 0, 0, 0.45);
  --pgnd-faint: rgba(0, 0, 0, 0.27);
  --pgnd-line: rgba(0, 0, 0, 0.06);
  border-radius: 10px;
  background: var(--pgnd-card);
  box-shadow: var(--pgnd-shadow);
  font-size: 13px;
  line-height: 20px;
  -webkit-font-smoothing: antialiased;
}
.dark .pgnd {
  --pgnd-card: #141416;
  --pgnd-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --pgnd-ink: rgba(255, 255, 255, 0.9);
  --pgnd-text: rgba(255, 255, 255, 0.62);
  --pgnd-muted: rgba(255, 255, 255, 0.45);
  --pgnd-faint: rgba(255, 255, 255, 0.28);
  --pgnd-line: rgba(255, 255, 255, 0.08);
}
.pgnd__head { display: flex; align-items: center; gap: 6px; height: 44px; padding: 0 16px; box-shadow: inset 0 -0.5px 0 var(--pgnd-line); }
.pgnd__title { font-size: 10px; line-height: 16px; font-weight: 500; letter-spacing: 0.5px; text-transform: uppercase; color: var(--pgnd-text); }
.pgnd__count { font-size: 10px; line-height: 16px; font-weight: 500; color: var(--pgnd-faint); font-variant-numeric: tabular-nums; }
.pgnd__rows { height: 224px; margin: 0; padding: 4px 0; overflow-y: auto; list-style: none; scrollbar-width: thin; }
.pgnd__row { display: flex; align-items: center; gap: 12px; height: 36px; padding: 0 16px; color: var(--pgnd-ink); }
.pgnd__id { flex: none; width: 44px; color: var(--pgnd-muted); font-variant-numeric: tabular-nums; }
.pgnd__name { flex: 1 1 0%; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.pgnd__agent { flex: none; width: 104px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 12px; color: var(--pgnd-muted); }
.pgnd__time { flex: none; width: 52px; text-align: end; font-size: 12px; color: var(--pgnd-muted); font-variant-numeric: tabular-nums; }
.pgnd__foot { padding: 10px 12px 10px 16px; box-shadow: inset 0 0.5px 0 var(--pgnd-line); }
@media (max-width: 520px) {
  .pgnd__agent { display: none; }
}
</style>
