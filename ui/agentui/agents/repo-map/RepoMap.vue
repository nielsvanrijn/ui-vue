<script lang="ts">
const GROUP_HEAD = 21
const MARK = 22

function plural(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import RepoMark from './RepoMark.vue'
import { PALETTE, SOLO, folderOf, inset, treemap, type Rect, type RepoAgent, type RepoFile } from './repo-map'

export interface RepoMapProps {
  files: RepoFile[]
  agents?: RepoAgent[]
  /** The repo's name, in the bar */
  title?: string
  branch?: string
  /** How many folder levels group the files */
  depth?: number
}

const props = withDefaults(defineProps<RepoMapProps>(), {
  agents: () => [],
  depth: 2,
})

const uid = useId()

/* ---------- Agents ---------- */

const agentList = computed(() => props.agents.map((a, i) => ({
  ...a,
  action: a.action ?? 'edit',
  tone: a.color ?? (props.agents.length === 1 ? SOLO : PALETTE[i % PALETTE.length]!),
})))
const agentMap = computed(() => new Map(agentList.value.map(a => [a.id, a])))

/* ---------- Files ---------- */

const fileList = computed(() => {
  const seen = new Set<string>()
  return props.files.filter(f => !seen.has(f.path) && seen.add(f.path)).map((f) => {
    const here = agentList.value.filter(a => a.file === f.path)
    const editors = here.filter(a => a.action === 'edit')
    const readers = here.filter(a => a.action === 'read')
    const edits = f.edits ?? []
    const added = edits.reduce((s, e) => s + (e.added ?? 0), 0)
    const removed = edits.reduce((s, e) => s + (e.removed ?? 0), 0)
    const last = edits.at(-1)?.agent
    const conflict = editors.length > 1
    const editor = editors[0]
    const tintAgent = editor?.id ?? last
    const name = f.path.split('/').pop() || f.path
    return {
      ...f,
      name,
      dir: f.path.slice(0, f.path.length - name.length),
      folder: folderOf(f.path, props.depth),
      here,
      editors,
      readers,
      edits,
      added,
      removed,
      conflict,
      editing: !!editor && !conflict,
      tone: tintAgent ? agentMap.value.get(tintAgent)?.tone : undefined,
      tintAgent,
      // A changed file keeps its own tint in the read outline
      readTone: !editor && readers[0] ? (last ? agentMap.value.get(last)?.tone : undefined) ?? readers[0].tone : undefined,
    }
  })
})
type FileView = (typeof fileList.value)[number]

const groups = computed(() => {
  const map = new Map<string, FileView[]>()
  for (const f of fileList.value) {
    if (!map.has(f.folder)) map.set(f.folder, [])
    map.get(f.folder)!.push(f)
  }
  return [...map].map(([name, files]) => ({ name, files, lines: files.reduce((s, f) => s + Math.max(1, f.lines || 0), 0) }))
})

const changed = computed(() => fileList.value.filter(f => f.edits.length || f.editors.length).length)
const conflicts = computed(() => fileList.value.filter(f => f.conflict).length)

/** Files each agent touched: what it changed and where it is now */
const touched = computed(() => {
  const map = new Map<string, Set<string>>()
  agentList.value.forEach(a => map.set(a.id, new Set(a.file ? [a.file] : [])))
  for (const f of fileList.value) for (const e of f.edits) map.get(e.agent)?.add(f.path)
  return map
})

/* ---------- Layout ---------- */

const map = ref<HTMLElement>()
const size = ref({ w: 720, h: 340 })
let ro: ResizeObserver | undefined

const layout = computed(() => {
  const { w, h } = size.value
  const out = new Map<string, Rect>()
  const groupRects = treemap(groups.value.map(g => g.lines), { x: 2, y: 2, w: w - 4, h: h - 4 }).map(r => inset(r, 1))
  const groupsOut = groups.value.map((g, i) => {
    const r = groupRects[i]!
    const inner = { x: r.x + 2, y: r.y + GROUP_HEAD, w: r.w - 4, h: r.h - GROUP_HEAD - 2 }
    treemap(g.files.map(f => Math.max(1, f.lines || 0)), inner, 'reach').forEach((fr, j) => out.set(g.files[j]!.path, inset(fr, 1.5)))
    return { name: g.name, rect: r }
  })
  return { groups: groupsOut, files: out }
})
const rectOf = (path: string) => layout.value.files.get(path) ?? { x: 0, y: 0, w: 0, h: 0 }
const showName = (path: string) => rectOf(path).w >= 54 && rectOf(path).h >= 24
/** False when a mark in the file would cover a label line ending `bottom` px below its top */
const clearOfMarks = (f: { path: string, here: unknown[] }, bottom: number) => !f.here.length || rectOf(f.path).h - MARK - 4 >= bottom

/** The agents' marks, side by side at the bottom left of the file they are in */
const marks = computed(() => {
  const count = new Map<string, number>()
  return agentList.value.filter(a => a.file && layout.value.files.has(a.file)).map((a) => {
    const r = rectOf(a.file!)
    const k = count.get(a.file!) ?? 0
    count.set(a.file!, k + 1)
    return { ...a, x: Math.floor(r.x + 5) + k * MARK, y: Math.floor(r.y + r.h - MARK - 4) }
  })
})

/* ---------- Looking at one agent ---------- */

const watching = ref<string | null>(null)
const lit = (f: FileView) => !watching.value || touched.value.get(watching.value)?.has(f.path)

/* ---------- Card and keyboard ---------- */

const hovered = ref<string | null>(null)
const focusIndex = ref(0)
const focused = ref<string | null>(null)
const cardHidden = ref(false)
const cardPath = computed(() => (cardHidden.value ? null : hovered.value ?? focused.value))
const cardFile = computed(() => fileList.value.find(f => f.path === cardPath.value))

const cardRows = computed(() => {
  const f = cardFile.value
  if (!f) return []
  const rows = new Map<string, { id: string, name: string, tone: string, status: string, warn?: boolean }>()
  for (const a of f.here) {
    rows.set(a.id, { id: a.id, name: a.name, tone: a.tone, status: f.conflict && a.action === 'edit' ? 'Conflict' : a.action === 'read' ? 'Reading' : 'Editing', warn: f.conflict && a.action === 'edit' })
  }
  const sums = new Map<string, { added: number, removed: number }>()
  for (const e of f.edits) {
    const s = sums.get(e.agent) ?? { added: 0, removed: 0 }
    s.added += e.added ?? 0
    s.removed += e.removed ?? 0
    sums.set(e.agent, s)
  }
  for (const [id, s] of sums) {
    if (rows.has(id)) continue
    const a = agentMap.value.get(id)
    rows.set(id, { id, name: a?.name ?? id, tone: a?.tone ?? SOLO, status: `+${s.added} −${s.removed}` })
  }
  return [...rows.values()]
})

const cardStyle = computed(() => {
  const r = cardPath.value ? rectOf(cardPath.value) : null
  if (!r) return {}
  const width = Math.min(256, size.value.w - 8)
  const left = Math.min(Math.max(4, r.x + Math.min(r.w, 120) - 24), size.value.w - width - 4)
  const below = r.y + r.h + 6
  return below + 120 < size.value.h || r.y < 130
    ? { left: `${left}px`, top: `${Math.min(below, size.value.h - 20)}px`, width: `${width}px` }
    : { left: `${left}px`, bottom: `${size.value.h - r.y + 6}px`, width: `${width}px` }
})

function labelOf(f: FileView) {
  const parts = [`${f.path}, ${plural(f.lines, 'line')}`]
  if (f.conflict) parts.push(`conflict, ${f.editors.map(a => a.name).join(' and ')} editing`)
  else if (f.editors[0]) parts.push(`${f.editors[0].name} editing`)
  if (f.readers.length) parts.push(`${f.readers.map(a => a.name).join(' and ')} reading`)
  if (f.edits.length && !f.conflict) {
    const by = [...new Set(f.edits.map(e => agentMap.value.get(e.agent)?.name ?? e.agent))].join(' and ')
    parts.push(`changed by ${by}, +${f.added} −${f.removed}`)
  }
  return parts.join(', ')
}

function tiles() {
  return [...(map.value?.querySelectorAll<HTMLElement>('[data-tile]') ?? [])]
}
function focusTile(i: number) {
  focusIndex.value = i
  cardHidden.value = false
  tiles()[i]?.focus()
}
function onMapKey(e: KeyboardEvent) {
  const list = fileList.value
  if (!list.length) return
  if (e.key === 'Escape') {
    if (cardPath.value) cardHidden.value = true
    else watching.value = null
    return
  }
  const i = Math.min(focusIndex.value, list.length - 1)
  if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault()
    return focusTile(e.key === 'Home' ? 0 : list.length - 1)
  }
  const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
  if (!dir) return
  e.preventDefault()
  // The nearest file whose centre lies that way
  const from = rectOf(list[i]!.path)
  const cx = from.x + from.w / 2
  const cy = from.y + from.h / 2
  let best = -1
  let score = Infinity
  list.forEach((f, j) => {
    if (j === i) return
    const r = rectOf(f.path)
    const dx = r.x + r.w / 2 - cx
    const dy = r.y + r.h / 2 - cy
    const along = dx * dir[0]! + dy * dir[1]!
    if (along <= 1) return
    const s = along + 2 * Math.abs(dir[0] ? dy : dx)
    if (s < score) {
      score = s
      best = j
    }
  })
  if (best >= 0) focusTile(best)
}

