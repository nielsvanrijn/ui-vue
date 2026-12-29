<script lang="ts">
export type PingStatus = 'ok' | 'slow' | 'down'

export interface PingService {
  id: string
  name: string
  /** Region, host or anything else that tells it apart */
  detail?: string
  icon: string
  /** Earlier answers in ms, oldest first; null for no answer */
  history?: (number | null)[]
}

const LIGHT: Record<PingStatus, string> = { ok: '#2ee66b', slow: '#ffae1f', down: '#ff3b30' }
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, useTemplateRef } from 'vue'
import { useLevel } from '../../../device'
import { useTicker } from '../../../motion'
import Lasers from '../../effects/lasers/Lasers.vue'
import { LASERS_SUPPORT } from '../../effects/lasers/support'
import type { LasersOrigin } from '../../effects/lasers/useLasers'

const props = withDefaults(defineProps<{
  services: PingService[]
  /** Pings one service. Resolve with the latency in ms, reject when there is no answer */
  check: (service: PingService) => Promise<number>
  title?: string
  /** Latency in ms from which an answer counts as slow */
  slow?: number
  /** Colours of the light, any CSS colour */
  colors?: Partial<Record<PingStatus, string>>
  /** Number of answers in the little chart */
  bars?: number
  pingLabel?: string
}>(), {
  title: 'Services',
  slow: 400,
  colors: () => ({}),
  bars: 14,
  pingLabel: 'Ping all',
})

const emit = defineEmits<{
  result: [service: PingService, status: PingStatus, latency: number | undefined]
}>()

/** What came back since the page opened, and when a ping that is still out was sent */
interface Live { answers: (number | null)[], sent?: number }

const live = reactive<Record<string, Live>>({})
const now = ref(0)
const said = ref('')
const lasers = useTemplateRef<InstanceType<typeof Lasers>>('lasers')
const root = useTemplateRef<HTMLElement>('root')
const all = useTemplateRef<HTMLElement>('all')
const tiles = new Map<string, HTMLElement>()
const level = useLevel(() => LASERS_SUPPORT)
let gone = false
const waits = new Set<ReturnType<typeof setTimeout>>()

function setTile(id: string, el: unknown) {
  if (el) tiles.set(id, el as HTMLElement)
  else tiles.delete(id)
}

const statusOf = (ms: number | null): PingStatus => ms === null ? 'down' : ms >= props.slow ? 'slow' : 'ok'
const WORDS: Record<PingStatus, string> = { ok: 'operational', slow: 'slow', down: 'no answer' }
const TEXT: Record<PingStatus, string> = { ok: 'bg-success', slow: 'bg-warning', down: 'bg-error' }

const rows = computed(() => props.services.map((service) => {
  const state = live[service.id]
  const answers = [...service.history ?? [], ...state?.answers ?? []].slice(-props.bars)
  const last = answers.at(-1)
  return {
    service,
    answers,
    last,
    status: last === undefined ? undefined : statusOf(last),
    pending: state?.sent !== undefined,
    shown: state?.sent !== undefined ? state.sent : last,
  }
}))
/** The running time on its own, so a tick renders this number and not the whole board */
const Elapsed = (p: { since: number }) => String(Math.max(0, Math.round(now.value - p.since)))
Elapsed.props = ['since']

const busy = computed(() => rows.value.some(r => r.pending))
const summary = computed(() => {
  const down = rows.value.filter(r => r.status === 'down')
  const slow = rows.value.filter(r => r.status === 'slow')
  if (down.length) return down.length === 1 ? `${down[0]!.service.name} is not answering` : `${down.length} services are not answering`
  if (slow.length) return slow.length === 1 ? `${slow[0]!.service.name} is slow` : `${slow.length} services are slow`
  return 'Everything is answering'
})

useTicker(root, (_, t) => (now.value = t), { fps: 30, active: busy })

async function ping(service: PingService, origin?: LasersOrigin, intensity = 1) {
  const state = live[service.id] ??= { answers: [] }
  if (state.sent !== undefined) return
  now.value = state.sent = performance.now()
  const latency = await props.check(service).then(ms => Math.round(ms), () => null)
  if (gone) return
  state.sent = undefined
  state.answers.push(latency)
  const status = statusOf(latency)
  // The light is the answer: it lands when the service replies, not when you press
  lasers.value?.trigger(origin, {
    preset: 'hit',
    target: tiles.get(service.id),
    color: props.colors[status] ?? LIGHT[status],
    intensity,
    angle: origin ? undefined : -18,
  })
  said.value = `${service.name}: ${latency === null ? '' : `${latency} ms, `}${WORDS[status]}`
  emit('result', service, status, latency ?? undefined)
}

