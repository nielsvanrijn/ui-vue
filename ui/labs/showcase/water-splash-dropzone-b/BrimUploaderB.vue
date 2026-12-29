<script lang="ts">
export interface BrimPhoto {
  id: string
  name: string
  /** Image URL */
  src: string
  /** 0–1 */
  progress: number
  status: 'uploading' | 'done' | 'error'
  file?: File
}

export interface BrimUploadContext {
  /** Report progress, 0–1 */
  progress: (value: number) => void
  /** Aborted when the photo is removed or the uploader unmounts */
  signal: AbortSignal
}

/** Time the water needs to reach the brim, and to run out again, in ms */
const FILL = 320
const DRAIN = 900

let count = 0

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { useLevel } from '../../../device'
import { WATER_SUPPORT } from '../../effects/water-splash/support'
import WaterSplash from '../../effects/water-splash/WaterSplash.vue'

const props = withDefaults(defineProps<{
  /** Sends one photo; resolve when it is in, throw when it failed. Without it photos are done at once */
  upload?: (file: File, context: BrimUploadContext) => Promise<unknown>
  /** Most photos allowed */
  max?: number
  addLabel?: string
  /** Badge on the first photo; empty for none */
  coverLabel?: string
  accept?: string
  /** Any CSS colour for the water; defaults to the theme's info colour */
  color?: string
  disabled?: boolean
}>(), {
  upload: undefined,
  max: 8,
  addLabel: 'Add photos',
  coverLabel: 'Cover',
  accept: 'image/*',
  color: 'var(--ui-info)',
  disabled: false,
})

const emit = defineEmits<{
  add: [file: File]
  done: [photo: BrimPhoto]
  error: [photo: BrimPhoto]
  /** Not an image, or over `max` */
  reject: [file: File, reason: 'type' | 'max']
  remove: [photo: BrimPhoto]
}>()

const model = defineModel<BrimPhoto[]>({ default: () => [] })
// Local copy, as a controlled model only changes after the parent has rendered
const list = ref<BrimPhoto[]>([...model.value])
watch(model, (value) => {
  if (value !== list.value) list.value = [...value]
})
function commit(next: BrimPhoto[]) {
  list.value = next
  model.value = list.value
}
function patch(id: string, change: Partial<BrimPhoto>) {
  commit(list.value.map(photo => photo.id === id ? { ...photo, ...change } : photo))
}

const water = useTemplateRef<InstanceType<typeof WaterSplash>>('water')
const version = useLevel(() => WATER_SUPPORT)
const panel = useTemplateRef<HTMLElement>('panel')
const input = useTemplateRef<HTMLInputElement>('input')
const tiles = new Map<string, HTMLElement>()
const setTile = (id: string) => (el: unknown) => {
  if (el instanceof HTMLElement) tiles.set(id, el)
  else tiles.delete(id)
}

/** Photos still showing water: `full` at the brim, `draining` once they have spilled */
const wet = ref<Record<string, 'filling' | 'full' | 'draining'>>({})
/** Photos the browser cannot show, e.g. HEIC */
const blank = ref<Record<string, boolean>>({})
const dragging = ref(false)
const message = ref('')
const problem = ref('')
const room = computed(() => Math.max(0, props.max - list.value.length))

const aborts = new Map<string, AbortController>()
const urls = new Map<string, string>()
const timers = new Set<ReturnType<typeof setTimeout>>()
function wait(ms: number) {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      timers.delete(timer)
      resolve()
    }, ms)
    timers.add(timer)
  })
}

function level(photo: BrimPhoto) {
  const state = wet.value[photo.id]
  if (!state || state === 'draining') return 0
  return state === 'full' ? 1 : 0.06 + photo.progress * 0.86
}

function add(files: Iterable<File>, point?: { x: number, y: number }) {
  if (props.disabled) return
  problem.value = ''
  let left = room.value
  const picked: File[] = []
  for (const file of files) {
    const reason = !file.type.startsWith('image/') ? 'type' : left <= 0 ? 'max' : undefined
    if (reason) {
      problem.value = reason === 'type' ? `${file.name} is not an image` : `Up to ${props.max} photos`
      emit('reject', file, reason)
      continue
    }
    left--
    picked.push(file)
  }
  if (!picked.length) return
  if (point && panel.value) water.value?.trigger(point, { preset: 'ripple', target: panel.value })
  const fresh = picked.map((file): BrimPhoto => {
    const id = `brim-${++count}`
    const src = URL.createObjectURL(file)
    urls.set(id, src)
    wet.value[id] = 'filling'
    return { id, name: file.name, src, progress: 0, status: 'uploading', file }
  })
  commit([...list.value, ...fresh])
  for (const photo of fresh) {
    emit('add', photo.file!)
    void send(photo.id, photo.file!)
  }
}

