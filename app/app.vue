<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

const nav = computed<NavigationMenuItem[]>(() =>
  categoriesOf().flatMap(group => [
    { label: `${group.collection} · ${group.category}`, type: 'label' as const },
    ...group.entries.map(e => ({ label: e.name, to: `/${e.collection}/${e.slug}` })),
  ]),
)

useHead({ titleTemplate: t => (t ? `${t} · ui-vue` : 'ui-vue') })
</script>

<template>
  <UApp>
    <UHeader title="ui-vue" to="/" :ui="{ root: 'bg-(--aui-page)/75' }">
      <template #right>
        <UColorModeButton />
        <UButton
          icon="i-lucide-github"
          color="neutral"
          variant="ghost"
          to="https://github.com/nielsvanrijn/ui-vue"
          target="_blank"
          aria-label="GitHub"
        />
      </template>

      <template #body>
        <UNavigationMenu :items="nav" orientation="vertical" class="-mx-2.5" />
      </template>
    </UHeader>

    <UMain>
      <UContainer>
        <UPage>
          <template #left>
            <UPageAside>
              <UNavigationMenu :items="nav" orientation="vertical" class="-mx-2.5" />
            </UPageAside>
          </template>

          <NuxtPage />
        </UPage>
      </UContainer>
    </UMain>
  </UApp>
</template>