/* ---------- Announcements ---------- */

const announce = ref('')
watch(() => props.agents.map(a => `${a.id}:${a.file ?? ''}:${a.action ?? 'edit'}`).join('|'), (now, before) => {
  const was = new Map(before.split('|').map(s => [s.split(':')[0], s]))
  for (const a of agentList.value) {
    const key = `${a.id}:${a.file ?? ''}:${a.action}`
    if (a.file && was.get(a.id) !== key) announce.value = `${a.name} is ${a.action === 'read' ? 'reading' : 'editing'} ${a.file}`
  }
})

onMounted(() => {
  const measure = () => {
    if (map.value) size.value = { w: map.value.clientWidth, h: map.value.clientHeight }
  }
  measure()
  ro = new ResizeObserver(measure)
  if (map.value) ro.observe(map.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <section class="rpm @container min-w-0 text-[13px] leading-5 text-(--rpm-muted)" :aria-label="title ? `${title} – repo map` : 'Repo map'">
    <header class="mb-3.5">
      <div class="flex min-w-0 items-center gap-2">
        <UIcon name="i-hugeicons-folder-01" class="mx-[0.5px] size-[15px] shrink-0 text-(--rpm-folder)" />
        <span v-if="title" class="min-w-0 truncate font-medium text-(--rpm-strong)" :title="title">{{ title }}</span>
        <span v-if="branch" class="flex h-5 min-w-0 items-center gap-1 rounded-md bg-(--rpm-chip) pr-[7px] pl-[5px]" :title="branch">
          <UIcon name="i-hugeicons-git-branch" class="size-3 shrink-0 text-(--rpm-dimmed)" />
          <span class="truncate text-[11.5px] font-medium text-(--rpm-muted)">{{ branch }}</span>
        </span>
        <span class="flex-1" />
        <span class="flex shrink-0 items-center gap-2.5 @max-md:hidden">
          <span v-if="conflicts" class="rpm-warn-pill rounded-md px-[7px] text-[11.5px] font-medium">{{ plural(conflicts, 'conflict') }}</span>
          <span class="text-xs leading-4 text-(--rpm-dimmed) tabular-nums"><b class="font-medium text-(--rpm-text)">{{ changed }}</b> of {{ plural(fileList.length, 'file') }} changed</span>
        </span>
      </div>
      <div v-if="agentList.length" class="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Agents">
        <button
          v-for="a in agentList"
          :key="a.id"
          type="button"
          class="rpm-agent flex h-[26px] min-w-0 items-center gap-1.5 rounded-lg pr-[5px] pl-1.5 text-xs"
          :aria-pressed="watching === a.id"
          :aria-label="`${a.name}, ${plural(touched.get(a.id)?.size ?? 0, 'file')}`"
          :title="a.task ? `${a.name} – ${a.task}` : a.name"
          :style="{ '--rpm-tone': a.tone }"
          @click="watching = watching === a.id ? null : a.id"
        >
          <RepoMark :id="a.id" :color="a.tone" :working="!!a.file && a.action === 'edit'" />
          <span class="truncate text-xs leading-5 font-medium">{{ a.name }}</span>
          <span class="grid h-[18px] min-w-[18px] place-items-center rounded px-[5px] text-[11px] leading-[18px] font-medium text-(--rpm-muted) bg-(--rpm-chip) tabular-nums">{{ touched.get(a.id)?.size ?? 0 }}</span>
        </button>
      </div>
      <p class="m-0 mt-1.5 hidden text-xs leading-4 text-(--rpm-dimmed) @max-md:block">
        <span v-if="conflicts" class="rpm-warn-text font-medium">{{ plural(conflicts, 'conflict') }} · </span><b class="font-medium text-(--rpm-text)">{{ changed }}</b> of {{ plural(fileList.length, 'file') }} changed
      </p>
    </header>

    <div
      ref="map"
      class="rpm-map relative rounded-[10px] bg-(--rpm-map)"
      role="group"
      :aria-label="`${title ?? 'Repo'} files`"
      @keydown="onMapKey"
      @pointerleave="hovered = null"
    >
      <div
        v-for="g in layout.groups"
        :key="g.name"
        class="absolute top-0 left-0 rounded-lg bg-(--rpm-group)"
        :style="{ transform: `translate(${g.rect.x}px, ${g.rect.y}px)`, width: `${g.rect.w}px`, height: `${g.rect.h}px` }"
        aria-hidden="true"
      >
        <span v-if="g.rect.w > 30" class="absolute top-[3px] right-2 left-2 truncate text-[11px] leading-4 font-medium text-(--rpm-dimmed)" :title="g.name">{{ g.name }}</span>
      </div>

      <div
        v-for="(f, i) in fileList"
        :key="f.path"
        data-tile
        class="rpm-tile absolute top-0 left-0 overflow-hidden rounded-md"
        :data-state="f.conflict ? 'conflict' : f.editing ? 'editing' : f.readTone ? 'read' : f.edits.length ? 'changed' : undefined"
        :data-faded="!lit(f) || undefined"
        :style="{
          transform: `translate(${rectOf(f.path).x}px, ${rectOf(f.path).y}px)`, width: `${rectOf(f.path).w}px`, height: `${rectOf(f.path).h}px`,
          '--rpm-tone': f.tone, '--rpm-read': f.readTone,
        }"
        role="img"
        :aria-label="labelOf(f)"
        :tabindex="i === Math.min(focusIndex, fileList.length - 1) ? 0 : -1"
        @focus="focusIndex = i; focused = f.path; cardHidden = false"
        @blur="focused = null"
        @pointerenter="hovered = f.path; cardHidden = false"
      >
        <span v-if="f.tone && !f.conflict" :key="f.tintAgent" class="rpm-fill absolute inset-0" aria-hidden="true" />
        <span v-if="f.conflict" class="rpm-fill rpm-conflict absolute inset-0" aria-hidden="true" />
        <span v-if="f.editing" class="rpm-sheen absolute inset-0" aria-hidden="true" />
        <span :key="f.conflict ? '!' : f.edits.length ? `${f.added}/${f.removed}` : ''" class="absolute top-1.5 right-0 left-2 flex flex-col @max-md:text-[11px]" aria-hidden="true">
          <span class="rpm-label text-[11.5px] leading-[15px] font-medium" :class="f.conflict ? 'rpm-warn-text' : 'text-(--rpm-text)'" :data-hidden="!showName(f.path) || !clearOfMarks(f, 21) || undefined">{{ f.name }}</span>
          <span class="rpm-label text-[11px] leading-[15px] tabular-nums opacity-85" :data-hidden="!showName(f.path) || rectOf(f.path).h < 40 || !clearOfMarks(f, 36) || undefined">
            <span v-if="f.conflict" class="rpm-warn-text">Conflict</span>
            <template v-else-if="f.edits.length">
              <span class="text-(--rpm-add)">+{{ f.added }}</span>{{ ' ' }}<span class="text-(--rpm-del)">−{{ f.removed }}</span>
            </template>
            <span v-else class="text-(--rpm-lines)">{{ plural(f.lines, 'line') }}</span>
          </span>
        </span>
      </div>

      <span
        v-for="m in marks"
        :key="m.id"
        class="rpm-pin pointer-events-none absolute top-0 left-0 grid size-[22px] place-items-center rounded-md"
        :data-faded="(watching && watching !== m.id) || undefined"
        :style="{ transform: `translate(${m.x}px, ${m.y}px)`, '--rpm-tone': m.tone }"
        :title="`${m.name} – ${m.action === 'read' ? 'reading' : 'editing'} ${m.file}`"
        aria-hidden="true"
      >
        <RepoMark :id="m.id" :color="m.tone" :working="m.action === 'edit'" />
      </span>

      <div
        v-if="cardFile"
        :id="`${uid}-card`"
        class="rpm-card pointer-events-none absolute z-10 rounded-xl px-3.5 py-3"
        :style="cardStyle"
        aria-hidden="true"
      >
        <p class="m-0 truncate text-[13px] leading-5">
          <span class="text-(--rpm-dimmed)">{{ cardFile.dir }}</span><span class="text-(--rpm-strong)">{{ cardFile.name }}</span>
        </p>
        <p class="m-0 text-[13px] leading-5 text-(--rpm-dimmed)">
          {{ plural(cardFile.lines, 'line') }}
        </p>
        <ul v-if="cardRows.length" class="m-0 mt-2 flex list-none flex-col gap-1 p-0">
          <li v-for="r in cardRows" :key="r.id" class="flex min-w-0 items-center gap-2 text-[13px] leading-5">
            <RepoMark :id="r.id" :color="r.tone" />
            <span class="min-w-0 flex-1 truncate text-(--rpm-text)">{{ r.name }}</span>
            <span class="shrink-0 tabular-nums text-(--rpm-muted)">{{ r.status }}</span>
          </li>
        </ul>
        <p v-if="cardFile.conflict" class="rpm-warn-text m-0 mt-1.5 text-[13px] leading-5">
          Two agents are editing this file at once
        </p>
      </div>
    </div>

    <p class="sr-only" aria-live="polite">
      {{ announce }}
    </p>
  </section>
</template>

<style>
.rpm {
  --icon-stroke: 1.8;
  --rpm-focus: rgb(0 96 226 / 0.7);
  --rpm-height: var(--ui-rpmc-height, 340px);
  --rpm-map: #fff;
  --rpm-group: rgb(0 0 0 / 0.024);
  --rpm-tile: rgb(0 0 0 / 0.035);
  --rpm-tile-ring: rgb(0 0 0 / 0.06);
  --rpm-chip: rgb(0 0 0 / 0.043);
  --rpm-strong: #000;
  --rpm-text: rgb(0 0 0 / 0.88);
  --rpm-muted: rgb(0 0 0 / 0.61);
  --rpm-lines: rgb(0 0 0 / 0.61);
  --rpm-dimmed: rgb(0 0 0 / 0.45);
  --rpm-folder: rgb(0 96 226 / 0.78);
  --rpm-add: rgb(11 125 62);
  --rpm-del: rgb(196 50 10);
  --rpm-warn: #f28a2e;
  --rpm-warn-text: rgb(178 94 0);
  --rpm-warn-bg: rgb(255 156 0 / 0.16);
  --rpm-ring: #1a7cf5;
  --rpm-tint: 10%;
  --rpm-tint-on: 15%;
  --rpm-edge: 26%;
  --rpm-edge-on: 50%;
  --rpm-sheen: rgb(255 255 255 / 0.38);
  --rpm-pin-bg: #fff;
  --rpm-pin-tint: 12%;
  --rpm-card: #fff;
  --rpm-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --rpm-pin-shadow: 0 1px 2px rgb(0 0 0 / 0.06), 0 2px 6px -2px rgb(0 0 0 / 0.08);
  --rpm-card-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 8px 24px -6px rgb(0 0 0 / 0.16), 0 2px 6px rgb(0 0 0 / 0.06);
  -webkit-font-smoothing: antialiased;
}
:where(.dark, [data-theme="dark"]) .rpm {
  --rpm-focus: rgb(77 141 255 / 0.8);
  --rpm-map: #1c1c1f;
  --rpm-group: rgb(255 255 255 / 0.024);
  --rpm-tile: rgb(255 255 255 / 0.05);
  --rpm-tile-ring: rgb(255 255 255 / 0.07);
  --rpm-chip: rgb(255 255 255 / 0.07);
  --rpm-strong: #fff;
  --rpm-text: rgb(255 255 255 / 0.9);
  --rpm-muted: rgb(255 255 255 / 0.62);
  --rpm-lines: rgb(255 255 255 / 0.6);
  --rpm-dimmed: rgb(255 255 255 / 0.45);
  --rpm-folder: rgb(77 141 255 / 0.85);
  --rpm-add: rgb(111 211 152);
  --rpm-del: rgb(255 138 122);
  --rpm-warn: #f2a15c;
  --rpm-warn-text: #ffb35c;
  --rpm-warn-bg: rgb(255 170 60 / 0.16);
  --rpm-ring: #4d8dff;
  --rpm-sheen: rgb(255 255 255 / 0.08);
  --rpm-pin-bg: #2a2a2e;
  --rpm-pin-tint: 18%;
  --rpm-card: #28282b;
  --rpm-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --rpm-pin-shadow: 0 2px 6px rgb(0 0 0 / 0.4);
  --rpm-card-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 10px 30px -6px rgb(0 0 0 / 0.6);
}

.rpm-map { height: var(--rpm-height); box-shadow: var(--rpm-shadow); }
@container (max-width: 480px) {
  .rpm-map { height: calc(var(--rpm-height) * 1.35); }
}
.rpm-warn-pill { background: var(--rpm-warn-bg); color: var(--rpm-warn-text); }
.rpm-warn-text { color: var(--rpm-warn-text); }

.rpm-agent {
  background: var(--rpm-pin-bg);
  box-shadow: var(--rpm-shadow);
  color: var(--rpm-text);
  outline: none;
  transition: box-shadow 0.16s, opacity 0.3s, background-color 0.16s;
}
.rpm-agent:hover { background: color-mix(in srgb, var(--rpm-tone) 5%, var(--rpm-pin-bg)); }
.rpm-agent[aria-pressed="true"] { box-shadow: 0 0 0 1px color-mix(in srgb, var(--rpm-tone) 60%, transparent), var(--rpm-pin-shadow); }
.rpm-agent:focus-visible { outline: 2px solid var(--rpm-focus); outline-offset: 2px; }

.rpm-tile {
  background: var(--rpm-tile);
  box-shadow: inset 0 0 0 0.5px var(--rpm-tile-ring);
  outline: none;
  transition: opacity 0.3s, box-shadow 0.3s;
}
.rpm-tile[data-state="changed"] { box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--rpm-tone) var(--rpm-edge), transparent); }
.rpm-tile[data-state="editing"] { box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--rpm-tone) var(--rpm-edge-on), transparent); }
.rpm-tile[data-state="read"] { box-shadow: none; outline: 1px dashed color-mix(in srgb, var(--rpm-read) 45%, transparent); outline-offset: -2px; }
.rpm-tile[data-state="conflict"] { box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--rpm-warn) 70%, transparent); }
/* The tile's own colour and the warning cross-fade behind the content */
.rpm-tile[data-state="conflict"] { background: none; }
.rpm-tile[data-state="conflict"]::before, .rpm-tile[data-state="conflict"]::after { content: ''; position: absolute; inset: 0; z-index: -1; background: var(--rpm-tile); animation: rpm-blink 1.6s ease-in-out infinite; }
.rpm-tile[data-state="conflict"]::after { background: color-mix(in srgb, var(--rpm-warn) 18%, transparent); opacity: 0; animation-name: rpm-blink-on; }
.rpm-tile[data-faded] { opacity: 0.35; }
.rpm-tile:focus-visible { outline: 2px solid var(--rpm-focus); outline-offset: -2px; }

