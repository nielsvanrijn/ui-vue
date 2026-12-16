<script setup lang="ts">
import { computed, inject, onMounted, ref, useAttrs, watch } from 'vue'
import { avatarGroupKey, hueOf, initialsOf, pattern, sizeOf, STATUS_LABEL, WAVE, type AvatarSize } from './avatar'

export interface AvatarProps {
  /** Who it is – the initials, the accessible name and the color come from it */
  name?: string
  /** The picture; while it loads, and when it fails, the initials show instead */
  src?: string
  /** 20, 24, 32 or 40 pixels – inside an AvatarGroup the group's size wins */
  size?: AvatarSize
  /** circle: people · square: a rounded square for workspaces, teams and agents */
  shape?: 'circle' | 'square'
  /** A dot on the corner: online green, away amber, busy red – also read out after the name */
  status?: 'online' | 'away' | 'busy'
  /** person: picture or initials · agent: the agent's pixel mark, never initials */
  kind?: 'person' | 'agent'
  /** What the color and an agent's pattern are made from, e.g. a user or agent id – the name when left out */
  seed?: string
  /** agent: the mark's color – blue when left out */
  color?: string
  /** agent: the mark twinkles in a wave while the agent works */
  working?: boolean
}

const props = withDefaults(defineProps<AvatarProps>(), {
  size: 32,
  kind: 'person',
  working: false,
})
const attrs = useAttrs()
const group = inject(avatarGroupKey, null)

// The picture that failed or finished loading – kept per src, so a new src tries again
const failed = ref<string | null>(null)
const loaded = ref<string | null>(null)
const img = ref<HTMLImageElement>()

const agent = computed(() => props.kind === 'agent')
const scale = computed(() => sizeOf(group?.value ?? props.size))
const form = computed(() => (props.shape === 'circle' || props.shape === 'square' ? props.shape : agent.value ? 'square' : 'circle'))
const key = computed(() => (props.seed ?? props.name ?? '').trim())
const showImage = computed(() => !!props.src && failed.value !== props.src)
const ready = computed(() => showImage.value && loaded.value === props.src)
const initials = computed(() => initialsOf(props.name ?? ''))
const cells = computed(() => pattern(key.value || 'agent'))
const hasStatus = computed(() => !!props.status && !!STATUS_LABEL[props.status])
// "Mara Lindqvist, online" – an aria-label of your own wins; with no name it is left to the text beside it
const label = computed(() => {
  const own = attrs['aria-label'] as string | undefined
  if (own) return own
  const who = props.name?.trim()
  if (!who) return undefined
  return hasStatus.value ? `${who}, ${STATUS_LABEL[props.status!]}` : who
})

// A cached picture can finish before the listener is attached – take it as loaded right away
function checkCached() {
  const el = img.value
  if (el?.complete && el.naturalWidth > 0) loaded.value = props.src ?? null
}
onMounted(() => {
  checkCached()
  watch(() => props.src, checkCached, { flush: 'post' })
})
</script>

