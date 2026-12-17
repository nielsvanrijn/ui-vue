<script lang="ts">
export interface CommitAuthor {
  name: string
  /** Agents get their pixel mark */
  agent?: boolean
  /** Color of the agent's mark */
  color?: string
  /** A person's own icon (Iconify name) or a short symbol */
  avatar?: string
}

export interface TrailCommit {
  /** The hash – opening, folding and the landing check track it */
  id: string
  /** One line; names in backticks show as chips */
  message: string
  author: CommitAuthor
  coAuthor?: CommitAuthor
  /** ms, a Date or ISO text; other text shows as it is */
  time?: number | Date | string
  /** A release or tag – a quiet chip after the message */
  tag?: string
  /** feat, fix, refactor, perf, docs, test, chore, release, merge or your own */
  kind?: string
  files?: number
  added?: number
  removed?: number
  /** The rest of the commit message, shown when open */
  body?: string
  /** On a merge: the commits of the branch it brought in */
  commits?: TrailCommit[]
  /** Still being written */
  pending?: boolean
}

export interface CommitTrailLabels {
  title: string
  empty: string
  committing: string
  untitled: string
  copy: string
  copied: string
  with: string
  now: string
  switchBranch: string
  file: string
  branch: string
  commits: (n: number) => string
  files: (n: number) => string
  landed: (who: string, message: string) => string
}

const DEFAULT_LABELS: CommitTrailLabels = {
  title: 'Commits',
  empty: 'No commits yet',
  committing: 'Committing',
  untitled: 'Untitled commit',
  copy: 'Copy hash',
  copied: 'Copied',
  with: 'with',
  now: 'now',
  switchBranch: 'Switch branch',
  file: 'File',
  branch: 'Branch',
  commits: n => `${n} commit${n === 1 ? '' : 's'}`,
  files: n => `${n} file${n === 1 ? '' : 's'}`,
  landed: (who, message) => `${who} committed: ${message}`,
}

const KINDS: Record<string, string> = {
  feat: 'Feature',
  fix: 'Fix',
  refactor: 'Refactor',
  perf: 'Perf',
  docs: 'Docs',
  test: 'Tests',
  chore: 'Chore',
  release: 'Release',
  merge: 'Merge',
}

export function commitTimeMs(t: TrailCommit['time']) {
  if (t === undefined) return null
  if (typeof t === 'number') return t
  if (t instanceof Date) return t.getTime()
  const ms = Date.parse(t)
  return Number.isNaN(ms) ? null : ms
}

export function formatCommitAge(ms: number, now: number, nowLabel = 'now') {
  const m = Math.floor(Math.max(0, now - ms) / 60_000)
  if (m < 1) return nowLabel
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h`
  const d = Math.floor(h / 24)
  if (d < 7) return `${d}d`
  if (d < 30) return `${Math.floor(d / 7)}w`
  if (d < 365) return `${Math.floor(d / 30)}mo`
  return `${Math.floor(d / 365)}y`
}

/** Text and `names` of a message */
function parts(message: string) {
  return message.split('`').map((t, i) => ({ t, name: i % 2 === 1, file: i % 2 === 1 && /\.[a-z0-9]+$/i.test(t) })).filter(p => p.t)
}

function countAll(list: TrailCommit[]): number {
  return list.reduce((n, c) => n + (c.pending ? 0 : 1) + countAll(c.commits ?? []), 0)
}

const ROW = 32
const SUB = 24
const X0 = 9
const X1 = 21
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import CommitTrailMark from './CommitTrailMark.vue'

export interface CommitTrailProps {
  /** Newest first */
  commits: TrailCommit[]
  /** More about the names in messages, shown in a tooltip */
  refs?: Record<string, string>
  /** Rename a kind or add your own with its color */
  kinds?: Record<string, { label?: string, color?: string }>
  branches?: string[]
  /** The branch shown, for v-model:branch */
  branch?: string
  defaultBranch?: string
  /** The open commit, for v-model:open */
  open?: string | null
  defaultOpen?: string | null
  /** Merges showing their branch's commits, for v-model:expanded */
  expanded?: string[]
  defaultExpanded?: string[]
  /** Older commits exist – the trail runs on and fades */
  hasMore?: boolean
  /** The list scrolls past this height (px) */
  maxHeight?: number
  locale?: string
  labels?: Partial<CommitTrailLabels>
}

const props = withDefaults(defineProps<CommitTrailProps>(), {
  branch: undefined,
  open: undefined,
  defaultOpen: null,
  expanded: undefined,
  defaultExpanded: () => [],
  locale: 'en-US',
})
const emit = defineEmits<{
  'update:branch': [branch: string]
  'update:open': [id: string | null]
  'update:expanded': [ids: string[]]
}>()

const uid = useId()
const L = computed<CommitTrailLabels>(() => ({ ...DEFAULT_LABELS, ...props.labels }))
const root = ref<HTMLElement>()

// Branch
const branchInner = ref(props.defaultBranch ?? props.branches?.[0] ?? 'main')
const currentBranch = computed(() => props.branch ?? branchInner.value)
function setBranch(b: string) {
  branchInner.value = b
  emit('update:branch', b)
}

// Open commit – one at a time
const openInner = ref<string | null>(props.defaultOpen)
const openId = computed(() => (props.open === undefined ? openInner.value : props.open))
function setOpen(id: string | null) {
  openInner.value = id
  emit('update:open', id)
}

