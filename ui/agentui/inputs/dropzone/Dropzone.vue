<script lang="ts">
export type UploadStatus = 'uploading' | 'done' | 'error' | 'rejected'
export interface UploadItem {
  id: string
  name: string
  /** In bytes */
  size: number
  status: UploadStatus
  /** 0 to 1 */
  progress: number
  error?: string
  file?: File
}
export type UploadFn = (file: File, onProgress: (p: number) => void) => Promise<void>

const MB = 1024 * 1024

const TYPE_COLOR: Record<string, string> = {
  pdf: '#f04438',
  png: '#a651f0', jpg: '#a651f0', jpeg: '#a651f0', gif: '#a651f0', webp: '#a651f0', svg: '#a651f0', heic: '#a651f0',
  xls: '#1e8a4f', xlsx: '#1e8a4f', csv: '#1e8a4f', numbers: '#1e8a4f',
  mp4: '#e8b000', mov: '#e8b000', webm: '#e8b000', mp3: '#e8b000', wav: '#e8b000',
  doc: '#2f7cf6', docx: '#2f7cf6', txt: '#2f7cf6', md: '#2f7cf6', pages: '#2f7cf6',
  zip: '#78716c',
}

function ext(name: string) {
  const i = name.lastIndexOf('.')
  return i < 0 ? '' : name.slice(i + 1).toLowerCase()
}

function mb(bytes: number) {
  return (bytes / MB).toFixed(1)
}

function typeList(accept: string[]) {
  return accept.map(a => a.replace(/^\./, '').toUpperCase())
}

function shortTypes(accept: string[]) {
  const types = typeList(accept)
  return types.length > 3 ? `${types.slice(0, 3).join(', ')} and more` : types.join(', ')
}

function defaultHint(accept: string[] | undefined, maxSize: number) {
  const size = `up to ${Math.round(maxSize / MB)} MB each`
  return accept?.length ? `${shortTypes(accept)} · ${size}` : `Any file · ${size}`
}

// The sample drop for autoplay: one slow, one quick, one that loses its connection, one too large
const SAMPLE = [
  { name: 'Q3-Board-Report.pdf', size: 4.2 * MB, rate: 1.15 },
  { name: 'Hero-Shot.png', size: 2.6 * MB, rate: 0.95 },
  { name: 'Budget-2027.xlsx', size: 1.3 * MB, rate: 0.45, failAt: 0.62 },
  { name: 'Product-Demo.mp4', size: 86 * MB, rate: 1 },
]

let seq = 0
const nextId = () => `dz-${++seq}`
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import { useTicker } from '../../../motion'

export interface DropzoneProps {
  /** Allowed extensions, e.g. [".pdf", ".png"]; any file when left out */
  accept?: string[]
  /** Largest file in bytes */
  maxSize?: number
  /** Uploads one file and reports progress from 0 to 1; reject to mark it failed. Simulated when left out */
  onUpload?: UploadFn
  /** Text under the title; defaults to the accepted types and the size limit */
  hint?: string
  /** Plays a sample drop of four files */
  autoplay?: boolean
}

const props = withDefaults(defineProps<DropzoneProps>(), { maxSize: 25 * MB })
const emit = defineEmits<{ change: [items: UploadItem[]] }>()

const id = useId()
const items = ref<UploadItem[]>([])
const announce = ref('')
const dragging = ref(0)
const input = ref<HTMLInputElement>()
const hintText = computed(() => props.hint ?? defaultHint(props.accept, props.maxSize))
const maxLabel = computed(() => `${Math.round(props.maxSize / MB)} MB`)

// Per-upload bookkeeping that does not belong in the public items
const runs = new Map<string, { token: number, startedAt: number, rate?: number, failAt?: number, timer?: ReturnType<typeof setInterval> }>()
const shake = reactive<Record<string, number>>({})
const now = ref(0)

watch(items, list => emit('change', list.map(i => ({ ...i }))), { deep: true })

function update(itemId: string, patch: Partial<UploadItem>) {
  const i = items.value.findIndex(x => x.id === itemId)
  if (i >= 0) items.value[i] = { ...items.value[i]!, ...patch }
}

