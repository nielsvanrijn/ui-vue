<script lang="ts">
export interface ProfileMenuItem {
  id: string
  label: string
  /** Iconify name – leave out on settings, docs, apps, language and logout for their built-in hairline icon */
  icon?: string
  /** Small pill on the right, e.g. "New" */
  badge?: string
  onSelect?: () => void
}

export interface ProfileSetup {
  /** Steps finished so far */
  done: number
  total: number
  /** The next open step, shown as a shortcut under the bar */
  next?: string
}

// Hairline icons drawn at 1.1px, by item id: a string is a path, an object a circle or rect
type Shape = string | { tag: 'circle' | 'rect', attrs: Record<string, number> }
const HAIRLINE: Record<string, Shape[]> = {
  settings: [
    'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z',
    { tag: 'circle', attrs: { cx: 12, cy: 12, r: 3 } },
  ],
  language: ['m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6'],
  docs: ['M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z', 'M14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8M10 9H8'],
  apps: [
    { tag: 'rect', attrs: { x: 3, y: 3, width: 7, height: 7, rx: 1.5 } },
    { tag: 'rect', attrs: { x: 3, y: 14, width: 7, height: 7, rx: 1.5 } },
    { tag: 'rect', attrs: { x: 14, y: 14, width: 7, height: 7, rx: 1.5 } },
    'M17.5 3v7M14 6.5h7',
  ],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9'],
}

const DEFAULT_ITEMS: ProfileMenuItem[] = [
  { id: 'settings', label: 'Settings' },
  { id: 'docs', label: 'Docs' },
  { id: 'apps', label: 'Apps', badge: 'New' },
  { id: 'logout', label: 'Logout' },
]

