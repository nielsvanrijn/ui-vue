<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'
import TocProgress from './TocProgress.vue'

type Level = 1 | 2 | 3
const id = useId()
const article = useTemplateRef<HTMLElement>('article')

const SECTIONS: { id: string, label: string, level: Level, text: string[], code?: string }[] = [
  {
    id: 'lost-notes',
    label: 'Lost notes',
    level: 1,
    text: [
      'Field crews write their inspection notes underground, where no phone has a signal. One note in 70 was gone by the time they came back up.',
      'Most losses came from two people who had opened the same checklist.',
    ],
  },
  {
    id: 'finding-pattern',
    label: 'Finding the pattern',
    level: 1,
    text: [
      'We kept a copy of every note on the phone and compared it a day later with the one on the server.',
      'After three weeks we had 212 broken notes to read. Nearly all were saved twice within a minute, and the server had kept whichever one arrived last.',
    ],
  },
  {
    id: 'replaying-shift',
    label: 'Replaying a shift',
    level: 2,
    text: [
      'We turned one of those shifts into a script that two test phones could play back. It lost the same note on every run, so we could try a fix in seconds and not in days.',
    ],
    code: 'phone.goOffline();\nawait replay("./shift-41");\nphone.goOnline();',
  },
  {
    id: 'drifting-clocks',
    label: 'Drifting clocks',
    level: 3,
    text: [
      'The server picked a winner by time, and phones do not agree on the time. The worst one ran eleven minutes ahead, so its old notes kept beating newer ones.',
      'A counter on each note solved it. Every edit adds one, and a phone that sees a higher number knows that it has missed something.',
    ],
  },
  {
    id: 'merging-phone',
    label: 'Merging on the phone',
    level: 1,
    text: [
      'With the order settled, we stopped replacing whole notes. The phone now merges line by line before it sends anything.',
    ],
  },
  {
    id: 'keeping-both',
    label: 'Keeping both lines',
    level: 2,
    text: [
      'When two people change the same line, both versions stay, with a name in front of each. The crew lead picks one on the way back to the depot. It happens about twice a week.',
      'Photos skip all of this. Each has its own id, so two of them never collide.',
    ],
  },
  {
    id: 'results',
    label: 'Results',
    level: 1,
    text: [
      'We have not lost a note in four months, across 38,000 inspections. Syncing a full shift went from nine seconds to two, because only changed lines travel.',
      'Crews stopped taking photos of their screens, which told us more than the numbers did.',
    ],
  },
]
const items = SECTIONS.map(s => ({ id: `${id}-${s.id}`, label: s.label, level: s.level }))
</script>

<template>
  <div class="@container mx-auto w-full max-w-163.5">
    <div class="grid gap-4 @min-[600px]:grid-cols-[minmax(0,1fr)_224px]">
      <div
        ref="article"
        class="toc-demo-box order-last h-95 overflow-y-auto overscroll-contain rounded-[20px] border bg-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--arc-accent) @min-[600px]:order-first @min-[600px]:h-120 @min-[600px]:rounded-3xl"
        tabindex="0"
        role="region"
        aria-label="Article"
      >
        <article class="px-5 pt-6 pb-10 text-[13px]/[21.45px] tracking-[-0.005em] text-toned @min-[600px]:px-9 @min-[600px]:pt-8 @min-[600px]:pb-12">
          <header class="toc-demo-head mb-2 border-b pb-6">
            <h2 class="text-[15px]/[16.5px] font-medium tracking-[-0.03em] text-highlighted">
              Notes that survive the tunnel
            </h2>
            <p class="mt-2 text-xs/[19.8px] text-muted">
              Ines Brandt · Oct 6, 2026
            </p>
          </header>
          <section v-for="(s, i) in SECTIONS" :key="s.id" :class="s.level === 1 ? 'pt-6' : 'pt-4'">
            <component
              :is="`h${s.level + 2}`"
              :id="items[i]!.id"
              class="scroll-mt-7 text-[13px]/[14.3px] font-medium outline-none"
              :class="[s.level === 1 ? 'tracking-[-0.03em]' : '', s.level === 3 ? 'text-toned' : 'text-highlighted']"
            >
              {{ s.label }}
            </component>
            <p v-for="text in s.text" :key="text" class="mt-3">
              {{ text }}
            </p>
            <pre v-if="s.code" class="toc-demo-code mt-4 overflow-x-auto rounded-[14px] border px-3.5 py-3 font-mono text-xs/[19.2px] text-highlighted"><code>{{ s.code }}</code></pre>
          </section>
        </article>
      </div>
      <aside class="toc-demo-aside rounded-[20px] border bg-default px-4 pt-4 pb-3 @min-[600px]:border-0 @min-[600px]:bg-transparent @min-[600px]:px-0 @min-[600px]:pt-4 @min-[600px]:pb-0">
        <TocProgress :items="items" :scroll-container="article" :offset="28" :reading-time="2" />
      </aside>
    </div>
  </div>
</template>

<style>
.toc-demo-box { scrollbar-width: thin; }
.toc-demo-box, .toc-demo-aside { border-color: color-mix(in oklab, var(--ui-border) 70%, var(--ui-bg)); }
.toc-demo-head, .toc-demo-code { border-color: color-mix(in oklab, var(--ui-border) 45%, var(--ui-bg)); }
.toc-demo-code { background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-elevated) 55%); }
:root:not(.dark) .toc-demo-code { background: var(--ui-bg-elevated); }
</style>
