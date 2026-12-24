<script lang="ts">
export interface GalleryItem {
  id: string
  name: string
  description: string
  /** Strong and soft color of the panel artwork */
  colors: [string, string]
  /** Event that starts a run, shown under the name */
  trigger: string
  /** First step is the newest context note, the rest the older one */
  steps: string[]
  /** Apps the agent works in */
  skills: string[]
  /** Something the agent may not do, used as the compose placeholder */
  guardrail: string
  owner?: string
  stats?: { runs: number, success: number, saved: number, escalated: number }
  /** Ten values between 0 and 18 for the stat sparklines, top is 0 */
  trend?: number[]
}

const SPARKS = [
  [12, 11, 10, 9, 8, 7, 6, 5, 4, 3],
  [10, 6, 15, 11, 7, 3, 12, 8, 4, 13],
  [14, 3, 5, 7, 9, 11, 13, 15, 4, 6],
  [13, 7, 14, 8, 15, 9, 3, 10, 4, 11],
]

export const sampleGalleryItems: GalleryItem[] = [
  { id: 'support', name: 'Support triage', description: 'Sorts new tickets by urgency and routes them to the right team.', colors: ['#a651f0', '#e9dafa'], trigger: 'Ticket created', steps: ['Read the ticket and detect the product area.', 'Set priority from customer plan and sentiment. Assign the team and post a summary in the thread.'], skills: ['Slack', 'HubSpot'], guardrail: 'Cannot close tickets', stats: { runs: 41, success: 97, saved: 6.1, escalated: 7 }, trend: SPARKS[0] },
  { id: 'leads', name: 'Lead enrichment', description: 'Fills in company data for every new lead before sales picks it up.', colors: ['#4fb0fe', '#c7e6ff'], trigger: 'Lead added', steps: ['Look up the company by email domain.', 'Add size, industry and location to the record. Score the lead and notify the owner above 80.'], skills: ['Slack', 'HubSpot'], guardrail: 'Cannot change lead owner', stats: { runs: 64, success: 98, saved: 6.4, escalated: 3 }, trend: SPARKS[1] },
  { id: 'recap', name: 'Meeting recap', description: 'Turns call transcripts into notes, decisions and next steps.', colors: ['#ee3e9e', '#fad0e7'], trigger: 'Call ended', steps: ['Pull the transcript from the recording.', 'Write a short recap with decisions and owners. Create follow-up tasks and share the notes.'], skills: ['Slack', 'HubSpot'], guardrail: 'Cannot email external guests', stats: { runs: 163, success: 95, saved: 8.3, escalated: 1 }, trend: SPARKS[0] },
  { id: 'churn', name: 'Churn watch', description: 'Spots accounts that go quiet and suggests a save play.', colors: ['#f28a2e', '#fed7aa'], trigger: 'Usage drops 30%', steps: ['Compare weekly usage against the last quarter.', 'Check open tickets and recent NPS answers. Draft a check-in for the account manager.'], skills: ['Slack', 'HubSpot'], guardrail: 'Cannot offer discounts', stats: { runs: 183, success: 97, saved: 3.3, escalated: 7 }, trend: SPARKS[2] },
  { id: 'onboarding', name: 'Onboarding coach', description: 'Guides new customers through setup and nudges when they get stuck.', colors: ['#13b3a0', '#d6f1ee'], trigger: 'Workspace created', steps: ['Send a welcome note with the first three steps.', 'Watch for steps that stay open for two days. Offer a short call when setup stalls.'], skills: ['Slack', 'HubSpot'], guardrail: 'Cannot change billing', stats: { runs: 124, success: 98, saved: 4.4, escalated: 4 }, trend: SPARKS[0] },
  { id: 'content', name: 'Content review', description: 'Checks drafts for tone, claims and brand terms before they ship.', colors: ['#4fb0fe', '#e0f1ff'], trigger: 'Draft submitted', steps: ['Check tone against the brand guide.', 'Flag claims that need a source. Suggest fixes inline and tag the author.'], skills: ['Slack', 'HubSpot'], guardrail: 'Cannot publish', stats: { runs: 182, success: 94, saved: 5.2, escalated: 5 }, trend: SPARKS[3] },
  { id: 'release', name: 'Release notes', description: 'Writes customer-facing notes from merged pull requests.', colors: ['#a651f0', '#e6d4fa'], trigger: 'Release tagged', steps: ['Collect merged pull requests since the last tag.', 'Group them into features, fixes and changes. Draft notes in plain language for review.'], skills: ['Slack', 'HubSpot'], guardrail: 'Cannot post without review', stats: { runs: 127, success: 99, saved: 6.7, escalated: 6 }, trend: SPARKS[2] },
]

