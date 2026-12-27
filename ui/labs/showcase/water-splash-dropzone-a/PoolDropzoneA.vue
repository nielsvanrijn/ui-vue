<script lang="ts">
export interface PoolUpload {
  id: string
  name: string
  size: number
  /** 0–1 */
  progress: number
  status: 'uploading' | 'done' | 'error'
  file?: File
}

export interface PoolUploadContext {
  /** Report progress, 0–1 */
  progress: (value: number) => void
  /** Aborted when the file is removed or the dropzone unmounts */
  signal: AbortSignal
}

/** A file on its way into, floating on or sinking in the pool */
interface Float {
  id: string
  ext: string
  /** Position in the zone, px */
  x: number
  tilt: number
  state: 'falling' | 'floating' | 'sinking'
}

let count = 0

const RIPPLE = 50

function extension(name: string) {
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot + 1, dot + 5).toUpperCase() : 'FILE'
}

function formatSize(bytes: number) {
  if (bytes < 1000) return `${bytes} B`
  if (bytes < 1e6) return `${Math.round(bytes / 1000)} KB`
  return `${(bytes / 1e6).toFixed(1)} MB`
}

/** Same rules as the native `accept` attribute, which does not apply to dropped files */
function accepts(file: File, accept?: string) {
  if (!accept) return true
  return accept.split(',').map(s => s.trim().toLowerCase()).some((rule) => {
    if (rule.startsWith('.')) return file.name.toLowerCase().endsWith(rule)
    if (rule.endsWith('/*')) return file.type.startsWith(rule.slice(0, -1))
    return file.type === rule
  })
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import WaterSplash from '../../effects/water-splash/WaterSplash.vue'

const props = withDefaults(defineProps<{
  /** Sends one file; resolve when it is in, throw when it failed. Without it files are done at once */
  upload?: (file: File, context: PoolUploadContext) => Promise<unknown>
  title?: string
  /** Shown in the water, e.g. the allowed types */
  hint?: string
  browseLabel?: string
  /** Same syntax as the native attribute; checked for dropped files too */
  accept?: string
  multiple?: boolean
  /** In bytes */
  maxSize?: number
  /** Any CSS colour for the water; defaults to the theme's info colour */
  color?: string
  disabled?: boolean
}>(), {
  upload: undefined,
  title: 'Drop your files in',
  hint: undefined,
  browseLabel: 'Browse files',
  accept: undefined,
  multiple: true,
  maxSize: undefined,
  color: 'var(--ui-info)',
  disabled: false,
})

const emit = defineEmits<{
  /** A file was accepted */
  add: [file: File]
  done: [item: PoolUpload]
  error: [item: PoolUpload]
  reject: [file: File, reason: 'type' | 'size']
  remove: [item: PoolUpload]
}>()

defineSlots<{
  title?: (props: { dragging: boolean }) => unknown
  hint?: () => unknown
}>()

const model = defineModel<PoolUpload[]>({ default: () => [] })
// Local copy, as a controlled model only changes after the parent has rendered
const list = ref<PoolUpload[]>([...model.value])
watch(model, (value) => {
  if (value !== list.value) list.value = [...value]
})
function commit(next: PoolUpload[]) {
  list.value = next
  model.value = list.value
}
function patch(id: string, change: Partial<PoolUpload>) {
  commit(list.value.map(item => item.id === id ? { ...item, ...change } : item))
}

const titleId = useId()
const zone = useTemplateRef<HTMLElement>('zone')
const pool = useTemplateRef<HTMLElement>('pool')
const input = useTemplateRef<HTMLInputElement>('input')
const water = useTemplateRef<InstanceType<typeof WaterSplash>>('water')

const floats = ref<Float[]>([])
const tiles = new Map<string, HTMLElement>()
const setTile = (id: string) => (el: unknown) => {
  if (el instanceof HTMLElement) tiles.set(id, el)
  else tiles.delete(id)
}

const dragging = ref(false)
const dragCount = ref(0)
const message = ref('')
const problem = ref('')

const uploading = computed(() => list.value.filter(i => i.status === 'uploading').length)
const heading = computed(() => {
  if (!dragging.value) return props.title
  return dragCount.value > 1 && props.multiple ? `Let go of ${dragCount.value} files` : 'Let it go'
})

const aborts = new Map<string, AbortController>()
const timers = new Set<ReturnType<typeof setTimeout>>()
function later(fn: () => void, ms: number) {
  const timer = setTimeout(() => {
    timers.delete(timer)
    fn()
  }, ms)
  timers.add(timer)
}

/** Waterline in client coordinates at zone position x */
function surface(x: number) {
  const z = zone.value!.getBoundingClientRect()
  return { x: z.left + x, y: pool.value!.getBoundingClientRect().top }
}

function splash(x: number, preset: 'splash' | 'ripple', intensity: number) {
  if (!zone.value || !pool.value) return
  // Rings stay clear of the title above the water
  water.value?.trigger(surface(x), { preset, intensity, radius: RIPPLE, target: pool.value })
}

/** Adds files as if they were dropped at `point` (client coordinates), or from above without one */
function add(files: Iterable<File>, point?: { x: number, y: number }) {
  if (props.disabled || !zone.value) return
  problem.value = ''
  const picked: File[] = []
  for (const file of files) {
    const reason = !accepts(file, props.accept) ? 'type' : props.maxSize && file.size > props.maxSize ? 'size' : undefined
    if (reason) {
      problem.value = reason === 'type' ? `${file.name} is not a supported type` : `${file.name} is over ${formatSize(props.maxSize!)}`
      emit('reject', file, reason)
    }
    else if (props.multiple || !picked.length) picked.push(file)
  }
  const box = zone.value.getBoundingClientRect()
  const gap = Math.min(64, (box.width - 88) / Math.max(1, picked.length))
  // Without a drop point, fall beside the title and the files that are still floating
  const middle = point ? point.x - box.left : box.width * [0.2, 0.8, 0.34, 0.66, 0.5][floats.value.length % 5]!
  const half = ((picked.length - 1) * gap) / 2
  const centre = Math.max(44 + half, Math.min(box.width - 44 - half, middle))
  picked.forEach((file, i) => {
    const x = centre - half + i * gap
    later(() => plunge(file, x, point ? point.y - box.top : -28), i * 150)
  })
}

async function plunge(file: File, x: number, from: number) {
  const id = `pool-${++count}`
  floats.value.push({ id, ext: extension(file.name), x, tilt: Math.random() * 14 - 7, state: 'falling' })
  emit('add', file)
  await nextTick()
  const tile = tiles.get(id)
  if (tile && zone.value && pool.value && !reducedMotion()) {
    const line = pool.value.offsetTop
    const start = Math.min(from, line - 40)
    const fall = tile.animate([
      { transform: `translateY(${start - line}px) rotate(0deg) scale(1.06)` },
      { transform: 'translateY(0) rotate(var(--pdz-tilt))' },
    ], { duration: Math.sqrt((line - start) / 850) * 1000, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)', fill: 'backwards' })
    await fall.finished.catch(() => {})
    if (!zone.value) return
    splash(x, 'splash', Math.max(1, Math.min(1.7, 0.6 + Math.log10(Math.max(1, file.size / 1e4)) * 0.4)))
    // Goes under and comes back up, overshooting a little
    tile.animate([
      { transform: 'translateY(0) rotate(var(--pdz-tilt))', easing: 'cubic-bezier(0.1, 0.7, 0.4, 1)' },
      { transform: 'translateY(62px) rotate(calc(var(--pdz-tilt) * -1.4))', offset: 0.32, easing: 'cubic-bezier(0.45, 0, 0.4, 1)' },
      { transform: 'translateY(-9px) rotate(calc(var(--pdz-tilt) * 1.3))', offset: 0.7, easing: 'ease-in-out' },
      { transform: 'translateY(4px) rotate(calc(var(--pdz-tilt) * 0.8))', offset: 0.87, easing: 'ease-in-out' },
      { transform: 'translateY(0) rotate(var(--pdz-tilt))' },
    ], { duration: 1300 })
  }
  else splash(x, 'splash', 1)
  const float = floats.value.find(f => f.id === id)
  if (float) float.state = 'floating'
  void send(id, file, x)
}

async function send(id: string, file: File, x: number) {
  const item: PoolUpload = { id, name: file.name, size: file.size, progress: 0, status: 'uploading', file }
  if (!props.multiple) aborts.forEach(abort => abort.abort())
  commit(props.multiple ? [item, ...list.value] : [item])
  const abort = new AbortController()
  aborts.set(id, abort)
  const landed = performance.now()
  try {
    await props.upload?.(file, {
      progress: value => !abort.signal.aborted && patch(id, { progress: Math.max(0, Math.min(1, value)) }),
      signal: abort.signal,
    })
    if (abort.signal.aborted) return
    patch(id, { progress: 1, status: 'done' })
    message.value = `${file.name} uploaded`
    const item = list.value.find(i => i.id === id)
    if (item) emit('done', item)
  }
  catch {
    if (abort.signal.aborted) return
    patch(id, { status: 'error' })
    message.value = `${file.name} failed to upload`
    const item = list.value.find(i => i.id === id)
    if (item) emit('error', item)
  }
  finally {
    aborts.delete(id)
    // A quick upload still gets to bob up first
    later(() => sink(id, x), Math.max(500, 1500 - (performance.now() - landed)))
  }
}

function sink(id: string, x: number) {
  const float = floats.value.find(f => f.id === id)
  if (!float || float.state === 'sinking') return
  float.state = 'sinking'
  splash(x, 'splash', 0.3)
  later(() => (floats.value = floats.value.filter(f => f.id !== id)), 700)
}

function remove(item: PoolUpload) {
  aborts.get(item.id)?.abort()
  const float = floats.value.find(f => f.id === item.id)
  if (float) sink(item.id, float.x)
  commit(list.value.filter(i => i.id !== item.id))
  message.value = `${item.name} removed`
  emit('remove', item)
  void nextTick(() => zone.value?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }))
}

