<script lang="ts">
export interface PlatformMode {
  id: string
  label: string
  /** Iconify name; a house by default */
  icon?: string
  /** The assistant: drawn with the pixel mark */
  agent?: boolean
}

export interface PlatformNavItem {
  id: string
  label: string
  /** Iconify name */
  icon?: string
  /** The 3×3 grid in place of an icon */
  agent?: boolean
  /** Quiet number */
  meta?: string | number
  /** Blue round count */
  badge?: string | number
}

export type PlatformGradient = 'iris' | 'apricot' | 'lagoon' | 'ember' | 'ocean'

export interface PlatformSpace {
  id: string
  label: string
  /** Iconify name, drawn in white; the first letter without one */
  icon?: string
  /** In turn when left out */
  gradient?: PlatformGradient
  /** How the last deploy stands */
  status?: 'live' | 'deploying' | 'failed'
  /** A version or time, shown in place of the status word */
  meta?: string
}

export interface PlatformLink {
  id: string
  label: string
  /** Iconify name */
  icon?: string
  onClick?: () => void
}

const GRADIENTS: PlatformGradient[] = ['iris', 'apricot', 'lagoon', 'ember', 'ocean']
const STATUSES = ['live', 'deploying', 'failed'] as const
const LABELS = {
  menu: 'menu',
  view: 'View',
  search: 'Search',
  notifications: 'Notifications',
  unread: 'unread',
  open: 'Open sidebar',
  close: 'Close sidebar',
  spaces: 'Environments',
  add: 'New environment',
  account: 'Account menu',
  live: 'Live',
  deploying: 'Deploying',
  failed: 'Failed',
}
const has = (v: unknown) => v !== undefined && v !== null && v !== ''

