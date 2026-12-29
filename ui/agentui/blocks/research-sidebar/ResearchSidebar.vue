<script lang="ts">
import type { ResearchItem } from './ResearchRow.vue'

export type { ResearchItem }

export interface ResearchNotebook {
  /** A small heading above it */
  label?: string
  title: string
  /** Iconify name; a folder by default */
  icon?: string
  items: ResearchItem[]
  /** True by default */
  defaultOpen?: boolean
  /** Shows a ••• button on the folder row */
  onMore?: () => void
}

const LABELS = {
  menu: 'menu',
  search: 'Search',
  open: 'Open sidebar',
  close: 'Close sidebar',
  notebook: 'Open notebook',
  more: 'More',
  history: 'Recent',
  showAll: 'All research',
  deepResearch: 'Deep research',
  sources: 'sources',
}

export interface ResearchSidebarProps {
  /** The app's name and its mark: an Iconify name, or the logo slot */
  brand: { name: string, logo?: string }
  /** The dark button on top; `busy` makes its mark twinkle */
  primary?: { label: string, shortcut?: string, busy?: boolean, onClick?: () => void }
  /** Shows a search button beside the dark button */
  onSearch?: () => void
  /** The main places */
  nav?: ResearchItem[]
  /** The open notebook or project */
  notebook?: ResearchNotebook
  /** Recent research; `onShowAll` adds the clock button */
  history?: { label?: string, items: ResearchItem[], onShowAll?: () => void }
  /** The model at the foot; `logo` is an Iconify name, or the model-logo slot */
  model?: { name: string, logo?: string, onClick?: () => void }
  /** The switch next to the model; leave it out to hide the switch */
  deepResearch?: boolean
  /** The connected sources: up to four tiles and the count. `color` tints a one-colour icon */
  sources?: { count: number, apps?: { name: string, icon: string, color?: string }[], onClick?: () => void }
  /** The person signed in */
  user?: { name: string, detail?: string, avatar?: string, onClick?: () => void }
  /** Id of the place you're in */
  current?: string
  /** Folded into a rail; leave out to let the panel button decide */
  collapsed?: boolean
  defaultCollapsed?: boolean
  /** Words for screen readers and the switch */
  labels?: Partial<typeof LABELS>
}
</script>

<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import AgentMark from '../../agents/deep-research-progress/AgentMark.vue'
import Switch from '../../inputs/switch/Switch.vue'
import ResearchRow, { keys } from './ResearchRow.vue'

const props = withDefaults(defineProps<ResearchSidebarProps>(), {
  nav: () => [],
  deepResearch: undefined,
  collapsed: undefined,
  defaultCollapsed: false,
})
const emit = defineEmits<{
  /** A place was picked */
  'select': [id: string]
  'update:current': [id: string]
  'update:deepResearch': [on: boolean]
  'update:collapsed': [collapsed: boolean]
}>()
defineSlots<{ 'logo'?: () => unknown, 'model-logo'?: () => unknown, 'item-icon'?: (p: { item: ResearchItem }) => unknown }>()

const uid = useId()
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
  const pick = (list?: ResearchItem[]) => (list ?? []).filter(x => x?.id && !seen.has(x.id) && seen.add(x.id))
  return { nav: pick(props.nav), pages: pick(props.notebook?.items), history: pick(props.history?.items) }
})

const open = ref(props.notebook?.defaultOpen ?? true)
const within = computed(() => (folded.value || !open.value) && menu.value.pages.some(p => p.id === props.current))

function select(id: string) {
  emit('select', id)
  emit('update:current', id)
}

const count = computed(() => {
  const n = props.sources?.count
  return `${(Number.isFinite(n) ? n! : 0).toLocaleString()} ${words.value.sources}`
})
const broken = ref(false)
watch(() => props.user?.avatar, () => (broken.value = false))
</script>