function check(name: string, size: number): string | undefined {
  if (props.accept?.length && !props.accept.map(a => a.toLowerCase()).includes(`.${ext(name)}`))
    return `Not supported – ${shortTypes(props.accept)} only`
  if (size > props.maxSize) return `Too large – max ${maxLabel.value}`
}

function simulate(itemId: string, size: number, rate: number, failAt?: number) {
  return (onProgress: (p: number) => void) => new Promise<void>((resolve, reject) => {
    let p = 0
    const run = runs.get(itemId)
    const timer = setInterval(() => {
      // A little unevenness so the bars don't move in lockstep
      p = Math.min(1, p + ((rate * MB) / size) * 0.1 * (0.75 + Math.random() * 0.5))
      if (failAt != null && p >= failAt) {
        clearInterval(timer)
        onProgress(failAt)
        reject(new Error('Connection lost'))
        return
      }
      onProgress(p)
      if (p >= 1) {
        clearInterval(timer)
        setTimeout(resolve, 100)
      }
    }, 100)
    if (run) run.timer = timer
  })
}

async function start(item: UploadItem, opts: { rate?: number, failAt?: number } = {}) {
  const token = (runs.get(item.id)?.token ?? 0) + 1
  clearInterval(runs.get(item.id)?.timer)
  const real = !!(props.onUpload && item.file)
  const rate = real ? undefined : opts.rate ?? 0.6 + Math.random() * 0.5
  runs.set(item.id, { token, startedAt: Date.now(), rate, failAt: opts.failAt })
  update(item.id, { status: 'uploading', progress: 0, error: undefined })
  const alive = () => runs.get(item.id)?.token === token && items.value.some(x => x.id === item.id)
  const onProgress = (p: number) => {
    if (alive()) update(item.id, { progress: Math.max(0, Math.min(1, p)) })
  }
  try {
    if (real) await props.onUpload!(item.file!, onProgress)
    else await simulate(item.id, item.size, rate!, opts.failAt)(onProgress)
    if (!alive()) return
    update(item.id, { status: 'done', progress: 1 })
    announce.value = `${item.name} uploaded`
  }
  catch (e) {
    if (!alive()) return
    const message = e instanceof Error && e.message ? e.message : 'Upload failed'
    update(item.id, { status: 'error', error: message })
    shake[item.id] = (shake[item.id] ?? 0) + 1
    announce.value = `${item.name}: upload failed`
  }
}

function add(files: { name: string, size: number, file?: File, rate?: number, failAt?: number }[]) {
  const fresh = files.map((f) => {
    const error = check(f.name, f.size)
    const item: UploadItem = { id: nextId(), name: f.name, size: f.size, status: error ? 'rejected' : 'uploading', progress: 0, error, file: f.file }
    if (error) shake[item.id] = 1
    return { item, f }
  })
  items.value = [...items.value, ...fresh.map(x => x.item)]
  const rejected = fresh.filter(x => x.item.status === 'rejected')
  if (rejected.length) announce.value = rejected.map(x => `${x.item.name}: ${x.item.error}`).join('. ')
  fresh.forEach(({ item, f }) => item.status === 'uploading' && start(item, { rate: f.rate, failAt: f.failAt }))
}

function retry(item: UploadItem) {
  const run = runs.get(item.id)
  start(item, { rate: run?.rate })
}

function remove(item: UploadItem) {
  clearInterval(runs.get(item.id)?.timer)
  runs.delete(item.id)
  items.value = items.value.filter(x => x.id !== item.id)
  announce.value = `${item.name} removed`
}

function clear() {
  runs.forEach(r => clearInterval(r.timer))
  runs.clear()
  items.value = []
}

function onFiles(list: FileList | null | undefined) {
  if (!list?.length) return
  add([...list].map(file => ({ name: file.name, size: file.size, file })))
}

// Drag – counted because enter/leave fire for every child
const dragCount = ref(0)
let depth = 0
function onDragEnter(e: DragEvent) {
  if (!e.dataTransfer?.types.includes('Files')) return
  e.preventDefault()
  depth++
  dragging.value = 1
  dragCount.value = e.dataTransfer.items?.length || dragCount.value
}
function onDragOver(e: DragEvent) {
  if (!dragging.value) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
}
function onDragLeave() {
  depth = Math.max(0, depth - 1)
  if (!depth) dragging.value = 0
}
function onDrop(e: DragEvent) {
  e.preventDefault()
  depth = 0
  dragging.value = 0
  onFiles(e.dataTransfer?.files)
}

