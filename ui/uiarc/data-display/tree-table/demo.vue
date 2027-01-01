<script setup lang="ts">
import { computed, ref } from 'vue'
import { man32, man46, man75, woman26, woman44, woman68 } from '../../../agentui/portraits'
import DemoTotal from './DemoTotal.vue'
import TreeTable from './TreeTable.vue'
import type { TreeTableColumn, TreeTableRow, TreeTableSort } from './tree'

interface Cost { name: string, place?: string, owner: string, items: number, weekly: number }
type Row = TreeTableRow<Cost>

const FACES: Record<string, string> = { Jonas: man32, Milan: man46, Ruben: man75, Noor: woman26, Lena: woman44, Iris: woman68 }
const row = (id: string, name: string, owner: string, items: number, weekly: number, more: Partial<Row> & { place?: string } = {}): Row => {
  const { place, ...rest } = more
  return { id, data: { name, owner, items, weekly, place }, ...rest }
}

const ROWS: Row[] = [
  row('camera', 'Camera', 'Jonas', 41, 4820, { children: [
    row('lenses', 'Lens sets', 'Noor', 15, 2360, { children: [
      row('primes', 'Prime set', 'Noor', 11, 1950, { place: 'Stage 1' }),
      row('zooms', 'Zoom set', 'Noor', 4, 410, { place: 'Stage 2' }),
    ] }),
    row('support', 'Camera support', 'Lena', 9, 1240, { children: [
      row('dolly', 'Dolly track', 'Lena', 6, 890, { place: 'Stage 1' }),
      row('gimbals', 'Gimbals', 'Lena', 3, 350, { place: 'On location' }),
    ] }),
    row('cards', 'Memory cards', 'Milan', 17, 1220),
  ] }),
  row('lighting', 'Lighting', 'Iris', 33, 3970, { children: [
    row('stage', 'Stage rig', 'Ruben', 12, 1060, { children: [
      row('panels', 'LED panels', 'Ruben', 10, 870, { place: 'Stage 1' }),
      row('dimmer', 'Dimmer desk', 'Ruben', 2, 190, { place: 'Stage 1' }),
    ] }),
    row('location', 'Location rig', 'Iris', 21, 2910, { hasChildren: true }),
  ] }),
  row('sound', 'Sound', 'Milan', 8, 640, { children: [
    row('wireless', 'Wireless microphones', 'Milan', 5, 390, { place: 'Stage 2' }),
    row('recorder', 'Recorder', 'Milan', 3, 250, { place: 'On location' }),
  ] }),
  row('storage', 'Prop storage', 'Jonas', 5, 585, { hasChildren: true }),
]
const LATER: Record<string, Row[]> = {
  location: [row('generator', 'Generator', 'Iris', 2, 1480, { place: 'Truck 1' }), row('balloons', 'Balloon lights', 'Iris', 19, 1430, { place: 'Truck 2' })],
  storage: [row('unit', 'Storage unit', 'Jonas', 4, 460, { place: 'Harbour' }), row('crates', 'Flight crates', 'Jonas', 1, 125, { place: 'Harbour' })],
}

const money = (v: number) => `$${v.toLocaleString('en-US')}`
const columns: TreeTableColumn<Cost>[] = [
  { id: 'name', header: 'Name', sortValue: d => d.name, width: 'minmax(0, 2fr)' },
  { id: 'owner', header: 'Owner', sortValue: d => d.owner, width: '150px', hideBelow: 560 },
  { id: 'items', header: 'Items', cell: d => d.items, sortValue: d => d.items, width: '112px', align: 'end', hideBelow: 440 },
  { id: 'weekly', header: 'Weekly', cell: d => money(d.weekly), sortValue: d => d.weekly, width: 'clamp(78px, 22vw, 96px)', align: 'end' },
]

const START = ['camera', 'lenses']
const expanded = ref(START)
const selected = ref<string[]>([])
const sort = ref<TreeTableSort | null>(null)
const round = ref(0)
/** Prop storage fails the first time, to show the way back */
const failed = ref(false)
const fetched = ref<string[]>([])