<template>
  <aside class="rsb" :data-folded="folded || undefined" :aria-label="`${brand.name} ${words.menu}`">
    <div class="rsb-head">
      <div class="rsb-brand rsb-fade" :aria-hidden="folded || undefined">
        <span v-if="brand.logo || $slots.logo" class="rsb-logo"><slot name="logo"><UIcon v-if="brand.logo" :name="brand.logo" class="size-[22px]" /></slot></span>
        <span class="rsb-name" :title="brand.name">{{ brand.name }}</span>
      </div>
      <button type="button" class="rsb-card-key rsb-foldkey" :aria-label="folded ? words.open : words.close" :title="folded ? words.open : words.close" :aria-expanded="!folded" @click="fold">
        <UIcon name="i-hugeicons-sidebar-left" class="size-4" />
      </button>
    </div>

    <div v-if="primary || onSearch" class="rsb-top">
      <button v-if="primary" type="button" class="rsb-primary" :aria-label="folded ? primary.label : undefined" :title="folded ? primary.label : undefined" @click="primary.onClick?.()">
        <span class="rsb-lead"><AgentMark id="new" :working="primary.busy" color="currentColor" /></span>
        <span class="rsb-label rsb-fade">{{ primary.label }}</span>
        <kbd v-if="primary.shortcut" class="rsb-kbd rsb-fade" dir="ltr"><span v-for="(k, i) in keys(primary.shortcut)" :key="i">{{ k }}</span></kbd>
      </button>
      <button v-if="onSearch" type="button" class="rsb-card-key rsb-search" :data-alone="!primary || undefined" :inert="folded && !!primary" :aria-label="words.search" :title="words.search" @click="onSearch()">
        <UIcon name="i-hugeicons-search-01" class="size-4" />
      </button>
    </div>

    <div class="rsb-scroll">
      <ul v-if="menu.nav.length">
        <li v-for="item in menu.nav" :key="item.id">
          <ResearchRow :item="item" :folded="folded" :current="item.id === current" @pick="select">
            <template v-if="$slots['item-icon']" #icon="p"><slot name="item-icon" v-bind="p" /></template>
          </ResearchRow>
        </li>
      </ul>

      <section v-if="notebook" class="rsb-section" :aria-label="notebook.label ?? words.notebook">
        <div v-if="notebook.label" class="rsb-heading rsb-heading--fold rsb-fade" aria-hidden="true"><span class="rsb-label">{{ notebook.label }}</span></div>
        <div class="rsb-book">
          <button
            type="button"
            class="rsb-row"
            :data-open="open || undefined"
            :data-within="within || undefined"
            :data-more="!!notebook.onMore || undefined"
            :aria-expanded="folded ? false : open"
            :aria-controls="`${uid}-pages`"
            :aria-label="folded ? notebook.title : undefined"
            :title="notebook.title"
            @click="folded ? (open = true, fold()) : (open = !open)"
          >
            <span class="rsb-lead"><UIcon :name="notebook.icon ?? 'i-hugeicons-folder-01'" class="size-4" /></span>
            <span class="rsb-label rsb-fade">{{ notebook.title }}</span>
            <span class="rsb-end rsb-fade"><span class="rsb-chevron"><UIcon name="i-hugeicons-arrow-down-01" class="size-3" /></span></span>
          </button>
          <button v-if="notebook.onMore" type="button" class="rsb-icon rsb-more rsb-fade" :inert="folded" :aria-label="`${words.more}: ${notebook.title}`" :title="words.more" @click="notebook.onMore()">
            <UIcon name="i-hugeicons-more-horizontal" class="size-4" />
          </button>
        </div>
        <div :id="`${uid}-pages`" class="rsb-slide" :data-open="open && !folded || undefined" :inert="folded || !open">
          <div>
            <ul class="rsb-tree">
              <li v-for="item in menu.pages" :key="item.id">
                <ResearchRow :item="item" page :current="item.id === current" @pick="select">
                  <template v-if="$slots['item-icon']" #icon="p"><slot name="item-icon" v-bind="p" /></template>
                </ResearchRow>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section v-if="history && (menu.history.length || history.onShowAll)" class="rsb-section" :aria-label="history.label ?? words.history">
        <div class="rsb-heading rsb-fade" :inert="folded">
          <span class="rsb-label" aria-hidden="true">{{ history.label ?? words.history }}</span>
          <button v-if="history.onShowAll" type="button" class="rsb-icon" :aria-label="words.showAll" :title="words.showAll" @click="history.onShowAll()">
            <UIcon name="i-hugeicons-clock-01" class="size-4" />
          </button>
        </div>
        <ul class="rsb-history">
          <!-- A row of only words has nothing to show in the rail -->
          <li v-for="item in menu.history" :key="item.id" :inert="folded && !item.icon && !item.agent">
            <ResearchRow :item="item" :folded="folded" :current="item.id === current" @pick="select">
              <template v-if="$slots['item-icon'] && (item.icon || item.agent)" #icon="p"><slot name="item-icon" v-bind="p" /></template>
            </ResearchRow>
          </li>
        </ul>
      </section>
    </div>

    <div v-if="sources || model || deepResearch !== undefined" class="rsb-card">
      <div v-if="sources" class="rsb-slide" :data-open="!folded || undefined" :inert="folded">
        <div>
          <component :is="sources.onClick ? 'button' : 'div'" :type="sources.onClick ? 'button' : undefined" class="rsb-sources" @click="sources.onClick?.()">
            <span v-if="sources.apps?.length" class="rsb-apps">
              <span v-for="app in sources.apps.slice(0, 4)" :key="app.name" class="rsb-tile" :title="app.name" :style="{ color: app.color }">
                <UIcon :name="app.icon" class="size-3.5" aria-hidden="true" />
              </span>
            </span>
            <span class="rsb-count">{{ count }}</span>
            <span v-if="sources.onClick" class="rsb-end"><UIcon name="i-hugeicons-arrow-right-01" class="rsb-go size-3" /></span>
          </component>
        </div>
      </div>
      <div v-if="model || deepResearch !== undefined" class="rsb-model-row" :data-line="!!sources || undefined">
        <component
          :is="model.onClick ? 'button' : 'div'"
          v-if="model"
          :type="model.onClick ? 'button' : undefined"
          class="rsb-model"
          :aria-label="folded && model.onClick ? model.name : undefined"
          :title="model.name"
          @click="model.onClick?.()"
        >
          <span class="rsb-lead"><slot name="model-logo"><UIcon v-if="model.logo" :name="model.logo" class="size-3.5" /><template v-else>{{ model.name[0] }}</template></slot></span>
          <span class="rsb-model-name rsb-fade">{{ model.name }}</span>
          <span v-if="model.onClick" class="rsb-end rsb-fade"><UIcon name="i-hugeicons-arrow-down-01" class="size-3" /></span>
        </component>
        <Switch
          v-if="deepResearch !== undefined"
          class="rsb-deep rsb-fade"
          size="sm"
          placement="end"
          :label="words.deepResearch"
          :model-value="deepResearch"
          :inert="folded"
          @update:model-value="emit('update:deepResearch', $event)"
        />
      </div>
    </div>

    <component
      :is="user.onClick ? 'button' : 'div'"
      v-if="user"
      :type="user.onClick ? 'button' : undefined"
      class="rsb-user"
      :aria-label="folded && user.onClick ? user.name : undefined"
      :title="folded ? user.name : undefined"
      @click="user.onClick?.()"
    >
      <span class="rsb-avatar">
        <img v-if="user.avatar && !broken" :src="user.avatar" :alt="folded && !user.onClick ? user.name : ''" @error="broken = true">
        <template v-else>{{ user.name.trim()[0] }}</template>
      </span>
      <span class="rsb-who rsb-fade" :aria-hidden="folded || undefined">
        <span class="rsb-who-name" :title="user.name">{{ user.name }}</span>
        <span v-if="user.detail" class="rsb-who-detail" :title="user.detail">{{ user.detail }}</span>
      </span>
      <span v-if="user.onClick" class="rsb-end rsb-fade"><UIcon name="i-hugeicons-unfold-more" class="size-3" /></span>
    </component>
  </aside>
