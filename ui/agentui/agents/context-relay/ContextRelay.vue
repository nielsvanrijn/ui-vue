<script lang="ts">
import type { RelayStatus } from './relay'

const STATUS: Record<RelayStatus, { label: string, icon: string, tone: string }> = {
  'working': { label: 'Working', icon: 'i-lucide-loader-circle', tone: 'blue' },
  'handing-off': { label: 'Handing off', icon: 'i-lucide-arrow-right', tone: 'warn' },
  'retired': { label: 'Retired', icon: 'i-lucide-check', tone: 'gray' },
  'idle': { label: 'Idle', icon: 'i-lucide-loader', tone: 'gray' },
  'done': { label: 'Done', icon: 'i-hugeicons-tick-02', tone: 'green' },
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import RelayMark from './RelayMark.vue'
import { formatK, KIND_ICON, type RelayHandoff, type RelayInstance, type RelayTag, type RelayTask } from './relay'

const props = withDefaults(defineProps<{
  /** One lane each, left to right */
  instances: RelayInstance[]
  /** Each sits in its owner's queue; change the owner and it slides across */
  tasks: RelayTask[]
  /** The note lands on top of the new instance's queue */
  handoffs?: RelayHandoff[]
  /** Lanes to keep room for – empty ones show a slot for the next instance */
  slots?: number
  /** Where the context bar turns orange, 0–1 */
  warnAt?: number
  /** The component's name for screen readers */
  title?: string
}>(), {
  handoffs: () => [],
  slots: 0,
  warnAt: 0.8,
  title: 'Context relay',
})

const lanes = computed(() => {
  const n = Math.max(props.slots, props.instances.length, 1)
  return Array.from({ length: n }, (_, i) => props.instances[i] ?? null)
})
const byId = computed(() => new Map(props.instances.map(i => [i.id, i])))

function laneTasks(id: string) {
  return props.tasks.filter(t => t.owner === id)
}
function openCount(id: string) {
  return laneTasks(id).filter(t => t.status !== 'done').length
}
function noteFor(id: string) {
  return props.handoffs.find(h => h.to === id)
}
function share(inst: RelayInstance) {
  return inst.limit > 0 ? Math.min(1, inst.used / inst.limit) : 0
}
function tone(inst: RelayInstance) {
  if (inst.status === 'retired') return 'retired'
  const s = share(inst)
  return s >= 0.95 ? 'full' : s >= props.warnAt ? 'warn' : 'ok'
}

// The quiet line under the bar: what it works on, or where its tasks came from and went
function footer(inst: RelayInstance) {
  const out = props.handoffs.find(h => h.from === inst.id)
  const into = noteFor(inst.id)
  if (inst.status === 'retired' && out) {
    const n = props.tasks.filter(t => t.owner === out.to).length
    return `Handed ${n} task${n === 1 ? '' : 's'} to ${byId.value.get(out.to)?.name ?? 'the next instance'}`
  }
  if (inst.status === 'handing-off' && out) {
    const open = openCount(inst.id)
    return `Passing ${open} task${open === 1 ? '' : 's'} on`
  }
  const working = laneTasks(inst.id).find(t => t.status === 'working')
  if (working) return working.title
  if (inst.status === 'done' || inst.status === 'handing-off') return laneTasks(inst.id).filter(t => t.status === 'done').at(-1)?.title
  if (into) return `Picked up from ${byId.value.get(into.from)?.name ?? 'the last instance'}`
  return undefined
}

function linkOn(i: number) {
  const a = lanes.value[i]
  const b = lanes.value[i + 1]
  if (!a) return false
  return a.status === 'handing-off' || (!!b && props.handoffs.some(h => h.from === a.id && h.to === b.id))
}

function tag(t: string | RelayTag): RelayTag {
  return typeof t === 'string' ? { label: t } : t
}

function cardLabel(inst: RelayInstance) {
  const status = STATUS[inst.status ?? 'idle'].label
  return `${inst.name}${inst.model ? `, ${inst.model}` : ''}: ${status}, context ${formatK(inst.used)} of ${formatK(inst.limit)}`
}

// A polite line when one instance hands off to the next
const announce = ref('')
watch(() => props.handoffs.length, (n, was) => {
  if (n <= was) return
  const h = props.handoffs[n - 1]!
  announce.value = `${byId.value.get(h.from)?.name ?? h.from} handed off to ${byId.value.get(h.to)?.name ?? h.to}`
})

// Tasks that change owner lift, arc across and land in their new lane, one after another
const root = ref<HTMLElement>()
const taskEls = new Map<string, HTMLElement>()
function setTaskEl(id: string, el: unknown) {
  if (el instanceof HTMLElement) taskEls.set(id, el)
  else taskEls.delete(id)
}
const ghosts: HTMLElement[] = []
watch(
  () => props.tasks.map(t => [t.id, t.owner] as const),
  async (next, prev) => {
    if (!prev || !root.value || typeof window === 'undefined') return
    const before = new Map(prev)
    const moved = next.filter(([id, owner]) => before.has(id) && before.get(id) !== owner).map(([id]) => id)
    if (!moved.length) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Rects in the old lanes are read before Vue patches the DOM
    const from = new Map(moved.map(id => [id, taskEls.get(id)?.getBoundingClientRect()]))
    await nextTick()
    if (reduce) return
    const base = root.value.getBoundingClientRect()
    const css = getComputedStyle(root.value)
    const rest = css.getPropertyValue('--crl-task-sh')
    const lift = css.getPropertyValue('--crl-lift-sh')
    moved.forEach((id, k) => {
      const el = taskEls.get(id)
      const a = from.get(id)
      if (!el || !a) return
      const b = el.getBoundingClientRect()
      const ghost = el.cloneNode(true) as HTMLElement
      ghost.removeAttribute('id')
      ghost.setAttribute('aria-hidden', 'true')
      Object.assign(ghost.style, {
        position: 'absolute', left: `${b.left - base.left}px`, top: `${b.top - base.top}px`,
        width: `${b.width}px`, height: `${b.height}px`, margin: '0', zIndex: '5', pointerEvents: 'none', listStyle: 'none',
      })
      root.value!.appendChild(ghost)
      ghosts.push(ghost)
      el.style.opacity = '0'
      const timing = { duration: 720, delay: k * 90, fill: 'both' as const }
      const move = ghost.animate([
        { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` },
        { transform: 'none' },
      ], { ...timing, easing: 'cubic-bezier(0.45, 0, 0.2, 1)' })
      const ease = 'cubic-bezier(0.37, 0, 0.63, 1)'
      ghost.animate([
        { translate: '0', scale: '1', boxShadow: rest, easing: ease },
        { translate: '0 -14px', scale: '1.03', boxShadow: lift, offset: 0.5, easing: ease },
        { translate: '0', scale: '1', boxShadow: rest },
      ], timing)
      const done = () => {
        el.style.opacity = ''
        ghost.remove()
      }
      move.onfinish = done
      move.oncancel = done
    })
  },
  { flush: 'pre' },
)
onBeforeUnmount(() => ghosts.forEach(g => g.remove()))
</script>

<template>
  <div ref="root" class="crl @container relative w-full min-w-0" role="group" :aria-label="title">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <div class="flex items-start @max-[520px]:flex-col @max-[520px]:items-stretch">
      <template v-for="(inst, i) in lanes" :key="inst?.id ?? `slot-${i}`">
        <section class="flex min-w-0 flex-1 flex-col gap-2.5 @max-[520px]:w-full">
          <!-- Instance card -->
          <div
            v-if="inst"
            :key="`card-${inst.id}`"
            class="crl-card flex h-[115px] flex-col gap-1.5 rounded-lg px-2.5 pt-2.5 pb-[9px]"
            :data-retired="inst.status === 'retired' || undefined"
            role="img"
            :aria-label="cardLabel(inst)"
          >
            <div class="flex h-[30px] items-center gap-2">
              <span class="crl-card grid size-[22px] shrink-0 place-items-center self-center rounded-md">
                <RelayMark :id="inst.id" :size="12" :pattern="inst.pattern" :color="inst.color ?? 'var(--crl-mark)'" :working="inst.status === 'working'" />
              </span>
              <span class="flex min-w-0 flex-1 flex-col self-start">
                <span class="truncate text-[13px]/4 font-medium text-(--crl-hi)">{{ inst.name }}</span>
                <span v-if="inst.model" class="flex h-3.5 min-w-0 items-center gap-1 text-[11px]/3.5 text-(--crl-t46)">
                  <UIcon v-if="inst.modelLogo" :name="inst.modelLogo" class="size-2.5 shrink-0" :class="inst.modelLogoClass" />
                  <span class="truncate">{{ inst.model }}</span>
                </span>
              </span>
              <span
                class="crl-badge inline-flex h-[18px] shrink-0 items-center gap-1 self-start rounded pr-1.5 pl-1 text-[11px]/4 font-medium"
                :data-tone="STATUS[inst.status ?? 'idle'].tone"
              >
                <UIcon :name="STATUS[inst.status ?? 'idle'].icon" class="size-3 shrink-0" :class="inst.status === 'working' && 'crl-spin'" />
                {{ STATUS[inst.status ?? 'idle'].label }}
              </span>
            </div>
            <p
              class="crl-activity m-0 truncate text-[12px]/4"
              :data-tone="inst.status === 'handing-off' ? 'warn' : undefined"
              :data-shine="inst.status === 'working' || inst.status === 'handing-off' || undefined"
              :title="inst.activity"
            >
              {{ inst.activity || ' ' }}
            </p>
            <div class="grid h-3.5 grid-cols-[1fr_auto] items-center gap-2">
              <span class="relative h-[3px] rounded-xs bg-(--crl-t7)">
                <i
                  class="crl-bar absolute inset-y-0 left-0 rounded-xs"
                  :data-tone="tone(inst)"
                  :style="{ width: `${share(inst) * 100}%` }"
                />
                <i class="crl-tick absolute -top-[2.5px] h-2 w-px" :style="{ left: `${warnAt * 100}%` }" />
              </span>
              <span
                class="text-[11px]/3.5 tabular-nums transition-colors duration-300"
                :class="tone(inst) === 'warn' ? 'text-(--crl-warn)' : tone(inst) === 'full' ? 'text-error' : 'text-(--crl-t46)'"
              >{{ formatK(inst.used) }} / {{ formatK(inst.limit) }}</span>
            </div>
            <div class="h-[18px] pt-0.5">
              <span v-if="footer(inst)" class="flex min-w-0 items-center gap-1 text-[11px]/3.5 text-(--crl-t46)" :title="footer(inst)">
                <UIcon name="i-lucide-corner-down-right" class="crl-last size-[11px] shrink-0" />
                <span class="truncate">{{ footer(inst) }}</span>
              </span>
            </div>
          </div>
          <p
            v-else
            class="crl-slot m-0 grid h-[115px] place-items-center rounded-lg p-3 text-center text-[12px]/4 text-(--crl-t46)"
          >
            Fresh instance – starts when the context runs full
          </p>

          <!-- Task queue -->
          <div class="crl-queue flex h-[450px] flex-col rounded-[14px] bg-(--crl-tray) p-1 @max-[520px]:h-auto @max-[520px]:max-h-[320px]">
            <div class="grid h-7 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 pr-[5px] pl-[9px] text-[11.5px]/5 font-medium text-(--crl-t46)">
              <UIcon name="i-hugeicons-left-to-right-list-bullet" class="crl-qicon size-3" />
              <span>Task queue</span>
              <span class="grid h-[18px] min-w-[18px] place-items-center justify-self-end rounded-md bg-(--crl-t7) px-[5px] text-[11px]/[11px] font-medium text-(--crl-t62) tabular-nums">{{ inst ? openCount(inst.id) : 0 }}</span>
            </div>
            <ul
              v-if="inst"
              class="m-0 grid min-h-0 list-none content-start gap-1 overflow-hidden p-0"
              :aria-label="`Task queue of ${inst.name}`"
            >
              <li
                v-if="noteFor(inst.id)"
                :key="`note-${inst.id}`"
                class="crl-note grid shrink-0 gap-[3px] rounded-[10px] px-2.5 py-2"
              >
                <span class="text-[12px]/4 font-medium text-(--crl-blue)">Handoff note</span>
                <span class="truncate text-[12px]/4 text-(--crl-t9)" :title="noteFor(inst.id)!.summary">
                  {{ noteFor(inst.id)!.summary }}
                </span>
                <span class="flex h-[18px] items-center gap-[5px] text-[11px]/[15px] text-(--crl-t46)">
                  <UIcon name="i-lucide-file-text" class="size-3 shrink-0" />
                  <span class="min-w-0 flex-1 truncate">From {{ byId.get(noteFor(inst.id)!.from)?.name ?? noteFor(inst.id)!.from }}</span>
                  <span v-if="noteFor(inst.id)!.tokens != null" class="crl-tokens">
                    <UIcon name="i-lucide-database" class="size-[11px] shrink-0 text-(--crl-t46)" />{{ formatK(noteFor(inst.id)!.tokens!) }}
                  </span>
                </span>
              </li>
              <li
                v-for="t in laneTasks(inst.id)"
                :key="t.id"
                :ref="el => setTaskEl(t.id, el)"
                class="crl-task grid shrink-0 gap-[3px] rounded-[10px] px-2.5 py-2"
                :data-done="t.status === 'done' || undefined"
              >
                <span class="truncate text-[12px]/4 font-[450] text-(--crl-t9)" :title="t.title">{{ t.title }}</span>
                <span v-if="t.source" class="flex h-[15px] min-w-0 items-center gap-[5px] text-[11px]/[15px] text-(--crl-t46)" :title="t.source">
                  <UIcon :name="t.icon ?? KIND_ICON[t.kind ?? 'web']" class="crl-ticon size-3 shrink-0" :class="t.iconClass" />
                  <span class="truncate">{{ t.source }}</span>
                </span>
                <span class="mt-[3px] flex h-[18px] items-center gap-1">
                  <span v-if="t.status === 'done'" class="crl-badge inline-flex h-[18px] items-center gap-1 rounded-md pr-1.5 pl-1 text-[10.5px]/[18px] font-medium" data-tone="green">
                    <svg class="size-[11px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 14l3.5 3.5L19 6.5" /></svg>Done
                  </span>
                  <span v-else-if="t.status === 'working'" class="crl-badge inline-flex h-[18px] items-center gap-1 rounded-md pr-1.5 pl-1 text-[10.5px]/[18px] font-medium" data-tone="blue">
                    <UIcon name="i-lucide-loader-circle" class="crl-spin size-[11px]" />Working
                  </span>
                  <span
                    v-for="g in (t.tags ?? []).slice(0, 2).map(tag)"
                    :key="g.label"
                    class="inline-flex h-[18px] min-w-0 items-center truncate rounded-md px-1.5 text-[10.5px]/[18px] font-medium"
                    :class="!g.color && 'bg-(--crl-t7) text-(--crl-t62)'"
                    :style="g.color ? { color: g.color, background: `color-mix(in srgb, ${g.color} 12%, transparent)` } : undefined"
                  >{{ g.label }}</span>
                  <span v-if="t.tokens != null" class="crl-tokens ml-auto">
                    <UIcon name="i-lucide-database" class="size-[11px] shrink-0 text-(--crl-t46)" />{{ formatK(t.tokens) }}
                  </span>
                </span>
              </li>
            </ul>
          </div>
        </section>

        <!-- The line to the next lane -->
        <div
          v-if="i < lanes.length - 1"
          class="crl-link relative h-[115px] w-[88px] shrink-0 @max-[520px]:h-12 @max-[520px]:w-full"
          :data-on="linkOn(i) || undefined"
          :data-live="inst?.status === 'handing-off' || undefined"
          aria-hidden="true"
        >
          <svg class="crl-h absolute inset-0 size-full overflow-visible" fill="none" stroke-width="1.5">
            <line x1="0" y1="58" x2="100%" y2="58" class="crl-base" />
            <line x1="0" y1="58" x2="100%" y2="58" pathLength="1" class="crl-fill" />
            <line x1="0" y1="58" x2="100%" y2="58" pathLength="1" class="crl-run" />
            <circle cx="0" cy="58" r="3" class="crl-end" />
            <circle cx="100%" cy="58" r="3" class="crl-end crl-end-b" />
          </svg>
          <svg class="crl-v absolute inset-0 size-full overflow-visible" fill="none" stroke-width="1.5">
            <line x1="50%" y1="0" x2="50%" y2="100%" class="crl-base" />
            <line x1="50%" y1="0" x2="50%" y2="100%" pathLength="1" class="crl-fill" />
            <line x1="50%" y1="0" x2="50%" y2="100%" pathLength="1" class="crl-run" />
          </svg>
          <span class="crl-pill">Handoff</span>
        </div>
      </template>
    </div>
  </div>
</template>

<style>
.crl {
  --crl-hi: #000;
  --crl-t9: rgb(0 0 0 / 0.88);
  --crl-t62: rgb(0 0 0 / 0.61);
  --crl-t46: rgb(0 0 0 / 0.45);
  --crl-t7: rgb(0 0 0 / 0.06);
  --crl-bar-retired: rgb(0 0 0 / 0.18);
  --crl-tick: rgb(0 0 0 / 0.25);
  --crl-card: #fff;
  --crl-card-sh: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --crl-task-sh: 0 0 0 1px rgb(0 0 0 / 0.06), 0 1px 2px rgb(0 0 0 / 0.04);
  --crl-lift-sh: 0 0 0 1px rgb(0 0 0 / 0.06), 0 16px 30px -12px rgb(0 0 0 / 0.25);
  --crl-tray: #f4f4f5;
  --crl-slot-sh: inset 0 1px 3px rgb(0 0 0 / 0.08), inset 0 0 0 1px rgb(0 0 0 / 0.04);
  --crl-blue: rgb(0 109 203 / 0.95);
  --crl-blue-bg: rgb(0 143 245 / 0.1);
  --crl-mark: rgb(0 96 226 / 0.78);
  --crl-bar: rgb(0 96 226 / 0.78);
  --crl-warn: #b25e00;
  --crl-warn-bg: rgb(255 156 0 / 0.16);
  --crl-warn-bar: #f28a2e;
  --crl-warn-shine: #e0a35c;
  --crl-shine: #000;
  --crl-green: rgb(0 125 46 / 0.88);
  --crl-green-bg: rgb(0 164 51 / 0.1);
  --crl-note-bg: #f5f9fd;
  --crl-note-sh: 0 0 0 1px rgb(0 109 203 / 0.085), 0 1px 2px rgb(0 109 203 / 0.11);
  --crl-line: rgb(0 0 0 / 0.14);
  --crl-line-on: #80c8fe;
  --crl-run: #0190fe;
  --crl-pill: #f2f2f2;
  --crl-pill-on: #e4f0fa;
}
.dark .crl {
  --crl-hi: #fff;
  --crl-t9: rgb(255 255 255 / 0.9);
  --crl-t62: rgb(255 255 255 / 0.62);
  --crl-t46: rgb(255 255 255 / 0.46);
  --crl-t7: rgb(255 255 255 / 0.07);
  --crl-bar-retired: rgb(255 255 255 / 0.2);
  --crl-tick: rgb(255 255 255 / 0.25);
  --crl-card: #1c1c1e;
  --crl-card-sh: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --crl-task-sh: 0 0 0 1px rgb(255 255 255 / 0.07), 0 1px 2px rgb(0 0 0 / 0.4);
  --crl-lift-sh: 0 0 0 1px rgb(255 255 255 / 0.1), 0 16px 30px -12px rgb(0 0 0 / 0.7);
  --crl-tray: #161618;
  --crl-slot-sh: inset 0 1px 4px rgb(0 0 0 / 0.5), inset 0 0 0 1px rgb(255 255 255 / 0.05);
  --crl-blue: #6cbcff;
  --crl-blue-bg: rgb(79 176 254 / 0.14);
  --crl-mark: rgb(77 141 255 / 0.85);
  --crl-bar: rgb(77 141 255 / 0.85);
  --crl-warn: #ffb35c;
  --crl-warn-bg: rgb(255 170 60 / 0.16);
  --crl-warn-bar: #f2a15c;
  --crl-warn-shine: #996f40;
  --crl-shine: #fff;
  --crl-green: #6fd398;
  --crl-green-bg: rgb(70 200 120 / 0.14);
  --crl-note-bg: #1f2227;
  --crl-note-sh: 0 0 0 1px rgb(108 188 255 / 0.09), 0 1px 2px rgb(108 188 255 / 0.12);
  --crl-line: rgb(255 255 255 / 0.16);
  --crl-line-on: #36668e;
  --crl-run: #4fb0fe;
  --crl-pill: #272729;
  --crl-pill-on: #252e37;
}
.crl-card { background: var(--crl-card); box-shadow: var(--crl-card-sh); }
section > .crl-card {
  transition: opacity 0.4s;
  animation: crl-in 420ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards;
}
section > .crl-card[data-retired] { opacity: 0.62; }
@keyframes crl-in { from { opacity: 0; transform: translateY(6px) scale(0.98); } }
.crl-slot { background: var(--crl-tray); box-shadow: var(--crl-slot-sh); }

.crl-badge[data-tone='blue'] { color: var(--crl-blue); background: var(--crl-blue-bg); }
.crl-badge[data-tone='warn'] { color: var(--crl-warn); background: var(--crl-warn-bg); }
.crl-badge[data-tone='green'] { color: var(--crl-green); background: var(--crl-green-bg); }
.crl-badge[data-tone='gray'] { color: var(--crl-t62); background: var(--crl-t7); }
.crl-spin { --icon-stroke: 2.5; animation: crl-spin 0.9s linear infinite; }
.crl-last, .crl-qicon { --icon-stroke: 1.8; }
.crl-ticon { --icon-stroke: 1.6; }
@keyframes crl-spin { to { transform: rotate(360deg); } }

.crl-activity { --crl-c: var(--crl-t62); --crl-s: var(--crl-shine); color: var(--crl-c); }
.crl-activity[data-tone='warn'] { --crl-c: var(--crl-warn); --crl-s: var(--crl-warn-shine); }
.crl-activity[data-shine] {
  background: linear-gradient(90deg, var(--crl-c) 0, var(--crl-c) 35%, var(--crl-s) 50%, var(--crl-c) 65%, var(--crl-c) 100%) 0 0 / 260% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: crl-shine 2s linear infinite;
}
@keyframes crl-shine { from { background-position-x: 100%; } to { background-position-x: 0; } }

.crl-bar { background: var(--crl-bar); transition: width 0.8s cubic-bezier(0.32, 0.72, 0.24, 1), background-color 0.4s; }
.crl-bar[data-tone='warn'] { background: var(--crl-warn-bar); }
.crl-bar[data-tone='full'] { background: var(--ui-error); }
.crl-bar[data-tone='retired'] { background: var(--crl-bar-retired); }
.crl-tick { background: var(--crl-tick); }

.crl-queue { mask-image: linear-gradient(to bottom, #000 calc(100% - 120px), transparent); }
.crl-task { background: var(--crl-card); box-shadow: var(--crl-task-sh); transition: opacity 0.3s; }
.crl-task[data-done] { opacity: 0.6; }
.crl-tokens {
  display: inline-flex; flex-shrink: 0; align-items: center; gap: 4px; padding-left: 6px;
  font-size: 11px; line-height: 18px; font-weight: 500; color: var(--crl-t62); font-variant-numeric: tabular-nums;
}
.crl-note {
  background: var(--crl-note-bg); box-shadow: var(--crl-note-sh);
  animation: crl-drop 460ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards;
}
@keyframes crl-drop { from { opacity: 0; transform: translateY(-6px) scale(0.97); } }

.crl-link .crl-base { stroke: var(--crl-line); }
.crl-link .crl-fill {
  stroke: var(--crl-line-on); stroke-dasharray: 1 1; stroke-dashoffset: 1;
  transition: stroke-dashoffset 0.76s cubic-bezier(0.65, 0, 0.35, 1);
}
.crl-link .crl-run { stroke: var(--crl-run); stroke-dasharray: 0.24 1; stroke-dashoffset: 0.24; opacity: 0; }
.crl-link .crl-end { stroke: var(--crl-line); fill: var(--crl-card); transition: stroke 0.3s; }
.crl-link .crl-end-b { transition-delay: 0.62s; }
.crl-link[data-on] .crl-fill { stroke-dashoffset: 0; }
.crl-link[data-on] .crl-end { stroke: var(--crl-line-on); }
.crl-link[data-on] .crl-end-b { animation: crl-ping 520ms 620ms ease-out; }
.crl-link[data-live] .crl-run { opacity: 1; animation: crl-run 1.1s cubic-bezier(0.45, 0, 0.3, 1) infinite; }
@keyframes crl-ping { 40% { r: 4.5px; } }
@keyframes crl-run { from { stroke-dashoffset: 0.24; } to { stroke-dashoffset: -1; } }
.crl-pill {
  position: absolute; left: 50%; top: 58px; transform: translate(-50%, -50%);
  height: 20px; display: inline-flex; align-items: center; padding: 0 7px; border-radius: 6px;
  font-size: 11px; line-height: 11px; font-weight: 500; color: var(--crl-t46); background: var(--crl-pill);
  transition: background-color 0.36s 0.3s, color 0.36s 0.3s;
}
.crl-link[data-on] .crl-pill {
  color: var(--crl-blue); background: var(--crl-pill-on);
  animation: crl-tag-on 420ms 300ms cubic-bezier(0.32, 0.72, 0.24, 1);
}
@keyframes crl-tag-on { 50% { transform: translate(-50%, -50%) scale(1.08); } }
.crl-v { display: none; }
@container (max-width: 520px) {
  .crl-h { display: none; }
  .crl-v { display: block; }
  .crl-pill { top: 50%; }
}
@media (prefers-reduced-motion: reduce) {
  .crl *, .crl *::before { transition: none !important; animation: none !important; }
  .crl-link .crl-run { display: none; }
}
</style>
