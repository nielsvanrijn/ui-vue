<script lang="ts">
import type { SelectOption } from '../../inputs/select/Select.vue'

type PlanId = 'pro' | 'team' | 'business'
type Period = 'monthly' | 'yearly'

interface Feature {
  /** Bold lead-in, e.g. "Workflows:" */
  lead?: string
  text: string
  /** A capped feature: a dash instead of a check */
  limited?: boolean
}

interface Plan {
  id: PlanId
  name: string
  blurb: string
  price: number
  intro?: string
  features: Feature[]
}

const PLANS: Plan[] = [
  {
    id: 'pro',
    name: 'Pro',
    blurb: 'Chat and agents for small teams',
    price: 49,
    features: [
      { text: 'Chat with the leading models in one place' },
      { text: 'Your own agents and skills' },
      { lead: 'Workflows:', text: '2,500 runs per month' },
      { lead: 'Meetings:', text: '10 recordings per member a month', limited: true },
    ],
  },
  {
    id: 'team',
    name: 'Team',
    blurb: 'Chat and agents for your whole team',
    price: 69,
    features: [
      { text: 'Chat with the leading models in one place' },
      { text: 'Your own agents, skills and integrations' },
      { lead: 'Workflows:', text: '2,500 runs per month' },
      { text: 'SSO, SCIM and SAML' },
      { lead: 'Meetings:', text: '10 recordings per member a month', limited: true },
      { lead: 'Apps:', text: 'share each app with up to 5 people', limited: true },
    ],
  },
  {
    id: 'business',
    name: 'Business',
    blurb: 'Unlimited meetings and app sharing, for the whole company',
    price: 89,
    intro: 'Everything in Team, plus:',
    features: [
      { lead: 'Unlimited meetings:', text: 'record, transcribe and sum up every one' },
      { lead: 'Unlimited app sharing:', text: 'with anyone, any group or the whole workspace' },
      { lead: '4× the workflow runs:', text: '10,000 per month' },
      { lead: 'Governance:', text: 'for compliance and access control' },
    ],
  },
]

const COMPARE: { label: string, values: Record<PlanId, string> }[] = [
  { label: 'Models', values: { pro: 'All leading models', team: 'All leading models', business: 'All leading models' } },
  { label: 'Workflow runs', values: { pro: '2,500 / month', team: '2,500 / month', business: '10,000 / month' } },
  { label: 'Meetings', values: { pro: '10 per member', team: '10 per member', business: 'Unlimited' } },
  { label: 'App sharing', values: { pro: '–', team: 'Up to 5 people', business: 'Anyone' } },
  { label: 'SSO, SCIM and SAML', values: { pro: '–', team: 'Included', business: 'Included' } },
  { label: 'Audit log and retention', values: { pro: '–', team: '–', business: 'Included' } },
]

const RUN_TIERS: (SelectOption & { runs: number, price: number })[] = [
  { value: '10k', label: '10k workflow runs / month', runs: 10000, price: 149 },
  { value: '20k', label: '20k workflow runs / month', runs: 20000, price: 279 },
  { value: '40k', label: '40k workflow runs / month', runs: 40000, price: 539 },
  { value: '80k', label: '80k workflow runs / month', runs: 80000, price: 999 },
]

const USAGE = [
  { id: 'seats', label: 'Seats', icon: 'i-hugeicons-user-group', used: 6, of: 10, format: (n: number) => String(n) },
  { id: 'credits', label: 'Credits', icon: 'i-hugeicons-magic-wand-01', used: 34000, of: 50000, format: (n: number) => n.toLocaleString('en-US'), info: 'Model use draws on credits; they reset with every bill' },
  { id: 'storage', label: 'Storage', icon: 'i-hugeicons-database', used: 42.6, of: 100, format: (n: number) => `${n} GB` },
  { id: 'runs', label: 'Agent runs', icon: 'i-hugeicons-ai-brain-01', used: 2310, of: 2500, format: (n: number) => n.toLocaleString('en-US') },
]

const INVOICES = [
  { id: 'INV-2026-0011', total: 294, date: 'Nov 6, 2026' },
  { id: 'INV-2026-0010', total: 294, date: 'Oct 6, 2026' },
  { id: 'INV-2026-0009', total: 245, date: 'Sep 6, 2026' },
  { id: 'INV-2026-0008', total: 245, date: 'Aug 6, 2026' },
]

const RENEWS = 'Dec 6, 2026'
const SEATS = 6
const money = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
</script>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef } from 'vue'
import Button from '../../buttons/button/Button.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Select from '../../inputs/select/Select.vue'
import TextField from '../../inputs/text-field/TextField.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
import SettingsLayout from '../settings-profile/SettingsLayout.vue'
import { announce, type SettingsUser } from '../settings-profile/settings'

defineProps<{
  /** Workspace name, used in the copy */
  workspace?: string
  user?: SettingsUser
  /** While billing loads: plan, upcoming bill, usage, details and invoices as gray shapes */
  loading?: boolean
  /** A new subscription: no invoices yet */
  empty?: boolean
}>()

