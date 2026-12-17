<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { PROJECT_ICON, type ShellChat, type ShellNavItem } from '../app-shell/shell'

// The chat sidebar of the AI Chat screens, for the shell's `sidebar` slot: menu, Pinned, Projects as
// folders holding their chats, and loose Chats. Rows get an options menu and a pin on hover.
const props = withDefaults(defineProps<{
  nav: ShellNavItem[]
  projects?: string[]
  chats?: ShellChat[]
  active?: string
  /** The shell's icon rail */
  collapsed?: boolean
  /** Folders open at the start */
  openFolders?: string[]
  /** Hide the menu, e.g. when it lives elsewhere */
  hideNav?: boolean
}>(), {
  projects: () => [],
  chats: () => [],
  openFolders: () => [],
})

const emit = defineEmits<{
  navigate: [label: string]
  openChat: [chat: ShellChat]
}>()

const list = ref<ShellChat[]>([])
watch(() => props.chats, (v) => {
  list.value = v.map(c => ({ ...c }))
}, { immediate: true })

const open = ref(new Set(props.openFolders))
function toggle(name: string) {
  const s = new Set(open.value)
  if (s.has(name)) s.delete(name)
  else s.add(name)
  open.value = s
}

const inFolder = (p: string) => list.value.filter(c => c.project === p && !c.pinned)
const pinned = computed(() => list.value.filter(c => c.pinned))
const loose = computed(() => list.value.filter(c => !c.pinned && (!c.project || !props.projects.includes(c.project))))
const isActive = (c: ShellChat) => props.active === c.id || props.active === c.title

function pin(c: ShellChat) {
  c.pinned = !c.pinned
}
function remove(c: ShellChat) {
  list.value = list.value.filter(x => x !== c)
}
function menu(c: ShellChat) {
  return [[
    { label: c.pinned ? 'Unpin' : 'Pin', icon: c.pinned ? 'i-hugeicons-pin-off' : 'i-hugeicons-pin', onSelect: () => pin(c) },
    { label: 'Open', icon: 'i-hugeicons-arrow-up-right-01', onSelect: () => emit('openChat', c) },
  ], [
    { label: 'Delete', icon: 'i-hugeicons-delete-02', color: 'error' as const, onSelect: () => remove(c) },
  ]]
}
</script>

