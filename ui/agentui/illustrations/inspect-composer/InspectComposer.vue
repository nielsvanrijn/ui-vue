<script lang="ts">
// The tilt as measured on the original: perspective(1100px) plus a rotation, as one matrix (mirrored, the default)
const TILT_LEFT = [0.963063, 0.0145174, -0.268884, 0.00024444, 0.118249, 0.874312, 0.47074, -0.000427946, 0.241922, -0.485148, 0.840301, -0.00076391, 0, 0, 0, 1]
// The other way flips every entry that mixes x with another axis
const TILT_RIGHT = TILT_LEFT.map((v, i) => ([1, 2, 3, 4, 8, 12].includes(i) ? -v : v))

const ROWS = ['Message', 'Toolbar', 'Footer'] as const
type Row = (typeof ROWS)[number]
const PAD = 10
// Measured on the original: the selection stays 560ms longer than `hold`, 300ms pass before the next row and it shows 30ms after that
const STAY = 560
const GAP = 300
const SETTLE = 30
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useOnScreen } from '../../../motion'

export interface InspectComposerProps {
  /** The message in the composer */
  message?: string
  /** The message in the composer faded out above it; `null` leaves it out */
  above?: string | null
  /** The mode on the approval button */
  mode?: string
  /** Walks the selection through the rows; `false` holds it on the message */
  playing?: boolean
  /** How long the selection stays on a row, in ms */
  hold?: number
  /** Wait before the first selection, in ms */
  delay?: number
  /** Tilted towards the left and fading out to the left, the edge marks on the right; `false` turns it the other way */
  mirror?: boolean
  /** No tilt */
  flat?: boolean
}

const props = withDefaults(defineProps<InspectComposerProps>(), {
  message: 'Ask the agents to ship the new pricing page',
  above: 'Summarize the pricing research for the team',
  mode: 'Auto',
  playing: true,
  hold: 1600,
  delay: 600,
  mirror: true,
  flat: false,
})

const main = ref<HTMLElement>()
const rowEls: Partial<Record<Row, HTMLElement | null>> = {}
const rows = computed(() => ROWS.filter(r => r !== 'Footer' || props.above !== null))
const at = ref(0)
const shown = ref(false)
const frame = ref({ top: 0, height: 60, left: 0, span: 320, width: 292, guide: 306, guideTop: 0, guideHeight: 142 })

const tilt = computed(() => (props.flat ? 'none' : `matrix3d(${(props.mirror ? TILT_LEFT : TILT_RIGHT).join(',')})`))

// Offsets up to the main wrapper: the rows sit in nested cards and the faded one above
function offsetIn(el: HTMLElement) {
  let x = 0
  let y = 0
  let node: HTMLElement | null = el
  while (node && node !== main.value) {
    x += node.offsetLeft
    y += node.offsetTop
    node = node.offsetParent as HTMLElement | null
  }
  return { x, y }
}

// The frame spans the card that holds the row; the guide marks the row's content edge over the whole card
function measure() {
  const row = rowEls[rows.value[at.value] ?? 'Message']
  const body = row?.closest<HTMLElement>('.ui-icp__body')
  if (!row || !body) return
  const r = offsetIn(row)
  const b = offsetIn(body)
  const cs = getComputedStyle(row)
  const padL = parseFloat(cs.paddingLeft)
  const padR = parseFloat(cs.paddingRight)
  frame.value = {
    top: r.y - PAD,
    height: row.offsetHeight + PAD * 2,
    left: b.x,
    span: body.offsetWidth,
    width: Math.round(row.offsetWidth - padL - padR),
    guide: props.mirror ? r.x + row.offsetWidth - padR : r.x + padL,
    guideTop: b.y,
    guideHeight: body.offsetHeight,
  }
}

