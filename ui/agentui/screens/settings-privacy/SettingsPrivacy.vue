<script lang="ts">
export interface PrivacySession {
  id: string
  device: 'laptop' | 'phone' | 'desktop' | 'tablet'
  name: string
  /** Place, sign-in method, last activity, address */
  meta: string
  /** This browser: it can't be signed out from here */
  current?: boolean
}

export interface SharedChat {
  id: string
  title: string
  /** workspace: shared with members · public: anyone with the link */
  scope: 'workspace' | 'public'
  /** When, e.g. "Shared 2 days ago" */
  shared: string
  views: number
  url?: string
}

export interface PrivacyValues {
  adMeasurement: boolean
  productAnalytics: boolean
  trainOnChats: boolean
  /** This browser's optional cookies */
  cookies: { preferences: boolean, analytics: boolean }
  productEmails: boolean
  sessions: PrivacySession[]
  shared: SharedChat[]
}

const THIS_DEVICE: PrivacySession = { id: 'mac', device: 'laptop', name: 'Chrome on macOS', meta: 'Vienna, Austria · Signed in with Google · 82.214.130.34', current: true }

export const SAMPLE_PRIVACY: PrivacyValues = {
  adMeasurement: false,
  productAnalytics: true,
  trainOnChats: false,
  cookies: { preferences: true, analytics: false },
  productEmails: false,
  sessions: [
    THIS_DEVICE,
    { id: 'iphone', device: 'phone', name: 'Safari on iPhone', meta: 'Vienna, Austria · Active 3 hours ago' },
    { id: 'win', device: 'desktop', name: 'Desktop app on Windows', meta: 'Berlin, Germany · Active 6 days ago' },
  ],
  shared: [
    { id: 'q4', title: 'Q4 pricing review with Finance', scope: 'workspace', shared: 'Shared 2 days ago', views: 14 },
    { id: 'onboarding', title: 'Onboarding checklist for new hires', scope: 'workspace', shared: 'Shared last week', views: 31 },
    { id: 'notes', title: 'How we write release notes', scope: 'public', shared: 'Shared 3 weeks ago', views: 208 },
  ],
}

const EMPTY_PRIVACY: PrivacyValues = { ...SAMPLE_PRIVACY, sessions: [THIS_DEVICE], shared: [] }

const DEVICE_ICON: Record<PrivacySession['device'], string> = {
  laptop: 'i-hugeicons-laptop',
  phone: 'i-hugeicons-smart-phone-01',
  desktop: 'i-hugeicons-computer',
  tablet: 'i-hugeicons-tablet-01',
}

const clone = (p: PrivacyValues): PrivacyValues => JSON.parse(JSON.stringify(p))
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import Button from '../../buttons/button/Button.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Switch from '../../inputs/switch/Switch.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
import SettingsDanger from '../settings-profile/SettingsDanger.vue'
import SettingsHeading from '../settings-profile/SettingsHeading.vue'
import SettingsLayout from '../settings-profile/SettingsLayout.vue'
import SettingsRow from '../settings-profile/SettingsRow.vue'
import { announce, copyText, type SettingsUser } from '../settings-profile/settings'

const props = defineProps<{
  /** The settings; the sample person when left out */
  privacy?: PrivacyValues
  user?: SettingsUser
  /** While the settings load: switches, the email subscription, sessions and shared chats as gray shapes */
  loading?: boolean
  /** Nothing shared yet: only this device signed in, no shared chats */
  empty?: boolean
}>()

const emit = defineEmits<{
  /** All settings, whenever something changes – signing out a session and stopping a share included */
  save: [privacy: PrivacyValues]
  /** An export of every chat and file was requested */
  export: []
  /** Deleting every chat was confirmed */
  deleteChats: []
  /** A settings page, "Back to app" or "Chats" (the empty state's button) */
  navigate: [label: string]
}>()

const v = reactive<PrivacyValues>(clone(SAMPLE_PRIVACY))
watch(() => [props.privacy, props.empty] as const, ([p, empty]) => {
  Object.assign(v, clone(p ?? (empty ? EMPTY_PRIVACY : SAMPLE_PRIVACY)))
}, { immediate: true })