</template>

<style>
.rsb {
  --rsb-bg: #fafafa;
  --rsb-ring: inset 0 0 0 0.5px rgba(0, 0, 0, 0.06);
  --rsb-ink: rgba(0, 0, 0, 0.88);
  --rsb-text: rgba(0, 0, 0, 0.61);
  --rsb-muted: rgba(0, 0, 0, 0.45);
  --rsb-line: rgba(0, 0, 0, 0.06);
  --rsb-branch: #d5d5d5;
  --rsb-hover: rgba(0, 0, 0, 0.04);
  --rsb-open: rgba(0, 0, 0, 0.04);
  --rsb-fill: rgba(0, 0, 0, 0.06);
  --rsb-solid: rgba(0, 0, 0, 0.88);
  --rsb-solid-hover: rgba(0, 0, 0, 0.78);
  --rsb-on-solid: #fcfcfc;
  --rsb-on-solid-muted: rgba(255, 255, 255, 0.55);
  --rsb-card: #ffffff;
  --rsb-lift: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --rsb-agent: rgba(0, 96, 226, 0.78);
  --rsb-focus: rgba(0, 96, 226, 0.7);
  --rsb-ease: cubic-bezier(0.32, 0.72, 0, 1);

  display: flex;
  flex: none;
  flex-direction: column;
  width: var(--rsb-w, 272px);
  max-width: 100%;
  height: 100%;
  min-height: 0;
  padding: 14px 12px 12px;
  border-radius: 12px;
  background: var(--rsb-bg);
  box-shadow: var(--rsb-ring);
  font-size: 13px;
  line-height: 20px;
  color: var(--rsb-ink);
  -webkit-font-smoothing: antialiased;
  transition: width 320ms var(--rsb-ease);
}
.dark .rsb {
  --rsb-bg: #161616;
  --rsb-ring: inset 0 0 0 0.5px rgba(255, 255, 255, 0.08);
  --rsb-ink: rgba(255, 255, 255, 0.92);
  --rsb-text: rgba(255, 255, 255, 0.64);
  --rsb-muted: rgba(255, 255, 255, 0.48);
  --rsb-line: rgba(255, 255, 255, 0.08);
  --rsb-branch: #404040;
  --rsb-hover: rgba(255, 255, 255, 0.05);
  --rsb-open: rgba(255, 255, 255, 0.05);
  --rsb-fill: rgba(255, 255, 255, 0.08);
  --rsb-solid: #f2f2f2;
  --rsb-solid-hover: #dedede;
  --rsb-on-solid: rgba(0, 0, 0, 0.88);
  --rsb-on-solid-muted: rgba(0, 0, 0, 0.45);
  --rsb-card: #222222;
  --rsb-lift: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);
  --rsb-agent: rgba(77, 141, 255, 0.85);
  --rsb-focus: rgba(77, 141, 255, 0.8);
}
.rsb[data-folded] { width: 56px; }
.rsb ul { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1px; margin: 0; padding: 0; list-style: none; }
.rsb li { position: relative; min-width: 0; }
.rsb button { text-align: start; cursor: pointer; }
.rsb button:focus-visible { outline: 2px solid var(--rsb-focus); outline-offset: -1px; }