function browse() {
  if (!props.disabled) input.value?.click()
}

function onPick() {
  const files = [...(input.value?.files ?? [])]
  if (input.value) input.value.value = ''
  add(files)
}

const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
let lastRipple = 0
let lastX = 0

function onDragOver(e: DragEvent) {
  if (props.disabled || !hasFiles(e) || !zone.value) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
  dragCount.value = e.dataTransfer?.items.length ?? 0
  const now = performance.now()
  // One ripple on entering, then one for every bit of travel
  if (!dragging.value || (now - lastRipple > 380 && Math.abs(e.clientX - lastX) > 36)) {
    lastRipple = now
    lastX = e.clientX
    const box = zone.value.getBoundingClientRect()
    splash(Math.max(24, Math.min(box.width - 24, e.clientX - box.left)), 'ripple', dragging.value ? 0.8 : 1.2)
  }
  dragging.value = true
}

function onDragLeave(e: DragEvent) {
  if (!zone.value?.contains(e.relatedTarget as Node | null)) dragging.value = false
}

function onDrop(e: DragEvent) {
  dragging.value = false
  if (props.disabled || !hasFiles(e)) return
  e.preventDefault()
  add([...(e.dataTransfer?.files ?? [])], { x: e.clientX, y: e.clientY })
}