const emit = defineEmits<{
  /** A settings page ("Members" from Manage members and the seats' +), or "Back to app" */
  navigate: [label: string]
}>()

const plan = ref<PlanId>('pro')
const period = ref<Period>('monthly')
const canceled = ref(false)
const current = computed(() => PLANS.find(p => p.id === plan.value)!)
const others = computed(() => PLANS.filter(p => p.id !== plan.value).slice(-2))
const priceOf = (p: { price: number }) => (period.value === 'yearly' ? Math.round(p.price * 0.8) : p.price)
const PERIODS = [
  { value: 'monthly' as const, label: 'Monthly' },
  { value: 'yearly' as const, label: 'Yearly', badge: '−20%' },
]

// The upcoming bill: seats plus the workflow add-on when it is on
const runs = ref('40k')
const addon = ref(false)
const tier = computed(() => RUN_TIERS.find(t => t.value === runs.value)!)
const bill = computed(() => {
  const lines = [{ label: `${SEATS} seats × ${money(priceOf(current.value))}`, amount: SEATS * priceOf(current.value) * (period.value === 'yearly' ? 12 : 1) }]
  if (addon.value) lines.push({ label: `Workflows, ${tier.value.label.split(' ')[0]} runs`, amount: priceOf(tier.value) * (period.value === 'yearly' ? 12 : 1) })
  return { lines, total: lines.reduce((s, l) => s + l.amount, 0) }
})
const details = ref(false)
const compare = ref(false)

