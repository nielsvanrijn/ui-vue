<script lang="ts">
export interface SetupTask {
  id: string
  label: string
  done?: boolean
}

export interface SetupGroup {
  id: string
  title: string
  tasks: SetupTask[]
}

const doneIds = (groups: SetupGroup[]) => groups.flatMap(g => g.tasks.filter(t => t.done).map(t => t.id))
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'

const props = withDefaults(defineProps<{
  groups: SetupGroup[]
  title?: string
  /** Shows an Edit link in the header */
  onEdit?: () => void
  /** Shows a close button in the header */
  onClose?: () => void
  /** Shows the minimize button in the header */
  minimizable?: boolean
  /** No card surface of its own and tighter insets, for a guide inside another card (a sidebar) */
  embedded?: boolean
}>(), { title: 'Setup guide', minimizable: true, embedded: false })

const emit = defineEmits<{
  /** The ids of all finished tasks */
  change: [done: string[]]
}>()

const id = useId()
const done = ref(new Set(doneIds(props.groups)))
watch(() => props.groups, g => (done.value = new Set(doneIds(g))))

const total = computed(() => props.groups.reduce((n, g) => n + g.tasks.length, 0))
const count = computed(() => props.groups.reduce((n, g) => n + g.tasks.filter(t => done.value.has(t.id)).length, 0))
const pct = computed(() => (total.value ? Math.round((count.value / total.value) * 100) : 0))

const groupDone = (g: SetupGroup) => g.tasks.length > 0 && g.tasks.every(t => done.value.has(t.id))
const firstOpen = () => props.groups.find(g => !groupDone(g))?.id ?? null
const open = ref<string | null>(firstOpen())
const minimized = ref(false)

/** Each task unlocks the next one in its group */
function unlocked(g: SetupGroup, i: number) {
  return i === 0 || done.value.has(g.tasks[i]!.id) || done.value.has(g.tasks[i - 1]!.id)
}

function toggle(g: SetupGroup, t: SetupTask) {
  const next = new Set(done.value)
  if (next.has(t.id)) next.delete(t.id)
  else next.add(t.id)
  const wasDone = groupDone(g)
  done.value = next
  emit('change', [...next])
  // A group that just finished folds away once its title is struck, and opens the next unfinished one
  if (!wasDone && groupDone(g)) {
    clearTimeout(advance)
    advance = setTimeout(() => {
      if (open.value !== g.id || !groupDone(g)) return
      const i = props.groups.indexOf(g)
      const after = [...props.groups.slice(i + 1), ...props.groups.slice(0, i)].find(x => !groupDone(x))
      open.value = after?.id ?? null
    }, 430)
  }
}

let advance: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(advance))
</script>