async function send(id: string, file: File) {
  const abort = new AbortController()
  aborts.set(id, abort)
  wet.value[id] = 'filling'
  patch(id, { status: 'uploading', progress: 0 })
  try {
    await props.upload?.(file, {
      progress: value => !abort.signal.aborted && patch(id, { progress: Math.max(0, Math.min(1, value)) }),
      signal: abort.signal,
    })
  }
  catch {
    if (abort.signal.aborted) return
    aborts.delete(id)
    wet.value[id] = 'draining'
    patch(id, { status: 'error' })
    message.value = `${file.name} failed to upload`
    const photo = list.value.find(p => p.id === id)
    if (photo) emit('error', photo)
    return
  }
  if (abort.signal.aborted) return
  aborts.delete(id)
  patch(id, { progress: 1, status: 'done' })
  message.value = `${file.name} uploaded`
  const photo = list.value.find(p => p.id === id)
  if (photo) emit('done', photo)
  await spill(id)
}

/** Up to the brim, over it, and out */
async function spill(id: string) {
  wet.value[id] = 'full'
  await nextTick()
  if (!reducedMotion()) await wait(FILL)
  const tile = tiles.get(id)
  if (tile) {
    const box = tile.getBoundingClientRect()
    water.value?.trigger({ x: box.left + box.width * (0.3 + Math.random() * 0.4), y: box.top }, { preset: 'splash', target: tile, intensity: 1 })
  }
  await wait(90)
  wet.value[id] = 'draining'
  await wait(DRAIN)
  delete wet.value[id]
}

function release(id: string) {
  aborts.get(id)?.abort()
  aborts.delete(id)
  delete wet.value[id]
  delete blank.value[id]
  const url = urls.get(id)
  if (url) URL.revokeObjectURL(url)
  urls.delete(id)
}

function remove(photo: BrimPhoto) {
  release(photo.id)
  problem.value = ''
  commit(list.value.filter(p => p.id !== photo.id))
  message.value = `${photo.name} removed`
  emit('remove', photo)
  void nextTick(() => panel.value?.querySelector<HTMLElement>('.brim-add')?.focus({ preventScroll: true }))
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

function onDragOver(e: DragEvent) {
  if (props.disabled || !hasFiles(e)) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
  if (!dragging.value && panel.value) water.value?.trigger({ x: e.clientX, y: e.clientY }, { preset: 'splash', target: panel.value, intensity: 0.6 })
  dragging.value = true
}

function onDragLeave(e: DragEvent) {
  if (!panel.value?.contains(e.relatedTarget as Node | null)) dragging.value = false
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
  urls.forEach(url => URL.revokeObjectURL(url))
})

defineExpose({ add, browse })
</script>

<template>
  <div class="brim w-full" :style="{ '--brim-color': color, '--brim-fill': `${FILL}ms`, '--brim-drain': `${DRAIN}ms` }">
    <WaterSplash ref="water" :color="color" :spread="64" class="w-full">
      <div
        ref="panel"
        class="brim-panel w-full rounded-2xl border bg-default p-3"
        :class="[dragging ? 'brim-over' : 'border-default', disabled && 'opacity-60']"
        @dragenter="onDragOver"
        @dragover="onDragOver"
        @dragleave="onDragLeave"
        @drop="onDrop"
      >
        <TransitionGroup tag="ul" name="brim-tile" class="grid grid-cols-3 gap-2.5 min-[480px]:grid-cols-4" aria-label="Photos">
          <li v-for="(photo, i) in list" :key="photo.id" class="group relative aspect-square">
            <div :ref="setTile(photo.id)" class="absolute inset-0 overflow-hidden rounded-xl bg-elevated">
              <div v-if="blank[photo.id]" class="absolute inset-0 grid place-content-center justify-items-center gap-1.5 px-2 text-xs text-muted">
                <UIcon name="i-lucide-image" class="size-5" />
                <span class="max-w-full truncate">{{ photo.name }}</span>
              </div>
              <img
                v-else
                :src="photo.src"
                :alt="photo.name"
                draggable="false"
                @error="blank[photo.id] = true"
                class="brim-img size-full object-cover"
                :class="{ 'brim-dry': wet[photo.id] === 'filling' || wet[photo.id] === 'full' || photo.status === 'error' }"
              >
              <div
                v-if="wet[photo.id]"
                class="brim-water absolute inset-x-0 top-0 h-full"
                :class="`brim-${wet[photo.id]}`"
                :style="{ transform: `translateY(${(1 - level(photo)) * 100}%)` }"
                aria-hidden="true"
              >
                <svg class="brim-wave" viewBox="0 0 80 8" preserveAspectRatio="none"><path d="M0 8V4Q10 0 20 4T40 4T60 4T80 4V8Z" /></svg>
              </div>
              <div
                v-if="photo.status === 'uploading'"
                role="progressbar"
                :aria-label="photo.name"
                :aria-valuenow="Math.round(photo.progress * 100)"
                aria-valuemin="0"
                aria-valuemax="100"
                class="brim-count absolute inset-0 grid place-items-center text-sm font-semibold tabular-nums text-white"
              >
                {{ Math.round(photo.progress * 100) }}%
              </div>
              <button
                v-else-if="photo.status === 'error' && photo.file"
                type="button"
                class="absolute inset-0 grid cursor-pointer place-content-center justify-items-center gap-1 rounded-xl bg-black/55 text-xs font-medium text-white outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset"
                :aria-label="`Retry ${photo.name}`"
                @click="send(photo.id, photo.file)"
              >
                <UIcon name="i-lucide-rotate-cw" class="size-4" />
                Retry
              </button>
              <span
                v-if="i === 0 && coverLabel && photo.status === 'done' && !wet[photo.id]"
                class="absolute bottom-1.5 left-1.5 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm"
              >{{ coverLabel }}</span>
            </div>
            <button
              type="button"
              class="brim-remove absolute top-1.5 right-1.5 grid size-6 cursor-pointer place-items-center rounded-full bg-black/55 text-white outline-none hover:bg-black/75 focus-visible:ring-2 focus-visible:ring-white"
              :class="version === 'full' && 'backdrop-blur-sm'"
              :aria-label="`${photo.status === 'uploading' ? 'Cancel' : 'Remove'} ${photo.name}`"
              @click="remove(photo)"
            >
              <UIcon name="i-lucide-x" class="size-3.5" />
            </button>
          </li>

          <li v-if="room" key="add" class="relative aspect-square">
            <button
              type="button"
              class="brim-add absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-accented text-xs font-medium text-muted outline-none hover:bg-elevated/60 hover:text-highlighted focus-visible:border-solid focus-visible:border-(--brim-color) focus-visible:ring-2 focus-visible:ring-(--brim-color)/30"
              :disabled="disabled"
              @click="browse"
            >
              <UIcon name="i-lucide-image-plus" class="size-5" />
              {{ dragging ? 'Drop here' : addLabel }}
            </button>
          </li>
        </TransitionGroup>
      </div>
    </WaterSplash>

    <input ref="input" type="file" class="hidden" :accept="accept" multiple :disabled="disabled" tabindex="-1" @change="onPick">

    <p v-if="problem" role="alert" class="mt-2.5 flex items-center gap-1.5 text-sm text-error">
      <UIcon name="i-lucide-circle-alert" class="size-4 shrink-0" />
      <span class="truncate">{{ problem }}</span>
    </p>
    <span class="sr-only" aria-live="polite">{{ message }}</span>
  </div>
