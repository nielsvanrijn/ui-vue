<script setup lang="ts">
import { computed, ref } from 'vue'
import ArtifactDoc from './ArtifactDoc.vue'
import ArtifactFolder from './ArtifactFolder.vue'
import ArtifactSheet from './ArtifactSheet.vue'
import { FILE_ICON, fileKind, type ShellArtifact, type ShellFile } from './shell'

const props = defineProps<{
  name: string
  artifact?: ShellArtifact
  /** The document, sheet and folder viewers you can work in, under a header with the file's name */
  editable?: boolean
  /** Line under the name in the editable header, e.g. where it came from */
  from?: string
}>()

const emit = defineEmits<{
  /** A file in a folder artifact was opened */
  openFile: [name: string]
  /** The artifact was edited (editable viewers) */
  change: [artifact: ShellArtifact]
}>()

const kind = computed(() => fileKind(props.name))
const count = computed(() => {
  const n = props.artifact?.files?.length
  return n == null || props.artifact?.preview ? undefined : `${n} ${n === 1 ? 'item' : 'items'}`
})
const sub = computed(() => [props.from, props.artifact?.updated, count.value].filter(Boolean) as string[])

// Folder navigation: the path of subfolder names below the artifact's root
const path = ref<string[]>([])
const asFile = (f: string | ShellFile): ShellFile => (typeof f === 'string' ? { name: f } : f)
const entries = computed(() => {
  let list = (props.artifact?.files ?? []).map(asFile)
  for (const p of path.value) list = (list.find(f => f.name === p)?.files ?? []).map(asFile)
  return list
})
function openEntry(f: ShellFile) {
  if (fileKind(f.name) === 'folder') path.value = [...path.value, f.name]
  else emit('openFile', f.name)
}

// Read-only sheet: formulas over a range (SUM, AVERAGE, MIN, MAX, COUNT) are worked out, others shown as typed
function colIndex(letters: string) {
  return [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1
}
function cell(value: string, rows: string[][]): string {
  const m = /^=\s*(SUM|AVERAGE|MIN|MAX|COUNT)\(([A-Z]+)(\d+):([A-Z]+)(\d+)\)$/i.exec(value)
  if (!m) return value
  const [c1, r1, c2, r2] = [colIndex(m[2]!.toUpperCase()), +m[3]! - 1, colIndex(m[4]!.toUpperCase()), +m[5]! - 1]
  const nums: number[] = []
  for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) {
    const n = Number.parseFloat(String(rows[r]?.[c] ?? '').replace(/[^\d.-]/g, ''))
    if (Number.isFinite(n)) nums.push(n)
  }
  const fn = m[1]!.toUpperCase()
  const out = fn === 'SUM' ? nums.reduce((a, b) => a + b, 0)
    : fn === 'AVERAGE' ? (nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0)
      : fn === 'MIN' ? Math.min(...nums)
        : fn === 'MAX' ? Math.max(...nums)
          : nums.length
  return Number.isFinite(out) ? new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(out) : value
}
const table = computed(() => {
  const rows = props.artifact?.table ?? []
  return rows.map(r => r.map(v => cell(v, rows)))
})
</script>

