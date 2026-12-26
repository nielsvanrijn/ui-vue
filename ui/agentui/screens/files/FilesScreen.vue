<script lang="ts">
import type { FileType } from './FileCard.vue'

export interface FilesFolder {
  name: string
  shared: boolean
  files: number
}
export interface FilesTemplate {
  name: string
  type: FileType
  owner: string
  shared: boolean
}

const FOLDERS: FilesFolder[] = [
  { name: 'Brand assets', shared: true, files: 3 },
  { name: 'Hiring', shared: false, files: 4 },
  { name: 'Q3 Campaign', shared: true, files: 5 },
  { name: 'Research', shared: false, files: 2 },
]
const TEMPLATES: FilesTemplate[] = [
  { name: 'Brand-Guidelines', type: 'PDF', owner: 'Jonas Weber', shared: true },
  { name: 'Campaign-Budget', type: 'XLS', owner: 'Jonas Weber', shared: true },
  { name: 'Design-Book', type: 'DOC', owner: 'Alex Morgan', shared: false },
  { name: 'Weekly-Report', type: 'XLS', owner: 'Alex Morgan', shared: false },
]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import Button from '../../buttons/button/Button.vue'
import TextField from '../../inputs/text-field/TextField.vue'
import FilterMenu, { type FilterValue } from '../../inputs/filter-menu/FilterMenu.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import SkeletonLoading from '../../feedback/skeleton/SkeletonLoading.vue'
import SectionTabs from './SectionTabs.vue'
import FileCard, { FILE_KIND } from './FileCard.vue'
import FolderMark from './FolderMark.vue'

const props = withDefaults(defineProps<{
  workspace?: string
  user?: { name: string, avatar?: string, email?: string }
  /** Grey placeholders in the shape of the cards while data loads */
  loading?: boolean
  /** No folders or templates at all */
  empty?: boolean
}>(), {
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
})
const emit = defineEmits<{
  /** A sidebar item, project or folder card */
  navigate: [label: string]
  openTemplate: [name: string]
  createFolder: []
  addTemplate: []
}>()

const folders = computed(() => (props.empty ? [] : FOLDERS))
const templates = computed(() => (props.empty ? [] : TEMPLATES))

// Folders
const folderTab = ref('all')
const folderQuery = ref('')
const folderAsc = ref(true)
const view = ref<'grid' | 'list'>('grid')
const shownFolders = computed(() => folders.value
  .filter(f => folderTab.value === 'all' || (folderTab.value === 'shared') === f.shared)
  .filter(f => f.name.toLowerCase().includes(folderQuery.value.trim().toLowerCase()))
  .sort((a, b) => a.name.localeCompare(b.name) * (folderAsc.value ? 1 : -1)))

// Templates
const templateTab = ref('all')
const templateQuery = ref('')
const templateAsc = ref(true)
const types = ref<FilterValue>({})
const typeOpen = ref(false)
const typeAnchor = useTemplateRef<HTMLElement>('typeAnchor')
const shownTemplates = computed(() => {
  const picked = types.value.type ?? []
  return templates.value
    .filter(t => templateTab.value === 'all' || (templateTab.value === 'mine' ? t.owner === props.user.name : t.shared && t.owner !== props.user.name))
    .filter(t => !picked.length || picked.includes(t.type))
    .filter(t => t.name.toLowerCase().includes(templateQuery.value.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name) * (templateAsc.value ? 1 : -1))
})
// A new key re-mounts a list, so every filter, sort or view change plays the rise again
const folderKey = computed(() => [folderTab.value, folderAsc.value, view.value, folderQuery.value].join('|'))
const templateKey = computed(() => [templateTab.value, templateAsc.value, (types.value.type ?? []).join(), templateQuery.value].join('|'))
const typeGroups = [{ id: 'type', label: 'Type', options: [{ id: 'DOC', label: 'Document' }, { id: 'PDF', label: 'PDF' }, { id: 'XLS', label: 'Spreadsheet' }] }]

function flipView(e: KeyboardEvent) {
  view.value = view.value === 'grid' ? 'list' : 'grid'
  const group = (e.currentTarget as HTMLElement).parentElement
  nextTick(() => group?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus())
}

function onPointer(e: PointerEvent) {
  if (typeOpen.value && !typeAnchor.value?.contains(e.target as Node)) typeOpen.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && typeOpen.value) {
    typeOpen.value = false
    typeAnchor.value?.querySelector('button')?.focus()
  }
}
onMounted(() => {
  document.addEventListener('pointerdown', onPointer)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointer)
  document.removeEventListener('keydown', onKey)
})
</script>