<template>
  <section
    class="sgd overflow-hidden rounded-[10px] text-[13px] leading-5"
    :class="embedded ? 'w-full px-1 pt-3 pb-1' : 'w-[320px] max-w-full'"
    :data-embedded="embedded || undefined"
    :aria-label="title"
  >
    <header class="flex items-start justify-between gap-2 pt-3 pr-2.5" :class="embedded ? 'pl-3' : 'pl-4'">
      <h3 class="sgd-strong mt-0.5 truncate text-[15px] leading-6 font-medium">
        {{ title }}
      </h3>
      <div class="flex shrink-0 items-center gap-0.5">
        <button v-if="onEdit" type="button" class="sgd-btn sgd-edit h-7 rounded-md px-2 text-[13px] leading-5 font-medium" @click="onEdit">
          Edit
        </button>
        <button
          v-if="minimizable"
          type="button"
          class="sgd-btn sgd-icon grid size-7 place-items-center rounded-md"
          :aria-label="minimized ? 'Expand setup guide' : 'Minimize setup guide'"
          :aria-expanded="!minimized"
          :aria-controls="`${id}-body`"
          @click="minimized = !minimized"
        >
          <svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path v-if="!minimized" d="M9.5 2.5v4h4M9.5 6.5l4.5-4.5M6.5 13.5v-4h-4M6.5 9.5 2 14" />
            <path v-else d="M10 2.5h3.5V6M13.5 2.5 9 7M6 13.5H2.5V10M2.5 13.5 7 9" />
          </svg>
        </button>
        <button v-if="onClose" type="button" class="sgd-btn sgd-icon grid size-7 place-items-center rounded-md" aria-label="Close setup guide" @click="onClose">
          <svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" aria-hidden="true">
            <path d="m4 4 8 8M12 4l-8 8" />
          </svg>
        </button>
      </div>
    </header>

    <div class="flex items-center gap-2.5 pt-2 pb-3" :class="embedded ? 'px-3' : 'px-4'">
      <span
        role="progressbar"
        :aria-label="`${title} progress`"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="pct"
        class="sgd-track relative h-1 flex-1 overflow-hidden rounded-sm"
      >
        <span class="sgd-fill absolute inset-0 origin-left rounded-sm" :style="{ transform: `scaleX(${total ? count / total : 0})` }" />
      </span>
      <span class="sgd-muted text-xs tabular-nums" aria-hidden="true">{{ count }}/{{ total }}</span>
    </div>

    <div :id="`${id}-body`" class="sgd-fold sgd-line grid" :data-open="!minimized || undefined" :inert="minimized || undefined">
      <div class="min-h-0">
        <div class="flex flex-col gap-0.5 px-1 py-1">
          <div
            v-for="g in groups"
            :key="g.id"
            class="sgd-group rounded-lg"
            :data-open="open === g.id || undefined"
          >
            <button
              :id="`${id}-${g.id}-head`"
              type="button"
              class="sgd-head flex w-full items-center justify-between gap-2 rounded-lg py-2 pr-2 text-left"
              :class="embedded ? 'pl-2.5' : 'pl-3'"
              :aria-expanded="open === g.id"
              :aria-controls="`${id}-${g.id}`"
              @click="open = open === g.id ? null : g.id"
            >
              <span class="sgd-title relative truncate text-[13px] leading-5 font-medium" :data-done="groupDone(g) || undefined">{{ g.title }}</span>
              <svg viewBox="0 0 16 16" class="sgd-chev sgd-icon size-4 shrink-0" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="m4.5 6.25 3.5 3.5 3.5-3.5" />
              </svg>
            </button>
            <div
              :id="`${id}-${g.id}`"
              role="region"
              :aria-labelledby="`${id}-${g.id}-head`"
              class="sgd-fold sgd-tasks grid"
              :data-open="open === g.id || undefined"
              :inert="open !== g.id || undefined"
            >
              <ul class="min-h-0 px-1">
                <li v-for="(t, i) in g.tasks" :key="t.id" :class="i === g.tasks.length - 1 && 'pb-1.5'">
                  <button
                    type="button"
                    class="sgd-task flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px] leading-5"
                    :aria-pressed="done.has(t.id)"
                    :disabled="!unlocked(g, i)"
                    @click="toggle(g, t)"
                  >
                    <span class="sgd-check relative grid size-4 shrink-0 place-items-center rounded-full" :data-state="done.has(t.id) ? 'done' : unlocked(g, i) ? 'open' : 'locked'" aria-hidden="true">
                      <svg v-if="done.has(t.id)" viewBox="0 0 16 16" class="sgd-pop size-4">
                        <circle cx="8" cy="8" r="7" fill="currentColor" />
                        <path d="m5.2 8.2 1.9 1.9 3.7-3.9" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
                      </svg>
                      <svg v-else-if="!unlocked(g, i)" viewBox="0 0 16 16" class="size-4">
                        <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2 2" />
                      </svg>
                    </span>
                    <span class="sgd-label truncate" :data-done="done.has(t.id) || undefined">{{ t.label }}</span>
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style>
.sgd {
  --sgd-bg: #fff;
  --sgd-ring: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --sgd-strong: #000;
  --sgd-text: rgba(0, 0, 0, 0.88);
  --sgd-muted: rgba(0, 0, 0, 0.45);
  --sgd-icon: rgba(0, 0, 0, 0.447);
  --sgd-edit: rgba(0, 0, 0, 0.61);
  --sgd-faint: rgba(0, 0, 0, 0.27);
  --sgd-circle: rgba(0, 0, 0, 0.2);
  --sgd-line: rgba(0, 0, 0, 0.06);
  --sgd-track: rgba(0, 0, 0, 0.06);
  --sgd-fill: rgba(0, 96, 226, 0.765);
  --sgd-layer: rgba(0, 0, 0, 0.024);
  --sgd-hover: rgba(0, 0, 0, 0.03);
  background: var(--sgd-bg);
  box-shadow: var(--sgd-ring);
  color: var(--sgd-text);
}
.sgd[data-embedded] { background: transparent; box-shadow: none; }
.dark .sgd, [data-theme='dark'] .sgd {
  --sgd-bg: #1c1c1e;
  --sgd-ring: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --sgd-strong: #fff;
  --sgd-text: rgba(255, 255, 255, 0.9);
  --sgd-muted: rgba(255, 255, 255, 0.46);
  --sgd-icon: rgba(255, 255, 255, 0.5);
  --sgd-edit: rgba(255, 255, 255, 0.62);
  --sgd-faint: rgba(255, 255, 255, 0.3);
  --sgd-circle: rgba(255, 255, 255, 0.24);
  --sgd-line: rgba(255, 255, 255, 0.08);
  --sgd-track: rgba(255, 255, 255, 0.08);
  --sgd-fill: rgb(79, 176, 254);
  --sgd-layer: rgba(255, 255, 255, 0.03);
  --sgd-hover: rgba(255, 255, 255, 0.04);
}
.sgd-strong { color: var(--sgd-strong); }
.sgd-muted { color: var(--sgd-muted); }
.sgd-icon { color: var(--sgd-icon); }
.sgd-edit { color: var(--sgd-edit); }
.sgd-btn { transition: background-color 0.1s, color 0.1s; }
.sgd-btn:hover { background: var(--sgd-hover); color: var(--sgd-text); }
.sgd-btn:focus-visible, .sgd-head:focus-visible, .sgd-task:focus-visible { outline: 2px solid var(--sgd-fill); outline-offset: -2px; }
.sgd-track { background: var(--sgd-track); }
.sgd-fill { background: var(--sgd-fill); transition: transform 0.7s cubic-bezier(0.22, 1, 0.36, 1); }
.sgd-line { border-top: 1px solid var(--sgd-line); }

