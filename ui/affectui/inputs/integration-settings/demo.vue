<script setup lang="ts">
import IntegrationSettings from './IntegrationSettings.vue'
</script>

<template>
  <div class="mx-auto w-full max-w-[560px] py-6">
    <IntegrationSettings
      name="Shopify store"
      :count="128"
      meta="Connected on March 4, 2026 at 09:12"
      :default-values="{ siteUrl: 'lumen-studio.com', timeZone: '(GMT +01:00) Berlin' }"
      site-hint="Your store's primary domain from Settings › Domains"
    >
      <template #logo>
        <UIcon name="i-logos-shopify" class="size-[22px]" />
      </template>
    </IntegrationSettings>
  </div>
</template>
