<script setup lang="ts">
import { computed } from 'vue'
import ModelWheel from '../../illustrations/model-wheel/ModelWheel.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import { wheelModels, type Provider } from './models'

const props = defineProps<{
  providers: Provider[]
  /** Gray shapes in the wheel's place */
  loading?: boolean
}>()

const models = computed(() => wheelModels(props.providers))
</script>

<!-- "How Auto works" under a default-model row, with the chat models Auto picks from on a Model Wheel -->
<template>
  <div class="sm-auto sl-rise">
    <div class="sm-auto-text">
      <b>How Auto works</b>
      <p>Auto picks the model and how long it thinks for each message – the strongest one for hard questions, a fast one for quick replies.</p>
      <ul>
        <li><UIcon name="i-hugeicons-tick-02" />The best answer for what it costs</li>
        <li><UIcon name="i-hugeicons-tick-02" />Only models you've turned on, hosted in the EU first</li>
      </ul>
    </div>
    <div v-if="loading" class="sm-auto-wheel sm-auto-wheel-loading" aria-hidden="true">
      <Skeleton :width="110" :height="6" radius="999px" />
      <Skeleton :width="148" :height="28" :radius="9" />
      <Skeleton :width="110" :height="6" radius="999px" />
    </div>
    <div v-else-if="models.length" class="sm-auto-wheel">
      <ModelWheel :models="models" :hold="1800" :label="`The chat models Auto can pick from: ${models.map(m => m.name).join(', ')}`" />
    </div>
  </div>
</template>

<style>
.sm-auto {
  display: flex;
  align-items: center;
  gap: 32px;
  margin: 0 12px 12px 16px;
  padding: 18px 20px;
  border-radius: 10px;
  background: var(--sl-note);
}
.sm-auto-text {
  flex: 1;
  min-width: 0;
  max-width: 356px;
}
.sm-auto-text > b {
  color: var(--as-strong);
  font-weight: 500;
  line-height: 20px;
}
.sm-auto-text > p {
  margin: 2px 0 10px;
  color: var(--as-muted);
  font-size: 12.5px;
  line-height: 18px;
}
.sm-auto-text > ul {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.sm-auto-text li {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  line-height: 18px;
}
.sm-auto-text li > .iconify {
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--as-muted);
}
.sm-auto-wheel {
  flex: none;
  width: 240px;
  margin: -14px 0 -14px auto;
}
.sm-auto-wheel .mwh {
  --mwh-ink: var(--as-strong);
  --mwh-muted: var(--as-faint);
  --mwh-mark: var(--as-ink);
  height: 196px;
}
.sm-auto-wheel .mwh-row {
  font-size: 14px;
}
.sm-auto-wheel .mwh-mark {
  width: 16px;
  height: 16px;
}
.sm-auto-wheel .mwh-fill {
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.sm-auto-wheel-loading {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 22px;
  height: 196px;
}

@container (max-width: 600px) {
  .sm-auto {
    flex-direction: column;
    align-items: stretch;
    gap: 16px;
    margin: 0 14px 12px;
  }
  .sm-auto-wheel {
    width: auto;
    margin: 0;
  }
}
</style>