.sgd-fold { grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 0.42s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.26s; }
.sgd-fold[data-open] { grid-template-rows: 1fr; opacity: 1; }
.sgd-tasks { opacity: 1; transition: grid-template-rows 0.38s cubic-bezier(0.22, 1, 0.36, 1); }
.sgd-fold > * { overflow: hidden; }

.sgd-group { transition: background-color 0.2s; }
.sgd-group[data-open] { background: var(--sgd-layer); }
.sgd-head { transition: background-color 0.1s; }
.sgd-group:not([data-open]) .sgd-head:hover { background: var(--sgd-hover); }
.sgd-title { color: var(--sgd-strong); transition: color 0.3s; }
.sgd-title[data-done] { color: var(--sgd-muted); }
.sgd-title::after {
  content: '';
  position: absolute;
  top: 0.8em;
  left: 0;
  width: 100%;
  height: 1px;
  background: currentColor;
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
}
.sgd-title[data-done]::after { transform: scaleX(1); }
.sgd-chev { transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1); }
.sgd-group[data-open] .sgd-chev { transform: rotate(180deg); }

.sgd-task {
  opacity: 0;
  transform: translateY(-4px);
  transition: opacity 0.26s, transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), color 0.26s, background-color 0.1s;
}
.sgd-tasks[data-open] .sgd-task { opacity: 1; transform: none; transition-delay: 0.08s, 0.08s, 0s, 0s; }
.sgd-task:not(:disabled) { cursor: pointer; }
.sgd-task:not(:disabled):hover { background: var(--sgd-hover); }
.sgd-label {
  color: var(--sgd-text);
  text-decoration: line-through 1px transparent;
  transition: color 0.26s, text-decoration-color 0.26s;
}
.sgd-task:disabled, .sgd-task:disabled .sgd-label { color: var(--sgd-muted); }
.sgd-label[data-done] { color: var(--sgd-muted); text-decoration-color: var(--sgd-muted); }
.sgd-check { transition: box-shadow 0.16s; }
.sgd-check[data-state='open'] { box-shadow: inset 0 0 0 1px var(--sgd-circle); }
.sgd-task:not(:disabled):hover .sgd-check[data-state='open'] { box-shadow: inset 0 0 0 1px var(--sgd-fill); }
.sgd-check[data-state='locked'] { color: var(--sgd-faint); }
.sgd-check[data-state='done'] { color: var(--sgd-fill); }
.sgd-pop { animation: sgd-pop 0.4s cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes sgd-pop {
  from { transform: scale(0.5); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .sgd *, .sgd { transition: none !important; animation: none !important; }
}
</style>
