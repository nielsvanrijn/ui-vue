import { setSpeed } from '../../ui/device'

/** `?speed=low` or `?speed=high` picks a version by hand, to compare them */
export default defineNuxtPlugin(() => {
  const asked = new URLSearchParams(location.search).get('speed')
  if (asked === 'low' || asked === 'high') setSpeed(asked)
})