function save(message?: string) {
  emit('save', clone(v))
  if (message) announce(message)
}

function toggle(key: 'adMeasurement' | 'productAnalytics' | 'trainOnChats', on: boolean, name: string) {
  v[key] = on
  if (key === 'trainOnChats') save(on ? 'Your chats can help train models' : 'Your chats stay out of training')
  else save(`${name} ${on ? 'on' : 'off'}`)
}

// Cookies on this browser
const cookiesOpen = ref(false)

// Sessions
const others = computed(() => v.sessions.filter(s => !s.current))
function signOut(s: PrivacySession) {
  v.sessions = v.sessions.filter(x => x.id !== s.id)
  save(`${s.name} signed out`)
}
function signOutOthers() {
  v.sessions = v.sessions.filter(s => s.current)
  save('Signed out everywhere else')
}

// Shared chats
const scope = ref<SharedChat['scope']>('workspace')
const inScope = computed(() => v.shared.filter(c => c.scope === scope.value))
const scopes = computed(() => (['workspace', 'public'] as const).map(value => ({
  value,
  label: value === 'workspace' ? 'In the workspace' : 'Public links',
  count: props.loading ? undefined : v.shared.filter(c => c.scope === value).length,
})))
// The button says Copied for a moment instead of a toast
const copied = ref<string | null>(null)
let copiedTimer: ReturnType<typeof setTimeout> | undefined
async function copyLink(c: SharedChat) {
  if (!(await copyText(c.url ?? `https://app.workspace.ai/share/${c.id}`))) return announce('Couldn’t copy the link', 'error')
  copied.value = c.id
  clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => (copied.value = null), 2000)
}
onBeforeUnmount(() => clearTimeout(copiedTimer))
function stopSharing(c: SharedChat) {
  v.shared = v.shared.filter(x => x.id !== c.id)
  save(`Stopped sharing “${c.title}”`)
}

const exported = ref(false)
function exportData() {
  exported.value = true
  emit('export')
  announce('Export started – check your email')
}
function deleteChats() {
  v.shared = []
  emit('deleteChats')
  save('Every chat was deleted')
}
</script>

