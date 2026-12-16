<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Popover from './Popover.vue'

type Plan = 'daily' | 'weekdays' | 'weekly'
const PLANS: { value: Plan, label: string, meta: string, icon: string }[] = [
  { value: 'daily', label: 'Every day', meta: 'At 9:00', icon: 'i-lucide-sun-dim' },
  { value: 'weekdays', label: 'Weekdays', meta: 'Monday to Friday, 9:00', icon: 'i-lucide-briefcase-business' },
  { value: 'weekly', label: 'Every Monday', meta: 'Covers the week before', icon: 'i-lucide-calendar-1' },
]

const plan = ref<Plan>('weekly')
const draft = ref<Plan>('weekly')
// Open from the start, as on the original page
const open = ref(true)
const info = ref(false)
const label = computed(() => PLANS.find(p => p.value === plan.value)!.label)
// The original draws its icons with a 1.5 stroke
const thin = (svg: string) => svg.replace(/stroke-width="2"/g, 'stroke-width="1.5"')
const info16 = (svg: string) => svg.replace(/stroke-width="2"/g, 'stroke-width="1.6"')

// Every opening starts from what is saved
watch(open, o => o && (draft.value = plan.value))
function save() {
  plan.value = draft.value
  open.value = false
}
</script>

<template>
  <div class="grid w-full place-content-center px-6 pt-10 pb-64" style="grid-template-columns: minmax(0, 420px)">
    <section class="popd" aria-label="Weekly digest">
      <div class="popd__row">
        <span class="popd__text">
          <span class="popd__name">Weekly digest</span>
          <span class="popd__meta">Sums up merged pull requests and posts them to #eng-updates</span>
        </span>
        <span class="popd__anchor">
          <button type="button" class="popd__button" aria-haspopup="dialog" :aria-expanded="open" @click="open = !open">
            <UIcon name="i-lucide-calendar-days" mode="svg" :customize="thin" class="size-4" />
            {{ label }}
          </button>
          <Popover
            v-model:open="open"
            align="end"
            :width="280"
            title="Schedule"
            description="The digest runs on its own and posts when it's done."
          >
            <form class="popd__form" @submit.prevent="save">
              <div class="popd__options" role="radiogroup" aria-label="How often">
                <label v-for="p in PLANS" :key="p.value" class="popd__option" :data-checked="draft === p.value || undefined">
                  <input v-model="draft" type="radio" name="popd-plan" :value="p.value">
                  <UIcon :name="p.icon" mode="svg" :customize="thin" class="popd__icon size-4" />
                  <span class="popd__text">
                    <span>{{ p.label }}</span>
                    <span class="popd__meta">{{ p.meta }}</span>
                  </span>
                </label>
              </div>
              <div class="popd__actions">
                <button type="button" class="popd__button" @click="open = false">
                  Cancel
                </button>
                <button type="submit" class="popd__button popd__button--primary">
                  Save
                </button>
              </div>
            </form>
          </Popover>
        </span>
      </div>
      <div class="popd__foot">
        <span>About 40 credits a run</span>
        <span class="popd__anchor">
          <button type="button" class="popd__info" aria-label="How credits are counted" aria-haspopup="dialog" :aria-expanded="info" @click="info = !info">
            <UIcon name="i-lucide-info" mode="svg" :customize="info16" class="size-3.5" />
          </button>
          <Popover v-model:open="info" side="top" align="center" :width="240" class="popd__tip" aria-label="How credits are counted">
            A run costs what its model reads and writes. Longer weeks with more pull requests cost a little more.
          </Popover>
        </span>
      </div>
    </section>
  </div>
</template>

