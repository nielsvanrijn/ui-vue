<script lang="ts">
import type { FolderId, Mail, MailUser, Place } from './data'

export interface MailClientScreenProps {
  /** Newest first */
  mail?: Mail[]
  user?: MailUser
  /** The folder that is open at first */
  folder?: FolderId
  /** Seconds the undo stays */
  undo?: number
}

type Action = 'archive' | 'remove' | 'return'

/** A row on its way out or back: `away` keeps its place, `shut` has closed the gap */
interface Held { place: Place, phase: 'away' | 'shut' }

interface Undo {
  text: string
  kind?: 'sand' | 'fire'
  place: Place
  open?: string
  moves: { id: string, folder: Mail['folder'] }[]
}

const GAP_MS = 300
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useTemplateRef, watch } from 'vue'
import MailComposer, { type Draft } from './MailComposer.vue'
import MailEffects, { type EffectRow } from './MailEffects.vue'
import MailReader from './MailReader.vue'
import MailRow from './MailRow.vue'
import MailSidebar from './MailSidebar.vue'
import SandGarden from './SandGarden.vue'
import { DAYS, FOLDERS, LABELS, MAIL, USER } from './data'

const props = withDefaults(defineProps<MailClientScreenProps>(), {
  mail: () => MAIL,
  user: () => USER,
  folder: 'inbox',
  undo: 8,
})

const emit = defineEmits<{
  archive: [ids: string[]]
  /** Into the trash, or out of it for good when `forever` */
  delete: [ids: string[], forever: boolean]
  undo: [ids: string[]]
  send: [draft: Draft]
}>()

const screen = useTemplateRef<HTMLElement>('screen')
const list = useTemplateRef<HTMLElement>('list')
const search = useTemplateRef<HTMLInputElement>('search')
const reader = useTemplateRef<InstanceType<typeof MailReader>>('reader')
const effects = useTemplateRef<InstanceType<typeof MailEffects>>('effects')

const mails = ref<Mail[]>(structuredClone(props.mail))
const place = ref<Place>(props.folder)
const held = reactive(new Map<string, Held>())
/** Deleted for good, once nothing of the row is left */
const gone = reactive(new Set<string>())
const picked = ref(new Set<string>())
const query = ref('')
const unreadOnly = ref(false)
const asking = ref(false)
const status = ref('')
const cleared = ref(0)
const composing = ref<{ draft?: Draft, id?: string }>()

function belongs(m: Mail) {
  if (place.value.startsWith('label:')) return m.folder === 'inbox' && place.value === `label:${m.label}`
  if (place.value === 'starred') return !!m.starred && m.folder !== 'trash'
  return m.folder === place.value
}

function found(m: Mail) {
  if (unreadOnly.value && !m.unread && m.id !== open.value) return false
  const q = query.value.trim().toLowerCase()
  return !q || [m.from, m.to, m.subject, ...m.body].join(' ').toLowerCase().includes(q)
}

const firstIn = () => mails.value.find(belongs)?.id
const open = ref<string | undefined>(firstIn())
const live = computed(() => mails.value.filter(m => !held.has(m.id) && belongs(m) && found(m)))
const shown = computed(() => mails.value.filter(m => held.get(m.id)?.place === place.value || (belongs(m) && found(m))))
const current = computed(() => live.value.find(m => m.id === open.value))
const groups = computed(() => DAYS.map((day) => {
  const rows = shown.value.filter(m => m.day === day)
  return { day, rows, shut: rows.every(m => held.get(m.id)?.phase === 'shut') }
}))
/** Every row has left and its gap has closed */
const empty = computed(() => shown.value.every(m => held.get(m.id)?.phase === 'shut'))
const count = (folder: FolderId) => mails.value.filter(m => m.folder === folder && !gone.has(m.id) && (folder !== 'inbox' || m.unread)).length
const counts = computed(() => ({ inbox: count('inbox'), drafts: count('drafts'), trash: count('trash') }))
const title = computed(() => FOLDERS.find(f => f.id === place.value)?.label ?? LABELS.find(l => `label:${l.id}` === place.value)?.label ?? '')
const inTrash = computed(() => place.value === 'trash')
const canArchive = computed(() => !['drafts', 'archive', 'trash', 'starred'].includes(place.value))
const canReturn = computed(() => ['archive', 'trash'].includes(place.value))
const zero = computed(() => place.value === 'inbox' && !query.value && !unreadOnly.value)

