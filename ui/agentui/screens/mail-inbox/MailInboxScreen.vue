<script lang="ts">
import type { ShellGroup, ShellNavItem, ShellUser } from '../app-shell/shell'
import type { Mail } from './data'

export interface MailInboxScreenProps {
  mail?: Mail[]
  workspace?: string
  user?: ShellUser
  /** The mailboxes in the switcher; the first is open */
  mailboxes?: string[]
  /** Gray rows */
  loading?: boolean
  /** No mail – inbox zero */
  empty?: boolean
}

export interface NewMail { to: string, subject: string, body: string }

const MARKS = {
  needs: [1, 0, 1, 0, 1, 0, 1, 1, 1],
  drafted: [1, 1, 1, 0, 1, 0, 1, 0, 1],
  updates: [0, 1, 0, 1, 1, 1, 1, 0, 1],
} as const

export const MAIL_NAV: ShellNavItem[] = [{ label: 'Mail agent', icon: 'i-hugeicons-mail-add-01' }]

function first(name: string) {
  return name.split(' ')[0]
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { vAutosize } from '../../../autosize'
import AppShell from '../app-shell/AppShell.vue'
import { initials, useWorkArea } from '../app-shell/shell'
import type { WorkAreaTab } from '../app-shell/shell'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Switch from '../../inputs/switch/Switch.vue'
import FilterMenu from '../../inputs/filter-menu/FilterMenu.vue'
import type { FilterValue } from '../../inputs/filter-menu/FilterMenu.vue'
import { DEFAULT_MAIL, GROUPS, LABELS, MAILBOXES, ago, tintOf } from './data'
import type { MailGroup, MailLabel, MailTint } from './data'

const props = withDefaults(defineProps<MailInboxScreenProps>(), {
  mail: () => DEFAULT_MAIL,
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
  mailboxes: () => MAILBOXES,
})
const emit = defineEmits<{
  navigate: [label: string]
  send: [mail: Mail, text: string]
  compose: [mail: NewMail]
}>()

// Working copy: reading, starring and archiving change it in place
const list = ref<Mail[]>([])
watch(() => props.mail, m => { list.value = m.map(x => ({ ...x })) }, { immediate: true })
const visible = computed(() => (props.empty ? [] : list.value))

const active = ref('Inbox')
const box = ref(props.mailboxes[0] ?? '')
const smart = ref(true)
const filter = ref<FilterValue>({})
const filterGroups = [
  { id: 'label', label: 'Label', options: (Object.keys(LABELS) as MailLabel[]).map(id => ({ id, label: LABELS[id].label })) },
  { id: 'status', label: 'Status', options: [{ id: 'unread', label: 'Unread' }, { id: 'attachment', label: 'Has attachment' }] },
]
const picked = computed(() => Object.values(filter.value).reduce((n, v) => n + v.length, 0))

const unreadCount = computed(() => visible.value.filter(m => m.unread).length)
const groups = computed<ShellGroup[]>(() => [
  {
    label: 'Mail',
    items: [
      { label: 'Inbox', icon: 'i-hugeicons-inbox', count: unreadCount.value || undefined },
      { label: 'Starred', icon: 'i-hugeicons-star' },
      { label: 'Drafts', icon: 'i-hugeicons-pencil-edit-02', count: visible.value.filter(m => m.group === 'drafted').length || undefined },
      { label: 'Sent', icon: 'i-hugeicons-sent' },
      { label: 'Archive', icon: 'i-hugeicons-library' },
    ],
  },
  { label: 'Labels', items: ['Customers', 'Billing', 'Product'].map(label => ({ label, icon: 'i-hugeicons-sale-tag-02' })) },
])

const shown = computed(() => {
  const labels = filter.value.label ?? []
  const status = filter.value.status ?? []
  return visible.value
    .filter(m => !labels.length || (m.label && labels.includes(m.label)))
    .filter(m => !status.includes('unread') || m.unread)
    .filter(m => !status.includes('attachment') || m.attachment)
    .slice()
    .sort((a, b) => a.minutes - b.minutes)
})

const folded = reactive<Record<MailGroup, boolean>>({ needs: false, drafted: false, updates: false })
type Line = { kind: 'group', id: MailGroup, label: string, count: number } | { kind: 'mail', mail: Mail }
const lines = computed<Line[]>(() => {
  if (!smart.value) return shown.value.map(mail => ({ kind: 'mail', mail }))
  const out: Line[] = []
  for (const g of GROUPS) {
    const rows = shown.value.filter(m => m.group === g.id)
    if (!rows.length) continue
    out.push({ kind: 'group', id: g.id, label: g.label, count: rows.length })
    if (!folded[g.id]) out.push(...rows.map(mail => ({ kind: 'mail' as const, mail })))
  }
  return out
})
const rows = computed(() => lines.value.flatMap(l => (l.kind === 'mail' ? [l.mail] : [])))

// Selection
const sel = ref<Set<string>>(new Set())
const allPicked = computed(() => rows.value.length > 0 && rows.value.every(m => sel.value.has(m.id)))
const somePicked = computed(() => !allPicked.value && rows.value.some(m => sel.value.has(m.id)))
function pick(id: string) {
  const next = new Set(sel.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  sel.value = next
}
function pickAll() {
  sel.value = allPicked.value ? new Set() : new Set(rows.value.map(m => m.id))
}
function bulk(action: 'archive' | 'read' | 'unread') {
  if (action === 'archive') remove([...sel.value])
  else for (const m of list.value) if (sel.value.has(m.id)) m.unread = action === 'unread'
  sel.value = new Set()
}

// Rows: one tab stop, arrows move
const focusId = ref<string>()
const rowEls = new Map<string, HTMLElement>()
const tabStop = computed(() => (focusId.value && rows.value.some(m => m.id === focusId.value) ? focusId.value : rows.value[0]?.id))
function moveTo(i: number) {
  const m = rows.value[Math.max(0, Math.min(rows.value.length - 1, i))]
  if (!m) return
  focusId.value = m.id
  rowEls.get(m.id)?.focus()
}
function onRowKey(e: KeyboardEvent, mail: Mail) {
  const i = rows.value.findIndex(m => m.id === mail.id)
  if (e.key === 'ArrowDown') moveTo(i + 1)
  else if (e.key === 'ArrowUp') moveTo(i - 1)
  else if (e.key === 'Home') moveTo(0)
  else if (e.key === 'End') moveTo(rows.value.length - 1)
  else if (e.key === 'Enter') openMail(mail)
  else if (e.key === ' ') pick(mail.id)
  else return
  e.preventDefault()
}

// The agent: a drafting reply turns ready after a moment
const busy = ref<Set<string>>(new Set())
const timers: ReturnType<typeof setTimeout>[] = []
function draftLater(id: string, ms: number, then?: () => void) {
  busy.value = new Set(busy.value).add(id)
  timers.push(setTimeout(() => {
    const next = new Set(busy.value)
    next.delete(id)
    busy.value = next
    then?.()
  }, ms))
}
onMounted(() => {
  for (const m of list.value) if (m.drafting) draftLater(m.id, 2600)
})
onBeforeUnmount(() => timers.forEach(clearTimeout))

// Work area: each open mail is a tab of its own
const tabs: WorkAreaTab[] = [{ id: 'none', title: 'Mail', icon: 'i-hugeicons-mail-01' }]
const wa = useWorkArea({ tabs, defaultTabs: [], newTab: false }, false)
watch(wa.panelOpen, open => {
  if (open && !wa.tabs.value.length) wa.show('none')
})
function addTab(id: string, title: string, icon: string, iconClass?: string) {
  if (!tabs.some(t => t.id === id)) tabs.push({ id, title, icon, iconClass })
  wa.show(id)
  const none = wa.tabs.value.find(t => t.id === 'none')
  if (none && id !== 'none') wa.close(none.key)
}
// Same hue as the sender's avatar, in both themes
const TAB_TINT: Record<MailTint, string> = { blue: 'text-[#0190fe]', teal: 'text-[#13b3a0]', purple: 'text-[#a651f0]', orange: 'text-[#f28a2e]' }
const byId = (id: string) => list.value.find(m => m.id === id)

const replies = reactive<Record<string, string>>({})
// Bumped when the agent fills a reply box, so it lands with a blur-in
const landed = reactive<Record<string, number>>({})
function fill(id: string, text: string) {
  replies[id] = text
  landed[id] = (landed[id] ?? 0) + 1
}
function openMail(mail: Mail) {
  focusId.value = mail.id
  mail.unread = false
  if (replies[mail.id] === undefined) replies[mail.id] = mail.drafting && busy.value.has(mail.id) ? '' : mail.draft ?? ''
  addTab(mail.id, mail.subject, 'i-hugeicons-mail-01', TAB_TINT[tintOf(mail)])
}
watch(busy, (now, before) => {
  for (const id of before) if (!now.has(id) && byId(id)?.draft && !replies[id]) fill(id, byId(id)!.draft!)
})
function closeTab(id: string) {
  const t = wa.tabs.value.find(x => x.id === id)
  if (t) wa.close(t.key)
}
function remove(ids: string[]) {
  list.value = list.value.filter(m => !ids.includes(m.id))
  ids.forEach(closeTab)
}
function draftReply(mail: Mail) {
  draftLater(mail.id, 1400, () => {
    fill(mail.id, `Hi ${first(mail.from)}, thanks for your mail – I'll look into this and get back to you today.`)
  })
}
function send(mail: Mail) {
  const text = (replies[mail.id] ?? '').trim()
  if (!text) return
  emit('send', mail, text)
  remove([mail.id])
}
function openFile(mail: Mail) {
  const f = mail.attachment
  if (!f) return
  if (!wa.artifact(f.name)) wa.setArtifact(f.name, { updated: `From ${mail.from}`, doc: { title: f.name, paragraphs: [mail.body] } })
  wa.open(f.name, mail.subject)
}

// New mail
const draft = reactive({ to: '', subject: '', body: '', ask: '', asking: false, writing: false, landed: 0 })
function newMail() {
  addTab('compose', 'New mail', 'i-hugeicons-pencil-edit-02')
}
function writeWithAi() {
  const ask = draft.ask.trim()
  if (!ask) return
  draft.asking = false
  draft.writing = true
  timers.push(setTimeout(() => {
    draft.writing = false
    draft.subject ||= ask.charAt(0).toUpperCase() + ask.slice(1)
    draft.body = `Hi,\n\n${ask.charAt(0).toUpperCase() + ask.slice(1)}. Let me know what works for you.\n\nBest,\n${first(props.user.name)}`
    draft.ask = ''
    draft.landed++
  }, 1200))
}
const canCompose = computed(() => draft.to.trim() && draft.body.trim())
function sendNew() {
  if (!canCompose.value) return
  emit('compose', { to: draft.to.trim(), subject: draft.subject.trim(), body: draft.body.trim() })
  Object.assign(draft, { to: '', subject: '', body: '' })
  closeTab('compose')
}
const askField = ref<HTMLInputElement>()
watch(() => draft.asking, on => on && nextTick(() => askField.value?.focus()))

const boxItems = computed(() => [props.mailboxes.map(b => ({
  label: b,
  icon: 'i-hugeicons-inbox',
  type: 'checkbox' as const,
  checked: b === box.value,
  onUpdateChecked: () => { box.value = b },
}))])

const agentDots = [1, 0, 1, 0, 1, 0, 1, 1, 1]
const live = computed(() => (sel.value.size ? `${sel.value.size} selected` : ''))
</script>

<template>
  <AppShell
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="MAIL_NAV"
    :groups="groups"
    :side-cards="false"
    :work-area="wa"
    panel-title="Mail"
    :panel-width="{ default: 400 }"
    @navigate="active = $event; emit('navigate', $event)"
  >
    <div class="mbx">
      <header class="mbx-head">
        <h1 class="mbx-path">
          <span class="text-(--as-muted)">Mail</span>
          <i aria-hidden="true">/</i>
          <span>Inbox</span>
        </h1>
      </header>

      <div class="mbx-tools">
        <UDropdownMenu :items="boxItems" :content="{ align: 'start', sideOffset: 6 }" :ui="{ content: 'as-vars min-w-52' }">
          <button type="button" class="mbx-box">
            <UIcon name="i-hugeicons-inbox" class="size-[15px] text-(--as-muted)" />
            <span dir="auto" class="truncate">{{ box }}</span>
            <UIcon name="i-hugeicons-arrow-down-01" class="size-[13px] text-(--as-muted)" />
          </button>
        </UDropdownMenu>
        <i class="mbx-sep" aria-hidden="true" />
        <span v-if="sel.size" class="mbx-tools-group">
          <span class="mbx-count">{{ sel.size }} selected</span>
          <button type="button" class="mbx-tool" @click="bulk('archive')"><UIcon name="i-hugeicons-library" class="size-[15px]" />Archive</button>
          <button type="button" class="mbx-tool" @click="bulk('read')"><UIcon name="i-hugeicons-mail-open-01" class="size-[15px]" />Mark as read</button>
          <button type="button" class="mbx-tool" @click="bulk('unread')"><UIcon name="i-hugeicons-mail-01" class="size-[15px]" />Mark as unread</button>
        </span>
        <UPopover v-else :content="{ align: 'start', sideOffset: 6 }" :ui="{ content: 'as-vars bg-transparent shadow-none ring-0 data-[state=open]:animate-[mbx-pop-in_220ms_cubic-bezier(0.22,1,0.36,1)] data-[state=closed]:animate-none' }">
          <button type="button" class="mbx-tool mbx-tool-label" :class="{ 'mbx-tool-on': picked }">
            <UIcon name="i-hugeicons-filter" class="size-[15px] text-(--as-muted)" />
            {{ picked ? `Filter · ${picked}` : 'Filter' }}
            <UIcon name="i-hugeicons-arrow-down-01" class="size-[13px] text-(--as-muted)" />
          </button>
          <template #content>
            <FilterMenu v-model="filter" :groups="filterGroups" title="Filter" :hints="false" />
          </template>
        </UPopover>
        <span class="sr-only" aria-live="polite">{{ live }}</span>

        <span class="mbx-tools-end">
          <span class="mbx-smart">
            <span class="mbx-mark mbx-agent" aria-hidden="true"><i v-for="(on, i) in agentDots" :key="i" :data-on="on || undefined" /></span>
            <Switch v-model="smart" size="sm" class="mbx-switch"><template #label><span class="mbx-smart-label">Smart inbox</span></template></Switch>
          </span>
          <button type="button" class="mbx-new" @click="newMail">
            <UIcon name="i-hugeicons-pencil-edit-02" class="size-3.5" />
            New mail
          </button>
        </span>
      </div>

      <div class="mbx-scroll">
        <table class="mbx-table" :aria-label="`Inbox of ${box}`">
          <colgroup>
            <col style="width: 40px">
            <col class="mbx-col-from">
            <col>
            <col style="width: 120px">
            <col style="width: 84px">
          </colgroup>
          <thead>
            <tr>
              <th class="mbx-check">
                <input
                  type="checkbox"
                  class="mbx-cb"
                  aria-label="Select all mail in view"
                  :checked="allPicked"
                  :indeterminate.prop="somePicked"
                  :disabled="loading || !rows.length"
                  @change="pickAll"
                >
              </th>
              <th>From</th>
              <th>Message</th>
              <th>Label</th>
              <th class="mbx-right">Received</th>
            </tr>
          </thead>

          <tbody v-if="loading" aria-hidden="true">
            <tr v-for="n in 9" :key="n" class="mbx-row">
              <td class="mbx-check"><Skeleton :width="16" :height="16" radius="4px" /></td>
              <td><span class="mbx-from"><Skeleton :width="28" :height="28" radius="50%" /><Skeleton :width="80 + (n * 13) % 40" :height="8" radius="4px" /></span></td>
              <td class="mbx-msg"><Skeleton :width="`${50 + (n * 17) % 40}%`" :height="8" radius="4px" /></td>
              <td><Skeleton :width="56" :height="8" radius="4px" /></td>
              <td class="mbx-right mbx-time"><Skeleton :width="24" :height="8" radius="4px" class="ml-auto" /></td>
            </tr>
          </tbody>

          <tbody v-else-if="!shown.length">
            <tr>
              <td colspan="5" class="mbx-empty">
                <EmptyState
                  bare
                  tall
                  icon="i-hugeicons-inbox"
                  :title="visible.length ? 'No mail matches' : 'Inbox zero'"
                  :text="visible.length ? 'Clear the filter to see all mail.' : 'Nothing waiting for you – the agent will sort new mail as it comes.'"
                >
                  <template v-if="visible.length" #action>
                    <button type="button" class="mbx-tool" @click="filter = {}">Clear filter</button>
                  </template>
                </EmptyState>
              </td>
            </tr>
          </tbody>

          <tbody v-else>
            <template v-for="line in lines" :key="line.kind === 'group' ? `g:${line.id}` : line.mail.id">
              <tr v-if="line.kind === 'group'" class="mbx-group" :data-group="line.id">
                <td colspan="5">
                  <button type="button" :aria-expanded="!folded[line.id]" @click="folded[line.id] = !folded[line.id]">
                    <UIcon name="i-hugeicons-arrow-down-01" class="mbx-chev" :data-open="!folded[line.id] || undefined" />
                    <span class="mbx-mark" :data-tone="line.id" aria-hidden="true"><i v-for="(on, i) in MARKS[line.id]" :key="i" :data-on="on || undefined" /></span>
                    <span class="mbx-group-name">{{ line.label }}</span>
                    <span class="mbx-group-count">{{ line.count }}</span>
                  </button>
                </td>
              </tr>
              <tr
                v-else
                :ref="el => { if (el) rowEls.set(line.mail.id, el as HTMLElement); else rowEls.delete(line.mail.id) }"
                class="mbx-row"
                :data-unread="line.mail.unread || undefined"
                :aria-selected="sel.has(line.mail.id)"
                :tabindex="tabStop === line.mail.id ? 0 : -1"
                @click="openMail(line.mail)"
                @focus="focusId = line.mail.id"
                @keydown="onRowKey($event, line.mail)"
              >
                <td class="mbx-check" @click.stop>
                  <input
                    type="checkbox"
                    class="mbx-cb"
                    tabindex="-1"
                    :aria-label="`Select mail from ${line.mail.from}`"
                    :checked="sel.has(line.mail.id)"
                    @change="pick(line.mail.id)"
                  >
                </td>
                <td>
                  <span class="mbx-from">
                    <span class="mbx-avatar" :data-tint="tintOf(line.mail)" aria-hidden="true">{{ initials(line.mail.from) }}</span>
                    <b dir="auto" :title="line.mail.from">{{ line.mail.from }}</b>
                    <i v-if="line.mail.unread" class="mbx-dot" role="img" aria-label="Unread" />
                  </span>
                </td>
                <td class="mbx-msg">
                  <span class="mbx-line">
                    <span v-if="line.mail.group === 'drafted' && line.mail.draft" class="mbx-draft" :data-busy="busy.has(line.mail.id) || undefined">
                      <span class="mbx-mark mbx-agent" aria-hidden="true"><i v-for="(on, i) in agentDots" :key="i" :data-on="on || undefined" /></span>
                      <span class="mbx-draft-text">{{ busy.has(line.mail.id) ? 'Drafting' : 'Draft ready' }}</span>
                    </span>
                    <b dir="auto">{{ line.mail.subject }}</b>
                    <span dir="auto" class="mbx-snippet">{{ line.mail.body }}</span>
                  </span>
                </td>
                <td>
                  <span class="mbx-meta">
                    <span v-if="line.mail.label" class="mbx-tag" :data-tone="LABELS[line.mail.label].tone">{{ LABELS[line.mail.label].label }}</span>
                    <span v-if="line.mail.attachment" class="mbx-clip">
                      <UIcon name="i-hugeicons-attachment-01" class="size-3.5" />
                      <span class="sr-only">Attachment: {{ line.mail.attachment.name }}</span>
                    </span>
                  </span>
                </td>
                <td class="mbx-right mbx-time">
                  <span class="mbx-when">
                    <svg v-if="line.mail.starred" class="mbx-starred" viewBox="0 0 24 24" width="13" height="13" aria-label="Starred" role="img"><path fill="currentColor" d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z" /></svg>
                    {{ ago(line.mail.minutes) }}
                  </span>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </div>

    <template #tab="{ tab }">
      <!-- New mail -->
      <div v-if="tab.id === 'compose'" class="mbx-compose" @keydown.meta.enter.prevent="sendNew" @keydown.ctrl.enter.prevent="sendNew">
        <div class="mbx-compose-card">
          <div class="mbx-compose-who">
            <span class="mbx-compose-k">From</span>
            <span class="mbx-reply-to"><span class="mbx-avatar mbx-avatar-xs" :data-tint="tintOf({ from: user.name })" aria-hidden="true">{{ initials(user.name).slice(0, 1) }}</span>{{ user.name }}</span>
            <span class="mbx-compose-k">To</span>
            <label class="mbx-compose-to">
              <UIcon name="i-hugeicons-user-add-01" class="size-3.5 shrink-0 text-(--as-muted)" />
              <input v-model="draft.to" type="email" placeholder="Add" aria-label="To">
            </label>
          </div>
          <label class="mbx-compose-subject">
            <span class="mbx-compose-k">Subject</span>
            <input v-model="draft.subject" placeholder="Subject" aria-label="Subject">
          </label>
          <textarea :key="draft.landed" v-model="draft.body" class="mbx-compose-body" :class="{ 'mbx-blur-in': draft.landed }" placeholder="Write your email…" aria-label="Message" />
          <div v-if="draft.asking" class="mbx-ask">
            <span class="mbx-mark mbx-agent" aria-hidden="true"><i v-for="(on, i) in agentDots" :key="i" :data-on="on || undefined" /></span>
            <input
              ref="askField"
              v-model="draft.ask"
              placeholder="What should the mail say?"
              aria-label="Draft with AI"
              @keydown.enter.prevent="writeWithAi"
              @keydown.esc.prevent="draft.asking = false"
            >
          </div>
          <div class="mbx-reply-foot">
            <button type="button" class="mbx-ibtn" aria-label="Attach a file"><UIcon name="i-hugeicons-attachment-01" class="size-[15px]" /></button>
            <button type="button" class="mbx-reply-draft" :data-busy="draft.writing || undefined" :aria-expanded="draft.asking" @click="draft.asking = !draft.asking">
              <span class="mbx-mark mbx-agent" aria-hidden="true"><i v-for="(on, i) in agentDots" :key="i" :data-on="on || undefined" /></span>
              <span class="mbx-draft-text">{{ draft.writing ? 'Writing' : 'Draft with AI' }}</span>
            </button>
            <button type="button" class="mbx-send ml-auto" aria-keyshortcuts="Meta+Enter" :disabled="!canCompose" @click="sendNew">
              <UIcon name="i-hugeicons-sent" class="size-3.5" />
              Send
            </button>
          </div>
        </div>
      </div>

      <!-- An open mail -->
      <template v-else-if="byId(tab.id)">
        <div v-for="mail in [byId(tab.id)!]" :key="mail.id" class="mbx-panel" role="region" :aria-label="mail.subject">
          <div class="mbx-panel-tools" role="toolbar" aria-label="Mail">
            <UTooltip text="Archive"><button type="button" class="mbx-ibtn" aria-label="Archive" @click="remove([mail.id])"><UIcon name="i-hugeicons-library" class="size-4" /></button></UTooltip>
            <UTooltip text="Delete"><button type="button" class="mbx-ibtn" aria-label="Delete" @click="remove([mail.id])"><UIcon name="i-hugeicons-delete-02" class="size-4" /></button></UTooltip>
            <UTooltip text="Mark as unread"><button type="button" class="mbx-ibtn" aria-label="Mark as unread" @click="mail.unread = true; closeTab(mail.id)"><UIcon name="i-hugeicons-mail-01" class="size-4" /></button></UTooltip>
            <UTooltip text="Snooze until tomorrow"><button type="button" class="mbx-ibtn" aria-label="Snooze until tomorrow" @click="remove([mail.id])"><UIcon name="i-hugeicons-clock-01" class="size-4" /></button></UTooltip>
            <span class="mbx-panel-sep" aria-hidden="true" />
            <UTooltip :text="mail.starred ? 'Unstar' : 'Star'"><button type="button" class="mbx-ibtn" :class="{ 'mbx-ibtn-star': mail.starred }" aria-label="Star" :aria-pressed="!!mail.starred" @click="mail.starred = !mail.starred"><UIcon name="i-hugeicons-star" class="size-4" /></button></UTooltip>
            <UTooltip text="Forward"><button type="button" class="mbx-ibtn" aria-label="Forward"><UIcon name="i-hugeicons-arrow-turn-forward" class="size-4" /></button></UTooltip>
          </div>

          <div class="mbx-panel-body">
            <h2 dir="auto">{{ mail.subject }}</h2>
            <div class="mbx-panel-chips">
              <span class="mbx-panel-group">
                <span class="mbx-mark" :data-tone="mail.group" aria-hidden="true"><i v-for="(on, i) in MARKS[mail.group]" :key="i" :data-on="on || undefined" /></span>
                {{ GROUPS.find(g => g.id === mail.group)?.label }}
              </span>
              <span v-if="mail.label" class="mbx-tag" :data-tone="LABELS[mail.label].tone">{{ LABELS[mail.label].label }}</span>
            </div>
            <ol class="mbx-convo" aria-label="Conversation">
              <li
                v-for="(m, i) in [...(mail.thread ?? []), { from: mail.from, email: mail.email, to: box, minutes: mail.minutes, body: mail.body }]"
                :key="i"
                class="mbx-msg-item"
                :data-you="m.from === 'You' || undefined"
              >
                <div class="mbx-msg-who">
                  <span class="mbx-avatar" :data-tint="m.from === 'You' ? undefined : tintOf(mail)" :data-you="m.from === 'You' || undefined" aria-hidden="true">{{ m.from === 'You' ? initials(user.name) : initials(m.from) }}</span>
                  <span class="mbx-msg-name">
                    <span class="flex min-w-0 items-baseline gap-1.5">
                      <b dir="auto">{{ m.from }}</b>
                      <small v-if="m.email" dir="auto" class="truncate">{{ m.email }}</small>
                    </span>
                    <small dir="auto" class="truncate">to {{ m.to }}</small>
                  </span>
                  <small class="mbx-msg-when">{{ ago(m.minutes) }}</small>
                </div>
                <p dir="auto" class="mbx-msg-text">{{ m.body }}</p>
                <button v-if="i === (mail.thread?.length ?? 0) && mail.attachment" type="button" class="mbx-file" @click="openFile(mail)">
                  <span class="mbx-file-icon"><UIcon name="i-hugeicons-pdf-01" class="size-4" /></span>
                  <span class="mbx-file-name">
                    <b dir="auto">{{ mail.attachment.name }}</b>
                    <small>{{ mail.attachment.meta }}</small>
                  </span>
                </button>
              </li>
            </ol>
          </div>

          <div class="mbx-reply">
            <section v-if="mail.why || mail.summary" class="mbx-agent-note" :data-tone="mail.why ? 'red' : 'gray'">
              <header>
                <span class="mbx-mark" :data-tone="mail.group" aria-hidden="true"><i v-for="(on, i) in MARKS[mail.group]" :key="i" :data-on="on || undefined" /></span>
                <b>{{ mail.why ? 'Why it needs you' : 'Summary' }}</b>
              </header>
              <p dir="auto">{{ mail.why ?? mail.summary }}</p>
            </section>
            <div class="mbx-reply-card" @keydown.meta.enter.prevent="send(mail)" @keydown.ctrl.enter.prevent="send(mail)">
              <div class="mbx-reply-head">
                <UIcon name="i-hugeicons-mail-reply-01" class="size-3.5" />
                <span class="mbx-reply-to">
                  <span class="mbx-avatar mbx-avatar-xs" :data-tint="tintOf(mail)" aria-hidden="true">{{ initials(mail.from) }}</span>
                  <span dir="auto">{{ mail.from }}</span>
                </span>
                <span v-if="mail.draft || busy.has(mail.id)" class="mbx-drafted" :data-busy="busy.has(mail.id) || undefined">
                  <span class="mbx-mark mbx-agent" aria-hidden="true"><i v-for="(on, i) in agentDots" :key="i" :data-on="on || undefined" /></span>
                  <span class="mbx-draft-text">{{ busy.has(mail.id) ? 'Drafting' : 'Drafted by agent' }}</span>
                </span>
              </div>
              <textarea
                :key="landed[mail.id] ?? 0"
                v-model="replies[mail.id]"
                v-autosize
                dir="auto"
                class="mbx-reply-box"
                :class="{ 'mbx-blur-in': landed[mail.id] || mail.draft }"
                :placeholder="`Reply to ${mail.from}…`"
                :aria-label="`Reply to ${mail.from}`"
                :rows="replies[mail.id] ? 4 : 3"
              />
              <div class="mbx-reply-foot">
                <button type="button" class="mbx-ibtn" aria-label="Attach a file"><UIcon name="i-hugeicons-attachment-01" class="size-[15px]" /></button>
                <button v-if="!mail.draft && !replies[mail.id]" type="button" class="mbx-reply-draft" :data-busy="busy.has(mail.id) || undefined" :disabled="busy.has(mail.id)" @click="draftReply(mail)">
                  <span class="mbx-mark mbx-agent" aria-hidden="true"><i v-for="(on, i) in agentDots" :key="i" :data-on="on || undefined" /></span>
                  <span class="mbx-draft-text">{{ busy.has(mail.id) ? 'Drafting' : 'Draft reply' }}</span>
                </button>
                <button type="button" class="mbx-send ml-auto" aria-keyshortcuts="Meta+Enter" :disabled="!replies[mail.id]?.trim()" @click="send(mail)">
                  Send
                  <UIcon name="i-hugeicons-sent" class="size-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <EmptyState v-else bare tall icon="i-hugeicons-mail-01" title="No mail open" text="Pick a mail in the list to read it here." />
    </template>
  </AppShell>
</template>

<style>
.mbx { display: flex; flex-direction: column; height: 100%; min-height: 0; font-size: 13px; color: var(--as-text); container: mbx / inline-size; }
.mbx-head { display: flex; align-items: center; gap: 12px; height: 48px; flex-shrink: 0; padding: 0 56px 0 20px; }
.mbx-path { display: flex; gap: 6px; font-size: 13px; line-height: 20px; font-weight: 500; color: var(--as-ink); }
.mbx-path i { font-style: normal; color: var(--as-faint); }

.mbx-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 12px; padding: 4px 20px 12px; flex-shrink: 0; }
.mbx-box { display: inline-flex; align-items: center; gap: 8px; height: 32px; max-width: 220px; padding: 0 10px; border-radius: 7px; background: var(--as-card); box-shadow: var(--as-shadow-card); font-weight: 500; color: var(--as-strong); }
.mbx-sep { width: 1px; height: 20px; background: var(--as-line-strong); }
.mbx-tools-group { display: inline-flex; align-items: center; gap: 8px; }
.mbx-count { padding: 0 4px; font-weight: 500; color: var(--as-ink); }
.mbx-tool { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 10px; border-radius: 6px; background: var(--as-chip); font-weight: 500; color: var(--as-ink); }
.mbx-tool:hover, .mbx-tool-on { background: var(--as-chip-hover); }
.mbx-tool-label { color: var(--as-text); transition: color 0.14s; }
.mbx-tool-label[aria-expanded='true'] { color: var(--as-ink); }
@keyframes mbx-pop-in { from { opacity: 0; transform: scale(0.96) translateY(-4px); } }
.mbx-tools-end { display: inline-flex; align-items: center; gap: 14px; margin-left: auto; }
.mbx-smart { display: inline-flex; align-items: center; gap: 7px; font-weight: 500; color: var(--as-ink); }
.mbx-smart .swc.mbx-switch { --swc-on: #ee3e9e; --swc-on-hover: #e02c8f; }
.mbx-switch .swc-row { flex-direction: row-reverse; gap: 7px; }
.mbx-switch .swc-label { font-size: 13px; font-weight: 500; color: var(--as-ink); }
.mbx-new { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px 0 10px; border-radius: 7px; background: var(--as-strong); color: var(--as-main); font-weight: 500; }
.mbx-new { transition: opacity 0.14s; }
.mbx-new:hover { opacity: 0.88; }

.mbx-scroll { flex: 1; min-height: 0; overflow: auto; padding: 0 20px 20px; }
.mbx-table { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; }
.mbx-col-from { width: 200px; }
.mbx-table th { position: sticky; top: 0; z-index: 1; height: 36px; padding: 0 12px; background: var(--as-tray); font-size: 12px; font-weight: 500; text-align: left; color: var(--as-muted); }
.mbx-table th:first-child { border-radius: 8px 0 0 8px; }
.mbx-table th:last-child { border-radius: 0 8px 8px 0; }
.mbx-table td { padding: 0 12px; border-bottom: 1px solid var(--as-line); color: var(--as-ink); }
.mbx-table .mbx-check { width: 40px; padding: 0 0 0 12px; }
.mbx-right { text-align: right !important; }

.mbx-cb { appearance: none; display: grid; place-items: center; width: 16px; height: 16px; margin: 0; border-radius: 4px; background: var(--as-card); box-shadow: inset 0 0 0 1px var(--as-line-strong); cursor: pointer; transition: background-color 0.12s, box-shadow 0.12s; }
.mbx-cb:checked, .mbx-cb:indeterminate { background: var(--as-strong); box-shadow: none; }
.mbx-cb:checked::after { content: ''; width: 9px; height: 5px; margin-top: -2px; border: solid var(--as-main); border-width: 0 0 1.6px 1.6px; transform: rotate(-45deg); }
.mbx-cb:indeterminate::after { content: ''; width: 8px; height: 1.6px; border-radius: 1px; background: var(--as-main); }
.mbx-cb:focus-visible { outline: 2px solid var(--as-focus); outline-offset: 1px; }

.mbx-group td { height: 48px; padding: 0 4px; }
.mbx-group button { display: inline-flex; align-items: center; gap: 10px; height: 30px; padding: 0 8px; border-radius: 7px; }
.mbx-group button:hover { background: var(--as-hover); }
.mbx-chev { width: 13px; height: 13px; color: var(--as-muted); transform: rotate(-90deg); transition: transform 0.18s cubic-bezier(0.2, 0, 0, 1); }
.mbx-chev[data-open] { transform: none; }
.mbx-group-name { font-size: 12px; font-weight: 500; letter-spacing: 0.02em; color: var(--as-muted); }
.mbx-group-count { display: grid; place-items: center; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 5px; background: var(--as-chip); font-size: 12px; font-weight: 500; color: var(--as-ink); }

.mbx-mark { display: grid; grid-template-columns: repeat(3, 3px); gap: 1.5px; place-content: center; width: 16px; height: 16px; flex-shrink: 0; --mbx-dot: var(--as-muted); }
.mbx-mark i { width: 3px; height: 3px; border-radius: 0.75px; background: var(--mbx-dot); opacity: 0.18; }
.mbx-mark i[data-on] { opacity: 0.9; }
.mbx-mark[data-tone='needs'] { --mbx-dot: #e5484d; }
.mbx-mark[data-tone='drafted'] { --mbx-dot: #0070d6; }
.mbx-agent { --mbx-dot: #ee3e9e; }
.mbx-agent i { opacity: 0; }
.mbx-agent i[data-on] { opacity: 1; }

.mbx-row { position: relative; z-index: 0; height: 52px; cursor: default; outline: none; }
.mbx-row td { height: 52px; }
/* One inset pill behind the whole row, from its first cell */
.mbx-row > td:first-child::before { content: ''; position: absolute; inset: 3px -8px; z-index: -1; border-radius: 10px; background: var(--as-hover); opacity: 0; transition: opacity 0.14s; pointer-events: none; }
.mbx-row:hover > td:first-child::before { opacity: 1; }
.mbx-row[aria-selected='true'] > td:first-child::before { background: rgb(0 112 214 / 0.07); opacity: 1; }
.mbx-row:focus-visible td { box-shadow: inset 0 2px 0 var(--as-focus), inset 0 -2px 0 var(--as-focus); }
.mbx-row:focus-visible td:first-child { box-shadow: inset 2px 2px 0 var(--as-focus), inset 0 -2px 0 var(--as-focus); }
.mbx-row:focus-visible td:last-child { box-shadow: inset -2px 2px 0 var(--as-focus), inset 0 -2px 0 var(--as-focus); }
.mbx-from { display: flex; align-items: center; gap: 10px; min-width: 0; }
.mbx-from b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 400; color: var(--as-ink); }
.mbx-row[data-unread] .mbx-from b, .mbx-row[data-unread] .mbx-line b { font-weight: 600; color: var(--as-strong); }
.mbx-dot { width: 6px; height: 6px; flex-shrink: 0; border-radius: 50%; background: #0070d6; }
.mbx-line { display: flex; align-items: center; gap: 8px; min-width: 0; white-space: nowrap; }
.mbx-line b { overflow: hidden; text-overflow: ellipsis; flex-shrink: 1; min-width: 0; max-width: 100%; font-weight: 400; color: var(--as-ink); }
.mbx-snippet { overflow: hidden; text-overflow: ellipsis; flex: 1 1 0; min-width: 0; color: var(--as-muted); }
.mbx-meta { display: flex; align-items: center; gap: 8px; }
.mbx-clip { display: grid; color: var(--as-muted); }
.mbx-time { font-size: 12px; font-weight: 500; white-space: nowrap; }
.mbx-time .mbx-when { display: inline-flex; align-items: center; gap: 6px; color: var(--as-strong); }
.mbx-starred { color: #e5a000; }
.mbx-empty { padding: 48px 0 !important; border-bottom: 0 !important; }

.mbx-avatar { display: grid; place-items: center; width: 28px; height: 28px; flex-shrink: 0; border-radius: 50%; font-size: 11px; font-weight: 600; letter-spacing: 0.01em; --mbx-c: #0190fe; color: color-mix(in srgb, var(--mbx-c) 80%, #000); background: color-mix(in srgb, var(--mbx-c) 13%, var(--as-main)); }
.mbx-avatar-xs { width: 18px; height: 18px; font-size: 8px; }
.mbx-avatar[data-tint='teal'] { --mbx-c: #13b3a0; }
.mbx-avatar[data-tint='purple'] { --mbx-c: #a651f0; }
.mbx-avatar[data-tint='orange'] { --mbx-c: #f28a2e; }
.mbx-avatar[data-you] { background: var(--as-strong); color: var(--as-main); }

.mbx-tag { display: inline-flex; align-items: center; height: 22px; padding: 1px 8px 0; border-radius: 5px; font-size: 12px; font-weight: 500; line-height: 16px; white-space: nowrap; --mbx-c: #0190fe; color: color-mix(in srgb, var(--mbx-c) 82%, #000); background: color-mix(in srgb, var(--mbx-c) 10%, transparent); }
.mbx-tag[data-tone='green'] { --mbx-c: #13b3a0; }
.mbx-tag[data-tone='pink'] { --mbx-c: #ee3e9e; }
.mbx-tag[data-tone='orange'] { --mbx-c: #f28a2e; }
.mbx-tag[data-tone='purple'] { --mbx-c: #a651f0; }
.mbx-tag[data-tone='cyan'] { --mbx-c: #14b3f0; }

.mbx-draft { display: inline-flex; align-items: center; gap: 4px; height: 22px; flex-shrink: 0; padding: 0 7px 0 4px; border-radius: 5px; background: color-mix(in srgb, #0070d6 8%, transparent); font-size: 12px; font-weight: 500; color: #0070d6; }
.mbx-draft .mbx-agent, .mbx-drafted .mbx-agent, .mbx-reply-draft .mbx-agent { --mbx-dot: rgb(0 96 226 / 0.78); }
.mbx-draft[data-busy] { padding-right: 2px; background: transparent; color: var(--as-muted); }
[data-busy] .mbx-draft-text { background: linear-gradient(90deg, var(--as-muted) 30%, var(--as-strong) 50%, var(--as-muted) 70%) 0 0 / 200% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: mbx-shimmer 1.6s linear infinite; }
/* The twinkle runs diagonally across the lit dots */
[data-busy] .mbx-agent i[data-on] { animation: mbx-twinkle 1.2s ease-in-out infinite; }
[data-busy] .mbx-agent i:is(:nth-child(2), :nth-child(4)) { animation-delay: 0.12s; }
[data-busy] .mbx-agent i:is(:nth-child(3), :nth-child(5), :nth-child(7)) { animation-delay: 0.24s; }
[data-busy] .mbx-agent i:is(:nth-child(6), :nth-child(8)) { animation-delay: 0.36s; }
[data-busy] .mbx-agent i:nth-child(9) { animation-delay: 0.48s; }
@keyframes mbx-shimmer { from { background-position: 100% 0; } to { background-position: -120% 0; } }
@keyframes mbx-twinkle { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }

/* Work area */
[role='tabpanel']:has(> .mbx-panel), [role='tabpanel']:has(> .mbx-compose) { display: flex; flex-direction: column; }
.mbx-panel { display: flex; flex: 1; flex-direction: column; margin: -2px 0 0; font-size: 13px; }
.mbx-panel-tools { display: flex; align-items: center; gap: 2px; padding: 0 5px 10px; border-bottom: 1px solid var(--as-line); }
.mbx-panel-sep { width: 1px; height: 16px; margin: 0 4px; background: var(--as-line); }
.mbx-ibtn { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 7px; color: var(--as-muted); }
.mbx-reply-foot .mbx-ibtn { width: 28px; height: 28px; }
.mbx-ibtn:hover { background: var(--as-hover); color: var(--as-ink); }
.mbx-ibtn-star { color: #e5a000; }
.mbx-ibtn-star:hover { color: #e5a000; }
.mbx-panel-body { padding: 18px 12px 24px; }
.mbx-panel-body h2 { margin-top: 20px; font-size: 17px; font-weight: 600; line-height: 24px; letter-spacing: -0.01em; color: var(--as-strong); }
.mbx-panel-chips { display: flex; align-items: center; gap: 10px; margin-top: 8px; }
.mbx-panel-group { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--as-muted); }
.mbx-convo { display: flex; flex-direction: column; gap: 14px; margin-top: 20px; }
.mbx-msg-item { padding: 4px 0; margin-right: 52px; }
.mbx-msg-item[data-you] { margin: 0 0 0 52px; padding: 14px; border-radius: 10px; background: var(--as-tray); }
.mbx-msg-who { display: flex; align-items: flex-start; gap: 10px; }
.mbx-msg-who .mbx-avatar { margin-top: 4px; font-size: 10px; }
.mbx-msg-name { display: grid; flex: 1; min-width: 0; }
.mbx-msg-name b { font-weight: 500; line-height: 18px; white-space: nowrap; color: var(--as-strong); }
.mbx-msg-name small, .mbx-msg-when { font-size: 12px; line-height: 17px; color: var(--as-muted); }
.mbx-msg-when { margin-top: 1px; }
.mbx-msg-text { margin-top: 10px; line-height: 20px; color: var(--as-ink); white-space: pre-line; }
.mbx-file { display: inline-flex; align-items: center; gap: 10px; margin-top: 12px; padding: 7px 14px 7px 7px; border-radius: 10px; background: var(--as-card); box-shadow: var(--as-shadow-card); text-align: left; }
.mbx-file:hover { background: var(--as-hover); }
.mbx-file-icon { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 7px; color: #e5484d; background: color-mix(in srgb, #e5484d 10%, transparent); }
.mbx-file-name { display: grid; }
.mbx-file-name b { font-size: 12px; font-weight: 500; line-height: 17px; color: var(--as-strong); }
.mbx-file-name small { font-size: 11px; line-height: 15px; color: var(--as-muted); }

.mbx-reply { position: sticky; bottom: -14px; display: flex; flex-direction: column; gap: 10px; margin: auto -14px -14px; padding: 0 14px 14px; background: var(--as-card); }
.mbx-agent-note { padding: 9px 12px 10px; border-radius: 10px; color: color-mix(in srgb, #e5484d 80%, var(--as-strong)); background: color-mix(in srgb, #e5484d 12%, var(--as-main)); }
.mbx-agent-note[data-tone='gray'] { color: var(--as-ink); background: var(--as-tray); }
.mbx-agent-note header { display: flex; align-items: center; gap: 6px; font-size: 12px; line-height: 16px; }
.mbx-agent-note b { font-weight: 600; }
.mbx-agent-note p { margin-top: 4px; line-height: 19px; }
.mbx-reply-card, .mbx-compose-card { display: flex; flex-direction: column; border-radius: 10px; background: color-mix(in oklab, var(--as-card), var(--as-strong) 3%); box-shadow: 0 0 0 0.5px var(--as-line-strong); }
.mbx-reply-head { display: flex; align-items: center; gap: 8px; padding: 10px 12px 0; font-size: 12px; color: var(--as-muted); }
.mbx-reply-to { display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 8px 0 3px; border-radius: 999px; background: var(--as-chip); font-size: 13px; font-weight: 500; color: var(--as-ink); }
.mbx-drafted { display: inline-flex; align-items: center; gap: 4px; margin-left: auto; font-weight: 500; color: #0070d6; }
.mbx-drafted[data-busy] { color: var(--as-muted); }
.mbx-reply-box, .mbx-compose-body { width: 100%; padding: 10px 12px 4px; resize: none; background: transparent; line-height: 20px; color: var(--as-ink); outline: none; }
.mbx-reply-box { field-sizing: content; min-height: 74px; max-height: 220px; }
.mbx-reply-box::placeholder, .mbx-compose-body::placeholder, .mbx-compose-card input::placeholder { color: var(--as-faint); }
.mbx-blur-in { animation: mbx-blur-in 0.42s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
@keyframes mbx-blur-in { from { filter: blur(3px); opacity: 0; transform: translateY(3px); } }
.mbx-reply-foot { display: flex; align-items: center; gap: 4px; padding: 6px 8px 8px; }
.mbx-reply-draft { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px 0 7px; border-radius: 7px; font-size: 12px; font-weight: 500; color: var(--as-ink); }
.mbx-reply-draft:hover { background: var(--as-hover); }
.mbx-send { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px 0 12px; border-radius: 7px; background: var(--as-strong); font-size: 12px; font-weight: 500; color: var(--as-main); }
.mbx-send:disabled { opacity: 0.35; }

.mbx-compose { display: flex; flex: 1; flex-direction: column; }
.mbx-compose-card { flex: 1; }
.mbx-compose-who { display: grid; grid-template-columns: 54px 1fr; align-items: center; row-gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--as-line); }
.mbx-compose-who .mbx-reply-to { justify-self: start; }
.mbx-compose-k { color: var(--as-muted); }
.mbx-compose-to { display: flex; align-items: center; gap: 6px; padding-left: 6px; }
.mbx-compose-card input { min-width: 0; flex: 1; background: transparent; color: var(--as-ink); outline: none; }
.mbx-compose-subject { display: flex; gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--as-line); }
.mbx-compose-body { flex: 1; padding: 12px 16px; }
.mbx-ask { display: flex; align-items: center; gap: 8px; margin: 0 8px; padding: 0 10px; height: 34px; border-radius: 8px; background: var(--as-field, var(--as-card)); box-shadow: var(--as-shadow-field); }

:where(.dark, [data-theme='dark']) .mbx-avatar { color: var(--mbx-c); background: color-mix(in srgb, var(--mbx-c) 20%, transparent); }
:where(.dark, [data-theme='dark']) .mbx-avatar[data-you] { background: var(--as-strong); color: var(--as-main); }
:where(.dark, [data-theme='dark']) .mbx-tag { color: var(--mbx-c); background: color-mix(in srgb, var(--mbx-c) 16%, transparent); }
:where(.dark, [data-theme='dark']) .mbx-draft .mbx-agent, :where(.dark, [data-theme='dark']) .mbx-drafted .mbx-agent, :where(.dark, [data-theme='dark']) .mbx-reply-draft .mbx-agent { --mbx-dot: rgb(77 141 255 / 0.85); }
:where(.dark, [data-theme='dark']) .mbx-agent-note[data-tone='red'] { color: #ea6c71; background: #311b1e; }

.as-root[data-narrow] .mbx-head { padding-left: 52px; }

/* Phone list: two-line rows without the header and label columns */
@container mbx (max-width: 622px) {
  .mbx-tools { padding-inline: 16px; }
  .mbx-smart { gap: 0; }
  .mbx-smart-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .mbx-sep { display: none; }
  .mbx-scroll { padding-inline: 16px; }
  .mbx-table, .mbx-table tbody { display: block; }
  .mbx-table colgroup, .mbx-table thead { display: none; }
  .mbx-group { display: block; }
  .mbx-group td { display: flex; align-items: center; height: 44px; padding: 0; }
  .mbx-row { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; row-gap: 2px; height: auto; padding: 10px 0; border-bottom: 1px solid var(--as-line); }
  .mbx-row td { height: auto; padding: 0; border-bottom: 0; }
  .mbx-row td:nth-child(4) { display: none; }
  .mbx-table .mbx-row .mbx-check { display: flex; align-items: center; width: auto; padding: 0; }
  .mbx-row .mbx-time { display: flex; align-items: center; padding-left: 8px; }
  .mbx-row .mbx-msg { grid-column: 2 / -1; grid-row: 2; padding-left: 38px; }
  .mbx-row:focus-visible td, .mbx-row:focus-visible td:first-child, .mbx-row:focus-visible td:last-child { box-shadow: none; }
  .mbx-row:focus-visible { box-shadow: inset 0 0 0 2px var(--as-focus); border-radius: 10px; }
  .mbx-empty { display: block; }
}
/* Phone widths: the shell sets data-tight at 600px and below */
.as-root[data-tight] .mbx-path { font-size: 14px; }

@media (prefers-reduced-motion: reduce) {
  .mbx-chev, .mbx-row > td:first-child::before, .mbx-cb { transition: none; }
  [data-busy] .mbx-draft-text, [data-busy] .mbx-agent i, .mbx-blur-in { animation: none; }
  [data-busy] .mbx-draft-text { color: var(--as-muted); }
}
</style>
