<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Button from '../../buttons/button/Button.vue'
import AlertDialog from './AlertDialog.vue'
import Dialog from './Dialog.vue'

interface Agent { id: string, name: string, meta: string, instructions: string, color: string, dots: number[], runs: number }

const agents = ref<Agent[]>([
  { id: 'notes', name: 'Release notes writer', meta: 'Every Monday · posts to #eng-updates', instructions: 'Sum up last week\'s merged pull requests in plain words. Group them by area, leave out chores and dependency bumps.', color: 'blue', dots: [1, 1, 1, 0, 1, 0, 1, 1, 1], runs: 14 },
  { id: 'triage', name: 'Inbox triage', meta: 'On every new email · labels and drafts replies', instructions: 'Label every new email by topic and urgency. Draft a reply for questions you can answer from the docs.', color: 'purple', dots: [1, 1, 1, 0, 1, 0, 1, 0, 1], runs: 212 },
])
// Deleted agents keep their row, with an Undo, until the demo reloads
const gone = ref(new Set<string>())
const count = computed(() => agents.value.length - gone.value.size)
const rows = ref<HTMLElement[]>([])

const editing = ref<Agent | null>(agents.value[0]!)
const editOpen = ref(true)
const name = ref(editing.value!.name)
const instructions = ref(editing.value!.instructions)

function edit(agent: Agent) {
  editing.value = agent
  name.value = agent.name
  instructions.value = agent.instructions
  editOpen.value = true
}
function save() {
  const agent = editing.value
  if (agent) {
    agent.name = name.value.trim() || agent.name
    agent.instructions = instructions.value
  }
  editOpen.value = false
}

const deleting = ref<Agent | null>(null)
const deleteOpen = computed({
  get: () => !!deleting.value,
  set: (open: boolean) => { if (!open) deleting.value = null },
})
// Keeps the copy in place while the alert fades out
const target = ref<Agent>(agents.value[0]!)
watch(deleting, (agent) => { if (agent) target.value = agent })
function remove() {
  const agent = deleting.value
  if (!agent) return
  return new Promise<void>(resolve => setTimeout(() => {
    gone.value = new Set(gone.value).add(agent.id)
    resolve()
    // The trash button is gone, so the focus goes to the row's Undo once the dialog has left
    setTimeout(() => rows.value.find(row => row.dataset.id === agent.id)?.querySelector('button')?.focus(), 260)
  }, 800))
}
function undo(agent: Agent) {
  const next = new Set(gone.value)
  next.delete(agent.id)
  gone.value = next
}
</script>

<template>
  <div class="grid min-h-120 place-items-center px-4 py-8">
    <section class="dlgd-frame relative h-105 w-full max-w-140 overflow-hidden rounded-xl">
      <header class="dlgd-top flex h-11 items-center gap-1.5 px-4">
        <span class="dlgd-heading text-[10px]/4 font-medium tracking-[0.5px] uppercase">Agents</span>
        <span class="dlgd-count text-xs">{{ count }}</span>
      </header>
      <ul class="m-0 grid list-none py-1 ps-0">
        <li v-for="agent in agents" :key="agent.id" ref="rows" :data-id="agent.id" class="dlgd-row flex h-15 items-center gap-3 ps-4 pe-3">
          <template v-if="gone.has(agent.id)">
            <span class="dlgd-meta min-w-0 flex-1 truncate text-[13px]/5">{{ agent.name }} was deleted</span>
            <Button size="sm" variant="ghost" @click="undo(agent)">Undo</Button>
          </template>
          <template v-else>
            <span class="dlgd-mark grid size-4 shrink-0 grid-cols-[repeat(3,3px)] content-center justify-center gap-[1.5px]" :data-color="agent.color" aria-hidden="true">
              <i v-for="(on, n) in agent.dots" :key="n" class="size-[3px] rounded-[0.75px]" :class="{ 'opacity-0': !on }" />
            </span>
            <span class="grid min-w-0 flex-1">
              <span class="dlgd-name truncate text-[13px]/5 font-medium">{{ agent.name }}</span>
              <span class="dlgd-meta truncate text-xs">{{ agent.meta }}</span>
            </span>
            <span class="flex items-center gap-1">
              <Button size="sm" variant="secondary" icon="i-hugeicons-pencil-edit-02" @click="edit(agent)">Edit</Button>
              <Button size="sm" variant="ghost" icon="i-hugeicons-delete-02" :aria-label="`Delete ${agent.name}`" @click="deleting = agent" />
            </span>
          </template>
        </li>
      </ul>

      <Dialog v-model:open="editOpen" contained title="Edit agent" description="Changes apply from its next run.">
        <form id="dlgd-form" class="grid gap-3.5" @submit.prevent="save">
          <label class="dlgd-field grid gap-1.5 text-xs font-medium">
            <span>Name</span>
            <input v-model="name" class="dlgd-input" autocomplete="off">
          </label>
          <label class="dlgd-field grid gap-1.5 text-xs font-medium">
            <span>Instructions</span>
            <textarea v-model="instructions" class="dlgd-input h-23 resize-none" />
          </label>
        </form>
        <template #footer="{ close }">
          <Button variant="secondary" @click="close">Cancel</Button>
          <Button type="submit" form="dlgd-form">Save</Button>
        </template>
      </Dialog>

      <AlertDialog
        v-model:open="deleteOpen"
        danger
        :title="`Delete ${target.name}?`"
        :description="`It stops running, and its ${target.runs} past runs are deleted with it. This can't be undone.`"
        cancel-label="Keep it"
        confirm-label="Delete agent"
        :on-confirm="remove"
      />
    </section>
  </div>
