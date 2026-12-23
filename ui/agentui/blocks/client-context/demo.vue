<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { man32, woman26, woman44 } from '../../portraits'
import ClientContext, { type ContextClient, type ContextSetting } from './ClientContext.vue'

const lena = { name: 'Lena Hart', avatar: woman26 }
const jonas = { name: 'Jonas Weber', avatar: man32 }
const stripe = { app: 'Stripe', icon: 'i-simple-icons-stripe', color: '#635BFF' }

function settings(on: boolean[]): ContextSetting[] {
  return [
    { id: 'ai', label: 'Use context in AI answers', description: 'Notes and files are read before every answer', on: on[0]! },
    { id: 'digest', label: 'Daily digest', description: 'A short email when new context or files arrive', on: on[1]! },
    { id: 'share', label: 'Share reports with the client', description: 'Generated reports show up in their portal', on: on[2]! },
  ]
}

const clients: ContextClient[] = [
  {
    id: 'northwind',
    name: 'Northwind Logistics',
    meta: 'Northwind Logistics GmbH · EUR · Fiscal year ends Dec 31',
    mark: { color: '#0190fe' },
    synced: '3m ago',
    kpis: [
      { id: 'mrr', label: 'MRR', value: '€48.2k', previous: '€44.9k', change: 7.4, trend: [0, 2.8, 1.4, 5.5, 6.9, 5.5, 9.7, 12.5, 13.8, 18] },
      { id: 'cash', label: 'Cash', value: '€612k', previous: '€648k', change: -5.6, trend: [18, 16, 16, 12, 10, 12, 6, 4, 2, 0] },
      { id: 'margin', label: 'Gross margin', value: '64.1%', previous: '62.8%', change: 1.3, trend: [0, 4.5, 0, 9, 4.5, 13.5, 9, 13.5, 18, 18] },
      { id: 'burn', label: 'Net burn', value: '€36.0k', previous: '€41.5k', change: -13.3, trend: [16.2, 14.4, 18, 12.6, 10.8, 9, 10.8, 5.4, 3.6, 0] },
    ],
    reports: [
      { id: 'pnl', name: 'Monthly P&L', generated: '1d ago', summary: 'Revenue up 7% on the new Hamburg routes; freight costs flat, so margin improved by 1.3 points.' },
      { id: 'runway', name: 'Cash runway', generated: '6d ago', summary: '17 months at the current burn; the Nordics pilot pulls it to 14 if it starts in Q1.' },
      { id: 'board', name: 'Board pack Q3', generated: '2w ago', summary: 'Quarter closed 4% above plan. Open points: Danish VAT filing and the fleet lease renewal.' },
    ],
    context: [
      { id: 'n1', type: 'note', author: lena, when: 'today', text: 'CFO wants every figure in the @Monthly P&L in EUR, also for the Danish entity – no converted totals.' },
      { id: 'r1', type: 'report', author: jonas, when: '1d ago', report: 'Monthly P&L' },
      { id: 'f1', type: 'files', author: jonas, when: '2d ago', files: [{ name: 'budget-2027.pdf', type: 'pdf' }, { name: 'fleet-costs-Q3.xlsx', type: 'xlsx' }] },
      { id: 'n2', type: 'note', author: lena, when: '4d ago', text: 'Renewal talks start in November. They\'ll ask for a lower rate if the Nordics pilot slips – keep the @Cash runway current.' },
      { id: 'i1', type: 'integration', when: '1w ago', connected: true, ...stripe },
    ],
    integrations: [{ ...stripe, description: 'Revenue and payouts sync every hour', connected: true }],
    settings: settings([true, false, false]),
  },
  {
    id: 'lumen',
    name: 'Lumen Labs',
    meta: 'Lumen Labs B.V. · EUR · Fiscal year ends Jun 30',
    mark: { color: '#f08c2a' },
    synced: '12m ago',
    kpis: [
      { id: 'mrr', label: 'MRR', value: '€21.7k', previous: '€20.9k', change: 3.8, trend: [2, 3, 2.5, 4, 5, 4.5, 6, 6.5, 7, 8] },
      { id: 'cash', label: 'Cash', value: '€284k', previous: '€301k', change: -5.6, trend: [9, 8.5, 8, 8.2, 7, 6.4, 6, 5, 4.6, 4] },
      { id: 'margin', label: 'Gross margin', value: '71.5%', previous: '70.9%', change: 0.6, trend: [5, 5.4, 5.1, 5.6, 5.5, 5.9, 6, 5.8, 6.1, 6.3] },
      { id: 'burn', label: 'Net burn', value: '€18.4k', previous: '€17.1k', change: 7.6, trend: [3, 3.4, 3.1, 3.8, 4, 4.4, 4.2, 4.9, 5.1, 5.5] },
    ],
    reports: [
      { id: 'pnl', name: 'Monthly P&L', generated: '3d ago', summary: 'Subscription revenue grew 4%; hosting costs rose with the new region.' },
      { id: 'grant', name: 'Grant tracker', generated: '1w ago', summary: 'Two of three milestones claimed; the last one is due in March.' },
    ],
    context: [
      { id: 'n1', type: 'note', author: jonas, when: 'yesterday', text: 'Founders want hosting split per region in the @Monthly P&L from next month.' },
      { id: 'f1', type: 'files', author: lena, when: '5d ago', files: [{ name: 'grant-agreement.pdf', type: 'pdf' }] },
    ],
    integrations: [{ ...stripe, description: 'Revenue and payouts sync every hour', connected: false }],
    settings: settings([true, true, false]),
  },
  {
    id: 'halcyon',
    name: 'Halcyon Health',
    meta: 'Halcyon Health AB · SEK · Fiscal year ends Dec 31',
    mark: { color: '#0f7a6b' },
    synced: '1h ago',
    kpis: [
      { id: 'mrr', label: 'MRR', value: 'kr 1.2M', previous: 'kr 1.1M', change: 9.1, trend: [1, 1.5, 2.2, 2, 3, 3.6, 4.1, 4, 5, 6] },
      { id: 'cash', label: 'Cash', value: 'kr 14.8M', previous: 'kr 15.3M', change: -3.3, trend: [8, 7.6, 7.9, 7.1, 6.8, 6.9, 6.2, 6, 5.8, 5.6] },
      { id: 'margin', label: 'Gross margin', value: '58.2%', previous: '59.0%', change: -0.8, trend: [6, 5.8, 6.1, 5.7, 5.9, 5.5, 5.6, 5.4, 5.5, 5.3] },
      { id: 'burn', label: 'Net burn', value: 'kr 610k', previous: 'kr 702k', change: -13.1, trend: [9, 8.8, 9.2, 8, 7.4, 7.6, 6.5, 6.1, 5.4, 5] },
    ],
    reports: [
      { id: 'pnl', name: 'Monthly P&L', generated: '2d ago', summary: 'Clinic revenue up 9%; staffing costs flat after the new rota.' },
    ],
    context: [
      { id: 'n1', type: 'note', author: lena, when: '3d ago', text: 'Keep clinics and software apart in the @Monthly P&L – the board reads them separately.' },
    ],
    integrations: [{ ...stripe, description: 'Revenue and payouts sync every hour', connected: true }],
    settings: settings([false, false, true]),
  },
]

// The original lays the block out at 900px and scales it into the preview
const WIDTH = 900
const box = ref<HTMLElement>()
const zoom = ref(0.82)
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(([e]) => (zoom.value = Math.min(0.82, (e?.contentRect.width ?? WIDTH) / WIDTH)))
  if (box.value) ro.observe(box.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div ref="box" class="flex w-full justify-center py-8">
    <div :style="{ width: `${WIDTH}px`, zoom }" class="shrink-0">
      <ClientContext :clients="clients" :me="{ name: 'Sofia Marino', avatar: woman44 }" />
    </div>
  </div>
</template>