<template>
  <!-- Rail: menu and projects as icons -->
  <template v-if="collapsed">
    <template v-if="!hideNav">
      <UTooltip v-for="item in nav" :key="item.label" :text="item.label" :content="{ side: 'right' }">
        <button type="button" class="as-item grid size-[30px] place-items-center px-0!" :aria-current="active === item.label ? 'page' : undefined" :aria-label="item.label" @click="emit('navigate', item.label)">
          <UIcon :name="item.icon ?? 'i-hugeicons-circle'" class="size-4" />
        </button>
      </UTooltip>
    </template>
    <template v-if="projects.length">
      <span class="my-4 h-px w-6 bg-(--as-line)" aria-hidden="true" />
      <UTooltip v-for="p in projects" :key="p" :text="p" :content="{ side: 'right' }">
        <button type="button" class="as-item grid size-[30px] place-items-center px-0!" :aria-label="p" @click="emit('navigate', p)">
          <UIcon :name="PROJECT_ICON" class="size-4" />
        </button>
      </UTooltip>
    </template>
  </template>

  <div v-else class="flex flex-col">
    <div v-if="!hideNav" class="flex flex-col">
      <button v-for="item in nav" :key="item.label" type="button" class="as-item" :aria-current="active === item.label ? 'page' : undefined" @click="emit('navigate', item.label)">
        <UIcon :name="item.icon ?? 'i-hugeicons-circle'" class="ascs-icon size-4 shrink-0" />
        <span class="truncate" :title="item.label">{{ item.label }}</span>
      </button>
    </div>

    <div v-if="pinned.length" class="flex flex-col" role="group" aria-label="Pinned">
      <span class="as-label">Pinned</span>
      <div v-for="c in pinned" :key="c.id" class="ascs-row relative flex">
        <button type="button" class="as-item ascs-link w-full" :aria-current="isActive(c) ? 'page' : undefined" @click="emit('openChat', c)">
          <span class="truncate" :title="c.title" dir="auto">{{ c.title }}</span>
        </button>
        <span class="ascs-tools">
          <UDropdownMenu :items="menu(c)" :content="{ align: 'start' }" :ui="{ content: 'as-vars min-w-[160px]' }">
            <button type="button" class="ascs-tool" :aria-label="`Options for ${c.title}`"><UIcon name="i-hugeicons-more-horizontal" class="size-3.5" /></button>
          </UDropdownMenu>
          <button type="button" class="ascs-tool" :aria-label="`Unpin ${c.title}`" aria-pressed="true" tabindex="-1" @click="pin(c)"><UIcon name="i-hugeicons-pin-off" class="size-3.5" /></button>
        </span>
      </div>
    </div>

    <div v-if="projects.length" class="flex flex-col" role="group" aria-label="Projects">
      <span class="as-label">Projects</span>
      <template v-for="p in projects" :key="p">
        <button type="button" class="as-item" :aria-current="active === p ? 'page' : undefined" :aria-expanded="open.has(p)" @click="toggle(p)">
          <UIcon :name="open.has(p) ? PROJECT_ICON : 'i-hugeicons-folder-01'" class="ascs-icon size-4 shrink-0" />
          <span class="truncate" :title="p">{{ p }}</span>
          <UIcon name="i-hugeicons-arrow-right-01" class="ascs-arrow -ml-1 size-[13px] shrink-0 transition-transform" :class="open.has(p) && 'rotate-90'" />
        </button>
        <div v-if="open.has(p)" class="flex flex-col">
          <div v-for="c in inFolder(p)" :key="c.id" class="ascs-row relative flex">
            <button type="button" class="as-item ascs-link w-full pl-[30px]!" :aria-current="isActive(c) ? 'page' : undefined" @click="emit('openChat', c)">
              <span class="truncate" :title="c.title" dir="auto">{{ c.title }}</span>
              <span v-if="c.unread" class="ascs-dot ml-auto size-1.5 shrink-0 rounded-full bg-(--as-accent)" aria-label="Unread" />
            </button>
            <span class="ascs-tools">
              <UDropdownMenu :items="menu(c)" :content="{ align: 'start' }" :ui="{ content: 'as-vars min-w-[160px]' }">
                <button type="button" class="ascs-tool" :aria-label="`Options for ${c.title}`"><UIcon name="i-hugeicons-more-horizontal" class="size-3.5" /></button>
              </UDropdownMenu>
              <button type="button" class="ascs-tool" :aria-label="`Pin ${c.title}`" aria-pressed="false" tabindex="-1" @click="pin(c)"><UIcon name="i-hugeicons-pin" class="size-3.5" /></button>
            </span>
          </div>
          <span v-if="!inFolder(p).length" class="py-1.5 pr-1.5 pl-[30px] text-xs text-(--as-faint)">No chats yet</span>
        </div>
      </template>
    </div>

    <div v-if="loose.length" class="flex flex-col" role="group" aria-label="Chats">
      <span class="as-label">Chats</span>
      <div v-for="c in loose" :key="c.id" class="ascs-row relative flex">
        <button type="button" class="as-item ascs-link w-full" :aria-current="isActive(c) ? 'page' : undefined" @click="emit('openChat', c)">
          <span class="truncate" :title="c.title" dir="auto">{{ c.title }}</span>
          <span v-if="c.unread" class="ascs-dot ml-auto size-1.5 shrink-0 rounded-full bg-(--as-accent)" aria-label="Unread" />
        </button>
        <span class="ascs-tools">
          <UDropdownMenu :items="menu(c)" :content="{ align: 'start' }" :ui="{ content: 'as-vars min-w-[160px]' }">
            <button type="button" class="ascs-tool" :aria-label="`Options for ${c.title}`"><UIcon name="i-hugeicons-more-horizontal" class="size-3.5" /></button>
          </UDropdownMenu>
          <button type="button" class="ascs-tool" :aria-label="`Pin ${c.title}`" aria-pressed="false" tabindex="-1" @click="pin(c)"><UIcon name="i-hugeicons-pin" class="size-3.5" /></button>
        </span>
      </div>
    </div>
  </div>
</template>

<style>
.ascs-icon {
  color: var(--as-muted);
}
.as-item[aria-current="page"] .ascs-icon,
.as-item:hover .ascs-icon {
  color: inherit;
}
/* A selected chat row is quieter than a selected menu item */
.ascs-link[aria-current="page"] {
  background: var(--as-hover);
  font-weight: 400;
}
.ascs-arrow {
  color: var(--as-faint);
  opacity: 0;
}
.as-item:hover .ascs-arrow,
.as-item:focus-visible .ascs-arrow {
  opacity: 1;
}
.ascs-tools {
  position: absolute;
  top: 3px;
  right: 4px;
  display: flex;
  gap: 2px;
  opacity: 0;
  transition: opacity 120ms;
}
.ascs-row:hover .ascs-tools,
.ascs-tools:focus-within,
.ascs-tools:has([data-state="open"]) {
  opacity: 1;
}
.ascs-row:hover .ascs-dot {
  opacity: 0;
}
.ascs-row:hover .ascs-link {
  padding-right: 58px;
}
.ascs-tool {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  color: var(--as-muted);
}
.ascs-tool:hover {
  background: var(--as-chip-hover);
  color: var(--as-ink);
}
</style>