/* What the rail hides fades; the icons stay where they are */
.rsb-fade { transition: opacity 200ms ease; }
.rsb[data-folded] .rsb-fade { opacity: 0; }

.rsb-lead { display: grid; flex: none; place-items: center; width: 16px; height: 16px; color: var(--rsb-muted); transition: color 150ms ease; }
.rsb-label { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.rsb-end { display: grid; flex: none; place-items: center end; font-size: 12px; line-height: 16px; color: var(--rsb-muted); font-variant-numeric: tabular-nums; }
.rsb-end > .size-3 { margin-inline: 2px; }
.rsb-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  color: var(--rsb-muted);
  transition: background-color 150ms ease, color 150ms ease, opacity 200ms ease;
}
.rsb-icon:hover { background: var(--rsb-hover); color: var(--rsb-ink); }
.rsb-card-key { display: grid; place-items: center; border-radius: 6px; background: var(--rsb-card); box-shadow: var(--rsb-lift); }
.rsb-card-key:hover { background: linear-gradient(var(--rsb-hover), var(--rsb-hover)) var(--rsb-card); }
.rsb-kbd { display: flex; flex: none; gap: 2px; font: inherit; font-size: 13px; line-height: 20px; }

.rsb-head { position: relative; flex: none; height: 32px; }
.rsb-brand { display: flex; align-items: center; gap: 8px; height: 100%; padding-inline: 4px 36px; overflow: hidden; }
.rsb-logo { display: grid; flex: none; place-items: center; width: 22px; height: 22px; }
.rsb-name { min-width: 0; overflow: hidden; font-size: 17px; font-weight: 500; line-height: 24px; letter-spacing: -0.02em; white-space: nowrap; text-overflow: ellipsis; }
.rsb-foldkey { position: absolute; inset-block-start: 2px; inset-inline-end: 0; width: 28px; height: 28px; transition: background-color 150ms ease, width 320ms var(--rsb-ease), height 320ms var(--rsb-ease), inset-block-start 320ms var(--rsb-ease); }
.rsb[data-folded] .rsb-foldkey { inset-block-start: 0; width: 32px; height: 32px; }

