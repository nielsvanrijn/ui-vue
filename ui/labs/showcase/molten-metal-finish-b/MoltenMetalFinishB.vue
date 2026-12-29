<script lang="ts">
import type { LiquidName } from '../../effects/molten-metal/liquids'

export interface HandleFinish {
  value: string
  label: string
  liquid?: LiquidName
  /** Two CSS colours for a metal of your own: what it mirrors from above and from below */
  colors?: string[]
  /** Added to the price of the size */
  extra?: number
  soldOut?: boolean
}

export interface HandleSize {
  value: string
  label: string
  /** In mm, as drawn on the drawer */
  width: number
  height: number
  price: number
}

/** A paint for the drawer in the picture */
export interface DrawerPaint {
  value: string
  label: string
  /** Any CSS colour */
  color: string
}

export interface HandleChoice { finish: string, size: string }

type AddStatus = 'idle' | 'adding' | 'added' | 'error'

/** Millimetres of drawer in the picture */
const VIEW = 440
const ADDED = 2600
const PAINT = '#5d6d63'
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import MoltenMetal from '../../effects/molten-metal/MoltenMetal.vue'

const props = withDefaults(defineProps<{
  title: string
  description?: string
  finishes: HandleFinish[]
  sizes: HandleSize[]
  /** Puts it in the basket: rejecting shows the error */
  add?: (choice: HandleChoice) => Promise<unknown>
  /** Colours to see it on, as swatches in the picture */
  paints?: DrawerPaint[]
  /** Adds a swatch that opens the colour picker, for a colour of your own */
  ownPaint?: boolean
  currency?: string
  locale?: string
  finishLabel?: string
  sizeLabel?: string
  paintLabel?: string
  ownPaintLabel?: string
  addLabel?: string
  addedLabel?: string
  errorText?: string
  disabled?: boolean
}>(), {
  description: undefined,
  add: undefined,
  paints: () => [],
  ownPaint: false,
  currency: 'EUR',
  locale: 'en',
  finishLabel: 'Finish',
  sizeLabel: 'Size',
  paintLabel: 'Colour of your cabinet',
  ownPaintLabel: 'Your own colour',
  addLabel: 'Add to basket',
  addedLabel: 'In your basket',
  errorText: 'It was not added. Please try again.',
  disabled: false,
})

/** Values of the chosen finish and size; start at the first ones */
const finish = defineModel<string>('finish')
const size = defineModel<string>('size')
/** `value` of one of the paints, or any CSS colour */
const paint = defineModel<string>('paint')

const emit = defineEmits<{
  added: [choice: HandleChoice]
  error: [reason: unknown]
}>()

const id = useId()
const handle = useTemplateRef<InstanceType<typeof MoltenMetal>>('handle')
const status = ref<AddStatus>('idle')
const said = ref('')

const metal = computed(() => props.finishes.find(f => f.value === finish.value) ?? props.finishes.find(f => !f.soldOut) ?? props.finishes[0])
const shape = computed(() => props.sizes.find(s => s.value === size.value) ?? props.sizes[0])
const coat = computed(() => props.paints.find(p => p.value === paint.value))
const own = computed(() => (paint.value && !coat.value ? paint.value : undefined))
const colour = computed(() => coat.value?.color ?? own.value ?? props.paints[0]?.color ?? PAINT)
const money = computed(() => new Intl.NumberFormat(props.locale, { style: 'currency', currency: props.currency, trailingZeroDisplay: 'stripIfInteger' } as Intl.NumberFormatOptions))
const price = computed(() => money.value.format((shape.value?.price ?? 0) + (metal.value?.extra ?? 0)))
const box = computed(() => {
  const { width = 0, height = 0 } = shape.value ?? {}
  return { width: `${width / VIEW * 100}cqw`, height: `${height / VIEW * 100}cqw` }
})

let mounted = false
let back: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  mounted = true
})
onBeforeUnmount(() => {
  mounted = false
  clearTimeout(back)
})

