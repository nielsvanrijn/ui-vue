<script setup lang="ts">
import { ref } from 'vue'
import PaginationDot from './PaginationDot.vue'
import PaginationLine from './PaginationLine.vue'

const dotPage = ref(1)
const linePage = ref(1)
</script>

<template>
  <div class="flex flex-col items-center gap-16">
    <div class="flex flex-col gap-8">
      <PaginationDot v-model:page="dotPage" :total="3" size="md" />
      <PaginationDot v-model:page="dotPage" :total="3" size="lg" />
    </div>
    <div class="flex flex-col gap-8">
      <PaginationLine v-model:page="linePage" class="w-36" :total="3" size="md" />
      <PaginationLine v-model:page="linePage" class="w-38" :total="3" size="lg" />
    </div>
  </div>
</template>
