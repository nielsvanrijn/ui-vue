<script setup lang="ts">
import { ref } from 'vue'
import TopographyClimbA, { type ClimbStep } from './TopographyClimbA.vue'

const done = ref(2)
const steps: ClimbStep[] = [
  { title: 'Name your workspace', description: 'Your team sees it at the top of every page.', icon: 'i-lucide-pencil', action: 'Save name' },
  { title: 'Invite your team', description: 'Send a link, or add people by email.', icon: 'i-lucide-users', action: 'Send invites' },
  { title: 'Connect a repository', description: 'We read the default branch and leave the rest alone.', icon: 'i-lucide-git-branch', action: 'Connect' },
  { title: 'Add a domain', description: 'Point a CNAME at us. The certificate follows by itself.', icon: 'i-lucide-globe', action: 'Verify domain' },
  { title: 'Go live', description: 'Everything is ready. Publish the first version.', icon: 'i-lucide-flag', action: 'Publish' },
]
const complete = () => new Promise<void>(resolve => setTimeout(resolve, 600))
</script>

<template>
  <div class="mx-auto w-full max-w-4xl">
    <TopographyClimbA v-model="done" title="Set up Northwind" :steps="steps" :complete="complete" done-description="Northwind is live. Every step can still be changed in the settings." />
  </div>
</template>
