<script lang="ts">
export interface TeamInviteAvatar {
  /** Image URL: a square portrait, shown in a circle */
  src: string
  /** Name for the accessible description */
  name?: string
}

// Pointer with soft, rounded corners; its tip sits at (0, 0) of the viewBox
const CURSOR = 'M13.92 4.07c1.69.66 3.03 1.18 3.94 1.68.46.25.87.53 1.16.86.31.35.51.79.48 1.29-.03.51-.27.92-.62 1.23-.33.3-.77.53-1.25.74-.96.4-2.36.78-4.12 1.26-.56.15-.98.27-1.26.37-.26.1-.38.18-.47.27-.09.09-.17.21-.27.47-.1.28-.22.7-.37 1.26-.48 1.76-.86 3.16-1.26 4.12-.2.49-.44.93-.74 1.25-.32.35-.72.6-1.23.62-.51.03-.94-.17-1.29-.48-.33-.29-.61-.7-.86-1.16-.5-.91-1.02-2.25-1.68-3.94L1.66 7.76C.96 5.99.41 4.59.16 3.51-.09 2.44-.12 1.39.63.63 1.39-.12 2.44-.09 3.51.16c1.08.25 2.48.8 4.25 1.5l6.16 2.41Z'
</script>

<script setup lang="ts">
import { computed, useId } from 'vue'

export interface TeamInviteProps {
  /** The two teammates that are already connected, then the one being invited */
  avatars: [TeamInviteAvatar, TeamInviteAvatar, TeamInviteAvatar]
  /** Accessible description of the scene; built from the names by default */
  label?: string
}

const props = defineProps<TeamInviteProps>()

const id = `tmi${useId().replace(/[^\w-]/g, '')}`
const ariaLabel = computed(() => {
  if (props.label) return props.label
  const names = props.avatars.map((p, i) => p.name ?? `Teammate ${i + 1}`)
  return `${names[0]} and ${names[1]} are connected; ${names[2]} is dragged into the empty slot and joins the team`
})
</script>

<template>
  <div class="tmi" role="img" :aria-label="ariaLabel">
    <svg class="tmi-lines" viewBox="0 0 600 400" aria-hidden="true">
      <defs>
        <linearGradient :id="`${id}-line`" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" class="tmi-stop-a" />
          <stop offset="100%" class="tmi-stop-b" />
        </linearGradient>
      </defs>
      <path class="tmi-line" d="M162 159C214 159 222 105 258 105" :stroke="`url(#${id}-line)`" />
      <!-- The open invite: dashed while waiting, drawn solid once the avatar lands -->
      <path class="tmi-line tmi-line--dashed" d="M162 159C214 165 214 245 248 245" />
      <path class="tmi-line tmi-line--joined" d="M162 159C214 165 214 245 248 245" pathLength="1" :stroke="`url(#${id}-line)`" />
      <!-- Empty slot: same stroke and dash as the line (19 dashes fit the circle exactly) -->
      <g class="tmi-slot">
        <circle class="tmi-line tmi-line--slot" cx="290" cy="245" r="40" />
        <path class="tmi-plus" d="M290 234v22M279 245h22" />
      </g>
    </svg>

    <div v-for="(n, k) in ['a', 'b']" :key="n" :class="`tmi-node tmi-node--${n}`" aria-hidden="true">
      <span class="tmi-face"><img :src="avatars[k]!.src" alt="" draggable="false"></span>
      <span class="tmi-dot" />
    </div>

    <!-- Dragged from the right into the slot, with the cursor holding on -->
    <div class="tmi-drag" aria-hidden="true">
      <div class="tmi-node tmi-node--c">
        <span class="tmi-face"><img :src="avatars[2].src" alt="" draggable="false"></span>
        <span class="tmi-dot" />
      </div>
      <svg class="tmi-cursor" viewBox="-2.186 -0.256 18.514 22.277">
        <path transform="rotate(21.37)" :d="CURSOR" />
      </svg>
    </div>
  </div>
</template>

