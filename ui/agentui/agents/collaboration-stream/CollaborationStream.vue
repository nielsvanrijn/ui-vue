<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch, type Component } from 'vue'
import StreamMark from './StreamMark.vue'
import { ATTACH_ICON, PALETTE, attachmentKind, isTable, withLogos, type StreamAgent, type StreamAttachment, type StreamMessage, type StreamSend } from './stream'

const props = withDefaults(defineProps<{
  agents: StreamAgent[]
  messages: StreamMessage[]
  /** What the run is about – part of the stream's label */
  task?: string
  /** The run is still going: a Live dot, and the stream follows new messages */
  live?: boolean
  /** Controlled id of the picked message (v-model:selected) */
  selected?: string | null
  defaultSelected?: string | null
  /** Controlled id of the agent whose messages stay (v-model:focus-agent) */
  focusAgent?: string | null
  defaultFocusAgent?: string | null
  /** Shows the composer. `to` holds the agents named with @ or the one answered, else ["all"] */
  onSend?: (message: StreamSend) => void
  placeholder?: string
  /** Names that get their logo in the text, e.g. { Notion: 'i-simple-icons-notion' } */
  logos?: Record<string, Component | string>
  maxHeight?: number
  /** Take the parent's height when it has one: the messages scroll, tabs and composer stay. Without a set height the stream keeps maxHeight */
  fill?: boolean
  title?: string
}>(), {
  task: undefined,
  live: false,
  selected: undefined,
  defaultSelected: null,
  focusAgent: undefined,
  defaultFocusAgent: null,
  onSend: undefined,
  placeholder: 'Message the agents – @ to name one',
  logos: () => ({}),
  maxHeight: 520,
  title: 'Agent chat',
})

const emit = defineEmits<{
  'update:selected': [id: string | null]
  'update:focusAgent': [id: string | null]
}>()

const uid = useId()

/* ---------- controlled state ---------- */
const localSelected = ref(props.defaultSelected)
const picked = computed(() => (props.selected !== undefined ? props.selected : localSelected.value))
function setPicked(id: string | null) {
  localSelected.value = id
  emit('update:selected', id)
}
const localFocus = ref(props.defaultFocusAgent)
const focus = computed(() => (props.focusAgent !== undefined ? props.focusAgent : localFocus.value))
function setFocus(id: string | null) {
  localFocus.value = id
  emit('update:focusAgent', id)
}

/* ---------- agents ---------- */
const byId = computed(() => new Map(props.agents.map(a => [a.id, a])))
function nameOf(id: string) {
  if (id === 'you') return 'You'
  if (id === 'all') return 'Everyone'
  return byId.value.get(id)?.name ?? id
}
function colorOf(id: string) {
  if (id === 'you') return 'var(--crsc-fg)'
  const i = props.agents.findIndex(a => a.id === id)
  return PALETTE[(i < 0 ? 0 : i) % PALETTE.length]
}
function patternOf(id: string) {
  return byId.value.get(id)?.pattern
}
const msgById = computed(() => new Map(props.messages.map(m => [m.id, m])))

// Tabs: everyone who has written, in the order they first wrote
const tabs = computed(() => {
  const seen: string[] = []
  for (const m of props.messages) if (m.kind !== 'spawn' && !seen.includes(m.from)) seen.push(m.from)
  return [null, ...seen] as (string | null)[]
})

const answered = computed(() => new Set(props.messages.filter(m => m.from === 'you' && m.replyTo).map(m => m.replyTo!)))
function needsYou(m: StreamMessage) {
  return m.kind === 'question' && m.to === 'you' && !answered.value.has(m.id)
}
function faded(m: StreamMessage) {
  if (picked.value && picked.value !== m.id) return true
  if (focus.value && m.from !== focus.value && m.to !== focus.value) return true
  return false
}
function showQuote(m: StreamMessage, i: number) {
  return !!m.replyTo && msgById.value.has(m.replyTo) && props.messages[i - 1]?.id !== m.replyTo
}
const logoNames = computed(() => Object.keys(props.logos))
function parts(text: string) {
  return withLogos(text, logoNames.value)
}
function ariaOf(m: StreamMessage) {
  if (m.kind === 'spawn') return `${nameOf(m.from)} started ${nameOf(m.to)}`
  const tag = needsYou(m) ? 'Needs you. ' : m.kind === 'handoff' ? 'Handoff. ' : ''
  return `${nameOf(m.from)} to ${nameOf(m.to)}${m.at ? `, ${m.at}` : ''}: ${tag}${m.typing ? 'writing…' : m.text}${m.attachments?.length ? `. ${m.attachments.length} attachment${m.attachments.length > 1 ? 's' : ''}` : ''}`
}