</template>

<style>
.dlgd-frame {
  --dlgd-bg: #ffffff;
  --dlgd-ink: rgba(0, 0, 0, 0.88);
  --dlgd-strong: #000000;
  --dlgd-text: rgba(0, 0, 0, 0.61);
  --dlgd-muted: rgba(0, 0, 0, 0.45);
  --dlgd-line: rgba(0, 0, 0, 0.06);
  --dlgd-row-line: rgba(0, 0, 0, 0.05);
  --dlgd-input: #ffffff;
  --dlgd-input-edge: 0 0 0 0.5px rgba(0, 0, 0, 0.12), 0 1px 2px 0 rgba(0, 0, 0, 0.04);
  --dlgd-blue: rgba(0, 96, 226, 0.78);
  --dlgd-purple: #a651f0;
  background: var(--dlgd-bg);
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  color: var(--dlgd-ink);
  font-size: 13px;
  line-height: 20px;
}
.dark .dlgd-frame {
  --dlgd-bg: #141416;
  --dlgd-ink: rgba(255, 255, 255, 0.9);
  --dlgd-strong: #ffffff;
  --dlgd-text: rgba(255, 255, 255, 0.62);
  --dlgd-muted: rgba(255, 255, 255, 0.46);
  --dlgd-line: rgba(255, 255, 255, 0.08);
  --dlgd-row-line: rgba(255, 255, 255, 0.06);
  --dlgd-input: #232326;
  --dlgd-input-edge: 0 0 0 0.5px rgba(255, 255, 255, 0.14);
  --dlgd-blue: rgba(77, 141, 255, 0.85);
  --dlgd-purple: #b97cf5;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.dlgd-top { box-shadow: inset 0 -0.5px 0 0 var(--dlgd-line); }
.dlgd-heading, .dlgd-field { color: var(--dlgd-text); }
.dlgd-count, .dlgd-meta { color: var(--dlgd-muted); }
.dlgd-name { color: var(--dlgd-strong); }
.dlgd-row { box-shadow: inset 0 -0.5px 0 0 var(--dlgd-row-line); }
.dlgd-mark i { background: var(--dlgd-blue); }
.dlgd-mark[data-color="purple"] i { background: var(--dlgd-purple); }
.dlgd-input {
  display: block;
  width: 100%;
  min-height: 32px;
  margin: 0;
  padding: 6px 10px;
  border: 0;
  border-radius: 8px;
  background: var(--dlgd-input);
  box-shadow: var(--dlgd-input-edge);
  color: var(--dlgd-ink);
  font: inherit;
  font-size: 13px;
  font-weight: 400;
  line-height: 20px;
  outline: none;
  transition: box-shadow 140ms ease;
}
.dlgd-input:focus-visible { box-shadow: 0 0 0 1px rgba(0, 96, 226, 0.7); }
</style>
