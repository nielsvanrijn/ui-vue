<script lang="ts">
export type RatingThumb = 'up' | 'down'
export type RatingValue = number | RatingThumb | null

const num = new Intl.NumberFormat('en', { maximumFractionDigits: 1 })
function outOf(value: number, max: number) {
  return `${num.format(value)} out of ${max}`
}

// Star and thumbs: Hugeicons Free (MIT, © Hugeicons, hugeicons.com)
const STAR = 'M13.7276 3.44418L15.4874 6.99288C15.7274 7.48687 16.3673 7.9607 16.9073 8.05143L20.0969 8.58575C22.1367 8.92853 22.6167 10.4206 21.1468 11.8925L18.6671 14.3927C18.2471 14.8161 18.0172 15.6327 18.1471 16.2175L18.8571 19.3125C19.417 21.7623 18.1271 22.71 15.9774 21.4296L12.9877 19.6452C12.4478 19.3226 11.5579 19.3226 11.0079 19.6452L8.01827 21.4296C5.8785 22.71 4.57865 21.7522 5.13859 19.3125L5.84851 16.2175C5.97849 15.6327 5.74852 14.8161 5.32856 14.3927L2.84884 11.8925C1.389 10.4206 1.85895 8.92853 3.89872 8.58575L7.08837 8.05143C7.61831 7.9607 8.25824 7.48687 8.49821 6.99288L10.258 3.44418C11.2179 1.51861 12.7777 1.51861 13.7276 3.44418Z'
const THUMB: Record<RatingThumb, string[]> = {
  up: [
    'M2 12.5C2 11.3954 2.89543 10.5 4 10.5C5.65685 10.5 7 11.8431 7 13.5V17.5C7 19.1569 5.65685 20.5 4 20.5C2.89543 20.5 2 19.6046 2 18.5V12.5Z',
    'M15.4787 7.80626L15.2124 8.66634C14.9942 9.37111 14.8851 9.72349 14.969 10.0018C15.0369 10.2269 15.1859 10.421 15.389 10.5487C15.64 10.7065 16.0197 10.7065 16.7791 10.7065H17.1831C19.7532 10.7065 21.0382 10.7065 21.6452 11.4673C21.7145 11.5542 21.7762 11.6467 21.8296 11.7437C22.2965 12.5921 21.7657 13.7351 20.704 16.0211C19.7297 18.1189 19.2425 19.1678 18.338 19.7852C18.2505 19.8449 18.1605 19.9013 18.0683 19.9541C17.116 20.5 15.9362 20.5 13.5764 20.5H13.0646C10.2057 20.5 8.77628 20.5 7.88814 19.6395C7 18.7789 7 17.3939 7 14.6239V13.6503C7 12.1946 7 11.4668 7.25834 10.8006C7.51668 10.1344 8.01135 9.58664 9.00069 8.49112L13.0921 3.96056C13.1947 3.84694 13.246 3.79012 13.2913 3.75075C13.7135 3.38328 14.3652 3.42464 14.7344 3.84235C14.774 3.8871 14.8172 3.94991 14.9036 4.07554C15.0388 4.27205 15.1064 4.37031 15.1654 4.46765C15.6928 5.33913 15.8524 6.37436 15.6108 7.35715C15.5838 7.46692 15.5488 7.5801 15.4787 7.80626Z',
  ],
  down: [
    'M2 11.5C2 12.6046 2.89543 13.5 4 13.5C5.65685 13.5 7 12.1569 7 10.5V6.5C7 4.84315 5.65685 3.5 4 3.5C2.89543 3.5 2 4.39543 2 5.5V11.5Z',
    'M15.4787 16.1937L15.2124 15.3337C14.9942 14.6289 14.8851 14.2765 14.969 13.9982C15.0369 13.7731 15.1859 13.579 15.389 13.4513C15.64 13.2935 16.0197 13.2935 16.7791 13.2935H17.1831C19.7532 13.2935 21.0382 13.2935 21.6452 12.5327C21.7145 12.4458 21.7762 12.3533 21.8296 12.2563C22.2965 11.4079 21.7657 10.2649 20.704 7.9789C19.7297 5.88111 19.2425 4.83222 18.338 4.21485C18.2505 4.15508 18.1605 4.0987 18.0683 4.04586C17.116 3.5 15.9362 3.5 13.5764 3.5H13.0646C10.2057 3.5 8.77628 3.5 7.88814 4.36053C7 5.22106 7 6.60607 7 9.37607V10.3497C7 11.8054 7 12.5332 7.25834 13.1994C7.51668 13.8656 8.01135 14.4134 9.00069 15.5089L13.0921 20.0394C13.1947 20.1531 13.246 20.2099 13.2913 20.2493C13.7135 20.6167 14.3652 20.5754 14.7344 20.1577C14.774 20.1129 14.8172 20.0501 14.9036 19.9245C15.0388 19.728 15.1064 19.6297 15.1654 19.5323C15.6928 18.6609 15.8524 17.6256 15.6108 16.6429C15.5838 16.5331 15.5488 16.4199 15.4787 16.1937Z',
  ],
}
const THUMBS: RatingThumb[] = ['up', 'down']
</script>

