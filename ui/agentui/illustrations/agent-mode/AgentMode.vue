<script lang="ts">
/** The agent's 3 × 3 pixel pattern, derived from its id */
function pixelPattern(id: string): boolean[] {
  let h = 2166217281
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  const on: boolean[] = []
  for (let i = 0; i < 9; i++) {
    h = Math.imul(h ^ (h >>> 13), 0x5BD1E995) >>> 0
    on.push((h & 1) === 1)
  }
  if (on.filter(Boolean).length < 3) on[4] = true
  return on
}
</script>

<script setup lang="ts">
import { computed, ref } from 'vue'

export interface AgentModeProps {
  /** The placeholder while agent mode is off */
  placeholder?: string
  /** The placeholder once agent mode is on */
  agentPlaceholder?: string
  /** The pill's label */
  label?: string
  /** The agent's id; its pixel pattern comes from it */
  agent?: string
  /** `true` holds it on, `false` holds it off; leave it out and it follows the pointer */
  active?: boolean
}

const props = withDefaults(defineProps<AgentModeProps>(), {
  placeholder: 'Ask anything',
  agentPlaceholder: 'Give the agent a task',
  label: 'Agent',
  agent: 'agent',
  active: undefined,
})

const hover = ref(false)
const on = computed(() => props.active ?? hover.value)
const pixels = computed(() => pixelPattern(props.agent))
</script>

<template>
  <div
    class="ui-agmd"
    :data-on="on || undefined"
    aria-hidden="true"
    @pointerenter="hover = true"
    @pointerleave="hover = false"
  >
    <span class="ui-agmd__bg"><i /></span>
    <div class="ui-agmd__composer">
      <div class="ui-agmd__text">
        <span class="ui-agmd__caret" />
        <span class="ui-agmd__ph">
          <span class="ui-agmd__ph-off">{{ placeholder }}</span>
          <span class="ui-agmd__ph-on">{{ agentPlaceholder }}</span>
        </span>
      </div>
      <div class="ui-agmd__bar">
        <span class="ui-agmd__icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 5v14M5 12h14" /></svg>
        </span>
        <span class="ui-agmd__icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 11.5v4.5a4 4 0 0 0 8 0V6.5a2.5 2.5 0 0 0-5 0V16a1 1 0 0 0 2 0V7.5" /></svg>
        </span>
        <span class="ui-agmd__pill">
          <span class="ui-agmd__mark">
            <i v-for="(lit, i) in pixels" :key="i" :data-lit="lit || undefined" :style="{ animationDelay: `${(Math.floor(i / 3) + (i % 3)) * 120}ms` }" />
          </span>
          {{ label }}
          <span class="ui-agmd__cursor">
            <svg viewBox="0 0 28 34">
              <path d="M3 1.5 31 16 17.6 20.2 11.8 35Z" />
            </svg>
          </span>
        </span>
        <span class="ui-agmd__icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="8.5" y="3" width="7" height="12" rx="3.5" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>
        </span>
      </div>
    </div>
  </div>
</template>

<style>
.ui-agmd {
  --ui-agmd-content: 304px;
  --ui-agmd-ink: rgba(0, 0, 0, 0.86);
  --ui-agmd-ph: rgba(0, 0, 0, 0.36);
  --ui-agmd-icon: rgba(0, 0, 0, 0.32);
  --ui-agmd-pill: rgba(0, 0, 0, 0.5);
  --ui-agmd-ring: rgba(0, 0, 0, 0.1);
  --ui-agmd-pixel: rgba(0, 0, 0, 0.4);
  --ui-agmd-on: #0a7cf0;
  --ui-agmd-on-bg: rgba(10, 132, 255, 0.13);
  --ui-agmd-on-pixel: rgba(0, 96, 226, 0.78);
  --ui-agmd-composer: rgba(246, 248, 251, 0.94);
  --ui-agmd-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.05), 0 2px 6px -2px rgba(20, 40, 100, 0.08), 0 36px 70px -24px rgba(20, 60, 160, 0.38);
  --ui-agmd-base: #eef2ff;
  --ui-agmd-ease: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100%;
  min-width: 320px;
  min-height: 400px;
  overflow: hidden;
  background: var(--ui-agmd-base);
  color: var(--ui-agmd-ink);
  user-select: none;
  -webkit-font-smoothing: antialiased;
}
.ui-agmd *, .ui-agmd *::before, .ui-agmd *::after { box-sizing: border-box; }

