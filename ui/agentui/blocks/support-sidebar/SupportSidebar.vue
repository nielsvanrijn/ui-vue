<script lang="ts">
import type { SupportGroup, SupportItem, SupportLabels, SupportSla, SupportUser } from './support'

export type { SupportGroup, SupportItem, SupportLabels, SupportSla, SupportUser }

export interface SupportSidebarProps {
  /** The workspace on top; `logo` is an Iconify name (or the logo slot), otherwise the first letter */
  workspace: { name: string, logo?: string }
  /** Shows a search button in the head */
  onSearch?: () => void
  /** The queues on top */
  nav?: SupportItem[]
  /** Folding groups below; an item's children hang under it as a tree */
  groups?: SupportGroup[]
  /** How replies keep to their SLA */
  sla?: SupportSla
  /** The person signed in */
  user?: SupportUser
  /** Id of the place you're in */
  current?: string
  /** Folded into a rail; leave out to let the fold button decide */
  collapsed?: boolean
  defaultCollapsed?: boolean
  /** Words for buttons, presence, the SLA and screen readers */
  labels?: Partial<SupportLabels>
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import SupportRow from './SupportRow.vue'
import { SUPPORT_LABELS } from './support'

const props = withDefaults(defineProps<SupportSidebarProps>(), {
  nav: () => [],
  groups: () => [],
  collapsed: undefined,
  defaultCollapsed: false,
})
const emit = defineEmits<{
  /** A place was picked */
  'select': [id: string]
  'update:current': [id: string]
  'update:collapsed': [collapsed: boolean]
}>()
defineSlots<{ 'logo'?: () => unknown, 'item-icon'?: (p: { item: SupportItem }) => unknown }>()

const uid = useId()
const words = computed(() => ({ ...SUPPORT_LABELS, ...props.labels }))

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
  const pick = <T extends { id: string }>(list: T[] | undefined, used: Set<string>) =>
    (list ?? []).filter(x => x?.id && !used.has(x.id) && used.add(x.id))
  const items = (list?: SupportItem[]) => pick(list, seen).map(item => ({ item, children: pick(item.children, seen) }))
  return {
    nav: items(props.nav),
    groups: pick(props.groups, new Set()).map(group => ({ group, items: items(group.items) })),
  }
})

// Folds the user changed; everything else follows defaultOpen
const toggled = ref<Record<string, boolean>>({})
const isOpen = (kind: 'group' | 'tree', x: { id: string, defaultOpen?: boolean }) => toggled.value[`${kind}:${x.id}`] ?? x.defaultOpen ?? true
function toggle(kind: 'group' | 'tree', x: { id: string, defaultOpen?: boolean }) {
  toggled.value = { ...toggled.value, [`${kind}:${x.id}`]: !isOpen(kind, x) }
}

function select(id: string) {
  emit('select', id)
  emit('update:current', id)
}