<script setup lang="ts">
import { computed, ref, useAttrs } from 'vue'

export interface RatingProps {
  /** Stars from 1 to max, or thumbs up and down */
  variant?: 'stars' | 'thumbs'
  /** Controlled value, for v-model. Stars: 1 to max or null – read-only it may be a fraction. Thumbs: "up", "down" or null */
  modelValue?: RatingValue
  defaultValue?: RatingValue
  /** Stars only – how many (1 to 50) */
  max?: number
  /** Only shows the value – no buttons, read out as one picture; stars show halves */
  readOnly?: boolean
  disabled?: boolean
  /** Stars 14 · 18 · 24 px, thumbs 24 · 28 · 32 px buttons */
  size?: 'sm' | 'md' | 'lg'
  /** Pressing the chosen one again (or Delete) clears it */
  allowClear?: boolean
  /** Sends the value with a form ("" when nothing is chosen) */
  name?: string
  /** Stars only – how a value is read out, "3 out of 5" by default */
  getValueLabel?: (value: number, max: number) => string
  /** Thumbs only – the buttons' names */
  labels?: { up?: string, down?: string }
}

const props = withDefaults(defineProps<RatingProps>(), {
  variant: 'stars',
  modelValue: undefined,
  defaultValue: null,
  max: 5,
  readOnly: false,
  disabled: false,
  size: 'md',
  allowClear: true,
  getValueLabel: outOf,
})
const emit = defineEmits<{ 'update:modelValue': [value: RatingValue] }>()
const attrs = useAttrs()

const own = ref<RatingValue>(props.defaultValue)
const value = computed(() => (props.modelValue !== undefined ? props.modelValue : own.value))
function set(v: RatingValue) {
  if (props.modelValue === undefined) own.value = v
  emit('update:modelValue', v)
}

const sz = computed(() => (props.size === 'sm' || props.size === 'lg' ? props.size : 'md'))
const thumbs = computed(() => props.variant === 'thumbs')
const ariaLabel = computed(() => attrs['aria-label'] as string | undefined)

/* ---------- Stars ---------- */

const max = computed(() => Math.min(50, Math.max(1, Math.floor(Number(props.max) || 5))))
const items = computed(() => Array.from({ length: max.value }, (_, i) => i + 1))
const hover = ref<number | null>(null)
const burst = ref({ upTo: 0, n: 0 })

const readStars = computed(() => {
  const v = typeof value.value === 'number' && Number.isFinite(value.value) ? Math.min(max.value, Math.max(0, value.value)) : null
  return { v, shown: v == null ? 0 : Math.round(v * 2) / 2 }
})
const chosen = computed(() => (typeof value.value === 'number' ? Math.min(max.value, Math.max(1, Math.round(value.value))) : null))
const shownStars = computed(() => hover.value ?? chosen.value ?? 0)

function chooseStar(i: number | null) {
  set(i)
  if (i != null) burst.value = { upTo: i, n: burst.value.n + 1 }
}
function popStar(i: number) {
  return burst.value.n > 0 && i <= burst.value.upTo && i <= (chosen.value ?? 0)
}