<template>
  <SettingsLayout active="Privacy" title="Privacy" description="Decide what you share and where you're signed in." :user="user" @navigate="emit('navigate', $event)">
    <SettingsHeading title="Data and cookies" description="Changes apply on all your devices. Your chats and files are never shared with ad partners." />
    <section class="sl-card" aria-label="Data and cookies">
      <SettingsRow title="Ad measurement" inline>
        <template #description>
          Shares a hashed email and sign-up events with ad partners, so we can tell which ads work.
          <a href="#privacy-policy" class="spv-policy">Privacy policy<UIcon name="i-hugeicons-arrow-up-right-01" /></a>
        </template>
        <Skeleton v-if="loading" :width="32" :height="20" radius="999px" />
        <Switch v-else :model-value="v.adMeasurement" aria-label="Ad measurement" @update:model-value="toggle('adMeasurement', $event, 'Ad measurement')" />
      </SettingsRow>
      <SettingsRow title="Product analytics" description="Counts which features you use – never what you type. Works without cookies." inline>
        <Skeleton v-if="loading" :width="32" :height="20" radius="999px" />
        <Switch v-else :model-value="v.productAnalytics" aria-label="Product analytics" @update:model-value="toggle('productAnalytics', $event, 'Product analytics')" />
      </SettingsRow>
      <SettingsRow title="Improve models with my chats" description="Lets anonymised chats help train future models. Off by default; workspace chats are never used." inline>
        <Skeleton v-if="loading" :width="32" :height="20" radius="999px" />
        <Switch v-else :model-value="v.trainOnChats" aria-label="Improve models with my chats" @update:model-value="toggle('trainOnChats', $event, 'Training on your chats')" />
      </SettingsRow>
      <div>
        <SettingsRow title="Cookies on this browser" description="Choose which cookies this device may keep">
          <Button variant="secondary" size="sm" class="spv-wide" :disabled="loading" :aria-expanded="cookiesOpen" aria-controls="spv-cookies" @click="cookiesOpen = !cookiesOpen">
            {{ cookiesOpen ? 'Done' : 'Manage cookies' }}
          </Button>
        </SettingsRow>
        <div v-if="cookiesOpen" id="spv-cookies" class="spv-cookies sl-rise">
          <SettingsRow title="Necessary" description="Keep you signed in and secure" size="sm" inline>
            <span class="text-xs text-(--as-faint)">Always on</span>
          </SettingsRow>
          <SettingsRow title="Preferences" description="Remember the theme, language and sidebar" size="sm" inline>
            <Switch v-model="v.cookies.preferences" aria-label="Preference cookies" @update:model-value="save('Cookie choice saved')" />
          </SettingsRow>
          <SettingsRow title="Analytics" description="Measure page loads and errors on this browser" size="sm" inline>
            <Switch v-model="v.cookies.analytics" aria-label="Analytics cookies" @update:model-value="save('Cookie choice saved')" />
          </SettingsRow>
        </div>
      </div>
    </section>

    <SettingsHeading title="Emails" />
    <section class="sl-card" aria-label="Emails">
      <SettingsRow title="Product updates">
        <template #description>
          <Skeleton v-if="loading" :width="380" :height="8" line />
          <template v-else>
            Occasional emails about new features and tips – never more than one a month.
          </template>
        </template>
        <Skeleton v-if="loading" :width="76" :height="24" :radius="6" />
        <Button v-else-if="v.productEmails" variant="secondary" size="sm" class="spv-wide" @click="v.productEmails = false; save('Unsubscribed from product updates')">
          Unsubscribe
        </Button>
        <Button v-else variant="primary" size="sm" class="spv-wide" @click="v.productEmails = true; save('Subscribed to product updates')">
          Subscribe
        </Button>
      </SettingsRow>
    </section>

    <SettingsHeading title="Active sessions" description="Devices signed in to your account. Sign out any you don't recognise.">
      <template v-if="loading || others.length" #actions>
        <Button variant="secondary" size="sm" icon="i-hugeicons-logout-square-01" :disabled="loading" @click="signOutOthers">
          Sign out others
        </Button>
      </template>
    </SettingsHeading>
    <section class="sl-card" aria-label="Active sessions">
      <template v-if="loading">
        <SettingsRow v-for="i in 3" :key="i" inline aria-hidden="true">
          <template #lead>
            <Skeleton :width="32" :height="32" :radius="9" />
          </template>
          <template #title>
            <Skeleton :width="[116, 108, 160][i - 1]" :height="8" line />
          </template>
          <template #description>
            <Skeleton :width="[288, 172, 168][i - 1]" :height="8" line />
          </template>
          <Skeleton v-if="i > 1" :width="64" :height="24" :radius="6" />
        </SettingsRow>
      </template>
      <SettingsRow v-for="s in v.sessions" v-else :key="s.id" :description="s.meta" inline>
        <template #lead>
          <span class="sl-tile" aria-hidden="true"><UIcon :name="DEVICE_ICON[s.device]" /></span>
        </template>
        <template #title>
          <span class="flex min-w-0 items-center gap-2">
            <span class="truncate" :title="s.name">{{ s.name }}</span>
            <span v-if="s.current" class="sl-pill" data-size="sm" data-tone="ok">This device</span>
          </span>
        </template>
        <Button v-if="!s.current" variant="secondary" size="sm" :aria-label="`Sign out ${s.name}`" @click="signOut(s)">
          Sign out
        </Button>
      </SettingsRow>
    </section>

    <SettingsHeading title="Shared chats" description="Every chat you've shared by link. Stopping a share breaks the link at once." />
    <SegmentedControl v-model="scope" class="spv-scopes" :options="scopes" variant="tray" size="sm" kind="tabs" aria-label="Shared with" />
    <section v-if="loading" class="sl-card spv-shared" aria-label="Shared chats">
      <SettingsRow v-for="i in 2" :key="i" inline aria-hidden="true">
        <template #lead>
          <Skeleton :width="28" :height="28" :radius="8" />
        </template>
        <template #title>
          <Skeleton :width="[190, 220][i - 1]" :height="8" line />
        </template>
        <template #description>
          <Skeleton :width="[150, 140][i - 1]" :height="8" line />
        </template>
        <Skeleton :width="86" :height="24" :radius="6" />
      </SettingsRow>
    </section>
    <section v-else-if="inScope.length" class="sl-card spv-shared" aria-label="Shared chats">
      <SettingsRow v-for="c in inScope" :key="c.id" inline>
        <template #lead>
          <span class="sl-tile" data-size="sm" aria-hidden="true"><UIcon name="i-hugeicons-bubble-chat" /></span>
        </template>
        <template #title>
          <span :title="c.title">{{ c.title }}</span>
        </template>
        <template #description>
          <span class="spv-meta">
            <span>{{ c.shared }}</span>
            <span aria-hidden="true">·</span>
            <span class="inline-flex items-center gap-1"><UIcon name="i-hugeicons-view" class="size-3" />{{ c.views }} views</span>
          </span>
        </template>
        <Button variant="secondary" size="sm" :icon="copied === c.id ? 'i-hugeicons-tick-02' : 'i-hugeicons-copy-01'" :aria-label="`Copy link to ${c.title}`" @click="copyLink(c)">
          {{ copied === c.id ? 'Copied' : 'Copy link' }}
        </Button>
        <button type="button" class="sl-icon-btn spv-stop" :aria-label="`Stop sharing ${c.title}`" title="Stop sharing" @click="stopSharing(c)">
          <UIcon name="i-hugeicons-unlink-03" />
        </button>
      </SettingsRow>
    </section>
    <EmptyState
      v-else
      class="spv-shared"
      icon="i-hugeicons-bubble-chat"
      :title="scope === 'workspace' ? 'No shared chats' : 'No public links'"
      :text="scope === 'workspace' ? 'Chats you share with your workspace show up here.' : 'Chats you share with anyone who has the link show up here.'"
    >
      <template #action>
        <Button variant="secondary" size="sm" @click="emit('navigate', 'Chats')">
          Open chats
        </Button>
      </template>
    </EmptyState>

    <SettingsHeading title="Danger zone" />
    <section class="sl-card" aria-label="Danger zone">
      <SettingsRow title="Export my data" description="Every chat and file you own, as a ZIP of Markdown and JSON" inline>
        <Button variant="secondary" size="sm" :icon="exported ? 'i-hugeicons-tick-02' : 'i-hugeicons-download-04'" :disabled="loading || exported" @click="exportData">
          {{ exported ? 'Requested' : 'Export' }}
        </Button>
      </SettingsRow>
      <SettingsDanger
        title="Delete all chats"
        description="Removes every chat you started, shared ones included. Files and agents stay."
        label="Delete all chats"
        :disabled="loading"
        @confirm="deleteChats"
      />
    </section>
  </SettingsLayout>
</template>

<style>
.spv-policy {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: var(--as-ink);
}
.spv-policy:hover {
  text-decoration: underline;
}
.spv-policy > .iconify {
  width: 11px;
  height: 11px;
}
.spv-cookies {
  margin: 0 12px 12px 16px;
  border-radius: 10px;
  background: var(--as-hover);
}
.spv-cookies > .sl-row {
  padding-top: 8px;
  padding-bottom: 8px;
  padding-left: 14px;
}
.spv-cookies > * + * {
  box-shadow: inset 0 0.5px 0 0 var(--as-line);
}
.spv-scopes {
  margin-top: 12px;
}
.sl-card.spv-shared,
.est.spv-shared {
  margin-top: 8px;
}
.spv-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.spv-stop {
  opacity: 0;
  transition: opacity 140ms;
}
.sl-row:hover .spv-stop,
.spv-stop:focus-visible {
  opacity: 1;
}
@media (pointer: coarse) {
  .spv-stop {
    opacity: 1;
  }
}
/* Stacked rows: the button spans the row, as the field controls do */
@container (max-width: 600px) {
  .spv-wide {
    width: 100%;
  }
}
</style>