<style>
.tmi {
  /* 1 unit of the 600 × 400 layout grid */
  --tmi-u: calc(100cqw / 600);
  --tmi-bubble: #ffffff;
  --tmi-bubble-ring: rgba(10, 10, 10, 0.06);
  --tmi-face: #eef0f4;
  --tmi-line-a: #e4e7ec;
  --tmi-line-b: #e4e7ec;
  --tmi-dash: #e4e7ec;
  --tmi-plus: #c4c4c4;
  --tmi-online: #34c46a;
  --tmi-dot-ring: #e2f6e9;
  --tmi-dot-edge: rgba(52, 196, 106, 0.1);
  --tmi-cursor: #141b34;
  --tmi-shadow: 0 calc(10 * var(--tmi-u)) calc(24 * var(--tmi-u)) rgba(0, 0, 0, 0.07), 0 calc(2 * var(--tmi-u)) calc(5 * var(--tmi-u)) rgba(0, 0, 0, 0.05);
  --tmi-lift: 0 calc(18 * var(--tmi-u)) calc(34 * var(--tmi-u)) rgba(0, 0, 0, 0.12), 0 calc(3 * var(--tmi-u)) calc(8 * var(--tmi-u)) rgba(0, 0, 0, 0.06);
  --tmi-loop: 4.4s;
  --tmi-ease: cubic-bezier(0.7, 0, 0.25, 1);
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 2;
  overflow: hidden;
  container-type: inline-size;
}
.dark .tmi, [data-theme="dark"] .tmi {
  --tmi-bubble: #232326;
  --tmi-bubble-ring: rgba(255, 255, 255, 0.08);
  --tmi-face: #2e2e33;
  --tmi-line-a: rgba(255, 255, 255, 0.14);
  --tmi-line-b: rgba(255, 255, 255, 0.14);
  --tmi-dash: rgba(255, 255, 255, 0.14);
  --tmi-plus: #5c5c61;
  --tmi-online: #3fd17a;
  --tmi-dot-ring: #24392c;
  --tmi-dot-edge: rgba(63, 209, 122, 0.12);
  --tmi-shadow: 0 calc(10 * var(--tmi-u)) calc(24 * var(--tmi-u)) rgba(0, 0, 0, 0.4), 0 calc(2 * var(--tmi-u)) calc(5 * var(--tmi-u)) rgba(0, 0, 0, 0.3);
  --tmi-lift: 0 calc(18 * var(--tmi-u)) calc(34 * var(--tmi-u)) rgba(0, 0, 0, 0.5), 0 calc(3 * var(--tmi-u)) calc(8 * var(--tmi-u)) rgba(0, 0, 0, 0.3);
}
.tmi *, .tmi *::before, .tmi *::after { box-sizing: border-box; }