function pick() {
  input.value?.click()
}

function eta(item: UploadItem) {
  const run = runs.get(item.id)
  const elapsed = run && now.value ? (now.value - run.startedAt) / 1000 : 0
  if (item.progress <= 0 || elapsed < 0.25) return 'starting'
  // Simulated uploads know their rate; real ones extrapolate from what has been sent so far
  const left = run?.rate ? (item.size * (1 - item.progress)) / (run.rate * MB) : (elapsed / item.progress) * (1 - item.progress)
  return left <= 1 ? 'almost done' : `${Math.ceil(left)}s left`
}

const uploading = computed(() => items.value.filter(i => i.status === 'uploading'))
const root = ref<HTMLElement>()
useTicker(root, () => (now.value = Date.now()), { fps: 10, active: () => uploading.value.length > 0 })
const doneCount = computed(() => items.value.filter(i => i.status === 'done').length)
const summary = computed(() => {
  const up = uploading.value
  if (!up.length) return null
  const total = up.reduce((s, i) => s + i.size, 0)
  const loaded = up.reduce((s, i) => s + i.size * i.progress, 0)
  return { count: up.length, bytes: `${mb(loaded)} of ${mb(total)} MB` }
})
const footState = computed(() => (!items.value.length ? 'empty' : summary.value ? 'busy' : 'done'))

// Autoplay: hover with four files, drop them one after another, let them run
let timers: ReturnType<typeof setTimeout>[] = []
function play() {
  timers.forEach(clearTimeout)
  clear()
  dragCount.value = SAMPLE.length
  timers = [
    setTimeout(() => (dragging.value = 1), 300),
    setTimeout(() => (dragging.value = 0), 1450),
    ...SAMPLE.map((s, i) => setTimeout(() => add([{ ...s }]), 1450 + i * 125)),
  ]
}
onMounted(() => {
  if (props.autoplay) play()
})
onBeforeUnmount(() => {
  timers.forEach(clearTimeout)
  runs.forEach(r => clearInterval(r.timer))
})

defineExpose({ play, clear, add: onFiles })

function color(name: string) {
  return TYPE_COLOR[ext(name)] ?? '#9ca3af'
}
</script>

