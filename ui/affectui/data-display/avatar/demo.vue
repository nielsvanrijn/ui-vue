<script setup lang="ts">
import Avatar from './Avatar.vue'
import AvatarGroup from './AvatarGroup.vue'

const people = [
  { id: 'u_mara', name: 'Mara Lindqvist', src: 'https://randomuser.me/api/portraits/women/44.jpg', status: 'online', meta: 'Design lead' },
  { id: 'u_jonas', name: 'Jonas Weber', src: 'https://randomuser.me/api/portraits/men/32.jpg', status: 'away', meta: 'Reviewing PR #482' },
  { id: 'u_priya', name: 'Priya Raman', status: 'busy', meta: 'In a call until 15:30' },
  { id: 'u_chris', name: 'Christopher Montgomery III', meta: 'Joined yesterday' },
] as const
</script>

<template>
  <div class="mx-auto w-full max-w-95 overflow-hidden rounded-[10px] bg-default shadow-[0_0_0_0.5px_rgba(0,0,0,0.08),0_1px_2px_rgba(0,0,0,0.05)] dark:shadow-[0_0_0_0.5px_rgba(255,255,255,0.1),0_1px_2px_rgba(0,0,0,0.4)]">
    <div class="flex items-center justify-between gap-3 border-b border-default px-4.5 py-4">
      <span class="text-[13px]/5 font-medium text-highlighted">Release 4.2</span>
      <AvatarGroup :size="24" :max="4" :total="9" aria-label="9 people on this release">
        <Avatar :name="people[0].name" :src="people[0].src" />
        <Avatar kind="agent" seed="triage" name="Triage agent" working />
        <Avatar :name="people[1].name" :src="people[1].src" />
        <Avatar :name="people[2].name" />
        <Avatar :name="people[3].name" />
      </AvatarGroup>
    </div>

    <ul class="grid gap-3 px-4.5 py-4">
      <li v-for="p in people" :key="p.id" class="flex items-center gap-3">
        <Avatar :name="p.name" :src="'src' in p ? p.src : undefined" :status="'status' in p ? p.status : undefined" />
        <div class="min-w-0">
          <div class="truncate text-[13px]/5 font-medium text-highlighted">
            {{ p.name }}
          </div>
          <div class="truncate text-xs text-muted">
            {{ p.meta }}
          </div>
        </div>
      </li>
      <li class="flex items-center gap-3">
        <Avatar kind="agent" seed="triage" name="Triage agent" working />
        <div class="min-w-0">
          <div class="truncate text-[13px]/5 font-medium text-highlighted">
            Triage agent
          </div>
          <div class="truncate text-xs text-muted">
            Writing the summary for 14 tickets
          </div>
        </div>
      </li>
      <li class="flex items-center gap-3">
        <Avatar name="Northwind" shape="square" />
        <div class="min-w-0">
          <div class="truncate text-[13px]/5 font-medium text-highlighted">
            Northwind
          </div>
          <div class="truncate text-xs text-muted">
            Workspace · 24 members
          </div>
        </div>
      </li>
    </ul>

    <div class="flex flex-wrap items-center gap-3 border-t border-default px-4.5 py-3.5">
      <Avatar v-for="s in [20, 24, 32, 40] as const" :key="s" :size="s" :name="people[2].name" />
      <Avatar :size="32" kind="agent" seed="research" name="Research agent" color="#8a35d6" />
      <Avatar :size="32" />
    </div>
  </div>
</template>