.rpm-fill {
  background: color-mix(in srgb, var(--rpm-tone) var(--rpm-tint), transparent);
  animation: rpm-grow 0.9s cubic-bezier(0.32, 0.72, 0.24, 1) backwards;
}
.rpm-tile[data-state="editing"] .rpm-fill { background: color-mix(in srgb, var(--rpm-tone) var(--rpm-tint-on), transparent); }
.rpm-fill.rpm-conflict { background: color-mix(in srgb, var(--rpm-warn) 12%, transparent); }
.rpm-sheen {
  width: 90%;
  background: linear-gradient(100deg, transparent 15%, var(--rpm-sheen) 50%, transparent 85%);
  animation: rpm-sheen 2.8s cubic-bezier(0.45, 0, 0.55, 1) infinite;
}
.rpm-label {
  overflow: hidden;
  white-space: nowrap;
  mask-image: linear-gradient(90deg, #000 calc(100% - 18px), transparent calc(100% - 4px));
  transition: opacity 0.22s;
}
.rpm-label[data-hidden] { opacity: 0; }
/* A new status fades in */
.rpm-label { animation: rpm-label-in 0.22s ease; }

.rpm-pin {
  background: color-mix(in srgb, var(--rpm-tone) var(--rpm-pin-tint), var(--rpm-pin-bg));
  box-shadow: 0 0 0 0.5px color-mix(in srgb, var(--rpm-tone) 40%, transparent), var(--rpm-pin-shadow);
  z-index: 3;
  transition: transform 0.56s cubic-bezier(0.32, 0.72, 0.24, 1), opacity 0.3s;
}
.rpm-pin[data-faded] { opacity: 0.3; }

.rpm-card { background: var(--rpm-card); box-shadow: var(--rpm-card-shadow); animation: rpm-pop 140ms ease-out backwards; }

@keyframes rpm-label-in { from { opacity: 0; } }
@keyframes rpm-grow { from { transform: translateY(100%); } }
@keyframes rpm-blink { 50% { opacity: 0; } }
@keyframes rpm-blink-on { 50% { opacity: 1; } }
@keyframes rpm-sheen {
  from { transform: translateX(-22.2222%); }
  to { transform: translateX(33.3333%); }
}
@keyframes rpm-pop { from { opacity: 0; transform: translateY(-2px); } }
@media (prefers-reduced-motion: reduce) {
  .rpm-fill, .rpm-tile[data-state="conflict"]::before, .rpm-tile[data-state="conflict"]::after, .rpm-sheen, .rpm-card, .rpm-label { animation: none; }
  .rpm-pin, .rpm-tile { transition: none; }
}
</style>
