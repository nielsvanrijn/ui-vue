<script lang="ts">
import type { Component } from 'vue'

export type WorkbenchLogo = string | Component

export interface WorkbenchDetail {
  label: string
  value: string
}

export interface WorkbenchTool {
  id: string
  name: string
  logo?: WorkbenchLogo
  /** What it may do and where – "Read & send · ryan@lumen.co" */
  scope?: string
  /** Its last action, and when */
  last?: string
  when?: string
  details?: WorkbenchDetail[]
}

export interface WorkbenchFile {
  id: string
  name: string
  logo?: WorkbenchLogo
  /** "48 KB", "6 pages" */
  meta?: string
  details?: WorkbenchDetail[]
}

export interface WorkbenchStep {
  id: string
  text?: string
  /** A tool id, "files" or "user" */
  at?: string
  running?: boolean
}

export interface WorkbenchUser {
  name: string
  message: string
  photo?: string
}

export interface WorkbenchAgent {
  id: string
  name: string
  subtitle?: string
  details?: WorkbenchDetail[]
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import FolderIcon from './FolderIcon.vue'
import PixelMark from '../_shared/PixelMark.vue'

export interface AgentWorkbenchProps {
  user: WorkbenchUser
  agent: WorkbenchAgent
  tools?: WorkbenchTool[]
  files?: WorkbenchFile[]
  /** Oldest first – the last three show in the work area, newest on top */
  steps?: WorkbenchStep[]
  /** Id of the file it reads right now */
  reading?: string
  done?: boolean
  title?: string
}

const props = withDefaults(defineProps<AgentWorkbenchProps>(), {
  tools: () => [],
  files: () => [],
  steps: () => [],
  done: false,
})
defineSlots<{ avatar?: () => unknown }>()

// At rest the agent's mark is a small figure; at work every cell blinks in turn
const AGENT_MARK = [0, 1, 0, 1, 1, 1, 1, 0, 1]

const uid = useId()
const running = computed(() => (props.done ? undefined : [...props.steps].reverse().find(s => s.running)))
const recent = computed(() => props.steps.slice(-3).reverse())
const shownTools = computed(() => (props.tools.length > 4 ? props.tools.slice(0, 3) : props.tools))
const moreTools = computed(() => (props.tools.length > 4 ? props.tools.length - 3 : 0))
const shownFiles = computed(() => (props.files.length > 4 ? props.files.slice(0, 3) : props.files))
const moreFiles = computed(() => (props.files.length > 4 ? props.files.length - 3 : 0))

function toolState(t: WorkbenchTool) {
  if (running.value?.at === t.id) return 'calling'
  return props.steps.some(s => s.at === t.id && !s.running) ? 'used' : 'ready'
}
const TOOL_BADGE = {
  calling: { label: 'Calling', cls: 'awb-tag-brand' },
  used: { label: 'Used', cls: 'awb-tag-ok' },
  ready: { label: 'Ready', cls: '' },
} as const

function logoOf(at?: string): WorkbenchLogo | 'files' | 'user' | undefined {
  if (at === 'files' || at === 'user') return at
  return props.tools.find(t => t.id === at)?.logo
}

const photoBroken = ref(false)
watch(() => props.user.photo, () => (photoBroken.value = false))

// Connectors are measured from the cards, so any width or zoom works
const root = ref<HTMLElement>()
const svgEl = ref<SVGSVGElement>()
const userEl = ref<HTMLElement>()
const agentEl = ref<HTMLElement>()
const filesEl = ref<HTMLElement>()
const toolEls = ref<HTMLElement[]>([])
type Link = { id: string, d: string, ends: [number, number][] }
const links = ref<Link[]>([])
const lengths = ref<Record<string, number>>({})
const stacked = ref(false)

function measure() {
  const r = root.value
  const a = agentEl.value
  if (!r || !a) return
  stacked.value = r.offsetWidth < 720
  if (stacked.value) {
    links.value = []
    return
  }
  const o = r.getBoundingClientRect()
  const rel = (el: HTMLElement) => {
    const b = el.getBoundingClientRect()
    return { l: b.left - o.left, t: b.top - o.top, r: b.right - o.left, b: b.bottom - o.top, w: b.width, h: b.height }
  }
  const A = rel(a)
  const out: Link[] = []
  const y = A.t + A.h / 2
  if (userEl.value) {
    const U = rel(userEl.value)
    out.push({ id: 'user', d: `M${U.r} ${y} L${A.l} ${y}`, ends: [[U.r, y], [A.l, y]] })
  }
  if (filesEl.value) {
    const F = rel(filesEl.value)
    out.push({ id: 'files', d: `M${A.r} ${y} L${F.l} ${y}`, ends: [[A.r, y], [F.l, y]] })
  }
  const els = toolEls.value.filter(Boolean)
  els.forEach((el, k) => {
    const T = rel(el)
    const n = els.length
    const ex = T.l + T.w / 2
    const spread = A.l + A.w * (n === 1 ? 0.5 : 0.25 + (0.5 * k) / (n - 1))
    // A tool right below the agent gets a straight line
    const sx = Math.abs(ex - spread) < A.w * 0.15 ? ex : spread
    const sy = A.b
    const ey = T.t
    const my = sy + (ey - sy) / 2
    const dir = Math.sign(ex - sx)
    const rr = Math.min(10, Math.abs(ex - sx) / 2, (ey - sy) / 2)
    const d = dir === 0
      ? `M${sx} ${sy} L${ex} ${ey}`
      : `M${sx} ${sy} L${sx} ${my - rr} Q${sx} ${my} ${sx + dir * rr} ${my} L${ex - dir * rr} ${my} Q${ex} ${my} ${ex} ${my + rr} L${ex} ${ey}`
    out.push({ id: el.dataset.tool!, d, ends: [[sx, sy], [ex, ey]] })
  })
  links.value = out
  nextTick(() => {
    const m: Record<string, number> = {}
    svgEl.value?.querySelectorAll<SVGPathElement>('path[data-link]').forEach(p => (m[p.dataset.link!] = p.getTotalLength()))
    lengths.value = m
  })
}

let ro: ResizeObserver | undefined
onMounted(() => {
  measure()
  if (typeof ResizeObserver !== 'undefined' && root.value) {
    ro = new ResizeObserver(measure)
    ro.observe(root.value)
  }
})
onBeforeUnmount(() => ro?.disconnect())
watch(() => [props.tools.length, props.files.length, props.steps.length], () => nextTick(measure))

const activeLink = computed(() => {
  const at = running.value?.at
  if (!at) return null
  if (at === 'user' || at === 'files') return at
  return shownTools.value.some(t => t.id === at) ? at : null
})

// A light of 8 stacked, see-through strokes runs the wire once per loop: brightest at its head
function lightStyle(id: string) {
  const L = lengths.value[id] ?? 0
  const len = Math.min(L * 0.7, 72)
  return { '--L': L, '--len': len, '--dur': `${Math.max(700, L * 4)}ms` }
}

// One info card at a time
const info = ref<string | null>(null)
function setInfo(id: string, open: boolean) {
  info.value = open ? id : info.value === id ? null : info.value
}
const stepsAt = (id: string) => props.steps.filter(s => s.at === id && s.text)
const toolsUsed = computed(() => props.tools.filter(t => props.steps.some(s => s.at === t.id)))
</script>

<template>
  <section
    ref="root"
    class="awb relative w-full text-[13px] leading-5 tabular-nums"
    :aria-label="title ?? `${agent.name} at work`"
    :data-stacked="stacked || undefined"
  >
    <svg v-if="links.length" ref="svgEl" class="pointer-events-none absolute inset-0 z-1 overflow-visible" width="100%" height="100%" aria-hidden="true">
      <g v-for="l in links" :key="l.id" :class="activeLink === l.id && 'awb-on'">
        <path :d="l.d" class="awb-line" :data-link="l.id" />
        <g v-if="activeLink === l.id && lengths[l.id]" :key="`${l.id}-${running?.id}`" class="awb-light" :style="lightStyle(l.id)">
          <path v-for="k in 8" :key="k" :d="l.d" :style="{ '--k': k }" />
        </g>
        <circle v-for="(e, k) in l.ends" :key="k" :cx="e[0]" :cy="e[1]" r="3.25" class="awb-end" />
      </g>
    </svg>