.rsb-top { display: flex; flex: none; margin-top: 12px; }
.rsb-primary {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 8px;
  min-width: 0;
  height: 36px;
  padding-inline: 8px;
  overflow: hidden;
  border-radius: 8px;
  background: var(--rsb-solid);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
  font-weight: 500;
  color: var(--rsb-on-solid);
  transition: background-color 150ms ease, height 320ms var(--rsb-ease);
}
.rsb-primary:hover { background: var(--rsb-solid-hover); }
.rsb-primary .rsb-lead { color: inherit; }
.rsb-primary .rsb-kbd { color: var(--rsb-on-solid-muted); }
.rsb button.rsb-primary:focus-visible { outline-offset: 2px; }
.rsb-search { flex: none; width: 36px; height: 36px; margin-inline-start: 6px; overflow: hidden; transition: width 320ms var(--rsb-ease), height 320ms var(--rsb-ease), margin 320ms var(--rsb-ease), opacity 160ms ease, background-color 150ms ease; }
.rsb-search[data-alone] { margin-inline-start: 0; }
.rsb[data-folded] .rsb-primary { height: 32px; }
.rsb[data-folded] .rsb-search:not([data-alone]) { width: 0; height: 32px; margin-inline-start: 0; opacity: 0; }
.rsb[data-folded] .rsb-search[data-alone] { width: 32px; height: 32px; }

.rsb-scroll { flex: 1; min-height: 0; margin: 8px -4px 0; padding: 4px 4px 0; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: none; }
.rsb-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 32px;
  padding-inline: 8px;
  overflow: hidden;
  border-radius: 6px;
  transition: background-color 150ms ease;
}
.rsb-row:hover { background: var(--rsb-hover); }
.rsb-row[data-open] { background: var(--rsb-open); }
.rsb-row[data-open]:hover, .rsb-row[aria-current], .rsb-row[data-within] { background: var(--rsb-fill); }
.rsb-row:hover .rsb-lead, .rsb-row[aria-current] .rsb-lead, .rsb-row[data-within] .rsb-lead { color: var(--rsb-ink); }
.rsb:not([data-folded]) .rsb-row[data-action] { padding-inline-end: 34px; }
.rsb-row[data-page] { height: 30px; }
.rsb-badge { min-width: 20px; padding-inline: 6px; border-radius: 6px; background: var(--rsb-fill); font-weight: 500; line-height: 20px; text-align: center; color: var(--rsb-text); }
.rsb-action { position: absolute; inset-block-start: 4px; inset-inline-end: 4px; }

.rsb-section { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--rsb-line); }
.rsb-section:first-child { margin-top: 0; padding-top: 0; border-top: 0; }
.rsb-heading { display: flex; align-items: center; height: 24px; margin-bottom: 4px; padding-inline: 8px 2px; overflow: hidden; font-size: 12px; font-weight: 500; line-height: 16px; color: var(--rsb-muted); }
.rsb-heading--fold { transition: height 320ms var(--rsb-ease), margin 320ms var(--rsb-ease), opacity 160ms ease; }
.rsb[data-folded] .rsb-heading--fold { height: 0; margin-bottom: 0; }
.rsb-book { position: relative; }
.rsb-chevron { display: grid; place-items: center; width: 16px; height: 16px; transition: rotate 240ms var(--rsb-ease); }
.rsb-row[data-open] .rsb-chevron { rotate: 180deg; }
.rsb-more { position: absolute; inset-block-start: 4px; inset-inline-end: 28px; }
.rsb:not([data-folded]) .rsb-row[data-more] .rsb-label { margin-inline-end: 24px; }

