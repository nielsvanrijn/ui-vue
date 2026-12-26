<script setup lang="ts">
import EmailDraft from './EmailDraft.vue'
</script>

<template>
  <div class="@container flex w-full justify-center px-[clamp(0px,(100%-520px)/2,16px)] py-20">
    <!-- The original preview shows the card slightly enlarged (480px → 520px) -->
    <EmailDraft class="[zoom:1.0834] @max-[440px]:[zoom:1]" />
  </div>
</template>