async function loadChildren(r: Row) {
  await new Promise(done => setTimeout(done, 900))
  if (r.id === 'storage' && !failed.value) {
    failed.value = true
    throw new Error('offline')
  }
  fetched.value.push(r.id)
  return LATER[r.id] ?? []
}

/** A selected parent counts for everything under it */
const total = computed(() => {
  const sum = { items: 0, weekly: 0 }
  const add = (rows: Row[]) => {
    for (const r of rows) {
      if (selected.value.includes(r.id)) {
        sum.items += r.data.items
        sum.weekly += r.data.weekly
      }
      else add(r.children ?? (fetched.value.includes(r.id) ? LATER[r.id]! : []))
    }
  }
  add(ROWS)
  return sum
})
const pristine = computed(() => !selected.value.length && !sort.value && !failed.value && !fetched.value.length && expanded.value.join() === START.join())

function reset() {
  expanded.value = START
  selected.value = []
  sort.value = null
  failed.value = false
  fetched.value = []
  round.value++
}
</script>

<template>
  <div class="mx-auto grid w-full max-w-163.5 gap-3 tracking-[-0.07px]">
    <TreeTable
      :key="round"
      v-model:expanded="expanded"
      v-model:selected="selected"
      v-model:sort="sort"
      :rows="ROWS"
      :columns="columns"
      :load-children="loadChildren"
      :row-label="d => d.name"
      :max-height="440"
      label="Weekly production costs"
      selectable
    >
      <template #cell-name="{ data, depth }">
        <span class="flex min-w-0 items-baseline gap-2">
          <span class="truncate text-highlighted" :class="depth === 1 && 'font-medium'" :title="data.name">{{ data.name }}</span>
          <span v-if="data.place" class="hidden flex-none text-xs text-muted sm:inline">{{ data.place }}</span>
        </span>
      </template>
      <template #cell-owner="{ data }">
        <span class="inline-flex items-center gap-2"><img :src="FACES[data.owner]" alt="" class="size-6 rounded-full object-cover" width="24" height="24">{{ data.owner }}</span>
      </template>
    </TreeTable>
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1 [--icon-stroke:1.6]">
      <p class="flex min-h-6 flex-1 basis-60 flex-wrap items-baseline gap-x-3 gap-y-1 text-[13px]/[18.85px] text-toned" role="status">
        <template v-if="total.items">
          <span class="whitespace-nowrap tabular-nums">{{ total.items }} {{ total.items === 1 ? 'item' : 'items' }}</span>
          <span class="inline-flex items-baseline gap-1.5 whitespace-nowrap"><DemoTotal :value="total.weekly" /><span class="text-muted">per week</span></span>
        </template>
        <span v-else class="text-muted">Select rows to add up costs</span>
      </p>
      <div class="flex gap-1.5">
        <button
          v-for="b in [{ label: 'Clear', icon: 'i-hugeicons-cancel-01', off: !selected.length, run: () => (selected = []) }, { label: 'Reset', icon: 'i-hugeicons-rotate-ccw', off: pristine, run: reset }]"
          :key="b.label"
          type="button"
          class="inline-flex h-8 cursor-pointer items-center gap-2 rounded-[13px] border px-3 text-[13px]/[18.85px] font-medium tracking-normal transition duration-140 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--arc-accent) enabled:active:scale-[0.97] disabled:cursor-not-allowed disabled:border-transparent disabled:bg-transparent disabled:text-muted pointer-coarse:h-11"
          :class="b.label === 'Reset' ? 'border-default/65 bg-default text-highlighted hover:bg-elevated' : 'border-transparent text-toned hover:bg-default hover:text-highlighted'"
          :disabled="b.off"
          @click="b.run"
        >
          <UIcon :name="b.icon" class="size-4" />{{ b.label }}
        </button>
      </div>
    </div>
  </div>
</template>