const plansEl = useTemplateRef<HTMLElement>('plansEl')
function explore() {
  plansEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// Plan changes go through checkout; the screen only says so
function choose(p: Plan) {
  announce(`${p.price > current.value.price ? 'Upgrading' : 'Switching'} to ${p.name} – opening checkout`)
}
function setPeriod(p: Period) {
  period.value = p
}
function upgradeAddon() {
  announce(`Workflows Business – ${tier.value.label} – opening checkout`)
}
function setTier(value: string) {
  runs.value = value
  if (addon.value) announce(`Workflows now ${tier.value.label.split(' ')[0]} runs a month`)
}

// Billing address: edited inline
const address = reactive({ email: 'billing@acme.com', company: 'Acme Inc.', address: 'Mariahilfer Straße 1, 1060 Vienna, Austria', vat: '' })
const editing = ref(false)
const draft = reactive({ ...address })
const addressForm = useTemplateRef<HTMLElement>('addressForm')
async function editAddress() {
  Object.assign(draft, address)
  editing.value = true
  await nextTick()
  addressForm.value?.querySelector('input')?.focus()
}
function saveAddress() {
  if (!/^\S+@\S+\.\S+$/.test(draft.email.trim())) return announce('That email doesn’t look right', 'error')
  Object.assign(address, { email: draft.email.trim(), company: draft.company.trim(), address: draft.address.trim(), vat: draft.vat.trim() })
  editing.value = false
  announce('Billing address saved')
}
const ADDRESS_FIELDS = [
  { key: 'email', label: 'Email' },
  { key: 'company', label: 'Company' },
  { key: 'address', label: 'Address' },
  { key: 'vat', label: 'VAT number' },
] as const

// Cancel asks first
const asking = ref(false)
function cancelPlan() {
  canceled.value = true
  asking.value = false
  announce(`Canceled – you keep ${current.value.name} until ${RENEWS}`, 'default')
}
function resume() {
  canceled.value = false
  announce('Subscription resumed')
}
</script>

<template>
  <SettingsLayout class="sb-root" active="Billing" title="Billing" description="See your plan, what you pay and what you've used." :width="880" :user="user" @navigate="emit('navigate', $event)">
    <template #actions>
      <a class="sb-docs" href="#billing-docs" @click.prevent="announce('Billing docs open in a new tab', 'default')">Open docs<UIcon name="i-hugeicons-arrow-up-right-01" /></a>
    </template>

    <!-- Plan, upcoming bill and usage -->
    <section class="sb-summary" aria-label="Current plan" :aria-busy="loading || undefined">
      <div class="sb-plan">
        <div class="sb-plan-head">
          <span class="sb-plan-icon" aria-hidden="true"><UIcon name="i-hugeicons-magic-wand-01" /></span>
          <span v-if="loading" class="grid gap-2" aria-hidden="true">
            <Skeleton :width="80" :height="8" />
            <Skeleton :width="230" :height="8" />
          </span>
          <span v-else class="grid">
            <b>{{ current.name }} plan</b>
            <small>{{ money(priceOf(current)) }} per member / month, billed {{ period }}</small>
          </span>
        </div>
        <span>
          <Button variant="primary" size="sm" @click="explore">
            Explore plans
          </Button>
        </span>
      </div>
      <div class="sb-bill">
        <span class="flex items-center gap-1.5">
          <b>Upcoming bill</b>
          <UIcon name="i-hugeicons-information-circle" class="sb-info" role="img" aria-label="Seats and add-ons for the next period, before tax" title="Seats and add-ons for the next period, before tax" />
        </span>
        <Skeleton v-if="loading" :width="120" :height="8" line="19px" />
        <small v-else>{{ canceled ? `Ends on ${RENEWS}` : `Renews on ${RENEWS}` }}</small>
        <span class="sb-bill-foot">
          <button type="button" class="sb-disclose" :aria-expanded="details" aria-controls="sb-details" :disabled="loading" @click="details = !details">
            Show details<UIcon name="i-hugeicons-arrow-down-01" />
          </button>
          <Skeleton v-if="loading" :width="70" :height="12" radius="999px" />
          <b v-else class="sb-total">{{ canceled ? '$0' : money(bill.total) }}</b>
        </span>
        <div v-if="details && !loading" id="sb-details" class="sb-details sb-rise-300">
          <p v-for="l in bill.lines" :key="l.label">
            <span>{{ l.label }}</span><span>{{ money(l.amount) }}</span>
          </p>
          <p class="sb-details-sum">
            <span>Before tax</span><span>{{ money(bill.total) }}</span>
          </p>
        </div>
      </div>
      <div class="sb-usage">
        <div v-for="u in USAGE" :key="u.id" class="sb-meter">
          <span class="sb-meter-head">
            <UIcon :name="u.icon" class="size-4" />
            <b>{{ u.label }}</b>
            <UIcon v-if="u.info" name="i-hugeicons-information-circle" class="sb-info" role="img" :aria-label="u.info" :title="u.info" />
            <button v-if="u.id === 'seats'" type="button" class="sb-add-seat" aria-label="Add seats" title="Add seats" @click="emit('navigate', 'Members')">
              <UIcon name="i-hugeicons-plus-sign" />
            </button>
          </span>
          <Skeleton v-if="loading" :width="60" :height="8" line="19px" />
          <span v-else class="sb-meter-value"><b>{{ u.format(u.used) }}</b> / {{ u.format(u.of) }}</span>
          <span class="sb-bar" role="img" :aria-label="loading ? 'Loading' : `${Math.round(u.used / u.of * 100)}% used`" :data-high="!loading && u.used / u.of >= 0.9 || undefined">
            <i v-if="!loading" :style="{ width: `${u.used / u.of * 100}%` }" />
          </span>
        </div>
      </div>
    </section>

    <!-- Plans and the add-on -->
    <div id="sb-plans" ref="plansEl" class="sb-head">
      <span>
        <h2>Plans &amp; add-ons</h2>
        <p>Change your plan any time – we prorate the difference.</p>
      </span>
      <SegmentedControl :model-value="period" :options="PERIODS" size="sm" aria-label="Billing period" class="sb-period" @update:model-value="setPeriod" />
    </div>
    <section class="sb-tray" aria-label="Plans">
      <div class="sb-group-head">
        <span class="sb-group-icon" aria-hidden="true"><UIcon name="i-hugeicons-magic-wand-01" /></span>
        <span class="grid">
          <small>Plan</small>
          <b>Chat, agents, meetings &amp; apps</b>
        </span>
        <span class="sb-group-actions">
          <span v-if="!loading" class="sb-seats-note text-(--as-muted)">{{ SEATS }} members</span>
          <Button variant="secondary" size="sm" @click="emit('navigate', 'Members')">
            Manage members
          </Button>
        </span>
      </div>
      <div class="sb-current">
        <Skeleton v-if="loading" :width="24" :height="8" />
        <b v-else>{{ current.name }}</b>
        <span class="sb-tag">{{ canceled ? 'Ends ' + RENEWS : 'Current plan' }}</span>
        <Skeleton v-if="loading" :width="160" :height="8" class="ml-auto" />
        <span v-else class="sb-current-price"><b>{{ money(priceOf(current)) }}</b> per member / month</span>
      </div>
      <div class="sb-cards">
        <article v-for="p in others" :key="p.id" class="sb-card" :data-pick="p.id === 'business' || undefined">
          <h3>{{ p.name }}</h3>
          <p>{{ p.blurb }}</p>
          <b :key="priceOf(p)" class="sb-price">{{ money(priceOf(p)) }}</b>
          <small class="sb-price-note">per member / month · models included</small>
          <span v-if="p.intro" class="sb-intro">{{ p.intro }}</span>
          <ul class="sb-list">
            <li v-for="f in p.features" :key="f.text" :data-limited="f.limited || undefined">
              <span class="sb-mark" aria-hidden="true"><UIcon :name="f.limited ? 'i-hugeicons-minus-sign' : 'i-hugeicons-tick-02'" /></span>
              <span><b v-if="f.lead">{{ f.lead }}</b>{{ f.lead ? ` ${f.text}` : f.text }}</span>
            </li>
          </ul>
          <Button :variant="p.id === 'business' ? 'primary' : 'secondary'" size="sm" class="sb-card-btn" @click="choose(p)">
            {{ p.price > current.price ? 'Upgrade' : 'Switch' }} to {{ p.name }}
          </Button>
        </article>
      </div>
      <p class="sb-byok">
        Using your own model keys? <a href="#byok" class="sl-link" @click.prevent="emit('navigate', 'Models')">See pricing for your own keys</a>
      </p>
      <div class="sb-enterprise">
        <span class="grid min-w-0">
          <b>Enterprise</b>
          <small>For large rollouts: volume pricing, a dedicated deployment and personal support</small>
        </span>
        <Button variant="secondary" size="sm" @click="announce('We\'ll be in touch within a day')">
          Contact sales
        </Button>
      </div>
      <button type="button" class="sb-disclose sb-compare-btn" :aria-expanded="compare" aria-controls="sb-compare" @click="compare = !compare">
        <UIcon name="i-hugeicons-arrow-down-01" />Compare plans
      </button>
      <div v-if="compare" id="sb-compare" class="sb-compare sb-rise-320" role="table" aria-label="Compare plans">
        <div role="row" class="sb-compare-row sb-compare-head">
          <span role="columnheader" />
          <span v-for="p in PLANS" :key="p.id" role="columnheader">{{ p.name }}</span>
        </div>
        <div v-for="row in COMPARE" :key="row.label" role="row" class="sb-compare-row">
          <span role="rowheader">{{ row.label }}</span>
          <span v-for="p in PLANS" :key="p.id" role="cell">{{ row.values[p.id] }}</span>
        </div>
      </div>

      <div class="sb-group-head sb-addon-head">
        <span class="sb-group-icon" aria-hidden="true"><UIcon name="i-hugeicons-workflow-square-03" /></span>
        <span class="grid">
          <small>Add-on</small>
          <b>Workflows</b>
        </span>
        <span class="sb-group-actions">
          <Button variant="secondary" size="sm" @click="emit('navigate', 'Workflows')">
            Manage workflows
          </Button>
        </span>
      </div>
      <div class="sb-cards">
        <article class="sb-card">
          <h3>Starter</h3>
          <b class="sb-price sb-included">Included</b>
          <ul class="sb-list">
            <li><span class="sb-mark" aria-hidden="true"><UIcon name="i-hugeicons-tick-02" /></span><span>2,500 runs / month</span></li>
            <li><span class="sb-mark" aria-hidden="true"><UIcon name="i-hugeicons-tick-02" /></span><span>Model use in workflows is billed at API prices</span></li>
          </ul>
          <Button variant="secondary" size="sm" class="sb-card-btn" :disabled="!addon" @click="addon = false; announce('Back on Workflows Starter', 'default')">
            {{ addon ? 'Switch to Starter' : 'Current plan' }}
          </Button>
        </article>
        <article class="sb-card" data-pick>
          <h3>Business</h3>
          <b :key="priceOf(tier)" class="sb-price">{{ money(priceOf(tier)) }}</b>
          <small class="sb-price-note">per workspace / month</small>
          <Select :model-value="runs" :options="RUN_TIERS" aria-label="Workflow runs" class="sb-tier" @update:model-value="setTier" />
          <ul class="sb-list">
            <li><span class="sb-mark" aria-hidden="true"><UIcon name="i-hugeicons-tick-02" /></span><span>{{ tier.runs.toLocaleString('en-US') }} runs / month</span></li>
            <li><span class="sb-mark" aria-hidden="true"><UIcon name="i-hugeicons-tick-02" /></span><span>Model use in workflows is billed at API prices</span></li>
          </ul>
          <Button variant="secondary" size="sm" class="sb-card-btn" :disabled="addon" @click="upgradeAddon">
            {{ addon ? 'Current plan' : 'Upgrade' }}
          </Button>
        </article>
      </div>
    </section>

    <!-- Billing details -->
    <div class="sb-head">
      <span>
        <h2>Billing details</h2>
        <p>Where the invoices go and how they're paid.</p>
      </span>
    </div>
    <div class="sb-details-grid">
      <section class="sb-box" aria-label="Billing address">
        <header>
          <span class="grid">
            <b>Address</b>
            <small>Shown on every invoice</small>
          </span>
          <button v-if="!editing" type="button" class="sb-box-btn" aria-label="Edit address" title="Edit address" :disabled="loading" @click="editAddress">
            <UIcon name="i-hugeicons-pencil-edit-02" />
          </button>
        </header>
        <form v-if="editing" ref="addressForm" class="sb-address-form sl-rise" @submit.prevent="saveAddress" @keydown.esc.stop="editing = false">
          <TextField v-for="f in ADDRESS_FIELDS" :key="f.key" v-model="draft[f.key]" :aria-label="f.label" :placeholder="f.label" size="sm" />
          <span class="flex justify-end gap-2">
            <Button variant="secondary" size="sm" @click="editing = false">
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit">
              Save
            </Button>
          </span>
        </form>
        <dl v-else>
          <div v-for="f in ADDRESS_FIELDS" :key="f.key">
            <dt>{{ f.label }}</dt>
            <dd v-if="loading">
              <Skeleton :width="f.key === 'address' ? 180 : 120" :height="8" line="19px" />
            </dd>
            <dd v-else :data-empty="!address[f.key] || undefined">
              {{ address[f.key] || 'Not provided' }}
            </dd>
          </div>
        </dl>
      </section>
      <section class="sb-box" aria-label="Payment method">
        <header>
          <span class="grid">
            <b>Payment</b>
            <small>Charged on every renewal</small>
          </span>
          <button type="button" class="sb-box-btn" aria-label="Add payment method" title="Add payment method" :disabled="loading" @click="announce('Opening a secure form to add a card')">
            <UIcon name="i-hugeicons-plus-sign" />
          </button>
        </header>
        <div class="sb-cardline">
          <span class="sb-visa" aria-hidden="true">VISA</span>
          <span v-if="loading" class="grid gap-2" aria-hidden="true">
            <Skeleton :width="110" :height="8" />
            <Skeleton :width="80" :height="6" />
          </span>
          <span v-else class="grid min-w-0">
            <b>Visa •••• 4242</b>
            <small>Expires 08/2028</small>
          </span>
          <span class="sb-tag ml-auto">Default</span>
        </div>
        <p class="sb-secure">
          <UIcon name="i-hugeicons-credit-card" />Cards are stored by our payment provider – never on our servers.
        </p>
      </section>
    </div>

    <!-- History -->
    <div class="sb-head">
      <span>
        <h2>History</h2>
        <p>Your past invoices and payments.</p>
      </span>
    </div>
    <EmptyState v-if="empty && !loading" class="sb-empty" icon="i-hugeicons-file-02" title="No invoices yet" :text="`Your first bill arrives on ${RENEWS}.`">
      <template #action>
        <Button variant="secondary" size="sm" icon="i-hugeicons-view" @click="details = true; explore()">
          Preview first bill
        </Button>
      </template>
    </EmptyState>
    <div v-else class="sb-table" role="table" aria-label="Invoices" :aria-busy="loading || undefined">
      <div role="row" class="sb-tr sb-th">
        <span role="columnheader">Reference</span>
        <span role="columnheader">Total incl. tax</span>
        <span role="columnheader">Date</span>
        <span role="columnheader" aria-label="Status" />
      </div>
      <template v-if="loading">
        <div v-for="i in 4" :key="i" role="row" class="sb-tr" aria-hidden="true">
          <span role="cell"><Skeleton :width="100" :height="8" /></span>
          <span role="cell"><Skeleton :width="40" :height="8" /></span>
          <span role="cell"><Skeleton :width="76" :height="8" /></span>
          <span role="cell" class="sb-td-end"><Skeleton :width="38" :height="20" :radius="5" /></span>
        </div>
      </template>
      <template v-else>
        <div role="row" class="sb-tr" data-upcoming>
          <span role="cell">Upcoming</span>
          <span role="cell">{{ canceled ? '$0' : money(bill.total) }}</span>
          <span role="cell">{{ RENEWS }}</span>
          <span role="cell" class="sb-td-end">
            <span class="sb-tag">Upcoming</span>
            <button type="button" class="sl-icon-btn" aria-label="Preview upcoming invoice" title="Preview" @click="details = true; explore()">
              <UIcon name="i-hugeicons-view" />
            </button>
          </span>
        </div>
        <div v-for="(inv, i) in INVOICES" :key="inv.id" role="row" class="sb-tr sb-in" :style="{ '--i': i }">
          <span role="cell" :title="inv.id">{{ inv.id }}</span>
          <span role="cell">{{ money(inv.total) }}</span>
          <span role="cell">{{ inv.date }}</span>
          <span role="cell" class="sb-td-end">
            <span class="sb-tag" data-tone="paid">Paid</span>
            <button type="button" class="sl-icon-btn" :aria-label="`Download ${inv.id}`" title="Download" @click="announce(`${inv.id}.pdf downloaded`)">
              <UIcon name="i-hugeicons-download-04" />
            </button>
          </span>
        </div>
      </template>
    </div>

    <!-- Cancel asks first -->
    <div class="sb-cancel">
      <Button v-if="canceled" variant="secondary" size="sm" icon="i-hugeicons-arrow-turn-backward" :disabled="loading" @click="resume">
        Resume subscription
      </Button>
      <Button v-else variant="secondary" size="sm" icon="i-hugeicons-cancel-01" :aria-expanded="asking" aria-controls="sb-ask" :disabled="loading" @click="asking = !asking">
        Cancel subscription
      </Button>
      <div v-if="asking" id="sb-ask" class="sb-ask" role="dialog" aria-label="Cancel subscription" @keydown.esc.stop="asking = false">
        <b>Cancel your {{ current.name }} plan?</b>
        <p>You keep everything until {{ RENEWS }}. After that the workspace is read-only and no one is billed.</p>
        <span class="flex justify-end gap-2">
          <Button variant="secondary" size="sm" @click="asking = false">
            Keep plan
          </Button>
          <Button variant="destructive" size="sm" @click="cancelPlan">
            Cancel subscription
          </Button>
        </span>
      </div>
    </div>
  </SettingsLayout>
</template>

<style>
.sb-root .as-root {
  --sb-accent: var(--as-accent);
  --sb-accent-soft: var(--as-accent-soft);
  --sb-high: #e8740e;
  --sb-pick: color-mix(in srgb, var(--as-accent) 20%, transparent);
}
.sb-docs {
  display: flex;
  align-items: center;
  flex: none;
  gap: 4px;
  height: 28px;
  margin-top: 2px;
  color: var(--as-text);
}
.sb-docs:hover {
  color: var(--as-ink);
}
.sb-docs > .iconify {
  width: 14px;
  height: 14px;
}
.sb-info {
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--as-faint);
}

