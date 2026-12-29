<script lang="ts">
export interface InvoiceParty { name: string, lines: string[] }

export interface InvoiceLine {
  id: string
  name: string
  qty: number
  /** A negative rate is a discount; not a number shows — and counts as 0 */
  rate: number
  /** 0.2 for 20% */
  tax: number
  /** Lines with a group are listed under a heading */
  group?: string
}

const sampleSeller: InvoiceParty = { name: 'Lumen Labs, Inc.', lines: ['48 Harbour Street', 'Bristol', 'BS1 4RN', 'United Kingdom'] }
const sampleBuyer: InvoiceParty = { name: 'Northwind Logistics GmbH', lines: ['Speicherstraße 12', 'Hamburg', '20457', 'Germany'] }
const sampleLines: InvoiceLine[] = [
  { id: 'plan', name: 'Growth plan', qty: 1, rate: 1250, tax: 0.2 },
  { id: 'seats', name: 'Extra seats', qty: 12, rate: 40, tax: 0.2 },
  { id: 'api', name: 'API calls (per 1k)', qty: 18420, rate: 0.42, tax: 0.2, group: 'Metered usage' },
]

const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const cents = (n: number) => Math.round(n * 100) / 100
</script>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, useId, watch } from 'vue'
import { vAutosize } from '../../../autosize'

const props = withDefaults(defineProps<{
  seller?: InvoiceParty
  buyer?: InvoiceParty
  invoiceNo?: string
  creditNo?: string
  /** Dates shown on both documents; an empty one leaves its line out */
  invoiceDate?: string
  dueDate?: string
  period?: string
  lines?: InvoiceLine[]
  /** A symbol ("$", "£") or an ISO code ("EUR") formatted with Intl */
  currency?: string
  /** Where "Pay online" leads; empty leaves it out */
  payUrl?: string
}>(), {
  seller: () => sampleSeller,
  buyer: () => sampleBuyer,
  invoiceNo: 'INV-2041',
  creditNo: 'CN-0117',
  invoiceDate: '1 Oct 2026',
  dueDate: '31 Oct 2026',
  period: '1 Sep – 30 Sep 2026',
  lines: () => sampleLines,
  currency: '$',
  payUrl: '#',
})

const emit = defineEmits<{
  /** The credited amount per line (excl. tax) and the total incl. tax */
  issue: [credits: Record<string, number>, total: number]
  pdf: [sheet: 'invoice' | 'credit']
}>()

const uid = useId()
const isCode = computed(() => /^[A-Z]{3}$/.test(props.currency))
const fmt = computed(() => (isCode.value
  ? new Intl.NumberFormat('en-US', { style: 'currency', currency: props.currency })
  : new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })))
const symbol = computed(() => (isCode.value
  ? (fmt.value.formatToParts(0).find(p => p.type === 'currency')?.value ?? props.currency)
  : props.currency))
function money(n: number) {
  const neg = n < 0
  const s = isCode.value ? fmt.value.format(Math.abs(n)) : `${props.currency}${fmt.value.format(Math.abs(n))}`
  return neg ? `-${s}` : s
}
const plain = (n: number) => new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)
const qtyFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

const rows = computed(() => props.lines.map(l => ({ ...l, total: ok(l.rate) && ok(l.qty) ? cents(l.qty * l.rate) : 0 })))
const grouped = computed(() => {
  const out: { group?: string, rows: typeof rows.value }[] = []
  for (const r of rows.value) {
    const last = out.at(-1)
    if (last && last.group === r.group) last.rows.push(r)
    else out.push({ group: r.group, rows: [r] })
  }
  return out
})
const sums = (amounts: { total: number, tax: number }[]) => {
  const sub = cents(amounts.reduce((a, r) => a + r.total, 0))
  const tax = cents(amounts.reduce((a, r) => a + r.total * (ok(r.tax) ? r.tax : 0), 0))
  return { sub, tax, total: cents(sub + tax) }
}
const invoice = computed(() => sums(rows.value))

