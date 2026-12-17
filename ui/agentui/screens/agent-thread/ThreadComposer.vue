<script lang="ts">
import type { ApprovalMode, ChatModel } from '../../chat/chat-composer/ChatComposer.vue'

const MODES: Record<ApprovalMode, { label: string, desc: string, icon: string }> = {
  ask: { label: 'Request approval', desc: 'Always ask before editing outside files or using the internet', icon: 'i-lucide-hand' },
  auto: { label: 'Approve for me', desc: 'Only ask for potentially unsafe actions', icon: 'i-lucide-circle-check' },
  full: { label: 'Full access', desc: 'Unrestricted access to the internet and all files', icon: 'i-lucide-shield-alert' },
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'

// The thread's composer: the Chat Composer's card without a model picker (unless `models` is given),
// a plus that attaches files and a mic that hands dictation to the screen
const props = defineProps<{
  placeholder: string
  models?: ChatModel[]
}>()

const emit = defineEmits<{
  send: []
  escape: []
  mic: []
  files: [files: File[]]
}>()

const text = defineModel<string>({ default: '' })
const uid = useId()
const field = useTemplateRef<HTMLTextAreaElement>('field')
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
const canSend = computed(() => text.value.trim().length > 0)

function grow() {
  const el = field.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 200)}px`
}
watch(text, () => nextTick(grow))

function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    if (canSend.value) emit('send')
  }
  else if (e.key === 'Escape') {
    emit('escape')
  }
}
function focusField(e: MouseEvent) {
  if ((e.target as HTMLElement).closest('button, textarea, input, [role="listbox"]')) return
  field.value?.focus()
}
function pick(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files?.length) emit('files', [...input.files])
  input.value = ''
}

// Approval and model: small inline menus that open upwards
const mode = ref<ApprovalMode>('ask')
const model = ref(props.models?.[0]?.id ?? '')
const currentModel = computed(() => props.models?.find(m => m.id === model.value) ?? props.models?.[0])
const menu = ref<'approval' | 'model' | null>(null)
const menuEl = useTemplateRef<HTMLElement>('menuEl')
const menuRows = computed(() => (menu.value === 'model'
  ? (props.models ?? []).map(m => ({ id: m.id, label: m.name, desc: m.description, on: m.id === model.value }))
  : (Object.keys(MODES) as ApprovalMode[]).map(k => ({ id: k, label: MODES[k].label, desc: MODES[k].desc, on: k === mode.value }))))
function openMenu(name: 'approval' | 'model') {
  menu.value = menu.value === name ? null : name
  if (menu.value) nextTick(() => menuEl.value?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus())
}
function choose(id: string) {
  if (menu.value === 'model') model.value = id
  else mode.value = id as ApprovalMode
  menu.value = null
}
function onMenuKey(e: KeyboardEvent) {
  const items = [...(menuEl.value?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])]
  const i = items.indexOf(document.activeElement as HTMLElement)
  if (e.key === 'ArrowDown') items[(i + 1) % items.length]?.focus()
  else if (e.key === 'ArrowUp') items[(i - 1 + items.length) % items.length]?.focus()
  else if (e.key === 'Escape') {
    menu.value = null
    e.stopPropagation()
  }
  else return
  e.preventDefault()
}
const root = useTemplateRef<HTMLElement>('root')
function onDown(e: PointerEvent) {
  if (menu.value && !root.value?.contains(e.target as Node)) menu.value = null
}
onMounted(() => document.addEventListener('pointerdown', onDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDown))

defineExpose({ focus: () => field.value?.focus(), model })
</script>

<template>
  <section ref="root" class="ath-composer" aria-label="Message composer" @mousedown="focusField">
    <div class="px-1">
      <textarea
        ref="field"
        v-model="text"
        rows="2"
        class="ath-field"
        :placeholder="placeholder"
        aria-label="Message"
        aria-keyshortcuts="/"
        dir="auto"
        @keydown="onKey"
      />
    </div>
    <div class="ath-ctools">
      <div class="flex items-center gap-1">
        <button type="button" class="ath-cbtn size-7 justify-center" aria-label="Attach files" @click="fileInput?.click()">
          <UIcon name="i-lucide-plus" class="size-4" />
        </button>
        <input ref="fileInput" type="file" multiple class="hidden" tabindex="-1" aria-hidden="true" @change="pick">
        <button
          type="button"
          class="ath-cbtn ath-clabel gap-1.5 pr-2.5 pl-2"
          :aria-label="`Approval: ${MODES[mode].label}`"
          aria-haspopup="listbox"
          :aria-expanded="menu === 'approval'"
          :aria-controls="`${uid}-menu`"
          @click="openMenu('approval')"
        >
          <UIcon :name="MODES[mode].icon" class="size-4 shrink-0" />
          <span class="truncate max-[560px]:hidden">{{ MODES[mode].label }}</span>
        </button>
      </div>
      <div class="flex items-center gap-1">
        <button
          v-if="models?.length"
          type="button"
          class="ath-cbtn ath-clabel gap-1 pr-1.5 pl-2"
          :aria-label="`Model: ${currentModel?.name}`"
          aria-haspopup="listbox"
          :aria-expanded="menu === 'model'"
          @click="openMenu('model')"
        >
          <span class="truncate">{{ currentModel?.name }}</span>
          <UIcon name="i-hugeicons-arrow-down-01" class="size-3.5" />
        </button>
        <button type="button" class="ath-cbtn size-7 justify-center" aria-label="Voice input" @click="emit('mic')">
          <UIcon name="i-hugeicons-mic-01" class="size-4" />
        </button>
        <button type="button" class="ath-csend" :data-ready="canSend || undefined" aria-label="Send message" :aria-disabled="!canSend || undefined" aria-keyshortcuts="Enter" @click="canSend && emit('send')">
          <UIcon name="i-hugeicons-arrow-up-02" class="size-4" />
        </button>
      </div>
    </div>
    <div v-if="menu" :id="`${uid}-menu`" ref="menuEl" class="ath-cmenu" :class="menu === 'model' ? 'right-2' : 'left-9'" role="listbox" :aria-label="menu === 'model' ? 'Model' : 'Approval'" @keydown="onMenuKey">
      <button
        v-for="r in menuRows"
        :key="r.id"
        type="button"
        role="option"
        class="ath-cmenu-row"
        :aria-selected="r.on"
        @click="choose(r.id)"
      >
        <span class="min-w-0 flex-1">
          <span class="block truncate">{{ r.label }}</span>
          <span v-if="r.desc" class="block text-xs text-(--as-faint)">{{ r.desc }}</span>
        </span>
        <UIcon v-if="r.on" name="i-hugeicons-tick-02" class="mt-0.5 size-4 shrink-0" />
      </button>
    </div>
  </section>
</template>

<style>
.ath-composer {
  position: relative;
  padding: 14px 10px 10px;
  border-radius: 16px;
  background: var(--ath-composer);
  box-shadow: var(--as-shadow-card);
  color: var(--as-text);
  font-size: 13px;
  line-height: 20px;
  transition: box-shadow 160ms;
}
.ath-composer:focus-within {
  box-shadow: 0 0 0 0.5px var(--as-edge-active), 0 1px 2px rgba(0, 0, 0, 0.08);
}
.ath-field {
  display: block;
  width: 100%;
  min-height: 40px;
  max-height: 200px;
  resize: none;
  background: transparent;
  color: var(--as-strong);
  caret-color: var(--as-accent);
  outline: none;
}
.ath-field:focus-visible { outline: none; box-shadow: none; }
.ath-field::placeholder { color: var(--as-faint); }
.ath-ctools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 14px;
}
.ath-cbtn {
  display: inline-flex;
  align-items: center;
  height: 28px;
  border-radius: 8px;
  color: var(--as-muted);
  transition: background-color 160ms, color 160ms;
}
.ath-cbtn:hover,
.ath-cbtn[aria-expanded="true"] {
  background: var(--as-hover);
  color: var(--as-ink);
}
.ath-clabel { min-width: 0; }
.ath-csend {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  margin-left: 2px;
  border-radius: 8px;
  background: var(--as-chip);
  color: var(--as-faint);
  cursor: default;
  transition: background-color 200ms, color 200ms;
}
.ath-csend[data-ready] {
  background: var(--as-strong);
  color: var(--as-main);
  cursor: pointer;
}
.ath-cmenu {
  position: absolute;
  bottom: 44px;
  z-index: 10;
  width: 272px;
  padding: 4px;
  border-radius: 12px;
  background: var(--ath-composer);
  box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 12px 32px rgba(0, 0, 0, 0.18);
}
.ath-cmenu-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  padding: 6px 8px;
  border-radius: 6px;
  color: var(--as-ink);
  text-align: start;
}
.ath-cmenu-row:hover,
.ath-cmenu-row:focus-visible {
  background: var(--as-select);
  outline: none;
}
</style>
