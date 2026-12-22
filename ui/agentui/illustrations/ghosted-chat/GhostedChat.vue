<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

export interface GhostedChatProps {
  /** Accessible description of the scene */
  label?: string
}

withDefaults(defineProps<GhostedChatProps>(), {
  label: 'A chat with three unanswered messages marked as read',
})

// Laid out on a fixed 360 × 240 artboard, scaled to the container width so the bubbles never reflow
const W = 360

const root = ref<HTMLElement>()
const scale = ref(0)
// The messages arrive one by one once the scene scrolls into view
const play = ref(false)
let io: IntersectionObserver | undefined
let ro: ResizeObserver | undefined

onMounted(() => {
  const el = root.value
  if (!el) return
  io = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting) {
      play.value = true
      io?.disconnect()
    }
  }, { threshold: 0.35 })
  io.observe(el)
  const fit = () => (scale.value = el.clientWidth / W)
  fit()
  ro = new ResizeObserver(fit)
  ro.observe(el)
})
onBeforeUnmount(() => {
  io?.disconnect()
  ro?.disconnect()
})
</script>

<template>
  <div ref="root" class="ghc" role="img" :aria-label="label">
    <div
      class="ghc-stage"
      aria-hidden="true"
      :data-play="play || undefined"
      :style="{ transform: `scale(${scale})`, visibility: scale > 0 ? 'visible' : 'hidden' }"
    >
      <div class="ghc-content">
        <span class="ghc-status">No new messages</span>
        <div class="ghc-bubbles">
          <div class="ghc-bubble"><span>Hi team!</span></div>
          <div class="ghc-bubble"><span>Are you by any chance looking for a recruiter?</span></div>
          <div class="ghc-bubble ghc-bubble-last"><span class="ghc-alert">Hello?</span></div>
          <span class="ghc-read">Read</span>
        </div>
        <div class="ghc-bubble ghc-reply"><span>👎</span></div>
      </div>
    </div>
  </div>
</template>

<style>
.ghc {
  --ghc-bubble: #FFFFFF;
  --ghc-bubble-border: #EDEDED;
  --ghc-bubble-shadow: 0 2px 6px rgba(28, 29, 31, 0.08), 0 1px 2px rgba(28, 29, 31, 0.05);
  --ghc-text: #4A4C52;
  --ghc-ink: #202020;
  --ghc-status: #9A9DA3;
  --ghc-read: #A8ABB1;
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 2;
  overflow: hidden;
}
.ghc *, .ghc *::before, .ghc *::after { box-sizing: border-box; margin: 0; }

/* Fixed 360 × 240 artboard, scaled from the top-left corner */
.ghc-stage {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 1;
  width: 360px;
  height: 240px;
  padding: 22px 22px 0;
  transform-origin: 0 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}
/* A touch smaller than the frame, so the chat has room to breathe */
.ghc-content {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  transform: scale(0.86);
  transform-origin: 50% 45%;
}

