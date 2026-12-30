<script lang="ts">
import type { MoodWeights } from './dither'
import type { BorderBeamMood, BorderBeamProps } from './types'

/** A mood, or a mood reading, as how far each mood's look is in */
function moodTarget(mood: BorderBeamMood | undefined): MoodWeights {
  const name = mood && typeof mood === 'object' ? mood.mood : mood
  const raw = mood && typeof mood === 'object' && typeof mood.reaction === 'number' ? mood.reaction : 1
  const amount = Math.max(0, Math.min(1, raw))
  if (name === 'frustrated') return { confused: 0, frustrated: amount }
  if (name === 'confused' || name === 'lost') return { confused: amount, frustrated: 0 }
  return { confused: 0, frustrated: 0 }
}

/** The app's colour mode: a `dark` or `light` class on <html>, else the system's */
function pageTheme(): 'dark' | 'light' {
  const { classList } = document.documentElement
  if (classList.contains('dark')) return 'dark'
  if (classList.contains('light')) return 'light'
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

// The element the pulse-outside geometry is drawn for, and how far it may scale
const REF_WIDTH = 350
const REF_HEIGHT = 140
const scaleOf = (size: number, reference: number) => +Math.max(0.35, Math.min(4, size / reference)).toFixed(3)
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, onUpdated, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { runBeam } from './beamClock'
import type { DitherConfig, DitherController } from './dither'
import { registerPulseInstance } from './pulseDriver'
import { generateBeamCSS, getPulseDriverConfig, sizePresets, sizeThemePresets } from './styles'

const props = withDefaults(defineProps<BorderBeamProps>(), {
  size: 'md',
  look: 'glow',
  mood: undefined,
  done: false,
  success: undefined,
  colorVariant: 'colorful',
  theme: 'dark',
  staticColors: false,
  duration: undefined,
  active: true,
  borderRadius: undefined,
  brightness: undefined,
  saturation: undefined,
  glowSize: 1,
  hueRange: 30,
  strength: 1,
  css: undefined,
})

const emit = defineEmits<{
  /** The beam has faded in */
  activate: []
  /** The beam has faded out */
  deactivate: []
}>()

defineSlots<{
  /** What the beam runs around; its first element sets the corner radius */
  default?: () => unknown
}>()

const id = useId().replace(/[^\w-]/g, '-')
const root = useTemplateRef<HTMLDivElement>('root')
const child = shallowRef<Element | null>(null)

const isDither = computed(() => props.look === 'dither')
const isPulse = computed(() => props.size === 'pulse-inner' || props.size === 'pulse-outside')
// Done, the glow simply goes out; the dither plays its done moment
const wantActive = computed(() => props.active && (isDither.value || !props.done))
const isActive = ref(wantActive.value)
const isFading = ref(false)
const isVisible = ref(true)
const detectedRadius = ref<number | null>(null)
const glowScale = ref({ x: 1, y: 1 })

const autoTheme = ref<'dark' | 'light'>('dark')
const theme = computed(() => props.theme === 'auto' ? autoTheme.value : props.theme)
const themeConfig = computed(() => sizeThemePresets[props.size][theme.value])
const radius = computed(() => props.borderRadius ?? detectedRadius.value ?? sizePresets[props.size].borderRadius)
const duration = computed(() => props.duration ?? (props.size === 'line' ? 3.1 : isPulse.value ? 2.3 : 1.96))
const hueRange = computed(() => props.size === 'line' ? Math.min(props.hueRange, 13) : props.hueRange)
const staticColors = computed(() => props.colorVariant === 'mono' || props.staticColors)

const styles = computed(() => {
  // The dither draws on canvases of its own: the wrapper only holds them
  const own = isDither.value
    ? `[data-beam="${id}"] {\n  position: relative;\n  border-radius: ${radius.value}px;\n  isolation: isolate;\n  overflow: ${props.size === 'pulse-outside' || props.success ? 'visible' : 'hidden'};\n}`
    : generateBeamCSS({
        ...themeConfig.value,
        id,
        size: props.size,
        colorVariant: props.colorVariant,
        theme: theme.value,
        borderRadius: radius.value,
        borderWidth: sizePresets[props.size].borderWidth,
        duration: duration.value,
        staticColors: staticColors.value,
        brightness: props.brightness ?? themeConfig.value.brightness ?? 1.3,
        saturation: props.saturation ?? themeConfig.value.saturation,
        hueRange: hueRange.value,
        glowSize: props.glowSize,
      })
  const css = props.css ? `${own}\n${props.css.split('{id}').join(id)}` : own
  // Written as raw markup on the server, so nothing in it may close the tag
  return css.replace(/<\/(?=style)/gi, '<\\/')
})

const vars = computed(() => ({
  '--beam-strength': Math.max(0, Math.min(1, props.strength)),
  ...(props.size === 'pulse-outside' ? { '--pulse-glow-sx': glowScale.value.x, '--pulse-glow-sy': glowScale.value.y } : {}),
}))

// ── The wrapped element: its corner radius and size ──

function readChild() {
  const own = (el: Element) => el.matches('style, [data-beam-bloom], [data-beam-dither]')
  child.value = [...root.value?.children ?? []].find(el => !own(el)) ?? null
  if (props.borderRadius != null || !child.value) return
  const raw = Number.parseFloat(getComputedStyle(child.value).borderTopLeftRadius)
  if (raw > 0) detectedRadius.value = raw
}

function measure() {
  const rect = child.value?.getBoundingClientRect()
  if (!rect?.width || !rect.height) return
  const x = scaleOf(rect.width, REF_WIDTH)
  const y = scaleOf(rect.height, REF_HEIGHT)
  if (x !== glowScale.value.x || y !== glowScale.value.y) glowScale.value = { x, y }
}

// ── On, fading out, off ──

function settle() {
  isActive.value = false
  isFading.value = false
  emit('deactivate')
}

function onAnimationEnd(e: AnimationEvent) {
  if (e.target !== root.value) return
  if (e.animationName === `beam-fade-out-${id}`) settle()
  else if (e.animationName === `beam-fade-in-${id}`) emit('activate')
}

watch([wantActive, isActive, isFading], ([want, on, fading]) => {
  if (fading || want === on) return
  if (want) isActive.value = true
  else isFading.value = true
})

const ditherConfig = computed<DitherConfig>(() => ({
  size: props.size,
  theme: theme.value,
  colorVariant: props.colorVariant,
  strength: props.strength,
  duration: props.duration,
  done: props.done,
  success: props.success ?? null,
}))
const mood = computed(() => moodTarget(props.mood))
const driver = computed(() => isPulse.value && !isDither.value
  ? getPulseDriverConfig(props.size, theme.value, duration.value, hueRange.value, staticColors.value, id)
  : null)

let added: MutationObserver | undefined
let seen: IntersectionObserver | undefined

onUpdated(readChild)

onMounted(() => {
  const el = root.value!
  const live = { immediate: true, flush: 'post' } as const

  readChild()
  watch(() => props.borderRadius, readChild)
  added = new MutationObserver(readChild)
  added.observe(el, { childList: true })
  // Offscreen the animations pause, without a change to active or fading
  seen = new IntersectionObserver((entries) => {
    for (const entry of entries) isVisible.value = entry.isIntersecting
  }, { rootMargin: '256px' })
  seen.observe(el)

  watch(() => props.theme === 'auto', (auto, _, onCleanup) => {
    if (!auto) return
    const read = () => { autoTheme.value = pageTheme() }
    read()
    const system = matchMedia('(prefers-color-scheme: dark)')
    const page = new MutationObserver(read)
    system.addEventListener('change', read)
    page.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    onCleanup(() => {
      system.removeEventListener('change', read)
      page.disconnect()
    })
  }, { immediate: true })

  watch([child, () => props.size === 'pulse-outside'], ([target, outside], _, onCleanup) => {
    if (!outside || !target) return
    measure()
    const resized = new ResizeObserver(measure)
    resized.observe(target)
    onCleanup(() => resized.disconnect())
  }, live)

  // The fade-out may have no animation to end on: the dither, reduced motion, a hidden element
  watch([isFading, isDither], ([fading]) => {
    if (fading && !el.getAnimations().some(a => (a as CSSAnimation).animationName === `beam-fade-out-${id}`)) settle()
  }, live)

  // The pulses breathe on one shared loop, only while they can be seen
  watch([driver, () => (isActive.value || isFading.value) && isVisible.value], ([config, on], _, onCleanup) => {
    if (!config || !on || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    onCleanup(registerPulseInstance(el, config))
  }, live)

  // New styles or a new state can bring new animations, so they are looked up again
  watch([styles, isActive, isFading, isVisible], (_, __, onCleanup) => {
    if (isDither.value || isPulse.value || !isVisible.value || !(isActive.value || isFading.value)) return
    onCleanup(runBeam(el, id))
  }, live)

  // The dither is loaded on first use, so the glow never pays for it
  let dither: DitherController | null = null
  watch(() => isDither.value && isActive.value && !isFading.value, (on, _, onCleanup) => {
    if (!on) return
    let cancelled = false
    let faded: ReturnType<typeof setTimeout> | undefined
    import('./dither').then(({ createDither }) => {
      if (cancelled) return
      dither = createDither(el, ditherConfig.value, mood.value)
      faded = setTimeout(() => emit('activate'), 600)
    })
    onCleanup(() => {
      cancelled = true
      clearTimeout(faded)
      dither?.destroy()
      dither = null
    })
  }, live)
  watch(ditherConfig, config => dither?.update(config), { flush: 'post' })
  watch(mood, next => dither?.setMood(next))
})

onBeforeUnmount(() => {
  added?.disconnect()
  seen?.disconnect()
})

defineExpose({ element: root })
</script>

<template>
  <div
    ref="root"
    :data-beam="id"
    :data-look="isDither ? 'dither' : undefined"
    :data-active="isActive && !isFading ? '' : undefined"
    :data-fading="isFading ? '' : undefined"
    :data-paused="isActive && !isFading && !isVisible ? '' : undefined"
    :style="vars"
    @animationend="onAnimationEnd"
  >
    <slot />
    <div v-if="!isDither" data-beam-bloom="" />
    <component :is="'style'" :innerHTML="styles" />
  </div>
</template>