// --- The switch
type Sheet = 'invoice' | 'credit'
const sheet = ref<Sheet>('invoice')
const tabs = ref<Record<Sheet, HTMLElement | null>>({ invoice: null, credit: null })
function show(s: Sheet, focusTab = false) {
  sheet.value = s
  if (focusTab) nextTick(() => tabs.value[s]?.focus())
}
function onTabKey(e: KeyboardEvent) {
  const map: Record<string, Sheet> = { ArrowLeft: 'invoice', Home: 'invoice', ArrowRight: 'credit', End: 'credit' }
  const next = map[e.key]
  if (!next) return
  e.preventDefault()
  show(next, true)
}

// --- Credits: picked lines and their amounts
const picked = reactive<Record<string, boolean>>({})
const amounts = reactive<Record<string, number>>({})
const drafts = reactive<Record<string, string>>({})
watch(rows, (rs) => {
  for (const r of rs) {
    if (!(r.id in picked)) picked[r.id] = r.total !== 0
    amounts[r.id] = Math.min(amounts[r.id] ?? r.total, r.total)
  }
}, { immediate: true })

const issued = ref(false)
const credit = computed(() => sums(rows.value.map(r => ({ total: picked[r.id] ? amounts[r.id] ?? 0 : 0, tax: r.tax }))))

function draftOf(id: string) {
  return drafts[id] ?? plain(picked[id] ? amounts[id] ?? 0 : 0)
}
function commit(id: string) {
  const raw = drafts[id]
  delete drafts[id]
  if (raw == null) return
  const r = rows.value.find(x => x.id === id)!
  const n = Number.parseFloat(raw.replace(/[^\d.-]/g, ''))
  const [lo, hi] = r.total < 0 ? [r.total, 0] : [0, r.total]
  amounts[id] = ok(n) ? cents(Math.max(lo, Math.min(hi, n))) : amounts[id] ?? 0
}
function revert(id: string, e: KeyboardEvent) {
  delete drafts[id]
  ;(e.target as HTMLInputElement).blur()
}
function toggle(id: string) {
  if (issued.value) return
  picked[id] = !picked[id]
}

const issueBtn = ref<HTMLButtonElement>()
const editBtn = ref<HTMLButtonElement>()
function issue() {
  const credits = Object.fromEntries(rows.value.map(r => [r.id, picked[r.id] ? amounts[r.id] ?? 0 : 0]))
  emit('issue', credits, credit.value.total)
  issued.value = true
  nextTick(() => editBtn.value?.focus())
}
function edit() {
  issued.value = false
  nextTick(() => issueBtn.value?.focus())
}
</script>

