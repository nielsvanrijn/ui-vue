<script lang="ts">
export interface WalletTransaction {
  id: string
  merchant: string
  detail: string
  /** Negative is money spent */
  amount: number
  /** Iconify name */
  icon?: string
  /** URL of a picture, shown instead of the icon */
  avatar?: string
}

export interface WalletCardData {
  id: string
  issuer: string
  product: string
  lastFour: string
  holder: string
  /** What the card is made of */
  variant?: 'metal' | 'black' | 'glass' | 'color'
  /** Colour of a `color` card */
  tint?: string
  /** e.g. `09/29` */
  expires?: string
  /** Iconify name of the network's mark. `null` leaves it out; without it a made-up mark is drawn */
  network?: string | null
  /** URL of a picture that covers the card */
  image?: string
  balance: number
  balanceLabel: string
  transactions: WalletTransaction[]
}

/** Engraved rings that wave, each turned a little further than the one inside it */
const RINGS = Array.from({ length: 17 }, (_, ring) => {
  const r = 8 + ring * 2
  const points = Array.from({ length: 104 }, (_, i) => {
    const a = (i / 104) * 2 * Math.PI
    const wave = 1 + Math.cos(13 * a + ring * 0.34) * (0.1 - ring * 0.0045) + Math.cos(5 * a - ring * 0.16) * 0.028
    return [74.5 + r * wave * Math.cos(a), 28.6 + r * wave * Math.sin(a)] as const
  })
  const half = (i: number) => {
    const [p, q] = [points[i % 104]!, points[(i + 1) % 104]!]
    return `${((p[0] + q[0]) / 2).toFixed(1)} ${((p[1] + q[1]) / 2).toFixed(1)}`
  }
  return `M${half(103)}${points.map((p, i) => `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${half(i)}`).join('')}Z`
}).join('')
</script>

<script setup lang="ts">
defineProps<{ card: WalletCardData }>()
defineSlots<{
  /** Replaces the network's mark */
  network?: () => unknown
}>()
</script>

<template>
  <span class="arc-wst-face" :data-variant="card.variant ?? 'metal'" :style="card.tint ? { '--arc-wst-tint': card.tint } : undefined">
    <span aria-hidden="true" class="arc-wst-base" />
    <img v-if="card.image" :src="card.image" alt="" draggable="false" class="absolute inset-0 size-full object-cover">
    <span v-if="!card.image" aria-hidden="true" class="arc-wst-grain" />
    <svg v-if="card.variant === 'black' && !card.image" aria-hidden="true" class="absolute inset-0 size-full opacity-9" viewBox="0 0 100 63.06" fill="none" stroke="currentColor" stroke-width=".25">
      <path :d="RINGS" />
    </svg>
    <span aria-hidden="true" class="arc-wst-sheen" />

    <span class="absolute top-[6.8cqw] left-[7cqw] max-w-[58%] truncate text-[5.4cqw]/[1.1] font-medium tracking-[-0.03em]">{{ card.issuer }}</span>
    <span class="arc-wst-soft absolute top-[7.6cqw] right-[7cqw] max-w-[34%] truncate text-[3.3cqw]/[1.2]">{{ card.product }}</span>

    <span aria-hidden="true" class="arc-wst-chip">
      <svg class="size-full" viewBox="0 0 50 38" fill="none" stroke="currentColor" stroke-width=".7">
        <path d="M0 12.5h16M0 26h16M34 12.5h16M34 26h16M25 0v8M25 30.5V38M13 19.2h3M34 19.2h3" />
        <rect x="16" y="8" width="18" height="22.5" rx="4" />
      </svg>
      <span />
    </span>
    <UIcon name="i-lucide-nfc" aria-hidden="true" class="arc-wst-soft absolute top-[23.4cqw] left-[25.5cqw] size-[6.6cqw] [--icon-stroke:1.7]" />

    <span class="arc-wst-relief absolute top-[37.6cqw] left-[7cqw] flex items-center gap-[2.2cqw] text-[5.6cqw]/[1.13] tracking-[0.09em] tabular-nums">
      <span aria-hidden="true" class="text-[3.7cqw] tracking-[-0.14em] opacity-82 [word-spacing:1.7cqw]">•••• •••• ••••</span>
      {{ card.lastFour }}
    </span>
    <span class="arc-wst-relief absolute bottom-[5.8cqw] left-[7cqw] max-w-[42%] truncate text-[3.5cqw]/[1.3] tracking-[0.02em]">{{ card.holder }}</span>
    <span v-if="card.expires" class="absolute bottom-[5.8cqw] left-[52cqw] grid gap-[.15cqw]">
      <span class="arc-wst-soft text-[2.2cqw]/[1.1]">Valid thru</span>
      <span class="arc-wst-relief text-[3.5cqw]/[1.3] tracking-[0.04em] tabular-nums">{{ card.expires }}</span>
    </span>
    <span v-if="card.network !== null || $slots.network" class="absolute right-[6.4cqw] bottom-[5.3cqw] flex items-center gap-[1cqw] text-[4.2cqw]/[1.3] font-medium tracking-[-0.02em]">
      <slot name="network">
        <UIcon v-if="card.network" :name="card.network" class="size-[9cqw]" />
        <template v-else>
          <svg aria-hidden="true" class="size-[6.2cqw]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round">
            <path d="M5 19v-7a7 7 0 0 1 14 0v7" /><circle cx="12" cy="17.6" r="2" fill="currentColor" stroke="none" />
          </svg>
          oriel
        </template>
      </slot>
    </span>

    <span aria-hidden="true" class="arc-wst-light" />
    <span aria-hidden="true" class="arc-wst-edge" />
  </span>