    <div class="awb-top grid items-center">
      <!-- The person who asked -->
      <div ref="userEl" class="awb-card relative px-3.5 pt-3 pb-3.5">
        <div class="mb-2.5 flex items-center gap-2">
          <slot name="avatar">
            <img
              v-if="user.photo && !photoBroken"
              :src="user.photo"
              alt=""
              class="awb-avatar size-6.5 shrink-0 rounded-full object-cover"
              @error="photoBroken = true"
            >
            <span v-else class="awb-avatar grid size-6.5 shrink-0 place-items-center rounded-full text-(--awb-hi)"><PixelMark :size="12" :radius="0.75" /></span>
          </slot>
          <span class="truncate font-medium text-(--awb-hi)" :title="user.name">{{ user.name }}</span>
        </div>
        <p class="awb-well m-0 line-clamp-4 rounded-[4px_10px_10px_10px] px-2.5 py-2 text-(--awb-text)" :title="user.message">{{ user.message }}</p>
      </div>

      <!-- The agent and its work area -->
      <div ref="agentEl" class="awb-card relative px-3.5 pt-3 pb-3.5">
        <UPopover :open="info === 'agent'" :content="{ align: 'start', sideOffset: 8 }" @update:open="(o: boolean) => setInfo('agent', o)">
          <button type="button" class="mb-2.5 flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-primary" :aria-label="`${agent.name} details`">
            <span class="awb-card grid size-6.5 shrink-0 place-items-center rounded-[7px]! text-(--awb-mark)" aria-hidden="true">
              <PixelMark :cells="AGENT_MARK" :size="16" :twinkle="!done && !!running" twinkle-all order="reading" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate leading-4 font-medium text-(--awb-hi)">{{ agent.name }}</span>
              <span v-if="agent.subtitle" class="block truncate text-[12px] leading-4 text-(--awb-dim)" :title="agent.subtitle">{{ agent.subtitle }}</span>
            </span>
            <span
              class="awb-tag flex h-5.5 shrink-0 items-center rounded-md! px-2! text-[12px]! leading-5!"
              :style="{ gap: done ? '4px' : '6px' }"
              :class="done ? 'awb-tag-ok' : 'awb-tag-brand'"
            >
              <svg v-if="!done && running" class="awb-spin size-3" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-opacity=".25" stroke-width="2.5" />
                <path d="M12 3.5A8.5 8.5 0 0 1 20.5 12" stroke="currentColor" stroke-linecap="round" stroke-width="2.5" />
              </svg>
              <svg v-else-if="done" class="size-3" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
              {{ done ? 'Done' : running ? 'Working' : 'Idle' }}
            </span>
          </button>
          <template #content>
            <div class="awb-info w-72 p-3 text-[12px]">
              <p class="m-0 font-medium text-highlighted">{{ agent.name }}</p>
              <p v-if="agent.subtitle" class="m-0 mb-2 text-dimmed">{{ agent.subtitle }}</p>
              <dl v-if="agent.details?.length" class="m-0 mb-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <template v-for="d in agent.details" :key="d.label"><dt class="text-dimmed">{{ d.label }}</dt><dd class="m-0 truncate text-default">{{ d.value }}</dd></template>
              </dl>
              <p class="m-0 text-dimmed">Now</p>
              <p class="m-0 mb-2 text-default">{{ done ? 'Finished' : running?.text ?? 'Waiting for a request' }}</p>
              <template v-if="steps.length">
                <p class="m-0 text-dimmed">Steps</p>
                <ol class="m-0 mb-2 list-inside list-decimal p-0 text-default">
                  <li v-for="s in steps" :key="s.id" class="truncate">{{ s.text || (s.running ? 'Working…' : 'Done') }}</li>
                </ol>
              </template>
              <template v-if="toolsUsed.length">
                <p class="m-0 text-dimmed">Tools used</p>
                <p class="m-0 text-default">{{ toolsUsed.map(t => t.name).join(', ') }}</p>
              </template>
            </div>
          </template>
        </UPopover>

