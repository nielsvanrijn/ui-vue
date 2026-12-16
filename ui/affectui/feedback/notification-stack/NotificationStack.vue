<script lang="ts">
export type NoticePattern = 'orbit' | 'grid' | 'rays'

export interface Notice {
  id: string
  /** Small label in the pill, e.g. "Notice" */
  badge?: string
  title: string
  text: string
  action?: { label: string, href?: string, onClick?: (e: MouseEvent) => void, external?: boolean }
  /** Line art in the top-right corner */
  pattern?: NoticePattern
}

export interface NotificationStackProps {
  notices: Notice[]
}

/** How far each card behind peeks out below the one in front, in px */
const PEEK = 12

const RAYS = [0, 1, 2, 3, 4, 5, 6, 7].map(i => `M210 6 L${210 - Math.cos((i * Math.PI) / 16) * 230} ${6 + Math.sin((i * Math.PI) / 16) * 230}`)
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps<NotificationStackProps>()
const emit = defineEmits<{ dismiss: [notice: Notice] }>()

// New notices from the parent join the stack; dismissed ones stay gone
const removed = new Set<string>()
const items = ref<Notice[]>([...props.notices])
watch(() => props.notices, n => (items.value = n.filter(x => !removed.has(x.id))))
const leaving = ref(new Set<string>())
const heights = ref<Record<string, number>>({})
const els = new Map<string, HTMLElement>()

const visible = computed(() => items.value.filter(n => !leaving.value.has(n.id)))
const behind = computed(() => Math.min(visible.value.length - 1, 2))
const front = computed(() => (visible.value[0] ? heights.value[visible.value[0].id] ?? 0 : 0))

function setEl(id: string, el: unknown) {
  if (el) els.set(id, el as HTMLElement)
  else els.delete(id)
}

// The full height, also for a card behind that is cut to the front card's height
function measure() {
  const next: Record<string, number> = {}
  els.forEach((el, id) => (next[id] = el.scrollHeight + el.offsetHeight - el.clientHeight))
  heights.value = next
}
let ro: ResizeObserver | undefined
function observe() {
  ro?.disconnect()
  measure()
  ro = new ResizeObserver(measure)
  els.forEach(el => ro!.observe(el))
}
onMounted(observe)
watch(items, () => nextTick(observe))
const timers = new Set<ReturnType<typeof setTimeout>>()
onBeforeUnmount(() => {
  ro?.disconnect()
  timers.forEach(clearTimeout)
})

function dismiss(notice: Notice) {
  leaving.value = new Set(leaving.value).add(notice.id)
  emit('dismiss', notice)
  const t = setTimeout(() => {
    timers.delete(t)
    removed.add(notice.id)
    items.value = items.value.filter(n => n.id !== notice.id)
    const next = new Set(leaving.value)
    next.delete(notice.id)
    leaving.value = next
  }, 320)
  timers.add(t)
}

const cards = computed(() => items.value.map((notice) => {
  const i = visible.value.findIndex(n => n.id === notice.id)
  const gone = i === -1
  const depth = Math.max(0, i)
  const isBehind = !gone && depth > 0
  // Cards behind line up on the front card's bottom edge, a little lower and smaller each; a taller one is cut to its height
  const y = gone || depth === 0 ? 0 : front.value - Math.min(heights.value[notice.id] ?? front.value, front.value) + Math.min(depth, 2) * PEEK
  const scale = gone ? 1 : 1 - Math.min(depth, 2) * 0.05
  return {
    notice,
    // Only the cards that can show are rendered – a long list stays light
    show: gone || depth <= 3,
    gone,
    depth,
    isBehind,
    style: {
      zIndex: gone ? 10 : 10 - depth,
      transform: gone ? undefined : `translateY(${y}px) scale(${scale})`,
      opacity: depth > 2 ? 0 : undefined,
      maxHeight: isBehind && front.value ? `${front.value}px` : undefined,
    },
  }
}))
</script>