/* Three soft layers drift slowly behind the composer */
.ui-agmd__bg { position: absolute; inset: 0; z-index: -1; }
.ui-agmd__bg::before,
.ui-agmd__bg::after,
.ui-agmd__bg i {
  content: "";
  position: absolute;
  inset: -20%;
}
.ui-agmd__bg::before {
  background:
    radial-gradient(72% 90% at 12% 66%, rgba(92, 157, 238, 0.7), rgba(92, 157, 238, 0) 72%),
    radial-gradient(62% 78% at 86% 62%, rgba(106, 217, 232, 0.52), rgba(106, 217, 232, 0) 74%),
    linear-gradient(#fff 8%, #f8faf9);
  opacity: 0.7;
  animation: ui-agmd-drift-a 9s ease-in-out infinite alternate;
}
.ui-agmd__bg i {
  inset: -30% -40% -10%;
  background:
    radial-gradient(30% 40% at 38% 92%, rgba(150, 190, 255, 0.55), transparent 70%),
    radial-gradient(26% 36% at 62% 96%, rgba(196, 170, 255, 0.5), transparent 70%),
    radial-gradient(40% 30% at 50% 10%, rgba(255, 255, 255, 0.7), transparent 70%),
    linear-gradient(rgba(255, 255, 255, 0.6), rgba(255, 255, 255, 0) 65%);
  opacity: 0.85;
  animation: ui-agmd-drift-b 11s ease-in-out infinite alternate;
}
.ui-agmd__bg::after {
  background:
    radial-gradient(120% 120% at 85% 85%, rgba(221, 201, 255, 0.72), rgba(221, 201, 255, 0) 65%),
    radial-gradient(116% 116% at 12% 25%, rgba(210, 231, 255, 0.55), rgba(210, 231, 255, 0) 60%),
    linear-gradient(rgba(255, 255, 255, 0.3), rgba(238, 227, 255, 0.22));
  animation: ui-agmd-drift-c 13s ease-in-out infinite alternate;
}

/* Always wider than the box: cut at the right edge, its text centred in the box */
.ui-agmd__composer {
  position: absolute;
  top: 50%;
  left: calc(50% - var(--ui-agmd-content) / 2 - 38px);
  width: 1400px;
  padding: 36px 0 30px 38px;
  border-radius: 40px;
  background: var(--ui-agmd-composer);
  box-shadow: var(--ui-agmd-shadow);
  transform: translateY(-50%);
}
.ui-agmd__text { display: flex; align-items: center; gap: 2px; height: 40px; }
.ui-agmd__caret {
  width: 2.5px;
  height: 38px;
  border-radius: 1px;
  background: var(--ui-agmd-ink);
  animation: ui-agmd-blink 1.06s steps(1) infinite;
}
.ui-agmd__ph {
  display: grid;
  color: var(--ui-agmd-ph);
  font-size: 31px;
  line-height: 40px;
  letter-spacing: -0.4px;
  white-space: nowrap;
}
.ui-agmd__ph > * {
  grid-area: 1 / 1;
  transition: opacity 320ms, transform 420ms var(--ui-agmd-ease), filter 320ms;
}
.ui-agmd__ph-on { opacity: 0; transform: translateY(8px); filter: blur(3px); }
.ui-agmd[data-on] .ui-agmd__ph-off { transition-delay: 720ms; }
.ui-agmd[data-on] .ui-agmd__ph-on { transition-delay: 760ms; }
.ui-agmd[data-on] .ui-agmd__ph-off { opacity: 0; transform: translateY(-8px); filter: blur(3px); }
.ui-agmd[data-on] .ui-agmd__ph-on { opacity: 1; transform: none; filter: none; }

.ui-agmd__bar { display: flex; align-items: center; gap: 18px; height: 54px; margin-top: 46px; }
.ui-agmd__icon { display: grid; place-items: center; width: 34px; height: 34px; color: var(--ui-agmd-icon); }
.ui-agmd__icon svg { width: 30px; height: 30px; display: block; }
.ui-agmd__pill {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 54px;
  padding: 0 24px 0 20px;
  border-radius: 999px;
  box-shadow: inset 0 0 0 1.5px var(--ui-agmd-ring);
  color: var(--ui-agmd-pill);
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.2px;
  transition: background-color 220ms, color 220ms, box-shadow 220ms;
}
.ui-agmd[data-on] .ui-agmd__pill {
  background-color: var(--ui-agmd-on-bg);
  color: var(--ui-agmd-on);
  box-shadow: inset 0 0 0 1.5px transparent;
  transition-delay: 700ms;
  animation: ui-agmd-pill 340ms ease 640ms both;
}
.ui-agmd__mark {
  display: grid;
  grid-template-columns: repeat(3, 3px);
  grid-auto-rows: 3px;
  gap: 1.5px;
  place-content: center;
  width: 16px;
  height: 16px;
  margin: 0 4px;
  transform: scale(1.6);
}
.ui-agmd__mark i {
  display: block;
  border-radius: 0.75px;
  background: var(--ui-agmd-pixel);
  opacity: 0;
  transition: background-color 220ms;
}
.ui-agmd__mark i[data-lit] { opacity: 1; }
.ui-agmd[data-on] .ui-agmd__mark i {
  background: var(--ui-agmd-on-pixel);
  transition-delay: 700ms;
  animation: ui-agmd-pixel 1.2s ease-in-out infinite both;
}

/* The cursor rests below right and glides onto the pill */
.ui-agmd__cursor {
  position: absolute;
  right: 16px;
  bottom: -10px;
  z-index: 2;
  width: 28px;
  height: 34px;
  transform: translate(96px, 110px);
  transition: transform 700ms var(--ui-agmd-ease);
}
.ui-agmd__cursor svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  filter: drop-shadow(0 3px 5px rgba(0, 0, 0, 0.2));
  fill: #141b34;
  stroke: #fff;
  stroke-width: 1.7px;
  stroke-linejoin: round;
}
.ui-agmd[data-on] .ui-agmd__cursor { transform: none; }
.ui-agmd[data-on] .ui-agmd__cursor svg { animation: ui-agmd-press 300ms ease 640ms both; }