onBeforeUnmount(() => {
  timers.forEach(clearTimeout)
  aborts.forEach(abort => abort.abort())
})

defineExpose({ add, browse })
</script>

<template>
  <div class="pdz w-full" :style="{ '--pdz-color': color }">
    <WaterSplash ref="water" :color="color" :spread="72" class="w-full">
      <div
        ref="zone"
        role="group"
        :aria-labelledby="titleId"
        class="pdz-zone relative isolate h-72 w-full rounded-3xl border bg-default"
        :class="[dragging ? 'pdz-over' : 'border-default', disabled ? 'opacity-60' : 'cursor-pointer']"
        @click="browse"
        @dragenter="onDragOver"
        @dragover="onDragOver"
        @dragleave="onDragLeave"
        @drop="onDrop"
      >
        <div class="flex flex-col items-center px-6 pt-8 text-center">
          <p :id="titleId" class="text-base font-semibold text-highlighted">
            <slot name="title" :dragging="dragging">{{ heading }}</slot>
          </p>
          <p class="mt-1 text-sm text-muted">
            or
            <button
              type="button"
              class="cursor-pointer rounded-sm font-medium text-default underline decoration-(--ui-border-accented) underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-(--pdz-color) focus-visible:ring-offset-2 focus-visible:ring-offset-(--ui-bg)"
              :disabled="disabled"
              @click.stop="browse"
            >{{ browseLabel }}</button>
          </p>
        </div>

        <div
          v-for="f in floats"
          :key="f.id"
          class="pointer-events-none absolute bottom-[calc(50%-18px)] -ml-[21px]"
          :style="{ left: `${f.x}px`, '--pdz-tilt': `${f.tilt}deg` }"
          aria-hidden="true"
        >
          <div :class="f.state === 'floating' && 'pdz-bob'" :style="{ animationDelay: `${f.tilt * 0.1}s` }">
            <div :ref="setTile(f.id)" class="pdz-tile" :class="f.state === 'sinking' && 'pdz-sink'">
              <span class="pdz-ext">{{ f.ext }}</span>
            </div>
          </div>
        </div>

        <div ref="pool" class="pdz-pool pointer-events-none absolute inset-x-2 bottom-2 h-[calc(50%-8px)] rounded-2xl">
          <div class="pdz-light absolute inset-0 overflow-hidden rounded-[inherit]" aria-hidden="true" />
          <p v-if="hint || $slots.hint" class="pdz-hint absolute inset-x-4 bottom-4 text-center text-xs font-medium">
            <slot name="hint">{{ hint }}</slot>
          </p>
        </div>
      </div>
    </WaterSplash>

    <input ref="input" type="file" class="hidden" :accept="accept" :multiple="multiple" :disabled="disabled" tabindex="-1" @change="onPick">

    <p v-if="problem" role="alert" class="mt-3 flex items-center justify-center gap-1.5 text-sm text-error">
      <UIcon name="i-lucide-circle-alert" class="size-4 shrink-0" />
      <span class="truncate">{{ problem }}</span>
    </p>

    <TransitionGroup v-if="list.length" tag="ul" name="pdz-row" class="relative mt-3 flex flex-col" :aria-label="uploading ? `Files, ${uploading} uploading` : 'Files'">
      <li v-for="item in list" :key="item.id" class="flex items-center gap-3 rounded-xl px-2 py-2">
        <span
          class="grid size-9 shrink-0 place-items-center rounded-lg text-[10px] font-semibold tracking-wide"
          :class="item.status === 'error' ? 'bg-error/10 text-error' : 'pdz-badge'"
        >{{ extension(item.name) }}</span>
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-medium text-highlighted">
            {{ item.name }}
          </p>
          <div v-if="item.status === 'uploading'" class="mt-1.5 flex h-4 items-center gap-2.5">
            <div
              class="h-1 flex-1 overflow-hidden rounded-full bg-accented"
              role="progressbar"
              :aria-label="item.name"
              :aria-valuenow="Math.round(item.progress * 100)"
              aria-valuemin="0"
              aria-valuemax="100"
            >
              <div class="pdz-bar h-full rounded-full" :style="{ width: `${item.progress * 100}%` }" />
            </div>
            <span class="w-8 text-right text-xs tabular-nums text-muted">{{ Math.round(item.progress * 100) }}%</span>
          </div>
          <p v-else class="mt-0.5 flex h-4 items-center gap-1.5 text-xs text-muted">
            <span>{{ formatSize(item.size) }}</span>
            <span aria-hidden="true">·</span>
            <span v-if="item.status === 'error'" class="text-error">Failed</span>
            <span v-else>Uploaded</span>
          </p>
        </div>
        <UButton
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          size="sm"
          :aria-label="`${item.status === 'uploading' ? 'Cancel' : 'Remove'} ${item.name}`"
          @click="remove(item)"
        />
      </li>
    </TransitionGroup>

    <span class="sr-only" aria-live="polite">{{ message }}</span>
  </div>
