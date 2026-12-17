<script lang="ts">
export const ANGLES = [
  { id: 'desire', name: 'Desire-driven', hint: 'The first warm evening', signal: 3 },
  { id: 'problem', name: 'Problem–solution', hint: 'Heat, itchy fabrics', signal: 2 },
  { id: 'proof', name: 'Social proof', hint: '412 sold, top reviews', signal: 1 },
]
export const AUDIENCE = ['Women 25–34', 'Urban', 'Warm climates', 'Linen & natural fabrics']
export const CHANNELS = [
  { id: 'instagram', name: 'Instagram', hint: 'Feed and Stories', icon: 'i-hugeicons-instagram', on: true },
  { id: 'tiktok', name: 'TikTok', hint: 'Story format only', icon: 'i-hugeicons-tiktok', on: true },
  { id: 'facebook', name: 'Facebook', hint: 'Feed and Banner', icon: 'i-hugeicons-facebook-01', on: false },
]
export const PALETTE = [
  { name: 'Sand', color: '#e3d9b8' },
  { name: 'Olive', color: '#e8b000' },
  { name: 'Off-white', color: '#f5f2e9' },
  { name: 'Ink', color: '#1f2328' },
]
export const DETAILS = [
  { label: 'Launch', value: 'Mon, Jun 2', icon: 'i-hugeicons-calendar-03' },
  { label: 'Budget', value: '$2,400 / week', icon: 'i-hugeicons-money-01' },
  { label: 'Markets', value: 'US, UK, AU', icon: 'i-hugeicons-globe-02' },
]
export const BRIEF_FILES = ['brand-guide.md', 'launch-budget.csv', 'product-photos']
export const ACTIVITY = [
  { who: 'Campaign manager', what: 'Asked which selling angle to lead with', when: 'Now' },
  { who: 'Audience research', what: 'Narrowed the audience to four segments', when: '1 min ago' },
  { who: 'Brand research', what: 'Read brand-guide.md and pulled the palette', when: '2 min ago' },
  { who: 'Creative pipeline', what: 'Checked formats for Instagram and TikTok', when: '3 min ago' },
  { who: 'Orchestrator', what: 'Synced the bestseller from Shopify', when: '4 min ago' },
]
</script>

<script setup lang="ts">
import { ref, useId } from 'vue'
import Switch from '../../inputs/switch/Switch.vue'
import Button from '../../buttons/button/Button.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import { FILE_ICON, fileKind, useShellWorkArea } from '../app-shell/shell'

// The brief beside the chat: what the agents will make, to fill in or correct before they start
defineProps<{
  loading?: boolean
  empty?: boolean
}>()

const wa = useShellWorkArea()
const uid = useId()
const TABS = ['Brief', 'Assets', 'Activity'] as const
const tab = ref<typeof TABS[number]>('Brief')
const tabRefs = ref<HTMLElement[]>([])
const angle = ref('desire')
const channels = ref(Object.fromEntries(CHANNELS.map(c => [c.id, c.on])))
const generating = ref(false)
const generated = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