@keyframes ui-agmd-press { 50% { transform: scale(0.86); } }
@keyframes ui-agmd-pill { 45% { transform: scale(0.95); } }
@keyframes ui-agmd-pixel { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }
@keyframes ui-agmd-blink { 50% { opacity: 0; } }
@keyframes ui-agmd-drift-a { to { transform: translate(4%, -3%) scale(1.05); } }
@keyframes ui-agmd-drift-b { to { transform: translate(-5%, 2%) scale(1.04); } }
@keyframes ui-agmd-drift-c { to { transform: translate(-3%, 4%) scale(1.06); } }

@media (prefers-reduced-motion: reduce) {
  .ui-agmd__bg::before, .ui-agmd__bg::after, .ui-agmd__bg i, .ui-agmd__caret,
  .ui-agmd[data-on] .ui-agmd__pill, .ui-agmd[data-on] .ui-agmd__cursor svg { animation: none; }
  .ui-agmd__cursor, .ui-agmd__ph > *, .ui-agmd__pill, .ui-agmd__mark i { transition: none !important; }
}

.dark .ui-agmd {
  --ui-agmd-ink: rgba(255, 255, 255, 0.92);
  --ui-agmd-ph: rgba(255, 255, 255, 0.36);
  --ui-agmd-icon: rgba(255, 255, 255, 0.34);
  --ui-agmd-pill: rgba(255, 255, 255, 0.52);
  --ui-agmd-ring: rgba(255, 255, 255, 0.12);
  --ui-agmd-pixel: rgba(255, 255, 255, 0.42);
  --ui-agmd-on: #6aa8ff;
  --ui-agmd-on-bg: rgba(77, 141, 255, 0.2);
  --ui-agmd-on-pixel: rgba(77, 141, 255, 0.85);
  --ui-agmd-composer: rgba(28, 29, 38, 0.94);
  --ui-agmd-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 36px 70px -24px rgba(0, 0, 0, 0.7);
  --ui-agmd-base: #131527;
}
.dark .ui-agmd__bg::before {
  background:
    radial-gradient(72% 90% at 12% 66%, rgba(70, 120, 230, 0.55), rgba(70, 120, 230, 0) 72%),
    radial-gradient(62% 78% at 86% 62%, rgba(60, 170, 200, 0.32), rgba(60, 170, 200, 0) 74%),
    linear-gradient(#14162a 8%, #181a2e);
}
.dark .ui-agmd__bg i {
  background:
    radial-gradient(30% 40% at 38% 92%, rgba(90, 110, 220, 0.45), transparent 70%),
    radial-gradient(26% 36% at 62% 96%, rgba(120, 90, 220, 0.45), transparent 70%);
  opacity: 0.5;
}
.dark .ui-agmd__bg::after {
  background:
    radial-gradient(120% 120% at 85% 85%, rgba(120, 90, 220, 0.4), rgba(120, 90, 220, 0) 65%),
    radial-gradient(116% 116% at 12% 25%, rgba(60, 90, 190, 0.3), rgba(60, 90, 190, 0) 60%),
    linear-gradient(rgba(12, 14, 34, 0.2), rgba(40, 30, 80, 0.25));
}
</style>
