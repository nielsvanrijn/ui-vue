// Demos switch the colour mode through the html class (they run without Nuxt too);
// this keeps @nuxtjs/color-mode's state, the header toggle and its storage in step.
export default defineNuxtPlugin(() => {
  const colorMode = useColorMode()
  const html = document.documentElement
  new MutationObserver(() => {
    const value = html.classList.contains('dark') ? 'dark' : 'light'
    if (!colorMode.forced && colorMode.value !== value) colorMode.preference = value
  }).observe(html, { attributes: true, attributeFilter: ['class'] })
})
