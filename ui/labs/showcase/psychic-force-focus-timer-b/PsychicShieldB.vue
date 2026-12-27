<script lang="ts">
export interface ShieldNotification {
  id: string | number
  /** Who or what it comes from */
  from: string
  text: string
  icon?: string
}

interface Flyer extends ShieldNotification { side: number }
</script>

<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import PsychicForce from '../../effects/psychic-force/PsychicForce.vue'

const props = withDefaults(defineProps<{
  label?: string
  /** Second line while off */
  offText?: string
  /** End of the quiet time, e.g. "14:30" */
  until?: string
  /** All notifications, newest last; the ones that arrive while the shield is up bounce off it */
  notifications?: ShieldNotification[]
  /** Most notifications shown under the control */
  limit?: number
  /** Any CSS colour for the force */
  color?: string
  /** Aura while the shield is up, 0–1 */
  strength?: number
}>(), {
  label: 'Do not disturb',
  offText: 'Notifications come through',
  until: undefined,
  notifications: () => [],
  limit: 3,
  color: '#8b5cf6',
  strength: 0.5,
})

const on = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** One was held back */
  deflect: [notification: ShieldNotification]
  /** The shield went down and let these through */
  release: [notifications: ShieldNotification[]]
}>()

const id = useId()
const root = useTemplateRef<HTMLElement>('root')
const force = useTemplateRef<InstanceType<typeof PsychicForce>>('force')

const flyers = ref<Flyer[]>([])
const held = ref<ShieldNotification[]>([])
const flights = new Map<ShieldNotification['id'], HTMLElement>()
function setFlight(key: ShieldNotification['id'], el: unknown) {
  if (el) flights.set(key, el as HTMLElement)
  else flights.delete(key)
}

const shown = computed(() => on.value ? [] : props.notifications.slice(-props.limit).reverse())
const more = computed(() => on.value ? 0 : Math.max(0, props.notifications.length - props.limit))
const line = computed(() => {
  if (!on.value) return props.offText
  if (held.value.length) return `${held.value.length} held back`
  return props.until ? `Until ${props.until}` : 'On'
})

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const seen = new Set(props.notifications.map(n => n.id))
watch(() => props.notifications.map(n => n.id), () => {
  for (const n of props.notifications) {
    if (seen.has(n.id)) continue
    seen.add(n.id)
    if (on.value) void arrive(n)
  }
})

let count = 0
// From above, left and right by turns
const SIDES = [-0.62, 0.34, -0.2, 0.7, 0.05, -0.42, 0.55]

async function arrive(n: ShieldNotification) {
  if (calm()) return hold(n)
  const side = SIDES[count++ % SIDES.length]!
  flyers.value.push({ ...n, side })
  await nextTick()
  const el = flights.get(n.id)
  const pill = root.value?.querySelector('[data-pill]')
  if (!el || !pill || !root.value) return hold(n)
  const base = root.value.getBoundingClientRect()
  const r = pill.getBoundingClientRect()
  // Where it runs into the field: over the top edge, just outside the control
  const hitX = r.left - base.left + r.width * (0.5 + side * 0.5)
  const hitY = r.top - base.top - 30 - el.offsetHeight / 2
  const at = (dx: number, dy: number, more = '') => `translate(-50%, -50%) translate(${(hitX + dx).toFixed(1)}px, ${(hitY + dy).toFixed(1)}px) ${more}`
  const out = Math.sign(side || 1)
  const flight = el.animate([
    { transform: at(side * 190, -190, `rotate(${-side * 8}deg) scale(0.92)`), opacity: 0, easing: 'cubic-bezier(0.35, 0, 0.75, 0.75)' },
    { opacity: 1, offset: 0.3 },
    // Pressed flat against the field
    { transform: at(0, 0, 'scale(1)'), opacity: 1, offset: 0.76, easing: 'cubic-bezier(0.1, 0.7, 0.4, 1)' },
    { transform: at(0, 7, 'scale(1.05, 0.84)'), opacity: 1, offset: 1 },
  ], { duration: 640, fill: 'both' })
  await flight.finished.catch(() => {})
  if (!on.value) return void land(n)
  force.value?.trigger({ x: base.left + hitX, y: r.top }, { preset: 'pulse', intensity: 1.3 })
  hold(n)
  const bounce = el.animate([
    { transform: at(0, 7, 'scale(1.05, 0.84)'), opacity: 1, easing: 'cubic-bezier(0.1, 0.75, 0.35, 1)' },
    { transform: at(out * 46, -64, `rotate(${out * 16}deg) scale(0.96)`), opacity: 1, offset: 0.42, easing: 'cubic-bezier(0.5, 0, 0.8, 0.6)' },
    { transform: at(out * 96, -18, `rotate(${out * 38}deg) scale(0.7)`), opacity: 0 },
  ], { duration: 820, fill: 'both' })
  await bounce.finished.catch(() => {})
  land(n)
}

function land(n: ShieldNotification) {
  flyers.value = flyers.value.filter(f => f.id !== n.id)
}

function hold(n: ShieldNotification) {
  held.value.push(n)
  emit('deflect', n)
}

watch(on, (up) => {
  // Without a recent press the force acts from the centre
  force.value?.trigger(undefined, { preset: 'pulse', intensity: up ? 1.2 : 1.7 })
  if (up) return
  if (held.value.length) emit('release', held.value)
  held.value = []
})
</script>

