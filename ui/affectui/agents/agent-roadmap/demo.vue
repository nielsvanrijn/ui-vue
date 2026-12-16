<script setup lang="ts">
import AgentRoadmap from './AgentRoadmap.vue'
import type { RoadmapLane } from './roadmap'

const writer = { id: 'writer', name: 'Writer', color: '#a651f0' }

const lanes: RoadmapLane[] = [
  {
    id: 'node22',
    name: 'Migrate 1,284 repos to Node 22',
    icon: 'i-lucide-git-branch',
    agent: { id: 'migrator', name: 'Migrator', color: '#0190fe' },
    start: '2026-03-02',
    target: '2026-05-15',
    projected: '2026-06-26',
    progress: 0.78,
    progressLabel: '1,002 of 1,284 repos',
    history: [0.03, 0.08, 0.14, 0.2, 0.25, 0.31, 0.37, 0.42, 0.47, 0.52, 0.57, 0.62, 0.66, 0.7, 0.75, 0.78],
    status: 'Repo 1,003 – fixing 2 failing tests',
    working: true,
    milestones: [{ date: '2026-04-10', label: 'First 100 repos', done: true }],
  },
  {
    id: 'embed',
    name: 'Backfill product embeddings',
    icon: 'i-lucide-layers',
    agent: { id: 'indexer', name: 'Indexer', color: '#13b3a0' },
    start: '2026-06-01',
    target: '2026-07-31',
    projected: '2026-08-07',
    progress: 0.12,
    progressLabel: '49k of 410k products',
    status: 'Batch 12 of 96',
    working: true,
    after: 'node22',
  },
  {
    id: 'translate',
    name: 'Translate the docs into 6 languages',
    icon: 'i-lucide-globe',
    agent: writer,
    start: '2026-04-06',
    target: '2026-07-03',
    progress: 0.64,
    progressLabel: '4 of 6 languages',
    history: [0.03, 0.09, 0.15, 0.2, 0.26, 0.33, 0.4, 0.46, 0.53, 0.58, 0.64],
    status: 'Japanese – reviewing 18 of 42 pages',
    working: true,
    milestones: [{ date: '2026-05-08', label: 'Spanish live', done: true }, { date: '2026-06-19', label: 'German and French live' }],
  },
  {
    id: 'security',
    name: 'Security review of 340 pull requests',
    icon: 'i-lucide-shield-check',
    agent: { id: 'reviewer', name: 'Reviewer', color: '#ee3e9e' },
    start: '2026-05-04',
    target: '2026-07-03',
    progress: 0.55,
    progressLabel: '187 of 340 pull requests',
    needs: 'Approve 3 pull requests that touch payments',
  },
  {
    id: 'notes',
    name: 'Write the v4 release notes',
    icon: 'i-lucide-file-text',
    agent: writer,
    start: '2026-07-13',
    target: '2026-08-07',
    progress: 0,
    after: ['translate', 'security'],
  },
  {
    id: 'churn',
    name: 'Churn analysis for Q2',
    icon: 'i-lucide-chart-no-axes-column',
    agent: { id: 'analyst', name: 'Analyst', color: '#f28a2e' },
    start: '2026-03-16',
    target: '2026-06-05',
    progress: 1,
    progressLabel: 'Report shared with the team',
  },
]
</script>

<template>
  <div class="mx-auto max-w-[804px] px-4">
    <AgentRoadmap :lanes="lanes" today="2026-06-09" @action="() => {}" />
  </div>
</template>