</template>

<style>
.brim-panel {
  transition: border-color 0.2s, box-shadow 0.2s;
}

.brim-over {
  border-color: var(--brim-color);
  box-shadow: 0 0 0 4px color-mix(in oklab, var(--brim-color) 14%, transparent);
}

.brim-over .brim-add {
  border-color: var(--brim-color);
  color: var(--brim-color);
  background: color-mix(in oklab, var(--brim-color) 8%, transparent);
}

.brim-add {
  transition: color 0.15s, background-color 0.15s, border-color 0.15s;
}

.brim-img {
  transition: filter 0.9s, scale 1.1s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.brim-dry {
  filter: grayscale(1) brightness(0.82) contrast(0.75);
  scale: 1.06;
}

.brim-water {
  background: linear-gradient(
    color-mix(in oklab, var(--brim-color) 62%, transparent),
    color-mix(in oklab, var(--brim-color) 82%, #001a3d 10%)
  );
  opacity: 0.82;
  transition: transform var(--brim-fill) cubic-bezier(0.3, 0.6, 0.4, 1);
}

.brim-draining {
  transition: transform var(--brim-drain) cubic-bezier(0.6, 0, 0.3, 1);
}

.brim-wave {
  position: absolute;
  bottom: calc(100% - 0.5px);
  left: 0;
  width: 200%;
  height: 6px;
  fill: color-mix(in oklab, var(--brim-color) 62%, transparent);
  animation: brim-wave 1.5s linear infinite;
}

@keyframes brim-wave {
  to { transform: translateX(-50%); }
}

.brim-count {
  text-shadow: 0 1px 2px rgb(0 0 0 / 0.4), 0 0 10px rgb(0 0 0 / 0.35);
}

@media (hover: hover) {
  .brim-remove {
    opacity: 0;
    transition: opacity 0.15s, background-color 0.15s;
  }

  .group:hover .brim-remove,
  .brim-remove:focus-visible {
    opacity: 1;
  }
}

.brim-tile-enter-active,
.brim-tile-leave-active,
.brim-tile-move {
  transition: opacity 0.25s, transform 0.4s cubic-bezier(0.2, 0.9, 0.3, 1);
}

.brim-tile-leave-active {
  position: absolute;
  opacity: 0;
}

.brim-tile-enter-from {
  opacity: 0;
  transform: scale(0.85);
}

@media (prefers-reduced-motion: reduce) {
  .brim-wave {
    animation: none;
  }

  .brim-img,
  .brim-water,
  .brim-draining,
  .brim-tile-enter-active,
  .brim-tile-leave-active,
  .brim-tile-move {
    transition: none;
  }
}
</style>
