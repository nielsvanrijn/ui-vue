<script lang="ts">
import type { SelectOption } from '../../inputs/select/Select.vue'

export interface SecurityDomain {
  domain: string
  verified: boolean
}

export interface SecurityValues {
  domains: SecurityDomain[]
  /** People with a verified address join without an invite */
  joinByDomain: boolean
  sso: boolean
  /** The identity provider's SAML metadata URL */
  metadataUrl: string
  twoStep: boolean
  /** One of SESSION_LENGTHS */
  sessionLength: string
  /** CIDR ranges, e.g. 203.0.113.0/24 */
  ipRanges: string[]
}

export const SAMPLE_SECURITY: SecurityValues = {
  domains: [{ domain: 'acme.com', verified: true }, { domain: 'acme.io', verified: false }],
  joinByDomain: true,
  sso: true,
  metadataUrl: 'https://acme.okta.com/app/exk4p2/sso/saml/metadata',
  twoStep: false,
  sessionLength: '30 days',
  ipRanges: [],
}

const EMPTY_SECURITY: SecurityValues = { ...SAMPLE_SECURITY, domains: [], joinByDomain: false, sso: false, metadataUrl: '' }

const SESSION_LENGTHS: SelectOption[] = ['1 day', '7 days', '14 days', '30 days', '90 days'].map(v => ({ value: v, label: v, icon: 'i-hugeicons-clock-01' }))

const DOMAIN = /^(?!-)[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63})*\.[a-z]{2,}$/i
const CIDR = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\/(?:3[0-2]|[12]?\d))?$/

const clone = (s: SecurityValues): SecurityValues => JSON.parse(JSON.stringify(s))
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
</script>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef, watch } from 'vue'
import Button from '../../buttons/button/Button.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Spinner from '../../feedback/spinner/Spinner.vue'
import Select from '../../inputs/select/Select.vue'
import Switch from '../../inputs/switch/Switch.vue'
import TextField from '../../inputs/text-field/TextField.vue'
import SettingsDanger from '../settings-profile/SettingsDanger.vue'
import SettingsHeading from '../settings-profile/SettingsHeading.vue'
import SettingsLayout from '../settings-profile/SettingsLayout.vue'
import SettingsRow from '../settings-profile/SettingsRow.vue'
import { announce, copyText, type SettingsUser } from '../settings-profile/settings'

const props = withDefaults(defineProps<{
  /** The settings; the sample workspace when left out */
  security?: SecurityValues
  /** Checks a domain's TXT record; resolve true once it is found. By default it waits a moment and says yes */
  verifyDomain?: (domain: string) => Promise<boolean>
  /** Slug used in the Audience URI and ACS URL */
  workspaceSlug?: string
  /** The TXT record people add to verify a domain */
  verifyRecord?: string
  user?: SettingsUser
  /** While the settings load: domains, switches, session length, identity provider and IP ranges as gray shapes */
  loading?: boolean
  /** Nothing set up yet: no domains, no IP ranges, SSO and joining off */
  empty?: boolean
}>(), {
  verifyDomain: async () => {
    await wait(1400)
    return true
  },
  workspaceSlug: 'acme',
  verifyRecord: 'workspace-verify=7f3a9c',
})

const emit = defineEmits<{
  /** All settings, whenever something changes: switches and lists at once, the metadata URL on blur */
  save: [security: SecurityValues]
  /** Signing everyone out was confirmed */
  signOutAll: []
  /** A settings page, or "Back to app" */
  navigate: [label: string]
}>()

const v = reactive<SecurityValues>(clone(SAMPLE_SECURITY))
let savedMetadata = ''
watch(() => [props.security, props.empty] as const, ([s, empty]) => {
  Object.assign(v, clone(s ?? (empty ? EMPTY_SECURITY : SAMPLE_SECURITY)))
  savedMetadata = v.metadataUrl
}, { immediate: true })

function save(message?: string) {
  emit('save', clone(v))
  if (message) announce(message)
}

const hasVerified = computed(() => v.domains.some(d => d.verified))
const hasPending = computed(() => v.domains.some(d => !d.verified))
watch(hasVerified, (ok) => {
  // Joining and SSO need a verified domain
  if (!ok && (v.joinByDomain || v.sso)) {
    v.joinByDomain = false
    v.sso = false
  }
})