const rowEl = (id: string) => list.value?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`) ?? undefined
const get = (id: string) => mails.value.find(m => m.id === id)
const plural = (n: number) => n === 1 ? 'Message' : `${n} messages`
/** Keys only work with the focus inside, also when the button that had it is gone */
const keepFocus = () => nextTick(() => {
  const at = document.activeElement
  // The undo bar and the composer are still there while they fade out
  if (!screen.value?.contains(at) || (at?.closest('.marram-bar') && !offer.value) || (at?.closest('.marram-pen') && !composing.value)) screen.value?.focus({ preventScroll: true })
})
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))

// Reading

let reading: ReturnType<typeof setTimeout> | undefined

/** Opening a message reads it; one that opens by itself only counts once it has been there for a moment */
function show(id: string | undefined, dwell = 0) {
  clearTimeout(reading)
  open.value = id
  const m = id ? get(id) : undefined
  if (!m?.unread) return
  if (dwell) reading = setTimeout(() => (m.unread = false), dwell)
  else m.unread = false
}

onMounted(() => show(open.value, 1200))

function step(by: 1 | -1, focus = false) {
  const at = live.value.findIndex(m => m.id === open.value)
  const next = live.value[at < 0 ? 0 : at + by]
  if (!next) return
  show(next.id)
  nextTick(() => {
    const el = rowEl(next.id)
    el?.scrollIntoView({ block: 'nearest' })
    if (focus) el?.querySelector<HTMLElement>('[data-open]')?.focus({ preventScroll: true })
  })
}

watch(place, () => {
  settle()
  picked.value = new Set()
  query.value = ''
  unreadOnly.value = false
  asking.value = false
  list.value?.scrollTo({ top: 0 })
  show(firstIn(), 1200)
})

// Leaving and coming back

const offer = ref<Undo>()
const offerKey = ref(0)
let expiry: ReturnType<typeof setTimeout> | undefined

onBeforeUnmount(() => {
  clearTimeout(expiry)
  clearTimeout(reading)
})

function tell(next: Undo) {
  offer.value = next
  status.value = next.text
  release()
}

function hold() {
  clearTimeout(expiry)
}

function release() {
  clearTimeout(expiry)
  if (!offer.value) return
  offerKey.value++
  expiry = setTimeout(() => {
    offer.value = undefined
    effects.value?.drop()
  }, props.undo * 1000)
}

/** Ends every effect at once, e.g. when the list underneath changes */
function settle() {
  effects.value?.clear()
  held.clear()
  for (const id of gone) forget(id)
}

function act(action: Action, ids: string[], e?: MouseEvent) {
  const rows = live.value.filter(m => ids.includes(m.id))
  if (!rows.length) return
  const forever = action === 'remove' && inTrash.value
  const kind = action === 'archive' ? 'sand' : action === 'remove' ? 'fire' : undefined
  const from = rows.map(m => ({ id: m.id, folder: m.folder }))
  const was = open.value

  // What stays open, or else the next one down
  const rest = live.value.filter(m => !rows.includes(m))
  const last = live.value.indexOf(rows.at(-1)!)
  const next = live.value.slice(last).find(m => rest.includes(m)) ?? rest.at(-1)
  const focused = list.value?.contains(document.activeElement)

  if (rows.length === 1) rowEl(rows[0]!.id)?.scrollIntoView({ block: 'nearest' })
  const port = list.value!.getBoundingClientRect()
  const inView: EffectRow[] = rows.flatMap((m) => {
    const el = rowEl(m.id)
    const r = el?.getBoundingClientRect()
    return el && r && r.bottom > port.top + 4 && r.top < port.bottom - 4 ? [{ id: m.id, el }] : []
  })
  const press = e?.detail ? { x: e.clientX, y: e.clientY } : undefined

  // What could be undone until now is final; the copies are taken from rows that still show
  effects.value?.drop()
  if (kind) effects.value?.away(kind, inView, press)
  for (const m of rows) {
    const seen = kind && inView.some(r => r.id === m.id)
    held.set(m.id, { place: place.value, phase: seen ? 'away' : 'shut' })
    m.folder = action === 'archive' ? 'archive' : action === 'return' ? 'inbox' : 'trash'
    if (!seen && !forever) later(m.id)
  }
  if (place.value === 'inbox') cleared.value += rows.length
  picked.value = new Set([...picked.value].filter(id => !ids.includes(id)))
  if (!was || ids.includes(was)) show(next?.id, 1200)
  if (!focused) keepFocus()
  else nextTick(() => (next ? rowEl(next.id)?.querySelector<HTMLElement>('[data-open]') : screen.value)?.focus({ preventScroll: true }))

  if (forever) {
    for (const id of ids) gone.add(id)
    for (const m of rows) if (!inView.some(r => r.id === m.id)) forget(m.id)
    status.value = `${plural(rows.length)} deleted forever`
    emit('delete', ids, true)
    return
  }
  tell({ text: `${plural(rows.length)} ${action === 'archive' ? 'archived' : action === 'remove' ? 'deleted' : 'moved to the inbox'}`, kind, place: place.value, open: was, moves: from })
  if (action === 'archive') emit('archive', ids)
  else if (action === 'remove') emit('delete', ids, false)
}

function forget(id: string) {
  mails.value = mails.value.filter(m => m.id !== id)
  held.delete(id)
  gone.delete(id)
}

function later(id: string) {
  setTimeout(() => {
    const h = held.get(id)
    if (h?.phase !== 'shut') return
    if (gone.has(id)) forget(id)
    else held.delete(id)
  }, GAP_MS + 60)
}

function onHidden(id: string) {
  const h = held.get(id)
  if (!h) return
  h.phase = 'shut'
  later(id)
}

async function takeBack() {
  const last = offer.value
  if (!last) return
  clearTimeout(expiry)
  offer.value = undefined
  const ids = last.moves.map(m => m.id)
  const here = place.value === last.place
  let closed = false
  for (const { id, folder } of last.moves) {
    const m = get(id)
    if (!m) continue
    m.folder = folder
    if (!here) continue
    if (held.get(id)?.phase !== 'away') {
      closed = true
      held.set(id, { place: place.value, phase: 'shut' })
    }
  }
  if (last.place === 'inbox') cleared.value -= ids.length
  status.value = `${plural(ids.length)} restored`
  emit('undo', ids)
  keepFocus()
  if (!here) return
  await nextTick()
  // Two frames, so the gap opens from nothing
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
  for (const id of ids) held.set(id, { place: place.value, phase: 'away' })
  if (closed) await wait(GAP_MS + 40)
  if (place.value !== last.place) return
  rowEl(ids[0]!)?.scrollIntoView({ block: 'nearest' })
  const port = list.value!.getBoundingClientRect()
  const rows: EffectRow[] = []
  for (const id of ids) {
    const el = rowEl(id)
    const r = el?.getBoundingClientRect()
    if (el && r && last.kind && r.bottom > port.top + 4 && r.top < port.bottom - 4) rows.push({ id, el })
    else held.delete(id)
  }
  if (last.kind) await effects.value?.back(last.kind, rows)
  if (last.open && get(last.open)) open.value = last.open
}

function emptyTrash(e: MouseEvent) {
  asking.value = false
  list.value?.scrollTo({ top: 0 })
  keepFocus()
  act('remove', live.value.map(m => m.id), e)
}

// Picking, writing, keys

function pick(id: string) {
  const next = new Set(picked.value)
  if (!next.delete(id)) next.add(id)
  picked.value = next
}

function store(draft: Draft, folder: 'sent' | 'drafts') {
  const old = composing.value?.id
  if (old) mails.value = mails.value.filter(m => m.id !== old)
  mails.value.unshift({
    id: `new-${Date.now()}`, folder, from: props.user.name, email: props.user.email, to: draft.to.trim(), subject: draft.subject.trim(),
    body: draft.body.split(/\n+/).filter(Boolean), day: 'Today', time: 'Now', hue: '#64748b',
  })
  composing.value = undefined
  if (place.value === folder) show(mails.value[0]!.id)
}

function sendMail(draft: Draft) {
  store(draft, 'sent')
  effects.value?.drop()
  tell({ text: `Sent to ${draft.to}`, place: place.value, moves: [] })
  emit('send', draft)
}

function closeComposer(draft: Draft) {
  if (!draft.to.trim() && !draft.subject.trim() && !draft.body.trim()) composing.value = undefined
  else {
    store(draft, 'drafts')
    effects.value?.drop()
    tell({ text: 'Saved in Drafts', place: place.value, moves: [] })
  }
}

function discard() {
  const old = composing.value?.id
  if (old) {
    mails.value = mails.value.filter(m => m.id !== old)
    if (open.value === old) show(firstIn())
  }
  composing.value = undefined
}

watch(composing, now => !now && keepFocus(), { flush: 'post' })

function editDraft(m: Mail) {
  composing.value = { id: m.id, draft: { to: m.to ?? '', subject: m.subject, body: m.body.join('\n\n') } }
}

function reply(m: Mail, text: string) {
  m.replies = [...m.replies ?? [], { from: props.user.name, time: 'Just now', body: [text] }]
  effects.value?.drop()
  const to = m.folder === 'sent' ? m.to ?? '' : m.from
  tell({ text: `Reply sent to ${to}`, place: place.value, moves: [] })
  emit('send', { to, subject: `Re: ${m.subject}`, body: text })
}

function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
  const at = e.target as HTMLElement
  if (at.closest('input, textarea')) {
    if (e.key === 'Escape' && at === search.value) {
      e.preventDefault()
      query.value = ''
      screen.value?.focus({ preventScroll: true })
    }
    return
  }
  const ids = picked.value.size ? [...picked.value] : current.value ? [current.value.id] : []
  const m = current.value
  const keys: Record<string, (() => void) | false | undefined> = {
    'j': () => step(1, true),
    'k': () => step(-1, true),
    'ArrowDown': !!at.closest('[data-row]') && (() => step(1, true)),
    'ArrowUp': !!at.closest('[data-row]') && (() => step(-1, true)),
    'e': canArchive.value && (() => act('archive', ids)),
    'Delete': () => act('remove', ids),
    'Backspace': () => act('remove', ids),
    's': m && (() => (m.starred = !m.starred)),
    'u': m && (() => (m.unread = !m.unread)),
    'x': m && (() => pick(m.id)),
    'r': m && m.folder !== 'drafts' && (() => reader.value?.reply()),
    'c': () => (composing.value ??= {}),
    'z': !!offer.value?.moves.length && takeBack,
    '/': () => search.value?.focus(),
    'Escape': picked.value.size > 0 && (() => (picked.value = new Set())),
  }
  const run = keys[e.key.length === 1 ? e.key.toLowerCase() : e.key]
  if (!run) return
  e.preventDefault()
  run()
}
</script>

<template>
  <div ref="screen" class="marram relative flex h-full w-full overflow-hidden text-default antialiased outline-none" tabindex="-1" @keydown="onKey">
    <MailSidebar v-model="place" :user="user" :counts="counts" @compose="composing ??= {}" />

    <main class="marram-main relative my-2 mr-2 flex min-w-0 flex-1 overflow-hidden rounded-2xl border border-default">
      <section class="relative flex w-[404px] shrink-0 flex-col border-r border-default" :aria-label="title">
        <div v-if="picked.size" class="flex h-14 shrink-0 items-center gap-0.5 pr-3 pl-5">
          <span class="mr-auto text-sm font-semibold text-highlighted tabular-nums">{{ picked.size }} selected</span>
          <button v-if="canArchive" type="button" class="marram-tool" @click="act('archive', [...picked])">
            <UIcon name="i-lucide-archive" class="size-4.5" />
            Archive
          </button>
          <button type="button" class="marram-tool marram-hot" @click="act('remove', [...picked])">
            <UIcon name="i-lucide-trash-2" class="size-4.5" />
            Delete
          </button>
          <button type="button" class="marram-icon size-8" aria-label="Clear selection" title="Clear selection (Esc)" @click="picked = new Set()">
            <UIcon name="i-lucide-x" class="size-4" />
          </button>
        </div>
        <div v-else class="flex h-14 shrink-0 items-center gap-2 pr-3 pl-5">
          <h2 class="text-lg/6 font-semibold tracking-[-0.015em] text-highlighted">
            {{ title }}
          </h2>
          <span v-if="live.length" class="text-sm text-dimmed tabular-nums">{{ live.length }}</span>
          <button v-if="place === 'inbox' || place.startsWith('label:')" type="button" class="marram-soft ml-auto" :aria-pressed="unreadOnly" @click="unreadOnly = !unreadOnly">
            Unread
          </button>
          <template v-else-if="inTrash && live.length">
            <button v-if="!asking" type="button" class="marram-soft ml-auto" @click="asking = true">
              <UIcon name="i-lucide-flame" class="size-4" />
              Empty trash
            </button>
          </template>
        </div>

        <div class="px-3 pb-2">
          <div v-if="asking" class="marram-ask flex h-9 items-center gap-1.5 rounded-[10px] pr-1 pl-3 text-[13px]" role="alertdialog" aria-label="Empty trash" @keydown.esc.prevent.stop="asking = false">
            <span class="mr-auto text-default">Delete {{ live.length }} for good?</span>
            <button type="button" class="marram-tool h-7! px-2.5!" @click="asking = false">
              Cancel
            </button>
            <button type="button" class="marram-burn" @click="emptyTrash">
              Delete all
            </button>
          </div>
          <label v-else class="marram-search flex h-9 items-center gap-2 rounded-[10px] px-3">
            <UIcon name="i-lucide-search" class="size-4 text-dimmed" />
            <input ref="search" v-model="query" type="text" class="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-dimmed" :placeholder="`Search in ${title}`" :aria-label="`Search in ${title}`">
            <kbd v-if="!query" class="font-sans text-xs text-dimmed">/</kbd>
            <button v-else type="button" class="marram-icon -mr-2 size-7" aria-label="Clear search" @click="query = ''">
              <UIcon name="i-lucide-x" class="size-3.5" />
            </button>
          </label>
        </div>

        <div ref="list" class="marram-list min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-16">
          <template v-for="g in groups" :key="g.day">
            <h3 class="marram-gap marram-day" :class="g.shut && 'marram-shut'" :aria-hidden="g.shut || undefined">
              <span class="block px-5 pt-2.5 text-xs/5 text-dimmed">{{ g.day }}</span>
            </h3>
            <ul>
              <li
                v-for="m in g.rows"
                :key="m.id"
                class="marram-gap marram-slot relative"
                :class="[held.get(m.id)?.phase === 'shut' && 'marram-shut', held.has(m.id) && 'invisible']"
                :inert="held.has(m.id) || undefined"
              >
                <MailRow
                  :mail="m"
                  :open="m.id === open"
                  :picked="picked.has(m.id)"
                  :picking="picked.size > 0"
                  :can-archive="canArchive"
                  :forever="inTrash"
                  @open="show(m.id)"
                  @pick="pick(m.id)"
                  @archive="act('archive', [m.id], $event)"
                  @remove="act('remove', [m.id], $event)"
                />
              </li>
            </ul>
          </template>
          <Transition name="marram-fade">
            <p v-if="empty && (zero || query || unreadOnly)" class="absolute inset-x-0 top-1/2 px-10 text-center text-[13px]/5 text-muted">
              {{ query ? `Nothing in ${title} matches “${query}”.` : unreadOnly ? 'You have read everything here.' : 'New mail lands here.' }}
            </p>
          </Transition>
        </div>

        <Transition name="marram-bar">
          <div v-if="offer" class="marram-bar absolute inset-x-3 bottom-3 z-10 flex h-11 items-center gap-2.5 rounded-xl pr-1.5 pl-4" @pointerenter="hold" @pointerleave="release" @focusin="hold" @focusout="release">
            <svg :key="offerKey" class="marram-ring size-4 shrink-0 -rotate-90" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="6.5" stroke="currentColor" stroke-width="2" opacity="0.22" />
              <circle cx="8" cy="8" r="6.5" pathLength="1" :stroke="offer.kind === 'sand' ? '#d9ab63' : offer.kind === 'fire' ? '#ff7a35' : 'currentColor'" stroke-width="2" stroke-linecap="round" :style="{ animationDuration: `${undo}s` }" />
            </svg>
            <span class="min-w-0 flex-1 truncate text-[13px]">{{ offer.text }}</span>
            <button v-if="offer.moves.length" type="button" class="marram-undo h-8 rounded-lg px-3 text-[13px] font-medium" title="Undo (Z)" @click="takeBack">
              Undo
            </button>
          </div>
        </Transition>
      </section>

      <section class="relative min-w-0 flex-1" aria-label="Reading pane">
        <MailReader
          v-if="current"
          ref="reader"
          :mail="current"
          :at="live.indexOf(current) + 1"
          :total="live.length"
          :can-archive="canArchive"
          :can-return="canReturn"
          :forever="inTrash"
          @archive="act('archive', [current.id])"
          @remove="act('remove', [current.id])"
          @return="act('return', [current.id])"
          @star="current.starred = !current.starred"
          @unread="current.unread = !current.unread"
          @step="step"
          @reply="text => reply(current!, text)"
          @edit="editDraft(current)"
          @rsvp="answer => current!.event && (current!.event.reply = answer)"
        />
        <SandGarden v-else-if="zero && empty" title="Inbox zero" :text="cleared > 1 ? `You cleared ${cleared} messages. Nothing else needs you right now.` : 'Nothing else needs you right now.'">
          <button type="button" class="marram-soft marram-float" @click="place = 'archive'">
            <UIcon name="i-lucide-archive" class="size-4" />
            Open the archive
          </button>
        </SandGarden>
        <div v-else-if="empty" class="flex h-full flex-col items-center justify-center text-dimmed">
          <UIcon :name="FOLDERS.find(f => f.id === place)?.icon ?? 'i-lucide-mail'" class="size-9" />
          <p class="mt-3 text-sm text-muted">
            {{ inTrash ? 'The trash is empty' : 'No message to show' }}
          </p>
        </div>
      </section>

      <Transition name="marram-pop">
        <MailComposer v-if="composing" :key="composing.id" :draft="composing.draft" @send="sendMail" @close="closeComposer" @discard="discard" />
      </Transition>
    </main>

    <MailEffects ref="effects" :screen="screen" @hidden="onHidden" @back="held.delete($event)" />
    <p class="sr-only" role="status">
      {{ status }}
    </p>
  </div>
</template>

<style>
.marram {
  --mc-page: #f6f6f6;
  --mc-panel: #fff;
  --mc-raised: #fff;
  --mc-hover: #f5f5f5;
  --mc-open: #e8f1ed;
  --mc-picked: #e8f1ed;
  --mc-accent: #23705a;
  --mc-on-accent: #fff;
  --mc-star: #e09a1c;

  background: var(--mc-page);
}

.dark .marram {
  --mc-page: #0e0e10;
  --mc-panel: #161618;
  --mc-raised: #1f1f22;
  --mc-hover: #1f1f22;
  --mc-open: #1d2b27;
  --mc-picked: #1d2b27;
  --mc-accent: #79cbb0;
  --mc-on-accent: #08211a;
  --mc-star: #f0b64a;
}

.marram-main {
  background: var(--mc-panel);
}

.marram-accent {
  color: var(--mc-accent);
}

.marram-star path {
  color: var(--mc-star);
  fill: currentColor;
}

.marram-gap {
  overflow: clip;
  transition: height 0.3s cubic-bezier(0.3, 0.7, 0.2, 1);
}

.marram-slot {
  height: 84px;
}

.marram-day {
  height: 32px;
}

.marram-shut {
  height: 0;
}

.marram-search {
  background: var(--ui-bg-elevated);
}

.marram-search:focus-within {
  outline: 2px solid var(--mc-accent);
  outline-offset: -1px;
}

.marram-ask {
  background: color-mix(in oklab, #ff6a2b 13%, var(--mc-panel));
}

.marram-burn {
  height: 28px;
  padding: 0 11px;
  border-radius: 7px;
  font-weight: 500;
  color: #fff;
  background: #cf3f16;
}

.marram-burn:hover {
  background: #b83410;
}

.marram-icon,
.marram-tool,
.marram-soft,
.marram-solid {
  --icon-stroke: 1.75;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  font-size: 13px;
  color: var(--ui-text-toned);
}

.marram-icon {
  display: grid;
  place-items: center;
}

.marram-tool,
.marram-soft,
.marram-solid {
  display: inline-flex;
  gap: 7px;
  height: 34px;
  padding: 0 11px;
  font-weight: 500;
}

.marram-soft {
  height: 30px;
  background: var(--ui-bg-elevated);
}

.marram-solid {
  padding: 0 14px;
  color: var(--mc-on-accent);
  background: var(--mc-accent);
}

.marram-icon:hover,
.marram-tool:hover,
.marram-soft:hover {
  color: var(--ui-text-highlighted);
  background: color-mix(in oklab, var(--ui-text-highlighted) 9%, transparent);
}

.marram-soft[aria-pressed="true"] {
  color: var(--mc-on-accent);
  background: var(--mc-accent);
}

.marram-float {
  background: color-mix(in oklab, var(--mc-panel) 80%, transparent);
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
}

.marram-hot:hover {
  color: #d1430f;
  background: color-mix(in oklab, #ff6a2b 14%, transparent);
}

.dark .marram-hot:hover {
  color: #ff9560;
}

.marram :is(.marram-icon, .marram-tool, .marram-soft, .marram-solid):disabled {
  opacity: 0.35;
  pointer-events: none;
}

.marram :is(.marram-icon, .marram-tool, .marram-soft, .marram-solid, .marram-burn):focus-visible {
  outline: 2px solid var(--mc-accent);
  outline-offset: 1px;
}

.marram-bar {
  color: #f4f4f5;
  background: #232326;
  box-shadow: 0 10px 28px -10px rgb(0 0 0 / 0.5);
}

.dark .marram-bar {
  background: #2f2f34;
}

.marram-undo:hover {
  background: rgb(255 255 255 / 0.12);
}

.marram-undo:focus-visible {
  outline: 2px solid #fff;
  outline-offset: -2px;
}

.marram-ring circle + circle {
  stroke-dasharray: 1 1;
  animation: marram-drain linear both;
}

.marram-bar:is(:hover, :focus-within) .marram-ring circle + circle {
  animation: none;
}

@keyframes marram-drain {
  to { stroke-dashoffset: 1; }
}

.marram-bar-enter-active,
.marram-bar-leave-active,
.marram-pop-enter-active,
.marram-pop-leave-active {
  transition: opacity 0.2s, translate 0.25s cubic-bezier(0.2, 0.7, 0.2, 1);
}

.marram-bar-enter-from,
.marram-bar-leave-to,
.marram-pop-enter-from,
.marram-pop-leave-to {
  opacity: 0;
  translate: 0 10px;
}

.marram-fade-enter-active {
  transition: opacity 0.4s 0.2s;
}

.marram-fade-enter-from {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .marram-gap {
    transition: none;
  }

  .marram-bar-enter-from,
  .marram-bar-leave-to,
  .marram-pop-enter-from,
  .marram-pop-leave-to {
    translate: none;
  }
}
</style>