<template>
  <div
    ref="root"
    class="dz w-full max-w-[520px] rounded-[10px] text-[13px]/5"
    @dragenter="onDragEnter"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
    <input
      ref="input"
      type="file"
      multiple
      class="sr-only"
      tabindex="-1"
      aria-hidden="true"
      :accept="accept?.join(',')"
      @change="onFiles(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''"
    >

    <div class="px-2 pt-2 pb-1">
      <button
        type="button"
        class="dz-area mb-1 flex w-full cursor-pointer flex-col items-center rounded-[10px] border border-dashed px-4 pt-6 pb-5 text-center outline-none"
        :data-drag="dragging ? '' : undefined"
        :aria-describedby="`${id}-hint`"
        @click="pick"
      >
        <span class="dz-fan relative mb-3 block h-11 w-16" aria-hidden="true">
          <span v-for="(tag, side) in ['PDF', 'PNG']" :key="tag" class="dz-doc" :class="side ? 'dz-doc-r' : 'dz-doc-l'">
            <svg viewBox="0 0 30 36" class="block size-full overflow-visible">
              <path d="M5 1h14l10 10v20a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V5a4 4 0 0 1 4-4Z" class="dz-doc-page" />
              <path d="M19 1v6a4 4 0 0 0 4 4h6" class="dz-doc-fold" />
              <g :fill="side ? '#a651f0' : '#f04438'">
                <rect :x="side ? 6.4 : 0" y="19" width="23.6" height="11" rx="3" fill-opacity="0.12" />
                <text :x="side ? 10.4 : 4" y="27.2" class="dz-doc-tag">{{ tag }}</text>
              </g>
            </svg>
          </span>
          <span class="dz-tile">
            <UIcon name="i-lucide-upload" class="dz-arrow size-[14px]" />
          </span>
        </span>
        <span :key="dragging" class="dz-in block font-medium text-(--dz-text)">
          <template v-if="dragging">Release to upload {{ dragCount }} {{ dragCount === 1 ? 'file' : 'files' }}</template>
          <template v-else><span class="dz-for-mouse">Drop files here or <span class="text-(--dz-blue)">browse</span></span><span class="dz-for-touch">Tap to <span class="text-(--dz-blue)">choose files</span></span></template>
        </span>
        <span :id="`${id}-hint`" class="block text-xs text-(--dz-muted)">{{ hintText }}</span>
      </button>

      <TransitionGroup tag="ul" name="dz-row" class="m-0 list-none p-0">
        <li v-for="item in items" :key="item.id" class="dz-row grid">
          <div class="flex min-h-0 flex-col justify-center overflow-hidden">
            <div
              :key="shake[item.id] ?? 0"
              class="dz-line flex items-center gap-2.5 py-2 pl-2"
              :class="{ 'dz-shake': shake[item.id] }"
            >
              <svg class="mt-0.5 size-4 shrink-0 self-start" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4 1.75h5L12.25 5v8c0 .69-.56 1.25-1.25 1.25H4c-.69 0-1.25-.56-1.25-1.25V3c0-.69.56-1.25 1.25-1.25Z" class="dz-file" />
                <path d="M9 1.75V4a1 1 0 0 0 1 1h2.25" class="dz-file" style="fill: none" />
                <rect x="1" y="8.5" width="9" height="4.5" rx="1.25" :fill="color(item.name)" />
              </svg>
              <div class="min-w-0 flex-1">
                <div class="flex h-5 min-w-0 items-center gap-1.5">
                  <span class="truncate font-medium text-(--dz-text)" :title="item.name">{{ item.name }}</span>
                  <svg v-if="item.status === 'done'" class="dz-pop size-3.5 shrink-0 text-(--dz-green)" viewBox="0 0 16 16" aria-hidden="true">
                    <circle cx="8" cy="8" r="6.5" fill="currentColor" />
                    <path d="m5.3 8.2 1.9 1.8 3.5-3.8" fill="none" stroke="var(--dz-card)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </div>
                <div :key="item.status" class="dz-in truncate text-xs text-(--dz-muted) tabular-nums">
                  <span v-if="item.status === 'error' || item.status === 'rejected'" class="text-(--dz-red)">{{ item.error }}</span>
                  <template v-else-if="item.status === 'done'">{{ mb(item.size) }} MB</template>
                  <template v-else>
                    {{ mb(item.size * item.progress) }} of {{ mb(item.size) }} MB<span class="mx-[5px] text-(--dz-dot)">·</span>{{ eta(item) }}
                  </template>
                </div>
                <div
                  v-if="item.status !== 'rejected'"
                  class="dz-track"
                  :data-hide="item.status === 'done' ? '' : undefined"
                  role="progressbar"
                  :aria-label="`${item.name} upload`"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  :aria-valuenow="Math.round(item.progress * 100)"
                >
                  <span class="dz-bar" :data-error="item.status === 'error' ? '' : undefined" :style="{ transform: `scaleX(${item.progress})` }" />
                </div>
              </div>
              <div class="flex shrink-0 gap-0.5">
                <button v-if="item.status === 'error'" type="button" class="dz-icon-btn" :aria-label="`Retry ${item.name}`" @click="retry(item)">
                  <UIcon name="i-lucide-rotate-cw" class="size-[14px]" />
                </button>
                <button type="button" class="dz-icon-btn" :aria-label="`Remove ${item.name}`" @click="remove(item)">
                  <UIcon name="i-lucide-x" class="size-[13.5px]" />
                </button>
              </div>
            </div>
          </div>
        </li>
      </TransitionGroup>
    </div>

    <div class="dz-foot flex h-11 items-center gap-3 pr-2 pl-4 text-xs text-(--dz-muted) tabular-nums">
      <span v-if="footState === 'empty'" key="empty" class="dz-in">No files yet</span>
      <span v-else-if="footState === 'busy' && summary" key="busy" class="dz-in text-(--dz-soft)">
        <span class="dz-sweep" :data-text="`Uploading ${summary.count} of ${items.length}`">Uploading {{ summary.count }} of {{ items.length }}</span><span class="mx-[5px] text-(--dz-dot)">·</span>{{ summary.bytes }}
      </span>
      <template v-else>
        <span key="done" class="dz-in flex items-center gap-1.5 text-(--dz-text)">
          <svg class="size-4 shrink-0" :class="doneCount === items.length ? 'text-(--dz-green)' : 'text-(--dz-amber)'" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="6.5" fill="currentColor" />
            <path v-if="doneCount === items.length" d="m5.3 8.2 1.9 1.8 3.5-3.8" fill="none" stroke="var(--dz-card)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
            <g v-else fill="var(--dz-card)">
              <rect x="7.4" y="4.6" width="1.2" height="4.4" rx="0.6" />
              <circle cx="8" cy="10.9" r="0.75" />
            </g>
          </svg>
          {{ doneCount }} of {{ items.length }} uploaded
        </span>
        <button type="button" class="dz-clear dz-in ms-auto" @click="clear">Clear</button>
      </template>
    </div>
  </div>
