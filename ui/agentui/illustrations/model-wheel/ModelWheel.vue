<script lang="ts">
export interface WheelModel {
  name: string
  /** Iconify name of the brand mark */
  icon: string
  /** Mark colour; leave out for the text colour (dark marks like OpenAI) */
  color?: string
}

export const defaultWheelModels: WheelModel[] = [
  { name: 'Claude', icon: 'i-simple-icons-claude', color: '#D97757' },
  { name: 'ChatGPT', icon: 'i-simple-icons-openai' },
  { name: 'Gemini', icon: 'i-simple-icons-googlegemini', color: '#8E75B2' },
  { name: 'Perplexity', icon: 'i-simple-icons-perplexity', color: '#1FB8CD' },
  { name: 'DeepSeek', icon: 'i-simple-icons-deepseek', color: '#5786FE' },
  { name: 'Mistral', icon: 'i-simple-icons-mistralai', color: '#FA520F' },
  { name: 'Qwen', icon: 'i-simple-icons-qwen', color: '#6950EF' },
  { name: 'Llama', icon: 'i-simple-icons-meta', color: '#0467DF' },
]

const ROW = 44
const STEP = 20 // degrees between two rows on the drum
const RADIUS = ROW / 2 / Math.tan(((STEP / 2) * Math.PI) / 180)
const VISIBLE = 4 // rows above and below the middle that are drawn

/** Where row i sits on the drum for a given offset */
function rowPlace(i: number, offset: number, n: number) {
  let rel = (((i - offset) % n) + n) % n
  if (rel > n / 2) rel -= n
  const angle = rel * STEP
  return {
    transform: `translateZ(${-RADIUS}px) rotateX(${-angle}deg) translateZ(${RADIUS}px)`,
    opacity: Math.abs(rel) > VISIBLE ? '0' : String(Math.max(0, Math.cos((angle * Math.PI) / 180)) ** 1.6),
    active: Math.abs(rel) < 0.5,
  }
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export interface ModelWheelProps {
  /** Models on the wheel; at least 7 keep the drum full */
  models?: WheelModel[]
  /** Milliseconds a model stays selected before the wheel turns on */
  hold?: number
  /** Accessible description of the scene */
  label?: string
}

const props = withDefaults(defineProps<ModelWheelProps>(), {
  models: () => defaultWheelModels,
  hold: 1500,
  label: 'AI models on a turning wheel, one after another lands in the middle',
})

// No models: the defaults. Fewer than 7: repeated until the drum is full, so it never turns half empty
const list = computed(() => {
  const base = props.models.length ? props.models : defaultWheelModels
  let out = base
  while (out.length < 7) out = [...out, ...base]
  return out
})

const root = ref<HTMLElement>()
const rows: HTMLElement[] = []
let stop: (() => void) | undefined

function start(el: HTMLElement) {
  const n = list.value.length
  let offset = 0

  // Places every row on the drum for the current offset
  const place = () => {
    rows.forEach((row, i) => {
      const { transform, opacity, active } = rowPlace(i, offset, n)
      row.style.transform = transform
      row.style.opacity = opacity
      const fresh = active && !row.hasAttribute('data-active')
      row.toggleAttribute('data-active', active)
      if (fresh || (active && first)) {
        // The fill grows or shrinks to the new model's name. Layout width, taken after the bolder
        // active weight applies, so the drum's tilt and perspective don't shrink it mid-turn
        const label = row.querySelector<HTMLElement>('.mwh-label')
        if (label) el.style.setProperty('--mwh-fill-w', `${label.offsetWidth + 28}px`)
      }
    })
  }
  // The first measure snaps the fill from the server's estimate to the real width instead of gliding
  let first = true
  const fill = el.querySelector<HTMLElement>('.mwh-fill')
  if (fill) fill.style.transition = 'none'
  place()
  first = false
  if (fill) {
    void fill.offsetWidth
    fill.style.transition = ''
  }

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // One spring moves the drum: it pulls towards the nearest row like a magnet, overshoots a touch and settles
  let vel = 0 // rows per second
  let target = 0
  let stiffness = 0
  let damping = 0
  let frame = 0
  let last = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let visible = false
  let hovered = false
  let drag: { y: number, offset: number, t: number } | null = null

  const spring = (k: number, ratio: number) => {
    stiffness = k
    damping = 2 * Math.sqrt(k) * ratio
  }
  const loop = (now: number) => {
    const dt = Math.min(0.032, (now - last) / 1000)
    last = now
    if (!drag) {
      const force = stiffness * (target - offset) - damping * vel
      vel += force * dt
      offset += vel * dt
      if (Math.abs(target - offset) < 0.0005 && Math.abs(vel) < 0.01) {
        offset = target = ((target % n) + n) % n
        vel = 0
        place()
        frame = 0
        schedule()
        return
      }
    }
    place()
    frame = requestAnimationFrame(loop)
  }
  const run = () => {
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(loop)
  }

  // Auto turn: a slow, soft spring to the next row; the model above rolls into the middle
  function schedule() {
    clearTimeout(timer)
    if (still || !visible || hovered || drag) return
    timer = setTimeout(() => {
      target = Math.round(offset) - 1
      spring(70, 0.66)
      run()
    }, props.hold)
  }

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return
    e.preventDefault() // no text selection or native drag while spinning
    clearTimeout(timer)
    el.setPointerCapture(e.pointerId)
    el.setAttribute('data-dragging', '')
    drag = { y: e.clientY, offset, t: performance.now() }
    vel = 0
    run()
  }
  const onMove = (e: PointerEvent) => {
    if (!drag) return
    // The button was released somewhere we didn't hear about
    if (e.buttons === 0) return onUp()
    const now = performance.now()
    const raw = drag.offset + (drag.y - e.clientY) / ROW
    // Detents while dragging: each row pulls the wheel in a little, so it ticks from model to model
    const next = raw - Math.sin(2 * Math.PI * raw) * 0.07
    // Smoothed speed, so a quick flick keeps spinning after the release
    const instant = (next - offset) / Math.max(0.008, (now - drag.t) / 1000)
    vel = vel * 0.6 + instant * 0.4
    offset = next
    drag.t = now
  }
  function onUp() {
    if (!drag) return
    drag = null
    el.removeAttribute('data-dragging')
    // Reduced motion: no swing and no overshoot, it lands on the closest row at once
    if (still) {
      offset = target = ((Math.round(offset) % n) + n) % n
      vel = 0
      cancelAnimationFrame(frame)
      frame = 0
      place()
      return
    }
    // Throw: the swing carries on a little, then the magnet locks the closest row
    target = Math.round(offset + vel * 0.22)
    spring(140, 0.68)
    run()
  }

  const io = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting
    if (visible) schedule()
    else clearTimeout(timer)
  })
  io.observe(el)
  const enter = () => {
    hovered = true
    clearTimeout(timer)
  }
  const leave = () => {
    hovered = false
    schedule()
  }
  el.addEventListener('pointerenter', enter)
  el.addEventListener('pointerleave', leave)
  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointercancel', onUp)
  el.addEventListener('lostpointercapture', onUp)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('blur', onUp)

  return () => {
    io.disconnect()
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    el.removeEventListener('pointerenter', enter)
    el.removeEventListener('pointerleave', leave)
    el.removeEventListener('pointerdown', onDown)
    el.removeEventListener('pointermove', onMove)
    el.removeEventListener('pointerup', onUp)
    el.removeEventListener('pointercancel', onUp)
    el.removeEventListener('lostpointercapture', onUp)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('blur', onUp)
  }
}