<!-- What an artifact shows in its work area tab, by kind -->
<template>
  <div v-if="editable" class="asa flex min-h-full flex-col px-1 pt-0.5 pb-4">
    <header class="flex h-[34px] shrink-0 items-center gap-2.5">
      <span class="grid size-7 shrink-0 place-items-center rounded-[7px] bg-(--as-chip)">
        <UIcon :name="FILE_ICON[kind]" class="size-3.5" :style="{ color: `var(--as-file-${kind}, var(--as-muted))` }" />
      </span>
      <span class="flex min-w-0 flex-col">
        <b class="truncate text-[13px]/[18px] font-medium text-(--as-ink)">{{ name }}</b>
        <span v-if="sub.length" class="truncate text-xs/4 text-(--as-muted)">
          <template v-for="(t, i) in sub" :key="i"><i v-if="i" class="text-(--as-faint) not-italic"> · </i>{{ t }}</template>
        </span>
      </span>
    </header>
    <ArtifactDoc v-if="artifact?.doc && !artifact.preview" class="mt-3" :name="name" :artifact="artifact" @change="emit('change', $event)" />
    <ArtifactSheet v-else-if="artifact?.table && !artifact.preview" class="mt-4" :name="name" :artifact="artifact" @change="emit('change', $event)" />
    <ArtifactFolder v-else-if="artifact?.files && !artifact.preview" class="mt-3" :name="name" :artifact="artifact" @change="emit('change', $event)" @open-file="emit('openFile', $event)" />
    <ArtifactView v-else class="mt-4" :name="name" :artifact="artifact" @open-file="emit('openFile', $event)" />
  </div>

  <div v-else class="flex min-h-full flex-col gap-3 text-[13px]/5">
    <component :is="artifact.preview" v-if="artifact?.preview" />

    <article v-else-if="artifact?.doc" class="px-1">
      <h2 class="text-lg/7 font-semibold text-(--as-strong)">
        {{ artifact.doc.title }}
      </h2>
      <p v-for="(p, i) in artifact.doc.paragraphs" :key="i" class="mt-3 text-(--as-ink)">
        {{ p }}
      </p>
      <ul v-if="artifact.doc.bullets?.length" class="mt-3 flex flex-col gap-1.5">
        <li v-for="(b, i) in artifact.doc.bullets" :key="i" class="flex items-start gap-2 text-(--as-ink)">
          <template v-if="/^\[( |x)\] /i.test(b)">
            <span class="mt-0.5 grid size-4 shrink-0 place-items-center rounded-[5px] border border-(--as-line-strong)" :class="/^\[x\]/i.test(b) && 'border-transparent bg-(--as-accent) text-white'">
              <UIcon v-if="/^\[x\]/i.test(b)" name="i-hugeicons-tick-02" class="size-3" />
            </span>
            <span :class="/^\[x\]/i.test(b) && 'text-(--as-muted) line-through'">{{ b.slice(4) }}</span>
          </template>
          <template v-else>
            <span class="mt-2 size-1 shrink-0 rounded-full bg-(--as-muted)" />
            <span>{{ b }}</span>
          </template>
        </li>
      </ul>
    </article>

    <div v-else-if="artifact?.table" class="as-field overflow-auto rounded-xl" role="grid" :aria-label="name">
      <table class="w-full border-collapse text-left text-[12.5px]">
        <tbody>
          <tr v-for="(row, r) in table" :key="r" :class="r === 0 ? 'bg-(--as-chip) font-medium text-(--as-ink)' : 'text-(--as-text)'">
            <td v-for="(v, c) in row" :key="c" class="h-8 border-b border-(--as-line-soft) px-2.5 whitespace-nowrap" :class="c > 0 && 'border-l'" role="gridcell">
              {{ v }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <pre v-else-if="artifact?.code != null" class="as-field overflow-auto rounded-xl p-3 font-mono text-xs/5 text-(--as-ink)"><code>{{ artifact.code }}</code></pre>

    <svg v-else-if="artifact?.image" viewBox="0 0 120 80" class="as-field w-full rounded-xl" role="img" :aria-label="name">
      <rect
        v-for="(b, i) in artifact.image"
        :key="i"
        :x="b.x"
        :y="b.y"
        :width="b.w"
        :height="b.h"
        rx="1.5"
        fill="currentColor"
        :opacity="0.06 + (b.tone ?? 0.3) * 0.3"
      />
    </svg>

    <div v-else-if="artifact?.files" class="flex flex-col gap-2">
      <nav v-if="path.length" class="flex items-center gap-1 px-1 text-xs text-(--as-muted)" aria-label="Folder path">
        <button type="button" class="hover:text-(--as-ink)" @click="path = []">
          {{ name }}
        </button>
        <template v-for="(p, i) in path" :key="p">
          <UIcon name="i-hugeicons-arrow-right-01" class="size-3" />
          <button type="button" class="hover:text-(--as-ink)" @click="path = path.slice(0, i + 1)">
            {{ p }}
          </button>
        </template>
      </nav>
      <ul class="as-field flex flex-col rounded-xl p-1" role="listbox" :aria-label="name">
        <li v-for="f in entries" :key="f.name" role="option" aria-selected="false">
          <button type="button" class="flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left hover:bg-(--as-hover)" @dblclick="openEntry(f)" @keydown.enter="openEntry(f)">
            <UIcon :name="FILE_ICON[fileKind(f.name)]" class="size-4 shrink-0" :style="{ color: `var(--as-file-${fileKind(f.name)}, var(--as-muted))` }" />
            <span class="min-w-0 flex-1 truncate text-(--as-ink)">{{ f.name }}</span>
            <span v-if="f.size" class="text-xs text-(--as-muted) tabular-nums">{{ f.size }}</span>
            <span v-if="f.modified" class="w-20 text-right text-xs text-(--as-muted)">{{ f.modified }}</span>
          </button>
        </li>
      </ul>
    </div>

    <p v-else class="px-1 text-(--as-muted)">
      Nothing to show for {{ name }}.
    </p>
  </div>
</template>
