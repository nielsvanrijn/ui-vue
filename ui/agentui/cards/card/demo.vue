<script setup lang="ts">
import { ref } from 'vue'
import Card from './Card.vue'
import CardContent from './CardContent.vue'
import CardFooter from './CardFooter.vue'
import CardHeader from './CardHeader.vue'

const stats = [
  { label: 'Tickets', value: '142' },
  { label: 'Resolved', value: '96%' },
  { label: 'Spent today', value: '$4.20' },
]
const modes = [
  { id: 'draft', title: 'Draft only', description: 'You send every reply' },
  { id: 'send', title: 'Send for me', description: 'Asks before refunds' },
]
const mode = ref('draft')

// The agent's mark: a 3×3 grid of pixels pulsing in a diagonal wave, two of them left out
const pixels = Array.from({ length: 9 }, (_, i) => ({ off: i === 1 || i === 7, delay: `${((i % 3) + Math.floor(i / 3)) * 0.12}s` }))
</script>

<template>
  <div class="crdd grid min-h-[440px] content-center">
    <div class="mx-auto grid w-full max-w-[400px]">
      <Card as="section">
        <CardHeader title="Support triage" description="Sorts new tickets and drafts the first reply">
          <template #icon>
            <span class="crdd-tile" aria-hidden="true">
              <span class="crdd-mark">
                <i v-for="(p, i) in pixels" :key="i" :class="{ 'crdd-off': p.off }" :style="{ animationDelay: p.delay }" />
              </span>
            </span>
          </template>
          <template #action>
            <button type="button" aria-label="More" class="crdd-more">
              <UIcon name="i-hugeicons-more-horizontal" class="size-4" />
            </button>
          </template>
        </CardHeader>
        <CardContent>
          <dl class="m-0 grid grid-cols-3 gap-3">
            <div v-for="s in stats" :key="s.label" class="grid min-w-0">
              <dt class="crdd-label text-xs">
                {{ s.label }}
              </dt>
              <dd class="m-0 text-[15px]/6 tabular-nums">
                {{ s.value }}
              </dd>
            </div>
          </dl>
        </CardContent>
        <CardFooter>
          <span>Running · started 2 min ago</span>
          <button type="button" class="crdd-open">
            Open
          </button>
        </CardFooter>
      </Card>

      <p id="card-demo-replies" class="crdd-caption">
        Replies
      </p>
      <ul class="m-0 grid list-none grid-cols-2 gap-2 p-0" aria-labelledby="card-demo-replies">
        <Card v-for="m in modes" :key="m.id" as="li" interactive :selected="mode === m.id">
          <CardHeader :description="m.description" title-as="p">
            <template #title>
              <button type="button" :aria-pressed="mode === m.id" @click="mode = m.id">
                {{ m.title }}
              </button>
            </template>
          </CardHeader>
        </Card>
      </ul>
    </div>
  </div>
</template>

<style>
.crdd {
  --crdd-quiet: rgba(0, 0, 0, 0.45);
  --crdd-muted: rgba(0, 0, 0, 0.61);
  --crdd-tile: rgba(0, 0, 0, 0.04);
  --crdd-pixel: rgba(0, 96, 226, 0.78);
  --crdd-hover: rgba(0, 0, 0, 0.05);
}
.dark .crdd {
  --crdd-quiet: rgba(255, 255, 255, 0.45);
  --crdd-muted: rgba(255, 255, 255, 0.62);
  --crdd-tile: rgba(255, 255, 255, 0.06);
  --crdd-pixel: rgba(77, 141, 255, 0.85);
  --crdd-hover: rgba(255, 255, 255, 0.08);
}
.crdd dd { color: var(--crd-ink); }
.crdd-label { color: var(--crdd-quiet); }
.crdd-caption {
  margin: 24px 0 8px;
  font-size: 10px;
  line-height: 16px;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--crdd-muted);
}
.crdd-tile { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 8px; background: var(--crdd-tile); }
.crdd-mark { display: grid; grid-template-columns: repeat(3, 3px); gap: 1.5px; place-content: center; width: 16px; height: 16px; }
.crdd-mark > i { display: block; width: 3px; height: 3px; border-radius: 0.75px; background: var(--crdd-pixel); animation: crdd-pixel 1.2s ease-in-out infinite both; }
.crdd-mark > i.crdd-off { opacity: 0; animation: none; }
@keyframes crdd-pixel {
  0%, 100% { opacity: 0.2; }
  50% { opacity: 1; }
}

.crdd-more {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  margin-inline-end: -6px;
  border-radius: 6px;
  color: var(--crdd-quiet);
  cursor: pointer;
  transition: background-color 0.14s, color 0.14s;
}
.crdd-more:hover { background: var(--crdd-hover); color: var(--crd-ink); }
.crdd-open {
  height: 28px;
  margin-inline-start: auto;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--crd-surface);
  box-shadow: var(--crd-shadow);
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  color: var(--crd-ink);
  cursor: pointer;
  transition: box-shadow 0.14s;
}
.dark .crdd-open { background: #26262a; }
.crdd-open:hover { box-shadow: var(--crd-shadow-hover); }
:is(.crdd-more, .crdd-open):focus-visible { outline: 2px solid var(--crd-focus); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) {
  .crdd-mark > i { animation: none; opacity: 1; }
}
</style>
