<script setup lang="ts">
import ProfileMenu from './ProfileMenu.vue'
</script>

<template>
  <div class="grid min-h-[480px] place-items-center py-8">
    <ProfileMenu
      class="[zoom:1.15]"
      name="Lena Hartmann"
      email="lena.hartmann@fastmail.com"
      :setup="{ done: 3, total: 5, next: 'Add a profile photo' }"
    />
  </div>
</template>
