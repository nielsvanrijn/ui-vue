<script setup lang="ts">
import HoverCard from './HoverCard.vue'

interface Agent { kind: 'agent', name: string, sub: string, about: string, status: string, week: string, href: string, mark: number[], busy: boolean }
interface File { kind: 'code' | 'csv', name: string, sub: string, line: string, href: string }

// A 3×3 pixel mark per agent: which pixels are lit
const SCOUT = [0, 1, 0, 1, 1, 1, 1, 1, 1]
const LEDGER = [1, 1, 1, 1, 1, 1, 1, 0, 1]

const scout: Agent = {
  kind: 'agent',
  name: 'Scout',
  sub: 'Research agent · claude-sonnet-4.5',
  about: 'Reads new issues, finds the cause and drafts a fix for the billing team.',
  status: 'Running · 2/3 tasks',
  week: '41 runs · $12.40',
  href: '#agents/scout',
  mark: SCOUT,
  busy: true,
}
const ledger: Agent = {
  kind: 'agent',
  name: 'Ledger',
  sub: 'Finance agent · gpt-5-mini',
  about: 'Sums up spend per model and team every Monday and flags anything unusual.',
  status: 'Idle · last run 14m ago',
  week: '9 runs · $1.85',
  href: '#agents/ledger',
  mark: LEDGER,
  busy: false,
}
const exportTs: File = { kind: 'code', name: 'export.ts', sub: 'billing-api/src/export.ts', line: '+42 −7 · 3.1 KB · by Scout', href: '#files/export' }
const report: File = { kind: 'csv', name: 'cost-report-w45.csv', sub: 'finance/reports/cost-report-w45.csv', line: '1,284 rows · 48 KB · by Ledger', href: '#files/report' }

const feed = [
  { agent: scout, text: 'opened a fix for', file: exportTs, when: '2m', open: true },
  { agent: ledger, text: 'finished the weekly report', file: report, when: '14m' },
  { agent: scout, text: 'is drafting replies to 14 support tickets', when: '1h' },
]

const delay = (i: number) => `${((i % 3) + Math.floor(i / 3)) * 120}ms`
</script>