.rsb-slide { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: 0fr; transition: grid-template-rows 260ms var(--rsb-ease); }
.rsb-slide[data-open] { grid-template-rows: 1fr; }
.rsb-slide > * { min-height: 0; overflow: hidden; }
.rsb .rsb-tree { gap: 0; padding-top: 4px; padding-inline-start: 20px; }
.rsb-tree > li::before {
  content: "";
  position: absolute;
  inset-block-start: 0;
  inset-inline-start: -4px;
  z-index: 1;
  width: 8px;
  height: 14px;
  border: solid var(--rsb-branch);
  border-width: 0 0 1px;
  border-inline-start-width: 1px;
  border-end-start-radius: 6px;
  pointer-events: none;
}
.rsb-tree > li:not(:last-child)::after { content: ""; position: absolute; inset-block: 0; inset-inline-start: -4px; width: 1px; background: var(--rsb-branch); pointer-events: none; }

.rsb-card { flex: none; margin-top: 12px; padding: 4px; border-radius: 10px; background: var(--rsb-card); box-shadow: var(--rsb-lift); transition: background-color 200ms ease, box-shadow 200ms ease, padding 320ms var(--rsb-ease); }
.rsb[data-folded] .rsb-card { padding: 0; background: transparent; box-shadow: none; }
.rsb-card .rsb-slide { transition-duration: 320ms; }
.rsb-sources { display: flex; align-items: center; gap: 8px; width: 100%; height: 40px; padding-inline: 5px 4px; border-radius: 6px 6px 0 0; color: var(--rsb-text); transition: background-color 150ms ease; }
.rsb[data-folded] .rsb-sources { min-width: 240px; }
button.rsb-sources:hover { background: var(--rsb-hover); }
.rsb-apps { display: flex; flex: none; gap: 4px; }
.rsb-tile { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 6px; background: var(--rsb-card); box-shadow: var(--rsb-lift); }
.rsb-count { flex: 1; min-width: 0; overflow: hidden; font-size: 12px; line-height: 16px; text-align: end; white-space: nowrap; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
.rsb:dir(rtl) .rsb-go { rotate: 180deg; }
.rsb-model-row { display: flex; align-items: center; justify-content: space-between; overflow: hidden; border-top: 0 solid var(--rsb-line); transition: padding 320ms var(--rsb-ease), border-color 200ms ease; }
.rsb-model-row[data-line] { padding-top: 3px; border-top-width: 1px; }
.rsb[data-folded] .rsb-model-row { padding-top: 0; border-color: transparent; }
.rsb-model { display: flex; flex: 0 1 auto; align-items: center; gap: 8px; min-width: 0; height: 32px; padding-inline: 4px; overflow: hidden; border-radius: 6px; transition: background-color 150ms ease, padding 320ms var(--rsb-ease); }
.rsb[data-folded] .rsb-model { flex: none; width: 32px; padding-inline: 8px; }
button.rsb-model:hover { background: var(--rsb-hover); }
.rsb-model-name { min-width: 0; overflow: hidden; font-weight: 500; white-space: nowrap; text-overflow: ellipsis; }
.rsb .rsb-deep { --swc-w: 28px; flex: none; padding-inline: 4px; font-size: 12px; line-height: 16px; }
.rsb .rsb-deep .swc-row { align-items: center; gap: 8px; }
.rsb .rsb-deep .swc-label { color: var(--rsb-text); white-space: nowrap; }

.rsb-user { display: flex; flex: none; align-items: center; gap: 10px; width: 100%; height: 48px; margin-top: 8px; padding-inline: 4px; overflow: hidden; border-radius: 8px; transition: background-color 150ms ease, padding 320ms var(--rsb-ease); }
button.rsb-user:hover { background: var(--rsb-hover); }
.rsb[data-folded] .rsb-user { padding-inline: 0; background: transparent; }
.rsb-avatar { display: grid; flex: none; place-items: center; width: 32px; height: 32px; overflow: hidden; border-radius: 50%; background: var(--rsb-fill); font-weight: 500; color: var(--rsb-text); }
.rsb-avatar img { width: 100%; height: 100%; object-fit: cover; }
.rsb-who { display: grid; flex: 1; min-width: 0; }
.rsb-who > * { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.rsb-who-name { font-weight: 500; }
.rsb-who-detail { font-size: 12px; line-height: 16px; color: var(--rsb-muted); }

@media (prefers-reduced-motion: reduce) {
  .rsb, .rsb *, .rsb *::before, .rsb *::after { transition: none !important; }
}
</style>
