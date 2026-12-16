<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ExtractionReview from './ExtractionReview.vue'
import type { FailureCase, ReviewDoc } from './extraction'

const intercom = { name: 'Intercom', icon: 'i-simple-icons-intercom', color: '#1f8ded' }
const gmail = { name: 'Gmail', icon: 'i-logos-google-gmail' }
const pdf = { name: 'Acme_MSA_v3.pdf', icon: 'i-lucide-file-text', color: '#e5484d', solid: true }
const orders = { source: 'Orders', icon: 'i-lucide-package', color: '#f97316', solid: true }
const crm = { source: 'CRM', icon: 'i-lucide-user-round', color: '#8b5cf6', solid: true }
const books = { source: 'Books', icon: 'i-lucide-book-open', color: '#22c55e', solid: true }

const docs: ReviewDoc[] = [
  {
    id: 'order',
    short: 'Broken lamp',
    source: intercom,
    title: 'My order arrived broken',
    meta: 'Sam Ortega · Order help · 2 min ago',
    text: 'Hey, my order #48213 arrived today and the glass lamp is cracked right down the middle. I\'d like my money back please – I don\'t need a replacement.\n\nYou can reach me at sam.ortega@example.com.',
    fields: [
      { id: 'order', label: 'order_id', type: 'string', value: '48213', quote: '#48213' },
      { id: 'product', label: 'product', type: 'string', value: 'Glass lamp', quote: 'glass lamp' },
      { id: 'issue', label: 'issue', type: 'enum', value: 'damaged', quote: 'cracked' },
      { id: 'refund', label: 'wants_refund', type: 'boolean', value: 'true', quote: 'I\'d like my money back' },
      { id: 'email', label: 'email', type: 'string', value: 'sam.ortega@example.com', quote: 'sam.ortega@example.com' },
      { id: 'total', label: 'order_total', type: 'number', value: '189.00', from: { ...orders, call: 'orders.get("48213")', record: 'Order #48213 · $189.00' } },
      { id: 'tier', label: 'customer_tier', type: 'enum', value: 'gold', from: { ...crm, call: 'contacts.find("sam.ortega@…")', record: 'Sam Ortega · Gold since 2023' } },
    ],
  },
  {
    id: 'invoice',
    short: 'Invoice INV-20418',
    source: gmail,
    title: 'Invoice INV-20418 – November retainer',
    meta: 'billing@northwind.example · Nov 30',
    text: 'Hi team,\n\nplease find attached invoice INV-20418 for the November retainer. The total due is $4,280.00, payable by December 15, 2026 by bank transfer to the account ending in 7731.\n\nThanks,\nMara Lindqvist – Northwind Studio',
    fields: [
      { id: 'vendor', label: 'vendor', type: 'string', value: 'Northwind Studio', quote: 'Northwind Studio' },
      { id: 'invoice', label: 'invoice_no', type: 'string', value: 'INV-20418', quote: 'invoice INV-20418' },
      { id: 'amount', label: 'amount', type: 'number', value: '4280.00', quote: '$4,280.00' },
      { id: 'due', label: 'due_date', type: 'date', value: '2026-12-15', quote: 'December 15, 2026' },
      { id: 'vendor-id', label: 'vendor_id', type: 'string', value: 'V-1182', from: { ...books, call: 'vendors.find("Northwind Studio")', record: 'Northwind Studio · V-1182' } },
      { id: 'po', label: 'po_number', type: 'string' },
    ],
  },
  {
    id: 'msa',
    short: 'Acme MSA v3',
    source: pdf,
    title: 'Master services agreement – §4 Term and fees',
    meta: 'Page 2 of 14',
    text: '4.1 This Agreement starts on January 1, 2027 and runs for an initial term of 24 months.\n4.2 Either party may end it with 60 days\' written notice.\n4.3 Fees rise by no more than 5% per year, on each anniversary of the start date.',
    fields: [
      { id: 'start', label: 'start_date', type: 'date', value: '2027-01-01', quote: 'January 1, 2027' },
      { id: 'term', label: 'term_months', type: 'number', value: '24', quote: '24 months' },
      { id: 'notice', label: 'notice_days', type: 'number', value: '60', quote: '60 days\'' },
      { id: 'account', label: 'account_id', type: 'string', value: 'ACME-0042', from: { ...crm, call: 'accounts.find("Acme")', record: 'Acme Corp · ACME-0042' } },
      { id: 'owner', label: 'account_owner', type: 'string', value: 'Lena Park', from: { ...crm, call: 'accounts.owner("ACME-0042")', record: 'Lena Park · Account owner' } },
      { id: 'renews', label: 'auto_renews', type: 'boolean' },
    ],
  },
]

const cases: FailureCase[] = [
  { id: 'vendor', field: 'vendor_id', source: 'Books', wrong: 'V-1128', right: 'V-1182', reason: 'Wrong record', lesson: 'Match the Books record to the input before taking vendor_id', logo: books, avoided: 6 },
  { id: 'plan', field: 'plan', source: 'CRM', wrong: 'Starter', right: 'Growth', reason: 'Out of date', lesson: 'Check when CRM last updated plan before trusting it', logo: crm, avoided: 3 },
]

// Laid out at 1200px like a full-width page, then scaled to the preview
const WIDTH = 1200
const frame = ref<HTMLElement>()
const inner = ref<HTMLElement>()
const scale = ref(1)
const height = ref<number>()
let ro: ResizeObserver | undefined
onMounted(() => {
  const fit = () => {
    scale.value = Math.min(1, (frame.value?.offsetWidth ?? WIDTH) / WIDTH)
    height.value = (inner.value?.offsetHeight ?? 0) * scale.value
  }
  ro = new ResizeObserver(fit)
  if (frame.value) ro.observe(frame.value)
  if (inner.value) ro.observe(inner.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div ref="frame" class="w-full overflow-hidden py-6" :style="height ? { height: `${height + 48}px` } : undefined">
    <div ref="inner" class="origin-top-left" :style="{ width: `${WIDTH}px`, transform: `scale(${scale})` }">
      <ExtractionReview :docs="docs" :model="{ id: 'field-extractor', name: 'Field extractor' }" :cases="cases" />
    </div>
  </div>
</template>
