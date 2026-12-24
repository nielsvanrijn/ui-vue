<script setup lang="ts">
withDefaults(defineProps<{
  /** Width the block is laid out at before it is zoomed */
  width: number
  /** Widest the zoomed block gets, in px */
  fit?: number
  /** Least room left on each side of the zoomed block, in px */
  inset?: number
  /** Padding around the zoomed block */
  pad?: string
  /** Frame width below which the block is shown at full size in its own narrow layout (0: always zoom) */
  stackBelow?: 0 | 560 | 640 | 760
  /** Padding around the block at full size */
  stackPad?: string
  /** Padding around the block at full size on viewports up to 760px */
  narrowStackPad?: string
}>(), { fit: Infinity, inset: 0, pad: '0px', stackBelow: 0, stackPad: '0px' })
</script>

<template>
  <!-- Zoom in CSS (not measured in JS) so the server render and first frame already fit the frame -->
  <div
    class="bzf"
    :class="stackBelow ? `bzf--${stackBelow}` : ''"
    :style="{ '--bzf-w': `${width}px`, '--bzf-fit': `${Math.min(fit, width)}px`, '--bzf-inset': `${inset * 2}px`, '--bzf-pad': pad, '--bzf-stack-pad': stackPad, '--bzf-stack-pad-n': narrowStackPad ?? stackPad }"
  >
    <div class="bzf__pad">
      <div class="bzf__in">
        <slot />
      </div>
    </div>
  </div>
</template>

<style>
.bzf { container-type: inline-size; }
.bzf__pad { padding: var(--bzf-pad); }
.bzf__in {
  width: var(--bzf-w);
  margin-inline: auto;
  zoom: tan(atan2(min(var(--bzf-fit), 100cqw - var(--bzf-inset)), var(--bzf-w)));
}
@container (width < 760px) { .bzf--760 .bzf__pad { padding: var(--bzf-stack-pad); } .bzf--760 .bzf__in { width: auto; zoom: 1; } }
@container (width < 640px) { .bzf--640 .bzf__pad { padding: var(--bzf-stack-pad); } .bzf--640 .bzf__in { width: auto; zoom: 1; } }
@container (width < 560px) { .bzf--560 .bzf__pad { padding: var(--bzf-stack-pad); } .bzf--560 .bzf__in { width: auto; zoom: 1; } }
@media (max-width: 760px) {
  @container (width < 760px) { .bzf--760 .bzf__pad { padding: var(--bzf-stack-pad-n); } }
}
</style>