function hash(s: string) {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

export function sparkPath(item: GalleryItem) {
  const ys = item.trend?.length ? item.trend : SPARKS[hash(item.id) % SPARKS.length]!
  return { d: ys.map((y, i) => `${i ? 'L' : 'M'}${i * 8} ${y}`).join(' '), y: ys[ys.length - 1]! }
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'

const props = withDefaults(defineProps<{
  title?: string
  subtitle?: string
  items?: GalleryItem[]
  /** Panel that starts open, the middle item by default */
  defaultIndex?: number
}>(), {
  title: 'Agents that run your playbook',
  subtitle: 'Give each agent its steps, tools and limits – then let it work inside the tools your team already uses.',
  items: () => sampleGalleryItems,
  defaultIndex: undefined,
})

const n = computed(() => props.items.length)
// Three copies of the items so the strip never runs out; the middle copy is the real one
const panels = computed(() => [0, 1, 2].flatMap(copy => props.items.map((item, i) => ({ item, i, copy, key: `${copy}-${item.id}` }))))

const pos = ref(n.value + Math.min(n.value - 1, Math.max(0, props.defaultIndex ?? Math.floor((n.value - 1) / 2))))
const still = ref(false)
const current = computed(() => ((pos.value % n.value) + n.value) % n.value)
const item = computed(() => props.items[current.value]!)

let settle: ReturnType<typeof setTimeout> | undefined
function go(delta: number) {
  if (!delta) return
  pos.value += delta
  clearTimeout(settle)
  // After the glide, jump back into the middle copy without animating
  settle = setTimeout(() => {
    if (pos.value >= n.value && pos.value < 2 * n.value) return
    still.value = true
    pos.value = n.value + current.value
    nextTick(() => requestAnimationFrame(() => requestAnimationFrame(() => { still.value = false })))
  }, 640)
}
onBeforeUnmount(() => clearTimeout(settle))

function onKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  e.preventDefault()
  go(e.key === 'ArrowLeft' ? -1 : 1)
}

const wantScreen = (index: number, copy: number) => copy === 1 || Math.abs(index - pos.value) <= 1
const initials = (name: string) => name.split(' ').map(w => w[0]).join('').slice(0, 2)
</script>

<template>
  <section class="agc" aria-roledescription="carousel" :aria-label="title" :data-still="still || undefined">
    <header class="agc__head">
      <h2>{{ title }}</h2>
      <p v-if="subtitle">{{ subtitle }}</p>
    </header>

    <div
      class="agc__viewport"
      role="group"
      tabindex="0"
      :aria-label="`Agents, ${current + 1} of ${n} – use the arrow keys to switch`"
      @keydown="onKey"
    >
      <div class="agc__track" :style="{ '--pos': pos }">
        <div
          v-for="(p, index) in panels"
          :key="p.key"
          class="agc__panel"
          :data-open="index === pos || undefined"
          :data-far="Math.abs(index - pos) > 1 || undefined"
          :aria-hidden="p.copy !== 1 || undefined"
          :style="{ '--a': p.item.colors[0], '--b': p.item.colors[1] }"
        >
          <span class="agc__art" aria-hidden="true" />
          <span class="agc__label" aria-hidden="true">{{ p.item.name }}</span>
          <button
            v-if="index !== pos"
            type="button"
            class="agc__hit"
            :tabindex="p.copy === 1 ? 0 : -1"
            :aria-label="`Show ${p.item.name}`"
            @click="go(index - pos)"
          />

          <div
            v-if="wantScreen(index, p.copy)"
            class="agc__screen"
            :aria-label="`${p.item.name} workspace`"
            :aria-hidden="index !== pos || undefined"
            :inert="index !== pos || undefined"
          >
            <div class="agc__bar">
              <span class="agc__brand" aria-hidden="true" />
              <span class="agc__switch">
                <span class="agc__mark" aria-hidden="true" />
                <span class="agc__switch-name">{{ p.item.name }}</span>
                <UIcon name="i-lucide-chevrons-up-down" class="agc__i14" />
              </span>
              <span class="agc__new"><UIcon name="i-hugeicons-add-01" class="agc__i14" />New agent</span>
              <span class="agc__avatar" aria-hidden="true">{{ initials(p.item.owner ?? 'Lena Hart') }}</span>
            </div>

            <div class="agc__page">
              <div class="agc__hero">
                <span class="agc__logo" aria-hidden="true" />
                <span class="agc__sync">3m ago<UIcon name="i-hugeicons-reload" class="agc__i16" /></span>
              </div>
              <h3>{{ p.item.name }}</h3>
              <p class="agc__sub">Triggered by “{{ p.item.trigger }}” · Owner {{ p.item.owner ?? 'Lena Hart' }}</p>

              <div class="agc__kpis">
                <div v-for="k in [
                  { label: 'Runs', value: String(p.item.stats?.runs ?? 120) },
                  { label: 'Success', value: `${p.item.stats?.success ?? 96}%` },
                  { label: 'Time saved', value: `${p.item.stats?.saved ?? 4.2}h` },
                  { label: 'Escalated', value: String(p.item.stats?.escalated ?? 3) },
                ]" :key="k.label">
                  <span>{{ k.label }}</span>
                  <b>{{ k.value }}</b>
                  <svg class="agc__spark" viewBox="-2 0 77 18" preserveAspectRatio="none" aria-hidden="true">
                    <path :d="sparkPath(p.item).d" />
                    <circle cx="72" :cy="sparkPath(p.item).y" r="2.2" />
                  </svg>
                </div>
              </div>

              <div class="agc__tabs">
                <span>Runs</span><span>Tools</span><span data-active>Context</span><span>Settings</span>
              </div>

              <h4>Agent context</h4>
              <p class="agc__hint">Goals, files and rules the agent uses on every run.</p>
              <div class="agc__toolbar">
                <span class="agc__search"><UIcon name="i-hugeicons-search-01" class="agc__i14" />Search context…</span>
                <span class="agc__filter"><UIcon name="i-hugeicons-filter-horizontal" class="agc__i14" />All</span>
              </div>

              <ol class="agc__feed">
                <li class="agc__compose">
                  <span class="agc__avatar" aria-hidden="true">LH</span>
                  <div class="agc__box">
                    <span class="agc__trunc">Add context, e.g. “{{ p.item.guardrail }}”</span>
                    <span class="agc__box-foot">
                      <UIcon name="i-hugeicons-attachment-01" class="agc__i14" />
                      <b>Add context</b>
                    </span>
                  </div>
                </li>
                <li v-if="p.item.steps[0]">
                  <span class="agc__dot"><UIcon name="i-hugeicons-note-edit" class="agc__i14" /></span>
                  <div>
                    <p class="agc__line"><span class="agc__avatar" aria-hidden="true">JW</span><b>Jonas Weber</b> added context · today</p>
                    <p class="agc__card">{{ p.item.steps[0] }}</p>
                  </div>
                </li>
                <li>
                  <span class="agc__dot"><UIcon name="i-hugeicons-sparkles" class="agc__i14" /></span>
                  <p class="agc__line"><span class="agc__avatar" aria-hidden="true">ML</span><b>Mara Lindqvist</b> generated a <u>Weekly summary</u> · 1d ago</p>
                </li>
                <li>
                  <span class="agc__dot"><UIcon name="i-hugeicons-attachment-01" class="agc__i14" /></span>
                  <p class="agc__line">
                    <span class="agc__avatar" aria-hidden="true">ML</span><b>Mara Lindqvist</b> added <u>playbook.pdf</u><i class="agc__ext" data-kind="pdf">PDF</i>
                    and <u>accounts.csv</u><i class="agc__ext" data-kind="csv">CSV</i> · 2d ago
                  </p>
                </li>
                <li v-if="p.item.steps.length > 1">
                  <span class="agc__dot"><UIcon name="i-hugeicons-note-edit" class="agc__i14" /></span>
                  <div>
                    <p class="agc__line"><span class="agc__avatar" aria-hidden="true">JW</span><b>Jonas Weber</b> added context · 2d ago</p>
                    <p class="agc__card">{{ p.item.steps.slice(1).join(' ') }}</p>
                  </div>
                </li>
                <li v-if="p.item.skills.length">
                  <span class="agc__dot"><UIcon name="i-hugeicons-plug-01" class="agc__i14" /></span>
                  <p class="agc__line">
                    Connected
                    <template v-for="(s, si) in p.item.skills" :key="s">
                      <template v-if="si">{{ si === p.item.skills.length - 1 ? ' and ' : ', ' }}</template><u>{{ s }}</u>
                    </template>
                    · 3d ago
                  </p>
                </li>
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="agc__foot">
      <p class="agc__caption" aria-live="polite"><span :key="current" class="agc__fade"><b>{{ item.name }}.</b> {{ item.description }}</span></p>
      <div class="agc__arrows">
        <button type="button" aria-label="Previous agent" @click="go(-1)">
          <UIcon name="i-hugeicons-arrow-left-01" class="agc__i16" />
        </button>
        <button type="button" aria-label="Next agent" @click="go(1)">
          <UIcon name="i-hugeicons-arrow-right-01" class="agc__i16" />
        </button>
      </div>
    </div>
  </section>
