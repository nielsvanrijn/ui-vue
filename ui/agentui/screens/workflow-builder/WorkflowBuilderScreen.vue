<script setup lang="ts">
import AppShell from '../app-shell/AppShell.vue'
import WorkflowBuilder from './WorkflowBuilder.vue'
import { GROUPS, NAV, PALETTE, SAMPLE_EDGES, SAMPLE_NODES, SAMPLE_RESULTS, type WfComment, type WfEdge, type WfLabels, type WfNode, type WfPaletteGroup, type WfStepResult } from './workflow'

withDefaults(defineProps<{
  /** Organisation in the path and the sidebar's workspace */
  workspace?: string
  /** Project in the path */
  project?: string
  /** Branch in the path – Main shows as Production */
  branch?: string
  user?: { name: string, avatar?: string }
  nodes?: WfNode[]
  edges?: WfEdge[]
  comments?: WfComment[]
  /** What each node returns in a test run – an error fails that step and stops the run */
  stepResults?: Record<string, WfStepResult>
  palette?: WfPaletteGroup[]
  labels?: WfLabels
  /** A saved workflow is being opened: grey cards and neutral curves, Run off */
  loading?: boolean
  /** A new workflow: an empty canvas with one Add a trigger */
  empty?: boolean
  /** Label of the open sidebar item */
  active?: string
}>(), {
  workspace: 'Acme',
  project: 'Customer onboarding',
  branch: 'Main',
  user: () => ({ name: 'Alex Morgan' }),
  nodes: () => SAMPLE_NODES,
  edges: () => SAMPLE_EDGES,
  comments: () => [],
  stepResults: () => SAMPLE_RESULTS,
  palette: () => PALETTE,
  labels: () => ({}),
  active: 'Workflows',
})
const emit = defineEmits<{
  navigate: [label: string]
  publish: [nodes: WfNode[], edges: WfEdge[]]
  change: [nodes: WfNode[], edges: WfEdge[]]
  menu: [label: string]
}>()
</script>

<template>
  <AppShell :active="active" :workspace="workspace" :user="user" :nav="NAV" :groups="GROUPS" :side-cards="false" @navigate="emit('navigate', $event)">
    <div class="absolute inset-0">
      <WorkflowBuilder
        :workspace="workspace"
        :project="project"
        :branch="branch"
        :user="user"
        :nodes="nodes"
        :edges="edges"
        :comments="comments"
        :step-results="stepResults"
        :palette="palette"
        :labels="labels"
        :loading="loading"
        :empty="empty"
        @publish="(n, e) => emit('publish', n, e)"
        @change="(n, e) => emit('change', n, e)"
        @menu="emit('menu', $event)"
      />
    </div>
  </AppShell>
</template>