<template>
  <AppShell
    active="Folders"
    :workspace="workspace"
    :user="user"
    :projects="['Q3 Campaign', 'Brand assets', 'Hiring', 'Research']"
    @navigate="emit('navigate', $event)"
  >
    <div class="fls">
    <div class="fls-page">
      <h1 class="as-page-title">
        Files
      </h1>
      <p class="as-page-sub">
        See files you recently used in chats and manage files saved in folders. <a href="#learn-more" class="fls-link">Learn more</a>
      </p>

      <!-- Folders -->
      <div class="fls-head">
        <h2 class="fls-head__title">
          Folders <span v-if="!loading" class="fls-head__count">{{ shownFolders.length }}</span>
        </h2>
        <div class="fls-toolbar">
          <SectionTabs v-model="folderTab" label="Folders" :tabs="[{ id: 'all', label: 'All' }, { id: 'shared', label: 'Shared' }, { id: 'private', label: 'Private' }]" />
          <div class="fls-toolbar__right">
            <button type="button" class="fls-tool" :aria-label="folderAsc ? 'Sorted A to Z – sort Z to A' : 'Sorted Z to A – sort A to Z'" :title="folderAsc ? 'A–Z' : 'Z–A'" @click="folderAsc = !folderAsc">
              <UIcon name="i-hugeicons-arrow-up-down" class="fls-sort size-[15px]" :data-desc="!folderAsc || undefined" />
            </button>
            <div class="fls-view" role="radiogroup" aria-label="View">
              <span class="fls-view__pill" aria-hidden="true" :style="{ transform: view === 'list' ? 'translateX(30px)' : undefined }" />
              <button
                v-for="v in (['grid', 'list'] as const)"
                :key="v"
                type="button"
                role="radio"
                class="fls-view__btn"
                :aria-checked="view === v"
                :tabindex="view === v ? 0 : -1"
                :aria-label="v === 'grid' ? 'Grid' : 'List'"
                @click="view = v"
                @keydown.left.right.prevent="flipView"
              >
                <UIcon :name="v === 'grid' ? 'i-hugeicons-grid-view' : 'i-hugeicons-left-to-right-list-bullet'" class="size-[15px]" />
              </button>
            </div>
            <TextField v-model="folderQuery" size="sm" type="search" placeholder="Search folders..." class="w-[172px]">
              <template #prefix>
                <UIcon name="i-hugeicons-search-01" class="size-4" />
              </template>
            </TextField>
            <Button size="sm" icon="i-hugeicons-add-01" @click="emit('createFolder')">
              Create folder
            </Button>
          </div>
        </div>
      </div>

      <SkeletonLoading v-if="loading" label="Loading folders" class="fls-folders" data-view="grid">
        <div v-for="i in 4" :key="i" class="fls-folder" aria-hidden="true">
          <Skeleton :width="26" :height="22" :radius="6" />
          <span class="grid gap-1.5">
            <Skeleton :width="[96, 72, 112, 84][i - 1]" :height="9" :radius="4" />
            <Skeleton :width="64" :height="7" :radius="4" />
          </span>
        </div>
      </SkeletonLoading>
      <EmptyState v-else-if="!folders.length" icon="i-hugeicons-folder-01" title="No folders yet" text="Folders keep the files you work on in chats together. Create one to get started." class="fls-empty fls-rise">
        <template #action>
          <Button variant="secondary" size="sm" icon="i-hugeicons-add-01" @click="emit('createFolder')">
            New folder
          </Button>
        </template>
      </EmptyState>
      <EmptyState
        v-else-if="!shownFolders.length"
        icon="i-hugeicons-folder-01"
        title="No folders found"
        :text="folderQuery.trim() ? `Nothing matches “${folderQuery.trim()}”.` : 'Try another tab or search.'"
        class="fls-empty fls-rise"
      />
      <div v-else :key="folderKey" class="fls-folders" :data-view="view">
        <button
          v-for="(f, i) in shownFolders"
          :key="f.name"
          type="button"
          class="fls-folder fls-rise"
          :style="{ animationDelay: `${i * 0.035}s` }"
          @click="emit('navigate', f.name)"
        >
          <FolderMark class="fls-folder__mark" />
          <span class="grid min-w-0">
            <b class="fls-folder__name" :title="f.name">{{ f.name }}</b>
            <span class="fls-meta">
              <UIcon :name="f.shared ? 'i-hugeicons-user-multiple-02' : 'i-hugeicons-square-lock-02'" class="size-3 shrink-0 text-(--as-faint)" />
              {{ f.shared ? 'Shared' : 'Private' }} · {{ f.files }} files
            </span>
          </span>
        </button>
      </div>

      <!-- File templates -->
      <div class="fls-head">
        <h2 class="fls-head__title">
          File templates <span v-if="!loading" class="fls-head__count">{{ shownTemplates.length }}</span>
        </h2>
        <div class="fls-toolbar">
          <SectionTabs v-model="templateTab" label="File templates" :tabs="[{ id: 'all', label: 'All' }, { id: 'mine', label: 'Mine' }, { id: 'shared', label: 'Shared with me' }]" />
          <div class="fls-toolbar__right">
            <span ref="typeAnchor" class="relative flex">
              <button type="button" class="fls-tool fls-tool--label" :aria-expanded="typeOpen" aria-haspopup="dialog" @click="typeOpen = !typeOpen">
                <UIcon name="i-hugeicons-filter" class="size-[15px] text-(--as-muted)" />
                Type<span v-if="types.type?.length" :key="types.type.length" class="fls-count text-(--as-muted)">&nbsp;{{ types.type.length }}</span>
                <UIcon name="i-hugeicons-arrow-down-01" class="size-[13px] text-(--as-muted)" />
              </button>
              <Transition name="fls-pop">
                <div v-if="typeOpen" class="fls-pop" role="dialog" aria-label="Filter by type">
                  <FilterMenu v-model="types" title="Type" :groups="typeGroups" :hints="false" />
                </div>
              </Transition>
            </span>
            <button type="button" class="fls-tool" :aria-label="templateAsc ? 'Sorted A to Z – sort Z to A' : 'Sorted Z to A – sort A to Z'" :title="templateAsc ? 'A–Z' : 'Z–A'" @click="templateAsc = !templateAsc">
              <UIcon name="i-hugeicons-arrow-up-down" class="fls-sort size-[15px]" :data-desc="!templateAsc || undefined" />
            </button>
            <TextField v-model="templateQuery" size="sm" type="search" placeholder="Search templates..." class="w-[172px]">
              <template #prefix>
                <UIcon name="i-hugeicons-search-01" class="size-4" />
              </template>
            </TextField>
            <Button variant="secondary" size="sm" icon="i-hugeicons-add-01" @click="emit('addTemplate')">
              Add template
            </Button>
          </div>
        </div>
      </div>

      <SkeletonLoading v-if="loading" label="Loading templates" class="fls-grid">
        <div v-for="i in 4" :key="i" class="w-[239px]" aria-hidden="true">
          <span class="fls-file__preview">
            <span class="fls-doc" />
          </span>
          <Skeleton class="mt-[14px]" :width="[120, 96, 136, 104][i - 1]" :height="9" :radius="4" />
          <Skeleton class="mt-[9px]" :width="88" :height="7" :radius="4" />
        </div>
      </SkeletonLoading>
      <EmptyState v-else-if="!templates.length" icon="i-hugeicons-file-02" title="No templates yet" text="Templates are documents your team starts from again and again. Add the first one here." class="fls-empty fls-rise">
        <template #action>
          <Button variant="secondary" size="sm" icon="i-hugeicons-add-01" @click="emit('addTemplate')">
            Add template
          </Button>
        </template>
      </EmptyState>
      <EmptyState v-else-if="!shownTemplates.length" icon="i-hugeicons-file-02" title="No templates found" text="Try another tab, type or search." class="fls-empty fls-rise" />
      <div v-else :key="templateKey" class="fls-grid">
        <FileCard v-for="(t, i) in shownTemplates" :key="t.name" :name="t.name" :type="t.type" :delay="i * 0.035" @open="emit('openTemplate', t.name)">
          <template #meta>
            <span class="truncate">{{ FILE_KIND[t.type] }} · {{ t.owner }}</span>
            <span class="flex shrink-0 items-center gap-1">
              · <UIcon :name="t.shared ? 'i-hugeicons-user-multiple-02' : 'i-hugeicons-square-lock-02'" class="ml-1 size-3 text-(--as-faint)" />
              {{ t.shared ? 'Shared' : 'Private' }}
            </span>
          </template>
        </FileCard>
      </div>
    </div>
    </div>
  </AppShell>
