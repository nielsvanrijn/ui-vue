<script setup lang="ts">
defineProps<{
  name: string
  ink: string
  x: number
  y: number
  doing?: string
  cost?: string
  typing?: boolean
  faded?: boolean
}>()
</script>

<template>
  <div
    class="acu-pointer pointer-events-none absolute top-0 left-0"
    :data-typing="typing || undefined"
    :style="{ transform: `translate(${x}px, ${y}px)`, opacity: faded ? 0.25 : 1, '--ink': ink }"
  >
    <div class="acu-pop">
      <svg width="20" height="22" viewBox="0 0 20 22" class="-mt-0.5 -ml-0.5 block drop-shadow-sm">
        <path d="M2.6 2.2c-.2-.9.8-1.6 1.6-1.1l13.3 8.3c.9.5.7 1.8-.3 2.1l-5.1 1.3c-.4.1-.7.4-.9.7l-2.6 4.8c-.5.9-1.8.8-2.1-.2Z" fill="var(--ink)" stroke="var(--ink)" stroke-width="1.2" stroke-linejoin="round" />
      </svg>
      <div class="acu-flag absolute top-[19px] left-[15px] grid min-w-max gap-0.5 rounded-lg px-2.5 py-1.5 text-xs leading-4">
        <div class="flex items-center justify-between gap-3">
          <span class="font-medium">{{ name }}</span>
          <span v-if="cost" class="acu-cost rounded px-1 text-[10.5px] font-medium tabular-nums">{{ cost }}</span>
        </div>
        <Transition name="acu-doing" mode="out-in">
          <div v-if="doing" :key="doing" class="acu-doing-text text-[11.5px]">{{ doing }}</div>
        </Transition>
      </div>
    </div>
  </div>
</template>
