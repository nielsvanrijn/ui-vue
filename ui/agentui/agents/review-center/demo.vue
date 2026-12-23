<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ReviewCenter, { type ReviewCenterHandle } from './ReviewCenter.vue'
import type { ReviewItem } from './review-center'

const MIN = 60_000
const OPENAI = 'i-simple-icons-openai'
const CLAUDE = 'i-logos-claude-icon'
const GH = 'i-simple-icons-github'
const NOTION = 'i-simple-icons-notion'
const STRIPE = 'i-simple-icons-stripe'
// Mono brand marks in sources take the strongest text colour
const INK = 'var(--ui-text-highlighted)'

function queue(now: number): ReviewItem[] {
  return [
    {
      id: 'pr-511',
      title: 'Merge #511 – retries for webhook delivery',
      agent: 'Coder', model: 'GPT-6 Sol', icon: OPENAI,
      type: 'Code change', risk: 'high', confidence: 0.41, createdAt: now - 28 * MIN,
      reasoning: 'Deliveries time out under load – I added retries with backoff. Tests pass.',
      files: [
        {
          path: 'src/webhooks/deliver.ts', added: 3, removed: 2, start: 38,
          diff: [
            '   const endpoint = await getEndpoint(event.accountId);\n-  ',
            { text: 'if (!endpoint) return;', note: 'Removed the null check – paused accounts have no endpoint, so this now throws for them.', source: 'accounts.paused · 214 rows' },
            '\n+  // endpoint is always set for active accounts\n   const body = JSON.stringify(event.payload);\n-  for (let i = 0; i < 3; i++) {\n+  for (let i = 0; ',
            { text: 'i < 10', note: 'Retries went from 3 to 10 with backoff – the last wait is over 2 minutes, longer than the worker\'s 60s timeout.', source: 'queue/worker.ts' },
            '; i++) {\n     const res = await post(endpoint.url, body);\n+    await sleep(250 * 2 ** i);',
          ],
        },
        { path: 'src/webhooks/deliver.test.ts', added: 14, removed: 0 },
        { path: 'src/queue/config.ts', added: 1, removed: 1 },
      ],
      sources: [{ label: 'PR #511', icon: GH, color: INK }, { label: 'CI run 1204', icon: GH, color: INK }],
    },
    {
      id: 'msa-7-2',
      title: 'Redline §7.2 Limitation of liability',
      agent: 'Legal agent', model: 'Opus 5.5', icon: CLAUDE,
      type: 'Contract clause', risk: 'high', confidence: 0.58, createdAt: now - 18 * MIN,
      reasoning: 'Northwind asked for unlimited liability. The playbook caps it at 12 months of fees, so I kept the cap and added the carve-outs they usually accept.',
      body: [
        'Each party\'s total liability under this Agreement is limited to the fees paid in the ',
        { text: '12 months', note: 'The playbook says 12 months, but Northwind\'s last two contracts used 24.', source: 'Playbook · Liability' },
        ' before the claim, except for breaches of confidentiality, ',
        { text: 'gross negligence', note: 'Not one of our standard carve-outs – usually needs a sign-off from Legal.', source: 'Playbook · Carve-outs' },
        ' and indemnity obligations.',
      ],
      sources: [{ label: 'Northwind MSA v3', icon: NOTION, color: INK }, { label: 'Legal playbook', icon: NOTION, color: INK }, { label: 'Deal · $240k', icon: 'i-simple-icons-hubspot', color: '#ff7a59' }],
    },
    {
      id: 'mig-0042',
      title: 'Split customers.name into first and last name',
      agent: 'Data agent', model: 'Opus 5.5', icon: CLAUDE,
      type: 'Migration', risk: 'medium', confidence: 0.64, createdAt: now - 14 * MIN,
      reasoning: 'Billing needs first names for invoices. 48,210 rows; the split takes about 40 seconds.',
      files: [{
        path: 'migrations/0042_split_customer_name.sql', added: 5, removed: 0,
        diff: [
          '@@ -0,0 +1,5 @@\n+ALTER TABLE customers ADD COLUMN first_name text;\n+ALTER TABLE customers ADD COLUMN last_name text;\n+UPDATE customers SET first_name = split_part(name, \' \', 1),\n+  last_name = split_part(name, \' \', 2);\n+ALTER TABLE customers ',
          { text: 'DROP COLUMN name', note: 'Drops the original in the same step – 312 names have three or more parts and would lose them, with no way back.', source: 'SELECT count(*) … 312 rows' },
          ';',
        ],
      }],
      sources: [{ label: 'Ticket BILL-88', icon: NOTION, color: INK }],
    },
    {
      id: 'rotate-keys',
      title: 'Rotate the Stripe API keys',
      agent: 'Ops agent', model: 'Sonnet 5.5', icon: CLAUDE,
      type: 'Plan', risk: 'medium', confidence: 0.72, createdAt: now - 11 * MIN,
      reasoning: 'The current key is 13 months old; the security policy asks for a rotation every 12.',
      steps: [
        { title: 'Create a new restricted key', tool: 'Stripe', icon: STRIPE, color: '#635bff' },
        { title: 'Store it in the vault as STRIPE_KEY_NEXT', tool: 'Vault' },
        { title: 'Deploy api and workers with the new key', tool: 'GitHub Actions', icon: GH, color: INK },
        { title: [{ text: 'Revoke the old key right away', note: 'Workers still finishing a deploy hold the old key for up to 15 minutes – revoking now fails their charges.', source: 'Deploy logs · last rotation' }], tool: 'Stripe', icon: STRIPE, color: '#635bff' },
        { title: 'Post a summary in #ops', tool: 'Slack', icon: 'i-logos-slack-icon' },
      ],
      sources: [{ label: 'Security policy', icon: NOTION, color: INK }],
    },
    {
      id: 'refund-4821',
      title: 'Refund order #4821 for Maya Chen',
      agent: 'Support agent', model: 'Sonnet 5.5', icon: CLAUDE,
      type: 'Refund', risk: 'medium', confidence: 0.62, createdAt: now - 9 * MIN,
      reasoning: 'Her blender arrived cracked – two photos in the ticket. Damaged items are covered within 30 days.',
      fields: [
        { label: 'Amount', value: [{ text: '$184.00', note: 'The order was $164.00 plus $20.00 express shipping. Shipping is only refunded when we caused the delay.', source: 'Refund policy §4' }] },
        { label: 'Order', value: '#4821' },
        { label: 'Card', value: 'Visa •••• 4242' },
      ],
      body: 'Hi Maya, I\'m so sorry your blender arrived cracked. I\'ve refunded the full $184.00 to your Visa – no need to send it back.\n– Ava, Support',
      sources: [{ label: 'Charge ch_3P8x…', icon: STRIPE, color: '#635bff' }, { label: 'Ticket #10293' }],
    },
    {
      id: 'triage-billing',
      title: 'Tag 14 tickets as Billing',
      agent: 'Ops agent', model: 'Haiku 5', icon: CLAUDE,
      type: 'Triage', risk: 'low', confidence: 0.97, createdAt: now - 6 * MIN,
      reasoning: 'All 14 mention an invoice, a charge or a refund in the first message.',
      fields: [{ label: 'Tickets', value: '14' }, { label: 'Tag', value: 'Billing' }],
    },
    {
      id: 'bump-stripe',
      title: 'Bump @stripe/stripe-js to 4.2.1',
      agent: 'Coder', model: 'GPT-6 Mini', icon: OPENAI,
      type: 'Code change', risk: 'low', confidence: 0.95, createdAt: now - 4 * MIN,
      files: [{
        path: 'package.json', added: 1, removed: 1,
        diff: '@@ -24,4 +24,4 @@\n   "dependencies": {\n-    "@stripe/stripe-js": "4.1.0",\n+    "@stripe/stripe-js": "4.2.1",\n     "react": "19.1.0",',
      }],
      sources: [{ label: 'PR #509', icon: GH, color: INK }],
    },
    {
      id: 'release-notes',
      title: 'Post release notes to #announcements',
      agent: 'Marketing agent', model: 'GPT-6 Mini', icon: OPENAI,
      type: 'Slack message', risk: 'low', confidence: 0.91, createdAt: now - 2 * MIN,
      body: 'v4.12 is live – per-seat coupons, a faster pricing page and 9 fixes. Full notes in the changelog.',
      sources: [{ label: '#announcements', icon: 'i-logos-slack-icon' }],
    },
  ]
}