<template>
  <section class="nsc" aria-label="Notifications" :style="{ height: `${visible.length ? front + behind * PEEK : 0}px` }">
    <template v-for="c in cards" :key="c.notice.id">
      <article
        v-if="c.show"
        :ref="el => setEl(c.notice.id, el)"
        class="nsc__card"
        :data-depth="c.gone ? undefined : c.depth"
        :data-leaving="c.gone || undefined"
        :aria-labelledby="`${c.notice.id}-title`"
        :aria-hidden="c.isBehind || undefined"
        :inert="c.isBehind || c.gone"
        :style="c.style"
      >
        <svg class="nsc__pattern" viewBox="0 0 220 160" fill="none" aria-hidden="true">
          <template v-if="(c.notice.pattern ?? 'orbit') === 'orbit'">
            <circle cx="190" cy="10" r="46" />
            <circle cx="190" cy="10" r="86" />
            <circle cx="190" cy="10" r="128" />
            <path d="M60 160 220 0M0 58h220M150 0v160" />
            <circle cx="150" cy="58" r="3.5" class="nsc__dot" />
          </template>
          <template v-else-if="c.notice.pattern === 'grid'">
            <path v-for="x in [30, 60, 90, 120, 150, 180, 210]" :key="`x${x}`" :d="`M${x} 0v160`" />
            <path v-for="y in [20, 50, 80, 110, 140]" :key="`y${y}`" :d="`M0 ${y}h220`" />
            <rect x="150" y="50" width="30" height="30" class="nsc__fill" />
            <circle cx="180" cy="50" r="3.5" class="nsc__dot" />
          </template>
          <template v-else>
            <path v-for="d in RAYS" :key="d" :d="d" />
            <path d="M120 6a90 90 0 0 0 90 90" />
            <circle cx="146" cy="70" r="3.5" class="nsc__dot" />
          </template>
        </svg>
        <div class="nsc__body">
          <div class="nsc__top">
            <span v-if="c.notice.badge" class="nsc__badge" dir="auto" :title="c.notice.badge">{{ c.notice.badge }}</span>
            <span v-else />
            <button type="button" class="nsc__close" :aria-label="`Dismiss ${c.notice.title}`" @click.stop="dismiss(c.notice)">
              <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg>
            </button>
          </div>
          <h3 :id="`${c.notice.id}-title`" class="nsc__title" dir="auto">
            {{ c.notice.title }}
          </h3>
          <p class="nsc__text" dir="auto">
            {{ c.notice.text }}
          </p>
          <template v-if="c.notice.action">
            <a
              v-if="c.notice.action.href"
              class="nsc__btn"
              dir="auto"
              :href="c.notice.action.href"
              :target="c.notice.action.external ? '_blank' : undefined"
              :rel="c.notice.action.external ? 'noreferrer' : undefined"
              @click="c.notice.action.onClick?.($event)"
            >
              {{ c.notice.action.label }}
              <svg v-if="c.notice.action.external" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 11 11 5M6 5h5v5" /></svg>
            </a>
            <button v-else type="button" class="nsc__btn" dir="auto" @click="c.notice.action.onClick?.($event)">
              {{ c.notice.action.label }}
            </button>
          </template>
        </div>
      </article>
    </template>
  </section>
</template>

<style>
/* Colors and motion as variables – override them on .nsc */
.nsc {
  --nsc-card: #ffffff;
  --nsc-strong: #000000;
  --nsc-ink: rgba(0, 0, 0, 0.88);
  --nsc-text: rgba(0, 0, 0, 0.61);
  --nsc-icon: rgba(0, 0, 0, 0.447);
  --nsc-wash: rgba(0, 0, 0, 0.03);
  --nsc-fill: rgba(0, 0, 0, 0.06);
  --nsc-art: rgba(0, 0, 0, 0.07);
  --nsc-accent: rgba(0, 96, 226, 0.765);
  --nsc-accent-bg: rgba(0, 96, 226, 0.05);
  --nsc-focus: rgba(0, 96, 226, 0.7);
  --nsc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --nsc-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 1px 3px 0 rgba(0, 0, 0, 0.07);
  --nsc-btn: var(--nsc-card);
  --nsc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  box-sizing: border-box;
  container-type: inline-size;
  width: 100%;
  max-width: 380px;
  font-size: 13px;
  font-weight: 400;
  line-height: 20px;
  color: var(--nsc-ink);
  text-align: left;
  -webkit-font-smoothing: antialiased;
  transition: height 460ms var(--nsc-ease);
}
.dark .nsc {
  --nsc-card: #1c1c1e;
  --nsc-strong: #ffffff;
  --nsc-ink: rgba(255, 255, 255, 0.9);
  --nsc-text: rgba(255, 255, 255, 0.62);
  --nsc-icon: rgba(255, 255, 255, 0.46);
  --nsc-wash: rgba(255, 255, 255, 0.04);
  --nsc-fill: rgba(255, 255, 255, 0.08);
  --nsc-art: rgba(255, 255, 255, 0.07);
  --nsc-accent: #4fb0fe;
  --nsc-accent-bg: rgba(77, 141, 255, 0.1);
  --nsc-focus: rgba(77, 141, 255, 0.8);
  --nsc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --nsc-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --nsc-btn: rgba(255, 255, 255, 0.04);
}
.nsc *, .nsc *::before, .nsc *::after { box-sizing: border-box; }
.nsc svg { flex: none; }
.nsc button:focus-visible, .nsc a:focus-visible { outline: 2px solid var(--nsc-focus); outline-offset: 2px; }

