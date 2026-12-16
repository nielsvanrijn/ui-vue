<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import CommitTrail, { type CommitAuthor, type TrailCommit } from './CommitTrail.vue'

const claude: CommitAuthor = { name: 'Claude', agent: true }
const tomas: CommitAuthor = { name: 'Tomás Reyes' }
const yuki: CommitAuthor = { name: 'Yuki Sato' }

// Minutes ago; the clock starts half a minute back so ages floor to whole minutes
const base = ref(0)
const ago = (m: number) => base.value - m * 60_000

const invoice = (): TrailCommit[] => [
  { id: 'd7a90c4e', message: 'Render line items as a PDF table', author: claude, time: ago(41), files: 4, added: 286, removed: 22, body: 'Columns size to the longest amount; long descriptions wrap inside their cell.' },
  { id: '53f1b8a0', message: 'Embed fonts in invoice exports', author: tomas, coAuthor: claude, time: ago(43), files: 3, added: 98, removed: 31 },
  { id: '2c81e4d7', message: 'Add the PDF route in `routes.ts`', author: tomas, time: ago(46), files: 2, added: 41, removed: 0 },
]
const tax = (): TrailCommit[] => [
  { id: '1f9d3a62', message: 'Cache tax rates per region', author: claude, time: ago(51), files: 3, added: 121, removed: 17 },
  { id: 'c3a5e91b', message: 'Look up VAT by billing address', author: yuki, time: ago(56), files: 4, added: 164, removed: 8 },
]

type Extra = { id: string, message: string, kind: string, landedAt: number | null }
const extras = ref<Extra[]>([])

const mainCommits = computed<TrailCommit[]>(() => [
  ...extras.value.map(e => ({
    id: e.id,
    message: e.message,
    author: claude,
    kind: e.kind,
    pending: e.landedAt === null,
    time: e.landedAt === null ? undefined : ago(e.landedAt),
    files: 2,
    added: 37,
    removed: 6,
  })),
  { id: 'a41c7e2b', message: 'Bump version in `package.json`', author: { name: 'Mara Lind' }, time: ago(26), kind: 'release', files: 2, added: 14, removed: 3, body: 'Bumps the version and closes the 3.1 milestone.' },
  { id: '9be20f11', message: 'Merge `invoice-pdf` into `main`', author: tomas, time: ago(38), commits: invoice() },
  { id: 'e02c6d97', message: 'Fix rounding in `proration.ts`', author: { name: 'Kai Brandt' }, time: ago(44), kind: 'fix', files: 2, added: 18, removed: 9, body: 'Prorations now round half to even, so a mid-month upgrade never charges a cent too much.' },
  { id: '7d2e6b40', message: 'Merge `tax-rates` into `main`', author: yuki, time: ago(48), commits: tax() },
])

const branch = ref('main')
const commits = computed(() => (branch.value === 'invoice-pdf' ? invoice() : branch.value === 'tax-rates' ? tax() : mainCommits.value))

const refs = {
  'queue.ts': 'src/webhooks/queue.ts',
  'package.json': 'Version 3.1.0',
  'invoice-pdf': '3 commits, merged by Tomás Reyes',
  'tax-rates': '2 commits, merged by Yuki Sato',
  'proration.ts': 'src/billing/proration.ts',
  'routes.ts': 'src/server/routes.ts',
}

const cycle = ref(0)
let timers: ReturnType<typeof setTimeout>[] = []
const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
function land(id: string, minutes: number) {
  extras.value = extras.value.map(e => (e.id === id ? { ...e, landedAt: minutes } : e))
}
function play() {
  timers.forEach(clearTimeout)
  timers = []
  base.value = Date.now() - 30_000
  extras.value = []
  at(1600, () => (extras.value = [{ id: 'f4b1e08c', message: 'Retry failed webhooks in `queue.ts`', kind: 'fix', landedAt: null }, ...extras.value]))
  at(4400, () => land('f4b1e08c', 11))
  at(8600, () => {
    land('f4b1e08c', 14)
    extras.value = [{ id: '6a0c93d5', message: 'Add idempotency keys to refunds', kind: 'feat', landedAt: null }, ...extras.value]
  })
  at(11400, () => land('6a0c93d5', 11))
  // A new cycle remounts the trail so it plays its entrance again
  at(18400, () => { cycle.value++; play() })
}
onMounted(play)
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="mx-auto flex min-h-110 w-full max-w-110 items-start justify-center py-10">
    <CommitTrail
      :key="cycle"
      v-model:branch="branch"
      :commits="commits"
      :branches="['main', 'invoice-pdf', 'tax-rates']"
      :refs="refs"
      :default-expanded="['9be20f11']"
      has-more
    />
  </div>
</template>