<template>
  <span
    class="avt"
    :data-size="scale"
    :data-shape="form"
    :data-kind="agent ? 'agent' : 'person'"
    :data-hue="agent || !key ? undefined : hueOf(key)"
    :data-ready="ready || undefined"
    :data-working="(agent && working) || undefined"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : true"
    :style="agent && color ? { '--avt-mark': color } : undefined"
  >
    <span class="avt-face">
      <span v-if="agent" class="avt-mark" aria-hidden="true">
        <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${WAVE[i]}ms` }" />
      </span>
      <span v-else class="avt-initials" dir="auto" aria-hidden="true">
        <template v-if="initials">{{ initials }}</template>
        <!-- No name: a person outline – Hugeicons Free (MIT, © Hugeicons, hugeicons.com) -->
        <svg
          v-else
          class="avt-anon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M20 21C19.713 17.269 16.729 14.315 12.995 14.066L12 14C11.645 14.01 11.313 14.023 11.001 14.038C7.3 14.219 4.284 17.306 4 21" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      </span>
      <img
        v-if="showImage"
        ref="img"
        class="avt-img"
        :src="src"
        alt=""
        loading="lazy"
        decoding="async"
        draggable="false"
        @load="loaded = src ?? null"
        @error="failed = src ?? null"
      >
    </span>
    <span v-if="hasStatus" class="avt-status" :data-status="status" aria-hidden="true" />
  </span>
</template>

<style>
.avt,
.avt-group {
  --avt-text: rgba(0, 0, 0, 0.61);
  --avt-fill: rgba(0, 0, 0, 0.06);
  --avt-tile: #ffffff;
  --avt-edge: rgba(0, 0, 0, 0.08);
  /* The ring that cuts each avatar out of the one before – the background the avatars sit on */
  --avt-ring: var(--ui-bg);
  --avt-mark: rgba(0, 96, 226, 0.78);
  --avt-online: #5fc88a;
  --avt-away: #e8b000;
  --avt-busy: #f04438;
  /* The soft colors behind initials: saturation and lightness of the tint and of the letters */
  --avt-bg-l: 93%;
  --avt-bg-s: 70%;
  --avt-fg-l: 36%;
  --avt-fg-s: 48%;

  --s: 32px;
  --fs: 12px;
  --dot: 9px;
  --sq: 4px;
  --gap: 2px;
}
.dark :is(.avt, .avt-group) {
  --avt-text: rgba(255, 255, 255, 0.62);
  --avt-fill: rgba(255, 255, 255, 0.08);
  --avt-tile: #1c1c1e;
  --avt-edge: rgba(255, 255, 255, 0.1);
  --avt-mark: rgba(77, 141, 255, 0.85);
  --avt-online: #7dcf9f;
  --avt-away: #e6c24d;
  --avt-busy: #ff6b5f;
  --avt-bg-l: 24%;
  --avt-bg-s: 28%;
  --avt-fg-l: 80%;
  --avt-fg-s: 60%;
}
.avt[data-size="20"], .avt-group[data-size="20"] { --s: 20px; --fs: 8.5px; --dot: 6px; --sq: 3px; --gap: 1px; }
.avt[data-size="24"], .avt-group[data-size="24"] { --s: 24px; --fs: 10px; --dot: 7px; --sq: 3px; --gap: 1.5px; }
.avt[data-size="40"], .avt-group[data-size="40"] { --s: 40px; --fs: 14px; --dot: 10px; --sq: 5px; --gap: 2.5px; }

.avt {
  position: relative;
  display: inline-grid;
  flex: none;
  box-sizing: border-box;
  width: var(--s);
  height: var(--s);
  vertical-align: middle;
  -webkit-font-smoothing: antialiased;
  user-select: none;
}
.avt-face {
  position: relative;
  display: grid;
  place-items: center;
  overflow: hidden;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: var(--avt-fill);
  color: var(--avt-text);
}
/* Rounded squares keep the same curve at every size: a quarter of the side */
.avt[data-shape="square"] .avt-face { border-radius: calc(var(--s) / 4); }

.avt[data-hue] .avt-face {
  background: hsl(var(--h) var(--avt-bg-s) var(--avt-bg-l));
  color: hsl(var(--h) var(--avt-fg-s) var(--avt-fg-l));
}
.avt[data-hue="0"] { --h: 214; }
.avt[data-hue="1"] { --h: 152; }
.avt[data-hue="2"] { --h: 40; }
.avt[data-hue="3"] { --h: 22; }
.avt[data-hue="4"] { --h: 330; }
.avt[data-hue="5"] { --h: 268; }
.avt[data-hue="6"] { --h: 174; }
.avt[data-hue="7"] { --h: 196; }

.avt-initials {
  grid-area: 1 / 1;
  font-size: var(--fs);
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0;
  white-space: nowrap;
}
.avt-anon {
  display: block;
  width: calc(var(--s) * 0.55);
  height: calc(var(--s) * 0.55);
}

/* The picture covers the initials once it has loaded */
.avt-img {
  grid-area: 1 / 1;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  transition: opacity 180ms ease;
}
.avt[data-ready] .avt-img { opacity: 1; }
.avt[data-ready] .avt-initials { visibility: hidden; }

/* A hairline on top of pictures and agent tiles, so white edges don't melt into a white page */
.avt[data-ready] .avt-face::after,
.avt[data-kind="agent"] .avt-face::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 0.5px var(--avt-edge);
  pointer-events: none;
}

.avt[data-kind="agent"] .avt-face { background: var(--avt-tile); }
.avt-mark {
  grid-area: 1 / 1;
  display: grid;
  grid-template-columns: repeat(3, var(--sq));
  grid-auto-rows: var(--sq);
  gap: var(--gap);
}
.avt-mark i {
  border-radius: calc(var(--sq) / 4);
  background: var(--avt-mark);
  opacity: 0;
  transition: opacity 240ms ease;
}
.avt-mark i[data-on] { opacity: 1; }
.avt[data-working] .avt-mark i { animation: avt-pixel 1.2s ease-in-out infinite both; }
.avt[data-working] .avt-mark i:not([data-on]) { opacity: 0.16; }
@keyframes avt-pixel {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}

.avt-status {
  position: absolute;
  inset-inline-end: 0;
  bottom: 0;
  width: var(--dot);
  height: var(--dot);
  border-radius: 50%;
  background: var(--avt-online);
  box-shadow: 0 0 0 1.5px var(--avt-ring);
}
.avt[data-shape="square"] .avt-status { inset-inline-end: -2px; bottom: -2px; }
.avt-status[data-status="away"] { background: var(--avt-away); }
.avt-status[data-status="busy"] { background: var(--avt-busy); }

/* Group: each one overlaps the one before by a quarter, a ring in the background color between them */
.avt-group {
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  isolation: isolate;
}
.avt-group > .avt .avt-face { box-shadow: 0 0 0 2px var(--avt-ring); }
.avt-group > :is(.avt, .avt-more) + :is(.avt, .avt-more) { margin-inline-start: calc(var(--s) / -4); }
.avt-more {
  display: inline-grid;
  place-items: center;
  box-sizing: border-box;
  min-width: var(--s);
  height: var(--s);
  padding: 0 4px;
  border-radius: 999px;
  /* The gray tint laid over the ring color, so the face behind it doesn't show through */
  background: linear-gradient(var(--avt-fill), var(--avt-fill)), var(--avt-ring);
  box-shadow: 0 0 0 2px var(--avt-ring);
  font-size: var(--fs);
  font-weight: 500;
  line-height: 1;
  color: var(--avt-text);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  -webkit-font-smoothing: antialiased;
}
.avt-more[data-shape="square"] { border-radius: calc(var(--s) / 4); }

@media (prefers-reduced-motion: reduce) {
  .avt-img { transition: none; }
  .avt-mark i { transition: none; }
  .avt[data-working] .avt-mark i { animation: none; }
  .avt[data-working] .avt-mark i:not([data-on]) { opacity: 0; }
}
</style>