</template>

<style>
.agc {
  --agc-strong: #000;
  --agc-text: rgba(0, 0, 0, 0.88);
  --agc-soft: rgba(0, 0, 0, 0.61);
  --agc-muted: rgba(0, 0, 0, 0.45);
  --agc-faint: rgba(0, 0, 0, 0.27);
  --agc-fill: rgba(0, 0, 0, 0.04);
  --agc-tabs: rgba(0, 0, 0, 0.05);
  --agc-sheet: #fff;
  --agc-raised: #fff;
  --agc-line: rgba(0, 0, 0, 0.06);
  --agc-under: rgba(0, 0, 0, 0.16);
  --agc-ink: rgba(0, 0, 0, 0.88);
  --agc-on-ink: #fcfcfc;
  --agc-accent: #0070d6;
  --agc-hair: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --agc-hair-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 2px 4px rgba(0, 0, 0, 0.07);
  --agc-lift: 0 16px 40px -20px rgba(0, 0, 0, 0.16);
  --agc-edge: 0 0 0 0.5px rgba(0, 0, 0, 0.06);
  --agc-sheen: rgba(255, 255, 255, 0.7);
  --agc-base: linear-gradient(#f6f6f7, #ededf0);
  --agc-pdf-bg: rgba(240, 68, 56, 0.1);
  --agc-pdf: #c44037;
  --agc-csv-bg: rgba(95, 200, 138, 0.12);
  --agc-csv: #1e8a4f;
  --agc-ease: cubic-bezier(0.65, 0, 0.25, 1);
  --agc-slim: 104px;
  --agc-gap: 12px;
  --agc-open: min(840px, 100cqw - 232px);
  --agc-inset: 44px;
  container-type: inline-size;
  color: var(--agc-soft);
  font-size: 13px;
  line-height: 20px;
}
.dark .agc, [data-theme="dark"] .agc {
  --agc-strong: #fff;
  --agc-text: rgba(255, 255, 255, 0.88);
  --agc-soft: rgba(255, 255, 255, 0.61);
  --agc-muted: rgba(255, 255, 255, 0.45);
  --agc-faint: rgba(255, 255, 255, 0.27);
  --agc-fill: rgba(255, 255, 255, 0.06);
  --agc-tabs: rgba(255, 255, 255, 0.06);
  --agc-sheet: #1c1c1e;
  --agc-raised: #2c2c2e;
  --agc-line: rgba(255, 255, 255, 0.08);
  --agc-under: rgba(255, 255, 255, 0.2);
  --agc-ink: rgba(255, 255, 255, 0.9);
  --agc-on-ink: #111;
  --agc-accent: #4fb0fe;
  --agc-hair: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);
  --agc-hair-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 2px 4px rgba(0, 0, 0, 0.5);
  --agc-lift: 0 16px 40px -20px rgba(0, 0, 0, 0.6);
  --agc-edge: 0 0 0 0.5px rgba(255, 255, 255, 0.08);
  --agc-sheen: rgba(255, 255, 255, 0.06);
  --agc-base: linear-gradient(#202023, #18181a);
  --agc-pdf-bg: rgba(240, 68, 56, 0.16);
  --agc-pdf: #ff8a80;
  --agc-csv-bg: rgba(95, 200, 138, 0.16);
  --agc-csv: #6fd39a;
}
.agc :where(h2, h3, h4, p, ol) { margin: 0; padding: 0; }
.agc :where(ol) { list-style: none; }
.agc__i14 { width: 14px; height: 14px; flex: none; }
.agc__i16 { width: 16px; height: 16px; flex: none; }

.agc { padding: 8px 0; }
.agc__head { max-width: 560px; margin: 0 auto 32px; text-align: center; padding: 0 20px; }
.agc__head h2 { color: var(--agc-strong); font-size: 24px; line-height: 32px; font-weight: 500; letter-spacing: -0.01em; text-wrap: balance; }
.agc__head p { margin-top: 4px; text-wrap: balance; }

.agc__viewport { overflow: hidden; outline: none; border-radius: 12px; padding: 1px 0; }
.agc__panel[data-open]::after { content: ''; position: absolute; inset: 0; z-index: 3; border-radius: inherit; pointer-events: none; }
.agc__viewport:focus-visible .agc__panel[data-open]::after { box-shadow: inset 0 0 0 2px var(--agc-accent); }
.agc__track {
  display: flex;
  gap: var(--agc-gap);
  height: 560px;
  transform: translateX(calc(50cqw - var(--agc-open) / 2 - var(--pos) * (var(--agc-slim) + var(--agc-gap))));
  transition: transform 0.62s var(--agc-ease);
}
.agc__panel {
  position: relative;
  flex: 0 0 var(--agc-slim);
  overflow: hidden;
  border-radius: 12px;
  box-shadow: var(--agc-edge);
  transition: flex-basis 0.62s var(--agc-ease);
}
.agc__panel[data-open] { flex-basis: var(--agc-open); }
.agc__art {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(118deg, transparent 38%, var(--agc-sheen) 47%, transparent 57%),
    radial-gradient(110% 80% at 0% 0%, color-mix(in srgb, var(--a) 52%, transparent), transparent 60%),
    radial-gradient(90% 70% at 100% 100%, color-mix(in srgb, var(--b) 85%, transparent), transparent 72%),
    radial-gradient(60% 50% at 30% 100%, color-mix(in srgb, var(--a) 20%, transparent), transparent 70%),
    var(--agc-base);
  filter: saturate(0.3);
  transition: filter 0.5s;
}
.agc__panel[data-far] .agc__art { filter: saturate(0.1); }
.agc__panel[data-open] .agc__art, .agc__panel:hover .agc__art { filter: none; }
.agc__label {
  position: absolute;
  left: 50%;
  bottom: 16px;
  translate: -50% 0;
  writing-mode: vertical-rl;
  rotate: 180deg;
  white-space: nowrap;
  font-weight: 500;
  /* Fades back in once its panel has folded; hides at once when it opens */
  transition: opacity 0.4s 0.2s, color 0.2s;
  animation: agc-fade 0.4s ease 0.2s backwards;
}
.agc__panel[data-far] .agc__label { color: var(--agc-muted); }
.agc__panel:hover .agc__label { color: var(--agc-text); }
.agc__panel[data-open] .agc__label { opacity: 0; transition: none; }
.agc__fade { animation: agc-fade 0.42s ease backwards; }
@keyframes agc-fade { from { opacity: 0; } }
.agc__hit { position: absolute; inset: 0; z-index: 2; cursor: pointer; border-radius: inherit; outline: none; }
.agc__hit:focus-visible { box-shadow: inset 0 0 0 2px var(--agc-accent); }

.agc__screen {
  position: absolute;
  top: var(--agc-inset);
  left: var(--agc-inset);
  width: calc(var(--agc-open) - 2 * var(--agc-inset));
  border-radius: 12px;
  background: var(--agc-sheet);
  box-shadow: var(--agc-hair), var(--agc-lift);
  opacity: 0;
  transform: translate(28px, 14px) scale(0.98);
  transition: opacity 0.26s ease, transform 0.42s var(--agc-ease);
}
.agc__panel[data-open] .agc__screen {
  opacity: 1;
  transform: none;
  transition: opacity 0.42s ease 0.26s, transform 0.62s var(--agc-ease) 0.22s;
}
.agc[data-still] :is(.agc__track, .agc__panel, .agc__art, .agc__label, .agc__screen) { transition: none !important; animation: none; }

.agc__bar { display: flex; align-items: center; gap: 12px; height: 52px; padding: 0 12px 0 16px; box-shadow: inset 0 -0.5px 0 var(--agc-line); }
.agc__brand { width: 20px; height: 20px; border-radius: 6px; background: var(--agc-ink); }
.agc__switch, .agc__new, .agc__search, .agc__filter {
  display: inline-flex; align-items: center; height: 28px; border-radius: 6px; font-weight: 500;
}
.agc__switch { gap: 8px; padding: 0 8px 0 6px; color: var(--agc-text); background: var(--agc-sheet); box-shadow: var(--agc-hair); min-width: 0; }
.agc__switch > .agc__i14 { color: var(--agc-muted); }
.agc__switch-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.agc__mark, .agc__logo { background: linear-gradient(135deg, var(--a), var(--b)); box-shadow: inset 0 0 0 0.5px rgba(0, 0, 0, 0.08); }
.agc__mark { width: 16px; height: 16px; border-radius: 5px; flex: none; }
.agc__new { gap: 6px; margin-left: auto; padding: 0 10px 0 8px; background: var(--agc-ink); color: var(--agc-on-ink); white-space: nowrap; }
.agc__avatar {
  display: inline-grid; place-items: center; flex: none; width: 28px; height: 28px; border-radius: 50%;
  background: var(--agc-fill); font-size: 10px; line-height: 10px; font-weight: 500; color: var(--agc-soft);
}

.agc__page { padding: 24px 96px 32px; }
.agc__hero { display: flex; align-items: center; justify-content: space-between; }
.agc__logo { width: 32px; height: 32px; border-radius: 8px; }
.agc__sync { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; line-height: 16px; color: var(--agc-muted); }
.agc__page h3 { margin-top: 12px; color: var(--agc-strong); font-size: 24px; line-height: 32px; font-weight: 500; letter-spacing: -0.01em; }
.agc__sub, .agc__hint { margin-top: 2px; font-size: 12px; line-height: 16px; color: var(--agc-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.agc__kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 24px; margin-top: 24px; }
.agc__kpis > div { display: grid; grid-template-columns: 1fr auto; grid-template-rows: auto auto; column-gap: 8px; align-items: end; }
.agc__kpis span { font-size: 10px; line-height: 16px; font-weight: 500; letter-spacing: 0.05em; text-transform: uppercase; color: var(--agc-muted); }
.agc__kpis b { grid-row: 2; font-weight: 500; color: var(--agc-text); }
.agc__spark { grid-row: 1 / 3; grid-column: 2; width: 48px; height: 18px; align-self: center; fill: var(--agc-soft); }
.agc__spark path { fill: none; stroke: var(--agc-faint); stroke-width: 1.5; stroke-linejoin: round; stroke-linecap: round; }
.agc__tabs { display: inline-flex; max-width: 100%; overflow: hidden; margin-top: 24px; padding: 2px; border-radius: 8px; background: var(--agc-tabs); }
.agc__tabs span { display: inline-flex; align-items: center; height: 28px; padding: 0 12px; border-radius: 6px; font-weight: 500; }
.agc__tabs [data-active] { background: var(--agc-raised); color: var(--agc-text); box-shadow: var(--agc-hair); }
.agc__page h4 { margin-top: 28px; color: var(--agc-strong); font-weight: 500; }
.agc__toolbar { display: flex; gap: 8px; margin-top: 16px; }
.agc__search { flex: 1; gap: 8px; padding: 0 10px 0 8px; font-weight: 400; color: var(--agc-faint); background: var(--agc-sheet); box-shadow: var(--agc-hair); }
.agc__search > .agc__i14 { color: var(--agc-muted); }
.agc__filter { gap: 8px; padding: 0 10px 0 8px; color: var(--agc-text); background: var(--agc-sheet); box-shadow: var(--agc-hair); }
.agc__feed { display: grid; gap: 16px; margin-top: 20px; }
.agc__feed > li { display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 12px; align-items: start; }
.agc__box {
  display: grid; gap: 16px; padding: 10px 8px 8px 12px; border-radius: 10px;
  background: var(--agc-sheet); box-shadow: var(--agc-hair); color: var(--agc-faint);
}
.agc__trunc { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.agc__box-foot { display: flex; align-items: center; justify-content: space-between; color: var(--agc-muted); }
.agc__box-foot b {
  display: inline-flex; align-items: center; height: 28px; padding: 0 10px; border-radius: 6px; font-weight: 500;
  color: var(--agc-text); background: var(--agc-sheet); box-shadow: var(--agc-hair);
}
.agc__dot { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--agc-fill); color: var(--agc-muted); }
.agc__line { padding-top: 4px; color: var(--agc-muted); }
.agc__line .agc__avatar { width: 20px; height: 20px; margin-right: 6px; font-size: 8px; vertical-align: -5px; }
.agc__line b { font-weight: 500; color: var(--agc-text); }
.agc__line u { color: var(--agc-text); text-decoration-color: var(--agc-under); text-underline-offset: 3px; }
.agc__ext { margin-left: 4px; padding: 0 4px; border-radius: 4px; font-size: 10px; line-height: 16px; font-style: normal; font-weight: 500; display: inline-block; background: var(--agc-pdf-bg); color: var(--agc-pdf); }
.agc__ext[data-kind="csv"] { background: var(--agc-csv-bg); color: var(--agc-csv); }
.agc__card { margin-top: 8px; padding: 10px 12px; border-radius: 10px; color: var(--agc-text); background: var(--agc-sheet); box-shadow: var(--agc-hair); }

.agc__foot { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; width: var(--agc-open); margin: 24px auto 0; }
.agc__caption { max-width: 480px; min-height: 40px; }
.agc__caption b { color: var(--agc-strong); font-weight: 500; }
.agc__arrows { display: flex; gap: 8px; flex: none; }
.agc__arrows button {
  display: grid; place-items: center; width: 28px; height: 28px; border-radius: 6px; cursor: pointer;
  color: var(--agc-text); background: var(--agc-sheet); box-shadow: var(--agc-hair); outline: none;
  transition: box-shadow 0.16s, transform 0.16s;
}
.agc__arrows button:hover { box-shadow: var(--agc-hair-hover); }
.agc__arrows button:active { transform: scale(0.96); }
.agc__arrows button:focus-visible { box-shadow: var(--agc-hair), 0 0 0 2px var(--agc-accent); }

@container (max-width: 759px) {
  /* A container can't restyle itself, so the sizes go on its children */
  /* The open panel takes 70% and crops a 640px screen; the slim panels peek beside it */
  .agc > * { --agc-open: 70cqw; --agc-inset: 24px; }
  .agc__head { margin-bottom: 24px; }
  .agc__screen { top: 40px; width: 640px; }
  .agc__page { padding: 24px 40px 32px; }
  .agc__foot { width: auto; margin-inline: 20px; }
}
@media (prefers-reduced-motion: reduce) {
  .agc :is(.agc__track, .agc__panel, .agc__art, .agc__label, .agc__screen, .agc__arrows button) { transition: none !important; }
  .agc :is(.agc__label, .agc__fade) { animation: none; }
}
</style>
