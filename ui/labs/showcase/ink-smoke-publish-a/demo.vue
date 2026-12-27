<script setup lang="ts">
import { ref } from 'vue'
import InkCoverComposerA from './InkCoverComposerA.vue'

const title = ref('What the tide leaves behind')
const body = ref('Every morning the beach is a new page. I walked it for a month and wrote down what I found: rope, glass, one red glove, and a lot of patience.')
const published = ref(false)
</script>

<template>
  <div class="flex w-full justify-center">
    <InkCoverComposerA v-model:title="title" v-model:body="body" v-model:published="published" author="Mila Jansen" />
  </div>
</template>