function onTabKey(e: KeyboardEvent, i: number) {
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  if (!d) return
  e.preventDefault()
  const next = (i + d + TABS.length) % TABS.length
  tab.value = TABS[next]!
  tabRefs.value[next]?.focus()
}
function onAngleKey(e: KeyboardEvent, i: number) {
  const d = ['ArrowDown', 'ArrowRight'].includes(e.key) ? 1 : ['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 0
  if (!d) return
  e.preventDefault()
  const next = ANGLES[(i + d + ANGLES.length) % ANGLES.length]!
  angle.value = next.id
  ;((e.currentTarget as HTMLElement).parentElement?.children[(i + d + ANGLES.length) % ANGLES.length] as HTMLElement | undefined)?.focus()
}
function generate() {
  generating.value = true
  clearTimeout(timer)
  timer = setTimeout(() => {
    generating.value = false
    generated.value = true
  }, 2400)
}
function openFile(name: string) {
  wa?.open(name, 'Summer launch')
}
</script>

<template>
  <div class="acb flex flex-col gap-[18px] px-0.5">
    <div class="acb-seg" role="tablist" aria-label="Brief sections">
      <button
        v-for="(t, i) in TABS"
        :id="`${uid}-${t}`"
        :key="t"
        ref="tabRefs"
        type="button"
        role="tab"
        :aria-selected="tab === t"
        :aria-controls="`${uid}-${t}-panel`"
        :tabindex="tab === t ? 0 : -1"
        @click="tab = t"
        @keydown="onTabKey($event, i)"
      >
        {{ t }}
      </button>
    </div>

    <!-- Brief -->
    <div v-show="tab === 'Brief'" :id="`${uid}-Brief-panel`" role="tabpanel" :aria-labelledby="`${uid}-Brief`" class="flex flex-col gap-[18px]">
      <template v-if="loading">
        <div class="acb-card flex items-center gap-3 px-3 py-2.5">
          <Skeleton :width="40" :height="40" :radius="10" />
          <div class="flex flex-1 flex-col gap-2">
            <Skeleton width="50%" :height="10" /><Skeleton width="70%" :height="8" />
          </div>
        </div>
        <section v-for="h in [146, 85, 140]" :key="h" class="flex flex-col gap-2">
          <Skeleton :width="80" :height="8" class="mx-1" />
          <Skeleton :height="h" :radius="12" />
        </section>
      </template>

      <p v-else-if="empty" class="acb-empty">
        The brief fills in as you chat: the product, the selling angle, who it's for, the channels and the details.
      </p>

      <template v-else>
        <div class="acb-card flex items-center gap-3 px-3 py-2.5">
          <span class="acb-thumb"><UIcon name="i-hugeicons-t-shirt" class="size-5" /></span>
          <span class="flex min-w-0 flex-1 flex-col text-xs/[17px] text-(--as-muted)">
            <b class="truncate text-[13px]/5 font-medium text-(--as-strong)" title="Linen Overshirt">Linen Overshirt</b>
            <span class="truncate">$89 · 412 sold this month</span>
          </span>
          <span class="acb-chip">Bestseller</span>
        </div>

        <section class="flex flex-col gap-2">
          <span :id="`${uid}-angle`" class="acb-label">Selling angle</span>
          <div class="acb-card flex flex-col px-3 py-1" role="radiogroup" :aria-labelledby="`${uid}-angle`">
            <button
              v-for="(a, i) in ANGLES"
              :key="a.id"
              type="button"
              role="radio"
              class="acb-option"
              :aria-checked="angle === a.id"
              :tabindex="angle === a.id ? 0 : -1"
              @click="angle = a.id"
              @keydown="onAngleKey($event, i)"
            >
              <span class="acb-radio" aria-hidden="true" />
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="truncate" :title="a.name">{{ a.name }}</span>
                <small class="truncate" :title="a.hint">{{ a.hint }}</small>
              </span>
              <span class="acb-signal" :aria-label="`Signal ${a.signal} of 3`">
                <i v-for="n in 3" :key="n" :data-on="n <= a.signal || undefined" :style="{ height: `${2 + n * 3}px` }" />
              </span>
            </button>
          </div>
        </section>

        <section class="flex flex-col gap-2">
          <span class="acb-label">Audience</span>
          <div class="acb-card flex flex-wrap gap-2 p-3">
            <span v-for="a in AUDIENCE" :key="a" class="acb-pill truncate" :title="a">{{ a }}</span>
          </div>
        </section>

        <section class="flex flex-col gap-2">
          <span class="acb-label">Channels</span>
          <div class="acb-card flex flex-col px-3 py-1">
            <div v-for="c in CHANNELS" :key="c.id" class="flex h-11 items-center gap-3">
              <UIcon :name="c.icon" class="size-4 shrink-0 text-(--as-muted)" />
              <Switch v-model="channels[c.id]" class="acb-switch min-w-0 flex-1" size="sm" placement="end">
                <template #label>
                  <span class="flex flex-col">
                    <span class="truncate font-medium">{{ c.name }}</span>
                    <small class="truncate">{{ c.hint }}</small>
                  </span>
                </template>
              </Switch>
            </div>
          </div>
        </section>

        <section class="acb-card flex flex-wrap gap-4 p-3">
          <div>
            <span class="acb-label block px-0! pb-2.5">Palette</span>
            <div class="flex gap-x-3.5 text-xs/4 text-(--as-muted)">
              <span v-for="p in PALETTE" :key="p.name" class="flex flex-col items-center gap-1.5">
                <i class="acb-swatch" :style="{ background: p.color }" />{{ p.name }}
              </span>
            </div>
          </div>
          <div>
            <span class="acb-label block px-0! pb-2.5">Formats</span>
            <div class="flex gap-x-3.5 text-xs/4 text-(--as-muted)">
              <span v-for="f in [{ name: 'Feed', w: 24, h: 24 }, { name: 'Story', w: 14, h: 24 }, { name: 'Banner', w: 36, h: 20 }]" :key="f.name" class="flex flex-col items-center justify-end gap-1.5">
                <i class="acb-format" :style="{ width: `${f.w}px`, height: `${f.h}px` }" />{{ f.name }}
              </span>
            </div>
          </div>
        </section>

        <section class="flex flex-col gap-2">
          <span class="acb-label">Details</span>
          <div class="acb-card p-3">
            <dl class="m-0 grid gap-3">
              <div v-for="d in DETAILS" :key="d.label" class="flex items-center justify-between gap-4">
                <dt class="flex items-center gap-2 text-(--as-muted)">
                  <UIcon :name="d.icon" class="size-4 shrink-0" />{{ d.label }}
                </dt>
                <dd class="m-0 font-medium text-(--as-ink)">
                  {{ d.value }}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <section class="mb-3 flex flex-col gap-2">
          <span class="acb-label">Files</span>
          <div class="flex flex-wrap gap-1.5">
            <button v-for="f in BRIEF_FILES" :key="f" type="button" class="acb-file" :title="f" @click="openFile(f)">
              <UIcon :name="FILE_ICON[fileKind(f)]" class="size-3.5 shrink-0" :style="{ color: `var(--as-file-${fileKind(f)})` }" />
              <span class="truncate">{{ f }}</span>
            </button>
          </div>
        </section>

        <div class="acb-go acb-card sticky bottom-0 flex items-center gap-2 py-2.5 pr-2.5 pl-3">
          <span class="flex gap-1">
            <span class="acb-tag">{{ generated ? '6 ads ready' : '6 ads' }}</span>
            <span v-if="!generated" class="acb-tag">~2 min</span>
          </span>
          <span class="flex-1" />
          <Button size="sm" :loading="generating" @click="generated ? (tab = 'Assets') : generate()">
            {{ generated ? 'View ads' : generating ? 'Generating' : 'Generate ads' }}
          </Button>
        </div>
      </template>
    </div>

    <!-- Assets -->
    <div v-show="tab === 'Assets'" :id="`${uid}-Assets-panel`" role="tabpanel" :aria-labelledby="`${uid}-Assets`" class="flex flex-col gap-2">
      <p v-if="empty && !loading" class="acb-empty">
        Product photos, brand files and the ads it makes collect here.
      </p>
      <template v-else>
        <span class="acb-label">{{ generated ? 'Ads' : 'From the brief' }}</span>
        <div v-if="generated" class="grid grid-cols-3 gap-2">
          <span v-for="n in 6" :key="n" class="acb-ad" :style="{ background: PALETTE[n % 4]!.color }" :aria-label="`Ad ${n}`" role="img" />
        </div>
        <div class="acb-card flex flex-col p-1">
          <button v-for="f in BRIEF_FILES" :key="f" type="button" class="acb-row" @click="openFile(f)">
            <UIcon :name="FILE_ICON[fileKind(f)]" class="size-4 shrink-0" :style="{ color: `var(--as-file-${fileKind(f)})` }" />
            <span class="truncate">{{ f }}</span>
          </button>
        </div>
      </template>
    </div>

    <!-- Activity -->
    <div v-show="tab === 'Activity'" :id="`${uid}-Activity-panel`" role="tabpanel" :aria-labelledby="`${uid}-Activity`">
      <p v-if="empty && !loading" class="acb-empty">
        What each agent does shows up here, step by step.
      </p>
      <ol v-else class="acb-card m-0 flex list-none flex-col p-1">
        <li v-for="a in ACTIVITY" :key="a.what" class="flex gap-2.5 rounded-lg px-2 py-2">
          <span class="mt-1.5 size-1.5 shrink-0 rounded-full bg-(--as-accent)" aria-hidden="true" />
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="font-medium text-(--as-ink)">{{ a.who }}</span>
            <span class="text-(--as-muted)">{{ a.what }}</span>
          </span>
          <span class="shrink-0 text-xs text-(--as-faint)">{{ a.when }}</span>
        </li>
      </ol>
    </div>
  </div>
</template>

<style>
.acb {
  --acb-good: #1e8a4f;
  --acb-good-soft: rgba(95, 200, 138, 0.14);
  --acb-off: rgba(0, 0, 0, 0.1);
  --acb-thumb: #f2ead8;
  --acb-thumb-ink: #8a6d3b;
  color: var(--as-ink);
}
:where(.dark, [data-theme="dark"]) .acb {
  --acb-good-soft: rgba(95, 200, 138, 0.1);
  --acb-off: #3a3a3f;
  --acb-thumb: #3a3329;
  --acb-thumb-ink: #d9cda5;
}
.acb-seg {
  display: flex;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--as-chip);
}
.acb-seg button {
  flex: 1;
  height: 26px;
  border-radius: 7px;
  color: var(--as-muted);
  font-weight: 500;
}
.acb-seg button[aria-selected="true"] {
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-ink);
}
.acb-card {
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-field);
}
.acb-label {
  padding: 0 4px;
  color: var(--as-muted);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
}
.acb-empty {
  margin: 0;
  padding: 14px;
  border-radius: 12px;
  box-shadow: inset 0 0 0 1px var(--as-line);
  color: var(--as-muted);
  line-height: 19px;
}
.acb-thumb {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: var(--acb-thumb);
  color: var(--acb-thumb-ink);
}
.acb-chip {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--acb-good-soft);
  color: var(--acb-good);
  font-size: 12px;
  font-weight: 500;
}
.acb-option {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 46px;
  margin: 0 -8px;
  padding: 0 8px;
  border-radius: 10px;
  color: var(--as-muted);
  font-weight: 500;
  line-height: 18px;
  text-align: left;
}
.acb-option small {
  color: var(--as-faint);
  font-size: 12.5px;
  font-weight: 400;
  line-height: 17px;
}
.acb-option:hover {
  background: var(--as-hover);
}
.acb-option[aria-checked="true"] {
  background: var(--as-chip);
  color: var(--as-ink);
}
.acb-radio {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1.5px var(--as-line-strong);
  transition: box-shadow 160ms;
}
.acb-option[aria-checked="true"] .acb-radio {
  box-shadow: inset 0 0 0 4px var(--as-ink);
}
.acb-signal {
  display: flex;
  align-items: flex-end;
  gap: 2px;
}
.acb-signal i {
  width: 3px;
  border-radius: 1px;
  background: var(--acb-off);
}
.acb-signal i[data-on] {
  background: var(--acb-good);
}
.acb-pill {
  padding: 4px 10px;
  border-radius: 999px;
  box-shadow: inset 0 0 0 0.5px var(--as-line-strong);
  font-size: 12.5px;
  line-height: 18.5px;
}
.acb-switch small {
  color: var(--as-faint);
  font-size: 12.5px;
  line-height: 17px;
}
.acb-switch .swc-row {
  align-items: center;
}
.acb-swatch {
  display: block;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08);
}
.acb-format {
  display: block;
  border: 1px solid var(--as-faint);
  border-radius: 4px;
}
.acb-file {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  height: 26px;
  padding: 0 9px 0 7px;
  border-radius: 6px;
  background: var(--as-chip);
  font-size: 12px;
}
.acb-file:hover {
  background: var(--as-chip-hover);
}
.acb-go {
  box-shadow: var(--as-shadow-field), 0 8px 0 0 var(--as-card);
}
.acb-tag {
  padding: 3px 9px;
  border-radius: 999px;
  box-shadow: inset 0 0 0 0.5px var(--as-line-strong);
  font-size: 12.5px;
  font-weight: 500;
}
.acb-row {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 36px;
  padding: 0 8px;
  border-radius: 8px;
  text-align: left;
}
.acb-row:hover {
  background: var(--as-hover);
}
.acb-ad {
  aspect-ratio: 4 / 5;
  border-radius: 8px;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.06);
}
</style>