export interface PlatformSidebarProps {
  /** The workspace on top; `logo` is an Iconify name (or the logo slot), otherwise the first letter. With `onSwitch` it is a button */
  workspace: { name: string, logo?: string, onSwitch?: () => void }
  /** Two views on top, the app and its assistant; shown only with two */
  modes?: PlatformMode[]
  /** Id of the picked view; the first by default */
  mode?: string
  /** Shows a search button in the head */
  onSearch?: () => void
  /** Shows a bell in the head; unread puts a red dot on it */
  notifications?: { unread?: number, onOpen?: () => void }
  /** The main places */
  nav?: PlatformNavItem[]
  /** Environments as gradient squares; `onAdd` shows the plus */
  spaces?: { label?: string, items: PlatformSpace[], onAdd?: () => void }
  /** The month's compute as a ring; `value` 0–1, pink from 90% */
  usage?: { label: string, value: number, detail?: string, onClick?: () => void }
  /** Quiet rows above the person */
  links?: PlatformLink[]
  /** The person signed in; `onMenu` shows the ••• button */
  user?: { name: string, detail?: string, avatar?: string, onMenu?: () => void }
  /** Id of the place you're in */
  current?: string
  /** Folded into a rail; leave out to let the panel button decide */
  collapsed?: boolean
  defaultCollapsed?: boolean
  /** Words for buttons, the status and screen readers */
  labels?: Partial<typeof LABELS>
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AgentMark from '../../agents/deep-research-progress/AgentMark.vue'

const props = withDefaults(defineProps<PlatformSidebarProps>(), {
  modes: () => [],
  nav: () => [],
  links: () => [],
  collapsed: undefined,
  defaultCollapsed: false,
})
const emit = defineEmits<{
  /** A place or environment was picked */
  'select': [id: string]
  'update:current': [id: string]
  'update:mode': [id: string]
  'update:collapsed': [collapsed: boolean]
}>()
defineSlots<{
  'logo'?: () => unknown
  'item-icon'?: (p: { item: PlatformNavItem | PlatformLink }) => unknown
  'space-icon'?: (p: { space: PlatformSpace }) => unknown
}>()

const words = computed(() => ({ ...LABELS, ...props.labels }))

const inner = ref(props.defaultCollapsed)
const folded = computed(() => props.collapsed ?? inner.value)
function fold() {
  const next = !folded.value
  inner.value = next
  emit('update:collapsed', next)
}

// Ids are unique across the menu: repeats and items without an id are skipped
const menu = computed(() => {
  const seen = new Set<string>()
  const pick = <T extends { id: string }>(list: T[] | undefined, used = seen) =>
    (list ?? []).filter(x => x?.id && !used.has(x.id) && used.add(x.id))
  return {
    nav: pick(props.nav),
    spaces: pick(props.spaces?.items).map((space, i) => {
      const status = STATUSES.find(s => s === space.status)
      return { space, status, gradient: space.gradient && GRADIENTS.includes(space.gradient) ? space.gradient : GRADIENTS[i % GRADIENTS.length]! }
    }),
    links: pick(props.links, new Set()),
  }
})

function select(id: string) {
  emit('select', id)
  emit('update:current', id)
}

// View switch: one tab stop, arrows move and pick
const innerMode = ref<string>()
const picked = computed(() => Math.max(0, props.modes.findIndex(m => m.id === (props.mode ?? innerMode.value))))
const tablist = ref<HTMLElement>()
function setMode(i: number) {
  const mode = props.modes[i]
  if (!mode || i === picked.value) return
  innerMode.value = mode.id
  emit('update:mode', mode.id)
}
function onModeKey(e: KeyboardEvent) {
  const rtl = tablist.value && getComputedStyle(tablist.value).direction === 'rtl'
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? 1 : e.key === (rtl ? 'ArrowRight' : 'ArrowLeft') ? 0 : e.key === (rtl ? 'ArrowLeft' : 'ArrowRight') ? 1 : undefined
  if (next === undefined) return
  e.preventDefault()
  setMode(next)
  tablist.value?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus()
}

const share = computed(() => {
  const v = props.usage?.value
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0
})
const percent = computed(() => share.value.toLocaleString(undefined, { style: 'percent' }))
const unread = computed(() => Math.max(0, props.notifications?.unread || 0))

const broken = ref(false)
watch(() => props.user?.avatar, () => (broken.value = false))

// The middle fades out at the bottom while there is more below
const scroller = ref<HTMLElement>()
const content = ref<HTMLElement>()
const more = ref(false)
const ready = ref(false)
function measure() {
  const el = scroller.value
  if (el) more.value = el.scrollHeight - el.scrollTop - el.clientHeight > 1
}
let observer: ResizeObserver | undefined
let frame = 0
onMounted(() => {
  observer = new ResizeObserver(measure)
  observer.observe(scroller.value!)
  observer.observe(content.value!)
  frame = requestAnimationFrame(() => (ready.value = true))
})
onBeforeUnmount(() => {
  observer?.disconnect()
  cancelAnimationFrame(frame)
})
</script>

<template>
  <aside class="pfs" :data-folded="folded || undefined" :aria-label="`${workspace.name} ${words.menu}`">
    <div class="pfs-head">
      <div class="pfs-brand pfs-fade" :inert="folded">
        <component :is="workspace.onSwitch ? 'button' : 'span'" :type="workspace.onSwitch ? 'button' : undefined" class="pfs-workspace" :title="workspace.name" @click="workspace.onSwitch?.()">
          <span class="pfs-logo"><slot name="logo"><UIcon v-if="workspace.logo" :name="workspace.logo" class="size-3.5" /><template v-else>{{ workspace.name[0] }}</template></slot></span>
          <span class="pfs-name">{{ workspace.name }}</span>
          <UIcon v-if="workspace.onSwitch" name="i-hugeicons-unfold-more" class="pfs-updown size-3.5" />
        </component>
        <span class="pfs-tools">
          <button v-if="notifications" type="button" class="pfs-icon" :aria-label="unread ? `${words.notifications}, ${unread} ${words.unread}` : words.notifications" :title="words.notifications" @click="notifications.onOpen?.()">
            <UIcon name="i-hugeicons-notification-01" class="size-4" />
            <i v-if="unread" class="pfs-unread" />
          </button>
          <button v-if="onSearch" type="button" class="pfs-icon" :aria-label="words.search" :title="words.search" @click="onSearch()">
            <UIcon name="i-hugeicons-search-01" class="size-4" />
          </button>
        </span>
      </div>
      <button type="button" class="pfs-icon pfs-foldkey" :aria-label="folded ? words.open : words.close" :title="folded ? words.open : words.close" :aria-expanded="!folded" @click="fold">
        <UIcon name="i-hugeicons-sidebar-left" class="size-4" />
      </button>
    </div>