/* Summary: plan and bill side by side, usage below, in a faint tray */
.sb-summary {
  display: grid;
  grid-template-columns: minmax(0, 450fr) minmax(0, 360fr);
  margin-top: 28px;
  padding: 3px;
  border-radius: 14px;
  background: var(--sl-note);
  box-shadow: inset 0 0 0 0.5px var(--as-line);
}
.sb-plan,
.sb-bill {
  display: flex;
  flex-direction: column;
  padding: 18px 20px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.sb-plan {
  justify-content: space-between;
  gap: 20px;
  border-radius: 11px 0 0 11px;
}
.sb-bill {
  gap: 2px;
  border-radius: 0 11px 11px 0;
}
.sb-plan-head {
  display: flex;
  align-items: center;
  gap: 12px;
}
.sb-plan-head b {
  color: var(--as-strong);
  font-size: 15px;
  font-weight: 500;
  line-height: 22px;
}
.sb-plan-head small,
.sb-bill > small {
  color: var(--as-muted);
  font-size: 13px;
}
.sb-plan-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: var(--sb-accent-soft);
  color: var(--sb-accent);
}
.sb-plan-icon > .iconify {
  width: 18px;
  height: 18px;
}
.sb-bill b {
  color: var(--as-strong);
  font-size: 14px;
  font-weight: 500;
}
.sb-bill-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 20px;
}
.sb-total.sb-total {
  font-size: 22px;
  line-height: 28px;
}
.sb-disclose {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  color: var(--as-text);
}
.sb-disclose:hover {
  color: var(--as-ink);
}
.sb-disclose > .iconify {
  width: 14px;
  height: 14px;
  transition: rotate 220ms var(--as-ease);
}
.sb-disclose[aria-expanded="true"] > .iconify {
  rotate: 180deg;
}
.sb-details {
  display: grid;
  gap: 4px;
  margin-top: 10px;
  padding-top: 10px;
  box-shadow: inset 0 0.5px 0 var(--as-line);
}
.sb-details > p {
  display: flex;
  justify-content: space-between;
  margin: 0;
  color: var(--as-muted);
  font-size: 12.5px;
}
.sb-details > .sb-details-sum {
  color: var(--as-ink);
}
.sb-usage {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 20px;
  padding: 16px 18px 14px;
}
.sb-meter {
  display: grid;
  gap: 8px;
}
.sb-meter-head {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  color: var(--as-muted);
}
.sb-meter-head b {
  color: var(--as-ink);
  font-weight: 500;
}
.sb-add-seat {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  margin-left: auto;
  border-radius: 8px;
}
.sb-add-seat:hover {
  background: var(--as-chip);
  color: var(--as-ink);
}
.sb-add-seat > .iconify {
  width: 14px;
  height: 14px;
}
.sb-meter-value {
  color: var(--as-muted);
  font-size: 12.5px;
}
.sb-meter-value b {
  color: var(--as-ink);
  font-weight: 500;
}
.sb-bar {
  display: block;
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--as-chip);
}
.sb-bar > i {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: var(--sb-accent);
}
.sb-bar[data-high] > i {
  background: var(--sb-high);
}