function onStarKey(e: KeyboardEvent) {
  if ((e.key === 'Delete' || e.key === 'Backspace') && props.allowClear) {
    e.preventDefault()
    chooseStar(null)
    return
  }
  const el = e.currentTarget as HTMLElement
  const back = getComputedStyle(el).direction === 'rtl'
  const now = chosen.value ?? 0
  const to = e.key === 'Home'
    ? 1
    : e.key === 'End'
      ? max.value
      : e.key === 'ArrowUp' || e.key === (back ? 'ArrowLeft' : 'ArrowRight')
        ? now + 1
        : e.key === 'ArrowDown' || e.key === (back ? 'ArrowRight' : 'ArrowLeft') ? now - 1 : null
  if (to == null) return
  e.preventDefault()
  const next = Math.min(max.value, Math.max(1, to))
  hover.value = null
  chooseStar(next)
  ;(el.parentElement?.children[next - 1] as HTMLElement | undefined)?.focus()
}

/* ---------- Thumbs ---------- */

const thumbBurst = ref(0)
const names = computed(() => ({ up: props.labels?.up ?? 'Good response', down: props.labels?.down ?? 'Bad response' }))
const chosenThumb = computed<RatingThumb | null>(() => (value.value === 'up' || value.value === 'down' ? value.value : null))

function chooseThumb(v: RatingThumb | null) {
  set(v)
  if (v) thumbBurst.value++
}
function onThumbKey(e: KeyboardEvent, k: RatingThumb) {
  if ((e.key === 'Delete' || e.key === 'Backspace') && props.allowClear) {
    e.preventDefault()
    chooseThumb(null)
    return
  }
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
  e.preventDefault()
  const other: RatingThumb = e.key === 'Home' ? 'up' : e.key === 'End' ? 'down' : k === 'up' ? 'down' : 'up'
  chooseThumb(other)
  ;((e.currentTarget as HTMLElement).parentElement?.children[other === 'up' ? 0 : 1] as HTMLElement | undefined)?.focus()
}

const hidden = computed(() => (thumbs.value ? chosenThumb.value : chosen.value) ?? '')
</script>

<template>
  <!-- Read-only stars -->
  <div
    v-if="!thumbs && readOnly"
    role="img"
    :aria-label="ariaLabel ?? (readStars.v == null ? 'No rating' : getValueLabel(readStars.v, max))"
    class="rtg"
    :data-size="sz"
    data-readonly=""
  >
    <span v-for="i in items" :key="i" class="rtg-star">
      <span class="rtg-glyph" :style="{ '--rtg-f': Math.min(1, Math.max(0, readStars.shown - (i - 1))) }" aria-hidden="true">
        <svg viewBox="0 0 24 24" class="rtg-empty" focusable="false"><path :d="STAR" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" /></svg>
        <svg v-if="readStars.shown - (i - 1) > 0" viewBox="0 0 24 24" class="rtg-fill" focusable="false"><path :d="STAR" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" /></svg>
      </span>
    </span>
  </div>

  <!-- Stars -->
  <div
    v-else-if="!thumbs"
    role="radiogroup"
    :aria-label="ariaLabel ?? (attrs['aria-labelledby'] ? undefined : 'Rating')"
    :aria-disabled="disabled || undefined"
    class="rtg"
    :data-size="sz"
    :data-disabled="disabled || undefined"
    @pointerleave="hover = null"
  >
    <button
      v-for="i in items"
      :key="i"
      type="button"
      role="radio"
      class="rtg-star"
      :aria-checked="chosen === i"
      :aria-label="getValueLabel(i, max)"
      :tabindex="i === (chosen ?? 1) ? 0 : -1"
      :disabled="disabled"
      :data-hover="hover === i || undefined"
      @pointerenter="$event.pointerType === 'mouse' && (hover = i)"
      @click="chooseStar(chosen === i && allowClear ? null : i)"
      @keydown="onStarKey"
    >
      <span
        :key="popStar(i) ? `pop-${burst.n}` : 'rest'"
        class="rtg-glyph"
        :data-pop="popStar(i) || undefined"
        :data-preview="hover != null || undefined"
        :style="{ '--rtg-f': i <= shownStars ? 1 : 0, 'animationDelay': `${(i - 1) * 40}ms` }"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" class="rtg-empty" focusable="false"><path :d="STAR" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" /></svg>
        <svg v-if="i <= shownStars" viewBox="0 0 24 24" class="rtg-fill" focusable="false"><path :d="STAR" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" /></svg>
      </span>
    </button>
    <input v-if="name" type="hidden" :name="name" :value="hidden">
  </div>

  <!-- Read-only thumbs -->
  <div
    v-else-if="readOnly"
    role="img"
    :aria-label="ariaLabel ?? (chosenThumb ? `Rated: ${names[chosenThumb]}` : 'Not rated')"
    class="rtg rtg--thumbs"
    :data-size="sz"
    data-readonly=""
  >
    <span v-for="k in THUMBS" :key="k" class="rtg-thumb" :data-on="chosenThumb === k || undefined">
      <svg viewBox="0 0 24 24" class="rtg-icon" focusable="false" aria-hidden="true">
        <path v-for="(d, n) in THUMB[k]" :key="n" :d="d" :fill="chosenThumb === k ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </span>
  </div>

  <!-- Thumbs -->
  <div
    v-else
    role="radiogroup"
    :aria-label="ariaLabel ?? (attrs['aria-labelledby'] ? undefined : 'Rate this response')"
    :aria-disabled="disabled || undefined"
    class="rtg rtg--thumbs"
    :data-size="sz"
    :data-disabled="disabled || undefined"
  >
    <button
      v-for="k in THUMBS"
      :key="k"
      type="button"
      role="radio"
      class="rtg-thumb"
      :aria-checked="chosenThumb === k"
      :aria-label="names[k]"
      :title="names[k]"
      :tabindex="k === (chosenThumb ?? 'up') ? 0 : -1"
      :disabled="disabled"
      :data-on="chosenThumb === k || undefined"
      @click="chooseThumb(chosenThumb === k && allowClear ? null : k)"
      @keydown="onThumbKey($event, k)"
    >
      <svg
        :key="chosenThumb === k ? `pop-${thumbBurst}` : 'rest'"
        viewBox="0 0 24 24"
        class="rtg-icon"
        :data-down="k === 'down' || undefined"
        :data-pop="(chosenThumb === k && thumbBurst > 0) || undefined"
        focusable="false"
        aria-hidden="true"
      >
        <path v-for="(d, n) in THUMB[k]" :key="n" :d="d" :fill="chosenThumb === k ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
    <input v-if="name" type="hidden" :name="name" :value="hidden">
  </div>
