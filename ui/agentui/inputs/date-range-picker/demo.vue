<script setup lang="ts">
import DateRangePicker from './DateRangePicker.vue'
</script>

<template>
  <div class="drpc-demo @container flex min-h-[464px] w-full justify-center">
    <!-- The panel takes the stage width, so a narrow stage gets the taller compact layout -->
    <div class="w-[652px] max-w-full [--ui-drpc-panel-width:min(652px,100cqw)] @max-[600px]:min-h-[496px]">
      <DateRangePicker default-open default-compare="off" />
    </div>
  </div>
</template>
