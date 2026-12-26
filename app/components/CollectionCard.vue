<script setup lang="ts">
import Card from '../../ui/agentui/cards/card/Card.vue'
import CardHeader from '../../ui/agentui/cards/card/CardHeader.vue'
import CardFooter from '../../ui/agentui/cards/card/CardFooter.vue'
import Badge from '../../ui/agentui/data-display/badge/Badge.vue'
import GlassFolder from '../../ui/agentui/illustrations/glass-folder/GlassFolder.vue'

const props = defineProps<{ collection: Collection }>()

const categories = computed(() => treeOf(props.collection.id))
const total = computed(() => categories.value.reduce((n, c) => n + c.count, 0))
const progress = computed(() => progressOf(props.collection.id)?.all)
const percent = (share: number) => `${Math.round(share * 100)}%`
</script>

<template>
  <Card as="article" interactive class="clc">
    <div class="clc-stage">
      <!-- On the folder itself: its own root sets the default colour -->
      <GlassFolder :label="`${collection.name} collection`" :style="collection.accent ? { '--gfd-folder': collection.accent } : undefined" />
      <Badge class="absolute start-3 top-3" size="md" :icon="collection.icon">
        {{ total }} items
      </Badge>
    </div>

    <CardHeader :description="collection.description" title-as="h2">
      <template #title>
        <NuxtLink :to="`/${collection.id}`"><span class="text-base font-semibold">{{ collection.name }}</span></NuxtLink>
      </template>
    </CardHeader>

    <ul class="flex flex-wrap gap-1.5" aria-label="Categories">
      <li v-for="c in categories" :key="c.name" class="inline-flex items-center gap-1 rounded-md bg-elevated/60 px-1.5 py-0.5 text-xs text-muted ring ring-default">
        <UIcon :name="categoryIcon(c.name)" class="size-3.5 text-dimmed" />
        {{ c.name }}
        <span class="tabular-nums text-dimmed">{{ c.count }}</span>
      </li>
    </ul>

    <div v-if="progress" class="space-y-1.5">
      <div class="flex justify-between text-xs text-muted">
        <span>Rebuilt</span>
        <span class="tabular-nums"><span class="font-medium text-highlighted">{{ percent(progress.share) }}</span> · {{ progress.done + progress.partial }} / {{ progress.planned }}</span>
      </div>
      <div class="h-1.5 overflow-hidden rounded-full bg-accented" role="progressbar" :aria-valuenow="Math.round(progress.share * 100)" aria-valuemin="0" aria-valuemax="100" :aria-label="`${collection.name} rebuilt`">
        <div class="h-full rounded-full bg-inverted" :style="{ width: percent(progress.share) }" />
      </div>
    </div>

    <CardFooter v-if="collection.source">
      <span class="min-w-0">
        Unofficial remake of
        <ULink :to="collection.source.url" target="_blank" rel="noopener" class="font-medium text-default underline underline-offset-2">{{ collection.source.name }}</ULink>
        <template v-if="collection.source.author"> by {{ collection.source.author }}</template>
        <template v-if="collection.license"> · {{ collection.license.name }}</template>
      </span>
      <UIcon name="i-lucide-arrow-right" class="ms-auto size-4 text-dimmed" />
    </CardFooter>
  </Card>
</template>

<style>
.clc .clc-stage {
  position: relative;
  margin: calc(var(--crd-pad) * -1) calc(var(--crd-pad) * -1) 4px;
  border-radius: var(--crd-radius) var(--crd-radius) 0 0;
  background: var(--aui-stage);
  box-shadow: inset 0 -1px 0 var(--ui-border);
  overflow: hidden;
}
</style>