const amount = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0)
const format = (n: number) => n.toLocaleString()
const sla = computed(() => {
  if (!props.sla) return undefined
  const parts = [
    { id: 'on', word: words.value.onTime, n: amount(props.sla.onTime) },
    { id: 'risk', word: words.value.atRisk, n: amount(props.sla.atRisk) },
    { id: 'late', word: words.value.breached, n: amount(props.sla.breached) },
  ]
  const total = parts.reduce((sum, p) => sum + p.n, 0)
  return {
    parts: parts.filter(p => p.n).map(p => ({ ...p, share: p.n / total })),
    counts: parts.filter(p => p.n && p.id !== 'on'),
    spoken: `${[props.sla.label, props.sla.value].filter(Boolean).join(', ')}. ${parts.map(p => `${format(p.n)} ${p.word}`).join(', ')}`,
  }
})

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
  <aside class="sps" :data-folded="folded || undefined" :data-ready="ready || undefined" :aria-label="`${workspace.name} ${words.menu}`">
    <div class="sps-head">
      <div class="sps-brand sps-fade" :inert="folded">
        <span class="sps-logo"><slot name="logo"><UIcon v-if="workspace.logo" :name="workspace.logo" class="size-3.5" /><template v-else>{{ workspace.name[0] }}</template></slot></span>
        <span class="sps-name" :title="workspace.name">{{ workspace.name }}</span>
        <button v-if="onSearch" type="button" class="sps-icon" :aria-label="words.search" :title="words.search" @click="onSearch()">
          <UIcon name="i-hugeicons-search-01" class="size-4" />
        </button>
      </div>
      <button type="button" class="sps-foldkey" :aria-label="folded ? words.open : words.close" :title="folded ? words.open : words.close" :aria-expanded="!folded" @click="fold">
        <UIcon name="i-hugeicons-arrow-left-double" class="size-3.5" />
      </button>
    </div>

    <div ref="scroller" class="sps-scroll" :data-more="more || undefined" @scroll.passive="measure">
      <div ref="content">
        <ul v-if="menu.nav.length" class="sps-list">
          <li v-for="{ item } in menu.nav" :key="item.id">
            <SupportRow :item="item" :labels="words" :folded="folded" :current="item.id === current" @pick="select">
              <template v-if="$slots['item-icon']" #icon="p"><slot name="item-icon" v-bind="p" /></template>
            </SupportRow>
          </li>
        </ul>

        <section v-for="{ group, items } in menu.groups" :key="group.id" class="sps-group" :aria-label="group.label">
          <button
            type="button"
            class="sps-heading"
            :inert="folded"
            :aria-expanded="isOpen('group', group)"
            :aria-controls="`${uid}-g-${group.id}`"
            @click="toggle('group', group)"
          >
            <span class="sps-heading-text">{{ group.label }}</span>
            <UIcon name="i-hugeicons-arrow-down-01" class="sps-chevron size-3" />
          </button>
          <div :id="`${uid}-g-${group.id}`" class="sps-slide" :data-open="isOpen('group', group) || undefined" :inert="!isOpen('group', group)">
            <ul class="sps-list">
              <li v-for="{ item, children } in items" :key="item.id">
                <SupportRow
                  :item="item"
                  :labels="words"
                  :folded="folded"
                  :current="item.id === current"
                  :within="(folded || !isOpen('tree', item)) && children.some(c => c.id === current)"
                  :data-parent="children.length > 0 || undefined"
                  @pick="select"
                >
                  <template v-if="$slots['item-icon']" #icon="p"><slot name="item-icon" v-bind="p" /></template>
                </SupportRow>
                <template v-if="children.length">
                  <button
                    type="button"
                    class="sps-icon sps-treekey sps-fade"
                    :inert="folded"
                    :aria-label="`${isOpen('tree', item) ? words.hide : words.show} ${item.label}`"
                    :aria-expanded="isOpen('tree', item)"
                    :aria-controls="`${uid}-t-${item.id}`"
                    @click="toggle('tree', item)"
                  >
                    <UIcon name="i-hugeicons-arrow-down-01" class="sps-chevron size-3" />
                  </button>
                  <div :id="`${uid}-t-${item.id}`" class="sps-slide" :data-open="!folded && isOpen('tree', item) || undefined" :inert="folded || !isOpen('tree', item)">
                    <ul class="sps-list sps-tree">
                      <li v-for="sub in children" :key="sub.id">
                        <SupportRow :item="sub" :labels="words" :current="sub.id === current" child @pick="select">
                          <template v-if="$slots['item-icon']" #icon="p"><slot name="item-icon" v-bind="p" /></template>
                        </SupportRow>
                      </li>
                    </ul>
                  </div>
                </template>
              </li>
            </ul>
          </div>
        </section>
      </div>
    </div>

    <div v-if="sla || user" class="sps-foot">
      <div v-if="props.sla && sla" class="sps-slide sps-sla-slide" :data-open="!folded || undefined" :inert="folded">
        <div>
          <component
            :is="props.sla.onClick ? 'button' : 'div'"
            :type="props.sla.onClick ? 'button' : undefined"
            :role="props.sla.onClick ? undefined : 'img'"
            class="sps-sla"
            :aria-label="sla.spoken"
            @click="props.sla.onClick?.()"
          >
            <span class="sps-sla-line">
              <span class="sps-sla-label">{{ props.sla.label }}</span>
              <span class="sps-sla-value">{{ props.sla.value }}</span>
            </span>
            <span class="sps-bar">
              <i v-for="p in sla.parts" :key="p.id" :data-part="p.id" :style="{ flexGrow: ready ? p.share : 0 }" />
            </span>
            <span v-if="sla.counts.length" class="sps-counts">
              <span v-for="p in sla.counts" :key="p.id"><i :data-part="p.id" />{{ format(p.n) }} {{ p.word }}</span>
            </span>
          </component>
        </div>
      </div>

      <div v-if="user" class="sps-user">
        <span class="sps-avatar" :title="folded ? user.name : undefined">
          <img v-if="user.avatar && !broken" :src="user.avatar" :alt="folded ? user.name : ''" @error="broken = true">
          <template v-else>{{ user.name.trim()[0] }}</template>
        </span>
        <span class="sps-who sps-fade" :aria-hidden="folded || undefined">
          <span class="sps-who-name" :title="user.name">{{ user.name }}</span>
          <span v-if="user.detail" class="sps-who-detail" :title="user.detail">{{ user.detail }}</span>
        </span>
        <button v-if="user.onSettings" type="button" class="sps-icon sps-fade" :inert="folded" :aria-label="words.settings" :title="words.settings" @click="user.onSettings()">
          <UIcon name="i-hugeicons-settings-01" class="size-4" />
        </button>
      </div>
    </div>
  </aside>
