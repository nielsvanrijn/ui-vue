<script setup lang="ts">
import LasersStatusBoardA, { type PingService } from './LasersStatusBoardA.vue'

const services: PingService[] = [
  { id: 'api', name: 'API', detail: 'Frankfurt', icon: 'i-lucide-braces', history: [41, 38, 44, 52, 40, 39, 61, 43, 40, 38, 42, 45, 41, 39] },
  { id: 'auth', name: 'Sign-in', detail: 'Frankfurt', icon: 'i-lucide-key-round', history: [66, 71, 64, 90, 72, 68, 65, 70, 74, 66, 69, 88, 71, 67] },
  { id: 'db', name: 'Database', detail: 'Frankfurt', icon: 'i-lucide-database', history: [12, 14, 11, 12, 18, 13, 12, 11, 15, 12, 13, 12, 14, 12] },
  { id: 'files', name: 'File storage', detail: 'Stockholm', icon: 'i-lucide-hard-drive', history: [88, 94, 91, 120, 96, 90, 93, 97, 89, 102, 95, 92, 90, 94] },
  { id: 'search', name: 'Search', detail: 'Dublin', icon: 'i-lucide-search', history: [120, 140, 132, 180, 210, 340, 420, 380, 460, 510, 480, 530, 495, 560] },
  { id: 'mail', name: 'Mail relay', detail: 'Dublin', icon: 'i-lucide-mail', history: [150, 142, 160, 155, 149, 171, 158, 150, 146, 152, 149, 163, 155, 148] },
]
const usual: Record<string, number> = { api: 40, auth: 68, db: 12, files: 94, search: 560 }

const check = ({ id }: PingService) => new Promise<number>((resolve, reject) => {
  const base = usual[id]
  if (!base) return setTimeout(() => reject(new Error('Timed out')), 1400)
  const ms = base * (0.85 + Math.random() * 0.4)
  setTimeout(() => resolve(ms), ms)
})
</script>

<template>
  <div class="stage-bleed lpa-sky grid min-h-(--stage-h-p) place-items-center px-4 py-12 min-[641px]:min-h-(--stage-h) min-[641px]:px-10">
    <LasersStatusBoardA title="Northwind services" :services="services" :check="check" class="max-w-2xl" />
  </div>
</template>

<style>
.lpa-sky {
  background:
    radial-gradient(55% 60% at 18% 20%, rgb(80 190 170 / 0.3), transparent 70%),
    radial-gradient(55% 65% at 85% 85%, rgb(96 146 226 / 0.32), transparent 70%);
}
.dark .lpa-sky {
  background:
    radial-gradient(55% 60% at 20% 22%, rgb(48 116 112 / 0.26), transparent 70%),
    radial-gradient(55% 65% at 84% 84%, rgb(64 92 150 / 0.24), transparent 70%),
    #0c0c0f;
}
</style>