<template>
  <section class="ivc min-w-0 text-[13px] leading-5 text-(--ivc-text)">
    <div class="flex min-w-0 items-center justify-between gap-2">
      <div class="ivc-seg" role="tablist" aria-label="Document" @keydown="onTabKey">
        <span class="ivc-thumb" aria-hidden="true" :style="{ transform: sheet === 'credit' ? 'translateX(100%)' : undefined }" />
        <button
          v-for="s in (['invoice', 'credit'] as const)"
          :id="`${uid}-tab-${s}`"
          :key="s"
          :ref="(el) => { tabs[s] = el as HTMLElement }"
          type="button"
          role="tab"
          :aria-selected="sheet === s"
          :aria-controls="`${uid}-panel-${s}`"
          :tabindex="sheet === s ? 0 : -1"
          @click="show(s)"
        >
          {{ s === 'invoice' ? 'Invoice' : 'Credit note' }}
        </button>
      </div>
      <div class="flex shrink-0 items-center gap-2">
        <button type="button" class="ivc-btn ivc-pdf" @click="emit('pdf', sheet)">
          <UIcon name="i-lucide-download" class="size-3.5 text-(--ivc-soft)" />
          PDF
        </button>
        <button v-if="sheet === 'invoice'" type="button" class="ivc-btn" @click="show('credit', true)">
          <UIcon name="i-lucide-undo-2" class="size-3.5 text-(--ivc-soft)" />
          Credit invoice
        </button>
      </div>
    </div>

    <div class="ivc-stack mt-3 pt-3">
      <!-- Invoice -->
      <article
        :id="`${uid}-panel-invoice`"
        class="ivc-sheet"
        role="tabpanel"
        :aria-labelledby="`${uid}-tab-invoice`"
        :data-front="sheet === 'invoice' || undefined"
        :aria-hidden="sheet !== 'invoice' || undefined"
        :inert="sheet !== 'invoice' || undefined"
      >
        <div class="ivc-body">
          <header class="ivc-head flex items-start justify-between gap-4">
            <div class="min-w-0">
              <p class="m-0 text-2xl leading-8 font-medium tracking-[-0.01em] text-(--ivc-strong) tabular-nums">{{ money(invoice.total) }}</p>
              <p class="m-0 mt-1 flex min-h-5 flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-4 text-(--ivc-muted)">
                <span v-if="dueDate">Due {{ dueDate }}</span>
                <a v-if="payUrl" :href="payUrl" class="ivc-link font-medium" @click="payUrl === '#' && $event.preventDefault()">Pay online</a>
              </p>
            </div>
            <span class="ivc-brand"><i class="ivc-logo" aria-hidden="true" /><span class="truncate">{{ seller.name }}</span></span>
          </header>

          <div class="ivc-parties mt-8 @max-[559px]:mt-6">
            <div v-for="(p, i) in [seller, buyer]" :key="i" class="min-w-0">
              <p class="ivc-label m-0">{{ i === 0 ? 'From' : 'To' }}</p>
              <p class="m-0 mt-2 font-medium">{{ p.name }}</p>
              <p v-for="l in p.lines" :key="l" class="m-0 text-(--ivc-soft)">{{ l }}</p>
            </div>
          </div>

          <div class="mt-7 @max-[559px]:mt-6">
            <p class="ivc-label m-0">Terms</p>
            <dl class="ivc-terms m-0 mt-2">
              <div><dt>Invoice no</dt><dd><span class="ivc-ref">{{ invoiceNo }}</span></dd></div>
              <div v-if="invoiceDate"><dt>Invoice date</dt><dd>{{ invoiceDate }}</dd></div>
              <div v-if="dueDate"><dt>Due date</dt><dd>{{ dueDate }}</dd></div>
              <div v-if="period"><dt>Billing period</dt><dd>{{ period }}</dd></div>
            </dl>
          </div>

          <table class="ivc-table mt-7 @max-[559px]:mt-6">
            <thead>
              <tr>
                <th>Name</th>
                <th>Qty</th>
                <th class="ivc-num ivc-wide">Rate</th>
                <th class="ivc-num ivc-wide">Tax</th>
                <th class="ivc-num">Price</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="(g, gi) in grouped" :key="gi">
                <tr v-if="g.group" class="ivc-group"><td colspan="5">{{ g.group }}</td></tr>
                <tr v-for="r in g.rows" :key="r.id">
                  <td :class="g.group && 'ps-4!'">{{ r.name }}</td>
                  <td class="text-(--ivc-soft)">{{ qtyFmt.format(r.qty) }}</td>
                  <td class="ivc-num ivc-wide text-(--ivc-soft)">{{ ok(r.rate) ? money(r.rate) : '—' }}</td>
                  <td class="ivc-num ivc-wide text-(--ivc-soft)">{{ Math.round((r.tax || 0) * 100) }}%</td>
                  <td class="ivc-num">{{ money(r.total) }}</td>
                </tr>
              </template>
            </tbody>
          </table>

          <div class="ivc-totals mt-5">
            <div><span>Subtotal</span><span class="text-(--ivc-text)">{{ money(invoice.sub) }}</span></div>
            <div><span>Tax</span><span class="text-(--ivc-text)">{{ money(invoice.tax) }}</span></div>
            <div class="ivc-total"><span class="font-medium text-(--ivc-text)">Total</span><b class="font-medium text-(--ivc-strong)">{{ money(invoice.total) }}</b></div>
          </div>
        </div>
      </article>

      <!-- Credit note -->
      <article
        :id="`${uid}-panel-credit`"
        class="ivc-sheet"
        role="tabpanel"
        :aria-labelledby="`${uid}-tab-credit`"
        :data-front="sheet === 'credit' || undefined"
        :aria-hidden="sheet !== 'credit' || undefined"
        :inert="sheet !== 'credit' || undefined"
      >
        <div class="ivc-body">
          <header class="ivc-head flex items-start justify-between gap-4">
            <div class="min-w-0">
              <p class="m-0 text-2xl leading-8 font-medium tracking-[-0.01em] text-(--ivc-strong)">Credit note</p>
              <p class="m-0 mt-1 flex min-h-5 flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-4 text-(--ivc-muted)">
                <span class="tabular-nums">{{ money(credit.total) }} credited{{ invoiceDate ? ` on ${invoiceDate}` : '' }}</span>
                <span v-if="issued" class="ivc-issued">Issued</span>
              </p>
            </div>
            <span class="ivc-brand"><i class="ivc-logo" aria-hidden="true" /><span class="truncate">{{ seller.name }}</span></span>
          </header>

          <div class="mt-8 @max-[559px]:mt-6">
            <p class="ivc-label m-0">Terms</p>
            <dl class="ivc-terms m-0 mt-2">
              <div><dt>Credit note no</dt><dd><span class="ivc-ref">{{ creditNo }}</span></dd></div>
              <div><dt>Related invoice</dt><dd><button type="button" class="ivc-ref ivc-link" @click="show('invoice', true)">{{ invoiceNo }}</button></dd></div>
              <div v-if="period"><dt>Billing period</dt><dd>{{ period }}</dd></div>
              <div v-if="invoiceDate"><dt>Date of issue</dt><dd>{{ invoiceDate }}</dd></div>
            </dl>
          </div>

          <div class="mt-7 @max-[559px]:mt-6">
            <p class="ivc-label m-0">Lines to credit</p>
            <div class="ivc-crow ivc-crow-head my-1" aria-hidden="true">
              <span class="ivc-cspace" />
              <span class="ivc-cgrow">Name</span>
              <span class="ivc-num ivc-ctotal">Total</span>
              <span class="ivc-num ivc-camt">Credit amount</span>
            </div>
            <div v-for="r in rows" :key="r.id" class="ivc-crow" :data-off="!picked[r.id] || undefined">
              <label class="contents">
                <input
                  type="checkbox"
                  class="peer sr-only"
                  :checked="picked[r.id]"
                  :disabled="issued"
                  @change="toggle(r.id)"
                >
                <span class="ivc-check" aria-hidden="true">
                  <svg viewBox="0 0 12 12" fill="none"><path d="m3 6.2 2 2 4-4.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
                </span>
                <span class="ivc-cname ivc-cgrow min-w-0 truncate">{{ r.name }}</span>
              </label>
              <span class="ivc-num ivc-ctotal text-(--ivc-soft)">{{ money(r.total) }}</span>
              <span class="ivc-num ivc-camt">
                <label class="ivc-amount" :data-disabled="issued || !picked[r.id] || undefined">
                  <span class="text-(--ivc-muted)">{{ symbol }}</span>
                  <input
                    v-autosize
                    :value="draftOf(r.id)"
                    inputmode="decimal"
                    :aria-label="`Credit amount for ${r.name}, up to ${money(r.total)}`"
                    :disabled="issued || !picked[r.id]"
                    @input="drafts[r.id] = ($event.target as HTMLInputElement).value"
                    @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
                    @keydown.esc.prevent="revert(r.id, $event)"
                    @blur="commit(r.id)"
                  >
                </label>
              </span>
            </div>
          </div>

          <div class="ivc-totals mt-5">
            <div><span>Subtotal</span><span class="text-(--ivc-text)">{{ money(credit.sub) }}</span></div>
            <div><span>Tax</span><span class="text-(--ivc-text)">{{ money(credit.tax) }}</span></div>
            <div class="ivc-total"><span class="font-medium text-(--ivc-text)">Adjustment total</span><b class="font-medium text-(--ivc-strong)">{{ money(-credit.total) }}</b></div>
            <div class="text-xs leading-4"><span>Applied to invoice</span><span class="text-(--ivc-soft)">{{ money(-credit.total) }} {{ isCode ? currency : 'USD' }}</span></div>
          </div>

          <div class="mt-6 flex justify-end">
            <button v-if="!issued" ref="issueBtn" type="button" class="ivc-primary" :disabled="credit.total === 0" @click="issue">Issue credit note</button>
            <button v-else ref="editBtn" type="button" class="ivc-btn" @click="edit">Edit credit note</button>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>