function reset() {
  if (status.value === 'adding') return
  clearTimeout(back)
  status.value = 'idle'
}

watch(() => metal.value?.value, () => {
  reset()
  handle.value?.trigger(undefined, { preset: 'calm' })
})
watch(() => shape.value?.value, reset)

async function order() {
  if (status.value === 'adding' || status.value === 'added' || props.disabled || metal.value?.soldOut || !metal.value || !shape.value) return
  const choice = { finish: metal.value.value, size: shape.value.value }
  const text = `${props.title}, ${metal.value.label}, ${shape.value.label}`
  status.value = 'adding'
  said.value = ''
  try {
    await props.add?.(choice)
  }
  catch (reason) {
    if (!mounted) return
    status.value = 'error'
    emit('error', reason)
    return
  }
  if (!mounted) return
  status.value = 'added'
  said.value = `${props.addedLabel}: ${text}`
  emit('added', choice)
  handle.value?.trigger(undefined, { preset: 'grand', intensity: 0.6 })
  back = setTimeout(reset, ADDED)
}
</script>

<template>
  <section class="mfb @container w-full" :aria-labelledby="`${id}-title`">
    <div class="grid gap-8 @2xl:grid-cols-[1.15fr_1fr] @2xl:gap-12">
      <div class="mfb-paint relative grid aspect-4/3 @2xl:aspect-auto @2xl:min-h-116" :style="{ '--mfb-paint': colour }">
        <div
          class="mfb-scene @container relative overflow-hidden rounded-3xl"
          role="img"
          :aria-label="`${title} on a drawer: ${metal?.label}, ${shape?.label}`"
        >
          <div class="mfb-front absolute inset-x-0 top-0 h-[17%]" />
          <div class="mfb-front absolute inset-x-0 top-[calc(17%+3px)] bottom-[calc(17%+3px)]" />
          <div class="mfb-front absolute inset-x-0 bottom-0 h-[17%]" />
          <div class="absolute inset-0 grid place-items-center">
            <span class="mfb-shadow mfb-size rounded-full [grid-area:1/1]" :style="box" />
            <MoltenMetal ref="handle" :liquid="metal?.liquid" :colors="metal?.colors" :page="`color-mix(in oklab, ${colour} var(--mfb-share), #0b0d0c)`" class="mfb-size [grid-area:1/1]" :style="box">
              <div class="size-full rounded-full" />
            </MoltenMetal>
          </div>
        </div>

        <fieldset v-if="paints.length || ownPaint" class="absolute inset-x-0 bottom-0 flex h-[17%] items-center justify-center gap-2.5" :disabled="disabled">
          <legend class="sr-only">{{ paintLabel }}</legend>
          <label v-for="p in paints" :key="p.value" class="mfb-chip" :style="{ background: p.color }" :title="p.label">
            <input type="radio" class="sr-only" :name="`${id}-paint`" :value="p.value" :checked="p.color === colour" @change="paint = p.value">
            <span class="sr-only">{{ p.label }}</span>
          </label>
          <label v-if="ownPaint" class="mfb-chip mfb-own" :data-chosen="!!own || undefined" :style="{ background: own }" :title="ownPaintLabel">
            <input type="color" class="absolute inset-0 size-full cursor-pointer opacity-0" :value="own ?? PAINT" :aria-label="ownPaintLabel" @input="paint = ($event.target as HTMLInputElement).value">
          </label>
        </fieldset>
      </div>

      <div class="flex flex-col justify-center">
        <div class="flex items-baseline justify-between gap-4">
          <h3 :id="`${id}-title`" class="text-2xl/8 font-semibold tracking-tight text-highlighted">{{ title }}</h3>
          <p class="text-lg/8 text-highlighted tabular-nums">{{ price }}</p>
        </div>
        <p v-if="description" class="mt-2 text-sm/6 text-pretty text-muted">{{ description }}</p>

        <fieldset class="mt-8" :disabled="disabled">
          <legend class="text-sm/5 font-medium text-highlighted">
            {{ finishLabel }}<span class="ml-2 font-normal text-muted">{{ metal?.label }}<template v-if="metal?.extra">, +{{ money.format(metal.extra) }}</template></span>
          </legend>
          <div class="mt-4 flex flex-wrap gap-5">
            <MoltenMetal v-for="(f, i) in finishes" :key="f.value" :liquid="f.liquid" :colors="f.colors" :seed="i + 4" :disabled="disabled || f.soldOut" preset="light">
              <label class="mfb-swatch relative block size-10 cursor-pointer rounded-full" :title="f.label">
                <input type="radio" class="sr-only" :name="`${id}-finish`" :value="f.value" :checked="f.value === metal?.value" :disabled="f.soldOut" @change="finish = f.value">
                <span class="sr-only">{{ f.label }}{{ f.soldOut ? ', sold out' : '' }}</span>
              </label>
            </MoltenMetal>
          </div>
        </fieldset>

        <fieldset class="mt-8" :disabled="disabled">
          <legend class="text-sm/5 font-medium text-highlighted">{{ sizeLabel }}</legend>
          <div class="mt-3 grid auto-cols-fr grid-flow-col gap-2">
            <label v-for="s in sizes" :key="s.value" class="mfb-option relative grid h-11 cursor-pointer place-items-center rounded-xl text-sm font-medium tabular-nums">
              <input type="radio" class="sr-only" :name="`${id}-size`" :value="s.value" :checked="s.value === shape?.value" @change="size = s.value">
              {{ s.label }}
            </label>
          </div>
        </fieldset>

        <button
          type="button"
          class="mfb-add relative mt-8 h-12 w-full overflow-hidden rounded-full bg-inverted text-[15px] font-medium text-inverted outline-offset-3 outline-(--ui-bg-inverted) select-none focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50"
          :disabled="disabled || metal?.soldOut"
          :aria-disabled="status === 'adding' || status === 'added' || undefined"
          :aria-busy="status === 'adding'"
          @click="order"
        >
          <Transition name="mfb-swap">
            <span v-if="status === 'added'" key="added" class="absolute inset-0 flex items-center justify-center gap-2">
              <UIcon name="i-lucide-check" class="size-4.5" />{{ addedLabel }}
            </span>
            <span v-else-if="status === 'adding'" key="adding" class="absolute inset-0 flex items-center justify-center gap-2">
              <UIcon name="i-lucide-loader-circle" class="size-4.5 animate-spin" />{{ addLabel }}
            </span>
            <span v-else key="idle" class="absolute inset-0 flex items-center justify-center">{{ addLabel }}</span>
          </Transition>
        </button>
        <div class="h-5 pt-2.5">
          <p v-if="status === 'error'" class="text-center text-[13px]/5 text-error" role="alert">{{ errorText }}</p>
        </div>
      </div>
    </div>
    <p class="sr-only" role="status">{{ said }}</p>
  </section>
