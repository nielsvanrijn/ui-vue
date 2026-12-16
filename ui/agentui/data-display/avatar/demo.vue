<script setup lang="ts">
import Avatar from './Avatar.vue'
import AvatarGroup from './AvatarGroup.vue'
import { man97, woman85 } from '../../portraits'

const people = [
  { id: 'u_mara', name: 'Mara Lindqvist', src: woman85, status: 'online', meta: 'Design lead' },
  { id: 'u_jonas', name: 'Jonas Weber', src: man97, status: 'away', meta: 'Reviewing PR #482' },
  { id: 'u_priya', name: 'Priya Raman', status: 'busy', meta: 'In a call until 15:30' },
  { id: 'u_chris', name: 'Christopher Montgomery III', meta: 'Joined yesterday' },
] as const
</script>

<template>
  <div class="avd-card">
    <div class="avd-head">
      <span class="avd-title">Release 4.2</span>
      <AvatarGroup :size="24" :max="4" :total="9" aria-label="9 people on this release">
        <Avatar :name="people[0].name" :src="people[0].src" />
        <Avatar kind="agent" seed="triage" name="Triage agent" />
        <Avatar :name="people[1].name" :src="people[1].src" />
        <Avatar :name="people[2].name" />
        <Avatar :name="people[3].name" />
      </AvatarGroup>
    </div>

    <ul class="avd-list">
      <li v-for="p in people" :key="p.id" class="avd-row">
        <Avatar :name="p.name" :src="'src' in p ? p.src : undefined" :status="'status' in p ? p.status : undefined" />
        <span class="avd-text">
          <span class="avd-title">{{ p.name }}</span>
          <span class="avd-meta">{{ p.meta }}</span>
        </span>
      </li>
      <li class="avd-row">
        <Avatar kind="agent" seed="triage" name="Triage agent" working />
        <span class="avd-text">
          <span class="avd-title">Triage agent</span>
          <span class="avd-meta">Writing the summary for 14 tickets</span>
        </span>
      </li>
      <li class="avd-row">
        <Avatar name="Northwind" shape="square" />
        <span class="avd-text">
          <span class="avd-title">Northwind</span>
          <span class="avd-meta">Workspace · 24 members</span>
        </span>
      </li>
    </ul>
  </div>
</template>

<style>
.avd-card {
  --avd-surface: #ffffff;
  --avd-ink: rgba(0, 0, 0, 0.88);
  --avd-muted: rgba(0, 0, 0, 0.45);
  --avd-line: rgba(0, 0, 0, 0.06);
  margin-inline: auto;
  width: 100%;
  max-width: 380px;
  overflow: hidden;
  border-radius: 10px;
  background: var(--avd-surface);
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
}
.dark .avd-card {
  --avd-surface: #1c1c1e;
  --avd-ink: rgba(255, 255, 255, 0.9);
  --avd-muted: rgba(255, 255, 255, 0.45);
  --avd-line: rgba(255, 255, 255, 0.08);
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
}
/* The rings around group faces and status dots cut out of the card, not the page */
.avd-card :is(.avt, .avt-group) { --avt-ring: var(--avd-surface); }
.avd-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 48px;
  padding: 0 16px;
  box-shadow: inset 0 -0.5px 0 var(--avd-line);
}
.avd-list { padding: 6px 0; }
.avd-row {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 48px;
  padding: 0 16px;
}
.avd-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.avd-text > * {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.avd-title {
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  color: var(--avd-ink);
}
.avd-meta {
  font-size: 12px;
  line-height: 16px;
  color: var(--avd-muted);
}
</style>
