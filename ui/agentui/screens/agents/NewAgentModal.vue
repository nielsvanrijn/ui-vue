<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import PixelMark from '../../agents/_shared/PixelMark.vue'
import { filledPattern } from '../../agents/_shared/pixel-patterns'
import { COLORS, DEFAULT_MODEL, MODELS, modelIcon, monoLogo, type NewAgent } from './agents'

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ create: [agent: NewAgent] }>()

const name = ref('')
const role = ref('')
const model = ref(DEFAULT_MODEL)
const color = ref(COLORS[0]!)
watch(open, (v) => {
  if (!v) return
  name.value = ''
  role.value = ''
  model.value = DEFAULT_MODEL
  color.value = COLORS[0]!
})

const nameEl = ref<HTMLInputElement | null>(null)
function focusName(e: Event) {
  e.preventDefault()
  nameEl.value?.focus()
}

const ready = computed(() => name.value.trim().length > 0)
function submit() {
  if (!ready.value) return
  emit('create', { name: name.value.trim(), role: role.value.trim() || 'New agent', model: model.value, color: color.value })
  open.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    submit()
  }
}
function onArrows(e: KeyboardEvent, ids: readonly string[], current: string, set: (id: string) => void) {
  const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (!d) return
  e.preventDefault()
  set(ids[(ids.indexOf(current) + d + ids.length) % ids.length]!)
  const group = (e.currentTarget as HTMLElement).parentElement
  requestAnimationFrame(() => group?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus())
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="New agent"
    description="Give it a job – then the apps it may use"
    :transition="false"
    :content="{ onOpenAutoFocus: focusName }"
    :ui="{ overlay: 'agn-modal-overlay', content: 'as-vars agn agn-modal max-w-[460px] rounded-2xl ring-0 shadow-none divide-y-0' }"
  >
    <template #content="{ close }">
      <form class="grid text-[13px] text-(--as-text)" @submit.prevent="submit" @keydown="onKey">
        <header class="flex items-start gap-3.5 pt-[18px] pr-3 pb-1 pl-5">
          <span class="agn-tile grid size-9 shrink-0 place-items-center rounded-md" aria-hidden="true">
            <!-- The mark follows the name as it is typed -->
            <PixelMark :cells="filledPattern(name.trim().toLowerCase() || 'new')" :color="color" :size="16" />
          </span>
          <span class="grid min-w-0 flex-1">
            <b class="text-[15px]/[22px] font-medium text-(--as-ink)">New agent</b>
            <small class="text-[12.5px]/[18px] text-(--as-muted)">Give it a job – then the apps it may use</small>
          </span>
          <button type="button" class="agn-ring agn-ghost grid size-7 shrink-0 place-items-center rounded-[7px] text-(--as-muted)" aria-label="Close" @click="close">
            <UIcon name="i-hugeicons-cancel-01" class="size-3.5" />
          </button>
        </header>

        <div class="grid gap-4 px-5 pt-4 pb-5">
          <label class="agn-field">
            <span>Name</span>
            <input ref="nameEl" v-model="name" maxlength="40" placeholder="e.g. Scout" dir="auto" class="agn-input h-9 px-3">
          </label>
          <label class="agn-field">
            <span>What does it do?</span>
            <textarea v-model="role" rows="2" maxlength="120" placeholder="e.g. Finds leads that look like our best customers" dir="auto" class="agn-input h-14 resize-y px-3 py-2" />
          </label>
          <div class="agn-field">
            <span id="agn-new-model">Model</span>
            <div class="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="agn-new-model">
              <button
                v-for="m in MODELS"
                :key="m"
                type="button"
                role="radio"
                class="agn-ring agn-pick flex h-[30px] items-center gap-[5px] rounded-[7px] px-2"
                :aria-checked="model === m"
                :tabindex="model === m ? 0 : -1"
                @click="model = m"
                @keydown="onArrows($event, MODELS, model, id => (model = id))"
              >
                <UIcon :name="modelIcon(m)" class="size-3.5 shrink-0 text-(--as-ink)" :class="monoLogo(modelIcon(m)) && 'agn-mono'" />
                <span>{{ m }}</span>
              </button>
            </div>
          </div>
          <div class="agn-field">
            <span id="agn-new-color">Color</span>
            <div class="flex gap-2" role="radiogroup" aria-labelledby="agn-new-color">
              <button
                v-for="c in COLORS"
                :key="c"
                type="button"
                role="radio"
                class="agn-swatch size-[22px] rounded-full"
                :style="{ '--agn-swatch': c }"
                :aria-checked="color === c"
                :aria-label="c"
                :tabindex="color === c ? 0 : -1"
                @click="color = c"
                @keydown="onArrows($event, COLORS, color, id => (color = id))"
              />
            </div>
          </div>
        </div>

        <footer class="agn-foot flex justify-end gap-2 px-4 py-3">
          <button type="button" class="agn-ring agn-ghost h-8 rounded-lg px-3.5 text-(--as-text)" @click="close">
            Cancel
          </button>
          <button type="submit" class="agn-ring agn-primary h-8 rounded-lg px-3.5 font-medium" :disabled="!ready">
            Create agent
          </button>
        </footer>
      </form>
    </template>
  </UModal>
</template>

<style>
.agn-modal-overlay { background: rgba(0, 0, 0, 0.16); animation: agn-fade 0.18s ease both; }
:where(.dark, [data-theme="dark"]) .agn-modal-overlay { background: rgba(0, 0, 0, 0.4); }
.agn-modal { background: var(--as-card); box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 24px 48px -12px rgba(0, 0, 0, 0.25); animation: agn-in 0.24s cubic-bezier(0.23, 1, 0.32, 1) both; }
.agn-field { display: grid; gap: 6px; }
.agn-field > span:first-child { font-size: 12px; line-height: 16px; font-weight: 500; color: var(--as-muted); }
.agn-input { width: 100%; border-radius: 8px; background: var(--agn-well); color: var(--as-ink); outline: none; transition: background-color 0.14s, box-shadow 0.14s; }
.agn-input::placeholder { color: var(--as-faint); }
.agn-input:focus { background: var(--as-card); box-shadow: inset 0 0 0 1px var(--as-line-strong), 0 1px 2px rgba(0, 0, 0, 0.04); }
.agn-pick { color: var(--as-muted); transition: background-color 0.14s, color 0.14s; }
.agn-pick:hover { color: var(--as-ink); }
.agn-pick[aria-checked="true"] { background: var(--as-chip); color: var(--as-ink); font-weight: 500; }
.agn-swatch { background: var(--agn-swatch); box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08); transition: transform 0.14s, box-shadow 0.14s; }
.agn-swatch:hover { transform: scale(1.08); }
.agn-swatch[aria-checked="true"] { box-shadow: 0 0 0 2px var(--as-card), 0 0 0 3.5px var(--agn-swatch); }
.agn-swatch:focus { outline: none; }
.agn-swatch:focus-visible { outline: 2px solid var(--as-focus); outline-offset: 4px; }
.agn-ghost { transition: background-color 0.14s, color 0.14s; }
.agn-ghost:hover { background: var(--as-hover); color: var(--as-ink); }
.agn-foot { box-shadow: inset 0 0.5px 0 var(--as-line); }
.agn-primary:disabled { opacity: 0.35; cursor: default; }
@keyframes agn-fade { from { opacity: 0; } }
@keyframes agn-in { from { opacity: 0; transform: translateY(8px) scale(0.98); } }
@media (prefers-reduced-motion: reduce) {
  .agn-modal-overlay, .agn-modal { animation: none; }
}
</style>
