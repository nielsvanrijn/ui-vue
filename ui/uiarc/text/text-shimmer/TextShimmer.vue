<script setup lang="ts">
import { nextTick, useTemplateRef, watch } from 'vue'
import { useOnScreen } from '../../../motion'

const props = withDefaults(defineProps<{
  /** The status text, one short line. A new value fades in while the line moves to its width */
  text: string
  /** Sweep while work is ongoing */
  active?: boolean
  /** Seconds for one sweep across the text */
  duration?: number
  as?: 'span' | 'p' | 'div' | 'h2' | 'h3' | 'h4'
}>(), { active: true, duration: 1.8, as: 'span' })

const stage = useTemplateRef<HTMLElement>('stage')
const seen = useOnScreen(stage)
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Where the band is, from 0 (left of the text) to 1 (right of it) */
const place = (el: HTMLElement) => Number(getComputedStyle(el).getPropertyValue('--arc-tsh-at')) || 0

/* Finishing lets a band under way glide off; starting again before it is gone goes on from there */
watch(() => props.active, async (active) => {
  const el = stage.value
  if (!el) return
  const at = place(el)
  await nextTick()
  const under = at > 0 && at < 1
  if (active) {
    el.style.setProperty('--arc-tsh-glide', '0s')
    el.style.removeProperty('--arc-tsh-at')
    el.style.animationDelay = `${under ? -at * props.duration : 0}s`
    return
  }
  el.style.setProperty('--arc-tsh-glide', '0s')
  el.style.setProperty('--arc-tsh-at', `${under ? at : 1}`)
  void el.offsetWidth
  el.style.setProperty('--arc-tsh-glide', `${Math.min(0.18, props.duration * (1 - at) * 0.5)}s`)
  el.style.setProperty('--arc-tsh-at', '1')
})

/* The line moves to the width of a new label, so text after it never jumps */
watch(() => props.text, async () => {
  const el = stage.value
  if (!el || reduced()) return
  const from = el.getBoundingClientRect().width
  await nextTick()
  delete el.dataset.sizing
  el.style.width = ''
  const to = el.getBoundingClientRect().width
  if (Math.abs(from - to) < 0.5) return
  el.style.width = `${from}px`
  void el.offsetWidth
  el.dataset.sizing = ''
  el.style.width = `${to}px`
})
function settle(e: TransitionEvent) {
  if (e.propertyName !== 'width' || e.target !== stage.value) return
  delete stage.value!.dataset.sizing
  stage.value!.style.width = ''
}

/** Out of the flow at its own width, so that it does not wrap in the new one */
function pin(el: Element) {
  (el as HTMLElement).style.width = `${Math.ceil(el.getBoundingClientRect().width)}px`
}
</script>

<template>
  <component :is="as" class="arc-tsh" :data-state="active ? 'active' : 'idle'" :aria-busy="active || undefined">
    <span
      ref="stage"
      class="arc-tsh-stage"
      :style="{ '--arc-tsh-time': `${duration}s`, 'animationPlayState': seen ? undefined : 'paused' }"
      @transitionend="settle"
    >
      <Transition name="arc-tsh" @before-leave="pin">
        <span :key="text" class="arc-tsh-label">{{ text }}</span>
      </Transition>
    </span>
  </component>
</template>

<style>
@property --arc-tsh-at { syntax: "<number>"; inherits: true; initial-value: 0; }
@property --arc-tsh-solid { syntax: "<number>"; inherits: true; initial-value: 0; }

.arc-tsh {
  --ts-highlight: var(--text-shimmer-highlight, currentColor);
  --ts-base: var(--text-shimmer-base, color-mix(in oklab, currentColor 12%, var(--ui-text-muted)));
}
.arc-tsh-stage {
  position: relative; display: inline-block; max-width: 100%;
  --arc-tsh-solid: 0;
  transition: --arc-tsh-solid 0.18s var(--arc-ease-standard);
}
/* One sweep and a rest of a third of it */
.arc-tsh[data-state="active"] > .arc-tsh-stage { animation: arc-tsh-sweep calc(var(--arc-tsh-time) * 1.32) linear 0.12s infinite; }
.arc-tsh[data-state="idle"] > .arc-tsh-stage {
  --arc-tsh-solid: 1;
  transition: --arc-tsh-solid 0.14s var(--arc-ease-standard), --arc-tsh-at var(--arc-tsh-glide, 0s) var(--arc-ease-enter);
}
.arc-tsh > .arc-tsh-stage[data-sizing] { transition: --arc-tsh-solid 0.14s var(--arc-ease-standard), --arc-tsh-at var(--arc-tsh-glide, 0s) var(--arc-ease-enter), width 0.36s var(--arc-ease-spring); }
@keyframes arc-tsh-sweep { from { --arc-tsh-at: 0; } 75.76%, to { --arc-tsh-at: 1; } }

/* A bell-shaped band, 2.2em to either side of its middle, in the text colour over a muted base */
.arc-tsh-label {
  --base: color-mix(in oklab, var(--ts-highlight) calc(var(--arc-tsh-solid) * 100%), var(--ts-base));
  --half: color-mix(in oklab, var(--ts-highlight) 50%, var(--base));
  --most: color-mix(in oklab, var(--ts-highlight) 90%, var(--base));
  --mid: calc(var(--arc-tsh-at) * 100% + (2 * var(--arc-tsh-at) - 1) * 2.2em);
  display: inline-block; max-width: 100%;
  background: linear-gradient(90deg, var(--base) calc(var(--mid) - 2.2em), var(--half) calc(var(--mid) - 1.1em), var(--most) calc(var(--mid) - 0.44em), var(--ts-highlight) var(--mid), var(--most) calc(var(--mid) + 0.44em), var(--half) calc(var(--mid) + 1.1em), var(--base) calc(var(--mid) + 2.2em)) no-repeat;
  -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent;
}
.arc-tsh-label::selection { -webkit-text-fill-color: currentColor; }
.arc-tsh-stage[data-sizing] > .arc-tsh-label { max-width: none; white-space: nowrap; }

.arc-tsh-enter-active { transition: opacity 0.18s var(--arc-ease-enter); }
.arc-tsh-leave-active { position: absolute; top: 0; left: 0; transition: opacity 0.12s ease-out; }
.arc-tsh-enter-from, .arc-tsh-leave-to { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .arc-tsh > .arc-tsh-stage.arc-tsh-stage { animation: none; transition: none; }
  .arc-tsh-enter-active { transition: none; }
  .arc-tsh-leave-active { display: none; }
}
@media (forced-colors: active) { .arc-tsh-label { background: none; -webkit-text-fill-color: currentColor; } }
</style>