/* Section heads */
.sb-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-top: 44px;
  scroll-margin-top: 24px;
}
.sb-head h2 {
  margin: 0;
  color: var(--as-strong);
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
}
.sb-head p {
  margin: 2px 0 0;
  color: var(--as-muted);
  line-height: 20px;
}
.sb-period {
  margin: -4px;
}

/* Plans tray */
.sb-tray {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 14px;
  padding: 16px;
  border-radius: 16px;
  background: var(--sl-note);
  box-shadow: inset 0 0 0 0.5px var(--as-line);
}
.sb-group-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 2px 2px 4px;
}
.sb-group-head small {
  color: var(--as-muted);
  font-size: 12px;
  line-height: 16px;
}
.sb-group-head b {
  color: var(--as-strong);
  font-size: 15px;
  font-weight: 500;
  line-height: 22px;
}
.sb-group-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--sb-accent);
}
.sb-group-icon > .iconify {
  width: 16px;
  height: 16px;
}
.sb-group-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-left: auto;
}
.sb-addon-head {
  margin-top: 12px;
  padding: 20px 2px 4px;
  box-shadow: inset 0 0.5px 0 var(--as-line);
}
.sb-current {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 18px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.sb-current > b,
.sb-current-price > b {
  color: var(--as-strong);
  font-size: 15px;
  font-weight: 500;
}
.sb-current-price {
  margin-left: auto;
  color: var(--as-muted);
}
.sb-tag {
  display: inline-flex;
  flex: none;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 5px;
  background: var(--sl-pill);
  color: var(--as-text);
  font-size: 11.5px;
  font-weight: 500;
}
.sb-tag[data-tone="paid"] {
  background: var(--sl-ok-bg);
  color: var(--sl-ok);
}
.sb-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.sb-card {
  display: flex;
  flex-direction: column;
  padding: 18px 20px 20px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.sb-card[data-pick] {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  box-shadow: inset 0 0 0 1px var(--sb-pick), 0 1px 2px rgba(0, 0, 0, 0.2);
}
/* Two soft blobs drift slowly behind the highlighted plan */
.sb-card[data-pick]::before,
.sb-card[data-pick]::after {
  content: "";
  position: absolute;
  z-index: -1;
  top: 76%;
  width: 80%;
  height: 70%;
  border-radius: 50%;
  filter: blur(36px);
  pointer-events: none;
  animation: sb-drift 14s ease-in-out infinite alternate;
}
.sb-card[data-pick]::before {
  left: -14%;
  background: var(--as-accent);
  opacity: 0.17;
}
.sb-card[data-pick]::after {
  left: 38%;
  background: #a651f0;
  opacity: 0.13;
  animation-delay: -7s;
}
:where(.dark, [data-theme="dark"]) .sb-card[data-pick]::before {
  opacity: 0.15;
}
:where(.dark, [data-theme="dark"]) .sb-card[data-pick]::after {
  opacity: 0.11;
}
@keyframes sb-drift {
  from {
    translate: -8% 6%;
    scale: 0.92;
  }
  to {
    translate: 10% -4%;
    scale: 1.08;
  }
}
.sb-price {
  animation: sl-rise 320ms var(--as-ease) both;
}
.sb-in {
  animation: sl-rise 420ms var(--as-ease) calc(var(--i, 0) * 35ms) both;
}
.sb-rise-300 {
  animation: sl-rise 300ms var(--as-ease) backwards;
}
.sb-rise-320 {
  animation: sl-rise 320ms var(--as-ease) backwards;
}
.sb-ask {
  transform-origin: bottom left;
  animation: sb-pop 220ms var(--as-ease) backwards;
}
@keyframes sb-pop {
  from {
    opacity: 0;
    transform: scale(0.96) translateY(4px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .sb-card[data-pick]::before,
  .sb-card[data-pick]::after,
  .sb-price,
  .sb-in,
  .sb-rise-300,
  .sb-rise-320,
  .sb-ask {
    animation: none;
  }
}
.sb-card h3 {
  margin: 0;
  color: var(--as-strong);
  font-size: 15px;
  font-weight: 500;
  line-height: 22px;
}
.sb-card > p {
  margin: 2px 0 0;
  color: var(--as-muted);
  line-height: 19px;
}
.sb-price {
  margin-top: 16px;
  color: var(--as-strong);
  font-size: 26px;
  font-weight: 500;
  line-height: 32px;
}
.sb-included {
  margin-top: 4px;
  color: var(--as-muted);
}
.sb-price-note {
  color: var(--as-muted);
  font-size: 12.5px;
}
.sb-intro {
  margin-top: 16px;
  color: var(--as-muted);
}
.sb-list {
  display: grid;
  gap: 8px;
  margin: 14px 0 20px;
  padding: 0;
  list-style: none;
}
.sb-list li {
  display: flex;
  gap: 9px;
  line-height: 19px;
}
.sb-list li b {
  color: var(--as-ink);
  font-weight: 500;
}
.sb-mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 16px;
  height: 16px;
  margin-top: 1.5px;
  border-radius: 50%;
  background: var(--as-chip-hover);
  color: var(--as-ink);
}
.sb-mark > .iconify {
  width: 10px;
  height: 10px;
}
.sb-list li[data-limited] .sb-mark {
  color: var(--as-muted);
}
.sb-card-btn {
  width: 100%;
  margin-top: auto;
}
.sb-tier {
  margin-top: 14px;
}
.sb-tier .selc-trigger {
  width: 100%;
}
.sb-byok {
  margin: 0;
  padding: 0 2px;
  color: var(--as-muted);
}
.sb-byok .sl-link {
  color: var(--as-ink);
}
.sb-enterprise {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 18px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.sb-enterprise b {
  color: var(--as-strong);
  font-size: 15px;
  font-weight: 500;
}
.sb-enterprise small {
  color: var(--as-muted);
  font-size: 13px;
}
.sb-compare-btn {
  align-self: flex-start;
  padding: 0 2px;
}
.sb-compare {
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.sb-compare-row {
  display: grid;
  grid-template-columns: 1.4fr repeat(3, 1fr);
  gap: 12px;
  padding: 10px 18px;
  color: var(--as-ink);
}
.sb-compare-row + .sb-compare-row {
  box-shadow: inset 0 0.5px 0 var(--as-line);
}
.sb-compare-row > [role="rowheader"],
.sb-compare-head {
  color: var(--as-muted);
}
.sb-compare-head {
  font-size: 12px;
}

/* Billing details */
.sb-details-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 14px;
}
.sb-box {
  display: flex;
  flex-direction: column;
  padding: 16px 18px 18px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.sb-box > header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.sb-box > header b {
  color: var(--as-strong);
  font-size: 14px;
  font-weight: 500;
}
.sb-box > header small {
  color: var(--as-muted);
  font-size: 12.5px;
}
.sb-box-btn {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-text);
}
.sb-box-btn:hover {
  color: var(--as-ink);
}
.sb-box-btn > .iconify {
  width: 14px;
  height: 14px;
}
.sb-box dl {
  display: grid;
  gap: 10px;
  margin: 16px 0 0;
}
.sb-box dl > div {
  display: grid;
  grid-template-columns: 110px minmax(0, 1fr);
  gap: 12px;
}
.sb-box dt {
  color: var(--as-muted);
}
.sb-box dd {
  margin: 0;
  color: var(--as-ink);
}
.sb-box dd[data-empty] {
  color: var(--as-faint);
}
.sb-address-form {
  display: grid;
  gap: 8px;
  margin-top: 14px;
}
.sb-cardline {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 16px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--sl-note);
  box-shadow: inset 0 0 0 0.5px var(--as-line);
}
.sb-cardline b {
  color: var(--as-strong);
  font-weight: 500;
}
.sb-cardline small {
  color: var(--as-muted);
  font-size: 12px;
}
.sb-visa {
  display: grid;
  flex: none;
  place-items: center;
  width: 40px;
  height: 26px;
  border-radius: 5px;
  background: #1a1f71;
  color: #fff;
  font-size: 10px;
  font-style: italic;
  font-weight: 700;
}
.sb-secure {
  display: flex;
  gap: 6px;
  margin: auto 0 0;
  padding-top: 16px;
  color: var(--as-muted);
  font-size: 12.5px;
  line-height: 18.5px;
}
.sb-secure > .iconify {
  flex: none;
  width: 14px;
  height: 14px;
  margin-top: 2px;
}

/* History */
.sb-table {
  margin-top: 14px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.sb-tr {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr) 120px;
  align-items: center;
  gap: 12px;
  height: 48px;
  padding: 0 10px 0 18px;
  color: var(--as-ink);
}
.sb-tr > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sb-tr + .sb-tr {
  box-shadow: inset 0 0.5px 0 var(--as-line);
}
.sb-th {
  height: 40px;
  color: var(--as-muted);
  font-size: 12px;
}
.sb-tr[data-upcoming] {
  color: var(--as-muted);
}
.sb-td-end.sb-td-end {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  overflow: visible;
}
.est.sb-empty {
  margin-top: 14px;
}

.sb-cancel {
  position: relative;
  display: inline-flex;
  margin-top: 32px;
}
.sb-ask {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 0;
  z-index: 5;
  width: 320px;
  padding: 14px 14px 12px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card), 0 12px 32px rgba(0, 0, 0, 0.18);
}
.sb-ask > b {
  color: var(--as-strong);
  font-weight: 500;
}
.sb-ask > p {
  margin: 4px 0 12px;
  color: var(--as-muted);
  font-size: 12.5px;
  line-height: 18px;
}

/* Narrow panels: plan, cards and details stack, usage goes two by two */
@container (max-width: 760px) {
  .sb-summary {
    grid-template-columns: 1fr;
  }
  .sb-tray {
    padding: 12px;
  }
  .sb-plan {
    border-radius: 11px 11px 0 0;
  }
  .sb-bill {
    border-radius: 0 0 11px 11px;
  }
  .sb-usage {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .sb-cards,
  .sb-details-grid {
    grid-template-columns: 1fr;
  }
  .sb-tr {
    grid-template-columns: minmax(0, 1fr) auto 104px;
  }
  .sb-tr > :nth-child(3) {
    display: none;
  }
  .sb-head {
    flex-direction: column;
    align-items: flex-start;
    gap: 16px;
  }
  .sb-seats-note {
    display: none;
  }
}
</style>