    <div v-if="modes.length === 2" class="pfs-modes" :inert="folded">
      <div ref="tablist" class="pfs-tabs" role="tablist" :aria-label="words.view" @keydown="onModeKey">
        <span class="pfs-thumb" :data-second="picked === 1 || undefined" aria-hidden="true" />
        <button
          v-for="(m, i) in modes"
          :key="m.id"
          type="button"
          role="tab"
          class="pfs-tab"
          :aria-selected="i === picked"
          :tabindex="i === picked ? 0 : -1"
          :title="m.label"
          @click="setMode(i)"
        >
          <span class="pfs-tab-icon">
            <AgentMark v-if="m.agent" :id="m.id" color="var(--pfs-agent)" />
            <UIcon v-else :name="m.icon ?? 'i-hugeicons-home-01'" class="size-4" />
          </span>
          <span class="pfs-tab-label">{{ m.label }}</span>
        </button>
      </div>
    </div>

    <div ref="scroller" class="pfs-scroll" :data-more="more || undefined" @scroll.passive="measure">
      <div ref="content">
        <ul v-if="menu.nav.length">
          <li v-for="item in menu.nav" :key="item.id">
            <button
              type="button"
              class="pfs-row"
              :aria-current="item.id === current ? 'page' : undefined"
              :aria-label="folded ? [item.label, item.badge].filter(has).join(', ') : undefined"
              :title="item.label"
              @click="select(item.id)"
            >
              <span class="pfs-lead">
                <slot name="item-icon" :item="item">
                  <AgentMark v-if="item.agent" :id="item.id" full color="currentColor" />
                  <UIcon v-else-if="item.icon" :name="item.icon" class="size-4" />
                </slot>
              </span>
              <span class="pfs-label pfs-fade">{{ item.label }}</span>
              <span v-if="has(item.badge) || has(item.meta)" class="pfs-count pfs-fade" :data-badge="has(item.badge) || undefined">{{ has(item.badge) ? item.badge : item.meta }}</span>
            </button>
          </li>
        </ul>

        <section v-if="spaces" class="pfs-spaces" :aria-label="spaces.label ?? words.spaces">
          <div class="pfs-heading" :inert="folded">
            <span class="pfs-label" aria-hidden="true">{{ spaces.label ?? words.spaces }}</span>
            <button v-if="spaces.onAdd" type="button" class="pfs-icon pfs-add" :aria-label="words.add" :title="words.add" @click="spaces.onAdd()">
              <UIcon name="i-hugeicons-plus-sign" class="size-4" />
            </button>
          </div>
          <ul>
            <li v-for="{ space, status, gradient } in menu.spaces" :key="space.id">
              <button
                type="button"
                class="pfs-row pfs-space"
                :aria-current="space.id === current ? 'page' : undefined"
                :aria-label="folded ? [space.label, status && words[status]].filter(Boolean).join(', ') : undefined"
                :title="space.label"
                @click="select(space.id)"
              >
                <span class="pfs-square" :data-gradient="gradient">
                  <slot name="space-icon" :space="space"><UIcon v-if="space.icon" :name="space.icon" class="size-3" /><template v-else>{{ space.label.trim()[0] }}</template></slot>
                  <i v-if="status" class="pfs-corner" :data-status="status" />
                </span>
                <span class="pfs-label pfs-fade">{{ space.label }}</span>
                <span v-if="status || space.meta" class="pfs-status pfs-fade" :title="space.meta">
                  <i v-if="status" class="pfs-state" :data-status="status" />
                  <span class="pfs-status-text">{{ space.meta || (status && words[status]) }}</span>
                  <span v-if="status && space.meta" class="sr-only">{{ words[status] }}</span>
                </span>
              </button>
            </li>
          </ul>
        </section>
      </div>
    </div>

    <div v-if="usage || menu.links.length || user" class="pfs-foot">
      <component
        :is="usage.onClick ? 'button' : 'div'"
        v-if="usage"
        :type="usage.onClick ? 'button' : undefined"
        :role="usage.onClick ? undefined : 'img'"
        class="pfs-usage"
        :aria-label="[usage.label, usage.detail, percent].filter(Boolean).join(', ')"
        :title="folded ? `${usage.label}, ${percent}` : undefined"
        @click="usage.onClick?.()"
      >
        <svg class="pfs-ring" :data-high="share >= 0.9 || undefined" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <circle cx="8" cy="8" r="6.75" />
          <circle v-if="share" cx="8" cy="8" r="6.75" pathLength="1" stroke-dasharray="1 1" :style="{ strokeDashoffset: ready ? 1 - share : 1 }" />
        </svg>
        <span class="pfs-usage-label pfs-fade">{{ usage.label }} <span v-if="usage.detail">{{ usage.detail }}</span></span>
        <span class="pfs-usage-value pfs-fade">{{ percent }}</span>
      </component>