/* One card per notice – the edge is a shadow, not a border */
.nsc__card {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  overflow: hidden;
  border-radius: 10px;
  background: var(--nsc-card);
  box-shadow: var(--nsc-shadow);
  transform-origin: 50% 100%;
  transition: transform 460ms var(--nsc-ease), opacity 300ms ease, box-shadow 300ms ease;
}
/* Cards behind show only their edge */
.nsc__card > * { transition: opacity 260ms ease; }
.nsc__card:not([data-depth="0"]) > * { opacity: 0; }
.nsc__card[data-leaving] {
  opacity: 0;
  transform: translateX(40px) scale(0.98) !important;
  transition: transform 320ms var(--nsc-ease), opacity 240ms ease;
}

/* Hairline art in the top-right corner, with one blue mark */
.nsc__pattern {
  position: absolute;
  top: 0;
  right: 0;
  width: 220px;
  height: 160px;
  stroke: var(--nsc-art);
  stroke-width: 0.75;
  pointer-events: none;
  -webkit-mask-image: radial-gradient(120% 110% at 100% 0%, #000 20%, transparent 70%);
  mask-image: radial-gradient(120% 110% at 100% 0%, #000 20%, transparent 70%);
}
.nsc__dot { fill: var(--nsc-accent); stroke: none; }
.nsc__fill { fill: var(--nsc-accent-bg); }

.nsc__body { position: relative; padding: 12px 12px 16px 16px; }
.nsc__top { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 28px; margin-bottom: 8px; }
.nsc__badge {
  min-width: 0;
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--nsc-fill);
  font-size: 10px;
  font-weight: 500;
  line-height: 16px;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: var(--nsc-text);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.nsc__close {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: none;
  color: var(--nsc-icon);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease, color 140ms ease;
}
.nsc__close:hover { background: var(--nsc-wash); color: var(--nsc-ink); }
.nsc__title { margin: 0; padding-right: 4px; font-size: 15px; font-weight: 500; line-height: 24px; color: var(--nsc-strong); text-align: start; overflow-wrap: anywhere; }
.nsc__text { margin: 2px 0 0; padding-right: 4px; max-width: 38ch; font-size: 13px; line-height: 20px; color: var(--nsc-text); text-align: start; overflow-wrap: anywhere; white-space: pre-line; }
.nsc__btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  max-width: 100%;
  margin: 12px 0 0;
  padding: 4px 10px;
  border: 0;
  border-radius: 6px;
  background: var(--nsc-btn);
  box-shadow: var(--nsc-shadow);
  color: var(--nsc-strong);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  text-align: start;
  text-decoration: none;
  overflow-wrap: anywhere;
  cursor: pointer;
  transition: background-color 140ms ease, box-shadow 140ms ease, transform 160ms var(--nsc-ease);
}
.nsc__btn:has(svg) { padding: 4px 8px 4px 10px; }
.nsc__btn:hover { box-shadow: var(--nsc-shadow-hover); }
.nsc__btn:active { transform: scale(0.97); }
.nsc__btn svg { color: var(--nsc-icon); }

@container (max-width: 340px) {
  .nsc__body { padding: 10px 10px 14px 14px; }
  .nsc__text { max-width: none; }
}
@media (pointer: coarse) {
  .nsc__close { width: 36px; height: 36px; margin: -4px -4px -4px 0; }
  .nsc__btn { min-height: 36px; padding: 8px 14px; }
  .nsc__btn:has(svg) { padding: 8px 12px 8px 14px; }
}
@media (prefers-reduced-motion: reduce) {
  .nsc, .nsc__card, .nsc__card > * { transition: none; }
}
</style>