        <ol class="awb-well awb-work m-0 list-none rounded-lg px-2.5 py-1.5" aria-live="polite" :aria-label="`What ${agent.name} does`">
          <li v-if="!recent.length" class="flex h-6 items-center text-(--awb-dim)">Waiting for a request</li>
          <TransitionGroup name="awb-step">
            <li v-for="s in recent" :key="s.id" class="flex h-6 items-center gap-2">
              <span class="grid size-4 shrink-0 place-items-center" aria-hidden="true">
                <i v-if="s.running && !done" class="awb-ring" />
                <svg v-else class="size-3 text-(--awb-ok)" viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
              </span>
              <span
                class="min-w-0 flex-1 truncate"
                :class="s.running && !done ? 'awb-shine' : 'text-(--awb-dim)'"
                :title="s.text"
              >{{ s.text || (s.running && !done ? 'Working…' : 'Done') }}</span>
              <span v-if="logoOf(s.at) !== 'user'" class="grid size-3.5 shrink-0 place-items-center" aria-hidden="true">
                <FolderIcon v-if="logoOf(s.at) === 'files'" class="w-[13px]" />
                <UIcon v-else-if="typeof logoOf(s.at) === 'string'" :name="logoOf(s.at) as string" class="size-[13px]" />
                <component :is="logoOf(s.at)" v-else-if="logoOf(s.at)" />
              </span>
            </li>
          </TransitionGroup>
        </ol>
      </div>