      <ul v-if="menu.links.length" class="pfs-links">
        <li v-for="link in menu.links" :key="link.id">
          <button type="button" class="pfs-row" :aria-label="folded ? link.label : undefined" :title="link.label" @click="link.onClick?.()">
            <span class="pfs-lead"><slot name="item-icon" :item="link"><UIcon v-if="link.icon" :name="link.icon" class="size-4" /></slot></span>
            <span class="pfs-label pfs-fade">{{ link.label }}</span>
          </button>
        </li>
      </ul>

      <div v-if="user" class="pfs-user">
        <span class="pfs-avatar" :title="folded ? user.name : undefined">
          <img v-if="user.avatar && !broken" :src="user.avatar" :alt="folded ? user.name : ''" @error="broken = true">
          <template v-else>{{ user.name.trim()[0] }}</template>
        </span>
        <span class="pfs-who pfs-fade" :aria-hidden="folded || undefined">
          <span class="pfs-who-name" :title="user.name">{{ user.name }}</span>
          <span v-if="user.detail" class="pfs-who-detail" :title="user.detail">{{ user.detail }}</span>
        </span>
        <button v-if="user.onMenu" type="button" class="pfs-icon pfs-fade" :inert="folded" :aria-label="words.account" :title="words.account" @click="user.onMenu()">
          <UIcon name="i-hugeicons-more-horizontal" class="size-4" />
        </button>
      </div>
    </div>
  </aside>
</template>

<style>
.pfs {
  --pfs-bg: #f8f8f8;
  --pfs-ink: rgba(0, 0, 0, 0.88);
  --pfs-text: rgba(0, 0, 0, 0.61);
  --pfs-muted: rgba(0, 0, 0, 0.45);
  --pfs-line: rgba(0, 0, 0, 0.06);
  --pfs-hover: rgba(0, 0, 0, 0.035);
  --pfs-fill: rgba(0, 0, 0, 0.05);
  --pfs-solid: rgba(0, 0, 0, 0.88);
  --pfs-on-solid: #fcfcfc;
  --pfs-card: #ffffff;
  --pfs-lift: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --pfs-agent: rgba(0, 96, 226, 0.78);
  --pfs-blue: #0190fe;
  --pfs-blue-text: #0176d0;
  --pfs-pink: #ee3e9e;
  --pfs-unread: #d9363e;
  --pfs-live: #2f9e5f;
  --pfs-failed: #d9363e;
  --pfs-focus: rgba(0, 96, 226, 0.7);
  --pfs-ease: cubic-bezier(0.32, 0.72, 0, 1);

  position: relative;
  display: flex;
  flex: none;
  flex-direction: column;
  width: var(--pfs-w, 272px);
  max-width: 100%;
  height: 100%;
  min-height: 0;
  padding: 12px;
  background: var(--pfs-bg);
  font-size: 13px;
  line-height: 20px;
  color: var(--pfs-ink);
  -webkit-font-smoothing: antialiased;
  transition: width 320ms var(--pfs-ease);
}
.dark .pfs {
  --pfs-bg: #141414;
  --pfs-ink: rgba(255, 255, 255, 0.92);
  --pfs-text: rgba(255, 255, 255, 0.64);
  --pfs-muted: rgba(255, 255, 255, 0.48);
  --pfs-line: rgba(255, 255, 255, 0.08);
  --pfs-hover: rgba(255, 255, 255, 0.05);
  --pfs-fill: rgba(255, 255, 255, 0.08);
  --pfs-solid: #f2f2f2;
  --pfs-on-solid: rgba(0, 0, 0, 0.88);
  --pfs-card: #222222;
  --pfs-lift: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);
  --pfs-agent: rgba(77, 141, 255, 0.85);
  --pfs-blue: #4fb0fe;
  --pfs-blue-text: #6fbefe;
  --pfs-pink: #f06db5;
  --pfs-unread: #ff6b6b;
  --pfs-live: #5fc88a;
  --pfs-failed: #ff6b6b;
  --pfs-focus: rgba(77, 141, 255, 0.8);
}
/* The line to the page; a parent that draws its own can set --pfs-edge to transparent */
.pfs::after { content: ""; position: absolute; inset-block: 0; inset-inline-end: 0; width: 1px; background: var(--pfs-edge, var(--pfs-line)); pointer-events: none; }
.pfs[data-folded] { width: 56px; }
.pfs ul { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1px; margin: 0; padding: 0; list-style: none; }
.pfs li { min-width: 0; }
.pfs button { text-align: start; cursor: pointer; }
.pfs button:focus-visible { outline: 2px solid var(--pfs-focus); outline-offset: -1px; }