</template>

<style>
.dz-for-touch { display: none; }
@media (hover: none) and (pointer: coarse) {
  .dz-for-mouse { display: none; }
  .dz-for-touch { display: inline; }
}
.dz {
  --dz-card: var(--ui-bg);
  --dz-text: rgb(0 0 0 / 0.88);
  --dz-strong: #000;
  --dz-soft: rgb(0 0 0 / 0.61);
  --dz-muted: rgb(0 0 0 / 0.45);
  --dz-icon: rgb(0 0 0 / 0.447);
  --dz-dot: rgb(0 0 0 / 0.27);
  --dz-line: rgb(0 0 0 / 0.06);
  --dz-dash: rgb(0 0 0 / 0.12);
  --dz-dash-hover: rgb(0 0 0 / 0.22);
  --dz-hover: rgb(0 0 0 / 0.04);
  --dz-doc: rgb(0 0 0 / 0.14);
  --dz-blue: rgb(0 96 226 / 0.765);
  --dz-drag-bg: rgb(0 96 226 / 0.035);
  --dz-red: #f04438;
  --dz-green: #1e8a4f;
  --dz-amber: #e8b000;
  --dz-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --dz-sheen: rgb(0 0 0 / 0.9);
  --dz-ease: cubic-bezier(0.22, 1, 0.36, 1);
  background: var(--dz-card);
  color: var(--dz-text);
  box-shadow: var(--dz-shadow);
}
.dark .dz {
  --dz-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --dz-text: rgb(255 255 255 / 0.9);
  --dz-strong: #fff;
  --dz-soft: rgb(255 255 255 / 0.62);
  --dz-muted: rgb(255 255 255 / 0.46);
  --dz-icon: rgb(255 255 255 / 0.5);
  --dz-dot: rgb(255 255 255 / 0.3);
  --dz-line: rgb(255 255 255 / 0.08);
  --dz-dash: rgb(255 255 255 / 0.16);
  --dz-dash-hover: rgb(255 255 255 / 0.26);
  --dz-hover: rgb(255 255 255 / 0.05);
  --dz-doc: rgb(255 255 255 / 0.2);
  --dz-blue: #4fb0fe;
  --dz-drag-bg: rgb(77 141 255 / 0.07);
  --dz-red: #ff6b5f;
  --dz-green: #5fc88a;
  --dz-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --dz-sheen: rgb(255 255 255 / 0.82);
}

.dz-area {
  border-color: var(--dz-dash);
  background: var(--dz-card);
  transition: background-color 160ms, border-color 160ms;
}
.dz-area:hover { border-color: var(--dz-dash-hover); background: color-mix(in srgb, var(--dz-card), var(--dz-strong) 2%); }
.dz-area[data-drag] { border-color: var(--dz-blue); background: var(--dz-drag-bg); }
.dz-area:focus-visible { border-color: var(--dz-blue); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dz-blue) 25%, transparent); }