const GEMINI = 'i-simple-icons-googlegemini'

function invoice(now: number): ReviewItem {
  return {
    id: 'inv-2207',
    title: 'Pay INV-2207 from Acme Logistics',
    agent: 'Finance agent', model: 'Gemini 3.8 Pro', icon: GEMINI,
    type: 'Invoice', risk: 'high', confidence: 0.55, createdAt: now,
    reasoning: 'Amount and line items match PO-118. The bank details differ from the last six payments to Acme.',
    fields: [
      { label: 'Amount', value: '$12,480.00' },
      { label: 'Due', value: 'Oct 24' },
      { label: 'IBAN', value: [{ text: 'DE89 •••• 3000', note: 'New IBAN – changed by email two days ago. Confirm it by phone before paying.', source: 'Email from billing@acme-logistics.co' }] },
    ],
    sources: [{ label: 'INV-2207.pdf' }, { label: 'PO-118' }, { label: 'Vendor email' }],
  }
}

// One clock for server and client keeps the waiting times identical on hydration.
const now = ref(Date.now())
const items = ref<ReviewItem[]>(queue(now.value))
const run = ref(0)
const center = ref<ReviewCenterHandle>()
const touched = ref(false)

const CLAUSE = 'Each party\'s total liability under this Agreement is limited to the fees paid in the 12 months before the claim, except for breaches of confidentiality, gross negligence and indemnity obligations.'
const typed = (months: string) => CLAUSE.replace('12 months', `${months} months`).replace('  ', ' ')

