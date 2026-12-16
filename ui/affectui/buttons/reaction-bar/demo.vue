<script setup lang="ts">
import ReactionBar from './ReactionBar.vue'
</script>

<template>
  <div class="grid min-h-[480px] place-items-center py-8">
    <ReactionBar class="[zoom:1.3]" :reactions="{ like: { count: 128 }, comment: { count: 24 }, repost: { count: 9 } }" />
  </div>
</template>