.dz-doc, .dz-tile {
  position: absolute; left: 32px; top: 8px;
  width: 30px; height: 36px; margin-left: -15px;
  border-radius: 6px;
  transition: transform 420ms var(--dz-ease);
}
.dz-doc-page { fill: var(--dz-card); stroke: var(--dz-doc); stroke-width: 0.9; }
.dz-doc-fold { fill: none; stroke: var(--dz-doc); stroke-width: 0.9; }
.dz-file { fill: var(--dz-card); stroke: var(--dz-icon); stroke-width: 1.1; }
.dz-doc-tag { font-size: 6.5px; font-weight: 500; letter-spacing: 0.04em; }
.dz-doc-l { transform: translate(-12px, 2px) rotate(-10deg); }
.dz-doc-r { transform: translate(12px, 2px) rotate(10deg); }
.dz-tile {
  display: grid; place-items: center;
  background: var(--dz-card);
  box-shadow: var(--dz-shadow);
  color: var(--dz-icon);
  transform: translateY(-2px);
}
.dz-area:hover .dz-tile { transform: translateY(-4px); color: var(--dz-text); }
.dz-area[data-drag] .dz-doc-l { transform: translate(-28px, 0) rotate(-16deg); }
.dz-area[data-drag] .dz-doc-r { transform: translate(28px, 0) rotate(16deg); }
.dz-area[data-drag] .dz-tile { transform: translateY(-8px) scale(1.05); color: var(--dz-blue); }
.dz-area[data-drag] .dz-arrow { animation: dz-bob 900ms ease-in-out infinite; }
.dz-tile .dz-arrow { transition: color 160ms; }

.dz-row { grid-template-rows: 1fr; }
.dz-row + .dz-row .dz-line { border-top: 1px solid var(--dz-line); }
.dz-row-enter-active { animation: dz-grow 420ms var(--dz-ease) both; }
.dz-row-leave-active { transition: grid-template-rows 260ms var(--dz-ease), opacity 200ms; }
.dz-row-leave-to { grid-template-rows: 0fr; opacity: 0; }

.dz-track {
  height: 2px; margin: 6px 0 2px; overflow: hidden;
  border-radius: 1px; background: var(--dz-line);
  transition: height 320ms var(--dz-ease) 250ms, margin 320ms var(--dz-ease) 250ms, opacity 200ms 200ms;
}
.dz-track[data-hide] { height: 0; margin: 0; opacity: 0; }
.dz-bar {
  display: block; height: 100%; transform-origin: left;
  background: var(--dz-blue);
  transition: transform 200ms linear, background-color 200ms;
}
.dz-bar[data-error] { background: var(--dz-red); }

.dz-icon-btn {
  display: grid; place-items: center; width: 28px; height: 28px;
  border-radius: 6px; color: var(--dz-icon); cursor: pointer;
  transition: background-color 120ms, color 120ms;
}
.dz-icon-btn:hover { background: var(--dz-hover); color: var(--dz-text); }
.dz-icon-btn:focus-visible, .dz-clear:focus-visible { outline: 2px solid var(--dz-blue); outline-offset: 1px; }

.dz-foot { border-top: 1px solid var(--dz-line); }
.dz-clear {
  height: 28px; padding: 0 10px; border-radius: 6px;
  background: var(--dz-card); box-shadow: var(--dz-shadow);
  color: var(--dz-strong); font-size: 13px; line-height: 20px; font-weight: 500; cursor: pointer;
}

.dz-sweep { position: relative; }
.dz-sweep::after {
  content: attr(data-text); position: absolute; inset: 0;
  background: linear-gradient(90deg, transparent 38%, var(--dz-sheen) 50%, transparent 62%);
  background-size: 300% 100%;
  -webkit-background-clip: text; background-clip: text; color: transparent;
  animation: dz-sweep 1.6s linear infinite;
}

.dz-in { animation: dz-in 240ms var(--dz-ease) backwards; }
.dz-pop { animation: dz-pop 450ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.dz-shake { animation: dz-shake 380ms ease both; }

@keyframes dz-grow { from { grid-template-rows: 0fr; opacity: 0; } }
@keyframes dz-in { from { opacity: 0; transform: translateY(3px); } }
@keyframes dz-pop { from { transform: scale(0.4); } }
@keyframes dz-bob { 50% { transform: translateY(-3px); } }
@keyframes dz-shake {
  20% { transform: translateX(-3px); }
  40% { transform: translateX(3px); }
  60% { transform: translateX(-2px); }
  80% { transform: translateX(1px); }
}
@keyframes dz-sweep { from { background-position: 100% 0; } to { background-position: 0 0; } }

@media (prefers-reduced-motion: reduce) {
  .dz *, .dz-row-enter-active, .dz-row-leave-active { transition: none !important; animation: none !important; }
  .dz-sweep::after { display: none; }
}
</style>
