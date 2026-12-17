<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

export interface GradientTextProps {
  /** Gradient start, end and up to two blob colours; replaces the dark-mode colours too */
  colors?: string[]
  /** Seconds per flow cycle */
  speed?: number
  /** Sweep the colour in from left to right when the text scrolls into view */
  sweep?: boolean
  /** Element to render */
  as?: 'span' | 'h1' | 'h2' | 'p'
}

const props = withDefaults(defineProps<GradientTextProps>(), {
  colors: undefined,
  speed: 8,
  sweep: true,
  as: 'span',
})
defineSlots<{ default?: () => unknown }>()

const root = ref<HTMLElement>()
const swept = ref(!props.sweep)
const copy = ref('')
let io: IntersectionObserver | undefined
let mo: MutationObserver | undefined

onMounted(() => {
  // The gradient layer repeats the visible text, so it follows whatever the slot renders
  const base = root.value?.querySelector<HTMLElement>('.grt-base')
  const sync = () => (copy.value = base?.textContent ?? '')
  sync()
  if (base) {
    mo = new MutationObserver(sync)
    mo.observe(base, { characterData: true, childList: true, subtree: true })
  }
  if (swept.value) return
  if (!root.value || typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    swept.value = true
    return
  }
  io = new IntersectionObserver((entries) => {
    if (entries.some(e => e.isIntersecting)) {
      swept.value = true
      io?.disconnect()
    }
  }, { threshold: 0.6 })
  io.observe(root.value)
})
onBeforeUnmount(() => {
  io?.disconnect()
  mo?.disconnect()
})

const style = computed(() => {
  const [c1, c2, c3, c4] = props.colors ?? []
  return {
    '--grt-speed': `${props.speed}s`,
    ...(c1 ? { '--grt-c1': c1 } : {}),
    ...(c2 ? { '--grt-c2': c2 } : {}),
    ...(c3 || c1 ? { '--grt-c3': c3 ?? c1 } : {}),
    ...(c4 || c2 ? { '--grt-c4': c4 ?? c2 } : {}),
  }
})
</script>

<template>
  <component :is="as" ref="root" class="grt" :style="style" :data-custom="colors?.length ? '' : undefined" :data-sweep="sweep || undefined" :data-swept="swept || undefined">
    <span class="grt-base"><slot /></span>
    <span class="grt-fill" aria-hidden="true">{{ copy }}</span>
  </component>
</template>

<style>
.grt {
  --grt-c1: #dd0674;
  --grt-c2: #5e3ee0;
  --grt-c3: #ff5fae;
  --grt-c4: #7c5cff;
  --grt-sweep: 1.1s;
  position: relative;
  display: inline-block;
  margin: 0;
  font: inherit;
  letter-spacing: inherit;
}
.dark .grt:not([data-custom]) {
  --grt-c1: #f472b6;
  --grt-c2: #a78bfa;
  --grt-c3: #f9a8d4;
  --grt-c4: #c4b5fd;
}
.grt-base {
  color: inherit;
  transition: color 0.24s;
}
.grt[data-swept] .grt-base { color: transparent; }
.grt[data-sweep][data-swept] .grt-base { transition-delay: calc(var(--grt-sweep) - 0.2s); }

/* Soft blobs drift over a two-colour base, clipped to the letters */
.grt-fill {
  position: absolute;
  inset: 0;
  pointer-events: none;
  user-select: none;
  color: transparent;
  -webkit-text-fill-color: transparent;
  background-image:
    radial-gradient(closest-side, var(--grt-c3), transparent),
    radial-gradient(closest-side, var(--grt-c4), transparent),
    radial-gradient(closest-side, var(--grt-c1), transparent),
    linear-gradient(100deg, var(--grt-c1) 10%, var(--grt-c2) 90%);
  background-size: 70% 170%, 80% 190%, 60% 160%, 100% 100%;
  background-repeat: no-repeat;
  background-clip: text;
  clip-path: inset(-0.25em);
  animation: grt-flow var(--grt-speed) ease-in-out infinite;
}
.grt[data-sweep] .grt-fill { transition: clip-path var(--grt-sweep) cubic-bezier(0.65, 0, 0.25, 1); }
.grt[data-sweep]:not([data-swept]) .grt-fill { clip-path: inset(-0.25em 100% -0.25em -0.25em); }

@keyframes grt-flow {
  0%, 100% { background-position: -20% 30%, 120% 70%, 50% -40%, 0 0; }
  25% { background-position: 40% 110%, 60% -10%, 110% 60%, 0 0; }
  50% { background-position: 120% 40%, -20% 40%, 40% 140%, 0 0; }
  75% { background-position: 60% -30%, 30% 120%, -10% 30%, 0 0; }
}

@media (prefers-reduced-motion: reduce) {
  .grt .grt-fill,
  .grt[data-sweep]:not([data-swept]) .grt-fill { animation: none; transition: none; clip-path: inset(-0.25em); }
  .grt .grt-base { color: transparent; transition: none; }
}
</style>