/* Arrival: everything waits hidden, then fades in one after another */
.ghc-status,
.ghc-bubbles > * {
  opacity: 0;
}
.ghc-stage[data-play] .ghc-status {
  animation: ghc-fade 500ms ease-out 100ms both;
}
.ghc-stage[data-play] .ghc-bubbles > .ghc-bubble {
  animation: ghc-arrive 620ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.ghc-stage[data-play] .ghc-bubbles > .ghc-bubble:nth-child(1) { animation-delay: 500ms; }
.ghc-stage[data-play] .ghc-bubbles > .ghc-bubble:nth-child(2) { animation-delay: 1300ms; }
.ghc-stage[data-play] .ghc-bubbles > .ghc-bubble:nth-child(3) { animation-delay: 2300ms; }
.ghc-stage[data-play] .ghc-read {
  animation: ghc-fade 500ms ease-out 3200ms both;
}
@keyframes ghc-arrive {
  from { opacity: 0; transform: translateY(10px) scale(0.92); filter: blur(2px); }
  to { opacity: 1; transform: none; filter: none; }
}
@keyframes ghc-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
.ghc-bubbles > .ghc-bubble { transform-origin: 100% 100%; }

.ghc-status {
  font-size: 11px;
  line-height: 1.4;
  color: var(--ghc-status);
  letter-spacing: 0.01em;
  transition: color 0.3s ease;
}
.ghc-bubbles {
  width: 100%;
  padding-right: 14px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
  transition: transform 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}
.ghc-bubble {
  max-width: min(68%, 26ch);
  width: fit-content;
  padding: 7px 12px;
  background: var(--ghc-bubble);
  border: 1px solid var(--ghc-bubble-border);
  border-radius: 14px 14px 4px 14px;
  box-shadow: var(--ghc-bubble-shadow);
  font-size: 12.5px;
  line-height: 1.3;
  font-weight: 500;
  color: var(--ghc-text);
}

/* "Hello?" – a red shine sweeps through the text */
.ghc-alert {
  display: inline-block;
  font-weight: 500;
  background-image: linear-gradient(90deg, var(--ghc-ink) 0%, var(--ghc-ink) 38%, #FF4D47 50%, var(--ghc-ink) 62%, var(--ghc-ink) 100%);
  background-size: 300% 100%;
  background-position: 100% 0;
  background-repeat: no-repeat;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  color: transparent;
}
/* Starts with the arrival, so the sweep keeps the original's phase */
.ghc-stage[data-play] .ghc-alert { animation: ghc-shine 4.5s ease-in-out infinite; }
@keyframes ghc-shine {
  0% { background-position: 100% 0; }
  35%, 100% { background-position: 0% 0; }
}

/* Last bubble: soft colored glow underneath */
.ghc-bubble-last {
  position: relative;
  isolation: isolate;
  padding: 6px 11px;
  margin-bottom: 6px;
  /* The surface moves to ::before so the glow can sit behind it */
  background: transparent;
  border-color: transparent;
  box-shadow: none;
}
.ghc-bubble-last::before {
  content: "";
  position: absolute;
  inset: -1px;
  z-index: -1;
  background: var(--ghc-bubble);
  border: 1px solid var(--ghc-bubble-border);
  border-radius: inherit;
  box-shadow: var(--ghc-bubble-shadow);
}
.ghc-bubble-last::after {
  content: "";
  position: absolute;
  left: 50%;
  bottom: -6px;
  transform: translateX(-50%);
  width: 100%;
  height: 22px;
  background: linear-gradient(90deg, #FFA0AB 0%, #FFB89E 33%, #C8A8E5 66%, #A8B5FF 100%);
  opacity: 0.6;
  filter: blur(12px);
  border-radius: 50%;
  pointer-events: none;
  z-index: -2;
}
.ghc-read {
  font-size: 10.5px;
  line-height: 1.4;
  color: var(--ghc-read);
  margin-top: 2px;
  transition: color 0.3s ease;
}

/* Thumbs-down reply – hidden, pops in on hover */
.ghc-reply {
  position: absolute;
  left: 64px; /* from the padded chat column */
  bottom: 68px;
  max-width: none;
  width: auto;
  padding: 6px 12px;
  background: #155EEF;
  border: 1px solid #155EEF;
  border-radius: 14px 14px 14px 4px;
  color: #FFFFFF;
  font-size: 15px;
  line-height: 1.1;
  box-shadow: 0 4px 12px rgba(21, 94, 239, 0.22), 0 1px 2px rgba(21, 94, 239, 0.18);
  opacity: 0;
  transform: translateY(14px) scale(0.92);
  transform-origin: bottom left;
  transition: opacity 0.35s ease, transform 0.45s cubic-bezier(0.34, 1.4, 0.64, 1);
  pointer-events: none;
}
/* Hover hides the status texts via their color, so the arrival animation (opacity) is left alone */
.ghc:hover .ghc-status,
.ghc:hover .ghc-read { color: transparent; }
.ghc:hover .ghc-bubbles { transform: translateY(-12px); }
.ghc:hover .ghc-reply { opacity: 1; transform: translateY(0) scale(1); }

@media (prefers-reduced-motion: reduce) {
  .ghc-alert { animation: none !important; background-position: 0% 0; }
  .ghc-status, .ghc-bubbles, .ghc-read, .ghc-reply { transition: none; }
  .ghc-status, .ghc-bubbles > * { opacity: 1; animation: none !important; }
}

.dark .ghc {
  --ghc-bubble: #232326;
  --ghc-bubble-border: rgba(255, 255, 255, 0.08);
  --ghc-bubble-shadow: 0 2px 6px rgba(0, 0, 0, 0.35), 0 1px 2px rgba(0, 0, 0, 0.4);
  --ghc-text: #c4c4c4;
  --ghc-ink: #ededed;
  --ghc-status: #8f8f8f;
  --ghc-read: #8f8f8f;
}
.dark .ghc-bubble-last::after { opacity: 0.45; }
.dark .ghc-reply {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4), 0 1px 2px rgba(0, 0, 0, 0.4);
}
</style>