</template>

<style>
.sps {
  --sps-bg: #ffffff;
  --sps-ink: rgba(0, 0, 0, 0.88);
  --sps-text: rgba(0, 0, 0, 0.61);
  --sps-muted: rgba(0, 0, 0, 0.45);
  --sps-line: rgba(0, 0, 0, 0.1);
  --sps-hover: rgba(0, 0, 0, 0.035);
  --sps-fill: rgba(0, 0, 0, 0.05);
  --sps-solid: rgba(0, 0, 0, 0.88);
  --sps-on-solid: #fcfcfc;
  --sps-key: #ffffff;
  --sps-tile: #ffffff;
  --sps-well: #f8f8f8;
  --sps-well-ring: inset 0 0 0 0.5px rgba(0, 0, 0, 0.06);
  --sps-lift: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --sps-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.04), 0 8px 24px -12px rgba(0, 0, 0, 0.12);
  --sps-agent: rgba(0, 96, 226, 0.78);
  --sps-blue: #0190fe;
  --sps-blue-text: #0176d0;
  --sps-pink: #ee3e9e;
  --sps-unread: #e5484d;
  --sps-online: #2f9e5f;
  --sps-away: #e0a100;
  --sps-offline: rgba(0, 0, 0, 0.25);
  --sps-focus: rgba(0, 96, 226, 0.7);
  --sps-ease: cubic-bezier(0.32, 0.72, 0, 1);

  display: flex;
  flex: none;
  flex-direction: column;
  width: var(--sps-w, 272px);
  max-width: 100%;
  height: 100%;
  min-height: 0;
  padding: 12px;
  border-radius: 14px;
  background: var(--sps-bg);
  box-shadow: var(--sps-shadow);
  font-size: 13px;
  line-height: 20px;
  color: var(--sps-ink);
  -webkit-font-smoothing: antialiased;
  transition: width 320ms var(--sps-ease);
}
.dark .sps {
  --sps-bg: #1c1c1c;
  --sps-ink: rgba(255, 255, 255, 0.92);
  --sps-text: rgba(255, 255, 255, 0.64);
  --sps-muted: rgba(255, 255, 255, 0.48);
  --sps-line: rgba(255, 255, 255, 0.14);
  --sps-hover: rgba(255, 255, 255, 0.05);
  --sps-fill: rgba(255, 255, 255, 0.08);
  --sps-solid: #f2f2f2;
  --sps-on-solid: rgba(0, 0, 0, 0.88);
  --sps-key: rgba(255, 255, 255, 0.06);
  --sps-tile: #262626;
  --sps-well: #141414;
  --sps-well-ring: inset 0 0 0 0.5px rgba(255, 255, 255, 0.08);
  --sps-lift: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --sps-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 8px 24px -12px rgba(0, 0, 0, 0.6);
  --sps-agent: rgba(77, 141, 255, 0.85);
  --sps-blue: #4fb0fe;
  --sps-blue-text: #6fbefe;
  --sps-pink: #f06db5;
  --sps-unread: #ff6b6b;
  --sps-online: #5fc88a;
  --sps-away: #f0b429;
  --sps-offline: rgba(255, 255, 255, 0.3);
  --sps-focus: rgba(77, 141, 255, 0.8);
}
.sps[data-folded] { width: 56px; }
.sps ul { margin: 0; padding: 0; list-style: none; }
.sps button { text-align: start; cursor: pointer; }
.sps button:focus-visible { outline: 2px solid var(--sps-focus); outline-offset: -1px; }

/* What the rail hides fades; the squares stay where they are */
.sps-fade { transition: opacity 200ms ease; }
.sps[data-folded] .sps-fade { opacity: 0; }