      <!-- What it was given -->
      <div ref="filesEl" class="awb-card relative px-2.5 pt-3 pb-2.5">
        <div class="mb-2 flex h-8 items-center gap-2.5 pl-1">
          <span class="awb-card grid size-7.5 shrink-0 place-items-center rounded-lg!" aria-hidden="true">
            <FolderIcon class="w-[18px]" />
          </span>
          <span class="min-w-0">
            <span class="block truncate leading-4 font-medium text-(--awb-hi)">Uploaded files</span>
            <span class="block text-[12px] leading-4 text-(--awb-dim)">{{ files.length }} file{{ files.length === 1 ? '' : 's' }}</span>
          </span>
        </div>
        <ul class="m-0 grid list-none grid-cols-[minmax(0,1fr)] p-0">
          <li v-for="f in shownFiles" :key="f.id" class="min-w-0">
            <UPopover :open="info === `file:${f.id}`" :content="{ align: 'start', sideOffset: 6 }" @update:open="(o: boolean) => setInfo(`file:${f.id}`, o)">
              <button
                type="button"
                class="awb-file flex h-7 w-full cursor-pointer items-center gap-2 rounded-md px-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary"
                :data-reading="reading === f.id || undefined"
                :aria-label="`${f.name} details${reading === f.id ? ', reading now' : ''}`"
              >
                <span class="grid size-4 shrink-0 place-items-center" aria-hidden="true">
                  <UIcon v-if="typeof f.logo === 'string'" :name="f.logo" class="size-[15px]" />
                  <span v-else-if="f.logo" class="grid size-[15px]"><component :is="f.logo" /></span>
                  <UIcon v-else name="i-lucide-file" class="size-[15px] text-(--awb-dim)" />
                </span>
                <span class="min-w-0 flex-1 truncate text-(--awb-text)" :title="f.name">{{ f.name }}</span>
                <span v-if="f.meta" class="shrink-0 text-[12px] text-(--awb-dim)">{{ f.meta }}</span>
              </button>
              <template #content>
                <div class="w-60 p-3 text-[12px]">
                  <p class="m-0 mb-2 truncate font-medium text-highlighted">{{ f.name }}</p>
                  <dl class="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                    <template v-for="d in f.details ?? (f.meta ? [{ label: 'Size', value: f.meta }] : [])" :key="d.label"><dt class="text-dimmed">{{ d.label }}</dt><dd class="m-0 truncate">{{ d.value }}</dd></template>
                  </dl>
                </div>
              </template>
            </UPopover>
          </li>
          <li v-if="moreFiles" class="flex h-7 items-center px-1 text-(--awb-dim)">+{{ moreFiles }} more</li>
        </ul>
      </div>
    </div>