const count = new Intl.NumberFormat('en')
function finite(n: unknown) {
  return typeof n === 'number' && Number.isFinite(n) ? n : 0
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export interface ProfileMenuProps {
  name: string
  email: string
  /** Image URL; the default avatar shows when it's left out or fails to load */
  avatar?: string
  items?: ProfileMenuItem[]
  /** Profile setup progress under the actions – leave out to hide */
  setup?: ProfileSetup
}

const props = withDefaults(defineProps<ProfileMenuProps>(), { items: () => DEFAULT_ITEMS })
const emit = defineEmits<{ select: [item: ProfileMenuItem], continue: [] }>()
defineSlots<{ 'avatar'?: () => unknown, 'item-icon'?: (p: { item: ProfileMenuItem }) => unknown }>()

const list = computed(() => (Array.isArray(props.items) ? props.items : []).filter((item): item is ProfileMenuItem => !!item && typeof item === 'object'))
const shownName = computed(() => (typeof props.name === 'string' ? props.name.trim() : ''))
const broken = ref(false)
watch(() => props.avatar, () => (broken.value = false))

function select(item: ProfileMenuItem) {
  item.onSelect?.()
  emit('select', item)
}

// Arrow keys move between the actions, like in a native menu
const listEl = ref<HTMLElement>()
function onKey(e: KeyboardEvent) {
  const buttons = [...(listEl.value?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
  const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
  const next = e.key === 'ArrowDown'
    ? (i + 1) % buttons.length
    : e.key === 'ArrowUp'
      ? (i - 1 + buttons.length) % buttons.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : null
  if (next === null) return
  e.preventDefault()
  buttons[next]?.focus()
}

const setupState = computed(() => {
  if (!props.setup) return null
  const total = Math.max(0, finite(props.setup.total))
  const done = Math.min(total, Math.max(0, finite(props.setup.done)))
  const ratio = total > 0 ? done / total : 0
  return { total, done, ratio, percent: Math.round(ratio * 100), open: !!props.setup.next && done < total }
})

// The bar fills once the card is on screen
const root = ref<HTMLElement>()
const filled = ref(false)
let io: IntersectionObserver | undefined
onMounted(() => {
  if (!root.value) return
  io = new IntersectionObserver(([e]) => {
    if (e?.isIntersecting) {
      filled.value = true
      io?.disconnect()
    }
  }, { threshold: 0.3 })
  io.observe(root.value)
})
onBeforeUnmount(() => io?.disconnect())
</script>

<template>
  <section ref="root" class="pmc" :data-filled="filled || undefined">
    <div class="pmc-card">
      <header class="pmc-user">
        <span class="pmc-avatar">
          <slot name="avatar">
            <img v-if="avatar && !broken" :src="avatar" alt="" @error="broken = true">
            <svg v-else viewBox="0 0 40 40" aria-hidden="true">
              <circle cx="20" cy="20" r="20" fill="currentColor" opacity="0.1" />
              <circle cx="20" cy="16" r="4.75" fill="currentColor" />
              <path d="M11.5 28.25c.9-4 4.3-6.75 8.5-6.75s7.6 2.75 8.5 6.75c.15.7-.4 1.25-1.1 1.25H12.6c-.7 0-1.25-.55-1.1-1.25Z" fill="currentColor" />
            </svg>
          </slot>
        </span>
        <span class="pmc-who">
          <span v-if="shownName" class="pmc-name" dir="auto" :title="shownName">{{ shownName }}</span>
          <span class="pmc-email" dir="auto" :title="email">{{ email }}</span>
        </span>
      </header>

      <div ref="listEl" class="pmc-items" role="menu" aria-label="Account" @keydown="onKey">
        <button v-for="(item, i) in list" :key="`${item.id}-${i}`" type="button" role="menuitem" class="pmc-item" @click="select(item)">
          <span class="pmc-icon">
            <slot name="item-icon" :item="item">
              <UIcon v-if="item.icon" :name="item.icon" class="size-4" />
              <svg v-else-if="HAIRLINE[item.id]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <template v-for="(shape, n) in HAIRLINE[item.id]" :key="n">
                  <path v-if="typeof shape === 'string'" :d="shape" />
                  <component :is="shape.tag" v-else v-bind="shape.attrs" />
                </template>
              </svg>
            </slot>
          </span>
          <span class="pmc-label" dir="auto" :title="item.label">{{ item.label }}</span>
          <span v-if="item.badge" class="pmc-badge" dir="auto" :title="item.badge">{{ item.badge }}</span>
        </button>
      </div>

      <div v-if="setupState" class="pmc-setup">
        <div class="pmc-setup-head">
          <span class="pmc-setup-title">Profile setup</span>
          <!-- Separate text nodes, so the glyphs shape like the original's -->
          <span class="pmc-setup-count"><template v-for="(part, n) in [count.format(setupState.done), '/', count.format(setupState.total)]" :key="n">{{ part }}</template></span>
        </div>
        <span class="pmc-track" role="progressbar" aria-label="Profile setup" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="setupState.percent">
          <span class="pmc-fill" :style="{ transform: `scaleX(${setupState.ratio})` }" />
        </span>
        <button v-if="setupState.open" type="button" class="pmc-next" @click="emit('continue')">
          <span class="pmc-next-label" dir="auto" :title="setup?.next"><span class="pmc-next-hint">Next:</span><template v-for="(part, n) in [' ', setup?.next]" :key="n">{{ part }}</template></span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      </div>
    </div>
  </section>
</template>

<style>
.pmc {
  --pmc-card: #ffffff;
  --pmc-strong: #000000;
  --pmc-ink: rgba(0, 0, 0, 0.88);
  --pmc-text: rgba(0, 0, 0, 0.61);
  --pmc-muted: rgba(0, 0, 0, 0.45);
  --pmc-icon-c: rgba(0, 0, 0, 0.447);
  --pmc-line: rgba(0, 0, 0, 0.06);
  --pmc-wash: rgba(0, 0, 0, 0.03);
  --pmc-hover: rgba(0, 0, 0, 0.06);
  --pmc-press: rgba(0, 0, 0, 0.08);
  --pmc-track-c: rgba(0, 0, 0, 0.06);
  --pmc-accent: rgba(0, 96, 226, 0.765);
  --pmc-focus: rgba(0, 96, 226, 0.7);
  --pmc-badge-c: #e12a1d;
  --pmc-badge-wash: color-mix(in srgb, #f04438 8%, transparent);
  --pmc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 12px 28px -10px rgba(0, 0, 0, 0.16), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --pmc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  box-sizing: border-box;
  container-type: inline-size;
  width: 100%;
  max-width: 260px;
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  color: var(--pmc-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .pmc {
  --pmc-card: #1c1c1e;
  --pmc-strong: #ffffff;
  --pmc-ink: rgba(255, 255, 255, 0.9);
  --pmc-text: rgba(255, 255, 255, 0.62);
  --pmc-muted: rgba(255, 255, 255, 0.46);
  --pmc-icon-c: rgba(255, 255, 255, 0.46);
  --pmc-line: rgba(255, 255, 255, 0.08);
  --pmc-wash: rgba(255, 255, 255, 0.04);
  --pmc-hover: rgba(255, 255, 255, 0.08);
  --pmc-press: rgba(255, 255, 255, 0.1);
  --pmc-track-c: rgba(255, 255, 255, 0.1);
  --pmc-accent: #4fb0fe;
  --pmc-focus: rgba(77, 141, 255, 0.8);
  --pmc-badge-c: #ff8a7a;
  --pmc-badge-wash: color-mix(in srgb, #ff6b5f 14%, transparent);
  --pmc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
}
.pmc *, .pmc *::before, .pmc *::after { box-sizing: border-box; }
.pmc button { margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; }
.pmc svg { display: block; flex: none; }

/* One menu card – the edge is a shadow, not a border */
.pmc-card { padding: 4px; border-radius: 10px; background: var(--pmc-card); box-shadow: var(--pmc-shadow); }

.pmc-user { display: flex; align-items: center; gap: 10px; margin: 0 -4px 4px; padding: 8px 12px 10px; border-bottom: 0.5px solid var(--pmc-line); }
.pmc-avatar { flex: none; width: 32px; height: 32px; overflow: hidden; border-radius: 50%; color: var(--pmc-accent); }
.pmc-avatar > * { display: block; width: 100%; height: 100%; object-fit: cover; }
.pmc-who { display: grid; min-width: 0; }
.pmc-name { overflow: hidden; font-weight: 500; color: var(--pmc-strong); white-space: nowrap; text-overflow: ellipsis; }
.pmc-email { overflow: hidden; font-size: 12px; line-height: 16px; color: var(--pmc-muted); white-space: nowrap; text-overflow: ellipsis; }

/* Long labels shorten instead of widening the card; a long list scrolls */
.pmc-items { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0; max-height: 320px; overflow-y: auto; overscroll-behavior: contain; }
.pmc .pmc-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 32px;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--pmc-ink);
  transition: background-color 140ms ease;
}
.pmc .pmc-item:hover { background: var(--pmc-hover); transition-duration: 60ms; }
.pmc .pmc-item:focus-visible { background: var(--pmc-hover); outline: none; }
.pmc .pmc-item:active { background: var(--pmc-press); }

.pmc-icon { display: grid; place-items: center; flex: none; width: 16px; height: 16px; color: var(--pmc-icon-c); transition: color 140ms ease; }
.pmc-icon svg { width: 16px; height: 16px; }
.pmc-icon svg * { vector-effect: non-scaling-stroke; }
.pmc-item:hover .pmc-icon,
.pmc-item:focus-visible .pmc-icon { color: var(--pmc-ink); }

.pmc-label { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.pmc-badge {
  flex: none;
  max-width: 50%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--pmc-badge-wash);
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
  color: var(--pmc-badge-c);
}

/* Profile setup: the last row of the card, under a hairline */
.pmc-setup { margin: 4px -4px -4px; padding: 10px 12px 12px; border-top: 0.5px solid var(--pmc-line); }
.pmc-setup:has(.pmc-next) { padding-bottom: 6px; }
.pmc-setup-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; line-height: 16px; }
.pmc-setup-title { color: var(--pmc-text); font-weight: 500; }
.pmc-setup-count { font-variant-numeric: tabular-nums; color: var(--pmc-muted); }
.pmc-track { display: block; height: 4px; margin-top: 8px; overflow: hidden; border-radius: 2px; background: var(--pmc-track-c); }
.pmc-fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--pmc-accent);
  transform-origin: left center;
  scale: 0 1;
  transition: scale 900ms var(--pmc-ease) 150ms;
}
.pmc[data-filled] .pmc-fill { scale: 1 1; }
.pmc .pmc-next {
  display: flex;
  align-items: center;
  gap: 8px;
  width: calc(100% + 16px);
  height: 28px;
  margin: 6px -8px 0;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--pmc-ink);
  transition: background-color 140ms ease;
}
.pmc .pmc-next:hover { background: var(--pmc-wash); }
.pmc .pmc-next:focus-visible { outline: 2px solid var(--pmc-focus); outline-offset: 2px; }
.pmc-next-label { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.pmc-next-hint { color: var(--pmc-muted); }
.pmc-next svg { width: 16px; height: 16px; color: var(--pmc-icon-c); transition: transform 200ms var(--pmc-ease), color 140ms ease; }
.pmc-next svg * { vector-effect: non-scaling-stroke; }
.pmc-next:hover svg { transform: translateX(2px); color: var(--pmc-ink); }

@media (hover: none) and (pointer: coarse) {
  .pmc .pmc-item { height: 40px; }
  .pmc .pmc-next { height: 36px; }
}
@media (prefers-reduced-motion: reduce) {
  .pmc-item, .pmc-icon, .pmc-fill, .pmc-next, .pmc-next svg { transition: none !important; }
}
</style>
