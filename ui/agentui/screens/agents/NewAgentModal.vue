<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import PixelMark from '../../agents/agent-roadmap/PixelMark.vue'
import { COLORS, MODELS, monoLogo, type NewAgent } from './agents'

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ create: [agent: NewAgent] }>()

const name = ref('')
const role = ref('')
const model = ref(MODELS[0]!.name)
const color = ref(COLORS[0]!)
watch(open, (v) => {
  if (!v) return
  name.value = ''
  role.value = ''
  model.value = MODELS[0]!.name
  color.value = COLORS[0]!
})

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
</script>

<template>
  <UModal v-model:open="open" title="New agent" description="Name it, say what it does and pick its model." :ui="{ content: 'as-vars max-w-[420px]' }">
    <template #body>
      <form class="grid gap-4 text-[13px]" @submit.prevent="submit" @keydown="onKey">
        <div class="flex items-center gap-3">
          <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-elevated ring ring-default" aria-hidden="true">
            <!-- The mark follows the name as it is typed -->
            <PixelMark :id="name.trim().toLowerCase() || 'new'" :color="color" :size="28" />
          </span>
          <UInput v-model="name" placeholder="Name, e.g. Analyst" autofocus class="flex-1" aria-label="Name" />
        </div>
        <UFormField label="What it does">
          <UInput v-model="role" placeholder="Turns raw numbers into a weekly brief" class="w-full" />
        </UFormField>
        <fieldset class="grid gap-1.5">
          <legend class="mb-1.5 text-sm font-medium text-default">
            Model
          </legend>
          <div class="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Model">
            <button
              v-for="m in MODELS"
              :key="m.name"
              type="button"
              role="radio"
              class="flex h-9 items-center gap-2 rounded-lg px-2.5 text-left ring ring-default hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary"
              :class="model === m.name && 'bg-elevated ring-accented'"
              :aria-checked="model === m.name"
              @click="model = m.name"
            >
              <UIcon :name="m.icon" class="size-4 shrink-0" :class="monoLogo(m.icon) && 'dark:invert'" />
              <span class="min-w-0 flex-1 truncate text-highlighted">{{ m.maker }}</span>
              <span class="text-xs text-muted">{{ m.name }}</span>
            </button>
          </div>
        </fieldset>
        <fieldset>
          <legend class="mb-1.5 text-sm font-medium text-default">
            Color
          </legend>
          <div class="flex gap-2" role="radiogroup" aria-label="Color">
            <button
              v-for="c in COLORS"
              :key="c"
              type="button"
              role="radio"
              class="size-6 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              :class="color === c && 'ring-2 ring-offset-2 ring-offset-(--ui-bg)'"
              :style="{ background: c, '--tw-ring-color': c }"
              :aria-checked="color === c"
              :aria-label="c"
              @click="color = c"
            />
          </div>
        </fieldset>
        <div class="flex justify-end gap-2 pt-1">
          <UButton label="Cancel" color="neutral" variant="ghost" @click="open = false" />
          <UButton type="submit" label="Create agent" color="neutral" :disabled="!ready">
            <template #trailing>
              <UKbd value="meta" size="sm" /><UKbd value="enter" size="sm" />
            </template>
          </UButton>
        </div>
      </form>
    </template>
  </UModal>
</template>