    <!-- Its tools -->
    <div v-if="tools.length" class="awb-tools grid" :data-few="tools.length < 3 || undefined" :style="{ '--n': shownTools.length + (moreTools ? 1 : 0) }">
      <div v-for="t in shownTools" :key="t.id" ref="toolEls" class="relative min-w-0" :data-tool="t.id">
        <UPopover :open="info === `tool:${t.id}`" :content="{ align: 'center', sideOffset: 8 }" @update:open="(o: boolean) => setInfo(`tool:${t.id}`, o)">
          <button
            type="button"
            class="awb-card block w-full cursor-pointer px-3.5 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary"
            :aria-label="`${t.name} details, ${TOOL_BADGE[toolState(t)].label}`"
          >
            <span class="mb-2.5 flex h-8 items-start gap-2.5">
              <span class="awb-card mt-px grid size-7.5 shrink-0 place-items-center rounded-lg!" aria-hidden="true">
                <span class="grid size-[17px] place-items-center">
                  <UIcon v-if="typeof t.logo === 'string'" :name="t.logo" class="size-[17px]" />
                  <component :is="t.logo" v-else-if="t.logo" />
                  <UIcon v-else name="i-lucide-wrench" class="size-4 text-(--awb-muted)" />
                </span>
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate leading-4 font-medium text-(--awb-hi)">{{ t.name }}</span>
                <span v-if="t.scope" class="block truncate text-[12px] leading-4 text-(--awb-dim)" :title="t.scope">{{ t.scope }}</span>
              </span>
              <span class="awb-tag shrink-0" :class="TOOL_BADGE[toolState(t)].cls">{{ TOOL_BADGE[toolState(t)].label }}</span>
            </span>
            <span class="flex items-center gap-2 text-[12px]">
              <template v-if="toolState(t) === 'calling'">
                <span class="awb-shine min-w-0 flex-1 truncate" :title="running?.text">{{ running?.text || 'Working…' }}</span>
              </template>
              <template v-else>
                <span class="min-w-0 flex-1 truncate" :class="t.last ? 'text-(--awb-muted)' : 'text-(--awb-dim)'" :title="t.last">{{ t.last || 'Nothing yet' }}</span>
                <span v-if="t.when && t.last" class="shrink-0 text-(--awb-dim)">{{ t.when }}</span>
              </template>
            </span>
          </button>
          <template #content>
            <div class="w-64 p-3 text-[12px]">
              <p class="m-0 font-medium text-highlighted">{{ t.name }}</p>
              <p v-if="t.scope" class="m-0 mb-2 text-dimmed">{{ t.scope }}</p>
              <dl v-if="t.details?.length" class="m-0 mb-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <template v-for="d in t.details" :key="d.label"><dt class="text-dimmed">{{ d.label }}</dt><dd class="m-0 truncate">{{ d.value }}</dd></template>
              </dl>
              <p class="m-0 text-dimmed">For this request</p>
              <ul v-if="stepsAt(t.id).length" class="m-0 list-none p-0">
                <li v-for="s in stepsAt(t.id)" :key="s.id" class="truncate">{{ s.text }}</li>
              </ul>
              <p v-else class="m-0">Nothing yet</p>
            </div>
          </template>
        </UPopover>
      </div>
      <div v-if="moreTools" class="grid place-items-center rounded-xl border border-dashed border-default p-3 text-[12px] text-(--awb-dim)">
        +{{ moreTools }} more tools
      </div>
    </div>
    <span :id="`${uid}-status`" class="sr-only" aria-live="polite">{{ done ? 'Done' : running ? `Working: ${running.text ?? ''}` : '' }}</span>
  </section>
</template>

<style>
.awb {
  container-type: inline-size;
  --awb-brand: #0060e2;
  --awb-hi: var(--ui-text-highlighted);
  --awb-text: rgb(0 0 0 / 0.88);
  --awb-muted: rgb(0 0 0 / 0.61);
  --awb-dim: rgb(0 0 0 / 0.45);
  --awb-card-bg: var(--ui-bg);
  --awb-card-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --awb-well: rgb(0 0 0 / 0.03);
  --awb-edge: rgb(0 0 0 / 0.08);
  --awb-tag-bg: rgb(0 0 0 / 0.05);
  --awb-brand-text: var(--awb-brand);
  --awb-brand-bg: color-mix(in srgb, var(--awb-brand) 6%, transparent);
  --awb-mark: color-mix(in srgb, var(--awb-brand) 78%, transparent);
  --awb-wire: color-mix(in srgb, var(--awb-brand) 22%, transparent);
  --awb-wire-on: color-mix(in srgb, var(--awb-brand) 43%, transparent);
  --awb-port: color-mix(in srgb, var(--awb-brand) 31%, transparent);
  --awb-track: color-mix(in srgb, var(--awb-brand) 19.5%, transparent);
  --awb-glow: color-mix(in srgb, var(--awb-brand) 47%, transparent);
  --awb-ok: #346e4c;
  --awb-ok-bg: rgb(95 200 138 / 0.14);
}
.dark .awb {
  --awb-text: rgb(255 255 255 / 0.9);
  --awb-muted: rgb(255 255 255 / 0.62);
  --awb-dim: rgb(255 255 255 / 0.46);
  --awb-card-bg: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --awb-card-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --awb-well: rgb(255 255 255 / 0.04);
  --awb-edge: rgb(255 255 255 / 0.08);
  --awb-tag-bg: rgb(255 255 255 / 0.07);
  --awb-brand: #4d8dff;
  --awb-brand-text: #8ab4ff;
  --awb-brand-bg: color-mix(in srgb, var(--awb-brand) 12%, transparent);
  --awb-mark: color-mix(in srgb, var(--awb-brand) 85%, transparent);
  --awb-wire: color-mix(in srgb, var(--awb-brand) 28%, transparent);
  --awb-wire-on: color-mix(in srgb, var(--awb-brand) 47%, transparent);
  --awb-port: color-mix(in srgb, var(--awb-brand) 34%, transparent);
  --awb-track: color-mix(in srgb, var(--awb-brand) 21%, transparent);
  --awb-glow: color-mix(in srgb, var(--awb-brand) 51%, transparent);
  --awb-ok: #77d09c;
  --awb-ok-bg: rgb(95 200 138 / 0.18);
}
.awb-card { background: var(--awb-card-bg); border-radius: 12px; box-shadow: var(--awb-card-shadow); }
.awb-avatar { background: var(--awb-card-bg); box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08); }
.awb-well { background: var(--awb-well); box-shadow: inset 0 0 0 0.5px var(--awb-edge); }
.awb-tag {
  border-radius: 5px;
  padding: 0 6px;
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  color: var(--awb-muted);
  background: var(--awb-tag-bg);
  transition: color 240ms, background-color 240ms;
}
.awb-tag-brand { color: var(--awb-brand-text); background: var(--awb-brand-bg); }
.awb-tag-ok { color: var(--awb-ok); background: var(--awb-ok-bg); }
.awb-top { grid-template-columns: minmax(0, 1fr) minmax(0, 1.45fr) minmax(0, 1.1fr); column-gap: 36px; }
.awb-tools { margin-top: 64px; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 16px; }
.awb-tools[data-few] { grid-template-columns: repeat(var(--n), minmax(0, 260px)); justify-content: center; }
.awb-work { min-height: 84px; }
@container (max-width: 719px) {
  .awb-top { grid-template-columns: minmax(0, 1fr); row-gap: 12px; }
  .awb-tools, .awb-tools[data-few] { margin-top: 12px; grid-template-columns: minmax(0, 1fr); gap: 12px; }
}
.awb-line { fill: none; stroke: var(--awb-wire); stroke-width: 1.25; transition: stroke 300ms ease; }
.awb-on .awb-line { stroke: var(--awb-wire-on); }
.awb-end { fill: var(--awb-card-bg); stroke: var(--awb-port); stroke-width: 1.5; transition: stroke 300ms ease; }
.awb-on .awb-end { stroke: var(--awb-mark); }
.awb-light { filter: drop-shadow(0 0 3px var(--awb-glow)); }
.awb-light path {
  fill: none;
  stroke: var(--awb-mark);
  stroke-width: 2;
  stroke-opacity: 0.3;
  stroke-dasharray: calc(var(--len) * var(--k) / 8 * 1px) calc((var(--L) + 2 * var(--len)) * 1px);
  animation: awb-run var(--dur) cubic-bezier(0.45, 0, 0.25, 1) infinite;
}
.awb-file { transition: background-color 240ms; }
.awb-file[data-reading] { background: var(--awb-brand-bg); }
.awb-ring { width: 12px; height: 12px; border-radius: 50%; border: 1px solid var(--awb-track); border-top-color: var(--awb-mark); animation: awb-spin 800ms linear infinite; }
.awb-spin { animation: awb-spin 900ms linear infinite; }
.awb-step-enter-active { animation: awb-in 320ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.awb-step-leave-active { display: none; }
.awb-shine {
  color: var(--awb-text);
  background: linear-gradient(90deg, var(--awb-muted) 0, var(--awb-muted) 35%, var(--awb-hi) 50%, var(--awb-muted) 65%, var(--awb-muted) 100%) 100% 0 / 260% 100%;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: awb-sweep 2s linear infinite;
}
.awb-info { animation: awb-info 180ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
@keyframes awb-run {
  from { stroke-dashoffset: calc(var(--len) * var(--k) / 8 * 1px); }
  to { stroke-dashoffset: calc((var(--len) * var(--k) / 8 - var(--L) - var(--len)) * 1px); }
}
@keyframes awb-in { from { opacity: 0; transform: translateY(-8px); } }
@keyframes awb-spin { to { transform: rotate(360deg); } }
@keyframes awb-sweep { to { background-position: 0 0; } }
@keyframes awb-info { from { opacity: 0; transform: translateY(4px); } }
@media (prefers-reduced-motion: reduce) {
  .awb *, .awb *::after { animation: none !important; transition: none !important; }
  .awb-light { display: none; }
}
</style>
