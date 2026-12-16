<script setup lang="ts">
import { ref } from 'vue'
import ColorPicker from './ColorPicker.vue'

const PRESETS = [
  { value: '#0190fe', label: 'Blue' },
  { value: '#14b3f0', label: 'Cyan' },
  { value: '#13b3a0', label: 'Teal' },
  { value: '#5fc88a', label: 'Green' },
  { value: '#e8b000', label: 'Amber' },
  { value: '#f28a2e', label: 'Orange' },
  { value: '#ee3e9e', label: 'Pink' },
  { value: '#a651f0', label: 'Purple' },
]
// The agent's mark: a 3×3 dot grid
const DOTS = [1, 1, 1, 0, 1, 0, 1, 0, 1]
const color = ref('#a651f0')
</script>

<template>
  <div class="flex min-h-[424px] w-full items-start justify-center">
    <section class="clpd" :style="{ '--clpd-c': color }">
      <div class="clpd__head">
        <span class="clpd__badge" aria-hidden="true">
          <span class="clpd__dots"><i v-for="(on, i) in DOTS" :key="i" :style="{ opacity: on }" /></span>
        </span>
        <span class="clpd__text">
          <span class="clpd__title">Research agent</span>
          <span class="clpd__sub">Its color on runs, mentions and the board</span>
        </span>
        <ColorPicker v-model="color" label="Agent color" :presets="PRESETS" align="end" default-open />
      </div>
      <div class="clpd__foot">
        <span class="clpd__mark" aria-hidden="true">
          <span class="clpd__dots"><i v-for="(on, i) in DOTS" :key="i" :style="{ opacity: on }" /></span>
        </span>
        <span class="clpd__line"><b>Research agent</b> finished “Competitor pricing”</span>
        <span class="clpd__time">2m</span>
      </div>
    </section>
  </div>
</template>

<style>
.clpd {
  --clpd-card: #ffffff;
  --clpd-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --clpd-strong: #000000;
  --clpd-ink: rgba(0, 0, 0, 0.88);
  --clpd-muted: rgba(0, 0, 0, 0.45);
  --clpd-faint: rgba(0, 0, 0, 0.3);
  --clpd-line: rgba(0, 0, 0, 0.06);
  --clpd-wash: 10%;
  width: 100%;
  max-width: 420px;
  overflow: hidden;
  border-radius: 10px;
  background: var(--clpd-card);
  box-shadow: var(--clpd-shadow);
  color: var(--clpd-ink);
  font-size: 13px;
  line-height: 20px;
  -webkit-font-smoothing: antialiased;
}
.dark .clpd {
  --clpd-card: #141416;
  --clpd-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --clpd-strong: #ffffff;
  --clpd-ink: rgba(255, 255, 255, 0.9);
  --clpd-muted: rgba(255, 255, 255, 0.46);
  --clpd-faint: rgba(255, 255, 255, 0.3);
  --clpd-line: rgba(255, 255, 255, 0.08);
  --clpd-wash: 16%;
}
.clpd__head { display: flex; align-items: center; gap: 12px; padding: 14px 14px 14px 16px; }
.clpd__badge { display: grid; flex: none; place-items: center; width: 28px; height: 28px; border-radius: 7px; background: color-mix(in srgb, var(--clpd-c) var(--clpd-wash), transparent); }
.clpd__mark { display: grid; flex: none; place-items: center; width: 16px; height: 16px; }
.clpd__dots { display: grid; grid-template-columns: repeat(3, 3px); gap: 1.5px; }
.clpd__dots i { width: 3px; height: 3px; border-radius: 0.75px; background: var(--clpd-c); }
.clpd__text { display: flex; flex: 1 1 auto; flex-direction: column; min-width: 0; }
.clpd__title { overflow: hidden; color: var(--clpd-strong); font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.clpd__sub { overflow: hidden; color: var(--clpd-muted); font-size: 12px; line-height: 16px; text-overflow: ellipsis; white-space: nowrap; }
.clpd__foot { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 16px; box-shadow: inset 0 0.5px 0 0 var(--clpd-line); color: var(--clpd-muted); font-size: 12px; line-height: 16px; }
.clpd__line { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.clpd__line b { color: var(--clpd-c); font-weight: 500; }
.clpd__time { flex: none; color: var(--clpd-faint); }
</style>