</template>

<style>
.pdz-zone {
  transition: border-color 0.2s, box-shadow 0.2s;
}

.pdz-over {
  border-color: var(--pdz-color);
  box-shadow: 0 0 0 4px color-mix(in oklab, var(--pdz-color) 14%, transparent);
}

.pdz-pool {
  background: linear-gradient(
    color-mix(in oklab, var(--pdz-color) 26%, transparent),
    color-mix(in oklab, var(--pdz-color) 52%, transparent)
  );
  box-shadow: inset 0 1.5px 0 color-mix(in oklab, var(--pdz-color) 55%, transparent);
}

/* Slow light under the surface */
.pdz-light::before {
  content: '';
  position: absolute;
  inset: -40% -20%;
  background:
    radial-gradient(38% 30% at 30% 34%, rgb(255 255 255 / 0.34), transparent),
    radial-gradient(30% 24% at 72% 42%, rgb(255 255 255 / 0.24), transparent);
  animation: pdz-light 9s ease-in-out infinite alternate;
}

.dark .pdz-light::before {
  opacity: 0.32;
}

.pdz-hint {
  color: color-mix(in oklab, var(--pdz-color) 45%, var(--ui-text-highlighted));
}

.pdz-badge {
  color: color-mix(in oklab, var(--pdz-color) 70%, var(--ui-text-highlighted));
  background: color-mix(in oklab, var(--pdz-color) 14%, transparent);
}

