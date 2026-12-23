<script lang="ts">
export type MemberRole = 'Admin' | 'Member' | 'Viewer'
export type MemberPlan = 'Free' | 'Pro' | 'Business'

export interface Member {
  id: string
  name?: string
  email: string
  role: MemberRole
  plan: MemberPlan
  /** Share of this month's usage, 0–1 */
  usage: number
  /** Invited, hasn't joined yet */
  invited?: boolean
}

export interface Team {
  id: string
  name: string
  /** Member ids */
  members: string[]
}

export const SAMPLE_MEMBERS: Member[] = [
  { id: 'alex', name: 'Alex Morgan', email: 'alex@acme.com', role: 'Admin', plan: 'Business', usage: 0.68 },
  { id: 'jonas', name: 'Jonas Weber', email: 'jonas@acme.com', role: 'Admin', plan: 'Business', usage: 0.42 },
  { id: 'mara', name: 'Mara Klein', email: 'mara@acme.com', role: 'Member', plan: 'Pro', usage: 0.81 },
  { id: 'lea', name: 'Lea Braun', email: 'lea@acme.com', role: 'Member', plan: 'Pro', usage: 0.23 },
  { id: 'tom', name: 'Tom Fischer', email: 'tom@acme.com', role: 'Viewer', plan: 'Free', usage: 0.05 },
  { id: 'sam', email: 'sam@acme.com', role: 'Member', plan: 'Pro', usage: 0, invited: true },
]

export const SAMPLE_TEAMS: Team[] = [
  { id: 'product', name: 'Product', members: ['alex', 'jonas', 'mara'] },
  { id: 'marketing', name: 'Marketing', members: ['lea', 'tom'] },
  { id: 'engineering', name: 'Engineering', members: ['jonas', 'mara'] },
]