<style>
.popd {
  --popd-card: #ffffff;
  --popd-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --popd-strong: #000000;
  --popd-ink: rgba(0, 0, 0, 0.88);
  --popd-muted: rgba(0, 0, 0, 0.45);
  --popd-line: rgba(0, 0, 0, 0.06);
  border-radius: 10px;
  background: var(--popd-card);
  box-shadow: var(--popd-shadow);
  color: var(--popd-ink);
  font-size: 13px;
  line-height: 20px;
  -webkit-font-smoothing: antialiased;
}
.popd, .popc:has(.popd__form), .popd__tip {
  --popd-button: #ffffff;
  --popd-edge: rgba(0, 0, 0, 0.08);
  --popd-button-ink: #000000;
  --popd-lift: 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --popd-primary: rgba(0, 0, 0, 0.88);
  --popd-on-primary: #fcfcfc;
  --popd-wash: rgba(0, 0, 0, 0.043);
  --popd-icon: rgba(0, 0, 0, 0.447);
  --popd-icon-muted: rgba(0, 0, 0, 0.45);
  --popd-faint: rgba(0, 0, 0, 0.4);
  --popd-text: rgba(0, 0, 0, 0.61);
  --popd-focus: rgba(0, 96, 226, 0.7);
}
.dark .popd {
  --popd-card: #141416;
  --popd-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --popd-strong: #ffffff;
  --popd-ink: rgba(255, 255, 255, 0.9);
  --popd-muted: rgba(255, 255, 255, 0.46);
  --popd-line: rgba(255, 255, 255, 0.08);
}
.dark :is(.popd, .popc:has(.popd__form), .popd__tip) {
  --popd-button: #1f1f22;
  --popd-button-ink: rgba(255, 255, 255, 0.9);
  --popd-edge: rgba(255, 255, 255, 0.14);
  --popd-lift: 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --popd-primary: #f4f4f5;
  --popd-on-primary: #111113;
  --popd-wash: rgba(255, 255, 255, 0.07);
  --popd-icon: rgba(255, 255, 255, 0.46);
  --popd-icon-muted: rgba(255, 255, 255, 0.46);
  --popd-faint: rgba(255, 255, 255, 0.46);
  --popd-text: rgba(255, 255, 255, 0.62);
  --popd-focus: rgba(77, 141, 255, 0.8);
}
.popd__row { display: flex; align-items: center; gap: 16px; padding: 14px 14px 14px 16px; }
.popd__text { display: grid; flex: 1 1 0%; min-width: 0; }
.popd__name { font-weight: 500; color: var(--popd-strong); }
.popd__meta { font-size: 12px; line-height: 16px; color: var(--popd-muted); }
.popd__anchor { display: inline-flex; flex: none; }
.popd__button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  margin: 0;
  padding: 0 10px;
  border: 0;
  border-radius: 6px;
  background: var(--popd-button);
  box-shadow: 0 0 0 0.5px var(--popd-edge), var(--popd-lift);
  font: inherit;
  font-weight: 500;
  color: var(--popd-button-ink);
  white-space: nowrap;
  cursor: pointer;
  transition: box-shadow 140ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
}
.popd__button .iconify { color: var(--popd-icon); }
.popd__row > .popd__anchor > .popd__button { padding: 0 10px 0 8px; }
/* The open trigger keeps the light ring in dark mode too, as on the original */
.popd__button:hover, .popd__button[aria-expanded="true"] { box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.14), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 1px 2px 0 rgba(0, 0, 0, 0.06); }
.popd__button:active { transform: scale(0.97); }
.popd__button--primary { background: var(--popd-primary); box-shadow: none; color: var(--popd-on-primary); }
.popd__button--primary:hover { box-shadow: none; opacity: 0.9; }
.popd__button:focus-visible, .popd__info:focus-visible, .popd__option:has(input:focus-visible) { outline: 2px solid var(--popd-focus); outline-offset: 2px; }
.popd__foot { display: flex; align-items: center; gap: 4px; height: 36px; padding: 0 16px; box-shadow: inset 0 0.5px 0 var(--popd-line); font-size: 12px; color: var(--popd-muted); }
.popd__info { display: grid; place-items: center; width: 20px; height: 20px; margin: 0; padding: 0; border: 0; border-radius: 50%; background: none; color: var(--popd-faint); cursor: pointer; transition: color 140ms ease; }
.popd__info:hover, .popd__info[aria-expanded="true"] { color: var(--popd-ink); }
/* In dark mode the original keeps the icon muted while its tip is open */
.dark .popd__info:is(:hover, [aria-expanded="true"]) { color: var(--popd-faint); }

.popd__form { display: grid; gap: 14px; }
.popd__options { display: grid; gap: 2px; margin: 0 -6px; }
.popd__option { position: relative; display: flex; align-items: center; gap: 10px; padding: 6px; border-radius: 8px; cursor: pointer; transition: background-color 120ms ease; }
.popd__option input { position: absolute; margin: 0; opacity: 0; pointer-events: none; }
.popd__option:hover, .popd__option[data-checked] { background: var(--popd-wash); }
.popd__option .popd__icon { flex: none; color: var(--popd-icon-muted); }
.popd__option .popd__text { color: var(--popc-ink); }
.popd__option .popd__meta { color: var(--popc-muted); }
.popd__option[data-checked]::after { content: ""; flex: none; width: 6px; height: 6px; margin-right: 4px; border-radius: 50%; background: var(--popc-ink); }
.popd__actions { display: flex; justify-content: flex-end; gap: 8px; }
.popc.popd__tip { padding: 10px 12px; font-size: 12px; line-height: 17px; color: var(--popd-text); }
</style>
