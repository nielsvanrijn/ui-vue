<script lang="ts">
const WAYS = [
  { id: 'describe', label: 'Describe it', text: 'Say what it should do – the agent drafts it', icon: 'i-hugeicons-ai-magic' },
  { id: 'write', label: 'Write it yourself', text: 'Name, use and steps by hand', icon: 'i-hugeicons-pencil-edit-02' },
  { id: 'upload', label: 'Upload a file', text: 'A SKILL.md with its instructions', icon: 'i-hugeicons-upload-01' },
  { id: 'browse', label: 'Browse skills', text: 'Pick one others already use', icon: 'i-hugeicons-store-01' },
] as const
type Way = typeof WAYS[number]['id']

/** Name and description from a SKILL.md's front matter, the body's list items as steps */
function parseSkillFile(text: string) {
  const front = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? ''
  const field = (k: string) => new RegExp(`^${k}:\\s*(.+)$`, 'm').exec(front)?.[1]?.trim().replace(/^["']|["']$/g, '')
  const steps = [...text.matchAll(/^\s*(?:\d+\.|[-*])\s+(.+)$/gm)].map(m => m[1]!.trim()).slice(0, 8)
  return { name: field('name') ?? '', description: field('description') ?? '', steps }
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import PixelMark from '../../agents/agent-roadmap/PixelMark.vue'
import type { Skill } from './skills'

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ create: [skill: Skill], browse: [] }>()

const way = ref<Way>('describe')
const brief = ref('')
const drafting = ref(false)
const name = ref('')
const description = ref('')
const steps = ref('')
const fileName = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))

watch(open, (v) => {
  if (!v) return
  way.value = 'describe'
  brief.value = name.value = description.value = steps.value = fileName.value = ''
  drafting.value = false
})

// A stand-in for the agent drafting from the description
function draft() {
  const b = brief.value.trim()
  if (!b || drafting.value) return
  drafting.value = true
  clearTimeout(timer)
  timer = setTimeout(() => {
    const words = b.replace(/[.?!]+$/, '').split(/\s+/)
    name.value = words.slice(0, 3).join(' ').replace(/^\w/, c => c.toUpperCase())
    description.value = b.replace(/^\w/, c => c.toUpperCase())
    steps.value = ['Reads what you give it', `Does the work: ${b.toLowerCase()}`, 'Shows you the result before it sends anything'].join('\n')
    drafting.value = false
  }, 1400)
}

async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  fileName.value = file.name
  const parsed = parseSkillFile(await file.text())
  name.value = parsed.name || file.name.replace(/\.md$/i, '')
  description.value = parsed.description
  steps.value = parsed.steps.join('\n')
}

const ready = computed(() => way.value !== 'browse' && !drafting.value && name.value.trim().length > 0)
function submit() {
  if (!ready.value) return
  const id = `${name.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`
  emit('create', {
    id,
    name: name.value.trim(),
    description: description.value.trim() || 'Your own skill',
    category: 'Writing',
    icon: 'i-hugeicons-ai-magic',
    tone: 'blue',
    source: 'yours',
    version: '0.1',
    installed: true,
    enabled: true,
    uses: 0,
    steps: steps.value.split('\n').map(s => s.trim()).filter(Boolean),
  })
  open.value = false
}
function pick(id: Way) {
  if (id === 'browse') {
    open.value = false
    emit('browse')
    return
  }
  way.value = id
}
const nav = ref<HTMLElement | null>(null)
function onNavKey(e: KeyboardEvent) {
  const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
  if (!d) return
  e.preventDefault()
  const i = WAYS.findIndex(w => w.id === way.value)
  way.value = WAYS[(i + d + WAYS.length) % WAYS.length]!.id
  nextTick(() => nav.value?.querySelector<HTMLElement>('[tabindex="0"]')?.focus())
}
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey)) return
  e.preventDefault()
  if (way.value === 'describe' && !name.value) draft()
  else submit()
}
</script>