const ROLES: { value: MemberRole, icon: string, note: string }[] = [
  { value: 'Admin', icon: 'i-hugeicons-shield-01', note: 'Invites, removes and bills' },
  { value: 'Member', icon: 'i-hugeicons-user', note: 'Chats, agents and files' },
  { value: 'Viewer', icon: 'i-hugeicons-view', note: 'Reads, can’t change things' },
]
const PLANS: MemberPlan[] = ['Free', 'Pro', 'Business']
const SEATS = 10
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const nameOf = (m: Member) => m.name ?? m.email
const initials = (m: Member) => (m.name ?? m.email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('')
// One of eight soft hues per person, steady across renders
function hue(key: string) {
  let h = 7
  for (const c of key) h = (h * 31 + c.codePointAt(0)!) >>> 0
  return [258, 152, 140, 200, 300, 28, 340, 220][h % 8]
}
</script>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import Button from '../../buttons/button/Button.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Checkbox from '../../inputs/checkbox/Checkbox.vue'
import TextField from '../../inputs/text-field/TextField.vue'
import DropdownMenu from '../../navigation/dropdown-menu/DropdownMenu.vue'
import type { DropdownMenuItem } from '../../navigation/dropdown-menu/menu'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
import SettingsLayout from '../settings-profile/SettingsLayout.vue'
import { announce, copyText, type SettingsUser } from '../settings-profile/settings'

const props = withDefaults(defineProps<{
  /** The sample members when left out */
  members?: Member[]
  teams?: Team[]
  /** Id of the person looking: marked (You) and never removed */
  me?: string
  defaultTab?: 'Members' | 'Teams'
  user?: SettingsUser
  /** While the members load: numbers, rows and teams as gray shapes */
  loading?: boolean
  /** No one yet: numbers at zero, "No members yet" and "No teams yet" */
  empty?: boolean
}>(), {
  me: 'alex',
  defaultTab: 'Members',
})

const emit = defineEmits<{
  /** A settings page, "Usage & limits", or "Back to app" */
  navigate: [label: string]
}>()

const list = ref<Member[]>([])
const teams = ref<Team[]>([])
const selected = ref(new Set<string>())
watch(() => [props.members, props.teams, props.empty] as const, () => {
  list.value = props.empty ? [] : (props.members ?? SAMPLE_MEMBERS).map(m => ({ ...m }))
  teams.value = props.empty ? [] : (props.teams ?? SAMPLE_TEAMS).map(t => ({ ...t, members: [...t.members] }))
  selected.value = new Set()
}, { immediate: true })

const tab = ref<'Members' | 'Teams'>(props.defaultTab)
const TABS = [
  { value: 'Members' as const, label: 'Members', controls: 'smb-members' },
  { value: 'Teams' as const, label: 'Teams', controls: 'smb-teams' },
]

// Numbers
const active = computed(() => list.value.filter(m => !m.invited).length)
const invitedCount = computed(() => list.value.length - active.value)
const admins = computed(() => list.value.filter(m => m.role === 'Admin').length)

// Search and role filter
const query = ref('')
const roleFilter = ref(new Set<MemberRole>())
const shown = computed(() => {
  const q = query.value.trim().toLowerCase()
  return list.value.filter(m => (!roleFilter.value.size || roleFilter.value.has(m.role))
    && (!q || nameOf(m).toLowerCase().includes(q) || m.email.toLowerCase().includes(q)))
})
const roleFilterItems = computed<DropdownMenuItem[]>(() => [
  ...ROLES.map(r => ({
    label: r.value,
    icon: r.icon,
    type: 'checkbox' as const,
    checked: roleFilter.value.has(r.value),
    keepOpen: true,
    onSelect: () => {
      const next = new Set(roleFilter.value)
      if (next.has(r.value)) next.delete(r.value)
      else next.add(r.value)
      roleFilter.value = next
    },
  })),
  { label: 'Clear filter', icon: 'i-hugeicons-cancel-01', divider: true, disabled: !roleFilter.value.size, onSelect: () => (roleFilter.value = new Set()) },
])

// Selection and bulk changes
const allChecked = computed(() => shown.value.length > 0 && shown.value.every(m => selected.value.has(m.id)))
const someChecked = computed(() => !allChecked.value && shown.value.some(m => selected.value.has(m.id)))
function toggleAll(on: boolean) {
  selected.value = new Set(on ? shown.value.map(m => m.id) : [])
}
function toggleOne(id: string, on: boolean) {
  const next = new Set(selected.value)
  if (on) next.add(id)
  else next.delete(id)
  selected.value = next
}
const picked = computed(() => list.value.filter(m => selected.value.has(m.id)))
const bulkItems = computed<DropdownMenuItem[]>(() => [
  ...ROLES.map(r => ({ label: `Make ${r.value.toLowerCase()}`, icon: r.icon, onSelect: () => bulkRole(r.value) })),
  ...PLANS.map((p, i) => ({ label: `Move to ${p}`, icon: 'i-hugeicons-credit-card', divider: i === 0, onSelect: () => bulkPlan(p) })),
  { label: 'Remove from workspace', icon: 'i-hugeicons-user-remove-01', danger: true, divider: true, onSelect: bulkRemove },
])
function bulkRole(role: MemberRole) {
  for (const m of picked.value) m.role = role
  announce(`${picked.value.length} ${picked.value.length === 1 ? 'person is' : 'people are'} now ${role.toLowerCase()}`)
}
function bulkPlan(plan: MemberPlan) {
  for (const m of picked.value) m.plan = plan
  announce(`${picked.value.length} moved to ${plan}`)
}
function bulkRemove() {
  const gone = picked.value.filter(m => m.id !== props.me)
  if (gone.length < picked.value.length) announce('You can’t remove yourself – everyone else is removed', 'default')
  remove(gone)
}

// One person
function setRole(m: Member, role: MemberRole) {
  if (m.role === role) return
  if (m.id === props.me && m.role === 'Admin' && admins.value === 1) return announce('The workspace needs at least one admin', 'error')
  m.role = role
  announce(`${nameOf(m)} is now ${role.toLowerCase()}`)
}
function setPlan(m: Member, plan: MemberPlan) {
  if (m.plan === plan) return
  m.plan = plan
  announce(`${nameOf(m)} moved to ${plan}`)
}
function remove(gone: Member[]) {
  if (!gone.length) return
  const ids = new Set(gone.map(m => m.id))
  list.value = list.value.filter(m => !ids.has(m.id))
  teams.value = teams.value.map(t => ({ ...t, members: t.members.filter(id => !ids.has(id)) }))
  selected.value = new Set([...selected.value].filter(id => !ids.has(id)))
  announce(gone.length === 1 ? `${nameOf(gone[0]!)} was removed` : `${gone.length} people were removed`, 'default')
}
const roleItems = (m: Member): DropdownMenuItem[] => ROLES.map(r => ({ label: r.value, description: r.note, icon: r.icon, checked: m.role === r.value, onSelect: () => setRole(m, r.value) }))
const planItems = (m: Member): DropdownMenuItem[] => PLANS.map(p => ({ label: p, checked: m.plan === p, onSelect: () => setPlan(m, p) }))
const moreItems = (m: Member): DropdownMenuItem[] => [
  ...(m.invited ? [{ label: 'Resend invite', icon: 'i-hugeicons-mail-01', onSelect: () => announce(`Invite sent to ${m.email} again`) }] : []),
  { label: 'Copy email', icon: 'i-hugeicons-copy-01', onSelect: async () => announce(await copyText(m.email) ? 'Email copied' : 'Couldn’t copy', 'default') },
  { label: m.invited ? 'Revoke invite' : 'Remove from workspace', icon: 'i-hugeicons-user-remove-01', danger: true, divider: true, disabled: m.id === props.me, onSelect: () => remove([m]) },
]
const roleIcon = (r: MemberRole) => ROLES.find(x => x.value === r)!.icon

// Invite: a small form under the button
const inviting = ref(false)
const inviteEmail = ref('')
const inviteRole = ref<MemberRole>('Member')
const inviteForm = useTemplateRef<HTMLElement>('inviteForm')
const INVITE_ROLES = ROLES.map(r => ({ value: r.value, label: r.value }))
async function openInvite() {
  inviting.value = !inviting.value
  if (!inviting.value) return
  tab.value = 'Members'
  inviteEmail.value = ''
  await nextTick()
  inviteForm.value?.querySelector('input')?.focus()
}
function sendInvite() {
  const emails = inviteEmail.value.split(/[\s,;]+/).map(e => e.trim().toLowerCase()).filter(Boolean)
  if (!emails.length) return
  const bad = emails.find(e => !EMAIL.test(e))
  if (bad) return announce(`${bad} isn’t an email address`, 'error')
  const fresh = emails.filter(e => !list.value.some(m => m.email === e))
  if (!fresh.length) return announce('Already in the workspace', 'error')
  if (list.value.length + fresh.length > SEATS) return announce(`Only ${SEATS - list.value.length} seats left – add seats under Billing`, 'error')
  list.value = [...list.value, ...fresh.map(email => ({ id: email, email, role: inviteRole.value, plan: 'Pro' as const, usage: 0, invited: true }))]
  inviting.value = false
  announce(fresh.length === 1 ? `Invite sent to ${fresh[0]}` : `${fresh.length} invites sent`)
}
function onInviteKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    inviting.value = false
  }
}