.pdz-bar {
  background: var(--pdz-color);
  transition: width 0.25s linear;
}

.pdz-tile {
  display: flex;
  align-items: flex-end;
  width: 42px;
  height: 52px;
  padding: 0 0 18px 5px;
  border-radius: 7px;
  background: linear-gradient(225deg, transparent 8.5px, #fff 9px);
  filter: drop-shadow(0 0 0.75px rgb(0 0 0 / 0.7)) drop-shadow(0 3px 7px rgb(0 0 0 / 0.26));
  transform: rotate(var(--pdz-tilt));
}

.pdz-tile::before {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  width: 12px;
  height: 12px;
  border-bottom-left-radius: 4px;
  background: linear-gradient(45deg, #d4d4d8 50%, transparent 51%);
}

.pdz-ext {
  font-size: 10px;
  line-height: 1;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: color-mix(in oklab, var(--pdz-color) 80%, #000);
}

.pdz-bob {
  animation: pdz-bob 2.4s ease-in-out infinite alternate;
}

.pdz-sink {
  opacity: 0;
  transform: translateY(74px) rotate(calc(var(--pdz-tilt) * -2)) scale(0.8);
  transition: transform 0.65s cubic-bezier(0.5, 0, 0.7, 0.6), opacity 0.35s 0.25s;
}

@keyframes pdz-bob {
  from { transform: translateY(-2px) rotate(-1.5deg); }
  to { transform: translateY(3px) rotate(2deg); }
}

@keyframes pdz-light {
  from { transform: translateX(-9%); }
  to { transform: translateX(11%) scaleY(1.15); }
}

.pdz-row-enter-active,
.pdz-row-leave-active,
.pdz-row-move {
  transition: opacity 0.25s, transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.pdz-row-leave-active {
  position: absolute;
  inset-inline: 0;
}

.pdz-row-enter-from {
  opacity: 0;
  transform: translateY(-10px);
}

.pdz-row-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .pdz-light::before,
  .pdz-bob {
    animation: none;
  }

  .pdz-sink,
  .pdz-row-enter-active,
  .pdz-row-leave-active,
  .pdz-row-move {
    transition: opacity 0.2s;
    transform: none;
  }
}
</style>