/* ---------- tabs keyboard ---------- */
const tabEls = ref<HTMLButtonElement[]>([])
const tabIndex = computed(() => Math.max(0, tabs.value.indexOf(focus.value)))
const tabsEl = ref<HTMLElement>()
const tabFade = ref({ start: false, end: false })
function measureTabs() {
  const el = tabsEl.value
  if (!el) return
  tabFade.value = { start: el.scrollLeft > 2, end: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 }
}
function onTabKey(e: KeyboardEvent, i: number) {
  const n = tabs.value.length
  const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
  if (to < 0) {
    if (e.key === 'Escape' && focus.value) setFocus(null)
    return
  }
  e.preventDefault()
  tabEls.value[to]?.focus()
  tabEls.value[to]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

/* ---------- stream ---------- */
const streamEl = ref<HTMLElement>()
const rowEls = new Map<string, HTMLElement>()
function setRow(id: string, el: unknown) {
  if (el) rowEls.set(id, el as HTMLElement)
  else rowEls.delete(id)
}
const focusId = ref<string | null>(null)
const activeId = computed(() => (focusId.value && msgById.value.has(focusId.value) ? focusId.value : props.messages.at(-1)?.id ?? null))
const follow = ref(true)
const scrolled = ref(false)
const flash = ref<string | null>(null)
let flashTimer: ReturnType<typeof setTimeout> | undefined
const reduce = ref(false)

function onScroll() {
  const el = streamEl.value
  if (!el) return
  follow.value = el.scrollHeight - el.scrollTop - el.clientHeight < 48
  scrolled.value = el.scrollTop > 2
}
function toBottom(smooth: boolean) {
  const el = streamEl.value
  if (!el) return
  el.scrollTo({ top: el.scrollHeight, behavior: smooth && !reduce.value ? 'smooth' : 'auto' })
}
watch(() => props.messages.map(m => `${m.id}:${m.typing ? 1 : 0}:${m.text.length}`).join(), async () => {
  if (!follow.value) return
  await nextTick()
  toBottom(true)
})

function moveFocus(id: string) {
  focusId.value = id
  const el = rowEls.get(id)
  el?.focus({ preventScroll: true })
  el?.scrollIntoView({ block: 'nearest', behavior: reduce.value ? 'auto' : 'smooth' })
}
function onStreamKey(e: KeyboardEvent) {
  const ids = props.messages.map(m => m.id)
  const cur = Math.max(0, ids.indexOf(activeId.value ?? ''))
  const onRow = (e.target as HTMLElement).dataset.row !== undefined
  let to = -1
  if (e.key === 'ArrowDown') to = Math.min(ids.length - 1, cur + 1)
  else if (e.key === 'ArrowUp') to = Math.max(0, cur - 1)
  else if (e.key === 'Home' && onRow) to = 0
  else if (e.key === 'End' && onRow) to = ids.length - 1
  else if ((e.key === 'Enter' || e.key === ' ') && onRow) {
    e.preventDefault()
    toggle(ids[cur]!)
    return
  }
  else if (e.key === 'Escape') {
    if (picked.value) setPicked(null)
    else if (focus.value) setFocus(null)
    return
  }
  if (to < 0) return
  e.preventDefault()
  moveFocus(ids[to]!)
}
function toggle(id: string) {
  setPicked(picked.value === id ? null : id)
}
function onRowClick(m: StreamMessage, e: MouseEvent) {
  if ((e.target as HTMLElement).closest('button, a')) return
  focusId.value = m.id
  if (m.kind !== 'spawn') toggle(m.id)
}
function jump(id: string) {
  const el = rowEls.get(id)
  if (!el) return
  focusId.value = id
  el.scrollIntoView({ block: 'center', behavior: reduce.value ? 'auto' : 'smooth' })
  el.focus({ preventScroll: true })
  flash.value = null
  clearTimeout(flashTimer)
  requestAnimationFrame(() => {
    flash.value = id
    flashTimer = setTimeout(() => (flash.value = null), 1400)
  })
}

/* ---------- preview ---------- */
const preview = ref<{ m: StreamMessage, a: StreamAttachment } | null>(null)
const dialogEl = ref<HTMLElement>()
const closeEl = ref<HTMLButtonElement>()
let returnTo: HTMLElement | null = null
async function openPreview(m: StreamMessage, a: StreamAttachment, e: Event) {
  returnTo = e.currentTarget as HTMLElement
  preview.value = { m, a }
  await nextTick()
  closeEl.value?.focus()
}
function closePreview() {
  preview.value = null
  returnTo?.focus()
  returnTo = null
}
function onDialogKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    closePreview()
    return
  }
  if (e.key !== 'Tab') return
  const f = [...(dialogEl.value?.querySelectorAll<HTMLElement>('button, [tabindex="0"]') ?? [])]
  if (!f.length) return
  const i = f.indexOf(document.activeElement as HTMLElement)
  const n = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i + 1) % f.length
  e.preventDefault()
  f[n]!.focus()
}
const previewMeta = computed(() => {
  if (!preview.value) return ''
  const { m, a } = preview.value
  const extra = a.meta ?? (isTable(a.preview) ? `${a.preview.length - 1} rows` : Array.isArray(a.preview) ? `${a.preview.length} items` : '')
  return [nameOf(m.from), m.at, extra].filter(Boolean).join(' · ')
})

