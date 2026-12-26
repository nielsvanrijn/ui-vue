<script setup lang="ts">
import { woman44 } from '../../../agentui/portraits'
import flagAu from './flag-au'
import Tag from './Tag.vue'
import TagGroup from './TagGroup.vue'
</script>

<template>
  <TagGroup label="Tags" size="md" class="mx-auto flex w-max gap-4">
    <Tag>Label</Tag>
    <Tag :avatar-src="flagAu">Label</Tag>
    <Tag :avatar-src="woman44">Label</Tag>
    <Tag dot>Label</Tag>
  </TagGroup>
</template>
