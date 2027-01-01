<script setup lang="ts">
import ThemeSwitch from '../ThemeSwitch.vue'
import { usePageTheme } from '../theme-transition'

const { theme, change } = usePageTheme()
</script>

<template>
  <div class="flex justify-center">
    <ThemeSwitch :theme="theme" variant="rise" @theme-change="change" />
  </div>
</template>
