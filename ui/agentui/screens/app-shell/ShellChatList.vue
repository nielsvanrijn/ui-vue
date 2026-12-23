<script setup lang="ts">
import { computed, inject } from 'vue'
import { PROJECT_ICON, SHELL_CHAT_LIST } from './shell'

// The shell's chat sections (Pinned, Projects, your groups, Chats) with their menus, pins, rename and drag.
// AppShell draws it in its sidebar; a page inside the shell can place it elsewhere, e.g. a chats column.
const props = defineProps<{
  /** Only this project's folder and chats */
  project?: string
}>()

const c = inject(SHELL_CHAT_LIST)!
const sections = computed(() => {
  const p = props.project
  if (p === undefined) return c.sections
  return c.sections
    .map(sec => ({
      label: sec.label,
      rows: sec.rows.filter(r => (r.type === 'folder' ? r.name === p : r.type === 'chat' ? r.chat.project === p : r.type === 'empty' && r.key === `e:${p}`)),
    }))
    .filter(sec => sec.rows.length)
})
</script>

<template>
  <div v-for="sec in sections" :key="sec.label" class="flex flex-col" role="group" :aria-label="sec.label">
    <span class="as-label">{{ sec.label }}</span>
    <template v-for="row in sec.rows" :key="row.key">
      <button v-if="row.type === 'item'" type="button" class="as-item" :aria-current="c.active === row.item.label ? 'page' : undefined" @click="c.go(row.item.label)">
        <UIcon :name="row.item.icon ?? PROJECT_ICON" class="size-4 shrink-0" />
        <span class="truncate" :title="row.item.label">{{ row.item.label }}</span>
        <span v-if="row.item.count != null" class="ml-auto text-xs text-(--as-muted) tabular-nums">{{ row.item.count }}</span>
      </button>
      <span v-else-if="row.type === 'empty'" class="py-1.5 pr-1.5 pl-[30px] text-xs text-(--as-faint)">No chats yet</span>
      <div
        v-else
        class="as-crow relative flex"
        :draggable="c.chatActions && !c.renaming ? 'true' : undefined"
        :data-drop="row.type === 'folder' ? c.dropFor('folder', row.name) : c.dropFor('chat', row.chat.id)"
        :data-dragging="(row.type === 'folder' ? c.dragging?.kind === 'folder' && c.dragging.id === row.name : c.dragging?.kind === 'chat' && c.dragging.id === row.chat.id) || undefined"
        @dragstart="row.type === 'folder' ? c.onDragStart($event, 'folder', row.name) : c.onDragStart($event, 'chat', row.chat.id)"
        @dragover="row.type === 'folder' ? c.onDragOver($event, 'folder', row.name) : c.onDragOver($event, 'chat', row.chat.id)"
        @dragleave="c.onDragLeave()"
        @drop="row.type === 'folder' ? c.onDrop($event, 'folder', row.name) : c.onDrop($event, 'chat', row.chat.id)"
        @dragend="c.onDragEnd"
      >
        <!-- Folder -->
        <template v-if="row.type === 'folder'">
          <input v-if="c.renaming?.kind === 'folder' && c.renaming.id === row.name" v-model="c.draft" class="as-crename" :aria-label="`Rename ${row.name}`" @keydown.enter.prevent="c.endRename(true)" @keydown.esc.prevent="c.endRename(false)" @blur="c.endRename(true)">
          <button v-else type="button" class="as-item as-clink w-full" :aria-current="c.active === row.name ? 'page' : undefined" :aria-expanded="c.openFolders.has(row.name)" @click="c.toggleFolder(row.name)">
            <UIcon :name="c.openFolders.has(row.name) ? PROJECT_ICON : 'i-hugeicons-folder-01'" class="as-cicon size-4 shrink-0" />
            <span class="truncate" :title="row.name">{{ row.name }}</span>
            <UIcon name="i-hugeicons-arrow-right-01" class="as-carrow -ml-1 size-[13px] shrink-0 transition-transform" :class="c.openFolders.has(row.name) && 'rotate-90'" />
          </button>
          <span v-if="c.chatActions && c.renaming?.id !== row.name" class="as-ctools">
            <UDropdownMenu :items="c.folderMenu(row.name)" :content="{ side: 'bottom', align: 'end', alignOffset: -30, sideOffset: 4, collisionBoundary: c.root }" :ui="{ content: 'as-vars as-menu as-cmenu w-[232px]' }">
              <button type="button" class="as-ctool" :aria-label="`Options for ${row.name}`"><UIcon name="i-hugeicons-more-horizontal" class="size-3.5" /></button>
              <template #kbd-trailing="{ item }"><kbd class="as-ckbd">{{ (item as { shortcut?: string }).shortcut }}</kbd></template>
            </UDropdownMenu>
            <button type="button" class="as-ctool" :aria-label="`${c.folders.find(f => f.name === row.name)?.pinned ? 'Unpin' : 'Pin'} ${row.name}`" :aria-pressed="!!c.folders.find(f => f.name === row.name)?.pinned" tabindex="-1" @click="c.toggleFolderPin(row.name)">
              <UIcon :name="c.folders.find(f => f.name === row.name)?.pinned ? 'i-hugeicons-pin-off' : 'i-hugeicons-pin'" class="size-3.5" />
            </button>
          </span>
        </template>
        <!-- Chat -->
        <template v-else>
          <input v-if="c.renaming?.kind === 'chat' && c.renaming.id === row.chat.id" v-model="c.draft" class="as-crename" :class="row.nested && 'pl-[30px]!'" :aria-label="`Rename ${row.chat.title}`" @keydown.enter.prevent="c.endRename(true)" @keydown.esc.prevent="c.endRename(false)" @blur="c.endRename(true)">
          <button v-else type="button" class="as-item as-clink w-full" :class="row.nested && 'pl-[30px]!'" :aria-current="c.isActiveChat(row.chat) ? 'page' : undefined" :aria-keyshortcuts="c.chatActions ? 'Alt+Meta+R Alt+Meta+P Shift+Meta+U Shift+Meta+A' : undefined" @click="c.openChat(row.chat)" @keydown="c.onChatKey($event, row.chat)">
            <span class="truncate" :title="row.chat.title" dir="auto">{{ row.chat.title }}</span>
            <span v-if="row.chat.unread" class="as-cdot ml-auto size-1.5 shrink-0 rounded-full bg-(--as-accent)" aria-label="Unread" />
          </button>
          <span v-if="c.chatActions && c.renaming?.id !== row.chat.id" class="as-ctools">
            <UDropdownMenu :items="c.chatMenu(row.chat)" :content="{ side: 'bottom', align: 'end', alignOffset: -30, sideOffset: 4, collisionBoundary: c.root }" :ui="{ content: 'as-vars as-menu as-cmenu w-[232px]' }">
              <button type="button" class="as-ctool" :aria-label="`Options for ${row.chat.title}`"><UIcon name="i-hugeicons-more-horizontal" class="size-3.5" /></button>
              <template #kbd-trailing="{ item }"><kbd class="as-ckbd">{{ (item as { shortcut?: string }).shortcut }}</kbd></template>
            </UDropdownMenu>
            <button type="button" class="as-ctool" :aria-label="`${row.chat.pinned ? 'Unpin' : 'Pin'} ${row.chat.title}`" :aria-pressed="!!row.chat.pinned" tabindex="-1" @click="c.patchChat(row.chat, { pinned: !row.chat.pinned }, row.chat.pinned ? 'unpin' : 'pin')">
              <UIcon :name="row.chat.pinned ? 'i-hugeicons-pin-off' : 'i-hugeicons-pin'" class="size-3.5" />
            </button>
          </span>
        </template>
      </div>
    </template>
  </div>
</template>
