<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import RepoMap from './RepoMap.vue'
import type { RepoAgent, RepoEdit, RepoFile } from './repo-map'

const tree: [string, number][] = [
  ['src/app/layout.tsx', 140], ['src/app/page.tsx', 220], ['src/app/login/page.tsx', 180], ['src/app/settings/page.tsx', 260], ['src/app/api/auth/route.ts', 120],
  ['src/components/LoginForm.tsx', 210], ['src/components/Header.tsx', 150], ['src/components/Sidebar.tsx', 190], ['src/components/Button.tsx', 90], ['src/components/Dialog.tsx', 170], ['src/components/Toast.tsx', 80],
  ['src/lib/auth.ts', 320], ['src/lib/session.ts', 240], ['src/lib/api.ts', 280], ['src/lib/db.ts', 160], ['src/lib/utils.ts', 110],
  ['tests/auth.test.ts', 230], ['tests/session.test.ts', 150], ['tests/login.spec.ts', 170],
  ['docs/auth.md', 130], ['docs/setup.md', 90],
  ['package.json', 70], ['README.md', 110],
]

const crew = [
  { id: 'auth', name: 'Auth agent', task: 'Adding token refresh' },
  { id: 'ui', name: 'UI agent', task: 'Session expiry in the UI' },
  { id: 'tests', name: 'Test agent', task: 'Covering the refresh flow' },
]

type Spot = { file: string, action?: 'edit' | 'read', leaves?: Omit<RepoEdit, 'agent'> }
// Where each agent is per beat; `leaves` is what it wrote in the file it was in before
const beats: Record<string, Spot>[] = [
  { auth: { file: 'src/lib/auth.ts' }, ui: { file: 'src/app/login/page.tsx' }, tests: { file: 'tests/auth.test.ts' } },
  { auth: { file: 'src/lib/api.ts', leaves: { added: 64, removed: 12 } }, ui: { file: 'src/components/Toast.tsx', leaves: { added: 19, removed: 7 } }, tests: { file: 'tests/auth.test.ts' } },
  { auth: { file: 'src/lib/session.ts', leaves: { added: 28, removed: 6 } }, ui: { file: 'src/lib/session.ts', leaves: { added: 12, removed: 0 } }, tests: { file: 'tests/session.test.ts', leaves: { added: 58, removed: 3 } } },
  { auth: { file: 'src/lib/session.ts' }, ui: { file: 'src/lib/session.ts' }, tests: { file: 'tests/session.test.ts' } },
  { auth: { file: 'src/app/api/auth/route.ts' }, ui: { file: 'src/components/Header.tsx', leaves: { added: 49, removed: 12 } }, tests: { file: 'tests/login.spec.ts', leaves: { added: 44, removed: 0 } } },
  { auth: { file: 'src/lib/db.ts', action: 'read', leaves: { added: 22, removed: 4 } }, ui: { file: 'src/components/Dialog.tsx', leaves: { added: 15, removed: 5 } }, tests: { file: 'tests/login.spec.ts' } },
  { auth: { file: 'docs/auth.md' }, ui: { file: 'src/app/settings/page.tsx', leaves: { added: 24, removed: 2 } }, tests: { file: 'package.json', leaves: { added: 36, removed: 9 } } },
  { auth: { file: 'src/lib/utils.ts', leaves: { added: 18, removed: 2 } }, ui: { file: 'src/components/Sidebar.tsx', action: 'read', leaves: { added: 31, removed: 11 } }, tests: { file: 'README.md', leaves: { added: 2, removed: 1 } } },
  { auth: { file: 'src/lib/utils.ts' }, ui: { file: 'src/components/Sidebar.tsx', action: 'read' }, tests: { file: 'README.md' } },
]

// LoginForm was done before the map opens
const startEdits = (): Record<string, RepoEdit[]> => ({ 'src/components/LoginForm.tsx': [{ agent: 'ui', added: 36, removed: 14 }] })

const beat = ref(0)
const edits = ref(startEdits())

const agents = computed<RepoAgent[]>(() => crew.map((a) => {
  const { file, action } = beats[beat.value]![a.id]!
  return { ...a, file, action }
}))
const files = computed<RepoFile[]>(() => tree.map(([path, lines]) => ({ path, lines, edits: edits.value[path] })))

function advance() {
  const next = beat.value + 1
  if (next >= beats.length) {
    beat.value = 0
    edits.value = startEdits()
    return
  }
  const prev = beats[beat.value]!
  const copy = { ...edits.value }
  for (const [id, spot] of Object.entries(beats[next]!)) {
    const from = prev[id]!.file
    if (spot.leaves) copy[from] = [...(copy[from] ?? []), { agent: id, ...spot.leaves }]
  }
  edits.value = copy
  beat.value = next
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => (timer = setInterval(advance, 1300)))
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="rpm-stage -m-6 flex min-h-[560px] items-center justify-center rounded-lg px-6 py-[75px] sm:-m-10 sm:px-10">
    <div class="w-full max-w-[720px]">
      <RepoMap title="acme/web" branch="feat/token-refresh" :files="files" :agents="agents" />
    </div>
  </div>
</template>

<style>
/* The original's stage: Inter on a soft grey */
.rpm-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #fafafa; }
.dark .rpm-stage { background: #1f1f21; }
</style>