.sps-head { position: relative; flex: none; height: 32px; }
.sps-brand { display: flex; align-items: center; height: 100%; padding-inline: 4px 32px; overflow: hidden; }
.sps-logo {
  display: grid;
  flex: none;
  place-items: center;
  width: 24px;
  height: 24px;
  margin-inline-end: 8px;
  border-radius: 7px;
  background: var(--sps-solid);
  color: var(--sps-on-solid);
  font-weight: 600;
}
.sps-name { flex: 1; min-width: 0; overflow: hidden; font-size: 15px; font-weight: 500; letter-spacing: -0.01em; white-space: nowrap; text-overflow: ellipsis; }
.sps-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--sps-muted);
  transition: background-color 150ms ease, color 150ms ease, opacity 200ms ease;
}
.sps-icon:hover { background: var(--sps-hover); color: var(--sps-ink); }
.sps-foldkey {
  position: absolute;
  inset-block-start: 2px;
  inset-inline-end: 0;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--sps-key);
  box-shadow: var(--sps-lift);
  color: var(--sps-muted);
  transition: color 150ms ease, inset-inline-end 320ms var(--sps-ease);
}
.sps-foldkey:hover { color: var(--sps-ink); }
.sps-foldkey > * { transition: rotate 320ms var(--sps-ease); }
.sps[data-folded] .sps-foldkey { inset-inline-end: 2px; }
.sps[data-folded] .sps-foldkey > *, .sps:dir(rtl) .sps-foldkey > * { rotate: 180deg; }
.sps[data-folded]:dir(rtl) .sps-foldkey > * { rotate: 0deg; }