const onScreen = useOnScreen(main)
let waiting = false
let timers: ReturnType<typeof setTimeout>[] = []
function clear() {
  timers.forEach(clearTimeout)
  timers = []
  waiting = false
}
function later(fn: () => void, ms: number) {
  timers.push(setTimeout(fn, ms))
}
// Out of view it finishes its row and waits to start the next one
function step() {
  timers = []
  waiting = !onScreen.value
  if (waiting) return
  measure()
  // The frame moves to the new row while hidden, then fades in a moment later
  later(() => {
    shown.value = true
    later(() => {
      shown.value = false
      later(() => {
        at.value = (at.value + 1) % rows.value.length
        step()
      }, GAP)
    }, STAY + props.hold)
  }, SETTLE)
}
function run() {
  clear()
  at.value = 0
  if (!props.playing || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    measure()
    shown.value = true
    return
  }
  shown.value = false
  later(step, props.delay)
}

onMounted(run)
watch(onScreen, () => waiting && step())
watch(() => [props.playing, props.hold, props.delay, props.above], run)
onBeforeUnmount(clear)
</script>

<template>
  <div class="ui-icp" :data-mirror="mirror || undefined" aria-hidden="true">
    <div class="ui-icp__stage" :style="{ transform: tilt }">
      <div ref="main" class="ui-icp__main">
        <div v-if="above !== null" class="ui-icp__above">
          <div class="ui-icp__body">
            <div class="ui-icp__write">
              <div class="ui-icp__field">
                <span class="ui-icp__message">{{ above }}</span>
              </div>
              <div class="ui-icp__tools">
                <span class="ui-icp__group">
                  <span class="ui-icp__icon"><UIcon name="i-hugeicons-plus-sign" /></span>
                  <span class="ui-icp__approval"><UIcon name="i-hugeicons-hand-pointing-right-01" class="ui-icp__approval-icon" />{{ mode }}<UIcon name="i-hugeicons-arrow-down-01" class="ui-icp__chevron" /></span>
                </span>
                <span class="ui-icp__group">
                  <span class="ui-icp__icon"><UIcon name="i-hugeicons-mic-01" /></span>
                  <span class="ui-icp__send"><UIcon name="i-hugeicons-arrow-up-02" /></span>
                </span>
              </div>
            </div>
            <div :ref="el => { rowEls.Footer = el as HTMLElement | null }" class="ui-icp__foot">
              <span class="ui-icp__row"><UIcon name="i-hugeicons-folder-01" class="ui-icp__folder" />Work in a folder</span>
              <span class="ui-icp__row">Connect apps
                <span class="ui-icp__logos">
                  <UIcon name="i-logos-google-gmail" /><UIcon name="i-logos-slack-icon" /><UIcon name="i-logos-clickup-icon" />
                </span>
              </span>
            </div>
          </div>
        </div>

        <div class="ui-icp__body" data-main>
          <div class="ui-icp__write">
            <div :ref="el => { rowEls.Message = el as HTMLElement | null }" class="ui-icp__field">
              <span class="ui-icp__message">{{ message }}</span>
            </div>
            <div :ref="el => { rowEls.Toolbar = el as HTMLElement | null }" class="ui-icp__tools">
              <span class="ui-icp__group">
                <span class="ui-icp__icon"><UIcon name="i-hugeicons-plus-sign" /></span>
                <span class="ui-icp__approval"><UIcon name="i-hugeicons-hand-pointing-right-01" class="ui-icp__approval-icon" />{{ mode }}<UIcon name="i-hugeicons-arrow-down-01" class="ui-icp__chevron" /></span>
              </span>
              <span class="ui-icp__group">
                <span class="ui-icp__icon"><UIcon name="i-hugeicons-mic-01" /></span>
                <span class="ui-icp__send"><UIcon name="i-hugeicons-arrow-up-02" /></span>
              </span>
            </div>
          </div>
          <div class="ui-icp__foot">
            <span class="ui-icp__row"><UIcon name="i-hugeicons-folder-01" class="ui-icp__folder" />Work in a folder</span>
            <span class="ui-icp__row">Connect apps
              <span class="ui-icp__logos">
                <UIcon name="i-logos-google-gmail" /><UIcon name="i-logos-slack-icon" /><UIcon name="i-logos-clickup-icon" />
              </span>
            </span>
          </div>
        </div>
      </div>

      <div class="ui-icp__marks">
        <div class="ui-icp__select" :data-shown="shown || undefined">
          <span class="ui-icp__frame" :style="{ top: `${frame.top}px`, height: `${frame.height}px`, left: `${frame.left}px`, width: `${frame.span}px` }">
            <span class="ui-icp__box" />
            <span class="ui-icp__tag">
              <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M2 3.5h8M2 6h8M2 8.5h5" /></svg>
              {{ rows[at] }}
            </span>
            <span class="ui-icp__handle ui-icp__handle--tl" />
            <span class="ui-icp__handle ui-icp__handle--tr" />
            <span class="ui-icp__handle ui-icp__handle--br" />
            <span class="ui-icp__handle ui-icp__handle--bl" />
            <span class="ui-icp__badge ui-icp__badge--pad-top">10</span>
            <span class="ui-icp__badge ui-icp__badge--pad-side">10</span>
          </span>
          <span class="ui-icp__guide" :style="{ left: `${frame.guide}px`, top: `${frame.guideTop}px`, height: `${frame.guideHeight}px` }" />
          <!-- The last row has nothing below it, so no gap to show -->
          <span v-if="at < rows.length - 1" class="ui-icp__badge ui-icp__badge--red" :style="{ top: `${frame.top + frame.height + 5.5}px` }">0</span>
          <span class="ui-icp__size" :style="{ top: `${frame.top + frame.height + 7}px`, ...(mirror ? { right: `calc(100% - ${frame.guide - 6}px)` } : {}) }">W Fill <b>{{ frame.width }}px</b></span>
          <svg class="ui-icp__cursor" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :style="{ top: `${frame.top + frame.height - 20}px`, left: `${mirror ? frame.guide - 70 : frame.guide + 190}px` }">
            <path d="M6 14V4a2 2 0 0 1 4 0v5a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v1a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15Z" fill="#fff" />
            <path d="M22 14a8 8 0 0 1-8 8m4-11v-1a2 2 0 0 0-2-2a2 2 0 0 0-2 2m0 0V9a2 2 0 0 0-2-2a2 2 0 0 0-2 2v1m0-.5V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v10M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" stroke="currentColor" />
          </svg>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.ui-icp {
  --ui-icp-ink: rgba(0, 0, 0, 0.45);
  --ui-icp-message: rgba(0, 0, 0, 0.36);
  --ui-icp-icon: rgba(0, 0, 0, 0.447);
  --ui-icp-faint: rgba(0, 0, 0, 0.27);
  --ui-icp-send: rgba(0, 0, 0, 0.06);
  --ui-icp-body: #f5f5f5;
  --ui-icp-write: #fff;
  --ui-icp-body-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --ui-icp-main-shadow: var(--ui-icp-body-shadow), 0 18px 40px -10px rgba(0, 0, 0, 0.12), 0 40px 80px -24px rgba(0, 0, 0, 0.1);
  --ui-icp-write-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.04);
  --ui-icp-blue: #4f8ff7;
  --ui-icp-red: #ff3b30;
  --ui-icp-handle: #fff;
  --ui-icp-ease: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  box-sizing: border-box;
  width: 394px;
  height: 388px;
  padding: 168px 0 56px 64px;
  color: var(--ui-icp-ink);
  font-size: 13px;
  line-height: 20px;
  pointer-events: none;
  user-select: none;
  -webkit-font-smoothing: antialiased;
  mask-image: linear-gradient(90deg, #000 74%, transparent), linear-gradient(#000 40%, transparent 82%);
  mask-composite: intersect;
}
.ui-icp[data-mirror] {
  padding: 168px 64px 56px 0;
  mask-image: linear-gradient(270deg, #000 74%, transparent), linear-gradient(#000 40%, transparent 82%);
}
.ui-icp *, .ui-icp *::before, .ui-icp *::after { box-sizing: border-box; }
.ui-icp__stage { position: relative; width: 330px; padding: 22px 0 0 10px; transform-origin: 0 0; }
.ui-icp[data-mirror] .ui-icp__stage { padding: 22px 10px 0 0; transform-origin: 100% 0; }
.ui-icp__main { position: relative; }
.ui-icp__above {
  position: absolute;
  inset: -148px -24px 108px -56px;
  padding: 0 40px 40px;
  mask-image: linear-gradient(transparent 15%, #000 85%);
}
.ui-icp[data-mirror] .ui-icp__above { inset: -148px -56px 108px -24px; }
.ui-icp__body {
  position: relative;
  width: 320px;
  border-radius: 16px;
  background: var(--ui-icp-body);
  box-shadow: var(--ui-icp-body-shadow);
}
.ui-icp__body[data-main] { box-shadow: var(--ui-icp-main-shadow); }
.ui-icp__write {
  position: relative;
  padding: 14px 10px 10px;
  border-radius: 16px;
  background: var(--ui-icp-write);
  box-shadow: var(--ui-icp-write-shadow);
}
.ui-icp__field { height: 40px; padding: 0 4px; }
.ui-icp__message { display: block; height: 40px; overflow: hidden; color: var(--ui-icp-message); }
.ui-icp__tools { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 28px; margin-top: 14px; }
.ui-icp__group { display: flex; gap: 4px; }
.ui-icp__icon { display: grid; place-items: center; width: 28px; height: 28px; color: var(--ui-icp-icon); font-size: 16px; }
.ui-icp__approval { display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 8px; white-space: nowrap; }
.ui-icp__approval-icon { width: 16px; height: 16px; color: var(--ui-icp-icon); }
.ui-icp__chevron { width: 14px; height: 14px; margin-left: -2px; color: var(--ui-icp-faint); }
.ui-icp__send { display: grid; place-items: center; width: 28px; height: 28px; margin-left: 2px; border-radius: 999px; background: var(--ui-icp-send); color: var(--ui-icp-faint); font-size: 16px; }
.ui-icp__foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 36px; padding: 0 6px; }
.ui-icp__row { display: flex; align-items: center; gap: 7px; height: 26px; padding: 0 8px 0 7px; font-size: 12px; line-height: 16px; white-space: nowrap; }
.ui-icp__row + .ui-icp__row { gap: 10px; }
.ui-icp__folder { width: 16px; height: 16px; color: #5ab4f0; }
.ui-icp__logos { display: flex; gap: 6px; font-size: 13px; }

/* The selection: frame, handles, tag and numbers come in one after another */
.ui-icp__marks { position: absolute; inset: 22px 0 0 10px; z-index: 2; }
.ui-icp[data-mirror] .ui-icp__marks { inset: 22px 10px 0 0; }
.ui-icp__select { position: absolute; inset: 0; }
.ui-icp__frame { position: absolute; }
.ui-icp__select > *,
.ui-icp__frame > * {
  opacity: 0;
  transform: scale(0.94);
  transition: opacity 160ms, transform 160ms;
}
.ui-icp__select > .ui-icp__guide { transform: scaleY(0); transform-origin: top; }
.ui-icp__select > .ui-icp__cursor { transform: translate(7.8px, 7.8px); }
.ui-icp__select[data-shown] > *,
.ui-icp__select[data-shown] .ui-icp__frame > * {
  opacity: 1;
  transform: none;
  transition: opacity 220ms var(--d, 0s), transform 260ms var(--ui-icp-ease) var(--d, 0s);
}
.ui-icp__select .ui-icp__frame { opacity: 1; transform: none; }
.ui-icp__box { position: absolute; inset: 0; box-shadow: inset 0 0 0 1px var(--ui-icp-blue); --d: 90ms; }
.ui-icp__box::before {
  content: "";
  position: absolute;
  inset: 0;
  padding: 10px;
  background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--ui-icp-blue) 30%, transparent) 0 0.6px, transparent 0.6px 3.5px);
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
}
.ui-icp__box::after {
  content: "";
  position: absolute;
  inset: 10px;
  border: 0.77px dashed color-mix(in srgb, var(--ui-icp-blue) 85%, transparent);
  border-radius: 4px;
}
.ui-icp__tag {
  position: absolute;
  top: -17px;
  left: -0.5px;
  display: flex;
  align-items: center;
  gap: 3px;
  height: 14px;
  padding: 0 5px 0 4px;
  border-radius: 3px;
  background: var(--ui-icp-blue);
  color: #fff;
  font-size: 9px;
  font-weight: 500;
  line-height: 9px;
  --d: 200ms;
}
.ui-icp[data-mirror] .ui-icp__tag { left: auto; right: -0.5px; }
.ui-icp__tag svg { width: 8px; height: 8px; }
.ui-icp__handle { position: absolute; width: 4px; height: 4px; border: 0.77px solid var(--ui-icp-blue); background: var(--ui-icp-handle); --d: 160ms; }
.ui-icp__handle--tl { top: -1.5px; left: -1.5px; }
.ui-icp__handle--tr { top: -1.5px; right: -1.5px; }
.ui-icp__handle--br { bottom: -1.5px; right: -1.5px; }
.ui-icp__handle--bl { bottom: -1.5px; left: -1.5px; }
.ui-icp__badge {
  position: absolute;
  z-index: 1;
  min-width: 13px;
  height: 13px;
  padding: 0 3px;
  border-radius: 3px;
  background: var(--ui-icp-blue);
  color: #fff;
  font-size: 8.5px;
  font-weight: 500;
  line-height: 13px;
  text-align: center;
  --d: 250ms;
}
.ui-icp__badge--pad-top { top: -1.5px; left: 196px; }
.ui-icp__badge--pad-side { top: calc(50% - 6.5px); left: -1.5px; }
.ui-icp__badge--red { left: -1.5px; background: var(--ui-icp-red); --d: 300ms; }
.ui-icp[data-mirror] .ui-icp__badge--pad-top { left: 232px; }
.ui-icp[data-mirror] .ui-icp__badge--pad-side,
.ui-icp[data-mirror] .ui-icp__badge--red { left: auto; right: -1.5px; }
.ui-icp__guide {
  position: absolute;
  width: 1px;
  background: repeating-linear-gradient(var(--ui-icp-red) 0 3px, transparent 3px 6px);
  --d: 280ms;
}
.ui-icp__guide::before,
.ui-icp__guide::after { content: ""; position: absolute; left: -3px; width: 7px; height: 1px; background: var(--ui-icp-red); }
.ui-icp__guide::before { top: 0; }
.ui-icp__guide::after { bottom: 0; }
.ui-icp__size {
  position: absolute;
  left: 196px;
  height: 14px;
  padding: 0 5px;
  border-radius: 3px;
  background: var(--ui-icp-blue);
  color: rgba(255, 255, 255, 0.75);
  font-size: 9px;
  line-height: 14px;
  white-space: nowrap;
  --d: 300ms;
}
.ui-icp[data-mirror] .ui-icp__size { left: auto; }
.ui-icp__size b { color: #fff; font-weight: 500; }
.ui-icp__cursor {
  position: absolute;
  z-index: 2;
  width: 18px;
  height: 18px;
  color: #111;
  filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.25));
}

@media (prefers-reduced-motion: reduce) {
  .ui-icp__select > *, .ui-icp__frame > * { transition: none !important; }
}

.dark .ui-icp {
  --ui-icp-ink: rgba(255, 255, 255, 0.5);
  --ui-icp-message: rgba(255, 255, 255, 0.38);
  --ui-icp-icon: rgba(255, 255, 255, 0.5);
  --ui-icp-faint: rgba(255, 255, 255, 0.3);
  --ui-icp-send: rgba(255, 255, 255, 0.08);
  --ui-icp-body: #141416;
  --ui-icp-write: #1c1c1f;
  --ui-icp-body-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --ui-icp-main-shadow: var(--ui-icp-body-shadow), 0 18px 40px -10px rgba(0, 0, 0, 0.12), 0 40px 80px -24px rgba(0, 0, 0, 0.1);
  --ui-icp-write-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.04);
  --ui-icp-blue: #3b82f6;
  --ui-icp-handle: #19191b;
}
</style>
