<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import BlurCrossfade from './BlurCrossfade.vue'

const notes = [
  { kind: 'shipped', tag: 'Shipped', text: 'Dark mode is live for everyone.' },
  { kind: 'improved', tag: 'Improved', text: 'Search now looks through comments and attachments too, and results show up while you type – no more waiting for the full page.' },
  { kind: 'fixed', tag: 'Fixed', text: 'Exports keep their column order, even with hidden fields in between.' },
]
const step = ref(0)
const status = ref<'idle' | 'busy' | 'done'>('idle')
let timer: ReturnType<typeof setTimeout> | undefined

function publish() {
  if (status.value !== 'idle') return
  status.value = 'busy'
  timer = setTimeout(() => {
    status.value = 'done'
    timer = setTimeout(() => (status.value = 'idle'), 2100)
  }, 1500)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="bcfd-card mx-auto w-[360px] max-w-full rounded-2xl border p-4 text-[13px]/[18.571px]">
    <div class="flex items-center justify-between gap-3">
      <div class="grid gap-0.5">
        <span class="text-[14px] font-semibold tracking-[-0.01em]">Release 2.4</span>
        <span class="text-[12px] text-[#8f8f8f]">3 changes · draft</span>
      </div>
      <button type="button" class="bcfd-primary h-[30px] rounded-[9px] px-3 text-[12.5px] font-medium" :data-status="status" aria-live="polite" @click="publish">
        <BlurCrossfade :id="status" as="span" morph="both" :duration="380" :blur="6">
          <span class="inline-flex h-[30px] items-center gap-1.5">
            <span v-if="status === 'busy'" class="bcfd-spin" aria-hidden="true" />
            <UIcon v-else-if="status === 'done'" name="i-lucide-check" class="size-3.5" />
            {{ status === 'busy' ? 'Publishing…' : status === 'done' ? 'Published' : 'Publish' }}
          </span>
        </BlurCrossfade>
      </button>
    </div>
    <div class="bcfd-panel mt-3.5 rounded-xl px-3.5 py-3">
      <BlurCrossfade :id="step">
        <div class="grid justify-items-start gap-1.5">
          <span class="bcfd-tag rounded-full px-[7px] py-0.5 text-[11px] font-semibold" :data-kind="notes[step]!.kind">{{ notes[step]!.tag }}</span>
          <p class="bcfd-text m-0 leading-[1.5]">
            {{ notes[step]!.text }}
          </p>
        </div>
      </BlurCrossfade>
    </div>
    <div class="mt-3 flex items-center justify-between">
      <span class="bcfd-dots flex gap-[5px]" aria-hidden="true">
        <i v-for="(n, i) in notes" :key="n.kind" :data-on="i === step || undefined" />
      </span>
      <button type="button" class="bcfd-chip h-[30px] rounded-[9px] px-3 text-[12.5px] font-medium" @click="step = (step + 1) % notes.length">
        Next
      </button>
    </div>
  </div>
</template>

<style>
.bcfd-card { color: #171717; background: #fff; border-color: #e5e5e5; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06); }
.dark .bcfd-card { color: #ededed; background: #232326; border-color: rgba(255, 255, 255, 0.08); }
.bcfd-primary {
  color: #fff;
  background: linear-gradient(#323137, #201e25);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.1);
  cursor: pointer;
}
.dark .bcfd-primary { color: #171717; background: linear-gradient(#f4f4f5, #dcdce0); }
.bcfd-primary[data-status="busy"] { cursor: progress; }
.bcfd-primary[data-status="done"],
.dark .bcfd-primary[data-status="done"] { color: #fff; background: linear-gradient(#1aa774, #0f8a5f); }
.bcfd-primary { transition: background 0.3s; }
.bcfd-spin {
  width: 12px;
  height: 12px;
  border: 1.5px solid color-mix(in srgb, currentColor 30%, transparent);
  border-top-color: currentColor;
  border-radius: 999px;
  animation: bcfd-spin 0.7s linear infinite;
}
@keyframes bcfd-spin { to { transform: rotate(360deg); } }
.bcfd-panel { background: #f7f7f8; }
.dark .bcfd-panel { background: rgba(255, 255, 255, 0.04); }
.bcfd-text { color: #404040; }
.dark .bcfd-text { color: #c8c8cc; }
.bcfd-tag { background: rgba(16, 185, 129, 0.12); color: #0f9f6e; }
.dark .bcfd-tag { color: #34d399; }
.bcfd-tag[data-kind="improved"] { background: rgba(47, 107, 255, 0.1); color: #2f6bff; }
.dark .bcfd-tag[data-kind="improved"] { color: #7aa2ff; }
.bcfd-tag[data-kind="fixed"] { background: rgba(245, 158, 11, 0.14); color: #b86e00; }
.dark .bcfd-tag[data-kind="fixed"] { color: #f5b544; }
.bcfd-dots > i { width: 6px; height: 6px; border-radius: 999px; background: #e0e0e2; transition: width 0.3s, background-color 0.3s; }
.dark .bcfd-dots > i { background: rgba(255, 255, 255, 0.12); }
.bcfd-dots > i[data-on] { width: 16px; background: #171717; }
.dark .bcfd-dots > i[data-on] { background: #ededed; }
.bcfd-chip { background: #fff; box-shadow: 0 0 0 1px #e5e5e5, 0 1px 2px rgba(0, 0, 0, 0.04); cursor: pointer; }
.dark .bcfd-chip { background: #2c2c30; box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08); }
@media (prefers-reduced-motion: reduce) {
  .bcfd-spin { animation-duration: 2.8s; }
}
</style>
