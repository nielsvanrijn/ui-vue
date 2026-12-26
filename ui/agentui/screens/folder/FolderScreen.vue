<script lang="ts">
import type { FileType } from '../files/FileCard.vue'

export interface FolderFile {
  name: string
  type: FileType
  /** When it last changed, as shown: "Yesterday", "3 days ago" … */
  when: string
}

const FOLDER_FILES: Record<string, FolderFile[]> = {
  'Q3 Campaign': [
    { name: 'Campaign-Brief', type: 'DOC', when: '2 hours ago' },
    { name: 'Launch-Plan', type: 'PDF', when: 'Yesterday' },
    { name: 'Media-Budget', type: 'XLS', when: 'Yesterday' },
    { name: 'Ad-Copy', type: 'DOC', when: '3 days ago' },
    { name: 'Results-Q2', type: 'XLS', when: 'Last week' },
  ],
  'Brand assets': [
    { name: 'Brand-Guidelines', type: 'PDF', when: '4 days ago' },
    { name: 'Tone-of-Voice', type: 'DOC', when: 'Last week' },
    { name: 'Logo-Usage', type: 'PDF', when: '2 weeks ago' },
  ],
  'Hiring': [
    { name: 'Job-Description', type: 'DOC', when: 'Today' },
    { name: 'Candidates', type: 'XLS', when: 'Yesterday' },
    { name: 'Interview-Guide', type: 'PDF', when: '5 days ago' },
    { name: 'Offer-Template', type: 'DOC', when: 'Last month' },
  ],
  'Research': [
    { name: 'Market-Study', type: 'PDF', when: '3 days ago' },
    { name: 'Survey-Results', type: 'XLS', when: 'Last week' },
  ],
}

function typeOf(file: string): FileType {
  const ext = file.split('.').pop()?.toLowerCase() ?? ''
  if (ext === 'pdf') return 'PDF'
  if (['xls', 'xlsx', 'csv', 'numbers'].includes(ext)) return 'XLS'
  return 'DOC'
}
</script>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import Button from '../../buttons/button/Button.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import SkeletonLoading from '../../feedback/skeleton/SkeletonLoading.vue'
import FileCard, { FILE_KIND } from '../files/FileCard.vue'
import FolderMark from '../files/FolderMark.vue'

const props = withDefaults(defineProps<{
  /** The open folder: title, crumbs and files follow it */
  folder?: string
  workspace?: string
  user?: { name: string, avatar?: string, email?: string }
  /** Grey file cards while data loads; title, crumbs and actions stay */
  loading?: boolean
  /** No files in the folder; uploads still land in the list */
  empty?: boolean
}>(), {
  folder: 'Q3 Campaign',
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
})
const emit = defineEmits<{
  /** A sidebar item or project; "Folders" for the crumb and the back link */
  navigate: [label: string]
  openFile: [name: string]
  /** The empty state's button: start a chat in this folder */
  workInFolder: [folder: string]
  share: [folder: string]
  upload: [files: File[]]
}>()

const uploaded = ref<FolderFile[]>([])
watch(() => props.folder, () => (uploaded.value = []))

const files = computed(() => [...uploaded.value, ...(props.empty ? [] : FOLDER_FILES[props.folder] ?? [])])

const input = useTemplateRef<HTMLInputElement>('input')
function onFiles(e: Event) {
  const list = [...((e.target as HTMLInputElement).files ?? [])]
  if (!list.length) return
  uploaded.value = [...list.map(f => ({ name: f.name.replace(/\.[^.]+$/, ''), type: typeOf(f.name), when: 'Just now' })), ...uploaded.value]
  emit('upload', list)
  ;(e.target as HTMLInputElement).value = ''
}
</script>