<template>
  <div class="hcd">
    <section class="hcd__card" aria-label="Activity">
      <header class="hcd__head">
        <h3 class="hcd__title">
          Activity
        </h3>
      </header>
      <ul class="hcd__feed">
        <li v-for="(e, n) in feed" :key="n" class="hcd__entry">
          <span class="hcd__mark" :data-busy="e.agent.busy || undefined" aria-hidden="true">
            <i v-for="(on, i) in e.agent.mark" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: delay(i) }" />
          </span>
          <div class="hcd__text">
            <HoverCard :width="288" :default-open="e.open">
              <a class="hcd__link" :href="e.agent.href">{{ e.agent.name }}</a>
              <template #content>
                <div class="hcd__preview">
                  <div class="hcd__who">
                    <span class="hcd__tile">
                      <span class="hcd__mark" :data-busy="e.agent.busy || undefined" aria-hidden="true">
                        <i v-for="(on, i) in e.agent.mark" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: delay(i) }" />
                      </span>
                    </span>
                    <span class="hcd__names">
                      <span class="hcd__name">{{ e.agent.name }}</span>
                      <span class="hcd__sub">{{ e.agent.sub }}</span>
                    </span>
                  </div>
                  <p class="hcd__about">
                    {{ e.agent.about }}
                  </p>
                  <dl class="hcd__facts">
                    <div><dt>Status</dt><dd>{{ e.agent.status }}</dd></div>
                    <div><dt>This week</dt><dd>{{ e.agent.week }}</dd></div>
                  </dl>
                  <a class="hcd__open" :href="e.agent.href">Open agent<UIcon name="i-lucide-arrow-up-right" class="size-3.5" /></a>
                </div>
              </template>
            </HoverCard>
            {{ ` ${e.text}` }}
            <template v-if="e.file">
              {{ ' ' }}
              <HoverCard :width="288">
                <a class="hcd__link hcd__link--file" :href="e.file.href">{{ e.file.name }}</a>
                <template #content>
                  <div class="hcd__preview">
                    <div class="hcd__who">
                      <span class="hcd__tile" :data-kind="e.file.kind">
                        <UIcon :name="e.file.kind === 'code' ? 'i-lucide-file-code-corner' : 'i-lucide-file-spreadsheet'" mode="svg" class="size-4" />
                      </span>
                      <span class="hcd__names">
                        <span class="hcd__name">{{ e.file.name }}</span>
                        <span class="hcd__sub">{{ e.file.sub }}</span>
                      </span>
                    </div>
                    <p class="hcd__line">
                      {{ e.file.line }}
                    </p>
                  </div>
                </template>
              </HoverCard>
            </template>
          </div>
          <span class="hcd__when">{{ e.when }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>

<style>
.hcd {
  --hcd-card: #ffffff;
  --hcd-card-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --hcd-ink: rgba(0, 0, 0, 0.88);
  --hcd-strong: #000000;
  --hcd-text: rgba(0, 0, 0, 0.61);
  --hcd-muted: rgba(0, 0, 0, 0.45);
  --hcd-faint: rgba(0, 0, 0, 0.27);
  --hcd-line: rgba(0, 0, 0, 0.06);
  --hcd-tile: rgba(0, 0, 0, 0.035);
  --hcd-wash: rgba(0, 0, 0, 0.02);
  --hcd-button: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --hcd-mark: rgba(0, 96, 226, 0.78);
  --hcd-focus: rgba(0, 96, 226, 0.7);

  display: grid;
  grid-template-columns: minmax(0, 420px);
  place-content: center;
  width: 100%;
  /* Room below the card for the open preview */
  min-height: 396px;
  box-sizing: border-box;
  font-size: 13px;
  line-height: 20px;
  color: var(--hcd-ink);
  -webkit-font-smoothing: antialiased;
  align-content: start;
}
.dark .hcd {
  --hcd-card: #141416;
  --hcd-card-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --hcd-ink: rgba(255, 255, 255, 0.9);
  --hcd-strong: #ffffff;
  --hcd-text: rgba(255, 255, 255, 0.62);
  --hcd-muted: rgba(255, 255, 255, 0.46);
  --hcd-faint: rgba(255, 255, 255, 0.28);
  --hcd-line: rgba(255, 255, 255, 0.08);
  --hcd-tile: rgba(255, 255, 255, 0.06);
  --hcd-wash: rgba(255, 255, 255, 0.04);
  --hcd-button: 0 0 0 0.5px rgba(255, 255, 255, 0.12);
  --hcd-mark: rgba(77, 141, 255, 0.85);
  --hcd-focus: rgba(77, 141, 255, 0.8);
}
.dark .hcd__tile { color: rgba(255, 255, 255, 0.6); }

.hcd__card { box-sizing: border-box; min-width: 0; padding: 4px 0 8px; border-radius: 10px; background: var(--hcd-card); box-shadow: var(--hcd-card-shadow); }
.hcd__head { display: flex; align-items: center; height: 40px; padding: 0 16px; }
.hcd__title { margin: 0; font-size: 10px; line-height: 16px; font-weight: 500; letter-spacing: 0.5px; text-transform: uppercase; color: var(--hcd-muted); }
.hcd__feed { margin: 0; padding: 0; list-style: none; }
.hcd__entry { box-sizing: border-box; display: flex; align-items: flex-start; gap: 10px; min-height: 44px; padding: 12px 16px; }
.hcd__entry > .hcd__mark { margin-top: 2px; }
.hcd__text { flex: 1 1 0%; min-width: 0; margin: 0; color: var(--hcd-text); overflow-wrap: anywhere; }
.hcd__when { flex: none; font-size: 12px; color: var(--hcd-faint); font-variant-numeric: tabular-nums; }
.hcd__link { border-radius: 3px; font-weight: 500; color: var(--hcd-ink); text-decoration: underline dotted var(--hcd-faint); text-underline-offset: 3px; transition: text-decoration-color 120ms; }
.hcd__link:hover { text-decoration-color: var(--hcd-text); }
.hcd__link--file { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 12px; font-weight: 400; }
.hcd__link:focus-visible, .hcd__open:focus-visible { outline: 2px solid var(--hcd-focus); outline-offset: 2px; }

.hcd__mark { display: grid; flex: none; grid-template-columns: repeat(3, 3px); grid-auto-rows: 3px; place-content: center; gap: 1.5px; width: 16px; height: 16px; }
.hcd__mark i { border-radius: 0.75px; background: var(--hcd-mark); opacity: 0; }
.hcd__mark i[data-on] { opacity: 1; }
.hcd__mark[data-busy] i[data-on] { animation: hcd-pixel 1.2s ease-in-out infinite both; }
@keyframes hcd-pixel { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }

.hcd__preview { display: grid; gap: 10px; min-width: 0; }
.hcd__who { display: flex; align-items: center; gap: 10px; min-width: 0; }
.hcd__tile { display: grid; flex: none; place-items: center; width: 32px; height: 32px; border-radius: 8px; background: var(--hcd-tile); color: var(--hcd-muted); }
.hcd__tile svg :is(path, rect, circle) { stroke-width: 1.5; }
.hcd__tile[data-kind="code"] { color: #0190fe; }
.hcd__tile[data-kind="csv"] { color: #5fc88a; }
.hcd__names { display: grid; min-width: 0; }
.hcd__name { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-weight: 500; color: var(--hcd-strong); }
.hcd__sub { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 12px; line-height: 16px; color: var(--hcd-muted); }
.hcd__about { margin: 0; color: var(--hcd-text); }
.hcd__line { margin: 0; font-size: 12px; line-height: 16px; color: var(--hcd-muted); font-variant-numeric: tabular-nums; }
.hcd__facts { display: grid; gap: 4px; margin: 0; padding-top: 10px; box-shadow: inset 0 0.5px 0 var(--hcd-line); }
.hcd__facts > div { display: flex; justify-content: space-between; gap: 12px; font-size: 12px; line-height: 16px; }
.hcd__facts dt { color: var(--hcd-muted); }
.hcd__facts dd { margin: 0; text-align: end; color: var(--hcd-ink); font-variant-numeric: tabular-nums; }
.hcd__open { display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 28px; border-radius: 6px; font-weight: 500; color: var(--hcd-ink); text-decoration: none; box-shadow: var(--hcd-button); }
.hcd__open:hover { background: var(--hcd-wash); }
.hcd__open .iconify { color: var(--hcd-muted); }

@media (pointer: coarse) {
  .hcd__open { height: 36px; }
}
@media (prefers-reduced-motion: reduce) {
  .hcd__mark[data-busy] i[data-on] { animation: none; }
  .hcd__link { transition: none; }
}
</style>