</template>

<style>
.arc-wst-face {
  --arc-wst-radius: 3.715cqw;
  --arc-wst-ink: oklch(0.3 0.01 260);
  --arc-wst-soft: 72%;
  --arc-wst-up: oklch(1 0 0 / 0.75);
  --arc-wst-down: oklch(0 0 0 / 0.22);
  --arc-wst-rim: oklch(0 0 0 / 0.1);
  --arc-wst-top: oklch(1 0 0 / 0.85);
  --arc-wst-bottom: oklch(0 0 0 / 0.18);
  --arc-wst-metal: linear-gradient(128deg, #e6c58c, #dcb066 20%, #f8eac4 44%, #d09a5c 66%, #e0b473 84%, #f0d9a8);
  position: absolute;
  inset: 0;
  display: block;
  overflow: hidden;
  isolation: isolate;
  border-radius: var(--arc-wst-radius);
  color: var(--arc-wst-ink);
  line-height: 1.3;
  text-align: left;
  white-space: nowrap;
}
.arc-wst-face[data-variant='black'] {
  --arc-wst-ink: oklch(0.9 0.006 260);
  --arc-wst-soft: 62%;
  --arc-wst-up: oklch(1 0 0 / 0.14);
  --arc-wst-down: oklch(0 0 0 / 0.7);
  --arc-wst-rim: oklch(1 0 0 / 0.08);
  --arc-wst-top: oklch(1 0 0 / 0.2);
  --arc-wst-bottom: oklch(0 0 0 / 0.5);
}
.arc-wst-face:is([data-variant='black'], [data-variant='glass']) {
  --arc-wst-metal: linear-gradient(128deg, #d6d6d8, #b9b9bd 20%, #f8f8f9 44%, #a3a3a8 66%, #c4c4c7 84%, #e9e9eb);
}
.arc-wst-face[data-variant='glass'] {
  --arc-wst-ink: oklch(0.27 0.03 240);
  --arc-wst-soft: 70%;
  --arc-wst-up: oklch(1 0 0 / 0.45);
  --arc-wst-down: oklch(0 0 0 / 0.12);
  --arc-wst-rim: oklch(1 0 0 / 0.8);
  --arc-wst-top: oklch(1 0 0 / 0.8);
  --arc-wst-bottom: oklch(0 0 0 / 0.08);
}
.dark .arc-wst-face[data-variant='glass'] {
  --arc-wst-ink: oklch(0.96 0.01 230);
  --arc-wst-rim: oklch(1 0 0 / 0.32);
  --arc-wst-top: oklch(1 0 0 / 0.32);
}
.arc-wst-face[data-variant='color'] {
  --arc-wst-ink: oklch(0.98 0.01 260);
  --arc-wst-up: oklch(1 0 0 / 0.2);
  --arc-wst-down: oklch(0 0 0 / 0.4);
  --arc-wst-rim: oklch(1 0 0 / 0.12);
  --arc-wst-top: oklch(1 0 0 / 0.35);
  --arc-wst-bottom: oklch(0 0 0 / 0.35);
}

.arc-wst-base,
.arc-wst-grain,
.arc-wst-sheen,
.arc-wst-edge {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
}
.arc-wst-base {
  background:
    radial-gradient(120% 90% at 22% 12%, oklch(1 0 0 / 0.8), oklch(1 0 0 / 0) 50%),
    conic-gradient(from 215deg at 58% 46%, oklch(0.86 0.004 260), oklch(0.96 0.002 260), oklch(0.79 0.006 260), oklch(0.93 0.003 260), oklch(0.83 0.005 260), oklch(0.97 0.002 260), oklch(0.86 0.004 260));
}
[data-variant='black'] > .arc-wst-base {
  background: radial-gradient(110% 130% at 8% 0, oklch(0.29 0.03 265), oklch(0.17 0.022 265) 55%, oklch(0.12 0.016 265));
}
[data-variant='glass'] > .arc-wst-base {
  background: linear-gradient(135deg, oklch(0.97 0.02 215 / 0.8), oklch(0.91 0.035 225 / 0.64) 55%, oklch(0.94 0.03 250 / 0.74));
}
.dark [data-variant='glass'] > .arc-wst-base {
  background: linear-gradient(135deg, oklch(0.72 0.03 220 / 0.42), oklch(0.52 0.04 235 / 0.34) 55%, oklch(0.64 0.04 260 / 0.4));
}
[data-variant='color'] > .arc-wst-base {
  --tint: var(--arc-wst-tint, var(--arc-accent));
  background: radial-gradient(130% 120% at 12% 0, oklch(from var(--tint) calc(l + 0.12) c h), var(--tint) 48%, oklch(from var(--tint) calc(l - 0.14) calc(c * 0.85) h));
}

/* Brushed along the card on metal, an even grain on the others */
.arc-wst-grain {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23g)'/%3E%3C/svg%3E");
  background-size: 160px;
  opacity: 0.14;
  mix-blend-mode: overlay;
}
[data-variant='metal'] > .arc-wst-grain {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='200'%3E%3Cfilter id='b' x='0' y='0' width='1' height='1'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.004 .8' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='400' height='200' filter='url(%23b)'/%3E%3C/svg%3E");
  background-size: 400px 200px;
  opacity: 0.5;
}
[data-variant='black'] > .arc-wst-grain { mix-blend-mode: normal; }
.arc-wst-sheen {
  background: linear-gradient(104deg, transparent 38%, oklch(1 0 0 / 0.34) 47%, oklch(1 0 0 / 0) 58%);
}
[data-variant='black'] > .arc-wst-sheen {
  background: linear-gradient(118deg, transparent 30%, oklch(1 0 0 / 0.07) 44%, transparent 58%);
}
[data-variant='glass'] > .arc-wst-sheen {
  background: radial-gradient(90% 70% at 100% 100%, oklch(0.8 0.08 200 / 0.28), transparent 70%), linear-gradient(160deg, oklch(1 0 0 / 0.35), transparent 38%);
}
[data-variant='color'] > .arc-wst-sheen {
  background:
    linear-gradient(112deg, transparent 22%, oklch(1 0 0 / 0.16) 38%, oklch(1 0 0 / 0.03) 52%, transparent 64%),
    radial-gradient(70% 60% at 100% 110%, oklch(from var(--arc-wst-tint, var(--arc-accent)) 0.7 0.2 calc(h + 24) / 0.3), transparent 70%);
}

.arc-wst-soft { color: color-mix(in oklab, currentcolor var(--arc-wst-soft), transparent); }
.arc-wst-relief { text-shadow: 0 0.18cqw 0 var(--arc-wst-up), 0 -0.18cqw 0 var(--arc-wst-down); }

.arc-wst-chip {
  position: absolute;
  top: 21.5cqw;
  left: 8.5cqw;
  width: 13.6cqw;
  height: 10.33cqw;
  overflow: hidden;
  border-radius: 2cqw;
  background: var(--arc-wst-metal);
  box-shadow: 0 0.25cqw 0.3cqw oklch(0 0 0 / 0.28), inset 0 0 0 0.16cqw oklch(0 0 0 / 0.22);
  color: oklch(0.3 0.03 70 / 0.5);
}
.arc-wst-chip > svg { position: absolute; inset: 0; z-index: 1; }
.arc-wst-chip > span {
  position: absolute;
  inset: 21% 32% 19.7%;
  border-radius: 1.1cqw;
  background: var(--arc-wst-metal);
  scale: -1 1;
}

/* A soft lamp that hangs still while the card turns under it */
.arc-wst-light {
  position: absolute;
  inset: -50%;
  background: radial-gradient(circle, oklch(1 0 0 / 0.42), oklch(1 0 0 / 0.12) 18%, transparent 36%);
  opacity: 0.25;
  mix-blend-mode: soft-light;
  pointer-events: none;
}
[data-variant='metal'] > .arc-wst-light { mix-blend-mode: overlay; }
[data-variant='black'] > .arc-wst-light {
  background: radial-gradient(circle, oklch(1 0 0 / 0.16), oklch(1 0 0 / 0.04) 20%, transparent 36%);
  mix-blend-mode: screen;
}
.arc-wst-edge {
  box-shadow:
    inset 0 0 0 0.5px var(--arc-wst-rim),
    inset 0 1px 0 var(--arc-wst-top),
    inset 0 -1px 1px var(--arc-wst-bottom),
    inset 1px 0 0 oklch(1 0 0 / 0.12),
    inset -1px 0 0 oklch(0 0 0 / 0.06);
}
</style>
