<script lang="ts">
import type { NoteDoc } from './data'

export interface NotesEditorScreenProps {
  docs?: NoteDoc[]
  folders?: string[]
  /** Id of the document that is open first */
  start?: string
  workspace?: string
  author?: string
  /** Host the published pages live on */
  site?: string
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import NotesDocument from './NotesDocument.vue'
import NotesReader from './NotesReader.vue'
import NotesSidebar from './NotesSidebar.vue'
import { DOCS, FOLDERS, INKS, REWRITES, type NoteSection, type NoteTone } from './data'
import { middle, type Point } from './veil'

const props = withDefaults(defineProps<NotesEditorScreenProps>(), {
  docs: () => DOCS,
  folders: () => FOLDERS,
  start: 'fridays',
  workspace: 'Kettle Street',
  author: 'Tove Lindqvist',
  site: 'kettle.example',
})

const emit = defineEmits<{ publish: [doc: NoteDoc], offline: [doc: NoteDoc] }>()

const list = ref<NoteDoc[]>(JSON.parse(JSON.stringify(props.docs)))
const current = ref(props.start)
const doc = computed(() => list.value.find(d => d.id === current.value) ?? list.value[0]!)
const color = computed(() => INKS.find(i => i.name === doc.value.ink)?.color ?? INKS[0]!.color)
const secrets = computed(() => doc.value.sections.filter(s => s.private).length)
const address = computed(() => {
  const slug = doc.value.title.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `${props.site}/${slug || 'untitled'}`
})

const page = useTemplateRef<InstanceType<typeof NotesDocument>>('page')
const side = useTemplateRef<InstanceType<typeof NotesSidebar>>('side')
const root = useTemplateRef<HTMLElement>('root')
const sideOpen = ref(true)
const panelOpen = ref(true)
const shareOpen = ref(false)
const publishOpen = ref(false)

// Private things are covered until they are opened, and again after leaving the document
const opened = ref(new Set<string>())
let origin: Point | undefined
const from = () => origin

const timers: Record<string, ReturnType<typeof setTimeout>> = {}
function after(key: string, ms: number, fn: () => void) {
  clearTimeout(timers[key])
  timers[key] = setTimeout(fn, ms)
}
onBeforeUnmount(() => Object.values(timers).forEach(clearTimeout))

const saving = ref(false)
function touch() {
  saving.value = true
  doc.value.updated = 'Edited just now'
  if (doc.value.published) doc.value.changed = true
  after('save', 700, () => (saving.value = false))
}

const toast = ref<{ text: string, link?: boolean }>()
function say(text: string, link = false) {
  toast.value = { text, link }
  after('toast', 5000, () => (toast.value = undefined))
}

const caret = ref('')
/** The paragraph as it was before the last rewrite */
const undo = ref<string>()
function select(id: string) {
  if (id === current.value) return
  current.value = id
  // Its link is that of the document it was about
  toast.value = undefined
  undo.value = undefined
  opened.value = new Set()
  caret.value = ''
}

let made = 0
async function create() {
  const id = `note-${++made}`
  list.value.unshift({ id, folder: doc.value.folder, title: '', ink: doc.value.ink, updated: 'Started just now', sections: [{ id: `${id}-1`, heading: '', html: '<p><br></p>' }] })
  select(id)
  await nextTick()
  page.value?.focusTitle()
}

function edit(patch: Partial<NoteDoc>) {
  Object.assign(doc.value, patch)
  if (!('print' in patch)) touch()
}
function editSection(id: string, patch: Partial<NoteSection>) {
  const s = doc.value.sections.find(x => x.id === id)
  if (s) Object.assign(s, patch)
  touch()
}
function add(afterId?: string) {
  const id = `new-${++made}`
  const at = doc.value.sections.findIndex(s => s.id === afterId)
  doc.value.sections.splice(at < 0 ? doc.value.sections.length : at + 1, 0, { id, heading: '', html: '<p><br></p>' })
  touch()
  page.value?.focusSection(id)
}
function remove(id: string) {
  if (doc.value.sections.length < 2) return
  doc.value.sections = doc.value.sections.filter(s => s.id !== id)
  touch()
}

function lock(id: string, at: Point) {
  const s = doc.value.sections.find(x => x.id === id)
  if (!s) return
  origin = at
  opened.value.delete(id)
  s.private = !s.private
  if (s.private) dropCaret()
  touch()
}
function open(id: string, at: Point) {
  origin = at
  if (opened.value.has(id)) {
    opened.value.delete(id)
    dropCaret()
  }
  else opened.value.add(id)
}
function dropCaret() {
  page.value?.ask(false)
  caret.value = ''
}

const shareButton = useTemplateRef<HTMLElement>('shareButton')
function access(onlyMe: boolean) {
  if (!!doc.value.onlyMe === onlyMe) return
  if (shareButton.value) origin = middle(shareButton.value)
  opened.value.delete(doc.value.id)
  doc.value.onlyMe = onlyMe
  if (!onlyMe) return
  dropCaret()
  if (doc.value.published) offline()
}

const invite = ref('')
function addPerson() {
  const name = invite.value.trim()
  if (!name) return
  if (!doc.value.people?.includes(name)) doc.value.people = [...doc.value.people ?? [], name]
  invite.value = ''
}

async function publish() {
  publishOpen.value = false
  doc.value.published = 'just now'
  doc.value.changed = false
  emit('publish', doc.value)
  await nextTick()
  page.value?.pour()
  say('Published', true)
}
function update() {
  publishOpen.value = false
  doc.value.changed = false
  emit('publish', doc.value)
  say('Changes are online', true)
}
function offline() {
  publishOpen.value = false
  Object.assign(doc.value, { published: undefined, changed: false, print: undefined })
  emit('offline', doc.value)
  say('Taken offline')
}

const copied = ref(false)
async function copy() {
  try {
    await navigator.clipboard.writeText(`https://${address.value}`)
    copied.value = true
    after('copied', 1600, () => (copied.value = false))
  }
  catch {
    say('Your browser did not allow copying')
  }
}

const rewrite = (text: string, tone: NoteTone) =>
  new Promise<string | undefined>(done => setTimeout(() => done(REWRITES[text]?.[tone]), 1700))

function replace(text: string, at: Point) {
  const old = caret.value
  if (!page.value?.replace(text, at)) return
  undo.value = old
}
const undone = computed(() => undo.value && undo.value !== caret.value)
function back(e: MouseEvent) {
  if (undo.value && page.value?.replace(undo.value, middle(e.currentTarget as HTMLElement))) undo.value = undefined
}

const reply = ref('')
function comment() {
  const text = reply.value.trim()
  if (!text) return
  doc.value.comments = [...doc.value.comments ?? [], { id: `m${++made}`, who: props.author, when: 'Now', text }]
  reply.value = ''
}
function resolve(id: string) {
  doc.value.comments = doc.value.comments?.filter(c => c.id !== id)
}

function onKey(e: KeyboardEvent) {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k' || !root.value?.contains(document.activeElement)) return
  e.preventDefault()
  sideOpen.value = true
  nextTick(() => side.value?.focusSearch())
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <div ref="root" class="ned ned-vars relative flex size-full overflow-hidden text-default antialiased" :style="{ '--ned-ink': color }">
    <NotesSidebar
      v-show="sideOpen"
      ref="side"
      class="w-62 shrink-0"
      :docs="list"
      :folders="folders"
      :inks="INKS"
      :current="doc.id"
      :workspace="workspace"
      :author="author"
      @select="select"
      @create="create"
    />

    <main class="ned-page relative flex min-w-0 flex-1 flex-col" aria-label="Document">
      <header class="flex h-14 shrink-0 items-center gap-2 pr-3 pl-3">
        <button type="button" class="ned-icon grid size-8 cursor-pointer place-items-center rounded-lg" :aria-pressed="sideOpen" aria-label="Notes list" title="Notes list" @click="sideOpen = !sideOpen">
          <UIcon name="i-lucide-panel-left" class="size-4" />
        </button>
        <p class="flex min-w-0 items-center gap-2 text-[13px]/5">
          <span class="text-muted">{{ doc.folder }}</span>
          <span class="text-dimmed" aria-hidden="true">/</span>
          <span class="truncate font-medium text-highlighted">{{ doc.title || 'Untitled' }}</span>
        </p>
        <span class="shrink-0 pl-1 text-xs/5 text-muted" role="status">{{ saving ? 'Saving…' : 'Saved' }}</span>

        <div class="ml-auto flex shrink-0 items-center gap-1.5">
          <UAvatarGroup v-if="doc.people?.length && !doc.onlyMe" size="2xs" :max="3" class="mr-1.5">
            <UAvatar v-for="p in doc.people" :key="p" :alt="p" :title="p" class="bg-accented" />
          </UAvatarGroup>

          <UPopover v-model:open="shareOpen" :content="{ align: 'end', sideOffset: 8 }" :ui="{ content: 'rounded-2xl' }">
            <button ref="shareButton" type="button" class="ned-soft flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-medium">
              <UIcon :name="doc.onlyMe ? 'i-lucide-lock' : 'i-lucide-users'" class="size-3.5" />{{ doc.onlyMe ? 'Private' : 'Share' }}
            </button>
            <template #content>
              <div class="ned-vars w-80 p-4" :style="{ '--ned-ink': color }">
                <fieldset>
                  <legend class="text-[13px]/5 font-semibold text-highlighted">
                    Who can open this
                  </legend>
                  <label v-for="o in [{ me: false, label: `Everyone at ${workspace}`, detail: 'They can read and comment', icon: 'i-lucide-users' }, { me: true, label: 'Only me', detail: doc.published ? 'Also takes the page offline' : 'Covered until you open it', icon: 'i-lucide-lock' }]" :key="o.label" class="ned-option relative mt-2 flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5">
                    <input type="radio" name="ned-access" class="sr-only" :checked="!!doc.onlyMe === o.me" @change="access(o.me)">
                    <UIcon :name="o.icon" class="size-4 shrink-0 text-muted" />
                    <span class="min-w-0 flex-1">
                      <span class="block text-[13px]/5 font-medium text-highlighted">{{ o.label }}</span>
                      <span class="block text-xs/4 text-muted">{{ o.detail }}</span>
                    </span>
                    <UIcon name="i-lucide-check" class="ned-check size-4 shrink-0" />
                  </label>
                </fieldset>
                <template v-if="!doc.onlyMe">
                  <h3 class="mt-4 text-[13px]/5 font-semibold text-highlighted">
                    Can edit
                  </h3>
                  <ul class="mt-1.5">
                    <li v-for="p in [author, ...doc.people ?? []]" :key="p" class="flex h-9 items-center gap-2.5 text-[13px]">
                      <UAvatar :alt="p" size="2xs" />
                      <span class="min-w-0 flex-1 truncate">{{ p }}</span>
                      <span v-if="p === author" class="text-xs text-muted">Owner</span>
                      <button v-else type="button" class="ned-icon grid size-7 cursor-pointer place-items-center rounded-lg" :aria-label="`Remove ${p}`" @click="doc.people = doc.people?.filter(x => x !== p)">
                        <UIcon name="i-lucide-x" class="size-3.5" />
                      </button>
                    </li>
                  </ul>
                  <form class="mt-2 flex gap-1.5" @submit.prevent="addPerson">
                    <input v-model="invite" type="text" placeholder="Name or email" aria-label="Name or email" class="ned-field h-8.5 min-w-0 flex-1 rounded-lg px-2.5 text-[13px]">
                    <button type="submit" class="ned-soft h-8.5 cursor-pointer rounded-lg px-3 text-[13px] font-medium">
                      Invite
                    </button>
                  </form>
                </template>
              </div>
            </template>
          </UPopover>

          <UPopover v-model:open="publishOpen" :content="{ align: 'end', sideOffset: 8 }" :ui="{ content: 'rounded-2xl' }">
            <button type="button" class="flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium" :class="doc.published ? 'ned-soft' : 'ned-solid'">
              <template v-if="doc.published">
                <span class="ned-live size-2.5 rounded-full" aria-hidden="true" />{{ doc.changed ? 'Unpublished changes' : 'Published' }}
              </template>
              <template v-else>
                Publish
              </template>
            </button>
            <template #content>
              <div class="ned-vars w-88 p-4" :style="{ '--ned-ink': color }">
                <template v-if="doc.onlyMe">
                  <p class="text-[13px]/5 text-default">
                    Only you can open this document. Share it with {{ workspace }} before you publish it.
                  </p>
                  <button type="button" class="ned-solid mt-3.5 h-9 w-full cursor-pointer rounded-full text-[13px] font-medium" @click="access(false), publishOpen = false">
                    Share with {{ workspace }}
                  </button>
                </template>
                <template v-else>
                  <h3 class="text-[13px]/5 font-semibold text-highlighted">
                    {{ doc.published ? `Published ${doc.published}` : 'Publish to the web' }}
                  </h3>
                  <div class="ned-field mt-2.5 flex h-9 items-center gap-2 rounded-lg pr-1 pl-2.5">
                    <UIcon name="i-lucide-globe" class="size-3.5 shrink-0 text-muted" />
                    <span class="min-w-0 flex-1 truncate text-[13px]" :title="address">{{ address }}</span>
                    <button v-if="doc.published" type="button" class="ned-soft h-7 shrink-0 cursor-pointer rounded-md px-2.5 text-xs font-medium" @click="copy">
                      {{ copied ? 'Copied' : 'Copy' }}
                    </button>
                  </div>
                  <p class="mt-2.5 flex gap-2 text-[13px]/5 text-muted">
                    <UIcon :name="secrets ? 'i-lucide-lock' : 'i-lucide-eye'" class="mt-0.75 size-3.5 shrink-0" />
                    {{ secrets ? `${secrets} private ${secrets === 1 ? 'section stays' : 'sections stay'} out of the page` : 'Readers see every section' }}
                  </p>
                  <button v-if="!doc.published" type="button" class="ned-solid mt-4 h-9 w-full cursor-pointer rounded-full text-[13px] font-medium" @click="publish">
                    Publish now
                  </button>
                  <div v-else class="mt-4 flex gap-1.5">
                    <button v-if="doc.changed" type="button" class="ned-solid h-9 flex-1 cursor-pointer rounded-full text-[13px] font-medium" @click="update">
                      Publish changes
                    </button>
                    <button type="button" class="ned-soft h-9 flex-1 cursor-pointer rounded-full text-[13px] font-medium" @click="offline()">
                      Take offline
                    </button>
                  </div>
                </template>
              </div>
            </template>
          </UPopover>

          <button type="button" class="ned-icon grid size-8 cursor-pointer place-items-center rounded-lg" :aria-pressed="panelOpen" aria-label="Side panel" title="Side panel" @click="panelOpen = !panelOpen">
            <UIcon name="i-lucide-panel-right" class="size-4" />
          </button>
        </div>
      </header>

      <NotesDocument
        :key="doc.id"
        ref="page"
        :doc="doc"
        :inks="INKS"
        :opened="opened"
        :author="author"
        :from="from"
        @edit="edit"
        @section="editSection"
        @lock="lock"
        @open="open"
        @add="add"
        @remove="remove"
        @caret="caret = $event"
      />

      <div class="pointer-events-none absolute inset-x-0 bottom-20 z-30 flex justify-center" role="status">
        <Transition name="ned-toast">
          <div v-if="toast" class="ned-toast pointer-events-auto flex h-10 items-center gap-3 rounded-full pr-1.5 pl-4 text-[13px] font-medium">
            <span>{{ toast.text }}</span>
            <button v-if="toast.link" type="button" class="h-7 cursor-pointer rounded-full px-3" @click="copy">
              {{ copied ? 'Copied' : 'Copy link' }}
            </button>
            <button type="button" class="grid size-7 cursor-pointer place-items-center rounded-full" aria-label="Close" @click="toast = undefined">
              <UIcon name="i-lucide-x" class="size-3.5" />
            </button>
          </div>
        </Transition>
      </div>
    </main>

    <aside v-show="panelOpen" class="ned-side ned-scroll flex h-full w-75 shrink-0 flex-col gap-6 overflow-y-auto p-4" aria-label="About this document">
      <section aria-labelledby="ned-outline">
        <h2 id="ned-outline" class="px-1 text-[13px]/5 font-semibold text-highlighted">
          Sections
        </h2>
        <ul class="mt-2 flex flex-col gap-px">
          <li v-for="(s, i) in doc.sections" :key="s.id" class="flex items-center gap-1">
            <button type="button" class="ned-row flex h-8 min-w-0 flex-1 cursor-pointer items-center rounded-lg px-2 text-left text-[13px]" @click="page?.goTo(s.id)">
              <span class="truncate">{{ s.heading || (i ? 'New section' : 'Opening') }}</span>
            </button>
            <button
              type="button"
              class="ned-icon grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg"
              :data-locked="s.private || undefined"
              :aria-pressed="!!s.private"
              :aria-label="`Keep ${s.heading || 'this section'} private`"
              :title="s.private ? 'Private' : 'Make private'"
              @click="lock(s.id, middle($event.currentTarget as HTMLElement))"
            >
              <UIcon :name="s.private ? 'i-lucide-lock' : 'i-lucide-lock-open'" class="size-3.5" />
            </button>
          </li>
        </ul>
      </section>

      <div>
        <NotesReader :key="doc.id" :text="caret" :rewrite="rewrite" @ask="page?.ask($event)" @replace="replace" />
        <button v-if="undone" type="button" class="ned-icon mt-1.5 flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[13px]" @click="back">
          <UIcon name="i-lucide-undo-2" class="size-3.5" />Bring my version back
        </button>
      </div>

      <section v-if="!doc.onlyMe" aria-labelledby="ned-comments">
        <h2 id="ned-comments" class="px-1 text-[13px]/5 font-semibold text-highlighted">
          Comments
        </h2>
        <ul class="mt-3 flex flex-col gap-4 px-1">
          <li v-for="c in doc.comments" :key="c.id" class="flex gap-2.5">
            <UAvatar :alt="c.who" size="2xs" class="mt-px shrink-0" />
            <div class="min-w-0 flex-1">
              <p class="flex items-center gap-2 text-[13px]/5">
                <span class="truncate font-medium text-highlighted">{{ c.who }}</span>
                <span class="text-xs text-muted tabular-nums">{{ c.when }}</span>
                <button type="button" class="ned-icon -my-1 ml-auto grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg" :aria-label="`Resolve comment by ${c.who}`" title="Resolve" @click="resolve(c.id)">
                  <UIcon name="i-lucide-check" class="size-3.5" />
                </button>
              </p>
              <p class="mt-0.5 text-[13px]/5 wrap-break-word text-default">
                {{ c.text }}
              </p>
            </div>
          </li>
        </ul>
        <p v-if="!doc.comments?.length" class="px-1 text-[13px]/5 text-muted">
          No open comments.
        </p>
        <form class="mt-3.5" @submit.prevent="comment">
          <input v-model="reply" type="text" placeholder="Add a comment" aria-label="Add a comment" class="ned-field h-9 w-full rounded-lg px-2.5 text-[13px]">
        </form>
      </section>
    </aside>
  </div>
</template>

<style>
/* Also on popover content, which is moved out of the screen's own element */
.ned-vars {
  --ned-serif: 'Iowan Old Style', Charter, 'Palatino Linotype', Palatino, Georgia, serif;
  --ned-wet: var(--ned-ink);
  --ned-text: var(--ned-ink);
  --ned-stroke: color-mix(in oklab, var(--ned-ink) 88%, var(--ui-bg));
  --icon-stroke: 1.75;
}

/* Deep inks need some light to read on dark paper */
.dark .ned-vars {
  --ned-wet: color-mix(in oklab, var(--ned-ink), #fff 30%);
  --ned-text: color-mix(in oklab, var(--ned-ink), #fff 48%);
  --ned-stroke: color-mix(in oklab, var(--ned-ink) 80%, var(--ui-bg));
}

/* Initials stand out from every background they sit on here */
.ned-vars [data-slot='fallback'] {
  color: var(--ui-text-toned);
}

.ned-vars [data-slot='root']:has(> [data-slot='fallback']) {
  background: var(--ui-bg-accented);
}

.ned,
.ned-side {
  background: var(--ui-bg-muted);
}

.dark .ned,
.dark .ned-side {
  background: color-mix(in oklab, var(--ui-bg), #000 28%);
}

.ned-page {
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border);
}

.ned-solid {
  color: #fff;
  background: var(--ned-ink);
  transition: background-color 0.2s, scale 0.2s;
}

.ned-solid:hover {
  background: color-mix(in oklab, var(--ned-ink), #000 14%);
}

.ned-soft {
  color: var(--ui-text-highlighted);
  background: var(--ui-bg-elevated);
  transition: background-color 0.2s, scale 0.2s;
}

.ned-soft:hover {
  background: var(--ui-bg-accented);
}

.ned-solid:active,
.ned-soft:active {
  scale: 0.97;
}

.ned-soft[data-on] {
  color: var(--ned-text);
  background: color-mix(in oklab, var(--ned-ink) 16%, transparent);
}

.ned-soft[aria-disabled='true'] {
  cursor: default;
}

.ned-icon {
  color: var(--ui-text-muted);
  transition: background-color 0.15s, color 0.15s;
}

.ned-icon:hover {
  color: var(--ui-text-highlighted);
  background: color-mix(in oklab, var(--ui-text-highlighted) 7%, transparent);
}

.ned-icon[data-locked] {
  color: var(--ned-text);
}

.ned-field {
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border-accented);
}

.ned-field::placeholder {
  color: var(--ui-text-muted);
}

.ned-option {
  box-shadow: inset 0 0 0 1px var(--ui-border);
}

.ned-option:has(:checked) {
  background: color-mix(in oklab, var(--ned-ink) 9%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--ned-text) 55%, transparent);
}

.ned-check {
  color: var(--ned-text);
  opacity: 0;
}

.ned-option:has(:checked) .ned-check {
  opacity: 1;
}

.ned-vars button:focus-visible,
.ned-vars input:focus-visible,
.ned-option:has(:focus-visible) {
  outline: 2px solid var(--ned-text);
  outline-offset: 2px;
}

.ned-vars .ned-search input {
  outline: none;
}

.ned-toast {
  color: var(--ui-bg);
  background: var(--ui-text-highlighted);
}

.ned-toast button:hover {
  background: color-mix(in oklab, var(--ui-bg) 18%, transparent);
}

.ned-toast-enter-active,
.ned-toast-leave-active {
  transition: opacity 0.25s, transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.ned-toast-enter-from,
.ned-toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

@media (prefers-reduced-motion: reduce) {
  .ned-solid,
  .ned-soft,
  .ned-icon,
  .ned-toast-enter-active,
  .ned-toast-leave-active {
    transition: none;
  }
}
</style>
