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
  pdf: '#ef4444',
  png: '#a855f7', jpg: '#a855f7', jpeg: '#a855f7', gif: '#a855f7', webp: '#a855f7', svg: '#a855f7', heic: '#a855f7',
  xls: '#16a34a', xlsx: '#16a34a', csv: '#16a34a', numbers: '#16a34a',
  mp4: '#eab308', mov: '#eab308', webm: '#eab308', mp3: '#eab308', wav: '#eab308',
  doc: '#3b82f6', docx: '#3b82f6', txt: '#3b82f6', md: '#3b82f6', pages: '#3b82f6',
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

function defaultHint(accept: string[] | undefined, maxSize: number) {
  const size = `up to ${Math.round(maxSize / MB)} MB each`
  if (!accept?.length) return `Any file · ${size}`
  const types = typeList(accept)
  return `${types.length > 3 ? `${types.slice(0, 3).join(', ')} and more` : types.join(', ')} · ${size}`
}

// The sample drop for autoplay: one slow, one quick, one that loses its connection, one too large
const SAMPLE = [
  { name: 'Q3-Board-Report.pdf', size: 4.2 * MB, rate: 0.82 },
  { name: 'Hero-Shot.png', size: 2.6 * MB, rate: 0.72 },
  { name: 'Budget-2027.xlsx', size: 1.3 * MB, rate: 0.3, failAt: 0.46 },
  { name: 'Product-Demo.mp4', size: 86 * MB, rate: 1 },
]

let seq = 0
const nextId = () => `dz-${++seq}`
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'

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
  if (props.accept?.length && !props.accept.map(a => a.toLowerCase()).includes(`.${ext(name)}`)) {
    const types = typeList(props.accept)
    return `Not supported – ${types.length > 3 ? `${types.slice(0, 3).join(', ')} and more` : types.join(', ')} only`
  }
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
        reject(new Error('Connection lost'))
        return
      }
      onProgress(p)
      if (p >= 1) {
        clearInterval(timer)
        resolve()
      }
    }, 100)
    if (run) run.timer = timer
  })
}

async function start(item: UploadItem, opts: { rate?: number, failAt?: number } = {}) {
  const token = (runs.get(item.id)?.token ?? 0) + 1
  clearInterval(runs.get(item.id)?.timer)
  runs.set(item.id, { token, startedAt: Date.now(), ...opts })
  update(item.id, { status: 'uploading', progress: 0, error: undefined })
  const alive = () => runs.get(item.id)?.token === token && items.value.some(x => x.id === item.id)
  const onProgress = (p: number) => {
    if (alive()) update(item.id, { progress: Math.max(0, Math.min(1, p)) })
  }
  try {
    if (props.onUpload && item.file) await props.onUpload(item.file, onProgress)
    else await simulate(item.id, item.size, opts.rate ?? 0.6 + Math.random() * 0.5, opts.failAt)(onProgress)
    if (!alive()) return
    update(item.id, { status: 'done', progress: 1 })
    announce.value = `${item.name} uploaded`
  }
  catch (e) {
    if (!alive()) return
    const message = e instanceof Error && e.message ? e.message : 'Upload failed'
    update(item.id, { status: 'error', error: message })
    shake[item.id] = (shake[item.id] ?? 0) + 1
    announce.value = `${item.name} failed: ${message}`
  }
}