// Export the list as CSV
function exportCsv() {
  const rows = [['Name', 'Email', 'Role', 'Plan', 'Usage', 'Status'], ...list.value.map(m => [m.name ?? '', m.email, m.role, m.plan, `${Math.round(m.usage * 100)}%`, m.invited ? 'Invited' : 'Active'])]
  const csv = rows.map(r => r.map(c => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  a.download = 'members.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  announce(`${list.value.length} members exported`, 'default')
}

// Teams
const memberById = (id: string) => list.value.find(m => m.id === id)
const addingTeam = ref(false)
const teamName = ref('')
const teamForm = useTemplateRef<HTMLElement>('teamForm')
async function startTeam() {
  addingTeam.value = true
  teamName.value = ''
  await nextTick()
  teamForm.value?.querySelector('input')?.focus()
}
function addTeam() {
  const name = teamName.value.trim()
  if (!name) return
  if (teams.value.some(t => t.name.toLowerCase() === name.toLowerCase())) return announce(`${name} already exists`, 'error')
  teams.value = [...teams.value, { id: `${name.toLowerCase()}-${teams.value.length}`, name, members: [props.me] }]
  addingTeam.value = false
  announce(`${name} created`)
}
const teamItems = (t: Team): DropdownMenuItem[] => [
  { label: 'Delete team', icon: 'i-hugeicons-delete-02', danger: true, onSelect: () => {
    teams.value = teams.value.filter(x => x !== t)
    announce(`${t.name} deleted`, 'default')
  } },
]
</script>

<template>
  <SettingsLayout class="smb-root" active="Members" title="Members & teams" :width="880" :user="user" @navigate="emit('navigate', $event)">
    <template #description>
      Invite people, set what they can do and group them into teams. <a href="#learn-more" class="sl-link" @click.prevent="announce('Help opens in a new tab', 'default')">Learn more</a>
    </template>

    <div class="smb-tabs">
      <SegmentedControl v-model="tab" :options="TABS" kind="tabs" motion="slide" aria-label="Members and teams" />
    </div>

    <div v-show="tab === 'Members'" id="smb-members" class="smb-panel" role="tabpanel" aria-label="Members">
      <section class="smb-stats" aria-label="Overview">
        <div>
          <span>Members</span>
          <Skeleton v-if="loading" :width="24" :height="10" line="28px" />
          <b v-else>{{ list.length }}</b>
          <Skeleton v-if="loading" :width="90" :height="6" line="16px" />
          <small v-else>{{ active }} active{{ invitedCount ? ` · ${invitedCount} invited` : '' }}</small>
        </div>
        <div>
          <span>Seats</span>
          <Skeleton v-if="loading" :width="56" :height="10" line="28px" />
          <b v-else>{{ list.length }} <i>of {{ SEATS }}</i></b>
          <span class="smb-seatbar" role="img" :aria-label="`${list.length} of ${SEATS} seats used`"><i v-if="!loading" :style="{ width: `${Math.min(1, list.length / SEATS) * 100}%` }" /></span>
        </div>
        <div>
          <span>Admins</span>
          <Skeleton v-if="loading" :width="16" :height="10" line="28px" />
          <b v-else>{{ admins }}</b>
          <small>Can invite, remove and bill</small>
        </div>
      </section>

      <p class="smb-note">
        <UIcon name="i-hugeicons-information-circle" />
        <span>Extra usage and spending limits are set on <button type="button" @click="emit('navigate', 'Usage & limits')">Usage &amp; limits</button>.</span>
      </p>

      <div class="smb-tools">
        <TextField v-model="query" type="search" size="sm" class="smb-search" placeholder="Search name or email" aria-label="Search name or email" @keydown.esc="query = ''">
          <template #prefix>
            <UIcon name="i-hugeicons-search-01" />
          </template>
        </TextField>
        <DropdownMenu click-focus="item" :items="roleFilterItems" title="Role" :width="200" aria-label="Filter by role">
          <template #trigger="{ triggerProps }">
            <button type="button" class="smb-filter" v-bind="triggerProps" :data-on="roleFilter.size || undefined">
              <UIcon name="i-hugeicons-filter" />
              Role<span v-if="roleFilter.size" class="smb-count">{{ roleFilter.size }}</span>
              <UIcon name="i-hugeicons-arrow-down-01" />
            </button>
          </template>
        </DropdownMenu>
        <span class="smb-actions">
          <template v-if="selected.size">
            <span class="smb-picked">{{ selected.size }} selected</span>
            <Button variant="ghost" size="sm" @click="selected = new Set()">
              Clear
            </Button>
            <DropdownMenu click-focus="item" :items="bulkItems" align="end" :width="220" aria-label="Change selected">
              <template #trigger="{ triggerProps }">
                <Button variant="secondary" size="sm" icon-right="i-hugeicons-arrow-down-01" v-bind="triggerProps">
                  Change
                </Button>
              </template>
            </DropdownMenu>
          </template>
          <template v-else>
            <Button variant="ghost" size="sm" icon="i-hugeicons-download-04" :disabled="loading || !list.length" @click="exportCsv">
              Export
            </Button>
            <span class="smb-invite-wrap">
              <Button variant="primary" size="sm" icon="i-hugeicons-user-add-01" :aria-expanded="inviting" aria-controls="smb-invite" @click="openInvite">
                Invite members
              </Button>
              <form v-if="inviting" id="smb-invite" ref="inviteForm" class="smb-invite" aria-label="Invite to the workspace" @submit.prevent="sendInvite" @keydown="onInviteKey">
                <b>Invite to the workspace</b>
                <small>They get an email with a link to join.</small>
                <TextField v-model="inviteEmail" type="email" placeholder="name@company.com" aria-label="Email addresses" autocomplete="off" />
                <SegmentedControl v-model="inviteRole" :options="INVITE_ROLES" size="sm" variant="tray" full-width aria-label="Role" />
                <Button variant="primary" size="sm" type="submit" class="w-full" :disabled="!inviteEmail.trim()">
                  Send invite
                </Button>
              </form>
            </span>
          </template>
        </span>
      </div>

      <div v-if="loading || list.length" class="smb-table" role="table" aria-label="Members" :aria-busy="loading || undefined">
        <div role="row" class="smb-tr smb-th">
          <span role="columnheader">
            <Checkbox :model-value="allChecked" :indeterminate="someChecked" aria-label="Select all" :disabled="loading" @update:model-value="toggleAll" />
          </span>
          <span role="columnheader">Name</span>
          <span role="columnheader">Role</span>
          <span role="columnheader" class="smb-wide">Plan</span>
          <span role="columnheader" class="smb-wide">Usage</span>
          <span role="columnheader" aria-label="Actions" />
        </div>
        <template v-if="loading">
          <div v-for="i in 6" :key="i" role="row" class="smb-tr" aria-hidden="true">
            <span role="cell"><Skeleton :width="16" :height="16" :radius="4" /></span>
            <span role="cell" class="smb-person">
              <Skeleton :width="28" :height="28" radius="50%" />
              <span class="grid gap-2"><Skeleton :width="[80, 90, 70, 64, 84, 110][i - 1]" :height="8" /><Skeleton :width="[100, 110, 96, 90, 100, 0][i - 1]" :height="6" /></span>
            </span>
            <span role="cell"><Skeleton :width="48" :height="8" /></span>
            <span role="cell" class="smb-wide"><Skeleton :width="i < 3 ? 82 : 49" :height="24" :radius="6" /></span>
            <span role="cell" class="smb-wide"><Skeleton :width="56" :height="4" /><Skeleton :width="22" :height="6" class="ml-2" /></span>
            <span role="cell" />
          </div>
        </template>
        <div v-for="(m, i) in shown" v-else :key="m.id" role="row" class="smb-tr smb-in" :style="{ '--i': i }" :data-selected="selected.has(m.id) || undefined">
          <span role="cell">
            <Checkbox :model-value="selected.has(m.id)" :aria-label="`Select ${nameOf(m)}`" @update:model-value="toggleOne(m.id, $event)" />
          </span>
          <span role="cell" class="smb-person">
            <span v-if="m.invited" class="smb-avatar" data-invited aria-hidden="true"><UIcon name="i-hugeicons-mail-01" /></span>
            <span v-else class="smb-avatar" :style="{ '--h': hue(m.id) }" aria-hidden="true">{{ initials(m) }}</span>
            <span class="grid min-w-0">
              <b class="smb-name">
                <span class="truncate" :title="nameOf(m)">{{ nameOf(m) }}</span>
                <i v-if="m.id === me">(You)</i>
                <span v-if="m.invited" class="smb-tag">Invited</span>
              </b>
              <small v-if="m.name" class="truncate" :title="m.email">{{ m.email }}</small>
            </span>
          </span>
          <span role="cell">
            <DropdownMenu click-focus="item" :items="roleItems(m)" :width="232" :aria-label="`Role of ${nameOf(m)}`">
              <template #trigger="{ triggerProps }">
                <button type="button" class="smb-role" v-bind="triggerProps" :aria-label="`Role of ${nameOf(m)}`">
                  <UIcon :name="roleIcon(m.role)" />{{ m.role }}
                </button>
              </template>
            </DropdownMenu>
          </span>
          <span role="cell" class="smb-wide">
            <DropdownMenu click-focus="item" :items="planItems(m)" :width="160" :aria-label="`Plan of ${nameOf(m)}`">
              <template #trigger="{ triggerProps }">
                <button type="button" class="smb-plan" :data-plan="m.plan" v-bind="triggerProps" :aria-label="`Plan of ${nameOf(m)}`">
                  {{ m.plan }}<UIcon name="i-hugeicons-arrow-down-01" />
                </button>
              </template>
            </DropdownMenu>
          </span>
          <span role="cell" class="smb-wide smb-usage" :title="m.invited ? 'Not joined yet' : `${Math.round(m.usage * 100)}% of this month's usage`">
            <template v-if="m.invited"><i class="smb-dash" /></template>
            <template v-else>
              <span class="smb-bar" :data-high="m.usage >= 0.8 || undefined"><i :style="{ width: `${m.usage * 100}%` }" /></span>
              <small>{{ Math.round(m.usage * 100) }}%</small>
            </template>
          </span>
          <span role="cell">
            <DropdownMenu click-focus="item" :items="moreItems(m)" align="end" :width="200" :aria-label="`More for ${nameOf(m)}`">
              <template #trigger="{ triggerProps }">
                <button type="button" class="sl-icon-btn" v-bind="triggerProps" :aria-label="`More for ${nameOf(m)}`">
                  <UIcon name="i-hugeicons-more-horizontal" />
                </button>
              </template>
            </DropdownMenu>
          </span>
        </div>
        <p v-if="!loading && !shown.length" class="smb-none">
          No one matches. <button type="button" class="sl-link" @click="query = ''; roleFilter = new Set()">Clear search</button>
        </p>
      </div>
      <EmptyState v-else class="smb-empty" icon="i-hugeicons-user-group" title="No members yet" text="People you invite show up here with their role, plan and usage.">
        <template #action>
          <Button variant="secondary" size="sm" icon="i-hugeicons-user-add-01" @click="openInvite">
            Invite members
          </Button>
        </template>
      </EmptyState>
    </div>

    <div v-show="tab === 'Teams'" id="smb-teams" class="smb-panel" role="tabpanel" aria-label="Teams">
      <div class="smb-teams-head">
        <span v-if="!loading">{{ teams.length }} {{ teams.length === 1 ? 'team' : 'teams' }}</span>
        <Skeleton v-else :width="50" :height="8" line />
        <Button variant="primary" size="sm" icon="i-hugeicons-plus-sign" :disabled="loading" @click="startTeam">
          New team
        </Button>
      </div>
      <section v-if="loading || teams.length || addingTeam" class="sl-card smb-teams" aria-label="Teams" :aria-busy="loading || undefined">
        <template v-if="loading">
          <div v-for="i in 3" :key="i" class="smb-team" aria-hidden="true">
            <Skeleton :width="28" :height="28" :radius="8" />
            <span class="grid flex-1 gap-2"><Skeleton :width="80" :height="8" /><Skeleton :width="60" :height="6" /></span>
          </div>
        </template>
        <div v-for="(t, i) in teams" v-else :key="t.id" class="smb-team smb-in" :style="{ '--i': i }">
          <span class="sl-tile" data-size="sm" aria-hidden="true">{{ t.name[0] }}</span>
          <span class="grid min-w-0 flex-1">
            <b class="truncate">{{ t.name }}</b>
            <small>{{ t.members.length }} {{ t.members.length === 1 ? 'member' : 'members' }}</small>
          </span>
          <span class="smb-stack" :aria-label="t.members.map(id => memberById(id) ? nameOf(memberById(id)!) : id).join(', ')" role="img">
            <template v-for="id in t.members.slice(0, 4)" :key="id">
              <span v-if="memberById(id)" class="smb-avatar" :style="{ '--h': hue(id) }">{{ initials(memberById(id)!) }}</span>
            </template>
          </span>
          <DropdownMenu click-focus="item" :items="teamItems(t)" align="end" :width="180" :aria-label="`More for ${t.name}`">
            <template #trigger="{ triggerProps }">
              <button type="button" class="sl-icon-btn" v-bind="triggerProps" :aria-label="`More for ${t.name}`">
                <UIcon name="i-hugeicons-more-horizontal" />
              </button>
            </template>
          </DropdownMenu>
        </div>
        <form v-if="addingTeam" ref="teamForm" class="smb-team-form sl-rise" aria-label="New team" @submit.prevent="addTeam" @keydown.esc.stop="addingTeam = false">
          <TextField v-model="teamName" class="flex-1" placeholder="Team name" aria-label="Team name" autocomplete="off" />
          <Button variant="secondary" size="sm" @click="addingTeam = false">
            Cancel
          </Button>
          <Button variant="primary" size="sm" type="submit" :disabled="!teamName.trim()">
            Create
          </Button>
        </form>
      </section>
      <EmptyState v-else class="smb-empty" icon="i-hugeicons-user-multiple" title="No teams yet" text="Group people into teams to share agents and files with them at once.">
        <template #action>
          <Button variant="secondary" size="sm" icon="i-hugeicons-plus-sign" @click="startTeam">
            New team
          </Button>
        </template>
      </EmptyState>
    </div>
  </SettingsLayout>
</template>

<style>
.smb-root .as-root {
  --smb-accent: var(--as-accent);
  --smb-accent-soft: var(--as-accent-soft);
  --smb-high: #e8740e;
}
.smb-tabs {
  margin-top: 24px;
}

/* Overview numbers */
.smb-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin-top: 20px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.smb-stats > div {
  display: grid;
  align-content: start;
  gap: 2px;
  padding: 14px 16px;
}
.smb-stats > div + div {
  box-shadow: inset 0.5px 0 0 var(--as-line);
}
.smb-stats span,
.smb-stats small {
  color: var(--as-muted);
  font-size: 12px;
  line-height: 16px;
}
.smb-stats b {
  color: var(--as-strong);
  font-size: 20px;
  font-weight: 500;
  line-height: 28px;
}
.smb-stats b > i {
  color: var(--as-muted);
  font-size: 13px;
  font-style: normal;
  font-weight: 400;
}
.smb-stats .smb-seatbar {
  display: block;
  height: 4px;
  margin-top: 6px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--as-chip);
}
.smb-seatbar > i {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: var(--smb-accent);
}
.smb-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 16px 0 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--smb-accent-soft);
  color: var(--smb-accent);
  line-height: 20px;
}
.smb-note > .iconify {
  flex: none;
  width: 15px;
  height: 15px;
  margin-top: 2.5px;
}
.smb-note button {
  font-weight: 500;
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* Toolbar */
.smb-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 28px;
}
.smb-search {
  width: 240px;
}
.smb-filter {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-text);
}
.smb-filter:hover,
.smb-filter[data-on] {
  color: var(--as-ink);
}
.smb-filter > .iconify {
  width: 14px;
  height: 14px;
  color: var(--as-muted);
}
.smb-count {
  display: grid;
  place-items: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--smb-accent-soft);
  color: var(--smb-accent);
  font-size: 11px;
  font-weight: 500;
}
.smb-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
}
.smb-picked {
  margin-right: 4px;
  color: var(--as-muted);
}
.smb-invite-wrap {
  position: relative;
  display: flex;
}
.smb-invite {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 10;
  display: grid;
  gap: 10px;
  width: 280px;
  padding: 12px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card), 0 12px 32px rgba(0, 0, 0, 0.22);
}
.smb-invite {
  transform-origin: top right;
  animation: smb-pop 220ms var(--as-ease) backwards;
}
.smb-invite > b {
  color: var(--as-strong);
  font-weight: 500;
}
.smb-invite > small {
  margin-top: -8px;
  color: var(--as-muted);
  font-size: 12px;
}

