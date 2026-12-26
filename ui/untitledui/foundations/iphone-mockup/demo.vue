<script lang="ts">
/** A placeholder app screen at the mockup's 750 × 1624 image size */
function screen(dark: boolean) {
  const bg = dark ? '#0a0a0a' : '#ffffff'
  const card = dark ? '#171717' : '#f5f5f5'
  const line = dark ? '#262626' : '#e5e5e5'
  const ink = dark ? '#fafafa' : '#171717'
  const muted = dark ? '#a3a3a3' : '#525252'
  const rows = [0, 1, 2, 3].map(i => `
    <rect x="48" y="${820 + i * 168}" width="654" height="136" rx="28" fill="${card}" stroke="${line}" stroke-width="2"/>
    <circle cx="124" cy="${888 + i * 168}" r="36" fill="${['#7f56d9', '#f79009', '#17b26a', '#2e90fa'][i]}"/>
    <rect x="188" y="${858 + i * 168}" width="${260 - i * 30}" height="24" rx="12" fill="${ink}"/>
    <rect x="188" y="${898 + i * 168}" width="${360 - i * 20}" height="20" rx="10" fill="${muted}" opacity=".5"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="750" height="1624" viewBox="0 0 750 1624">
    <rect width="750" height="1624" fill="${bg}"/>
    <rect x="48" y="96" width="300" height="44" rx="22" fill="${ink}"/>
    <rect x="48" y="164" width="460" height="28" rx="14" fill="${muted}" opacity=".5"/>
    <rect x="48" y="240" width="654" height="520" rx="40" fill="#7f56d9"/>
    <path d="M48 620 C240 520 380 700 702 560 V720 a40 40 0 0 1 -40 40 H88 a40 40 0 0 1 -40 -40Z" fill="#9e77ed"/>
    <rect x="96" y="300" width="240" height="32" rx="16" fill="#fff" opacity=".7"/>
    <rect x="96" y="356" width="400" height="64" rx="20" fill="#fff"/>
    ${rows}
  </svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const LIGHT = screen(false)
const DARK = screen(true)
</script>

<script setup lang="ts">
import IPhoneMockup from './IPhoneMockup.vue'
</script>

<template>
  <div class="flex items-center justify-center">
    <IPhoneMockup :image="LIGHT" :image-dark="DARK" class="w-[314px] max-w-full" />
  </div>
</template>