// Domains
const verifying = ref(new Set<string>())
async function verify(d: SecurityDomain) {
  verifying.value = new Set(verifying.value).add(d.domain)
  try {
    const ok = await props.verifyDomain(d.domain)
    if (ok) {
      d.verified = true
      save(`${d.domain} verified`)
    }
    else {
      announce(`No TXT record on ${d.domain} yet`, 'error')
    }
  }
  catch {
    announce(`Couldn’t check ${d.domain}`, 'error')
  }
  finally {
    const next = new Set(verifying.value)
    next.delete(d.domain)
    verifying.value = next
  }
}
function removeDomain(d: SecurityDomain) {
  v.domains = v.domains.filter(x => x !== d)
  save(`${d.domain} removed`)
}

// The small add forms: a domain or an IP range
type AddKind = 'domain' | 'range'
const adding = ref<AddKind | null>(null)
const draft = ref('')
const domainForm = useTemplateRef<HTMLElement>('domainForm')
const rangeForm = useTemplateRef<HTMLElement>('rangeForm')
async function startAdd(kind: AddKind) {
  adding.value = kind
  draft.value = ''
  await nextTick()
  ;(kind === 'domain' ? domainForm : rangeForm).value?.querySelector('input')?.focus()
}
function cancelAdd() {
  adding.value = null
}
function submitAdd() {
  const value = draft.value.trim().toLowerCase()
  if (!value) return
  if (adding.value === 'domain') {
    if (!DOMAIN.test(value)) return announce(`${value} isn’t a domain`, 'error')
    if (v.domains.some(d => d.domain === value)) return announce(`${value} is already on the list`, 'error')
    v.domains = [...v.domains, { domain: value, verified: false }]
    save(`${value} added – verify it next`)
  }
  else {
    if (!CIDR.test(value)) return announce(`${value} isn’t an IP address or range`, 'error')
    if (v.ipRanges.includes(value)) return announce(`${value} is already on the list`, 'error')
    v.ipRanges = [...v.ipRanges, value]
    save(`${value} added`)
  }
  adding.value = null
}
function removeRange(r: string) {
  v.ipRanges = v.ipRanges.filter(x => x !== r)
  save(`${r} removed`)
}

function setSwitch(key: 'joinByDomain' | 'sso' | 'twoStep', on: boolean, name: string) {
  v[key] = on
  if (key === 'twoStep') save(`Two-step verification ${on ? 'required' : 'optional'}`)
  else save(`${name} ${on ? 'on' : 'off'}`)
}

// Identity provider
const audience = computed(() => `https://app.workspace.ai/saml/${props.workspaceSlug}/metadata`)
const acs = computed(() => `https://app.workspace.ai/saml/${props.workspaceSlug}/acs`)
const copied = ref<string | null>(null)
let copiedTimer: ReturnType<typeof setTimeout> | undefined
async function copy(id: string, text: string) {
  if (!await copyText(text)) return announce('Couldn’t copy', 'error')
  copied.value = id
  announce('Copied')
  clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => (copied.value = null), 1600)
}
const selectAll = (e: FocusEvent) => (e.target as HTMLInputElement).select()
function commitMetadata() {
  if (v.metadataUrl === savedMetadata) return
  if (v.metadataUrl && !/^https:\/\/\S+$/.test(v.metadataUrl)) {
    v.metadataUrl = savedMetadata
    return announce('The metadata URL starts with https://', 'error')
  }
  savedMetadata = v.metadataUrl
  save('Metadata URL saved')
}

function signOutAll() {
  emit('signOutAll')
  announce('Everyone was signed out', 'default')
}
</script>