function add(files: { name: string, size: number, file?: File, rate?: number, failAt?: number }[]) {
  const fresh = files.map((f) => {
    const error = check(f.name, f.size)
    const item: UploadItem = { id: nextId(), name: f.name, size: f.size, status: error ? 'rejected' : 'uploading', progress: 0, error, file: f.file }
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

// Stats for the rows and the last row of the card
let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  now.value = Date.now()
  clock = setInterval(() => {
    now.value = Date.now()
  }, 250)
})

function meta(item: UploadItem) {
  if (item.status === 'done') return mb(item.size) + ' MB'
  const loaded = `${mb(item.size * item.progress)} of ${mb(item.size)} MB`
  const run = runs.get(item.id)
  if (!run || item.progress <= 0 || !now.value) return loaded
  const elapsed = Math.max(0.1, (now.value - run.startedAt) / 1000)
  const left = (elapsed / item.progress) * (1 - item.progress)
  return `${loaded}\u2002·\u2002${left < 1.5 ? 'almost done' : `${Math.ceil(left)}s left`}`
}

const uploading = computed(() => items.value.filter(i => i.status === 'uploading'))
const doneCount = computed(() => items.value.filter(i => i.status === 'done').length)
const summary = computed(() => {
  const up = uploading.value
  if (!up.length) return null
  const total = up.reduce((s, i) => s + i.size, 0)
  const loaded = up.reduce((s, i) => s + i.size * i.progress, 0)
  return { count: up.length, bytes: `${mb(loaded)} of ${mb(total)} MB` }
})

// Autoplay: hover with four files, drop them, let them run
let timers: ReturnType<typeof setTimeout>[] = []
function play() {
  timers.forEach(clearTimeout)
  clear()
  dragCount.value = SAMPLE.length
  dragging.value = 1
  timers = [setTimeout(() => {
    dragging.value = 0
    add(SAMPLE.map(s => ({ ...s })))
  }, 1300)]
}
onMounted(() => {
  if (props.autoplay) play()
})
onBeforeUnmount(() => {
  timers.forEach(clearTimeout)
  clearInterval(clock)
  runs.forEach(r => clearInterval(r.timer))
})

defineExpose({ play, clear, add: onFiles })

function color(name: string) {
  return TYPE_COLOR[ext(name)] ?? '#9ca3af'
}
</script>

<template>
  <div
    class="dz w-full max-w-[520px] overflow-hidden rounded-xl bg-default text-[13px]/5 text-default shadow-xs ring ring-default"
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

    <div class="p-2">
      <button
        type="button"
        class="dz-area group flex w-full cursor-pointer flex-col items-center rounded-[10px] border border-dashed px-4 pt-[23px] pb-[23px] text-center outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
        :class="dragging ? 'border-blue-500 bg-blue-500/5 dark:border-blue-400 dark:bg-blue-400/8' : 'border-accented hover:border-(--ui-text-dimmed)'"
        :data-drag="dragging ? '' : undefined"
        :aria-describedby="`${id}-hint`"
        @click="pick"
      >
        <span class="dz-fan relative mb-3 block h-[38px] w-24" aria-hidden="true">
          <span class="dz-doc dz-doc-l">
            <span class="dz-tag text-red-500 bg-red-500/10">PDF</span>
          </span>
          <span class="dz-doc dz-doc-r">
            <span class="dz-tag text-violet-500 bg-violet-500/10">PNG</span>
          </span>
          <span class="dz-tile">
            <UIcon name="i-lucide-upload" class="size-4" :class="dragging ? 'text-blue-500 dark:text-blue-400' : 'text-muted'" />
          </span>
        </span>
        <span class="block text-[13px]/5 font-medium text-highlighted">
          <template v-if="dragging">Release to upload {{ dragCount }} {{ dragCount === 1 ? 'file' : 'files' }}</template>
          <template v-else>Drop files here or <span class="text-blue-500 dark:text-blue-400">browse</span></template>
        </span>
        <span :id="`${id}-hint`" class="mt-0.5 block text-xs text-muted">{{ hintText }}</span>
      </button>
    </div>

    <TransitionGroup tag="ul" name="dz-row" class="m-0 list-none px-2">
      <li
        v-for="(item, i) in items"
        :key="item.id"
        class="dz-row grid"
        :style="{ '--dz-i': i }"
      >
        <div class="min-h-0 overflow-hidden">
          <div
            :key="shake[item.id] ?? 0"
            class="flex items-center gap-2 border-t border-default py-2.5 pr-1 pl-2.5"
            :class="[i === 0 && 'border-t-0', shake[item.id] && 'dz-shake']"
          >
            <svg class="size-4 shrink-0 self-start mt-0.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M4.5 1.5h5L13 5v8.5a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Z" class="stroke-(--ui-border-accented)" stroke-width="1.2" />
              <path d="M9.5 1.5V5H13" class="stroke-(--ui-border-accented)" stroke-width="1.2" />
              <rect x="1.5" y="8" width="8.5" height="4" rx="1" :fill="color(item.name)" />
            </svg>
            <div class="min-w-0 flex-1">
              <div class="flex min-w-0 items-center gap-1.5">
                <span class="truncate text-[13px]/5 font-medium text-highlighted" :title="item.name">{{ item.name }}</span>
                <span v-if="item.status === 'done'" class="dz-pop grid size-3.5 shrink-0 place-items-center rounded-full bg-green-600 text-white dark:bg-green-500" aria-hidden="true">
                  <svg viewBox="0 0 12 12" class="size-2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6.2 5.1 8.2 9 4" /></svg>
                </span>
              </div>
              <div
                class="truncate text-xs tabular-nums"
                :class="item.status === 'error' || item.status === 'rejected' ? 'dz-fade text-red-500 dark:text-red-400' : 'text-muted'"
              >
                {{ item.status === 'error' || item.status === 'rejected' ? item.error : meta(item) }}
              </div>
              <div v-if="item.status !== 'rejected'" class="dz-barwrap grid" :data-hide="item.status === 'done' ? '' : undefined">
                <div class="min-h-0 overflow-hidden">
                  <div
                    class="mt-1 h-0.5 overflow-hidden rounded-full bg-elevated"
                    role="progressbar"
                    :aria-label="`${item.name} upload`"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    :aria-valuenow="Math.round(item.progress * 100)"
                  >
                    <div
                      class="dz-bar h-full origin-left rounded-full"
                      :class="item.status === 'error' ? 'bg-red-500' : 'bg-blue-500'"
                      :style="{ transform: `scaleX(${item.progress})` }"
                    />
                  </div>
                </div>
              </div>
            </div>
            <UButton
              v-if="item.status === 'error'"
              icon="i-lucide-rotate-cw"
              color="neutral"
              variant="ghost"
              size="xs"
              class="shrink-0 text-dimmed hover:text-default"
              :aria-label="`Retry ${item.name}`"
              @click="retry(item)"
            />
            <UButton
              icon="i-lucide-x"
              color="neutral"
              variant="ghost"
              size="xs"
              class="shrink-0 text-dimmed hover:text-default"
              :aria-label="`Remove ${item.name}`"
              @click="remove(item)"
            />
          </div>
        </div>
      </li>
    </TransitionGroup>

    <div class="flex min-h-11 items-center gap-2 border-t border-default py-2 pr-2 pl-4 text-xs">
      <template v-if="!items.length">
        <span class="text-muted">No files yet</span>
      </template>
      <template v-else-if="summary">
        <span class="dz-shimmer text-muted">Uploading {{ summary.count }} of {{ items.length }}</span>
        <span class="text-dimmed" aria-hidden="true">·</span>
        <span class="tabular-nums text-muted">{{ summary.bytes }}</span>
      </template>
      <template v-else>
        <UIcon
          :name="doneCount === items.length ? 'i-lucide-circle-check' : 'i-lucide-circle-alert'"
          class="size-4 shrink-0"
          :class="doneCount === items.length ? 'text-green-600 dark:text-green-500' : 'text-amber-500'"
        />
        <span class="text-default">{{ doneCount }} of {{ items.length }} uploaded</span>
        <UButton label="Clear" color="neutral" variant="outline" size="sm" class="ms-auto text-[13px]/5" @click="clear" />
      </template>
    </div>
  </div>
</template>

<style>
.dz-fan { --dz-ease: cubic-bezier(0.22, 1, 0.36, 1); }
.dz-tile {
  position: absolute; left: 50%; top: 0; z-index: 2;
  display: grid; place-items: center;
  width: 32px; height: 36px; margin-left: -16px;
  border-radius: 8px;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.05);
}
.dz-doc {
  position: absolute; left: 50%; top: 6px;
  width: 28px; height: 32px; margin-left: -14px;
  border-radius: 5px;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border-accented);
  transition: transform 320ms var(--dz-ease);
}
.dz-doc::after {
  content: ''; position: absolute; right: -1px; top: -1px;
  width: 8px; height: 8px;
  border-bottom-left-radius: 3px;
  background: var(--ui-bg-muted);
  box-shadow: -1px 1px 0 var(--ui-border-accented);
}
.dz-tag {
  position: absolute; bottom: 5px; left: 3px;
  padding: 0 3px; border-radius: 3px;
  font-size: 6.5px; line-height: 11px; font-weight: 500; letter-spacing: 0.04em;
}
.dz-doc-l { transform: translateX(-15px) rotate(-9deg); }
.dz-doc-r { transform: translateX(15px) rotate(9deg); }
.dz-doc-r .dz-tag { left: auto; right: 3px; }
.dz-area:hover .dz-doc-l { transform: translateX(-18px) rotate(-11deg); }
.dz-area:hover .dz-doc-r { transform: translateX(18px) rotate(11deg); }
.dz-area[data-drag] .dz-doc-l { transform: translate(-30px, 2px) rotate(-14deg); }
.dz-area[data-drag] .dz-doc-r { transform: translate(30px, 2px) rotate(14deg); }
.dz-area { transition: border-color 200ms, background-color 200ms; }