<style>
.ivc {
  --ivc-sheet: #fff;
  --ivc-strong: #000;
  --ivc-text: rgba(0, 0, 0, 0.88);
  --ivc-soft: rgba(0, 0, 0, 0.61);
  --ivc-muted: rgba(0, 0, 0, 0.45);
  --ivc-line: rgba(0, 0, 0, 0.06);
  --ivc-track: rgba(0, 0, 0, 0.04);
  --ivc-field: rgba(0, 0, 0, 0.024);
  --ivc-accent: #0070d6;
  --ivc-on-accent: #fff;
  --ivc-primary: rgba(0, 0, 0, 0.88);
  --ivc-primary-hover: rgba(0, 0, 0, 0.78);
  --ivc-on-primary: #fff;
  --ivc-good: #1e8a4f;
  --ivc-good-bg: rgba(95, 200, 138, 0.14);
  --ivc-sh: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --ivc-sh-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 2px 4px rgba(0, 0, 0, 0.07);
  container-type: inline-size;
}
.dark .ivc, [data-theme="dark"] .ivc {
  --ivc-sheet: #1c1c1e;
  --ivc-strong: #fff;
  --ivc-text: rgba(255, 255, 255, 0.88);
  --ivc-soft: rgba(255, 255, 255, 0.61);
  --ivc-muted: rgba(255, 255, 255, 0.45);
  --ivc-line: rgba(255, 255, 255, 0.08);
  --ivc-track: rgba(255, 255, 255, 0.06);
  --ivc-field: rgba(255, 255, 255, 0.04);
  --ivc-accent: #4fb0fe;
  --ivc-on-accent: #111;
  --ivc-primary: rgba(255, 255, 255, 0.9);
  --ivc-primary-hover: #fff;
  --ivc-on-primary: #111;
  --ivc-good: #5fc88a;
  --ivc-good-bg: rgba(125, 207, 159, 0.12);
  --ivc-sh: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);
  --ivc-sh-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 2px 4px rgba(0, 0, 0, 0.45);
}

