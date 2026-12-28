<script setup lang="ts">
import type { Alert } from './data'

defineProps<{ alerts: Alert[] }>()
</script>

<template>
  <div class="ftl relative flex size-full flex-col items-center text-white">
    <svg viewBox="0 0 376 815" preserveAspectRatio="xMidYMid slice" class="absolute inset-0 size-full" aria-hidden="true">
      <rect width="376" height="815" fill="#1d4a4c" />
      <circle cx="272" cy="352" r="96" fill="#f0a35e" />
      <path d="M0 430C70 372 128 392 190 424S318 470 376 404V815H0Z" fill="#17393f" />
      <path d="M0 540C84 470 160 512 224 548S334 580 376 532V815H0Z" fill="#102a31" />
      <path d="M0 668C96 612 178 650 252 672S346 676 376 654V815H0Z" fill="#0b1e25" />
    </svg>

    <p class="relative mt-20 text-[19px]/6 font-medium">Thursday 12 March</p>
    <p class="relative text-[88px]/[96px] font-semibold tracking-[-0.03em] tabular-nums">9:41</p>

    <TransitionGroup name="ftl" tag="ul" class="absolute inset-x-3 bottom-32 flex flex-col gap-2">
      <li v-for="alert in alerts" :key="alert.id" class="ftl-card flex gap-3 rounded-[24px] p-3.5">
        <span class="grid size-10 shrink-0 place-items-center rounded-[11px] bg-[#86235a]">
          <svg viewBox="0 0 24 24" class="size-6" aria-hidden="true"><use href="#fta-mark" /></svg>
        </span>
        <div class="min-w-0 flex-1 text-[15px]/5">
          <div class="flex justify-between gap-3">
            <p class="font-semibold">{{ alert.title }}</p>
            <span class="shrink-0 text-[13px]/5 text-white/75">{{ alert.when }}</span>
          </div>
          <p class="text-white/90">{{ alert.body }}</p>
        </div>
      </li>
    </TransitionGroup>

    <div class="absolute inset-x-11 bottom-12 flex justify-between" aria-hidden="true">
      <span class="ftl-round"><UIcon name="i-lucide-flashlight" class="size-5.5" /></span>
      <span class="ftl-round"><UIcon name="i-lucide-camera" class="size-5.5" /></span>
    </div>
  </div>
</template>

<style>
.ftl-card { background: rgb(74 104 108 / 0.72); }
.ftl-round { display: grid; width: 50px; height: 50px; place-items: center; border-radius: 50%; background: rgb(74 104 108 / 0.5); }

.ftl-enter-active { transition: translate 0.55s cubic-bezier(0.2, 1.1, 0.3, 1), scale 0.55s cubic-bezier(0.2, 1.1, 0.3, 1), opacity 0.25s; }
.ftl-move { transition: transform 0.5s cubic-bezier(0.3, 0, 0.1, 1); }
.ftl-enter-from { opacity: 0; translate: 0 40px; scale: 0.9; }

@media (prefers-reduced-motion: reduce) {
  .ftl-enter-active { transition: opacity 0.2s; }
  .ftl-enter-from { translate: none; scale: none; }
  .ftl-move { transition: none; }
}
</style>
