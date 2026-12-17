<script setup lang="ts">
// Small flags drawn at 20 × 14; codes without a drawing get a plain grey tile.
defineProps<{ code?: string }>()
</script>

<template>
  <svg class="br-flag" viewBox="0 0 20 14" aria-hidden="true">
    <template v-if="code === 'mx'">
      <rect width="7" height="14" fill="#006847" /><rect x="7" width="6" height="14" fill="#fff" /><rect x="13" width="7" height="14" fill="#ce1126" />
      <circle cx="10" cy="7" r="1.6" fill="#8c5a2b" />
    </template>
    <template v-else-if="code === 'us'">
      <rect width="20" height="14" fill="#fff" />
      <path d="M0 0h20v1.08H0zM0 2.15h20v1.08H0zM0 4.3h20v1.08H0zM0 6.46h20v1.08H0zM0 8.62h20v1.08H0zM0 10.77h20v1.08H0zM0 12.92h20V14H0z" fill="#b22234" />
      <rect width="8.5" height="7.54" fill="#3c3b6e" />
    </template>
    <template v-else-if="code === 'ar'">
      <rect width="20" height="14" fill="#74acdf" /><rect y="4.67" width="20" height="4.67" fill="#fff" />
      <circle cx="10" cy="7" r="1.5" fill="#f6b40e" />
    </template>
    <template v-else-if="code === 'cn'">
      <rect width="20" height="14" fill="#ee1c25" />
      <path d="M4 1.6l.9 2.6h2.7l-2.2 1.6.85 2.6L4 6.8 1.75 8.4l.85-2.6L.4 4.2h2.7z" fill="#ffff00" />
      <circle cx="8.3" cy="1.8" r=".55" fill="#ffff00" /><circle cx="9.4" cy="3.6" r=".55" fill="#ffff00" /><circle cx="9.4" cy="5.8" r=".55" fill="#ffff00" /><circle cx="8.3" cy="7.4" r=".55" fill="#ffff00" />
    </template>
    <template v-else-if="code === 'in'">
      <rect width="20" height="4.67" fill="#ff9933" /><rect y="4.67" width="20" height="4.67" fill="#fff" /><rect y="9.33" width="20" height="4.67" fill="#138808" />
      <circle cx="10" cy="7" r="1.6" fill="none" stroke="#000080" stroke-width=".6" />
    </template>
    <template v-else-if="code === 'es'">
      <rect width="20" height="14" fill="#aa151b" /><rect y="3.5" width="20" height="7" fill="#f1bf00" />
      <rect x="4.5" y="5.2" width="2.4" height="3.6" rx=".5" fill="#aa151b" />
    </template>
    <template v-else-if="code === 'de'">
      <rect width="20" height="4.67" fill="#000" /><rect y="4.67" width="20" height="4.67" fill="#dd0000" /><rect y="9.33" width="20" height="4.67" fill="#ffce00" />
    </template>
    <template v-else-if="code === 'lk'">
      <rect width="20" height="14" fill="#ffbe29" />
      <rect x="1" y="1" width="2.6" height="12" fill="#00534e" /><rect x="3.6" y="1" width="2.6" height="12" fill="#eb7400" />
      <rect x="7.2" y="1" width="11.8" height="12" fill="#8d153a" />
      <path d="M10 9.8c1-1.6 3.2-1.8 4.4-3.8.6 1.2.3 2.6.8 3.8z" fill="#ffbe29" />
    </template>
    <template v-else-if="code === 'th'">
      <rect width="20" height="14" fill="#a51931" /><rect y="2.33" width="20" height="9.33" fill="#f4f5f8" /><rect y="4.67" width="20" height="4.67" fill="#2d2a4a" />
    </template>
    <template v-else-if="code === 'br'">
      <rect width="20" height="14" fill="#009b3a" />
      <path d="M10 1.6L18 7l-8 5.4L2 7z" fill="#fedf00" />
      <circle cx="10" cy="7" r="2.9" fill="#002776" />
      <path d="M7.2 6.3c1.9-.5 3.9-.2 5.6.9" fill="none" stroke="#fff" stroke-width=".5" />
    </template>
    <template v-else-if="code === 'ch'">
      <rect width="20" height="14" fill="#da291c" />
      <path d="M8.75 3h2.5v2.75H14v2.5h-2.75V11h-2.5V8.25H6v-2.5h2.75z" fill="#fff" />
    </template>
    <template v-else-if="code === 'gb'">
      <rect width="20" height="14" fill="#012169" />
      <path d="M0 0l20 14M20 0L0 14" stroke="#fff" stroke-width="2.8" />
      <path d="M0 0l20 14M20 0L0 14" stroke="#c8102e" stroke-width="1" />
      <path d="M10 0v14M0 7h20" stroke="#fff" stroke-width="4" />
      <path d="M10 0v14M0 7h20" stroke="#c8102e" stroke-width="2.2" />
    </template>
    <template v-else-if="code === 'fr'">
      <rect width="6.67" height="14" fill="#002395" /><rect x="6.67" width="6.67" height="14" fill="#fff" /><rect x="13.33" width="6.67" height="14" fill="#ed2939" />
    </template>
    <template v-else-if="code === 'jp'">
      <rect width="20" height="14" fill="#fff" /><circle cx="10" cy="7" r="4.2" fill="#bc002d" />
    </template>
    <template v-else-if="code === 'ca'">
      <rect width="20" height="14" fill="#fff" /><rect width="5" height="14" fill="#d80621" /><rect x="15" width="5" height="14" fill="#d80621" />
      <path d="M10 2.6l.9 1.7.9-.4-.4 2.4 1.4-1.2.3.8 1.2-.2-.4 1.3.6.3L12 8.9l.2.9H10.3V11.6h-.6V9.8H7.8l.2-.9-2.5-1.6.6-.3-.4-1.3 1.2.2.3-.8 1.4 1.2-.4-2.4.9.4z" fill="#d80621" />
    </template>
    <template v-else-if="code === 'au'">
      <rect width="20" height="14" fill="#012169" />
      <g>
        <path d="M0 0l10 7M10 0L0 7" stroke="#fff" stroke-width="1.4" />
        <path d="M0 0l10 7M10 0L0 7" stroke="#c8102e" stroke-width=".5" />
        <path d="M5 0v7M0 3.5h10" stroke="#fff" stroke-width="2" />
        <path d="M5 0v7M0 3.5h10" stroke="#c8102e" stroke-width="1.1" />
      </g>
      <circle cx="5" cy="10.6" r="1.2" fill="#fff" /><circle cx="15" cy="2.6" r=".6" fill="#fff" /><circle cx="12.6" cy="6" r=".6" fill="#fff" /><circle cx="17.4" cy="5.4" r=".6" fill="#fff" /><circle cx="15" cy="11.4" r=".7" fill="#fff" />
    </template>
    <rect v-else width="20" height="14" fill="currentColor" opacity=".18" />
  </svg>
</template>

<style>
.br-flag {
  flex: none;
  width: 16px;
  height: 11px;
  overflow: hidden;
  border-radius: 2.5px;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.14);
}
</style>