function pingAll() {
  const rect = all.value?.getBoundingClientRect()
  const from = rect && { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  props.services.forEach((service, i) => {
    const wait = setTimeout(() => {
      waits.delete(wait)
      ping(service, from, 0.75)
    }, i * 110)
    waits.add(wait)
  })
}

/** Against the slowest answer of the same service, so a fast one shows its ups and downs too */
const height = (ms: number | null, answers: (number | null)[]) => ms === null ? 20 : 3 + 17 * ms / Math.max(1, ...answers.map(a => a ?? 0))

onBeforeUnmount(() => {
  gone = true
  waits.forEach(clearTimeout)
})

defineExpose({ pingAll })
</script>

<template>
  <section ref="root" class="w-full" :aria-label="title">
    <header class="mb-5 flex items-center justify-between gap-4 sm:mb-6">
      <div class="min-w-0">
        <h3 class="text-lg/7 font-semibold tracking-tight text-highlighted">{{ title }}</h3>
        <p class="truncate text-sm/5 text-toned">{{ summary }}</p>
      </div>
      <span ref="all" class="inline-flex shrink-0">
        <UButton :label="pingLabel" icon="i-lucide-radar" size="lg" color="neutral" variant="outline" @click="pingAll" />
      </span>
    </header>

    <!-- A constant trigger-on: the tiles fire the light themselves, once the answer is in -->
    <Lasers ref="lasers" :trigger-on="0" class="flex! w-full">
      <ul class="grid w-full grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4" :class="level !== 'full' && 'lpa-plain'">
        <li v-for="{ service, answers, last, status, pending, shown } in rows" :key="service.id" class="flex">
          <button
            :ref="el => setTile(service.id, el)"
            type="button"
            class="lpa-tile flex w-full min-w-0 flex-col rounded-2xl p-4 text-left sm:p-5"
            :aria-label="`Ping ${service.name}${service.detail ? `, ${service.detail}` : ''}${status ? `. Last: ${last === null ? '' : `${last} ms, `}${WORDS[status]}` : ''}`"
            :aria-busy="pending"
            @click="ping(service, $event.detail ? { x: $event.clientX, y: $event.clientY } : undefined)"
          >
            <span class="flex w-full items-start justify-between">
              <UIcon :name="service.icon" class="lpa-icon size-5 text-highlighted" />
              <span class="mt-1 size-2 rounded-full transition-colors duration-300" :class="pending || !status ? 'bg-accented' : TEXT[status]" />
            </span>
            <span class="mt-5 w-full truncate text-sm/5 font-medium text-highlighted">{{ service.name }}</span>
            <span v-if="service.detail" class="w-full truncate text-xs/4.5 text-toned">{{ service.detail }}</span>
            <span class="mt-3 flex w-full items-end justify-between gap-2">
              <span class="text-2xl/7 font-semibold tracking-tight whitespace-nowrap tabular-nums" :class="pending ? 'text-toned' : 'text-highlighted'">
                <template v-if="shown === null">Down</template>
                <template v-else-if="shown === undefined">–</template>
                <template v-else><Elapsed v-if="pending" :since="shown" /><template v-else>{{ shown }}</template><span class="ml-1 text-xs font-normal tracking-normal text-toned">ms</span></template>
              </span>
              <span class="mb-1 flex h-5 items-end gap-0.5" aria-hidden="true">
                <span
                  v-for="(ms, i) in answers"
                  :key="i"
                  class="w-0.5 rounded-full"
                  :class="statusOf(ms) === 'ok' ? i === answers.length - 1 ? 'bg-success' : 'lpa-bar' : TEXT[statusOf(ms)]"
                  :style="{ height: `${height(ms, answers)}px` }"
                />
              </span>
            </span>
          </button>
        </li>
      </ul>
    </Lasers>
    <p class="sr-only" role="status">{{ said }}</p>
  </section>
</template>

<style>
.lpa-icon {
  --icon-stroke: 1.5;
}
.lpa-tile {
  cursor: pointer;
  background: linear-gradient(150deg, rgb(255 255 255 / 0.66), rgb(255 255 255 / 0.3) 50%, rgb(255 255 255 / 0.48));
  backdrop-filter: blur(14px) saturate(1.3);
  box-shadow:
    inset 0 0 0 1px rgb(255 255 255 / 0.75),
    inset 0 1px 0 0 #fff,
    0 0 0 1px rgb(20 30 60 / 0.09),
    0 1px 2px rgb(20 30 60 / 0.05),
    0 16px 32px -20px rgb(20 30 60 / 0.28);
  transition: background-color 0.2s;
}
/* The light flying over them has every blurred tile worked out again, frame by frame */
.lpa-plain .lpa-tile {
  backdrop-filter: none;
}
.lpa-tile:hover {
  background-color: rgb(255 255 255 / 0.4);
}
.dark .lpa-tile {
  background: linear-gradient(150deg, rgb(255 255 255 / 0.115), rgb(255 255 255 / 0.04) 48%, rgb(255 255 255 / 0.07));
  box-shadow:
    inset 0 0 0 1px rgb(255 255 255 / 0.1),
    inset 0 1px 0 0 rgb(255 255 255 / 0.18),
    0 20px 40px -20px rgb(0 0 0 / 0.7);
}
.dark .lpa-tile:hover {
  background-color: rgb(255 255 255 / 0.035);
}
.lpa-tile:focus-visible {
  outline: 2px solid var(--ui-border-inverted);
  outline-offset: 2px;
}
.lpa-bar {
  background: color-mix(in oklab, var(--ui-text) 28%, transparent);
}
</style>