.sps-scroll { flex: 1; min-height: 0; margin: 10px -4px 0; padding: 4px 4px 0; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: none; }
.sps-scroll[data-more] { -webkit-mask-image: linear-gradient(#000 calc(100% - 28px), transparent); mask-image: linear-gradient(#000 calc(100% - 28px), transparent); }
.sps-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1px; }
.sps-list > li { position: relative; min-width: 0; }

.sps-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 32px;
  padding-inline: 8px 6px;
  overflow: hidden;
  border-radius: 8px;
  transition: background-color 150ms ease;
}
.sps-row:hover { background: var(--sps-hover); }
.sps-row[aria-current], .sps-row[data-within] { background: var(--sps-fill); }
.sps-row[data-child] { padding-inline-start: 30px; }
.sps:not([data-folded]) .sps-row[data-parent] { padding-inline-end: 34px; }
.sps-lead { display: grid; flex: none; place-items: center; width: 16px; height: 16px; color: var(--sps-muted); transition: color 150ms ease; }
.sps-lead[data-wide] { width: 20px; height: 20px; margin-inline-start: -2px; }
.sps-row:hover .sps-lead, .sps-row[aria-current] .sps-lead, .sps-row[data-within] .sps-lead { color: var(--sps-ink); }
.sps-label { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.sps-end { display: grid; flex: none; justify-items: end; }
.sps-count { min-width: 20px; padding-inline: 6px; border-radius: 999px; font-size: 12px; line-height: 20px; text-align: center; color: var(--sps-muted); font-variant-numeric: tabular-nums; }
.sps-count[data-badge] { background: color-mix(in srgb, var(--sps-blue) 14%, transparent); font-weight: 500; color: var(--sps-blue-text); }
.sps-dot { width: 7px; height: 7px; margin-inline-end: 6px; border-radius: 50%; background: var(--sps-unread); }

.sps-tile { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 6px; background: var(--sps-tile); box-shadow: var(--sps-lift); }
.sps-tile[data-solid] { color: #fff; box-shadow: inset 0 0 0 0.5px rgba(0, 0, 0, 0.12); }
.sps-person { position: relative; display: block; width: 20px; height: 20px; }
.sps-person img, .sps-letter { display: grid; place-items: center; width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
.sps-letter { background: var(--sps-fill); font-size: 11px; font-weight: 500; line-height: 1; color: var(--sps-text); }
.sps-presence { position: absolute; inset-block-end: -1px; inset-inline-end: -1px; width: 8px; height: 8px; border-radius: 50%; box-shadow: 0 0 0 1.5px var(--sps-bg); }
.sps-presence[data-presence="online"] { background: var(--sps-online); }
.sps-presence[data-presence="away"] { background: var(--sps-away); }
.sps-presence[data-presence="offline"] { background: var(--sps-bg); box-shadow: 0 0 0 1.5px var(--sps-bg), inset 0 0 0 1.5px var(--sps-offline); }

.sps-group { margin-top: 10px; }
.sps-heading {
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  height: 28px;
  padding-inline: 8px 6px;
  overflow: hidden;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  color: var(--sps-muted);
  transition: color 150ms ease, height 320ms var(--sps-ease), opacity 160ms ease;
}
.sps-heading:hover { color: var(--sps-ink); }
.sps-heading-text { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.sps[data-folded] .sps-heading { height: 0; opacity: 0; }
.sps-chevron { flex: none; transition: rotate 280ms var(--sps-ease); }
[aria-expanded="false"] > .sps-chevron { rotate: -90deg; }
.sps:dir(rtl) [aria-expanded="false"] > .sps-chevron { rotate: 90deg; }

.sps-slide { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 300ms var(--sps-ease), opacity 200ms ease; }
.sps-slide[data-open] { grid-template-rows: 1fr; opacity: 1; }
/* Room for tile and photo shadows, taken back so rows stay on their grid */
.sps-slide > * { min-height: 0; margin-inline: -4px; padding-inline: 4px; overflow: hidden; }

.sps-treekey { position: absolute; inset-block-start: 4px; inset-inline-end: 4px; width: 24px; height: 24px; }
.sps-tree > li:first-child { margin-top: 1px; }
.sps-tree > li::before {
  content: "";
  position: absolute;
  inset-block: -1px auto;
  inset-inline-start: 16px;
  z-index: 1;
  width: 8px;
  height: 17px;
  border: solid var(--sps-line);
  border-width: 0 0 1px;
  border-inline-start-width: 1px;
  border-end-start-radius: 6px;
  pointer-events: none;
}
.sps-tree > li:not(:last-child)::after {
  content: "";
  position: absolute;
  inset-block: 10px 0;
  inset-inline-start: 16px;
  width: 1px;
  background: var(--sps-line);
  pointer-events: none;
}

.sps-foot { flex: none; margin-top: 14px; }
.sps-sla-slide > div { margin: 0; padding: 0; }
.sps-sla {
  display: block;
  width: 100%;
  margin-bottom: 10px;
  padding: 10px 12px 12px;
  border-radius: 10px;
  background: var(--sps-well);
  box-shadow: var(--sps-well-ring);
  transition: background-color 150ms ease;
}
/* Folding, the card is covered instead of squeezed */
.sps[data-folded] .sps-sla { min-width: 248px; }
button.sps-sla:hover { background: linear-gradient(var(--sps-hover), var(--sps-hover)) var(--sps-well); }
.sps-sla-line { display: flex; gap: 8px; }
.sps-sla-label { flex: 1; min-width: 0; overflow: hidden; font-weight: 500; white-space: nowrap; text-overflow: ellipsis; }
.sps-sla-value { color: var(--sps-text); font-variant-numeric: tabular-nums; }
.sps-bar { display: flex; gap: 2px; height: 6px; margin-block: 8px; overflow: hidden; border-radius: 999px; background: var(--sps-fill); }
.sps-bar i { flex: 0 1 0px; border-radius: 999px; transition: flex-grow 600ms var(--sps-ease); }
.sps[data-ready] .sps-bar i { min-width: 5px; }
.sps [data-part="on"] { background: var(--sps-blue); }
.sps [data-part="risk"] { background: color-mix(in srgb, var(--sps-pink) 45%, transparent); }
.sps [data-part="late"] { background: var(--sps-pink); }
.sps-counts { display: flex; flex-wrap: wrap; gap: 0 12px; font-size: 12px; line-height: 16px; color: var(--sps-muted); font-variant-numeric: tabular-nums; }
.sps-counts > span { display: inline-flex; align-items: center; }
.sps-counts i { width: 6px; height: 6px; margin-inline-end: 6px; border-radius: 50%; }

.sps-user { display: flex; align-items: center; padding: 8px; overflow: hidden; border-radius: 10px; box-shadow: var(--sps-lift); transition: padding 320ms var(--sps-ease), box-shadow 200ms ease; }
.sps[data-folded] .sps-user { padding: 0; box-shadow: none; }
.sps-avatar { display: grid; flex: none; place-items: center; width: 32px; height: 32px; margin-block: 2px; overflow: hidden; border-radius: 8px; background: var(--sps-fill); font-weight: 500; color: var(--sps-text); }
.sps-avatar img { width: 100%; height: 100%; object-fit: cover; }
.sps-who { display: grid; flex: 1; align-content: center; min-width: 0; min-height: 36px; margin-inline: 10px; }
.sps-who > * { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.sps-who-name { font-weight: 500; }
.sps-who-detail { font-size: 12px; line-height: 16px; color: var(--sps-muted); }

@media (prefers-reduced-motion: reduce) {
  .sps, .sps *, .sps *::before, .sps *::after { transition: none !important; }
}
</style>