</template>

<style>
/* How much of the paint the light in the room leaves */
.mfb-paint {
  --mfb-share: 100%;
}

.dark .mfb-paint {
  --mfb-share: 62%;
}

.mfb-scene {
  background: color-mix(in oklab, var(--mfb-paint) 22%, #000);
  isolation: isolate;
  transition: background-color 0.4s;
}

.mfb-front {
  background: color-mix(in oklab, var(--mfb-paint) var(--mfb-share), #0b0d0c);
  transition: background-color 0.4s;
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.2), inset 0 -1px 1px rgb(0 0 0 / 0.25);
}

/* Daylight from the upper left, over the whole cabinet */
.mfb-scene::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  background: radial-gradient(130% 120% at 14% -6%, rgb(255 251 242 / 0.62), rgb(255 251 242 / 0.4) 25%, rgb(255 251 242 / 0.17) 52%, rgb(255 251 242 / 0.04) 76%, transparent), linear-gradient(155deg, transparent 40%, rgb(0 0 0 / 0.4));
  mix-blend-mode: overlay;
  pointer-events: none;
}

.mfb-scene > :last-child {
  z-index: 2;
}

.mfb-size {
  transition: width 0.5s cubic-bezier(0.3, 0, 0.1, 1), height 0.5s cubic-bezier(0.3, 0, 0.1, 1);
}