// Folded merges
const expandedInner = ref<string[]>([...props.defaultExpanded])
const expandedIds = computed(() => props.expanded ?? expandedInner.value)
function setExpanded(ids: string[]) {
  expandedInner.value = ids
  emit('update:expanded', ids)
}
const isExpanded = (c: TrailCommit) => !!c.commits?.length && expandedIds.value.includes(c.id)
function toggleMerge(c: TrailCommit) {
  const was = isExpanded(c)
  setExpanded(was ? expandedIds.value.filter(x => x !== c.id) : [...expandedIds.value, c.id])
  if (was && c.commits?.some(s => s.id === openId.value)) setOpen(null)
}

function activate(c: TrailCommit) {
  if (c.pending) return
  if (c.commits?.length) toggleMerge(c)
  else setOpen(openId.value === c.id ? null : c.id)
}

const total = computed(() => countAll(props.commits))

// Clock – only on the client, so server and client render the same
const now = ref<number | null>(null)
let tick: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  now.value = Date.now()
  tick = setInterval(() => (now.value = Date.now()), 30_000)
})
onBeforeUnmount(() => {
  clearInterval(tick)
  clearTimeout(copyTimer)
  clearTimeout(tipTimer)
})

function age(c: TrailCommit) {
  if (c.time === undefined) return ''
  const ms = commitTimeMs(c.time)
  if (ms === null) return String(c.time)
  return now.value === null ? '' : formatCommitAge(ms, now.value, L.value.now)
}
function fullTime(c: TrailCommit) {
  const ms = commitTimeMs(c.time)
  if (ms === null) return typeof c.time === 'string' ? c.time : ''
  if (now.value === null) return ''
  return new Intl.DateTimeFormat(props.locale, { dateStyle: 'medium', timeStyle: 'short' }).format(ms)
}

function kindOf(c: TrailCommit) {
  if (!c.kind) return null
  const custom = props.kinds?.[c.kind]
  const label = custom?.label ?? KINDS[c.kind] ?? c.kind
  const color = custom?.color ?? (KINDS[c.kind] ? `var(--ui-cmtc-kind-${c.kind})` : 'var(--ui-cmtc-kind-chore)')
  return { label, color }
}

function who(c: TrailCommit) {
  return c.coAuthor ? `${c.author.name} ${L.value.with} ${c.coAuthor.name}` : c.author.name
}
function plain(m: string) {
  return m.replaceAll('`', '') || L.value.untitled
}

// Live region: a pending commit that lands
const announce = ref('')
const wasPending = new Set<string>()
function scanPending(list: TrailCommit[]) {
  for (const c of list) {
    if (c.pending) wasPending.add(c.id)
    else if (wasPending.has(c.id)) {
      wasPending.delete(c.id)
      announce.value = L.value.landed(c.author.name, plain(c.message))
    }
    if (c.commits) scanPending(c.commits)
  }
}
scanPending(props.commits)
watch(() => props.commits, scanPending, { deep: true })

// Commits seen on first show rise in one after another; later ones make room
const firstIds = new Set(props.commits.map(c => c.id))

// Copy hash
const copied = ref<string | null>(null)
let copyTimer: ReturnType<typeof setTimeout> | undefined
async function copy(c: TrailCommit) {
  try {
    await navigator.clipboard.writeText(c.id)
    copied.value = c.id
    clearTimeout(copyTimer)
    copyTimer = setTimeout(() => (copied.value = null), 1600)
  }
  catch {}
}

// Roving focus: one commit button is tabbable, arrows move between all visible ones
const focusId = ref<string | null>(null)
const tabbable = computed(() => {
  if (focusId.value) return focusId.value
  const first = props.commits.find(c => !c.pending)
  return first?.id ?? null
})
function buttons() {
  return [...(root.value?.querySelectorAll<HTMLButtonElement>('[data-cmtc-btn]') ?? [])].filter(b => !b.closest('[inert]'))
}
function onListKey(e: KeyboardEvent) {
  const list = buttons()
  const at = list.indexOf(document.activeElement as HTMLButtonElement)
  let next = -1
  if (e.key === 'ArrowDown') next = Math.min(list.length - 1, at + 1)
  else if (e.key === 'ArrowUp') next = Math.max(0, at - 1)
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = list.length - 1
  else if (e.key === 'Escape') {
    const id = (document.activeElement as HTMLElement)?.dataset.cmtcBtn
    if (openId.value) setOpen(null)
    else if (id) {
      const c = props.commits.find(x => x.id === id)
      if (c && isExpanded(c)) toggleMerge(c)
      else {
        const parent = props.commits.find(x => x.commits?.some(s => s.id === id))
        if (parent && isExpanded(parent)) {
          toggleMerge(parent)
          nextTick(() => root.value?.querySelector<HTMLElement>(`[data-cmtc-btn="${parent.id}"]`)?.focus())
        }
      }
    }
    return
  }
  else return
  if (at < 0 && e.key !== 'Home' && e.key !== 'End') return
  e.preventDefault()
  const el = list[next]
  if (el) {
    focusId.value = el.dataset.cmtcBtn ?? null
    el.focus()
  }
}

// Geometry of a merge's branch line
function branchPath(c: TrailCommit, isLast: boolean) {
  const n = c.commits?.length ?? 0
  const bend = 14
  const end = 8 + 2 + n * SUB
  const h = end + bend + (isLast ? 0 : 8)
  const d = `M${X0} 0 C${X0} 8 ${X1} 6 ${X1} ${bend} L${X1} ${end}`
    + (isLast ? '' : ` C${X1} ${end + 8} ${X0} ${end + 6} ${X0} ${end + bend} L${X0} ${h}`)
  return { d, h, dots: Array.from({ length: n }, (_, k) => 8 + 2 + SUB / 2 + k * SUB) }
}

