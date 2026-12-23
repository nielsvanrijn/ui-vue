<script setup lang="ts">
import { nextTick, ref } from 'vue'
import GateInput from './GateInput.vue'
import GateMark from './GateMark.vue'
import { INPUT_LABEL, KIND_LABEL, type ApprovalGate } from './gates'

const props = defineProps<{ gate: ApprovalGate }>()
const emit = defineEmits<{
  approve: []
  reject: []
  edited: [value: string]
}>()

const editing = ref(false)
const draft = ref('')
const contextOpen = ref(false)
const approveBtn = ref<HTMLButtonElement>()
const editBtn = ref<HTMLButtonElement>()
const area = ref<HTMLTextAreaElement>()

function startEdit() {
  draft.value = props.gate.kind === 'file' ? '' : props.gate.input ?? ''
  editing.value = true
  nextTick(() => area.value?.focus())
}

function cancelEdit() {
  editing.value = false
  nextTick(() => editBtn.value?.focus())
}

function submitEdit() {
  const value = draft.value.trim()
  if (!value) return
  editing.value = false
  emit('edited', value)
}

function onAreaKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    submitEdit()
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    cancelEdit()
  }
}

defineExpose({ focusApprove: () => approveBtn.value?.focus({ preventScroll: true }) })
</script>

<template>
  <section class="gate-top flex h-full flex-col rounded-[14px] px-4 py-3.5" :aria-label="gate.action">
    <div class="min-h-0 flex-1 overflow-y-auto">
      <div class="flex items-center gap-2">
        <GateMark :gate="gate" />
        <span class="min-w-0 flex-1 truncate text-[12px] leading-4 text-(--g-dim)">
          <span class="text-(--g-muted)">{{ gate.agent }}</span> · {{ KIND_LABEL[gate.kind] }}<template v-if="gate.at"> · {{ gate.at }}</template>
        </span>
        <span v-if="gate.holds?.length" class="gate-amber inline-flex h-5 shrink-0 items-center gap-1 rounded-[5px] px-[7px] text-[11.5px] leading-4 font-medium">
          <UIcon name="i-lucide-lock" class="size-[11px]" />
          Blocking
        </span>
      </div>

      <h3 class="m-0 mt-2.5 text-[15px] leading-[22px] font-medium text-(--g-hi)">
        {{ gate.action }}
      </h3>
      <p class="m-0 mt-2.5 text-[12.5px] leading-[18px] text-(--g-muted)">
        {{ gate.reason }}
      </p>

      <div v-if="editing" class="mt-2.5">
        <label class="gate-label block" :for="`gate-edit-${gate.id}`">
          {{ gate.kind === 'file' ? 'What should change?' : `Edit ${INPUT_LABEL[gate.kind].toLowerCase()}` }}
        </label>
        <textarea
          :id="`gate-edit-${gate.id}`"
          ref="area"
          v-model="draft"
          rows="4"
          class="gate-well mt-1.5 block w-full resize-none rounded-lg px-2.5 py-2 text-[12px] leading-[18px] text-(--g-text) outline-none placeholder:text-(--g-dim) focus-visible:ring-2 focus-visible:ring-primary/50"
          :class="gate.kind === 'tool' && 'font-mono text-[11.5px]'"
          :placeholder="gate.kind === 'file' ? 'e.g. Keep the old price for existing customers' : ''"
          @keydown="onAreaKey"
        />
      </div>
      <GateInput v-else-if="gate.diff?.length || gate.input" :gate="gate" class="mt-2.5" />

      <div v-if="gate.context?.length || gate.files?.length" class="mt-2.5 flex flex-col items-start">
        <button
          type="button"
          class="-mx-1.5 -mt-0.5 -mb-1 inline-flex cursor-pointer items-center gap-1 rounded-[5px] px-1.5 py-[3px] text-[12px] leading-4 font-medium text-(--g-muted) outline-none transition-colors hover:text-(--g-hi) focus-visible:ring-2 focus-visible:ring-primary/50"
          :aria-expanded="contextOpen"
          @click="contextOpen = !contextOpen"
        >
          Full context
          <UIcon name="i-hugeicons-arrow-down-01" class="gate-chev size-3 text-(--g-faint) transition-transform duration-200" :class="contextOpen && 'rotate-180'" />
        </button>
        <div v-if="contextOpen" class="grid w-full gap-2.5 pt-2.5">
          <div v-if="gate.context?.length">
            <span class="gate-label block">Before this</span>
            <ol class="m-0 mt-1.5 grid list-none gap-0.5 p-0">
              <li v-for="(c, i) in gate.context" :key="i" class="text-[12px] leading-[18px] text-(--g-muted)">
                {{ c }}
              </li>
            </ol>
          </div>
          <div v-if="gate.files?.length">
            <span class="gate-label block">Touches</span>
            <ul class="m-0 mt-1.5 flex list-none flex-wrap gap-1.5 p-0">
              <li v-for="f in gate.files" :key="f" class="rounded-[5px] bg-(--g-chip) px-[7px] py-0.5 font-mono text-[11.5px] leading-4 text-(--g-muted)">
                {{ f }}
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>

    <div class="flex shrink-0 items-center gap-1.5 pt-1">
      <template v-if="editing">
        <button type="button" class="gate-btn ml-auto" @click="cancelEdit">
          Cancel
        </button>
        <button
          type="button"
          class="gate-btn gate-btn-solid"
          aria-keyshortcuts="Meta+Enter Control+Enter"
          :disabled="!draft.trim()"
          @click="submitEdit"
        >
          Approve with changes
        </button>
      </template>
      <template v-else>
        <button ref="editBtn" type="button" class="gate-btn gate-btn-ghost" @click="startEdit">
          <UIcon name="i-lucide-pencil" class="size-3.5 text-(--g-dim)" />
          {{ gate.kind === 'file' ? 'Ask for changes' : 'Edit' }}
        </button>
        <button type="button" class="gate-btn ml-auto" @click="emit('reject')">
          Reject
        </button>
        <button ref="approveBtn" type="button" class="gate-btn gate-btn-solid" @click="emit('approve')">
          Approve
        </button>
      </template>
    </div>
  </section>
</template>