/* A pull stands off from the front, so its shadow falls lower than that of a bead */
.mfb-shadow {
  background: rgb(0 0 0 / 0.5);
  filter: blur(9px);
  translate: 5px 17px;
}

.mfb-swatch::after {
  content: '';
  position: absolute;
  inset: -5px;
  border-radius: 999px;
  box-shadow: 0 0 0 1.5px var(--ui-text-highlighted);
  opacity: 0;
  transition: opacity 0.15s;
}

.mfb-swatch:has(:checked)::after {
  opacity: 1;
}

.mfb-swatch:has(:focus-visible) {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 8px;
}

.mfb-swatch:has(:disabled) {
  cursor: not-allowed;
}

/* A light line with a dark one round it stays visible on every paint */
.mfb-chip {
  position: relative;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  cursor: pointer;
  box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.75), 0 1px 5px 1.5px rgb(0 0 0 / 0.35);
  transition: box-shadow 0.15s;
}

/* Finger-sized, without covering the next one */
.mfb-chip::after {
  content: '';
  position: absolute;
  inset: -10px -5px;
}

.mfb-chip:has(:checked),
.mfb-chip[data-chosen] {
  box-shadow: 0 0 0 2.5px color-mix(in oklab, var(--mfb-paint) var(--mfb-share), #0b0d0c), 0 0 0 4.5px #fff, 0 0 0 5.5px rgb(0 0 0 / 0.45), 0 1px 8px 5px rgb(0 0 0 / 0.3);
}

.mfb-chip:has(:focus-visible) {
  outline: 2px solid #fff;
  outline-offset: 6px;
}

.mfb-own {
  background: conic-gradient(from 210deg, #c96f4a, #d9b44e, #7f9a5b, #4c8a8c, #4e6aa8, #8a5b96, #c96f4a);
}

.mfb-own > input {
  z-index: 1;
}

.mfb-chip:has(:disabled) {
  cursor: not-allowed;
  opacity: 0.5;
}

.mfb-option {
  color: var(--ui-text);
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
  transition: box-shadow 0.15s, background-color 0.15s, color 0.15s;
}

.mfb-option:hover {
  background: var(--ui-bg-elevated);
}

.mfb-option:has(:checked) {
  color: var(--ui-text-highlighted);
  background: var(--ui-bg-elevated);
  box-shadow: inset 0 0 0 1.5px var(--ui-text-highlighted);
}

.mfb-option:has(:focus-visible) {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 2px;
}

.mfb-option:has(:disabled) {
  cursor: not-allowed;
  opacity: 0.5;
}

.mfb-add {
  transition: scale 0.2s;
}

.mfb-add:not([aria-disabled], :disabled):active {
  scale: 0.985;
}

.mfb-add[aria-disabled] {
  cursor: default;
}

.mfb-swap-enter-active,
.mfb-swap-leave-active {
  transition: opacity 0.25s, translate 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.mfb-swap-leave-active {
  transition-duration: 0.14s;
}

.mfb-swap-enter-from {
  opacity: 0;
  translate: 0 8px;
}

.mfb-swap-leave-to {
  opacity: 0;
  translate: 0 -8px;
}

@media (prefers-reduced-motion: reduce) {
  .mfb-size,
  .mfb-add {
    transition: none;
  }

  .mfb-swap-enter-from,
  .mfb-swap-leave-to {
    translate: none;
  }
}
</style>
