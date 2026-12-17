<script setup lang="ts">
import SourceMap from './SourceMap.vue'
import type { SourceDoc } from './source-map'

const docs: SourceDoc[] = [
  {
    id: 'invoice',
    source: { name: 'Gmail', icon: 'i-logos-google-gmail-2020' },
    title: 'Invoice INV-20418 – November retainer',
    meta: 'billing@northwind.example · Nov 30',
    text: 'Hi team,\n\nplease find attached invoice INV-20418 for the November retainer. The total due is $4,280.00, payable by December 15, 2026 by bank transfer to the account ending in 7731.\n\nThanks,\nMara Lindqvist – Northwind Studio',
    fields: [
      { id: 'vendor', label: 'vendor', type: 'string', value: 'Northwind Studio', quote: 'Northwind Studio' },
      { id: 'invoice', label: 'invoice_no', type: 'string', value: 'INV-20418', quote: 'invoice INV-20418' },
      { id: 'amount', label: 'amount', type: 'number', value: '4280.00', quote: '$4,280.00' },
      { id: 'due', label: 'due_date', type: 'date', value: '2026-12-15', quote: 'December 15, 2026' },
      { id: 'account', label: 'account_last4', type: 'string', value: '7731', quote: 'ending in 7731' },
      { id: 'vendor-id', label: 'vendor_id', type: 'string', value: 'V-1182', from: { source: 'Books', icon: 'i-lucide-book-text', tile: '#5fc88a', call: 'vendors.find("Northwind Studio")' } },
      { id: 'po', label: 'po_number', type: 'string' },
    ],
  },
  {
    id: 'ticket',
    source: { name: 'Intercom', icon: 'i-simple-icons-intercom', tile: '#1f8ded', color: '#1f8ded' },
    title: 'My order arrived broken',
    meta: 'Sam Ortega · Order help · 2 min ago',
    text: 'Hey, my order #48213 arrived today and the glass lamp is cracked right down the middle. I\'d like my money back please – I don\'t need a replacement.\n\nYou can reach me at sam.ortega@example.com.',
    fields: [
      { id: 'order', label: 'order_id', type: 'string', value: '48213', quote: '#48213' },
      { id: 'product', label: 'product', type: 'string', value: 'Glass lamp', quote: 'glass lamp' },
      { id: 'issue', label: 'issue', type: 'enum', value: 'damaged', quote: 'cracked' },
      { id: 'refund', label: 'wants_refund', type: 'boolean', value: true, quote: 'I\'d like my money back' },
      { id: 'email', label: 'email', type: 'string', value: 'sam.ortega@example.com', quote: 'sam.ortega@example.com' },
      { id: 'total', label: 'order_total', type: 'number', value: '189.00', from: { source: 'Orders', icon: 'i-lucide-box', tile: '#f28a2e', call: 'orders.get("48213")' } },
      { id: 'photo', label: 'photo_attached', type: 'boolean' },
    ],
  },
  {
    id: 'contract',
    source: { name: 'Acme_MSA_v3.pdf', icon: 'i-lucide-file-text', tile: '#e5484d', solid: true },
    title: 'Master services agreement – §4 Term and fees',
    meta: 'Page 2 of 14',
    text: '4.1 This Agreement starts on January 1, 2027 and runs for an initial term of 24 months.\n4.2 Either party may end it with 60 days\' written notice.\n4.3 Fees rise by no more than 5% per year, on each anniversary of the start date.',
    fields: [
      { id: 'start', label: 'start_date', type: 'date', value: '2027-01-01', quote: 'January 1, 2027' },
      { id: 'term', label: 'term_months', type: 'number', value: 24, quote: '24 months' },
      { id: 'notice', label: 'notice_days', type: 'number', value: 60, quote: '60 days\'' },
      { id: 'cap', label: 'fee_cap_pct', type: 'number', value: 5, quote: '5% per year' },
      { id: 'account', label: 'account_id', type: 'string', value: 'ACME-0042', from: { source: 'CRM', icon: 'i-lucide-user-round', tile: '#a651f0', call: 'accounts.search("Acme")' } },
      { id: 'renew', label: 'auto_renews', type: 'boolean' },
    ],
  },
]
</script>

<template>
  <div class="grid min-h-[520px] grid-cols-[minmax(0,1fr)] place-items-center py-8">
    <SourceMap class="w-[772px] max-w-full" :docs="docs" :model="{ id: 'field-extractor', name: 'Field extractor' }" />
  </div>
</template>