// Rail between a commit and the one below: blue between two checks
function railState(i: number) {
  const a = props.commits[i]
  const b = props.commits[i + 1]
  if (!a || !b) return 'none'
  return a.pending || b.pending ? 'pending' : 'done'
}

// Branch menu
const menuOpen = ref(false)
const menuActive = ref(0)
const menuBtn = ref<HTMLButtonElement>()
const menuEl = ref<HTMLElement>()
const canSwitch = computed(() => (props.branches?.length ?? 0) >= 2)
function openMenu() {
  if (!canSwitch.value) return
  menuOpen.value = true
  menuActive.value = Math.max(0, props.branches!.indexOf(currentBranch.value))
  nextTick(() => menuEl.value?.querySelectorAll<HTMLElement>('[role=menuitemradio]')[menuActive.value]?.focus())
}
function closeMenu(refocus = true) {
  menuOpen.value = false
  if (refocus) menuBtn.value?.focus()
}
function pickBranch(b: string) {
  setBranch(b)
  closeMenu()
}
function onMenuBtnKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    openMenu()
  }
}
function onMenuKey(e: KeyboardEvent) {
  const n = props.branches?.length ?? 0
  if (e.key === 'ArrowDown') menuActive.value = (menuActive.value + 1) % n
  else if (e.key === 'ArrowUp') menuActive.value = (menuActive.value - 1 + n) % n
  else if (e.key === 'Home') menuActive.value = 0
  else if (e.key === 'End') menuActive.value = n - 1
  else if (e.key === 'Escape') return closeMenu()
  else if (e.key === 'Tab') return closeMenu(false)
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    return pickBranch(props.branches![menuActive.value]!)
  }
  else return
  e.preventDefault()
  menuEl.value?.querySelectorAll<HTMLElement>('[role=menuitemradio]')[menuActive.value]?.focus()
}
function onDocDown(e: PointerEvent) {
  if (menuOpen.value && !menuEl.value?.contains(e.target as Node) && !menuBtn.value?.contains(e.target as Node)) closeMenu(false)
}
onMounted(() => document.addEventListener('pointerdown', onDocDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocDown))

// Tooltip on names in messages, after a short rest
let tipTimer: ReturnType<typeof setTimeout> | undefined
const tip = ref<{ name: string, file: boolean, text: string, x: number, y: number } | null>(null)
function tipIn(e: MouseEvent, name: string, file: boolean) {
  if (matchMedia('(hover: none)').matches) return
  const el = e.currentTarget as HTMLElement
  clearTimeout(tipTimer)
  tipTimer = setTimeout(() => {
    const r = el.getBoundingClientRect()
    tip.value = { name, file, text: props.refs?.[name] ?? (file ? L.value.file : L.value.branch), x: r.left + r.width / 2, y: r.top }
  }, 400)
}
function tipOut() {
  clearTimeout(tipTimer)
  tip.value = null
}
</script>