.ivc-seg { position: relative; display: inline-flex; height: 32px; padding: 2px; border-radius: 8px; background: var(--ivc-track); }
.ivc-seg button {
  position: relative;
  width: 92px;
  border-radius: 6px;
  color: var(--ivc-soft);
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: color 200ms;
}
.ivc-seg button[aria-selected="true"] { color: var(--ivc-text); }
.ivc-thumb {
  position: absolute;
  inset-block: 2px;
  left: 2px;
  width: 92px;
  border-radius: 6px;
  background: var(--ivc-sheet);
  box-shadow: var(--ivc-sh);
  transition: transform 380ms cubic-bezier(0.22, 1, 0.36, 1);
}
.dark .ivc-thumb, [data-theme="dark"] .ivc-thumb { background: #2c2c2e; }
.ivc-btn {
  display: inline-flex;
  height: 28px;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--ivc-sheet);
  box-shadow: var(--ivc-sh);
  color: var(--ivc-strong);
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: box-shadow 160ms, transform 160ms;
  animation: ivc-fade 240ms ease backwards;
}
.ivc-btn:hover { box-shadow: var(--ivc-sh-hover); }
.ivc-btn:active, .ivc-primary:not(:disabled):active { transform: scale(0.98); }
@keyframes ivc-fade { from { opacity: 0; } }
.ivc-primary {
  height: 28px;
  padding: 0 12px;
  border-radius: 6px;
  background: var(--ivc-primary);
  color: var(--ivc-on-primary);
  font-weight: 500;
  cursor: pointer;
  transition: background-color 160ms, opacity 200ms, transform 160ms;
}
.ivc-primary:not(:disabled):hover { background: var(--ivc-primary-hover); }
.ivc-primary:disabled { opacity: 0.4; cursor: default; }
.ivc-seg button:focus-visible, .ivc-btn:focus-visible, .ivc-primary:focus-visible, .ivc-link:focus-visible, .ivc-crow input:focus-visible + .ivc-check {
  outline: 2px solid var(--ivc-accent);
  outline-offset: 2px;
}