</template>

<style>
.fls {
  container: fls / inline-size;
}
.fls-page {
  padding: 46px 32px 56px;
}
.fls-link {
  text-decoration: underline;
  text-decoration-color: var(--as-line-strong);
  text-underline-offset: 2px;
}
.fls-link:hover {
  color: var(--as-ink);
}
.fls-head {
  margin-top: 36px;
}
.fls-head__title {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--as-muted);
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
  letter-spacing: 0.5px;
  text-transform: uppercase;
}
.fls-head__count {
  color: var(--as-faint);
}
.fls-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  margin-top: 12px;
}
.fls-toolbar__right {
  display: flex;
  align-items: center;
  gap: 6px;
}
.fls-tool {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-text);
  transition: box-shadow 0.14s ease, color 0.14s ease;
}
.fls-tool--label {
  width: auto;
  padding: 0 10px;
}
.fls-sort {
  transition: transform 0.36s var(--as-ease);
}
.fls-sort[data-desc] {
  transform: rotate(180deg);
}
.fls-count {
  display: inline-block;
  animation: fls-count-in 0.22s var(--as-ease);
}
@keyframes fls-count-in {
  from { opacity: 0; transform: scale(0.6); }
}
.fls-tool:hover,
.fls-tool[aria-expanded="true"] {
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 6px -1px rgba(0, 0, 0, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  color: var(--as-ink);
}
:where(.dark, [data-theme="dark"]) .fls-tool:hover,
:where(.dark, [data-theme="dark"]) .fls-tool[aria-expanded="true"] {
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px 0 rgba(0, 0, 0, 0.4);
}
.fls-view {
  position: relative;
  display: flex;
  gap: 2px;
  padding: 2px;
  border-radius: 6px;
  background: var(--as-chip);
}
.fls-view__pill {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 28px;
  height: 24px;
  border-radius: 4px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  transition: transform 0.32s var(--as-ease);
}
.fls-view__btn {
  position: relative;
  display: grid;
  place-items: center;
  width: 28px;
  height: 24px;
  border-radius: 4px;
  color: var(--as-faint);
  transition: color 0.16s ease;
}
.fls-view__btn:hover {
  color: var(--as-text);
}
.fls-view__btn[aria-checked="true"] {
  color: var(--as-ink);
}
.fls-pop {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  transform-origin: top right;
  z-index: 30;
  width: 300px;
  border-radius: 10px;
  box-shadow: 0 12px 32px -8px rgba(0, 0, 0, 0.18);
}
.fls-pop-enter-active {
  transition: opacity 0.22s var(--as-ease), transform 0.22s var(--as-ease);
}
.fls-pop-enter-from {
  opacity: 0;
  transform: scale(0.96) translateY(-4px);
}
.fls-folders {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 11px;
  margin-top: 16px;
}
.fls-folders[data-view="list"] {
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
}
.fls-folder {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 56px;
  padding: 0 14px 0 12px;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  text-align: left;
  transition: box-shadow 0.16s ease;
}
.fls-folders[data-view="list"] .fls-folder {
  height: 48px;
}
.fls-folder:hover {
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 6px -1px rgba(0, 0, 0, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
:where(.dark, [data-theme="dark"]) .fls-folder:hover {
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px 0 rgba(0, 0, 0, 0.4);
}
.fls-folder__mark {
  flex: none;
  transition: transform 0.32s var(--as-ease);
}
.fls-folder:hover .fls-folder__mark {
  transform: translateY(-1px) scale(1.04);
}
.fls-folder__name {
  overflow: hidden;
  color: var(--as-strong);
  font-weight: 500;
  line-height: 20px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.fls-empty {
  margin-top: 16px;
}
@container fls (max-width: 755px) {
  .fls-folders:not([data-view="list"]) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.as-root[data-narrow] .fls-page {
  padding: 46px 24px 48px;
}
/* Phone widths: tools on their own row with the action at the end, search below */
.as-root[data-tight] .fls-page {
  padding: 52px 16px 40px;
}
.as-root[data-tight] .fls-toolbar__right {
  flex-wrap: wrap;
  width: 100%;
}
.as-root[data-tight] .fls-toolbar__right > :has(input) {
  order: 1;
  width: 100%;
}
.as-root[data-tight] .fls-toolbar__right > :last-child {
  margin-left: auto;
}
@container fls (max-width: 480px) {
  .fls-folders:not([data-view="list"]) {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