<template>
  <SettingsLayout active="Security" title="Security" description="Decide who can sign in to your workspace and how." :user="user" @navigate="emit('navigate', $event)">
    <SettingsHeading title="Email domains" description="Verify the domains your team signs in with. Verified domains unlock joining by domain and single sign-on.">
      <template v-if="adding !== 'domain'" #actions>
        <Button variant="secondary" size="sm" icon="i-hugeicons-plus-sign" :disabled="loading" @click="startAdd('domain')">
          Add domain
        </Button>
      </template>
    </SettingsHeading>
    <section v-if="loading" class="sl-card" aria-label="Email domains">
      <SettingsRow v-for="i in 2" :key="i" size="sm" inline aria-hidden="true">
        <template #lead>
          <Skeleton :width="28" :height="28" :radius="8" />
        </template>
        <template #title>
          <Skeleton :width="[120, 100][i - 1]" :height="8" line />
        </template>
      </SettingsRow>
    </section>
    <section v-else-if="v.domains.length || adding === 'domain'" class="sl-card" aria-label="Email domains">
      <SettingsRow v-for="d in v.domains" :key="d.domain" size="sm" class="ss-removable" inline>
        <template #lead>
          <span class="sl-tile" data-size="sm" aria-hidden="true"><UIcon name="i-hugeicons-globe-02" /></span>
        </template>
        <template #title>
          <span class="flex min-w-0 items-center gap-2.5">
            <span class="truncate" :title="d.domain">{{ d.domain }}</span>
            <span class="sl-pill" :data-tone="d.verified ? 'ok' : undefined">{{ d.verified ? 'Verified' : verifying.has(d.domain) ? 'Checking…' : 'Pending' }}</span>
          </span>
        </template>
        <Button v-if="!d.verified" variant="secondary" size="sm" :disabled="verifying.has(d.domain)" @click="verify(d)">
          <Spinner v-if="verifying.has(d.domain)" :size="12" label="Checking" />
          <template v-else>
            Verify
          </template>
        </Button>
        <button type="button" class="sl-icon-btn ss-remove" :aria-label="`Remove ${d.domain}`" title="Remove" @click="removeDomain(d)">
          <UIcon name="i-hugeicons-cancel-01" />
        </button>
      </SettingsRow>
      <form v-if="adding === 'domain'" ref="domainForm" class="ss-add sl-rise" @submit.prevent="submitAdd" @keydown.esc.stop="cancelAdd">
        <TextField v-model="draft" class="w-80" placeholder="acme.com" aria-label="Domain" spellcheck="false" autocomplete="off" />
        <span class="flex items-center gap-2">
          <Button variant="secondary" size="sm" @click="cancelAdd">
            Cancel
          </Button>
          <Button variant="primary" size="sm" type="submit" :disabled="!draft.trim()">
            Add
          </Button>
        </span>
      </form>
      <p v-if="hasPending" class="ss-hint">
        <UIcon name="i-hugeicons-information-circle" />
        <span>Add a TXT record <code class="sl-code">{{ verifyRecord }}</code> to the domain's DNS, then press Verify.</span>
      </p>
    </section>
    <EmptyState v-else class="ss-empty" icon="i-hugeicons-globe-02" title="No domains yet" text="Add your company's domain to unlock joining by domain and SSO.">
      <template #action>
        <Button variant="secondary" size="sm" icon="i-hugeicons-plus-sign" @click="startAdd('domain')">
          Add domain
        </Button>
      </template>
    </EmptyState>

    <section class="sl-card ss-join" aria-label="Joining">
      <SettingsRow title="Join by domain" :description="hasVerified || loading ? 'Anyone with a verified address joins as a member without an invite' : 'Verify a domain first'" :class="{ 'ss-off': !hasVerified && !loading }" inline>
        <Skeleton v-if="loading" :width="32" :height="20" radius="999px" />
        <Switch v-else :model-value="v.joinByDomain" :disabled="!hasVerified" aria-label="Join by domain" @update:model-value="setSwitch('joinByDomain', $event, 'Joining by domain')" />
      </SettingsRow>
    </section>

    <SettingsHeading title="Sign-in" />
    <section class="sl-card" aria-label="Sign-in">
      <SettingsRow title="Require single sign-on (SAML)" :description="hasVerified || loading ? 'Members at a verified domain sign in through your identity provider' : 'Verify a domain before turning on SSO'" :class="{ 'ss-off': !hasVerified && !loading }" inline>
        <Skeleton v-if="loading" :width="32" :height="20" radius="999px" />
        <Switch v-else :model-value="v.sso" :disabled="!hasVerified" aria-label="Require single sign-on (SAML)" @update:model-value="setSwitch('sso', $event, 'Single sign-on')" />
      </SettingsRow>
      <SettingsRow title="Two-step verification" description="Everyone without SSO adds a code from an authenticator app" inline>
        <Skeleton v-if="loading" :width="32" :height="20" radius="999px" />
        <Switch v-else :model-value="v.twoStep" aria-label="Two-step verification" @update:model-value="setSwitch('twoStep', $event, 'Two-step verification')" />
      </SettingsRow>
      <SettingsRow title="Session length" description="How long people stay signed in without activity">
        <Skeleton v-if="loading" :width="160" :height="32" :radius="7" />
        <Select v-else :model-value="v.sessionLength" :options="SESSION_LENGTHS" aria-label="Session length" class="w-40" @update:model-value="v.sessionLength = $event; save('Session length saved')" />
      </SettingsRow>
    </section>

    <template v-if="v.sso || loading">
      <SettingsHeading class="sl-rise" title="Identity provider" description="Copy these into Okta, Entra ID or Google Workspace, then paste the metadata URL they give you." />
      <section class="sl-card sl-rise" aria-label="Identity provider">
        <SettingsRow v-for="f in [{ id: 'audience', title: 'Audience URI', description: 'SP entity ID', value: audience }, { id: 'acs', title: 'ACS URL', description: 'Assertion consumer service', value: acs }]" :key="f.id" :title="f.title" :description="f.description">
          <Skeleton v-if="loading" :width="222" :height="32" :radius="7" />
          <TextField v-else :model-value="f.value" class="w-[222px]" readonly :aria-label="f.title" @focus="selectAll" />
          <Button variant="secondary" size="sm" :icon="copied === f.id ? 'i-hugeicons-tick-02' : 'i-hugeicons-copy-01'" :disabled="loading" :aria-label="`Copy ${f.title}`" @click="copy(f.id, f.value)">
            {{ copied === f.id ? 'Copied' : 'Copy' }}
          </Button>
        </SettingsRow>
        <SettingsRow as="label" title="Metadata URL" description="From your identity provider">
          <Skeleton v-if="loading" :width="260" :height="32" :radius="7" />
          <TextField v-else v-model="v.metadataUrl" class="w-65" placeholder="https://idp.example.com/metadata" spellcheck="false" @blur="commitMetadata" @keydown.enter="($event.target as HTMLInputElement).blur()" />
        </SettingsRow>
      </section>
    </template>

    <SettingsHeading title="IP allowlist" description="Only let people in from these ranges. With none, every network can reach the workspace.">
      <template v-if="adding !== 'range'" #actions>
        <Button variant="secondary" size="sm" icon="i-hugeicons-plus-sign" :disabled="loading" @click="startAdd('range')">
          Add range
        </Button>
      </template>
    </SettingsHeading>
    <section v-if="loading" class="sl-card" aria-label="IP allowlist">
      <SettingsRow size="sm" inline aria-hidden="true">
        <template #title>
          <Skeleton :width="130" :height="8" line />
        </template>
      </SettingsRow>
    </section>
    <section v-else-if="v.ipRanges.length || adding === 'range'" class="sl-card" aria-label="IP allowlist">
      <SettingsRow v-for="r in v.ipRanges" :key="r" size="sm" class="ss-removable" inline>
        <template #lead>
          <span class="sl-tile" data-size="sm" aria-hidden="true"><UIcon name="i-hugeicons-shield-01" /></span>
        </template>
        <template #title>
          <span class="font-mono text-[12.5px]">{{ r }}</span>
        </template>
        <button type="button" class="sl-icon-btn ss-remove" :aria-label="`Remove ${r}`" title="Remove" @click="removeRange(r)">
          <UIcon name="i-hugeicons-cancel-01" />
        </button>
      </SettingsRow>
      <form v-if="adding === 'range'" ref="rangeForm" class="ss-add sl-rise" @submit.prevent="submitAdd" @keydown.esc.stop="cancelAdd">
        <TextField v-model="draft" class="w-80" placeholder="203.0.113.0/24" aria-label="IP address or range" spellcheck="false" autocomplete="off" />
        <span class="flex items-center gap-2">
          <Button variant="secondary" size="sm" @click="cancelAdd">
            Cancel
          </Button>
          <Button variant="primary" size="sm" type="submit" :disabled="!draft.trim()">
            Add
          </Button>
        </span>
      </form>
    </section>
    <EmptyState v-else class="ss-empty" icon="i-hugeicons-shield-01" title="No IP ranges" text="Every network can reach the workspace until you add a range.">
      <template #action>
        <Button variant="secondary" size="sm" icon="i-hugeicons-plus-sign" @click="startAdd('range')">
          Add range
        </Button>
      </template>
    </EmptyState>

    <SettingsHeading title="Danger zone" />
    <section class="sl-card" aria-label="Danger zone">
      <SettingsDanger
        title="Sign out everyone"
        description="Ends every session in the workspace, yours included. People sign in again."
        label="Sign out everyone"
        icon="i-hugeicons-logout-square-01"
        confirm-label="Sign out now"
        :disabled="loading"
        @confirm="signOutAll"
      />
    </section>
  </SettingsLayout>
</template>

<style>
.sl-card.ss-join {
  margin-top: 8px;
}
.est.ss-empty {
  margin-top: 12px;
}
.est.ss-empty + .ss-join {
  margin-top: 8px;
}
.ss-off .sl-row-lead {
  opacity: 0.5;
}
.ss-remove {
  opacity: 0;
  transition: opacity 140ms;
}
.ss-removable:hover .ss-remove,
.ss-remove:focus-visible {
  opacity: 1;
}
@media (pointer: coarse) {
  .ss-remove {
    opacity: 1;
  }
}
.ss-add {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 10px 12px 10px 16px;
}
.ss-hint {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  padding: 10px 16px 12px;
  color: var(--as-muted);
  font-size: 12.5px;
  line-height: 18px;
}
.ss-hint > .iconify {
  flex: none;
  width: 14px;
  height: 14px;
  margin-top: 2px;
}
</style>