/* Both sheets share one grid cell: the one in front sets the pace, the other tucks behind */
.ivc-stack { display: grid; }
.ivc-sheet {
  grid-area: 1 / 1;
  min-width: 0;
  border-radius: 12px;
  background: var(--ivc-sheet);
  box-shadow: var(--ivc-sh);
  transform: translateY(-12px) scale(0.965);
  transform-origin: top center;
  transition: transform 620ms cubic-bezier(0.22, 1, 0.36, 1);
}
.ivc-sheet[data-front] { z-index: 1; transform: none; }
.ivc-body { padding: 32px 36px 28px; opacity: 0; transition: opacity 200ms ease; }
.ivc-sheet[data-front] .ivc-body { opacity: 1; transition: opacity 360ms ease 200ms; }

.ivc-brand { display: inline-flex; min-width: 0; align-items: center; gap: 8px; padding-top: 6px; color: var(--ivc-soft); font-weight: 500; }
.ivc-logo { width: 20px; height: 20px; flex-shrink: 0; border-radius: 50%; background: conic-gradient(from 210deg, #0060e2, #8ab6f5, #0060e2); box-shadow: inset 0 0 0 4px color-mix(in srgb, #0060e2 70%, transparent); position: relative; }
.ivc-logo::after { content: ""; position: absolute; inset: 6px; border-radius: 50%; background: var(--ivc-sheet); }
.ivc-label { font-size: 10px; line-height: 16px; font-weight: 500; letter-spacing: 0.05em; text-transform: uppercase; color: var(--ivc-muted); }
.ivc-link { color: var(--ivc-accent); border-radius: 2px; cursor: pointer; }
.ivc-ref { color: var(--ivc-accent); font-weight: 500; letter-spacing: 0.02em; }
.ivc-parties { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; }
.ivc-terms { display: flex; flex-direction: column; gap: 4px; }
.ivc-terms > div { display: flex; gap: 12px; }
.ivc-terms dt { width: 140px; flex-shrink: 0; color: var(--ivc-muted); }
.ivc-terms dd { margin: 0; min-width: 0; }

.ivc-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.ivc-table th {
  height: 32px;
  padding: 0 0 8px 12px;
  vertical-align: bottom;
  box-shadow: inset 0 -0.5px 0 var(--ivc-line);
  font-size: 10px;
  line-height: 16px;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  text-align: start;
  color: var(--ivc-muted);
}
.ivc-table td { padding: 10px 0 10px 12px; vertical-align: top; }
.ivc-table th:first-child, .ivc-table td:first-child { padding-inline-start: 0; }
.ivc-table tbody tr:first-child td { padding-top: 14px; }
.ivc-table .ivc-num { text-align: end; }
.ivc-group td { height: 40px; padding: 10px 0 2px !important; vertical-align: middle; font-size: 12px; line-height: 16px; font-weight: 500; }

.ivc-totals { display: flex; flex-direction: column; gap: 6px; width: 280px; max-width: 100%; margin-inline-start: auto; color: var(--ivc-muted); font-variant-numeric: tabular-nums; }
.ivc-totals > div { display: flex; justify-content: space-between; gap: 16px; }
.ivc-totals > .ivc-total { margin-top: 6px; padding-top: 12px; box-shadow: inset 0 0.5px 0 var(--ivc-line); }
.ivc-issued { padding: 0 6px; border-radius: 4px; background: var(--ivc-good-bg); color: var(--ivc-good); font-size: 11px; line-height: 18px; font-weight: 500; animation: ivc-pop 260ms cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes ivc-pop { from { opacity: 0; transform: scale(0.9); } }

/* Each row shares its space like the original: the name and the amount grow 5:4 around the total */
.ivc-crow {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 48px;
  font-variant-numeric: tabular-nums;
}
.ivc-crow-head { min-height: 32px; box-shadow: inset 0 -0.5px 0 var(--ivc-line); font-size: 12px; line-height: 16px; color: var(--ivc-muted); }
.ivc-crow-head .ivc-num { color: var(--ivc-soft); }
.ivc-crow .ivc-num { text-align: end; }
.ivc-cspace { flex: none; width: 16px; }
.ivc-cgrow { flex: 5 1 0; }
.ivc-camt { flex: 4 1 0; min-width: 0; }
.ivc-ctotal { flex: none; }
.ivc-crow[data-off] .ivc-cname, .ivc-crow[data-off] .ivc-ctotal { opacity: 0.45; }
.ivc-check {
  display: grid;
  flex: none;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 4px;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ivc-strong) 22%, transparent);
  color: var(--ivc-on-accent);
  cursor: pointer;
  transition: background-color 180ms, box-shadow 180ms;
}
.ivc-crow input:checked + .ivc-check { background: var(--ivc-accent); box-shadow: 0 0 0 0.5px var(--ivc-accent); }
.ivc-crow input:disabled + .ivc-check { cursor: default; }
.ivc-check svg { width: 12px; height: 12px; }
.ivc-check svg { stroke-dasharray: 20; stroke-dashoffset: 20; transition: stroke-dashoffset 260ms ease; }
.ivc-crow input:checked + .ivc-check svg { stroke-dashoffset: 0; }
.ivc-cname { cursor: pointer; }
.ivc-amount {
  display: inline-flex;
  height: 28px;
  width: 120px;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  padding: 0 8px;
  border-radius: 6px;
  background: var(--ivc-field);
  color: var(--ivc-text);
  transition: box-shadow 160ms, background-color 160ms, opacity 200ms;
}
.ivc-amount input { field-sizing: content; width: auto; min-width: 3ch; max-width: 100%; text-align: end; background: none; outline: none; color: inherit; font: inherit; }
.ivc-amount:focus-within { box-shadow: 0 0 0 2px var(--ivc-accent); }
.ivc-amount[data-disabled] { opacity: 0.5; }

@container (max-width: 559px) {
  .ivc-parties { grid-template-columns: minmax(0, 1fr); }
  .ivc-table .ivc-wide { display: none; }
  .ivc-ctotal { display: none; }
  .ivc-body { padding: 20px 16px 16px; }
  .ivc-pdf { display: none; }
  .ivc-head { flex-direction: column-reverse; gap: 12px; }
  .ivc-brand { padding-top: 0; }
  .ivc-parties { gap: 16px; }
}
@media (pointer: coarse) {
  .ivc-btn, .ivc-primary, .ivc-amount { height: 36px; }
  .ivc-seg { height: 40px; }
  .ivc-check { width: 20px; height: 20px; }
  .ivc-cspace { width: 20px; }
}
@media (prefers-reduced-motion: reduce) {
  .ivc-sheet, .ivc-body, .ivc-thumb, .ivc-check svg, .ivc-btn, .ivc-primary { transition: none; }
  .ivc-btn, .ivc-issued { animation: none; }
}
</style>