/* Members table */
.smb-table {
  margin-top: 12px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.smb-tr {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr) 120px 110px 120px 36px;
  align-items: center;
  gap: 8px;
  height: 56px;
  padding: 0 10px 0 14px;
}
.smb-tr > span {
  display: flex;
  align-items: center;
  min-width: 0;
}
.smb-tr + .smb-tr {
  box-shadow: inset 0 0.5px 0 var(--as-line);
}
.smb-tr[data-selected] {
  background: var(--as-chip);
}
.smb-th {
  height: 40px;
  color: var(--as-muted);
  font-size: 12px;
}
.smb-person {
  gap: 10px;
}
.smb-avatar {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: hsl(var(--h) 30% 92%);
  color: hsl(var(--h) 45% 38%);
  font-size: 11px;
  font-weight: 500;
}
:where(.dark, [data-theme="dark"]) .smb-avatar {
  background: hsl(var(--h) 30% 22%);
  color: hsl(var(--h) 60% 78%);
}
.smb-avatar[data-invited] {
  --h: 340;
}
.smb-avatar > .iconify {
  width: 14px;
  height: 14px;
}
.smb-name {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  color: var(--as-strong);
  font-weight: 500;
  line-height: 20px;
}
.smb-name > i {
  color: var(--as-muted);
  font-style: normal;
  font-weight: 400;
}
.smb-person small {
  color: var(--as-muted);
  font-size: 12px;
  line-height: 16px;
}
.smb-tag {
  display: inline-flex;
  align-items: center;
  height: 20px;
  margin-left: 4px;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--sl-pill);
  color: var(--as-muted);
  font-size: 11px;
  font-weight: 500;
}
.smb-role {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  margin-left: -8px;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--as-ink);
}
.smb-role:hover,
.smb-role[aria-expanded="true"] {
  background: var(--as-chip);
}
.smb-role > .iconify {
  width: 14px;
  height: 14px;
  color: var(--as-muted);
}
.smb-plan {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 6px 0 8px;
  border-radius: 6px;
  background: var(--sl-pill);
  box-shadow: inset 0 0 0 0.5px var(--as-line);
  color: var(--as-ink);
  font-size: 12px;
  font-weight: 500;
}
.smb-plan[data-plan="Business"] {
  background: var(--smb-accent-soft);
  box-shadow: none;
  color: var(--smb-accent);
}
.smb-plan > .iconify {
  width: 12px;
  height: 12px;
  opacity: 0.7;
}
.smb-usage {
  gap: 8px;
}
.smb-usage small {
  color: var(--as-muted);
  font-size: 12px;
}
.smb-bar {
  display: block;
  flex: none;
  width: 56px;
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--as-chip);
}
.smb-bar > i {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: var(--as-faint);
}
.smb-bar[data-high] > i {
  background: var(--smb-high);
}
.smb-dash {
  width: 12px;
  height: 1px;
  background: var(--as-faint);
}
.smb-none {
  margin: 0;
  padding: 18px;
  box-shadow: inset 0 0.5px 0 var(--as-line);
  color: var(--as-muted);
  text-align: center;
}
.est.smb-empty {
  margin-top: 12px;
}

