<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import Spinner from './Spinner.vue'

const checks = [
  { name: 'Type check', took: '12s', ms: 1100 },
  { name: 'Lint', took: '8s', ms: 800 },
  { name: 'Unit tests', took: '41s', ms: 1300 },
  { name: 'Eval suite', took: '1m 04s', ms: 1100 },
]
const HOLD = 3300

const done = ref(0)
const finished = computed(() => done.value === checks.length)
let timer: ReturnType<typeof setTimeout> | undefined

function step() {
  if (done.value < checks.length) {
    timer = setTimeout(() => { done.value++; step() }, checks[done.value]!.ms)
  }
  else {
    timer = setTimeout(rerun, HOLD)
  }
}
function rerun() {
  clearTimeout(timer)
  done.value = 0
  step()
}

onMounted(step)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="spd flex flex-col items-center gap-5 py-8">
    <section class="spd-card w-[360px] max-w-full rounded-[10px]">
      <header class="spd-head flex h-12 items-center justify-between gap-3 pe-2.5 ps-4">
        <span class="flex items-baseline gap-2 text-[13px]/5">
          <b class="spd-ink font-medium">Checks</b>
          <span class="spd-subtle text-xs/5 tabular-nums">{{ done }}/{{ checks.length }}</span>
        </span>
        <button
          type="button"
          class="spd-btn"
          :aria-disabled="finished ? undefined : 'true'"
          @click="finished && rerun()"
        >
          <span class="spd-icon grid size-4 place-items-center">
            <Spinner v-if="!finished" />
            <svg v-else viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.5-3.55M13 3v2.5h-2.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </span>
          {{ finished ? 'Re-run' : 'Running' }}
        </button>
      </header>
      <ul class="m-0 list-none py-1 ps-0">
        <li v-for="(c, i) in checks" :key="c.name" class="spd-row grid h-10 grid-cols-[16px_1fr_48px] items-center gap-x-2.5 px-4 text-[13px]/5">
          <span class="spd-icon grid size-4 place-items-center">
            <svg v-if="i < done" class="spd-tick" viewBox="0 0 16 16" width="14" height="14" role="img" aria-label="Passed"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
            <Spinner v-else :label="`${c.name} running`" />
          </span>
          <span class="spd-ink truncate">{{ c.name }}</span>
          <span class="spd-faint text-end text-xs/5 tabular-nums">{{ i < done ? c.took : '' }}</span>
        </li>
      </ul>
    </section>

    <div class="spd-subtle flex gap-7">
      <span v-for="s in [12, 14, 16, 20]" :key="s" class="flex w-6 flex-col items-center gap-1.5">
        <span class="grid size-6 place-items-center"><Spinner :size="s" /></span>
        <small class="spd-faint text-[11px]/4 tabular-nums">{{ s }}</small>
      </span>
    </div>
  </div>
</template>

<style>
.spd {
  --spd-ink: rgba(0, 0, 0, 0.88);
  --spd-subtle: rgba(0, 0, 0, 0.45);
  --spd-faint: rgba(0, 0, 0, 0.35);
  --spd-icon: rgba(0, 0, 0, 0.45);
  --spd-surface: #ffffff;
  --spd-line: rgba(0, 0, 0, 0.06);
  --spd-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --spd-btn-bg: #ffffff;
  --spd-btn-shadow: var(--spd-shadow);
  --spd-btn-hover: #fafafa;
}
.dark .spd {
  --spd-ink: rgba(255, 255, 255, 0.9);
  --spd-subtle: rgba(255, 255, 255, 0.46);
  --spd-faint: rgba(255, 255, 255, 0.34);
  --spd-icon: rgba(255, 255, 255, 0.5);
  --spd-surface: rgb(20, 20, 22);
  --spd-line: rgba(255, 255, 255, 0.08);
  --spd-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --spd-btn-bg: rgba(255, 255, 255, 0.06);
  --spd-btn-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.12);
  --spd-btn-hover: rgba(255, 255, 255, 0.1);
}
.spd-ink { color: var(--spd-ink); }
.spd-subtle { color: var(--spd-subtle); }
.spd-faint { color: var(--spd-faint); }
.spd-icon { color: var(--spd-icon); }
.spd-tick { animation: spd-in 240ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
@keyframes spd-in { from { opacity: 0; scale: 0.6; } }
.spd-card { font-size: 13px; line-height: 1.43; background: var(--spd-surface); box-shadow: var(--spd-shadow); }
.spd-head { box-shadow: inset 0 -0.5px 0 var(--spd-line); }
.spd-row + .spd-row { box-shadow: inset 0 0.5px 0 var(--spd-line); }
.spd-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  width: 92px;
  height: 28px;
  padding: 0 10px 0 8px;
  border-radius: 6px;
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  color: var(--spd-ink);
  background: var(--spd-btn-bg);
  box-shadow: var(--spd-btn-shadow);
  cursor: pointer;
}
.spd-btn:not([aria-disabled]):hover { background: var(--spd-btn-hover); }
.spd-btn[aria-disabled] { color: var(--spd-subtle); cursor: default; }
.spd-btn:focus-visible { outline: 2px solid rgba(0, 96, 226, 0.7); outline-offset: 2px; }
</style>