.tmi-lines { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.tmi-stop-a { stop-color: var(--tmi-line-a); }
.tmi-stop-b { stop-color: var(--tmi-line-b); }
.tmi-line { fill: none; stroke-width: 2.4; stroke-linecap: round; }
.tmi-line--dashed {
  stroke: var(--tmi-dash);
  stroke-dasharray: 6 7.23;
  animation: tmi-dashed var(--tmi-loop) linear infinite;
}
.tmi-line--slot { stroke: var(--tmi-dash); stroke-dasharray: 6 7.23; }
.tmi-line--joined {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: tmi-joined var(--tmi-loop) linear infinite;
}

.tmi-node {
  position: absolute;
  width: calc(84 * var(--tmi-u));
  height: calc(84 * var(--tmi-u));
  margin: calc(-42 * var(--tmi-u)) 0 0 calc(-42 * var(--tmi-u));
  padding: calc(5 * var(--tmi-u));
  border-radius: 50%;
  background: var(--tmi-bubble);
  box-shadow: inset 0 0 0 calc(1 * var(--tmi-u)) var(--tmi-bubble-ring), var(--tmi-shadow);
}
.tmi-node--a { left: calc(120 * var(--tmi-u)); top: calc(159 * var(--tmi-u)); }
.tmi-node--b { left: calc(300 * var(--tmi-u)); top: calc(105 * var(--tmi-u)); }
.tmi-face {
  display: block;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: 50%;
  background: var(--tmi-face);
}
.tmi-face img { display: block; width: 100%; height: 100%; object-fit: cover; user-select: none; }
/* Status: a bright green dot in a thick, pale green ring with a faint halo outside */
.tmi-dot {
  position: absolute;
  right: calc(1 * var(--tmi-u));
  bottom: calc(3 * var(--tmi-u));
  width: calc(24 * var(--tmi-u));
  height: calc(24 * var(--tmi-u));
  border: calc(7 * var(--tmi-u)) solid var(--tmi-dot-ring);
  border-radius: 50%;
  background: var(--tmi-online);
  box-shadow: 0 0 0 calc(2 * var(--tmi-u)) var(--tmi-dot-edge);
}

.tmi-slot {
  transform-box: fill-box;
  transform-origin: center;
  animation: tmi-slot var(--tmi-loop) linear infinite;
}
.tmi-plus { fill: none; stroke: var(--tmi-plus); stroke-width: 1.8; stroke-linecap: round; }

/* Starts on the right and is carried to the slot (290, 245) */
.tmi-drag {
  position: absolute;
  left: calc(456 * var(--tmi-u));
  top: calc(281 * var(--tmi-u));
  animation: tmi-drag var(--tmi-loop) infinite;
}
.tmi-node--c { left: 0; top: 0; animation: tmi-lift var(--tmi-loop) infinite; }
.tmi-node--c .tmi-dot { animation: tmi-online var(--tmi-loop) infinite; }
/* The pointer rests on the photo, its tip at (+16, +14) from the avatar's centre */
.tmi-cursor {
  position: absolute;
  left: calc(11.28 * var(--tmi-u));
  top: calc(13.45 * var(--tmi-u));
  width: calc(40 * var(--tmi-u));
  height: calc(48.13 * var(--tmi-u));
  overflow: visible;
  transform-origin: calc(4.72 * var(--tmi-u)) calc(0.55 * var(--tmi-u));
  filter: drop-shadow(0 calc(3 * var(--tmi-u)) calc(7 * var(--tmi-u)) rgba(0, 0, 0, 0.16));
  animation: tmi-cursor var(--tmi-loop) infinite;
}
.tmi-cursor path {
  fill: var(--tmi-cursor);
  stroke: #fff;
  stroke-width: 1.7;
  stroke-linejoin: round;
  paint-order: stroke;
}

/*
 * One loop: 0–12% rest, 12–16% pick up, 16–42% carried to the slot, 42–48% drop,
 * 48–54% line draws solid and the dot pops, 54–62% cursor drifts off, 62–88% hold, 88–100% reset.
 */
@keyframes tmi-drag {
  0%, 16% { transform: translate(0, 0); opacity: 1; animation-timing-function: var(--tmi-ease); }
  42%, 88% { transform: translate(calc(-166 * var(--tmi-u)), calc(-36 * var(--tmi-u))); opacity: 1; }
  94% { transform: translate(calc(-166 * var(--tmi-u)), calc(-36 * var(--tmi-u))); opacity: 0; }
  95% { transform: translate(0, 0); opacity: 0; }
  100% { transform: translate(0, 0); opacity: 1; }
}
@keyframes tmi-lift {
  0%, 12% { transform: scale(1); box-shadow: inset 0 0 0 calc(1 * var(--tmi-u)) var(--tmi-bubble-ring), var(--tmi-shadow); animation-timing-function: var(--tmi-ease); }
  16%, 40% { transform: scale(1.07); box-shadow: inset 0 0 0 calc(1 * var(--tmi-u)) var(--tmi-bubble-ring), var(--tmi-lift); animation-timing-function: var(--tmi-ease); }
  46%, 100% { transform: scale(1); box-shadow: inset 0 0 0 calc(1 * var(--tmi-u)) var(--tmi-bubble-ring), var(--tmi-shadow); }
}
@keyframes tmi-online {
  0%, 48% { transform: scale(0); }
  52% { transform: scale(1.25); }
  56%, 100% { transform: scale(1); }
}
@keyframes tmi-cursor {
  0%, 11% { transform: translate(0, 0) scale(1); opacity: 1; animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1); }
  14%, 42% { transform: translate(0, 0) scale(0.86); opacity: 1; animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1); }
  47% { transform: translate(0, 0) scale(1); opacity: 1; animation-timing-function: var(--tmi-ease); }
  62%, 88% { transform: translate(calc(70 * var(--tmi-u)), calc(44 * var(--tmi-u))) scale(1); opacity: 0; }
  95% { transform: translate(calc(20 * var(--tmi-u)), calc(14 * var(--tmi-u))) scale(1); opacity: 0; }
  100% { transform: translate(0, 0) scale(1); opacity: 1; }
}
@keyframes tmi-slot {
  0%, 30% { opacity: 1; transform: scale(1); animation-timing-function: var(--tmi-ease); }
  42%, 90% { opacity: 0; transform: scale(1.12); }
  100% { opacity: 1; transform: scale(1); }
}
@keyframes tmi-dashed {
  0%, 46% { opacity: 1; }
  50%, 92% { opacity: 0; }
  100% { opacity: 1; }
}
@keyframes tmi-joined {
  0%, 44% { stroke-dashoffset: 1; opacity: 1; }
  54%, 88% { stroke-dashoffset: 0; opacity: 1; }
  94%, 100% { stroke-dashoffset: 0; opacity: 0; }
}

/* Reduced motion: a still frame of the waiting state */
@media (prefers-reduced-motion: reduce) {
  .tmi-drag, .tmi-node--c, .tmi-node--c .tmi-dot, .tmi-cursor, .tmi-slot,
  .tmi-line--dashed, .tmi-line--joined { animation: none; }
  .tmi-node--c .tmi-dot { transform: scale(0); }
}
</style>
