<script setup lang="ts">
import { useId } from 'vue'

export interface EmptyCalendarProps {
  /** Accessible description of the scene */
  label?: string
}

withDefaults(defineProps<EmptyCalendarProps>(), {
  label: 'Stacked calendar cards marked empty, with a disabled join meeting button',
})

const id = `ecal${useId().replace(/[^\w-]/g, '')}`
const cards = ['ecal-back ecal-back-left', 'ecal-back ecal-back-right', 'ecal-front'] as const
</script>

<template>
  <div class="ecal" role="img" :aria-label="label">
    <svg class="ecal-art" viewBox="0 0 320 240" aria-hidden="true">
      <defs>
        <filter :id="`${id}-blur`" x="-30%" y="-100%" width="160%" height="300%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
        <filter :id="`${id}-shadow`" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow class="ecal-drop" dx="0" dy="3" stdDeviation="4" flood-color="#000000" flood-opacity="0.06" />
        </filter>
        <linearGradient :id="`${id}-blob`" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#FFA0AB" stop-opacity="0.25" />
          <stop offset="33%" stop-color="#FFB89E" stop-opacity="0.25" />
          <stop offset="66%" stop-color="#C8A8E5" stop-opacity="0.25" />
          <stop offset="100%" stop-color="#A8B5FF" stop-opacity="0.25" />
        </linearGradient>
        <linearGradient :id="`${id}-stroke`" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop class="ecal-edge" offset="0%" stop-color="#E4E7EC" />
          <stop offset="18%" stop-color="#FFB5BC" />
          <stop offset="40%" stop-color="#FFC5AB" />
          <stop offset="60%" stop-color="#D5BBEF" />
          <stop offset="82%" stop-color="#B5C0FF" />
          <stop class="ecal-edge" offset="100%" stop-color="#E4E7EC" />
        </linearGradient>
      </defs>

      <g transform="translate(30 47) scale(0.814)">
        <!-- Two back cards, then the front card with a soft coloured glow underneath -->
        <g v-for="cls in cards" :key="cls" :class="cls">
          <ellipse
            v-if="cls === 'ecal-front'"
            class="ecal-blob"
            cx="160"
            cy="152"
            rx="125"
            ry="35"
            :fill="`url(#${id}-blob)`"
            :filter="`url(#${id}-blur)`"
          />
          <rect class="ecal-card" x="40" y="20" width="240" height="140" rx="10" fill="#FFFFFF" stroke="#E4E7EC" stroke-width="0.5" :filter="`url(#${id}-shadow)`" />
          <text class="ecal-title" x="56" y="48" font-size="13" font-weight="500" fill="#8A8A8A">Calendar</text>
          <g transform="translate(218 34)">
            <rect class="ecal-badge" width="46" height="18" rx="5" fill="#FEF8EF" />
            <text x="23" y="12" text-anchor="middle" font-size="9" font-weight="600" letter-spacing="0.06em" fill="#FAB082">EMPTY</text>
          </g>
          <rect class="ecal-bar" x="56" y="64" width="208" height="7" rx="2" fill="#EFF1F4" />
          <rect class="ecal-bar" x="56" y="74" width="208" height="7" rx="2" fill="#EFF1F4" />
          <rect class="ecal-bar" x="56" y="84" width="168" height="7" rx="2" fill="#EFF1F4" />
          <g transform="translate(56 104)">
            <rect class="ecal-btn" width="208" height="40" rx="8" fill="#F4F4F6" stroke="#E4E7EC" stroke-width="0.5" />
            <g class="ecal-btn-ink" transform="translate(64 14)" fill="none" stroke="#9A9AA3" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="6" cy="6" r="5" />
              <line x1="2.5" y1="9.5" x2="9.5" y2="2.5" />
            </g>
            <text class="ecal-btn-label" x="84" y="24" font-size="10" font-weight="500" fill="#9A9AA3">Join meeting</text>
          </g>
          <!-- Coloured bottom edge, matching the glow -->
          <path
            v-if="cls === 'ecal-front'"
            d="M40 150 A 10 10 0 0 0 50 160 L270 160 A 10 10 0 0 0 280 150"
            fill="none"
            :stroke="`url(#${id}-stroke)`"
            stroke-width="0.5"
          />
        </g>
      </g>
    </svg>
  </div>
</template>

<style>
.ecal {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 2;
  overflow: hidden;
}
.ecal-art {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

.ecal-bar { animation: ecal-shimmer 2.4s ease-in-out infinite; }
@keyframes ecal-shimmer {
  0%, 100% { fill: #EFF1F4; }
  50% { fill: #DDE1E5; }
}

.ecal-blob {
  transform-origin: 160px 152px;
  animation: ecal-breathe 5s ease-in-out infinite;
}
@keyframes ecal-breathe {
  0%, 100% { opacity: 0.85; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.06); }
}

.ecal-front {
  transform-origin: 160px 90px;
  transition: transform 0.35s cubic-bezier(0.22, 0.61, 0.36, 1);
}
.ecal-front:hover { transform: translate(0, -8px) rotate(2deg); }

.ecal-back {
  transform-box: fill-box;
  transform-origin: center;
  transition: transform 0.35s cubic-bezier(0.22, 0.61, 0.36, 1);
}
.ecal-back-left { transform: translate(-22px, 0) rotate(-3deg); }
.ecal-back-left:hover { transform: translate(-48px, 4px) rotate(-7deg); }
.ecal-back-right { transform: translate(22px, 0) rotate(3deg); }
.ecal-back-right:hover { transform: translate(48px, 4px) rotate(7deg); }

@media (prefers-reduced-motion: reduce) {
  .ecal-bar, .ecal-blob { animation: none; }
  .ecal-front, .ecal-back { transition: none; }
}

.dark .ecal-card { fill: #232326; stroke: rgba(255, 255, 255, 0.08); }
.dark .ecal-drop { flood-opacity: 0.4; }
.dark .ecal-edge { stop-color: #3a3a3f; }
.dark .ecal-title { fill: #8f8f8f; }
.dark .ecal-badge { fill: rgba(250, 176, 130, 0.16); }
.dark .ecal-bar { fill: #2a2a2d; }
@media (prefers-reduced-motion: no-preference) {
  .dark .ecal-bar { animation-name: ecal-shimmer-dark; }
}
.dark .ecal-btn { fill: #2a2a2d; stroke: rgba(255, 255, 255, 0.08); }
.dark .ecal-btn-ink { stroke: #6b6b70; }
.dark .ecal-btn-label { fill: #6b6b70; }
@keyframes ecal-shimmer-dark {
  0%, 100% { fill: #2a2a2d; }
  50% { fill: #36363b; }
}
</style>