<template>
  <section
    ref="root"
    class="ui-cmtc w-full max-w-110 rounded-xl px-4 pt-1 pb-2.5 text-[13px] leading-5"
    :data-open="openId ? '' : undefined"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <header class="flex h-9 items-center gap-2">
      <div class="relative min-w-0">
        <button
          v-if="canSwitch"
          ref="menuBtn"
          type="button"
          class="flex max-w-full cursor-pointer items-center gap-1 rounded-md text-[13px] leading-5 font-medium text-highlighted outline-none focus-visible:ring-2 focus-visible:ring-(--ui-cmtc-accent)"
          aria-haspopup="menu"
          :aria-expanded="menuOpen"
          :aria-controls="`${uid}-menu`"
          :aria-label="`${L.switchBranch}: ${currentBranch}`"
          @click="menuOpen ? closeMenu() : openMenu()"
          @keydown="onMenuBtnKey"
        >
          <span :id="`${uid}-title`" class="truncate" :title="currentBranch">{{ currentBranch }}</span>
          <UIcon name="i-hugeicons-arrow-down-01" class="ui-cmtc-faint size-3 shrink-0 transition-transform" :class="menuOpen && 'rotate-180'" />
        </button>
        <h3 v-else :id="`${uid}-title`" class="m-0 truncate text-[13px] leading-5 font-medium text-highlighted">{{ currentBranch }}</h3>

        <Transition name="ui-cmtc-menu">
          <ul
            v-if="menuOpen"
            :id="`${uid}-menu`"
            ref="menuEl"
            role="menu"
            :aria-label="L.switchBranch"
            class="absolute top-full left-0 z-20 m-0 mt-1 min-w-44 list-none rounded-xl bg-default p-1 shadow-lg ring ring-default"
            @keydown="onMenuKey"
          >
            <li
              v-for="(b, k) in branches"
              :key="b"
              role="menuitemradio"
              :aria-checked="b === currentBranch"
              :tabindex="k === menuActive ? 0 : -1"
              class="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-highlighted outline-none hover:bg-elevated focus:bg-elevated"
              @mouseenter="menuActive = k"
              @click="pickBranch(b)"
            >
              <UIcon name="i-hugeicons-git-branch" class="size-3.5 shrink-0 text-dimmed" />
              <span class="min-w-0 flex-1 truncate font-mono text-[13px]" :title="b">{{ b }}</span>
              <UIcon v-if="b === currentBranch" name="i-hugeicons-tick-02" class="size-3.5 shrink-0 text-(--ui-cmtc-accent)" />
            </li>
          </ul>
        </Transition>
      </div>
      <span class="ui-cmtc-soft ml-auto shrink-0 text-[12px] leading-4 tabular-nums">{{ L.commits(total) }}</span>
    </header>

    <p v-if="!commits.length" class="m-0 py-5 text-[12px] text-dimmed">{{ L.empty }}</p>

    <div v-else class="-mx-2 px-2" :class="maxHeight ? 'overflow-y-auto overscroll-contain' : undefined" :style="maxHeight ? { maxHeight: `${maxHeight}px` } : undefined">
      <TransitionGroup
        tag="ol"
        name="ui-cmtc-row"
        class="relative m-0 list-none p-0"
        :aria-labelledby="`${uid}-title`"
        @keydown="onListKey"
      >
        <li
          v-for="(c, i) in commits"
          :key="c.id"
          class="ui-cmtc-item relative"
          :class="firstIds.has(c.id) && 'ui-cmtc-rise'"
          :style="{ '--i': i }"
          :data-dim="openId && openId !== c.id && !c.commits?.some(s => s.id === openId) ? '' : undefined"
        >
          <!-- Rail to the next commit -->
          <span
            v-if="i < commits.length - 1 || hasMore"
            class="ui-cmtc-rail"
            :class="{ 'opacity-0': isExpanded(c) }"
            :data-state="i < commits.length - 1 ? railState(i) : 'more'"
            aria-hidden="true"
          >
            <i v-if="railState(i) === 'pending' && c.pending" class="ui-cmtc-spark" />
          </span>

          <!-- Branch line of an open merge -->
          <svg
            v-if="c.commits?.length"
            class="ui-cmtc-branch pointer-events-none absolute left-0 overflow-visible"
            :class="!isExpanded(c) && 'opacity-0'"
            width="32"
            :height="branchPath(c, i === commits.length - 1 && !hasMore).h"
            aria-hidden="true"
          >
            <path :d="branchPath(c, i === commits.length - 1 && !hasMore).d" fill="none" stroke="var(--ui-cmtc-accent)" stroke-width="2" stroke-linecap="round" />
            <circle v-for="y in branchPath(c, false).dots" :key="y" :cx="X1" :cy="y" r="2.5" fill="var(--ui-cmtc-accent)" />
          </svg>

          <!-- Pending: not a button -->
          <div
            v-if="c.pending"
            role="group"
            :aria-label="`${c.author.name}: ${L.committing} – ${plain(c.message)}`"
            class="ui-cmtc-row relative flex items-center gap-3.5"
          >
            <span class="relative z-1 grid size-4.5 shrink-0 place-items-center" aria-hidden="true">
              <svg class="size-4.5 overflow-visible" viewBox="0 0 18 18">
                <circle cx="9" cy="9" r="6.25" fill="none" stroke="var(--ui-cmtc-wash)" stroke-width="1.5" />
                <circle class="ui-cmtc-spin" cx="9" cy="9" r="6.25" fill="none" stroke="var(--ui-cmtc-accent)" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="10 40" />
                <circle class="ui-cmtc-ringout" cx="9" cy="9" r="8.5" fill="none" stroke="var(--ui-cmtc-accent)" stroke-width="1.2" />
              </svg>
            </span>
            <span class="ui-cmtc-msg text-highlighted" aria-hidden="true">
              <template v-for="(p, k) in parts(c.message)" :key="k">
                <span v-if="!p.name" class="shrink-0 whitespace-pre">{{ p.t }}</span>
                <span v-else class="ui-cmtc-chip"><UIcon :name="p.file ? 'i-hugeicons-file-01' : 'i-hugeicons-git-branch'" class="ui-cmtc-chip-icon" /><span class="truncate">{{ p.t }}</span></span>
              </template>
            </span>
            <span class="ml-auto shrink-0 pl-3 text-[12px] leading-4" aria-hidden="true">
              <span class="ui-cmtc-shine text-(--ui-cmtc-accent)" :data-text="L.committing">{{ L.committing }}</span>
            </span>
          </div>

          <!-- A landed commit or a merge -->
          <button
            v-else
            type="button"
            class="ui-cmtc-row ui-cmtc-hit group relative flex w-full cursor-pointer items-center gap-3.5 text-left outline-none"
            :data-cmtc-btn="c.id"
            :data-open="openId === c.id ? '' : undefined"
            :tabindex="tabbable === c.id ? 0 : -1"
            :aria-expanded="c.commits?.length ? isExpanded(c) : openId === c.id"
            :aria-controls="`${uid}-${c.id}`"
            @focus="focusId = c.id"
            @click="activate(c)"
          >
            <span class="relative z-1 grid size-4.5 shrink-0 place-items-center" aria-hidden="true">
              <svg :key="`done-${c.id}`" class="ui-cmtc-pop size-4" viewBox="0 0 18 18">
                <circle cx="9" cy="9" r="9" fill="var(--ui-cmtc-wash)" />
                <path d="M5.6 9.3 7.9 11.5 12.4 6.8" fill="none" stroke="var(--ui-cmtc-accent)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" pathLength="1" class="ui-cmtc-draw" />
              </svg>
            </span>
            <span class="ui-cmtc-msg" :class="openId === c.id ? 'text-highlighted' : 'ui-cmtc-ink'">
              <template v-for="(p, k) in parts(c.message)" :key="k">
                <span v-if="!p.name" class="shrink-0 whitespace-pre">{{ p.t }}</span>
                <span v-else class="ui-cmtc-chip" @mouseenter="tipIn($event, p.t, p.file)" @mouseleave="tipOut"><UIcon :name="p.file ? 'i-hugeicons-file-01' : 'i-hugeicons-git-branch'" class="ui-cmtc-chip-icon" /><span class="truncate">{{ p.t }}</span></span>
              </template>
              <span v-if="c.tag" class="ml-1.5 inline-flex h-5 max-w-24 shrink-0 items-center rounded-md bg-elevated px-1.5 text-[12px] text-muted" :title="c.tag"><span class="truncate">{{ c.tag }}</span></span>
              <UIcon
                v-if="c.commits?.length"
                :name="isExpanded(c) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
                class="ui-cmtc-chev ml-2 size-3.5 shrink-0 text-dimmed"
              />
            </span>
            <span class="sr-only"> – {{ who(c) }}<template v-if="c.commits?.length">, {{ L.commits(c.commits.length) }}</template><template v-if="fullTime(c)">, {{ fullTime(c) }}</template></span>
            <span class="ui-cmtc-end ml-auto flex shrink-0 items-center pl-3" aria-hidden="true">
              <span
                v-if="kindOf(c)"
                class="inline-flex h-5 max-w-24 items-center rounded-md px-[7px] text-[11px] font-medium"
                :style="{ color: kindOf(c)!.color, background: `color-mix(in oklab, ${kindOf(c)!.color} var(--ui-cmtc-tag-mix), transparent)` }"
                :title="kindOf(c)!.label"
              ><span class="truncate">{{ kindOf(c)!.label }}</span></span>
              <span class="ui-cmtc-time">{{ age(c) }}</span>
            </span>
          </button>

          <!-- Details of an open commit -->
          <div
            v-if="!c.pending && !c.commits?.length"
            :id="`${uid}-${c.id}`"
            class="grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            :class="openId === c.id ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
            :inert="openId !== c.id || undefined"
          >
            <div class="min-h-0 overflow-hidden">
              <div class="pt-0.5 pb-2.5 pl-8 text-[12px] leading-4 text-muted">
                <div class="flex h-6.5 min-w-0 items-center gap-1.5">
                  <template v-for="(a, k) in [c.author, c.coAuthor].filter((x): x is CommitAuthor => !!x)" :key="a.name">
                    <span v-if="k" class="text-dimmed">{{ L.with }}</span>
                    <CommitTrailMark v-if="a.agent" :id="a.name" :color="a.color" :size="11" />
                    <template v-else-if="a.avatar">
                      <UIcon v-if="a.avatar.startsWith('i-')" :name="a.avatar" class="size-3.5 shrink-0 text-dimmed" />
                      <span v-else aria-hidden="true">{{ a.avatar }}</span>
                    </template>
                    <span class="truncate text-toned">{{ a.name }}</span>
                  </template>
                  <template v-if="fullTime(c)">
                    <span class="text-dimmed">·</span>
                    <time :datetime="new Date(commitTimeMs(c.time) ?? 0).toISOString()" class="truncate">{{ fullTime(c) }}</time>
                  </template>
                </div>
                <div class="flex h-6.5 items-center gap-1.5">
                  <span class="font-mono text-[12px] text-toned">{{ c.id.slice(0, 7) }}</span>
                  <button
                    type="button"
                    class="grid size-6 cursor-pointer place-items-center rounded-md text-dimmed outline-none hover:bg-elevated hover:text-highlighted focus-visible:ring-2 focus-visible:ring-(--ui-cmtc-accent)"
                    :aria-label="copied === c.id ? L.copied : L.copy"
                    :title="copied === c.id ? L.copied : L.copy"
                    @click="copy(c)"
                  >
                    <UIcon :name="copied === c.id ? 'i-hugeicons-tick-02' : 'i-hugeicons-copy-01'" class="size-3.5" />
                  </button>
                  <template v-if="c.files !== undefined">
                    <span class="text-dimmed">·</span>
                    <span>{{ L.files(c.files) }}</span>
                  </template>
                  <span v-if="c.added !== undefined" class="ml-1 tabular-nums text-(--ui-cmtc-add)">+{{ c.added }}</span>
                  <span v-if="c.removed !== undefined" class="tabular-nums text-(--ui-cmtc-del)">−{{ c.removed }}</span>
                </div>
                <p v-if="c.body" class="m-0 leading-[18px] text-default">{{ c.body }}</p>
              </div>
            </div>
          </div>

          <!-- A merge's branch commits -->
          <div
            v-if="c.commits?.length"
            :id="`${uid}-${c.id}`"
            class="grid transition-[grid-template-rows] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            :class="isExpanded(c) ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
            :inert="!isExpanded(c) || undefined"
          >
            <div class="min-h-0 overflow-hidden">
              <ol class="m-0 list-none pt-0.5 pb-3.5 pl-0" :aria-label="L.commits(c.commits.length)">
                <li v-for="s in c.commits" :key="s.id" :data-dim="openId && openId !== s.id ? '' : undefined" class="ui-cmtc-item">
                  <button
                    type="button"
                    class="ui-cmtc-sub ui-cmtc-hit relative flex w-full cursor-pointer items-center text-left outline-none"
                    :data-cmtc-btn="s.id"
                    :data-open="openId === s.id ? '' : undefined"
                    :tabindex="tabbable === s.id ? 0 : -1"
                    :aria-expanded="openId === s.id"
                    :aria-controls="`${uid}-${s.id}`"
                    @focus="focusId = s.id"
                    @click="activate(s)"
                  >
                    <span class="ui-cmtc-msg" :class="openId === s.id ? 'text-highlighted' : 'ui-cmtc-soft'">
                      <template v-for="(p, k) in parts(s.message)" :key="k">
                        <span v-if="!p.name" class="shrink-0 whitespace-pre">{{ p.t }}</span>
                        <span v-else class="ui-cmtc-chip" @mouseenter="tipIn($event, p.t, p.file)" @mouseleave="tipOut"><UIcon :name="p.file ? 'i-hugeicons-file-01' : 'i-hugeicons-git-branch'" class="ui-cmtc-chip-icon" /><span class="truncate">{{ p.t }}</span></span>
                      </template>
                    </span>
                    <span class="sr-only"> – {{ who(s) }}<template v-if="fullTime(s)">, {{ fullTime(s) }}</template></span>
                    <span class="ui-cmtc-end ml-auto flex shrink-0 items-center pl-3 text-[11px] leading-4" aria-hidden="true">
                      <span
                        v-if="kindOf(s)"
                        class="inline-flex h-4.5 items-center rounded px-1.5 text-[12px]"
                        :style="{ color: kindOf(s)!.color, background: `color-mix(in oklab, ${kindOf(s)!.color} var(--ui-cmtc-tag-mix), transparent)` }"
                      >{{ kindOf(s)!.label }}</span>
                      <span class="ui-cmtc-time">{{ age(s) }}</span>
                    </span>
                  </button>
                  <div
                    :id="`${uid}-${s.id}`"
                    class="grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    :class="openId === s.id ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
                    :inert="openId !== s.id || undefined"
                  >
                    <div class="min-h-0 overflow-hidden">
                      <div class="pt-0.5 pb-3 pl-9.5 text-[12px] leading-4 text-muted">
                        <div class="flex h-6 min-w-0 items-center gap-1.5">
                          <template v-for="(a, k) in [s.author, s.coAuthor].filter((x): x is CommitAuthor => !!x)" :key="a.name">
                            <span v-if="k" class="text-dimmed">{{ L.with }}</span>
                            <CommitTrailMark v-if="a.agent" :id="a.name" :color="a.color" :size="11" />
                            <template v-else-if="a.avatar">
                              <UIcon v-if="a.avatar.startsWith('i-')" :name="a.avatar" class="size-3.5 shrink-0 text-dimmed" />
                              <span v-else aria-hidden="true">{{ a.avatar }}</span>
                            </template>
                            <span class="truncate text-toned">{{ a.name }}</span>
                          </template>
                          <template v-if="fullTime(s)">
                            <span class="text-dimmed">·</span>
                            <time :datetime="new Date(commitTimeMs(s.time) ?? 0).toISOString()" class="truncate">{{ fullTime(s) }}</time>
                          </template>
                        </div>
                        <div class="flex h-6 items-center gap-1.5">
                          <span class="font-mono text-[12px] text-toned">{{ s.id.slice(0, 7) }}</span>
                          <button
                            type="button"
                            class="grid size-6 cursor-pointer place-items-center rounded-md text-dimmed outline-none hover:bg-elevated hover:text-highlighted focus-visible:ring-2 focus-visible:ring-(--ui-cmtc-accent)"
                            :aria-label="copied === s.id ? L.copied : L.copy"
                            @click="copy(s)"
                          >
                            <UIcon :name="copied === s.id ? 'i-hugeicons-tick-02' : 'i-hugeicons-copy-01'" class="size-3.5" />
                          </button>
                          <template v-if="s.files !== undefined">
                            <span class="text-dimmed">·</span>
                            <span>{{ L.files(s.files) }}</span>
                          </template>
                          <span v-if="s.added !== undefined" class="ml-1 tabular-nums text-(--ui-cmtc-add)">+{{ s.added }}</span>
                          <span v-if="s.removed !== undefined" class="tabular-nums text-(--ui-cmtc-del)">−{{ s.removed }}</span>
                        </div>
                        <p v-if="s.body" class="m-0 mt-1 text-default">{{ s.body }}</p>
                      </div>
                    </div>
                  </div>
                </li>
              </ol>
            </div>
          </div>
        </li>
      </TransitionGroup>
      <div v-if="hasMore" class="ui-cmtc-more" aria-hidden="true" />
    </div>

    <Teleport to="body">
      <div
        v-if="tip"
        class="ui-cmtc-tip pointer-events-none fixed z-50 flex max-w-72 -translate-x-1/2 -translate-y-full items-center gap-1.5 rounded-md bg-neutral-900 px-2 py-1 text-[12px] text-white shadow-md dark:bg-neutral-800"
        :style="{ left: `${tip.x}px`, top: `${tip.y - 6}px` }"
        role="tooltip"
      >
        <UIcon :name="tip.file ? 'i-hugeicons-file-01' : 'i-hugeicons-git-branch'" class="size-3 shrink-0 text-neutral-400" />
        <span class="shrink-0 font-mono">{{ tip.name }}</span>
        <span class="truncate text-neutral-400">{{ tip.text }}</span>
      </div>
    </Teleport>
  </section>