/* What the rail hides fades; the squares stay where they are */
.pfs-fade { transition: opacity 200ms ease; }
.pfs[data-folded] .pfs-fade { opacity: 0; }

.pfs-head { position: relative; flex: none; height: 32px; }
.pfs-brand { display: flex; align-items: center; justify-content: space-between; height: 100%; padding-inline-end: 30px; overflow: hidden; }
.pfs-workspace { display: flex; align-items: center; min-width: 0; height: 32px; padding-inline: 4px 6px; border-radius: 8px; transition: background-color 150ms ease; }
button.pfs-workspace:hover { background: var(--pfs-hover); }
.pfs-logo { display: grid; flex: none; place-items: center; width: 24px; height: 24px; margin-inline-end: 8px; border-radius: 7px; background: var(--pfs-solid); font-weight: 600; color: var(--pfs-on-solid); }
.pfs-name { min-width: 0; overflow: hidden; font-size: 15px; font-weight: 500; letter-spacing: -0.01em; white-space: nowrap; text-overflow: ellipsis; }
.pfs-updown { flex: none; margin-inline-start: 8px; color: var(--pfs-muted); }
.pfs-tools { display: flex; flex: none; gap: 2px; }
.pfs-icon {
  position: relative;
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--pfs-muted);
  transition: background-color 150ms ease, color 150ms ease, opacity 200ms ease;
}
.pfs-icon:hover { background: var(--pfs-hover); color: var(--pfs-ink); }
.pfs-unread { position: absolute; inset-block-start: 5px; inset-inline-end: 6px; width: 6px; height: 6px; border-radius: 50%; background: var(--pfs-unread); box-shadow: 0 0 0 1.5px var(--pfs-bg); }
.pfs-foldkey { position: absolute; inset-block-start: 2px; inset-inline-end: 0; transition: background-color 150ms ease, color 150ms ease, width 320ms var(--pfs-ease), height 320ms var(--pfs-ease), inset-block-start 320ms var(--pfs-ease); }
.pfs[data-folded] .pfs-foldkey { inset-block-start: 0; width: 32px; height: 32px; }

/* Negative margin and padding leave room for the fill's shadow while the switch folds away */
.pfs-modes { flex: none; height: 50px; margin: 12px -2px -2px; padding: 2px 2px 0; overflow: hidden; transition: height 320ms var(--pfs-ease), margin 320ms var(--pfs-ease), padding 320ms var(--pfs-ease), opacity 200ms ease; }
.pfs[data-folded] .pfs-modes { height: 0; margin-block: 0; padding-top: 0; opacity: 0; }
.pfs-tabs { position: relative; display: grid; grid-template-columns: 1fr 1fr; gap: 4px; height: 32px; }
.pfs-thumb { position: absolute; inset-block: 0; inset-inline-start: 0; width: calc(50% - 2px); border-radius: 8px; background: var(--pfs-card); box-shadow: var(--pfs-lift); transition: translate 380ms var(--pfs-ease); }
.pfs-thumb[data-second] { translate: calc(100% + 4px); }
.pfs-thumb[data-second]:dir(rtl) { translate: calc(-100% - 4px); }
.pfs-tab { position: relative; display: flex; align-items: center; justify-content: center; gap: 8px; min-width: 0; padding-inline: 8px; border-radius: 8px; font-weight: 500; color: var(--pfs-text); transition: color 200ms ease; }
.pfs-tab:hover, .pfs-tab[aria-selected="true"] { color: var(--pfs-ink); }
.pfs-tab-icon { display: grid; flex: none; place-items: center; width: 16px; height: 16px; }
.pfs-tab-label { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }

.pfs-scroll { flex: 1; min-height: 0; margin: 0 -4px; padding: 0 4px; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: none; }
.pfs-head + .pfs-scroll, .pfs[data-folded] .pfs-scroll { margin-top: 14px; }
.pfs-scroll[data-more] { -webkit-mask-image: linear-gradient(#000 calc(100% - 28px), transparent); mask-image: linear-gradient(#000 calc(100% - 28px), transparent); }
.pfs-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 32px;
  padding-inline: 8px 6px;
  overflow: hidden;
  border-radius: 6px;
  transition: background-color 150ms ease;
}
.pfs-row:hover { background: var(--pfs-hover); }
.pfs-row[aria-current] { background: var(--pfs-fill); }
.pfs-lead { display: grid; flex: none; place-items: center; width: 16px; height: 16px; color: var(--pfs-muted); transition: color 150ms ease; }
.pfs-row:hover .pfs-lead, .pfs-row[aria-current] .pfs-lead { color: var(--pfs-ink); }
.pfs-label { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.pfs-count { flex: none; min-width: 20px; padding-inline: 6px; border-radius: 999px; font-size: 12px; line-height: 20px; text-align: center; color: var(--pfs-muted); font-variant-numeric: tabular-nums; }
.pfs-count[data-badge] { background: color-mix(in srgb, var(--pfs-blue) 14%, transparent); font-weight: 500; color: var(--pfs-blue-text); }

.pfs-spaces { margin-top: 18px; }
.pfs-spaces:first-child { margin-top: 0; }
.pfs-heading { display: flex; align-items: center; height: 24px; margin-bottom: 4px; padding-inline: 8px 2px; overflow: hidden; font-size: 12px; font-weight: 500; line-height: 16px; color: var(--pfs-muted); transition: height 320ms var(--pfs-ease), opacity 160ms ease; }
.pfs[data-folded] .pfs-heading { height: 0; opacity: 0; }
.pfs-add { width: 24px; height: 24px; }
.pfs-space { gap: 9px; height: 34px; padding-inline-start: 5px; }
/* A long version gives way before the name does */
.pfs-space .pfs-label { flex: 1 1 auto; }

/* Deep enough for a white glyph; override --pfs-<name> to change one */
.pfs-square {
  position: relative;
  display: grid;
  flex: none;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 7px;
  box-shadow: inset 0 0 0 0.5px rgba(0, 0, 0, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.28);
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  color: #fff;
}
.pfs-square .iconify :is(path, circle, rect) { fill: currentColor; fill-opacity: 0.4; }
.pfs-square[data-gradient="iris"] { background: var(--pfs-iris, radial-gradient(circle at 100% 0%, #f0b4e4, transparent 50%), linear-gradient(20deg, #4f38c8, #6b51df 45%, #8a77ee)); }
.pfs-square[data-gradient="apricot"] { background: var(--pfs-apricot, radial-gradient(circle at 100% 0%, #ffd36c, transparent 50%), linear-gradient(20deg, #d04a2b, #ec6b3b 45%, #ff995c)); }
.pfs-square[data-gradient="lagoon"] { background: var(--pfs-lagoon, radial-gradient(circle at 100% 0%, #9af0c8, transparent 50%), linear-gradient(20deg, #04647a, #0a8f96 45%, #2fb8a8)); }
.pfs-square[data-gradient="ember"] { background: var(--pfs-ember, radial-gradient(circle at 100% 0%, #ff9d50, transparent 50%), linear-gradient(20deg, #c20040, #fb0d50 45%, #ff583e)); }
.pfs-square[data-gradient="ocean"] { background: var(--pfs-ocean, radial-gradient(circle at 100% 0%, #80d0ff, transparent 50%), linear-gradient(20deg, #0048b4, #0862e4 45%, #2e8bff)); }

.pfs-status { display: flex; flex: 0 100000 auto; align-items: center; justify-content: flex-end; gap: 6px; min-width: 6px; margin-inline-start: 1px; font-size: 12px; line-height: 16px; color: var(--pfs-muted); font-variant-numeric: tabular-nums; }
.pfs-status-text { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.pfs-state { position: relative; flex: none; width: 6px; height: 6px; border-radius: 50%; }
.pfs-state[data-status="live"], .pfs-corner[data-status="live"] { background: var(--pfs-live); }
.pfs-state[data-status="failed"], .pfs-corner[data-status="failed"] { background: var(--pfs-failed); }
.pfs-state[data-status="live"]::after { content: ""; position: absolute; inset: 0; border-radius: inherit; background: var(--pfs-live); opacity: 0; animation: pfs-ping 2.4s ease-out infinite; }
.pfs-state[data-status="deploying"] { width: 10px; height: 10px; border: 1.5px solid var(--pfs-line); border-top-color: var(--pfs-text); animation: pfs-spin 0.8s linear infinite; }
@keyframes pfs-ping {
  0% { opacity: 0.35; transform: scale(1); }
  60%, 100% { opacity: 0; transform: scale(2.6); }
}
@keyframes pfs-spin { to { transform: rotate(360deg); } }
/* Folded, the state sits on the square */
.pfs-corner { position: absolute; inset-block-start: -3px; inset-inline-end: -3px; width: 7px; height: 7px; border-radius: 50%; box-shadow: 0 0 0 1.5px var(--pfs-bg); opacity: 0; transition: opacity 200ms ease; }
.pfs-corner[data-status="deploying"] { background: conic-gradient(#8a8a8a 65%, #d4d4d4 0); }
.pfs[data-folded] .pfs-corner { opacity: 1; }
.pfs[data-folded] .pfs-corner[data-status="deploying"] { animation: pfs-spin 0.8s linear infinite; }

.pfs-foot { flex: none; margin-top: 14px; }
.pfs-usage { display: flex; align-items: center; gap: 10px; width: 100%; height: 40px; padding-inline: 10px 12px; overflow: hidden; border-radius: 10px; background: var(--pfs-card); box-shadow: var(--pfs-lift); transition: height 320ms var(--pfs-ease), padding 320ms var(--pfs-ease), background-color 200ms ease, box-shadow 200ms ease; }
button.pfs-usage:hover { background: linear-gradient(var(--pfs-hover), var(--pfs-hover)) var(--pfs-card); }
.pfs[data-folded] .pfs-usage { height: 32px; padding-inline: 8px; background: transparent; box-shadow: none; }
.pfs[data-folded] button.pfs-usage:hover { background: var(--pfs-hover); }
.pfs-ring { flex: none; rotate: -90deg; }
.pfs-ring:dir(rtl) { scale: 1 -1; }
.pfs-ring circle { fill: none; stroke: var(--pfs-fill); stroke-width: 2.25; }
.pfs-ring circle + circle { stroke: var(--pfs-blue); transition: stroke-dashoffset 700ms var(--pfs-ease), stroke 200ms ease; }
.pfs-ring[data-high] circle + circle { stroke: var(--pfs-pink); }
.pfs-usage-label { flex: 1; min-width: 0; overflow: hidden; font-weight: 500; white-space: nowrap; text-overflow: ellipsis; }
.pfs-usage-label > span { font-weight: 400; color: var(--pfs-muted); }
.pfs-usage-value { color: var(--pfs-text); font-variant-numeric: tabular-nums; }
.pfs .pfs-links { margin-top: 8px; }
.pfs-links:first-child { margin-top: 0; }

.pfs-user { display: flex; align-items: center; margin-top: 8px; padding: 10px 4px 0; overflow: hidden; border-top: 1px solid var(--pfs-line); transition: padding 320ms var(--pfs-ease), border-color 200ms ease; }
.pfs-user:first-child { margin-top: 0; }
.pfs[data-folded] .pfs-user { padding-inline: 0; border-color: transparent; }
.pfs-avatar { display: grid; flex: none; place-items: center; width: 32px; height: 32px; overflow: hidden; border-radius: 50%; background: var(--pfs-fill); font-weight: 500; color: var(--pfs-text); }
.pfs-avatar img { width: 100%; height: 100%; object-fit: cover; }
.pfs-who { display: grid; flex: 1; align-content: center; min-width: 0; min-height: 36px; margin-inline: 10px; }
.pfs-who > * { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.pfs-who-name { font-weight: 500; }
.pfs-who-detail { font-size: 12px; line-height: 16px; color: var(--pfs-muted); }

@media (prefers-reduced-motion: reduce) {
  .pfs, .pfs *, .pfs *::before, .pfs *::after { transition: none !important; }
  .pfs-state[data-status="live"]::after { animation: none; }
  .pfs-state[data-status="deploying"], .pfs[data-folded] .pfs-corner[data-status="deploying"] { animation-duration: 2.4s; }
}
</style>