/* Teams */
.smb-teams-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 20px;
  color: var(--as-muted);
}
.sl-card.smb-teams {
  margin-top: 8px;
}
.smb-team {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 56px;
  padding: 10px 12px 10px 14px;
}
.smb-team .sl-tile {
  color: var(--as-ink);
  font-size: 12px;
  font-weight: 500;
}
.smb-team b {
  color: var(--as-strong);
  font-weight: 500;
  line-height: 20px;
}
.smb-team small {
  color: var(--as-muted);
  font-size: 12px;
  line-height: 16px;
}
.smb-stack {
  display: flex;
  margin-right: 4px;
}
.smb-stack > .smb-avatar {
  width: 24px;
  height: 24px;
  font-size: 10px;
  box-shadow: 0 0 0 2px var(--as-card);
}
.smb-stack > .smb-avatar + .smb-avatar {
  margin-left: -6px;
}
.smb-team-form {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px 10px 14px;
}

/* Tabs rise in when shown, rows follow 35ms apart */
.smb-panel {
  animation: sl-rise 380ms var(--as-ease) both;
}
.smb-in {
  animation: sl-rise 420ms var(--as-ease) calc(var(--i, 0) * 35ms) both;
}
@keyframes smb-pop {
  from {
    opacity: 0;
    transform: scale(0.96) translateY(-4px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .smb-panel,
  .smb-in,
  .smb-invite {
    animation: none;
  }
}

/* Narrow panels: numbers stack, search on its own line, plan and usage give way */
@container (max-width: 640px) {
  .smb-stats {
    grid-template-columns: 1fr;
  }
  .smb-stats > div + div {
    box-shadow: inset 0 0.5px 0 var(--as-line);
  }
  .smb-tools {
    flex-wrap: wrap;
  }
  .smb-search {
    flex: 1 1 100%;
  }
  .smb-tr {
    grid-template-columns: 36px minmax(0, 1fr) 100px 36px;
  }
  .smb-wide {
    display: none !important;
  }
}
</style>
