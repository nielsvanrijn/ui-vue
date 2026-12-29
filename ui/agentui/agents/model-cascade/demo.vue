<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ModelCascade, { type CascadeItem, type CascadeTier } from './ModelCascade.vue'

const tiers: CascadeTier[] = [
  { id: 'jev', name: 'Pico', subtitle: 'Reads clean claims', tone: 'blue', latencyMs: 0.6, costPer1k: 0.03 },
  { id: 'large', name: 'Large model', subtitle: 'Works out the messy ones', tone: 'purple', latencyMs: 1900, costPer1k: 8 },
  { id: 'claims', name: 'Claims desk', subtitle: 'Decides what is left', kind: 'person', tone: 'pink', latencyMs: 300_000, costPer1k: 1250 },
]

const MAIL = { name: 'Gmail', logo: 'i-logos-google-gmail' }
const DRIVE = { name: 'Claims folder', logo: 'i-logos-google-drive' }
const SCAN = { name: 'Scanned PDF', logo: 'i-hugeicons-pdf-01' }
const REQUESTS: Omit<CascadeItem, 'id'>[] = [
  { tier: 'jev', source: DRIVE, title: 'Taxi receipt, airport to hotel', text: 'Fare $46.20 with tip, paid by card on Nov 18 at 22:07.', output: { name: 'total', value: '$46.20' } },
  { tier: 'claims', source: SCAN, title: 'Crumpled lunch receipt', text: 'Two names on one bill, the tip is crossed out and written again by hand.', output: { name: 'total', value: '$63.50' } },
  { tier: 'jev', source: MAIL, title: 'Booking HT-5518 · Harbour Hotel', text: 'Three nights at $142.00, city tax included. Paid on arrival.', output: { name: 'total', value: '$426.00' } },
  { tier: 'large', source: MAIL, title: 'Fwd: Fwd: train tickets', text: 'Hin und zurück 118,40 €, one seat was refunded later, see the second mail below.', output: { name: 'total', value: '€59.20' } },
  { tier: 'jev', source: DRIVE, title: 'Parking, garage P3', text: 'Entry 08:12, exit 17:45, day rate $24.00.', output: { name: 'total', value: '$24.00' } },
]

const at = (n: number): CascadeItem => ({ ...REQUESTS[n % REQUESTS.length]!, id: `claim_${n}` })
// The requests before: mostly the fast model's, a few harder ones in between
const before = Array.from({ length: 95 }, (_, i): CascadeItem => ({
  id: `old_${i}`,
  tier: i % 31 === 17 ? 'claims' : i % 11 === 6 ? 'large' : 'jev',
}))
const items = ref<CascadeItem[]>([...before, at(0)])
let next = 1

let timer: ReturnType<typeof setTimeout> | undefined
function come() {
  const item = at(next++)
  items.value = [...items.value, item].slice(-120)
  // A request that goes further keeps its answer on screen as long as the others
  const way = tiers.findIndex(t => t.id === item.tier)
  timer = setTimeout(come, 3600 + way * 800)
}
onMounted(() => { timer = setTimeout(come, 1600) })
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="mx-auto w-full max-w-[772px]">
    <ModelCascade :items="items" :tiers="tiers" />
  </div>
</template>