</template>

<style>
.rtg {
  --rtg-star: #e8b000;
  --rtg-empty: rgba(0, 0, 0, 0.1);
  --rtg-empty-hover: rgba(0, 0, 0, 0.16);
  --rtg-icon-c: rgba(0, 0, 0, 0.447);
  --rtg-ink: rgba(0, 0, 0, 0.88);
  --rtg-wash: rgba(0, 0, 0, 0.04);
  --rtg-wash-on: rgba(0, 0, 0, 0.06);
  --rtg-focus: rgba(0, 96, 226, 0.7);
  --rtg-ease: cubic-bezier(0.22, 1, 0.36, 1);
  /* Star size, the room around it (its hit area), a thumb button and its icon */
  --rtg-s: 18px;
  --rtg-pad: 3px;
  --rtg-b: 28px;
  --rtg-i: 16px;

  display: inline-flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
  max-width: 100%;
  flex-wrap: wrap;
  vertical-align: middle;
  -webkit-tap-highlight-color: transparent;
}
.dark .rtg {
  --rtg-star: #f0bd1a;
  --rtg-empty: rgba(255, 255, 255, 0.14);
  --rtg-empty-hover: rgba(255, 255, 255, 0.22);
  --rtg-icon-c: rgba(255, 255, 255, 0.46);
  --rtg-ink: rgba(255, 255, 255, 0.9);
  --rtg-wash: rgba(255, 255, 255, 0.06);
  --rtg-wash-on: rgba(255, 255, 255, 0.09);
  --rtg-focus: rgba(77, 141, 255, 0.8);
}
.rtg[data-size="sm"] { --rtg-s: 14px; --rtg-pad: 2px; --rtg-b: 24px; --rtg-i: 14px; gap: 1px; }
.rtg[data-size="lg"] { --rtg-s: 24px; --rtg-pad: 3px; --rtg-b: 32px; --rtg-i: 18px; }
.rtg[data-readonly] { gap: 2px; }
.rtg[data-readonly][data-size="sm"] { gap: 1px; }
.rtg[data-disabled] { opacity: 0.5; }

