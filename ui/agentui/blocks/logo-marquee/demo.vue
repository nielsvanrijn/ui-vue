<script setup lang="ts">
import LogoMarquee, { type MarqueeLogo } from './LogoMarquee.vue'

const logos: MarqueeLogo[] = [
  { name: 'Vercel', icon: 'i-simple-icons-vercel', scale: 0.86 },
  { name: 'Linear', icon: 'i-simple-icons-linear', color: '#5E6AD2' },
  { name: 'Notion', icon: 'i-simple-icons-notion' },
  { name: 'Stripe', icon: 'i-simple-icons-stripe', color: '#635BFF', scale: 0.96 },
  { name: 'Figma', icon: 'i-simple-icons-figma', color: '#F24E1E' },
  { name: 'Slack', icon: 'i-simple-icons-slack', color: '#E01E5A', scale: 0.92 },
  { name: 'GitHub', icon: 'i-simple-icons-github', scale: 0.96 },
  { name: 'Shopify', icon: 'i-simple-icons-shopify', color: '#1e8a4f' },
  { name: 'Spotify', icon: 'i-simple-icons-spotify', color: '#3fb670', scale: 0.94 },
  { name: 'Airbnb', icon: 'i-simple-icons-airbnb', color: '#FF5A5F' },
]
</script>

<template>
  <!-- Full stage width, so the soft edge fades reach the stage's sides -->
  <div class="-mx-6 grid gap-6 sm:-mx-[45px]">
    <p class="px-4 text-center text-[10px] font-medium uppercase leading-4 tracking-[0.5px] text-black/45 dark:text-white/45">
      Trusted by teams at
    </p>
    <LogoMarquee :logos="logos" :rows="2" :speed="36" labels="beside" label="Companies that use the product" />
  </div>
</template>