<template>
  <AppShell
    :active="folder"
    :workspace="workspace"
    :user="user"
    :projects="['Q3 Campaign', 'Brand assets', 'Hiring', 'Research']"
    @navigate="emit('navigate', $event)"
  >
    <div class="fld">
    <nav class="fld-crumbs" aria-label="Breadcrumb">
      <button type="button" class="fld-crumbs__link" @click="emit('navigate', 'Folders')">
        Files
      </button>
      <span class="text-(--as-faint)" aria-hidden="true">/</span>
      <span class="fld-crumbs__here" aria-current="page" :title="folder">{{ folder }}</span>
    </nav>

    <div class="fld-page">
      <button type="button" class="fld-back" @click="emit('navigate', 'Folders')">
        <UIcon name="i-hugeicons-arrow-left-02" class="size-3.5" />
        Files
      </button>

      <header class="fld-head">
        <FolderMark class="fld-head__mark" />
        <h1 class="as-page-title min-w-0 flex-1 truncate">
          {{ folder }}
        </h1>
        <span class="fld-head__actions">
          <Button variant="ghost" size="sm" icon="i-hugeicons-more-horizontal" aria-label="More" />
          <Button variant="secondary" size="sm" icon="i-hugeicons-user-multiple-02" @click="emit('share', folder)">
            Share
          </Button>
          <Button size="sm" icon="i-hugeicons-upload-04" @click="input?.click()">
            Upload files
          </Button>
          <input ref="input" type="file" multiple hidden @change="onFiles">
        </span>
      </header>

      <SkeletonLoading v-if="loading" label="Loading files" class="fls-grid fld-grid">
        <div v-for="i in 5" :key="i" class="w-[239px]" aria-hidden="true">
          <span class="fls-file__preview">
            <span class="fls-doc" />
          </span>
          <Skeleton class="mt-[14px]" :width="[120, 96, 112, 84, 104][i - 1]" :height="9" :radius="4" />
          <Skeleton class="mt-[9px]" :width="88" :height="7" :radius="4" />
        </div>
      </SkeletonLoading>
      <EmptyState
        v-else-if="!files.length"
        icon="i-hugeicons-file-02"
        title="No files yet"
        text="Start a chat to work with files here. The AI can read, edit and create them alongside you."
        class="fld-grid"
      >
        <template #action>
          <Button variant="secondary" size="sm" icon="i-hugeicons-bubble-chat-add" @click="emit('workInFolder', folder)">
            Work in folder
          </Button>
        </template>
      </EmptyState>
      <div v-else class="fls-grid fld-grid">
        <FileCard v-for="(f, i) in files" :key="f.name + i" :name="f.name" :type="f.type" :delay="i * 0.035" @open="emit('openFile', f.name)">
          <template #meta>
            <span class="truncate">{{ FILE_KIND[f.type] }} · {{ f.when }}</span>
          </template>
        </FileCard>
      </div>
    </div>
    </div>
  </AppShell>
</template>

<style>
.fld {
  container: fls / inline-size;
}
.fld-crumbs {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 48px;
  padding: 0 16px;
  background: var(--as-main);
  color: var(--as-muted);
}
.fld-crumbs__link:hover,
.fld-back:hover {
  color: var(--as-ink);
}
.fld-crumbs__here {
  overflow: hidden;
  color: var(--as-ink);
  font-weight: 500;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.fld-page {
  padding: 12px 32px 56px;
}
.fld-back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--as-muted);
}
.fld-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 22px;
}
.fld-head__mark {
  flex: none;
  margin: 3px -2px 0 0;
}
.fld-head__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.fls-grid.fld-grid,
.fld-grid {
  margin-top: 20px;
}
/* Clear the shell's sidebar button */
.as-root[data-narrow] .fld-crumbs {
  padding-left: 50px;
}
.as-root[data-narrow] .fld-page {
  padding: 8px 24px 48px;
}
/* Phone widths: the actions get their own row under the title, More at the end */
.as-root[data-tight] .fld-page {
  padding: 8px 16px 40px;
}
.as-root[data-tight] .fld-head {
  flex-wrap: wrap;
  row-gap: 14px;
  margin-top: 18px;
}
.as-root[data-tight] .fld-head__actions {
  width: 100%;
}
.as-root[data-tight] .fld-head__actions > :first-child {
  order: 1;
  margin-left: auto;
}
</style>