// What a reviewer does in the first half minute; it stops as soon as someone takes over
const SCRIPT: [number, (c: ReviewCenterHandle) => void][] = [
  [900, c => c.peek(0)],
  [3200, c => c.peek(1)],
  [4400, c => c.peek(-1)],
  [4600, c => c.reject()],
  [5300, c => c.reject('Too risky')],
  [6300, c => c.peek(0)],
  [7600, c => c.edit(false)],
  [7900, () => items.value.push(invoice(now.value))],
  [8300, c => c.setDraft(typed('1'))],
  [8470, c => c.setDraft(typed(''))],
  [8640, c => c.setDraft(typed('2'))],
  [8810, c => c.setDraft(typed('24'))],
  [9600, c => c.save()],
  [10700, c => c.peek(0)],
  [11900, c => c.reject()],
  [12700, c => c.reject('Not allowed')],
  [13900, c => c.peek(0)],
  [15200, c => c.skip()],
  [16300, c => c.peek(0)],
  [17800, c => c.approve()],
  [18800, c => c.approve()],
  [19700, c => c.approve()],
  [20600, c => c.approve()],
  [21500, c => c.approve()],
  [22400, c => c.approve()],
]
const LOOP = 26_000

let timers: ReturnType<typeof setTimeout>[] = []
function play() {
  timers.forEach(clearTimeout)
  timers = SCRIPT.map(([at, fn]) => setTimeout(() => !touched.value && center.value && fn(center.value), at))
  timers.push(setTimeout(() => {
    if (touched.value) return
    now.value = Date.now()
    items.value = queue(now.value)
    run.value++
    play()
  }, LOOP))
}

onMounted(() => {
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) play()
})
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="mx-auto w-full max-w-[756px] py-8" @pointerdown="touched = true" @keydown="touched = true">
    <ReviewCenter :key="run" ref="center" :items="items" :now="now" :reviewed="24">
      <template #icon="{ item, size }">
        <UIcon :name="item.icon ?? 'i-lucide-bot'" :class="item.icon === GEMINI && 'rvc-demo-gemini'" :style="{ width: `${size}px`, height: `${size}px` }" />
      </template>
    </ReviewCenter>
  </div>
</template>

<style>
/* The mono mark painted with Gemini's blue-to-violet gradient */
.rvc-demo-gemini { background-image: linear-gradient(to top right, #1c7dff, #1c69ff 52%, #b04dff); }
</style>