.dz-row { grid-template-rows: 1fr; }
.dz-row-enter-active { transition: grid-template-rows 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms; transition-delay: calc(var(--dz-i, 0) * 70ms); }
.dz-row-leave-active { transition: grid-template-rows 260ms cubic-bezier(0.4, 0, 0.2, 1), opacity 200ms; }
.dz-row-enter-from, .dz-row-leave-to { grid-template-rows: 0fr; opacity: 0; }

.dz-barwrap { grid-template-rows: 1fr; transition: grid-template-rows 280ms cubic-bezier(0.4, 0, 0.2, 1) 500ms, opacity 240ms 300ms; }
.dz-barwrap[data-hide] { grid-template-rows: 0fr; opacity: 0; }
.dz-bar { transition: transform 200ms linear, background-color 200ms; }

.dz-pop { animation: dz-pop 360ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.dz-fade { animation: dz-fade 240ms ease-out; }
.dz-shake { animation: dz-shake 380ms cubic-bezier(0.36, 0.07, 0.19, 0.97); }

.dz-shimmer {
  background: linear-gradient(90deg, var(--ui-text-muted) 0%, var(--ui-text-muted) 40%, var(--ui-text-dimmed) 50%, var(--ui-text-muted) 60%, var(--ui-text-muted) 100%);
  background-size: 300% 100%;
  -webkit-background-clip: text; background-clip: text;
  color: transparent;
  animation: dz-shimmer 1.8s linear infinite;
}

@keyframes dz-pop { from { transform: scale(0); } to { transform: scale(1); } }
@keyframes dz-fade { from { opacity: 0; } }
@keyframes dz-shake {
  20% { transform: translateX(-3px); }
  40% { transform: translateX(3px); }
  60% { transform: translateX(-2px); }
  80% { transform: translateX(1px); }
}
@keyframes dz-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }

@media (prefers-reduced-motion: reduce) {
  .dz *, .dz-row-enter-active, .dz-row-leave-active { transition: none !important; animation: none !important; }
  .dz-shimmer { color: var(--ui-text-muted); }
}
</style>