function restart() {
  stop?.()
  rows.length = list.value.length
  stop = root.value ? start(root.value) : undefined
}

onMounted(restart)
onBeforeUnmount(() => stop?.())
watch([list, () => props.hold], restart, { flush: 'post' })
</script>

<template>
  <div ref="root" class="mwh" role="img" :aria-label="label" :style="{ '--mwh-fill-w': `${Math.round(list[0]!.name.length * 8.5 + 56)}px` }">
    <div class="mwh-fill" aria-hidden="true" />
    <div class="mwh-drum" aria-hidden="true">
      <div
        v-for="(m, i) in list"
        :key="`${m.name}:${i}`"
        :ref="el => { if (el) rows[i] = el as HTMLElement }"
        class="mwh-row"
        :style="{ transform: rowPlace(i, 0, list.length).transform, opacity: rowPlace(i, 0, list.length).opacity }"
        :data-active="rowPlace(i, 0, list.length).active || undefined"
      >
        <span class="mwh-label">
          <UIcon :name="m.icon" class="mwh-mark" :style="m.color ? { color: m.color } : undefined" />
          {{ m.name }}
        </span>
      </div>
    </div>
  </div>
</template>

<style>
.mwh {
  --mwh-ink: #171717;
  --mwh-muted: #8f8f8f;
  --mwh-fill: rgba(0, 0, 0, 0.05);
  --mwh-mark: #171717;
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  height: 308px;
  touch-action: none;
  cursor: grab;
  -webkit-font-smoothing: antialiased;
  user-select: none;
}
.dark .mwh, [data-theme="dark"] .mwh {
  --mwh-ink: #ededed;
  --mwh-muted: #8a8a8f;
  --mwh-fill: rgba(255, 255, 255, 0.07);
  --mwh-mark: #ededed;
}
/* The selected model sits on a soft grey fill that follows the length of its name */
.mwh-fill {
  position: absolute;
  top: 50%;
  left: 50%;
  width: var(--mwh-fill-w, 140px);
  height: 38px;
  translate: -50% -50%;
  border-radius: 11px;
  background: var(--mwh-fill);
  transition: width 420ms cubic-bezier(0.22, 1, 0.36, 1);
}
.mwh-drum {
  position: absolute;
  inset: 0;
  perspective: 560px;
  transform-style: preserve-3d;
  /* Rows fade out softly at both ends of the drum */
  -webkit-mask-image: linear-gradient(to bottom, transparent, #000 22%, #000 78%, transparent);
  mask-image: linear-gradient(to bottom, transparent, #000 22%, #000 78%, transparent);
}
.mwh-row {
  position: absolute;
  top: 50%;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  height: 44px;
  margin-top: -22px;
  backface-visibility: hidden;
  font-size: 16px;
  font-weight: 450;
  letter-spacing: -0.01em;
  color: var(--mwh-muted);
  will-change: transform, opacity;
}
.mwh[data-dragging] { cursor: grabbing; }
.mwh-label { display: inline-flex; align-items: center; gap: 10px; }
.mwh-mark { flex: none; width: 18px; height: 18px; color: var(--mwh-mark); }
.mwh-row[data-active] { font-weight: 500; color: var(--mwh-ink); }

@media (prefers-reduced-motion: reduce) {
  .mwh-fill { transition: none; }
}
</style>