<template>
  <UModal v-model:open="open" title="New skill" description="Teach your agent something new." :ui="{
      content: 'as-vars max-w-[600px] data-[state=open]:animate-[agk-modal-in_240ms_cubic-bezier(0.23,1,0.32,1)] data-[state=closed]:animate-none',
      overlay: 'data-[state=open]:animate-[agk-modal-fade_180ms_ease] data-[state=closed]:animate-none',
    }">
    <template #body>
      <div class="grid grid-cols-[180px_1fr] gap-4 text-[13px]" @keydown="onKey">
        <div ref="nav" class="grid content-start gap-0.5" role="radiogroup" aria-label="How" @keydown="onNavKey">
          <button
            v-for="w in WAYS"
            :key="w.id"
            type="button"
            role="radio"
            class="flex items-start gap-2 rounded-lg px-2 py-1.5 text-left focus-visible:outline-2 focus-visible:outline-primary"
            :class="way === w.id ? 'bg-elevated text-highlighted' : 'text-muted hover:text-highlighted'"
            :aria-checked="way === w.id"
            :tabindex="way === w.id ? 0 : -1"
            @click="pick(w.id)"
          >
            <UIcon :name="w.icon" class="mt-0.5 size-4 shrink-0" />
            <span class="grid">
              <span class="font-medium">{{ w.label }}</span>
              <span class="text-xs text-dimmed">{{ w.text }}</span>
            </span>
          </button>
        </div>

        <form :key="way" class="agk-swap grid content-start gap-3" @submit.prevent="submit">
          <template v-if="way === 'describe'">
            <UTextarea v-model="brief" :rows="3" autoresize placeholder="Turn every customer call into a short summary with next steps" aria-label="What should it do?" class="w-full" autofocus />
            <div class="flex items-center gap-2">
              <UButton label="Draft it" color="neutral" variant="outline" size="sm" :disabled="!brief.trim() || drafting" @click="draft" />
              <span v-if="drafting" class="flex items-center gap-1.5 text-xs text-muted" role="status">
                <PixelMark id="drafting" color="#4fb0fe" twinkle :size="14" />Writing the skill…
              </span>
            </div>
          </template>
          <p v-if="way === 'upload'" class="flex items-center gap-2">
            <label class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 ring ring-default hover:bg-elevated focus-within:outline-2 focus-within:outline-primary">
              <UIcon name="i-hugeicons-upload-01" class="size-4" />Choose SKILL.md
              <input type="file" accept=".md,text/markdown" class="sr-only" @change="onFile">
            </label>
            <span class="truncate text-xs text-muted">{{ fileName || 'No file yet' }}</span>
          </p>
          <template v-if="way === 'write' || name">
            <UFormField label="Name">
              <UInput v-model="name" placeholder="Call summary" class="w-full" />
            </UFormField>
            <UFormField label="What it's for">
              <UInput v-model="description" placeholder="Short summary of a call with next steps" class="w-full" />
            </UFormField>
            <UFormField label="Steps" hint="One per line">
              <UTextarea v-model="steps" :rows="3" autoresize class="w-full" />
            </UFormField>
          </template>
          <div class="flex justify-end gap-2 pt-1">
            <UButton label="Cancel" color="neutral" variant="ghost" @click="open = false" />
            <UButton type="submit" label="Create skill" color="neutral" :disabled="!ready" />
          </div>
        </form>
      </div>
    </template>
  </UModal>
</template>

<style>
.agk-swap { animation: agk-swap 220ms cubic-bezier(0.23, 1, 0.32, 1); }
@keyframes agk-modal-in { from { opacity: 0; transform: translateY(8px) scale(0.98); } }
@keyframes agk-modal-fade { from { opacity: 0; } }
@keyframes agk-swap { from { opacity: 0; transform: translateY(3px); } }
@media (prefers-reduced-motion: reduce) {
  .agk-swap { animation: none; }
}
</style>