/* ---------- composer ---------- */
const text = ref('')
const replyTo = ref<string | null>(null)
const fieldEl = ref<HTMLTextAreaElement>()
const menuOpen = ref(false)
const query = ref('')
const menuIndex = ref(0)
let mentionAt = -1
const announce = ref('')

const options = computed(() => {
  const q = query.value.toLowerCase()
  return props.agents.filter(a => !q || a.name.toLowerCase().includes(q))
})
const mentioned = computed(() => props.agents.filter(a => text.value.includes(`@${a.name}`)))
const replyMsg = computed(() => (replyTo.value ? msgById.value.get(replyTo.value) ?? null : null))

function grow() {
  const el = fieldEl.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(140, Math.max(40, el.scrollHeight))}px`
}
function onInput() {
  grow()
  const el = fieldEl.value!
  const before = text.value.slice(0, el.selectionStart)
  const m = /(^|\s)@([^\s@]*)$/.exec(before)
  if (m) {
    mentionAt = before.length - m[2]!.length - 1
    query.value = m[2]!
    menuIndex.value = 0
    menuOpen.value = true
  }
  else if (mentionAt >= 0) {
    closeMenu()
  }
}
function closeMenu() {
  menuOpen.value = false
  mentionAt = -1
  query.value = ''
}
function toggleMenu() {
  if (menuOpen.value) closeMenu()
  else {
    mentionAt = -1
    query.value = ''
    menuIndex.value = 0
    menuOpen.value = true
  }
  fieldEl.value?.focus()
}
async function pick(a: StreamAgent) {
  const el = fieldEl.value!
  const caret = el.selectionStart
  const start = mentionAt >= 0 ? mentionAt : caret
  const pad = start > 0 && !/\s$/.test(text.value.slice(0, start)) ? ' ' : ''
  const ins = `${pad}@${a.name} `
  text.value = text.value.slice(0, start) + ins + text.value.slice(caret)
  closeMenu()
  await nextTick()
  el.focus()
  el.setSelectionRange(start + ins.length, start + ins.length)
  grow()
}
function onFieldKey(e: KeyboardEvent) {
  if (menuOpen.value && options.value.length) {
    const n = options.value.length
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      menuIndex.value = (menuIndex.value + (e.key === 'ArrowDown' ? 1 : -1) + n) % n
      return
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault()
      pick(options.value[menuIndex.value]!)
      return
    }
  }
  if (e.key === 'Escape') {
    if (menuOpen.value) closeMenu()
    else if (replyTo.value) replyTo.value = null
    return
  }
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    send()
  }
}
function send() {
  const t = text.value.trim()
  if (!t || !props.onSend) return
  const to = mentioned.value.map(a => a.id)
  if (replyMsg.value && !to.includes(replyMsg.value.from)) to.push(replyMsg.value.from)
  props.onSend({ text: t, to: to.length ? to : ['all'], ...(replyTo.value ? { replyTo: replyTo.value } : {}) })
  text.value = ''
  replyTo.value = null
  closeMenu()
  follow.value = true
  announce.value = 'Message sent'
  nextTick(grow)
}
function reply(m: StreamMessage) {
  replyTo.value = m.id
  fieldEl.value?.focus()
}

/* ---------- lifecycle ---------- */
let mq: MediaQueryList | undefined
let ro: ResizeObserver | undefined
const onMq = () => (reduce.value = !!mq?.matches)
onMounted(() => {
  mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  onMq()
  mq.addEventListener('change', onMq)
  toBottom(false)
  measureTabs()
  ro = new ResizeObserver(measureTabs)
  if (tabsEl.value) ro.observe(tabsEl.value)
})
onBeforeUnmount(() => {
  mq?.removeEventListener('change', onMq)
  ro?.disconnect()
  clearTimeout(flashTimer)
})

const streamLabel = computed(() => (props.task ? `${props.title} – ${props.task}` : props.title))
</script>

<template>
  <div class="ui-crsc @container relative w-full text-[13px] leading-5 text-(--crsc-fg)" :class="[reduce && 'crsc-reduce', fill && 'flex h-full min-h-0 flex-col']">
    <!-- Tabs -->
    <div class="crsc-top box-content flex h-7 items-center gap-3 pb-1">
      <div
        ref="tabsEl"
        role="toolbar"
        :aria-label="`Show messages of`"
        class="crsc-tabs -ml-2 flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto"
        :class="[tabFade.start && 'crsc-fade-start', tabFade.end && 'crsc-fade-end']"
        @scroll.passive="measureTabs"
      >
        <button
          v-for="(t, i) in tabs"
          :key="t ?? 'all'"
          :ref="el => { if (el) tabEls[i] = el as HTMLButtonElement }"
          type="button"
          class="crsc-tab flex h-7 shrink-0 items-center gap-[7px] rounded-[7px] px-2 text-[12.5px] leading-4 whitespace-nowrap"
          :class="focus === t ? 'crsc-tab-on text-(--crsc-fg)' : 'text-(--crsc-fg3) hover:text-(--crsc-fg)'"
          :aria-pressed="focus === t"
          :tabindex="i === tabIndex ? 0 : -1"
          @click="setFocus(focus === t ? null : t)"
          @keydown="onTabKey($event, i)"
        >
          <template v-if="t">
            <slot name="mark" :agent="t">
              <StreamMark :seed="t" :pattern="patternOf(t)" :full="t === 'you'" :color="colorOf(t)" />
            </slot>
          </template>
          {{ t ? nameOf(t) : 'Everyone' }}
        </button>
      </div>
      <span v-if="live" class="flex shrink-0 items-center gap-1.5 text-[12px] leading-4 text-(--crsc-fg3)">
        <span class="crsc-live size-1.5 rounded-full" aria-hidden="true" />
        Live
      </span>
    </div>

    <!-- Stream -->
    <div
      ref="streamEl"
      role="log"
      :aria-live="live ? 'polite' : 'off'"
      :aria-label="streamLabel"
      class="crsc-stream -mx-2 overflow-y-auto px-2"
      :class="[scrolled && 'crsc-scrolled', fill && 'min-h-0 flex-[1_1_auto]']"
      :style="fill || onSend ? { height: `${maxHeight - 20}px` } : { maxHeight: `${maxHeight - 20}px` }"
      @scroll.passive="onScroll"
      @keydown="onStreamKey"
    >
      <div class="crsc-list flex flex-col pt-[18px] pb-5">
        <div
          v-for="(m, i) in messages"
          :key="m.id"
          :ref="el => setRow(m.id, el)"
          data-row
          role="article"
          :aria-label="ariaOf(m)"
          :aria-current="picked === m.id || undefined"
          :tabindex="m.id === activeId ? 0 : -1"
          class="crsc-row -mx-2 flex gap-2.5 outline-none"
          :class="[faded(m) && 'crsc-faded', flash === m.id && 'crsc-flash', m.kind === 'spawn' ? 'h-[30px] items-center rounded-lg pr-2 pl-[34px]' : 'items-start rounded-[14px] px-2 py-1', m.from === 'you' && m.kind !== 'spawn' && 'justify-end']"
          @click="onRowClick(m, $event)"
        >
          <!-- Spawn: a quiet line -->
          <p v-if="m.kind === 'spawn'" class="text-[12px] leading-4 text-(--crsc-fg4)">
            {{ nameOf(m.from) }} started <span class="text-(--crsc-fg3)">{{ nameOf(m.to) }}</span>
          </p>

          <template v-else>
            <span v-if="m.from !== 'you'" class="flex h-[38px] w-4 shrink-0 items-center justify-center">
              <slot name="mark" :agent="m.from">
                <template v-if="byId.get(m.from)?.avatar">
                  <UIcon v-if="typeof byId.get(m.from)!.avatar === 'string' && (byId.get(m.from)!.avatar as string).startsWith('i-')" :name="byId.get(m.from)!.avatar as string" class="size-3.5" />
                  <img v-else-if="typeof byId.get(m.from)!.avatar === 'string'" :src="byId.get(m.from)!.avatar as string" alt="" class="size-3.5 rounded-[3px]">
                  <component :is="byId.get(m.from)!.avatar" v-else class="size-3.5" />
                </template>
                <StreamMark v-else :seed="m.from" :pattern="patternOf(m.from)" :color="colorOf(m.from)" :working="m.typing && !reduce" />
              </slot>
            </span>

            <div class="crsc-col flex min-w-0 flex-col gap-1.5" :class="m.from === 'you' && 'items-end'">
              <div class="crsc-bubble flex min-w-0 flex-col items-start gap-[7px] rounded-xl px-3 pt-2.5 pb-[11px]" :class="[m.from === 'you' && 'crsc-mine', picked === m.id && 'crsc-picked']">
                <!-- Head -->
                <div class="flex h-5 w-full items-center gap-1.5">
                  <span class="truncate font-medium text-(--crsc-fg)">{{ nameOf(m.from) }}</span>
                  <span v-if="needsYou(m)" class="crsc-wait shrink-0">Needs you</span>
                  <span v-else-if="m.kind === 'handoff'" class="crsc-tag shrink-0">Handoff</span>
                  <button
                    v-if="needsYou(m) && onSend"
                    type="button"
                    class="crsc-reply h-[18px] shrink-0 rounded-[5px] px-1.5 text-[11px] leading-[18px] font-medium text-(--crsc-fg2) hover:text-(--crsc-fg)"
                    :tabindex="m.id === activeId ? 0 : -1"
                    @click="reply(m)"
                  >
                    Reply
                  </button>
                  <span v-if="m.at && !m.typing" class="mt-0.5 ml-auto shrink-0 pl-3 text-[12px] leading-4 text-(--crsc-fg4) tabular-nums">{{ m.at }}</span>
                </div>

                <!-- Quote or recipient -->
                <button
                  v-if="showQuote(m, i)"
                  type="button"
                  class="crsc-quote block w-full rounded-lg pt-[5px] pr-2.5 pb-1.5 pl-2 text-left text-[12px] leading-[17px]"
                  :aria-label="`Answers ${nameOf(msgById.get(m.replyTo!)!.from)}: ${msgById.get(m.replyTo!)!.text}. Jump there`"
                  :tabindex="m.id === activeId ? 0 : -1"
                  @click="jump(m.replyTo!)"
                >
                  <span class="flex items-center gap-1.5 text-[11.5px] leading-4">
                    <span v-if="m.to === msgById.get(m.replyTo!)!.from" class="text-(--crsc-fg3)">to</span>
                    <StreamMark :seed="msgById.get(m.replyTo!)!.from" :pattern="patternOf(msgById.get(m.replyTo!)!.from)" :full="msgById.get(m.replyTo!)!.from === 'you'" :color="colorOf(msgById.get(m.replyTo!)!.from)" small />
                    <span class="font-medium text-(--crsc-fg2)">{{ nameOf(msgById.get(m.replyTo!)!.from) }}</span>
                  </span>
                  <span class="mt-px block truncate text-(--crsc-fg3)">{{ msgById.get(m.replyTo!)!.text }}</span>
                </button>
                <span v-else class="crsc-to inline-flex h-6 items-center gap-1.5 rounded-lg pr-2.5 pl-2 text-[11.5px] leading-4">
                  <span class="text-(--crsc-fg3)">to</span>
                  <span class="inline-flex items-center gap-1.5 font-medium text-(--crsc-fg2)" :class="m.to !== 'all' && 'ml-[7px]'">
                    <StreamMark v-if="m.to !== 'all'" :seed="m.to" :pattern="patternOf(m.to)" :full="m.to === 'you'" :color="colorOf(m.to)" small />
                    {{ nameOf(m.to) }}
                  </span>
                </span>

                <!-- Body -->
                <p v-if="m.typing" class="crsc-writing leading-5">Writing…</p>
                <!-- eslint-disable-next-line vue/singleline-html-element-content-newline -->
                <p v-else class="leading-5 text-(--crsc-fg2)" dir="auto"><template v-for="(p, k) in parts(m.text)" :key="k"><template v-if="p.logo"><span class="crsc-logo mr-1 inline-grid size-4 place-items-center rounded-[4px] align-[-1px]" aria-hidden="true"><UIcon v-if="typeof logos[p.logo] === 'string'" :name="logos[p.logo] as string" class="size-2.5" /><component :is="logos[p.logo]" v-else class="size-2.5" /></span>{{ p.text }}</template><template v-else>{{ p.text }}</template></template></p>

                <!-- Attachments -->
                <div v-if="m.attachments?.length && !m.typing" class="flex flex-wrap gap-1.5 pt-px">
                  <button
                    v-for="(a, k) in m.attachments"
                    :key="k"
                    type="button"
                    class="crsc-chip inline-flex h-6 max-w-full items-center gap-[5px] rounded-[7px] pr-2 pl-[7px] text-[12px] leading-[18px] text-(--crsc-fg2)"
                    :aria-label="`${a.label}, open preview`"
                    aria-haspopup="dialog"
                    :tabindex="m.id === activeId ? 0 : -1"
                    @click="openPreview(m, a, $event)"
                  >
                    <UIcon :name="ATTACH_ICON[attachmentKind(a)]" class="size-3 shrink-0 text-(--crsc-fg3)" />
                    <span class="truncate">{{ a.label }}</span>
                  </button>
                </div>
              </div>

              <!-- Details -->
              <Transition name="crsc-drop">
                <div v-if="picked === m.id && m.details" class="crsc-details w-full rounded-xl px-3 py-2.5 text-[12.5px] leading-[18px]">
                  <dl v-if="m.details.facts?.length" class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                    <template v-for="f in m.details.facts" :key="f.label">
                      <dt class="text-[10px] leading-4 font-medium tracking-[0.5px] text-dimmed uppercase">{{ f.label }}</dt>
                      <dd class="font-medium text-toned tabular-nums">{{ f.value }}</dd>
                    </template>
                  </dl>
                  <ul v-if="m.details.items?.length" class="flex flex-col gap-1" :class="m.details.facts?.length ? 'mt-2.5 border-t border-default pt-2.5' : ''">
                    <li v-for="it in m.details.items" :key="it" class="flex items-baseline gap-2 text-toned">
                      <span class="size-1 shrink-0 translate-y-[-2px] rounded-full bg-(--ui-border-accented)" aria-hidden="true" />
                      {{ it }}
                    </li>
                  </ul>
                </div>
              </Transition>
            </div>
          </template>
        </div>
      </div>
    </div>

    <!-- Composer -->
    <div v-if="onSend" class="crsc-composer relative mt-1.5 rounded-2xl px-2.5 pt-3 pb-2.5">
      <Transition name="crsc-pop">
        <div
          v-if="menuOpen && options.length"
          :id="`${uid}-menu`"
          role="listbox"
          aria-label="Agents"
          class="crsc-menu absolute bottom-full left-0 z-20 mb-1 w-max min-w-[220px] max-w-[calc(100%-16px)] rounded-xl p-1"
        >
          <div
            v-for="(a, k) in options"
            :id="`${uid}-opt-${k}`"
            :key="a.id"
            role="option"
            :aria-selected="k === menuIndex"
            class="flex h-[31px] cursor-pointer items-center gap-2.5 rounded-lg px-2.5"
            :class="k === menuIndex && 'bg-elevated'"
            @pointerenter="menuIndex = k"
            @mousedown.prevent
            @click="pick(a)"
          >
            <StreamMark :seed="a.id" :pattern="patternOf(a.id)" :color="colorOf(a.id)" />
            <span class="truncate text-highlighted">{{ a.name }}</span>
            <span v-if="a.model" class="ml-auto shrink-0 pl-3 text-[13px] text-dimmed">{{ a.model }}</span>
          </div>
        </div>
      </Transition>

      <textarea
        ref="fieldEl"
        v-model="text"
        rows="2"
        class="block h-10 w-full resize-none bg-transparent px-1 leading-5 text-(--crsc-fg) outline-none placeholder:text-(--crsc-fg4)"
        :placeholder="placeholder"
        :aria-label="placeholder"
        role="combobox"
        aria-autocomplete="list"
        :aria-expanded="menuOpen"
        :aria-controls="menuOpen ? `${uid}-menu` : undefined"
        :aria-activedescendant="menuOpen && options.length ? `${uid}-opt-${menuIndex}` : undefined"
        @input="onInput"
        @keydown="onFieldKey"
        @blur="closeMenu"
      />
      <div class="mt-2 flex h-7 items-center gap-2">
        <button
          type="button"
          class="crsc-at grid size-7 shrink-0 place-items-center rounded-full text-[14px] font-medium text-(--crsc-fg3) hover:text-(--crsc-fg)"
          aria-label="Name an agent"
          :aria-expanded="menuOpen"
          @mousedown.prevent
          @click="toggleMenu"
        >
          @
        </button>
        <span v-if="replyMsg" class="flex min-w-0 items-center gap-1.5 text-[12px] leading-4 text-muted">
          Reply to
          <StreamMark :seed="replyMsg.from" :pattern="patternOf(replyMsg.from)" :full="replyMsg.from === 'you'" :color="colorOf(replyMsg.from)" small />
          <span class="truncate text-toned">{{ nameOf(replyMsg.from) }}</span>
          <button type="button" class="grid size-5 place-items-center rounded-md text-dimmed hover:text-highlighted" aria-label="Drop the reply" @click="replyTo = null">
            <UIcon name="i-lucide-x" class="size-3.5" />
          </button>
        </span>
        <span v-else-if="mentioned.length" class="flex min-w-0 items-center gap-1.5 truncate text-[12px] leading-4 text-muted">
          to
          <template v-for="(a, k) in mentioned" :key="a.id">
            <StreamMark :seed="a.id" :pattern="patternOf(a.id)" :color="colorOf(a.id)" small />
            <span class="text-toned">{{ a.name }}{{ k < mentioned.length - 1 ? ',' : '' }}</span>
          </template>
        </span>
        <span v-else class="text-[12px] leading-4 text-(--crsc-fg3)">to everyone</span>
        <button
          type="button"
          class="crsc-send ml-auto grid size-7 shrink-0 place-items-center rounded-full"
          :class="text.trim() ? 'bg-inverted text-inverted' : 'crsc-send-off'"
          :disabled="!text.trim()"
          aria-label="Send"
          @click="send"
        >
          <UIcon name="i-hugeicons-arrow-up-02" class="size-4" />
        </button>
      </div>
      <span class="sr-only" aria-live="polite">{{ announce }}</span>
    </div>

    <!-- Preview -->
    <Transition name="crsc-pop">
      <div v-if="preview" class="crsc-scrim absolute inset-0 z-30 grid place-items-center p-4" @click.self="closePreview">
        <div
          ref="dialogEl"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="`${uid}-pv`"
          class="crsc-dialog flex max-h-full w-full max-w-[560px] flex-col overflow-hidden rounded-2xl"
          @keydown="onDialogKey"
        >
          <div class="flex items-center gap-3 border-b border-default py-3 pr-2 pl-3.5">
            <span class="grid size-7 shrink-0 place-items-center rounded-lg bg-elevated">
              <UIcon :name="ATTACH_ICON[attachmentKind(preview.a)]" class="size-3.5 text-muted" />
            </span>
            <div class="min-w-0 flex-1">
              <p :id="`${uid}-pv`" class="truncate text-highlighted">{{ preview.a.label }}</p>
              <p class="flex items-center gap-1.5 truncate text-[13px] text-muted">
                <StreamMark :seed="preview.m.from" :pattern="patternOf(preview.m.from)" :full="preview.m.from === 'you'" :color="colorOf(preview.m.from)" small />
                {{ previewMeta }}
              </p>
            </div>
            <button ref="closeEl" type="button" class="grid size-9 shrink-0 place-items-center rounded-xl text-muted hover:bg-elevated hover:text-highlighted" aria-label="Close preview" @click="closePreview">
              <UIcon name="i-lucide-x" class="size-4" />
            </button>
          </div>
          <div class="min-h-0 overflow-auto px-3.5 pt-2 pb-3" tabindex="0" aria-label="Preview content">
            <table v-if="isTable(preview.a.preview)" class="w-full text-left">
              <thead>
                <tr>
                  <th v-for="(h, k) in preview.a.preview[0]" :key="k" class="h-[34px] pr-4 text-[13px] font-normal text-muted">{{ h }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(r, k) in preview.a.preview.slice(1)" :key="k" class="border-t border-default">
                  <td v-for="(c, j) in r" :key="j" class="h-[34px] pr-4" :class="j === 0 ? 'font-medium text-highlighted' : 'text-toned'">{{ c }}</td>
                </tr>
              </tbody>
            </table>
            <ul v-else-if="Array.isArray(preview.a.preview)" class="flex flex-col pt-1">
              <li v-for="(l, k) in preview.a.preview" :key="k" class="flex h-[34px] items-center gap-2.5 border-default text-toned" :class="k > 0 && 'border-t'">
                <UIcon :name="ATTACH_ICON[attachmentKind(preview.a)]" class="size-3.5 shrink-0 text-dimmed" />
                <span class="truncate">{{ l }}</span>
              </li>
            </ul>
            <p v-else-if="preview.a.preview" class="pt-1 leading-6 whitespace-pre-wrap text-toned">{{ preview.a.preview }}</p>
            <p v-else class="py-6 text-center text-muted">No preview for this file</p>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style>
.ui-crsc {
  --crsc-fg: color-mix(in oklab, var(--ui-text-highlighted) 88%, transparent);
  --crsc-fg2: color-mix(in oklab, var(--ui-text-highlighted) 61%, transparent);
  --crsc-fg3: color-mix(in oklab, var(--ui-text-highlighted) 45%, transparent);
  --crsc-fg4: color-mix(in oklab, var(--ui-text-highlighted) 27%, transparent);
  --crsc-card: var(--ui-bg);
  --crsc-card-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --crsc-tint: color-mix(in oklab, var(--ui-text-highlighted) 3.5%, transparent);
  --crsc-mine: color-mix(in oklab, var(--ui-text-highlighted) 2.4%, transparent);
  --crsc-mine-line: color-mix(in oklab, var(--ui-text-highlighted) 5%, transparent);
  --crsc-tab: color-mix(in oklab, var(--ui-text-highlighted) 5%, transparent);
  --crsc-live: rgb(0 96 226 / 0.765);
  --crsc-wait-bg: rgb(255 156 0 / 0.16);
  --crsc-wait-fg: rgb(178 94 0);
}
.dark .ui-crsc, [data-theme='dark'] .ui-crsc {
  --crsc-fg: color-mix(in oklab, var(--ui-text-highlighted) 90%, transparent);
  --crsc-fg2: color-mix(in oklab, var(--ui-text-highlighted) 62%, transparent);
  --crsc-fg4: color-mix(in oklab, var(--ui-text-highlighted) 28%, transparent);
  --crsc-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --crsc-card-ring: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --crsc-tint: color-mix(in oklab, var(--ui-text-highlighted) 5%, transparent);
  --crsc-mine: color-mix(in oklab, var(--ui-text-highlighted) 5%, transparent);
  --crsc-mine-line: color-mix(in oklab, var(--ui-text-highlighted) 9%, transparent);
  --crsc-tab: color-mix(in oklab, var(--ui-text-highlighted) 7%, transparent);
  --crsc-live: rgb(79 176 254);
  --crsc-wait-bg: rgb(251 106 0 / 0.145);
  --crsc-wait-fg: rgb(255 179 92);
}
.crsc-tabs { scrollbar-width: none; }
.crsc-tabs::-webkit-scrollbar { display: none; }
.crsc-tabs.crsc-fade-end { mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent); }
.crsc-tabs.crsc-fade-start { mask-image: linear-gradient(to right, transparent, #000 28px); }
.crsc-tabs.crsc-fade-start.crsc-fade-end { mask-image: linear-gradient(to right, transparent, #000 28px, #000 calc(100% - 28px), transparent); }
.crsc-tab { transition: background-color 160ms, color 160ms; }
.crsc-tab-on { background: var(--crsc-tab); }
.crsc-tab:focus-visible, .crsc-row:focus-visible, .crsc-chip:focus-visible, .crsc-quote:focus-visible, .crsc-reply:focus-visible, .crsc-composer button:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.crsc-live { background: var(--crsc-live); animation: crsc-pulse 1.8s ease-in-out infinite; }
@keyframes crsc-pulse { 50% { opacity: 0.35; } }

.crsc-stream { scrollbar-width: none; }
.crsc-stream::-webkit-scrollbar { display: none; }
.crsc-stream.crsc-scrolled { mask-image: linear-gradient(to bottom, transparent, #000 36px); }
.crsc-row { transition: opacity 240ms ease; }
.crsc-row.crsc-faded { opacity: 0.4; }
.crsc-col { max-width: min(560px, 100%); }
@container (max-width: 560px) { .crsc-col { max-width: 100%; } }
.crsc-bubble {
  background: var(--crsc-card);
  box-shadow: var(--crsc-card-ring);
  cursor: pointer;
  transition: box-shadow 200ms, background-color 200ms;
}
.crsc-bubble.crsc-mine { background: var(--crsc-mine); box-shadow: inset 0 0 0 1px var(--crsc-mine-line); }
.crsc-bubble.crsc-picked { box-shadow: 0 0 0 1px var(--ui-border-accented), 0 4px 16px -8px rgb(0 0 0 / 0.12); }
.crsc-flash .crsc-bubble { animation: crsc-flash 1.4s ease-out; }
@keyframes crsc-flash {
  0%, 30% { box-shadow: 0 0 0 1px var(--crsc-live), 0 0 0 3px color-mix(in oklab, var(--crsc-live) 18%, transparent); }
}
.crsc-to, .crsc-quote, .crsc-chip { background: var(--crsc-tint); }
.crsc-mine .crsc-to, .crsc-mine .crsc-quote, .crsc-mine .crsc-chip { background: var(--crsc-card); }
.crsc-chip { transition: background-color 160ms; }
.crsc-chip:hover, .crsc-quote:hover { background: color-mix(in oklab, var(--ui-text-highlighted) 8%, transparent); }
.crsc-logo { background: var(--crsc-card); box-shadow: var(--crsc-card-ring); }
.crsc-tag, .crsc-wait {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
}
.crsc-tag { background: var(--crsc-tab); color: var(--crsc-fg2); }
.crsc-wait { background: var(--crsc-wait-bg); color: var(--crsc-wait-fg); }
.crsc-writing {
  background: linear-gradient(90deg, var(--crsc-fg3) 30%, var(--crsc-fg) 50%, var(--crsc-fg3) 70%) 0 0 / 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  width: fit-content;
  animation: crsc-shimmer 1.8s linear infinite;
}
@keyframes crsc-shimmer { from { background-position: 100% 0; } to { background-position: -150% 0; } }
.crsc-details { background: var(--crsc-card); box-shadow: var(--crsc-card-ring); }
.crsc-composer { background: var(--crsc-card); box-shadow: var(--crsc-card-ring); }
.crsc-at { transition: color 160ms; }
.crsc-send { transition: background-color 160ms, color 160ms; }
.crsc-send-off { background: var(--crsc-tab); color: var(--crsc-fg4); }
.crsc-menu, .crsc-dialog {
  background: var(--crsc-card);
  box-shadow: 0 0 0 0.5px var(--crsc-mine-line), 0 12px 32px -12px rgb(0 0 0 / 0.22);
}
.crsc-scrim { background: color-mix(in oklab, var(--ui-bg) 72%, transparent); }

.crsc-drop-enter-active, .crsc-drop-leave-active { transition: opacity 220ms ease, transform 260ms cubic-bezier(0.22, 1, 0.36, 1); }
.crsc-drop-enter-from, .crsc-drop-leave-to { opacity: 0; transform: translateY(-6px); }
.crsc-pop-enter-active, .crsc-pop-leave-active { transition: opacity 180ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1); }
.crsc-pop-enter-from, .crsc-pop-leave-to { opacity: 0; transform: translateY(4px); }
.crsc-scrim.crsc-pop-enter-from, .crsc-scrim.crsc-pop-leave-to { transform: none; }
.crsc-scrim.crsc-pop-enter-from .crsc-dialog { transform: translateY(6px); }
.crsc-dialog { transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1); }

@media (prefers-reduced-motion: reduce) {
  .ui-crsc *, .ui-crsc *::before { animation: none !important; transition: none !important; }
  .crsc-writing { color: var(--crsc-fg3); background: none; }
}
</style>