</template>

<style>
.ui-cmtc {
  --ui-cmtc-accent: #0190fe;
  --ui-cmtc-wash: color-mix(in srgb, #0190fe 12%, transparent);
  --ui-cmtc-line: var(--ui-border-accented);
  --ui-cmtc-spark: #0190fe;
  --ui-cmtc-loop: 1.6s;
  --ui-cmtc-mark: rgb(0 96 226 / 0.78);
  --ui-cmtc-add: #12a150;
  --ui-cmtc-del: #f04438;
  --ui-cmtc-tag-mix: 12%;
  --ui-cmtc-kind-feat: #12a150;
  --ui-cmtc-kind-fix: #e8730c;
  --ui-cmtc-kind-refactor: #8b5cf6;
  --ui-cmtc-kind-perf: #0d9488;
  --ui-cmtc-kind-docs: #2563eb;
  --ui-cmtc-kind-test: #d97706;
  --ui-cmtc-kind-chore: #737373;
  --ui-cmtc-kind-release: #e0388f;
  --ui-cmtc-kind-merge: #6366f1;
  --ui-cmtc-row: 32px;
  --ui-cmtc-sub: 24px;
  --ui-cmtc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  /* Text steps as shares of the strongest text colour */
  --ui-cmtc-ink: color-mix(in srgb, var(--ui-text-highlighted) 61%, transparent);
  --ui-cmtc-soft: color-mix(in srgb, var(--ui-text-highlighted) 45%, transparent);
  --ui-cmtc-faint: color-mix(in srgb, var(--ui-text-highlighted) 27%, transparent);
  --ui-cmtc-chip-bg: color-mix(in srgb, var(--ui-text-highlighted) 3.5%, transparent);
  --ui-cmtc-chip-ring: color-mix(in srgb, var(--ui-text-highlighted) 6%, transparent);
  background: var(--ui-bg);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
}
.dark .ui-cmtc {
  --ui-cmtc-accent: #4fb0fe;
  --ui-cmtc-wash: color-mix(in srgb, #4fb0fe 18%, transparent);
  --ui-cmtc-spark: #4fb0fe;
  --ui-cmtc-mark: rgb(77 141 255 / 0.85);
  --ui-cmtc-add: #3ccb7f;
  --ui-cmtc-del: #ff6b5f;
  --ui-cmtc-kind-feat: #3ccb7f;
  --ui-cmtc-kind-fix: #ffa04d;
  --ui-cmtc-kind-refactor: #a78bfa;
  --ui-cmtc-kind-perf: #2dd4bf;
  --ui-cmtc-kind-docs: #60a5fa;
  --ui-cmtc-kind-test: #fbbf24;
  --ui-cmtc-kind-chore: #a3a3a3;
  --ui-cmtc-kind-release: #f472b6;
  --ui-cmtc-kind-merge: #818cf8;
  --ui-cmtc-ink: color-mix(in srgb, var(--ui-text-highlighted) 62%, transparent);
  --ui-cmtc-line: color-mix(in srgb, var(--ui-text-highlighted) 12%, transparent);
  --ui-cmtc-soft: color-mix(in srgb, var(--ui-text-highlighted) 46%, transparent);
  --ui-cmtc-faint: color-mix(in srgb, var(--ui-text-highlighted) 30%, transparent);
  --ui-cmtc-chip-bg: color-mix(in srgb, var(--ui-text-highlighted) 5%, transparent);
  --ui-cmtc-chip-ring: color-mix(in srgb, var(--ui-text-highlighted) 8%, transparent);
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
}
.ui-cmtc-ink { color: var(--ui-cmtc-ink); }
.ui-cmtc-soft { color: var(--ui-cmtc-soft); }
.ui-cmtc-faint { color: var(--ui-cmtc-faint); }
.ui-cmtc-row { height: var(--ui-cmtc-row); }
.ui-cmtc-sub { height: var(--ui-cmtc-sub); padding-left: 38.5px; font-size: 12px; }
.ui-cmtc-hit::before {
  content: "";
  position: absolute;
  inset: 0 -8px;
  border-radius: 8px;
  background: var(--ui-bg-elevated);
  opacity: 0;
  transition: opacity 150ms ease;
}
.ui-cmtc-hit:hover::before { opacity: 0.6; }
.ui-cmtc-hit[data-open]::before { opacity: 1; }
.ui-cmtc-hit:focus-visible::before { opacity: 1; box-shadow: inset 0 0 0 2px var(--ui-cmtc-accent); }
.ui-cmtc-hit > :not(.sr-only) { position: relative; }
.ui-cmtc-msg { display: flex; min-width: 0; align-items: center; overflow: hidden; white-space: nowrap; }
.ui-cmtc-chip {
  display: inline-flex;
  min-width: 2.5rem;
  height: 17px;
  align-items: center;
  gap: 3px;
  margin: 3px 1px 0;
  padding: 0 5px 0 4px;
  border-radius: 6px;
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 11px;
  color: var(--ui-cmtc-ink);
  background: var(--ui-cmtc-chip-bg);
  box-shadow: inset 0 0 0 0.5px var(--ui-cmtc-chip-ring);
}
.ui-cmtc-chip-icon { flex-shrink: 0; width: 11px; height: 11px; color: var(--ui-cmtc-faint); }
.ui-cmtc-time { display: inline-block; min-width: 40px; text-align: right; font-size: 12px; color: var(--ui-cmtc-faint); font-variant-numeric: tabular-nums; }
.ui-cmtc-sub .ui-cmtc-time { min-width: 30px; font-size: 11px; }
.ui-cmtc-sub .ui-cmtc-chip { font-size: 10.5px; }
.ui-cmtc-item { transition: opacity 220ms ease; }
.ui-cmtc .ui-cmtc-msg, .ui-cmtc .ui-cmtc-end { transition: opacity 220ms ease; }
.ui-cmtc li[data-dim] > button .ui-cmtc-msg, .ui-cmtc li[data-dim] > button .ui-cmtc-end { opacity: 0.38; }
.ui-cmtc-chev { opacity: 0; transition: opacity 150ms ease; }
.ui-cmtc-hit:hover .ui-cmtc-chev, .ui-cmtc-hit:focus-visible .ui-cmtc-chev, .ui-cmtc[data-open] .ui-cmtc-chev { opacity: 1; }
.ui-cmtc-rail {
  position: absolute;
  left: 8px;
  top: calc(var(--ui-cmtc-row) / 2 + 8px);
  bottom: calc(8px - var(--ui-cmtc-row) / 2);
  width: 2px;
  border-radius: 2px;
  overflow: hidden;
  background: var(--ui-cmtc-accent);
  transition: opacity 200ms ease, background-color 450ms ease;
}
.ui-cmtc-rail[data-state="pending"] { background: var(--ui-cmtc-line); }
.ui-cmtc-rail[data-state="more"] { bottom: auto; height: 23px; background: linear-gradient(var(--ui-cmtc-accent), transparent); }
.ui-cmtc-spark {
  position: absolute;
  inset-inline: 0;
  height: 18px;
  bottom: 0;
  background: linear-gradient(to top, transparent, var(--ui-cmtc-spark));
  animation: ui-cmtc-run var(--ui-cmtc-loop) cubic-bezier(0.45, 0, 0.55, 1) infinite;
}
.ui-cmtc-branch { top: calc(var(--ui-cmtc-row) / 2 + 8px); transition: opacity 260ms ease; }
.ui-cmtc-more { height: 14px; }
.ui-cmtc-spin { transform-origin: 9px 9px; animation: ui-cmtc-spin 900ms linear infinite; }
.ui-cmtc-ringout { transform-origin: 9px 9px; opacity: 0; animation: ui-cmtc-ring var(--ui-cmtc-loop) var(--ui-cmtc-ease) infinite; }
.ui-cmtc-pop { animation: ui-cmtc-pop 420ms var(--ui-cmtc-ease) backwards; }
.ui-cmtc-draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: ui-cmtc-draw 360ms var(--ui-cmtc-ease) 140ms forwards; }
.ui-cmtc-rise { animation: ui-cmtc-rise 420ms var(--ui-cmtc-ease) backwards; animation-delay: calc(var(--i) * 45ms); }
/* The row opens first, then its content fades in */
.ui-cmtc-row-enter-active { transition: max-height 300ms var(--ui-cmtc-ease); overflow: hidden; }
.ui-cmtc-row-enter-active > :not(.ui-cmtc-rail) { transition: opacity 220ms ease 120ms; }
.ui-cmtc-row-enter-from { max-height: 0; }
.ui-cmtc-row-enter-from > :not(.ui-cmtc-rail) { opacity: 0; }
.ui-cmtc-row-enter-to { max-height: var(--ui-cmtc-row); }
.ui-cmtc-row-move { transition: transform 380ms var(--ui-cmtc-ease); }
.ui-cmtc-menu-enter-active { transition: opacity 140ms ease, transform 160ms var(--ui-cmtc-ease); }
.ui-cmtc-menu-leave-active { transition: opacity 100ms ease; }
.ui-cmtc-menu-enter-from { opacity: 0; transform: translateY(-4px); }
.ui-cmtc-menu-leave-to { opacity: 0; }
.ui-cmtc-shine { position: relative; display: inline-block; }
.ui-cmtc-shine::after {
  content: attr(data-text);
  position: absolute;
  inset: 0;
  color: transparent;
  background: linear-gradient(90deg, transparent 35%, rgb(255 255 255 / 0.85) 50%, transparent 65%) 100% 0 / 300% 100% no-repeat;
  background-clip: text;
  animation: ui-cmtc-sweep 1.8s linear infinite;
}
.dark .ui-cmtc-shine::after { background-image: linear-gradient(90deg, transparent 25%, rgb(255 255 255 / 0.9) 50%, transparent 75%); }
@media (pointer: coarse) {
  .ui-cmtc { --ui-cmtc-row: 40px; --ui-cmtc-sub: 28px; }
}
@keyframes ui-cmtc-run { from { transform: translateY(100%); opacity: 1; } 85% { opacity: 1; } to { transform: translateY(-600%); opacity: 0; } }
@keyframes ui-cmtc-spin { to { transform: rotate(360deg); } }
@keyframes ui-cmtc-ring { 0%, 80% { transform: scale(0.9); opacity: 0; } 86% { opacity: 0.6; } 100% { transform: scale(1.45); opacity: 0; } }
@keyframes ui-cmtc-pop { from { transform: scale(0.4); opacity: 0; } 60% { transform: scale(1.12); opacity: 1; } to { transform: none; } }
@keyframes ui-cmtc-draw { to { stroke-dashoffset: 0; } }
@keyframes ui-cmtc-rise { from { opacity: 0; transform: translateY(6px); } }
@keyframes ui-cmtc-sweep { from { background-position: 100% 0; } to { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) {
  .ui-cmtc *, .ui-cmtc *::before, .ui-cmtc *::after { animation: none !important; transition: none !important; }
  .ui-cmtc-spark { display: none; }
  .ui-cmtc-draw { stroke-dashoffset: 0; }
}
</style>