<template>
  <div ref="root" class="ps relative w-full" :style="{ '--ps-color': color }">
    <PsychicForce ref="force" :aura="on ? strength : 0" :color="color" target="[data-pill]" class="flex! w-full">
      <div data-pill class="ps-pill flex w-full items-center gap-3.5 rounded-full p-2.5 pr-5" :class="{ 'ps-on': on }">
        <span class="ps-badge grid size-12 shrink-0 place-items-center rounded-full">
          <UIcon :name="on ? 'i-lucide-moon' : 'i-lucide-bell'" class="size-5" />
        </span>
        <span class="min-w-0 flex-1">
          <label :for="`${id}-switch`" class="block cursor-pointer truncate text-sm/5 font-medium text-highlighted">{{ label }}</label>
          <span :id="`${id}-line`" class="block truncate text-xs/4.5 text-muted tabular-nums">{{ line }}</span>
        </span>
        <TransitionGroup tag="span" name="ps-held" class="flex shrink-0 -space-x-2" aria-hidden="true">
          <span v-for="n in held.slice(-3)" :key="n.id" class="ps-mini grid size-7 place-items-center rounded-full">
            <UIcon :name="n.icon ?? 'i-lucide-bell'" class="size-3.5" />
          </span>
        </TransitionGroup>
        <USwitch :id="`${id}-switch`" v-model="on" color="neutral" size="lg" :aria-describedby="`${id}-line`" class="ps-switch" />
      </div>
    </PsychicForce>

    <div
      v-for="f in flyers"
      :key="f.id"
      :ref="el => setFlight(f.id, el)"
      aria-hidden="true"
      class="ps-toast pointer-events-none absolute top-0 left-0 z-20 flex max-w-56 items-center gap-2 rounded-2xl py-2 pr-3.5 pl-2 opacity-0"
    >
      <span class="ps-mini grid size-7 shrink-0 place-items-center rounded-full">
        <UIcon :name="f.icon ?? 'i-lucide-bell'" class="size-3.5" />
      </span>
      <span class="min-w-0">
        <span class="block truncate text-xs/4 font-medium text-highlighted">{{ f.from }}</span>
        <span class="block truncate text-[11px]/3.5 text-muted">{{ f.text }}</span>
      </span>
    </div>

    <TransitionGroup tag="ul" name="ps-item" class="mt-6 grid gap-2" aria-label="Notifications">
      <li
        v-for="(n, i) in shown"
        :key="n.id"
        class="ps-toast flex items-center gap-3 rounded-2xl p-3"
        :style="{ '--ps-delay': `${i * 70 + 60}ms` }"
      >
        <span class="ps-mini grid size-9 shrink-0 place-items-center rounded-full">
          <UIcon :name="n.icon ?? 'i-lucide-bell'" class="size-4" />
        </span>
        <span class="min-w-0">
          <span class="block truncate text-[13px]/5 font-medium text-highlighted">{{ n.from }}</span>
          <span class="block truncate text-xs/4.5 text-muted">{{ n.text }}</span>
        </span>
      </li>
      <li v-if="more" key="more" class="pt-1 text-center text-xs text-muted" :style="{ '--ps-delay': `${limit * 70 + 60}ms` }">
        {{ more }} more
      </li>
    </TransitionGroup>
  </div>
</template>

<style>
.ps-pill {
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 12px 28px -18px rgb(0 0 0 / 0.25);
  transition: background-color 0.4s, box-shadow 0.4s;
}

.dark .ps-pill {
  background: var(--ui-bg-elevated);
}

.ps-pill.ps-on {
  background: color-mix(in oklab, var(--ps-color) 7%, var(--ui-bg));
  box-shadow: 0 0 0 1px color-mix(in oklab, var(--ps-color) 40%, var(--ui-border)), 0 12px 28px -18px rgb(0 0 0 / 0.25);
}

.dark .ps-pill.ps-on {
  background: color-mix(in oklab, var(--ps-color) 13%, var(--ui-bg));
}

.ps-badge {
  color: var(--ui-text-muted);
  background: var(--ui-bg-elevated);
  transition: background-color 0.4s, color 0.4s;
}

.dark .ps-badge {
  background: var(--ui-bg-accented);
}

.ps-on .ps-badge {
  color: #fff;
  background: var(--ps-color);
}

.ps-on .ps-switch [data-state="checked"][role="switch"] {
  background: var(--ps-color);
}

.ps-mini {
  color: var(--ui-text-toned);
  background: var(--ui-bg-elevated);
  box-shadow: 0 0 0 2px var(--ui-bg);
}

.dark .ps-mini {
  background: var(--ui-bg-accented);
  box-shadow: 0 0 0 2px var(--ui-bg-elevated);
}

.ps-toast {
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 8px 20px -12px rgb(0 0 0 / 0.25);
}

.dark .ps-toast {
  background: var(--ui-bg-elevated);
}

.ps-toast .ps-mini {
  box-shadow: none;
}

.ps-held-enter-active {
  transition: scale 0.4s cubic-bezier(0.3, 1.6, 0.5, 1), opacity 0.2s;
}

.ps-held-enter-from {
  scale: 0.2;
  opacity: 0;
}

.ps-held-leave-active {
  display: none;
}

.ps-item-enter-active {
  transition: transform 0.55s cubic-bezier(0.2, 1.25, 0.35, 1) var(--ps-delay), opacity 0.3s var(--ps-delay);
}

.ps-item-enter-from {
  transform: translateY(-34px) scale(0.9);
  opacity: 0;
}

.ps-item-leave-active {
  transition: transform 0.25s ease-in, opacity 0.2s;
}

.ps-item-leave-to {
  transform: translateY(18px) scale(0.94);
  opacity: 0;
}

.ps-item-move {
  transition: transform 0.35s cubic-bezier(0.2, 0.9, 0.3, 1);
}

@media (prefers-reduced-motion: reduce) {
  .ps-pill,
  .ps-badge,
  .ps-held-enter-active,
  .ps-item-enter-active,
  .ps-item-leave-active,
  .ps-item-move {
    transition: none;
  }
}
</style>
