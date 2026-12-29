<script lang="ts">
export interface MenuModel {
  name: string
  /** Iconify name of the maker's mark, drawn at 16px */
  icon: string
  /** Extra classes on the mark, e.g. a brand colour */
  class?: string
}

const DEFAULT_MODELS: MenuModel[] = [
  { name: 'DeepSeek', icon: 'i-simple-icons-deepseek', class: 'text-[#4D6BFE]' },
  { name: 'GPT', icon: 'i-simple-icons-openai' },
  { name: 'Claude Opus', icon: 'i-simple-icons-claude', class: 'text-[#D97757]' },
  { name: 'Gemini', icon: 'i-selfhst-google-gemini' },
  { name: 'Mistral Large', icon: 'i-logos-mistral-ai-icon' },
  { name: 'Qwen', icon: 'i-simple-icons-qwen', class: 'text-[#6950EF]' },
  { name: 'Llama', icon: 'i-simple-icons-meta', class: 'text-[#0467DF]' },
]

const ROW = 32
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useOnScreen } from '../../../motion'

export interface ModelMenuProps {
  /** The rows: DeepSeek, GPT, Claude Opus, Gemini, Mistral Large, Qwen and Llama by default */
  models?: MenuModel[]
  /** The quiet header above the rows; `null` leaves it out */
  title?: string | null
  /** The picked row, where the band starts */
  selected?: number
  /** The band glides on to the next model now and then; `false` holds it on `selected` */
  playing?: boolean
  /** How long the band stays on a model, in ms */
  hold?: number
  /** How many rows from the top the band walks through */
  walk?: number
}

const props = withDefaults(defineProps<ModelMenuProps>(), {
  models: () => DEFAULT_MODELS,
  title: 'Best models',
  selected: 1,
  playing: true,
  hold: 2200,
  walk: 3,
})

defineSlots<{ icon?: (props: { model: MenuModel, index: number }) => unknown }>()

const root = ref<HTMLElement>()
const onScreen = useOnScreen(root)
const at = ref(props.selected)
let timer: ReturnType<typeof setInterval> | undefined

function stop() {
  clearInterval(timer)
  timer = undefined
}
function play() {
  stop()
  if (!props.playing || !onScreen.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const span = Math.max(1, Math.min(props.walk, props.models.length))
  // The glide counts towards the hold, as in the original
  timer = setInterval(() => (at.value = (at.value + 1) % span), props.hold)
}

function run() {
  at.value = props.selected
  play()
}

onMounted(run)
watch(onScreen, play)
watch(() => [props.playing, props.selected, props.hold, props.walk, props.models.length], run)
onBeforeUnmount(stop)
</script>

<template>
  <div ref="root" class="ui-mmn" aria-hidden="true">
    <div class="ui-mmn__card">
      <div v-if="title" class="ui-mmn__title">
        {{ title }}
      </div>
      <div class="ui-mmn__rows">
        <span class="ui-mmn__band" :style="{ transform: `translateY(${at * ROW}px)` }">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path d="M5 13.5L9.5 18L19 6.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </span>
        <div
          v-for="(m, i) in models"
          :key="i"
          class="ui-mmn__row"
          :data-picked="i === at || undefined"
          :data-last="i === models.length - 1 || undefined"
        >
          <span class="ui-mmn__logo">
            <slot name="icon" :model="m" :index="i">
              <UIcon :name="m.icon" :class="['size-4', m.class]" />
            </slot>
          </span>
          <span class="ui-mmn__name">{{ m.name }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.ui-mmn {
  --ui-mmn-ink: rgba(0, 0, 0, 0.88);
  --ui-mmn-quiet: rgba(0, 0, 0, 0.45);
  --ui-mmn-faint: rgba(0, 0, 0, 0.36);
  --ui-mmn-card: #fff;
  --ui-mmn-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05), 0 12px 28px -8px rgba(0, 0, 0, 0.12), 0 28px 48px -20px rgba(0, 0, 0, 0.1);
  --ui-mmn-band: rgba(221, 6, 116, 0.11);
  --ui-mmn-band-soft: rgba(221, 6, 116, 0.03);
  --ui-mmn-band-line: rgba(221, 6, 116, 0.16);
  --ui-mmn-check: #000;
  position: relative;
  box-sizing: border-box;
  width: 344px;
  height: 360px;
  padding: 40px 0 0 44px;
  overflow: hidden;
  color: var(--ui-mmn-ink);
  font-size: 13px;
  line-height: 20px;
  pointer-events: none;
  user-select: none;
  -webkit-font-smoothing: antialiased;
  /* The right edge and the foot fade into the page */
  mask-image: linear-gradient(90deg, #000 calc(100% - 44px), transparent), linear-gradient(#000 55%, transparent 94%);
  mask-composite: intersect;
}
.ui-mmn *, .ui-mmn *::before, .ui-mmn *::after { box-sizing: border-box; }
.ui-mmn__card {
  position: relative;
  width: 340px;
  height: 320px;
  padding: 12px 0 64px;
  border-radius: 12px;
  background: var(--ui-mmn-card);
  box-shadow: var(--ui-mmn-shadow);
}
.ui-mmn__title {
  padding: 0 14px 4px;
  color: var(--ui-mmn-quiet);
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
}
.ui-mmn__rows { position: relative; }
.ui-mmn__band {
  position: absolute;
  inset: 0 0 auto;
  display: flex;
  align-items: center;
  height: 32px;
  padding-left: 236px;
  border-block: 0.5px solid var(--ui-mmn-band-line);
  background-image: linear-gradient(90deg, var(--ui-mmn-band), var(--ui-mmn-band-soft) 60%, transparent 85%);
  color: var(--ui-mmn-check);
  transition: transform 520ms cubic-bezier(0.22, 1, 0.36, 1);
}
.ui-mmn__band svg { display: block; }
.ui-mmn__row {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 9px;
  height: 32px;
  padding: 0 116px 0 14px;
}
.ui-mmn__logo { display: grid; place-items: center; width: 16px; height: 16px; flex: none; }
.ui-mmn__name {
  min-width: 0;
  overflow: hidden;
  font-weight: 450;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ui-mmn__row[data-last] .ui-mmn__logo { opacity: 0.6; }
.ui-mmn__row[data-last] .ui-mmn__name { color: var(--ui-mmn-faint); }

@media (prefers-reduced-motion: reduce) {
  .ui-mmn__band { transition: none; }
}

.dark .ui-mmn {
  --ui-mmn-ink: rgba(255, 255, 255, 0.92);
  --ui-mmn-quiet: rgba(255, 255, 255, 0.45);
  --ui-mmn-faint: rgba(255, 255, 255, 0.4);
  --ui-mmn-card: #141414;
  --ui-mmn-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 1px 2px rgba(0, 0, 0, 0.4), 0 12px 28px -8px rgba(0, 0, 0, 0.5);
  --ui-mmn-band: rgba(244, 114, 182, 0.16);
  --ui-mmn-band-soft: rgba(244, 114, 182, 0.04);
  --ui-mmn-band-line: rgba(244, 114, 182, 0.24);
  --ui-mmn-check: #fff;
}
</style>