.rtg-star {
  display: grid;
  flex: none;
  place-items: center;
  margin: 0;
  padding: var(--rtg-pad);
  border: 0;
  border-radius: 6px;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.rtg[data-readonly] .rtg-star { padding: 0; cursor: default; }
.rtg-star:disabled { cursor: not-allowed; }
.rtg-star:focus-visible { outline: 2px solid var(--rtg-focus); outline-offset: 2px; }

.rtg-glyph { position: relative; display: block; width: var(--rtg-s); height: var(--rtg-s); transition: transform 160ms var(--rtg-ease); }
.rtg-glyph svg { position: absolute; inset: 0; display: block; width: 100%; height: 100%; overflow: visible; }
.rtg-empty { color: var(--rtg-empty); transition: color 140ms ease; }
/* The fill is a second star on top, clipped from the start side */
.rtg-fill { color: var(--rtg-star); clip-path: inset(0 calc((1 - var(--rtg-f)) * 100%) 0 0); }
.rtg:dir(rtl) .rtg-fill { clip-path: inset(0 0 0 calc((1 - var(--rtg-f)) * 100%)); }
.rtg-star:not(:disabled):hover .rtg-empty { color: var(--rtg-empty-hover); }
.rtg-star[data-hover] .rtg-glyph { transform: scale(1.12); }
.rtg-star:not(:disabled):active .rtg-glyph { transform: scale(0.9); }
.rtg-glyph[data-pop] { animation: rtg-pop 420ms var(--rtg-ease) both; }

.rtg-thumb {
  display: grid;
  flex: none;
  place-items: center;
  width: var(--rtg-b);
  height: var(--rtg-b);
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: none;
  color: var(--rtg-icon-c);
  font: inherit;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}
.rtg[data-readonly] .rtg-thumb { width: auto; height: auto; cursor: default; }
.rtg[data-readonly] .rtg-thumb:not([data-on]) { opacity: 0.45; }
.rtg-thumb:not(:disabled):hover { background: var(--rtg-wash); color: var(--rtg-ink); }
.rtg-thumb[data-on] { color: var(--rtg-ink); }
.rtg:not([data-readonly]) .rtg-thumb[data-on] { background: var(--rtg-wash-on); }
.rtg-thumb:disabled { cursor: not-allowed; }
.rtg-thumb:focus-visible { outline: 2px solid var(--rtg-focus); outline-offset: 2px; }
.rtg-icon { display: block; width: var(--rtg-i); height: var(--rtg-i); }
.rtg-icon[data-pop] { animation: rtg-thumb 460ms var(--rtg-ease); transform-origin: 30% 70%; }
.rtg-icon[data-pop][data-down] { animation-name: rtg-thumb-down; transform-origin: 30% 30%; }

@keyframes rtg-pop { 0% { transform: scale(0.6); } 55% { transform: scale(1.22); } 100% { transform: scale(1); } }
@keyframes rtg-thumb { 0% { transform: scale(0.8) rotate(0); } 45% { transform: scale(1.18) rotate(-12deg); } 100% { transform: scale(1) rotate(0); } }
@keyframes rtg-thumb-down { 0% { transform: scale(0.8) rotate(0); } 45% { transform: scale(1.18) rotate(12deg); } 100% { transform: scale(1) rotate(0); } }

/* Touch: at least 32px per star and 36px per thumb */
@media (pointer: coarse) {
  .rtg { --rtg-pad: 7px; --rtg-b: 36px; }
  .rtg[data-size="sm"] { --rtg-pad: 9px; --rtg-b: 32px; }
  .rtg[data-size="lg"] { --rtg-pad: 6px; --rtg-b: 40px; }
  .rtg:not([data-readonly]) { gap: 0; }
  .rtg-star[data-hover] .rtg-glyph { transform: none; }
}

@media (prefers-reduced-motion: reduce) {
  .rtg-glyph, .rtg-empty, .rtg-thumb { transition: none; }
  .rtg-glyph[data-pop], .rtg-icon[data-pop] { animation: none; }
  .rtg-star[data-hover] .rtg-glyph, .rtg-star:active .rtg-glyph { transform: none; }
}
</style>
