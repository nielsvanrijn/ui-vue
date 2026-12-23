<script setup lang="ts">
withDefaults(defineProps<{
  /** Iconify name in place of the check */
  icon?: string
}>(), {
  icon: undefined,
})

defineSlots<{
  default?: () => unknown
}>()
</script>

<!-- The shell's status pill: put it in AppShell's overlay slot under v-if, with a new key per message so it replays -->
<template>
  <div class="as-toast" role="status">
    <UIcon v-if="icon" :name="icon" class="size-3.5 shrink-0" />
    <svg v-else width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="shrink-0" aria-hidden="true"><path d="M5 14 8.5 17.5 19 6.5" /></svg>
    <span class="as-toast-text"><slot /></span>
  </div>
</template>

<style>
/* Rises in, holds and drops out within 2.2s; hide it after that */
.as-toast {
  position: absolute;
  bottom: 20px;
  left: 50%;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  max-width: calc(100% - 32px);
  padding: 0 14px 0 12px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.88);
  box-shadow: 0 10px 24px -8px rgba(0, 0, 0, 0.35);
  color: #fff;
  font-size: 13px;
  line-height: 18.571px;
  translate: -50%;
  animation: as-toast 2.2s cubic-bezier(0.22, 1, 0.36, 1) both;
}
:where(.dark, [data-theme="dark"]) .as-toast {
  background: rgba(255, 255, 255, 0.9);
  color: #111113;
}
.as-toast-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@keyframes as-toast {
  0% { opacity: 0; transform: translateY(12px) scale(0.96); }
  12%, 85% { opacity: 1; transform: none; }
  100% { opacity: 0; transform: translateY(6px); }
}
@keyframes as-toast-fade {
  0%, 100% { opacity: 0; }
  12%, 85% { opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .as-toast { animation-name: as-toast-fade; }
}
</style>
