<script lang="ts">
export type ProjectFlowTool = 'slack' | 'gmail' | 'figma' | 'framer' | 'clickup'

// Logo and its box inside the 53.8px tile
const TOOLS: Record<ProjectFlowTool, { icon: string, w: number, h: number }> = {
  slack: { icon: 'i-logos-slack-icon', w: 29.5, h: 29.5 },
  gmail: { icon: 'i-logos-google-gmail', w: 30.8, h: 24.5 },
  figma: { icon: 'i-logos-figma', w: 22.8, h: 34.2 },
  framer: { icon: 'i-simple-icons-framer', w: 26, h: 26 },
  clickup: { icon: 'i-logos-clickup-icon', w: 27, h: 32 },
}

const W = 2312
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue'

export interface ProjectFlowProps {
  /** Light or dark cards; left out it follows a `.dark` ancestor */
  theme?: 'light' | 'dark'
  /** Accessible description of the scene */
  label?: string
  /** Three portraits (square image URLs): the yellow, purple and pink team member */
  avatars?: [string, string, string]
  /** Iconify name of the client's logo */
  clientIcon?: string
}

const props = withDefaults(defineProps<ProjectFlowProps>(), {
  theme: undefined,
  label: 'A client task branching into subtasks and assigned roles',
  avatars: undefined,
  clientIcon: 'i-hugeicons-loader-pinwheel',
})

const maskId = `pf${useId().replace(/[^\w-]/g, '')}`
const root = useTemplateRef<HTMLElement>('root')
const scale = ref(0)
const started = ref(false)
let resize: ResizeObserver | undefined
let view: IntersectionObserver | undefined

onMounted(() => {
  if (!root.value) return
  resize = new ResizeObserver(([entry]) => {
    if (entry) scale.value = entry.contentRect.width / W
  })
  resize.observe(root.value)
  // The scene plays once, from the moment it scrolls into view
  view = new IntersectionObserver((entries) => {
    if (entries.some(e => e.isIntersecting)) {
      started.value = true
      view?.disconnect()
    }
  }, { threshold: 0.3 })
  view.observe(root.value)
})
onBeforeUnmount(() => {
  resize?.disconnect()
  view?.disconnect()
})

const people = ['yellow', 'purple', 'pink'] as const
function avatar(i: 0 | 1 | 2) {
  return props.avatars?.[i]
}
</script>

<template>
  <div
    ref="root"
    class="ui-pf"
    :data-theme="theme"
    role="img"
    :aria-label="label"
  >
    <div
      v-if="started && scale"
      class="pf-stage"
      aria-hidden="true"
      :style="{ transform: `scale(${scale})` }"
    >
      <!-- Task -->
      <div class="pf-g pf-g-task">
        <div class="pf-card pf-shadow-md" style="left: 841px; top: 359px; width: 584px; height: 281px" />
        <p class="pf-abs pf-title" style="left: 884.66px; top: 409px">
          Task: Web Design
        </p>
        <p class="pf-abs pf-sub" style="left: 885px; top: 462.87px">
          Assigned to
        </p>
        <div class="pf-abs pf-row" style="left: 1035.71px; top: 451.1px; gap: 6px">
          <span v-for="i in ([0, 1] as const)" :key="i" class="pf-avatar" :class="`pf-${people[i]}`">
            <img v-if="avatar(i)" :src="avatar(i)" alt="">
            <UIcon v-else name="i-hugeicons-user" class="pf-avatar-icon" />
          </span>
        </div>
        <div class="pf-abs pf-tech" style="left: 882.57px; top: 525.76px">
          <span class="pf-pill">Tech-Stack</span>
          <span v-for="t in (['slack', 'gmail', 'figma', 'framer', 'clickup'] as const)" :key="t" class="pf-icon" :class="`pf-${t}`">
            <span class="pf-ring" />
            <span class="pf-glow" />
            <span class="pf-tile"><UIcon :name="TOOLS[t].icon" :style="{ width: `${TOOLS[t].w}px`, height: `${TOOLS[t].h}px` }" /></span>
          </span>
        </div>
      </div>

      <!-- Subtasks, dragged in by the hand -->
      <div class="pf-g pf-g-addon">
        <div class="pf-g pf-addon-pulse">
          <div class="pf-g pf-addon-veil">
            <div class="pf-unit" style="left: 264.75px; top: 816.85px; width: 702px; height: 340px">
              <div class="pf-card" style="left: 0; top: 0; width: 702px; height: 340px" />
              <p class="pf-abs pf-title" style="left: 43.66px; top: 50px">
                Subtasks: List Below
              </p>
              <p class="pf-abs pf-sub" style="left: 44px; top: 103.87px">
                Assigned to
              </p>
              <div class="pf-abs pf-row" style="left: 194.71px; top: 92.1px; gap: 6px">
                <span v-for="i in ([0, 1, 2] as const)" :key="i" class="pf-avatar" :class="`pf-${people[i]}`">
                  <img v-if="avatar(i)" :src="avatar(i)" alt="">
                  <UIcon v-else name="i-hugeicons-user" class="pf-avatar-icon" />
                </span>
              </div>
            </div>
            <div class="pf-unit" style="left: 293.34px; top: 973.67px; width: 644.82px; height: 281px">
              <div class="pf-card" style="left: 0; top: 0; width: 644.82px; height: 281px" />
              <p class="pf-abs pf-title" style="left: 43.66px; top: 50px">
                Subtask 1: Create Wireframe
              </p>
              <p class="pf-abs pf-sub" style="left: 44px; top: 103.87px">
                Assigned to
              </p>
              <span class="pf-abs pf-avatar pf-purple" style="left: 194.71px; top: 92.1px">
                <img v-if="avatar(1)" :src="avatar(1)" alt="">
                <UIcon v-else name="i-hugeicons-user" class="pf-avatar-icon" />
              </span>
              <div class="pf-abs pf-tech" style="left: 41.57px; top: 166.76px">
                <span class="pf-pill">Tech-Stack</span>
                <span v-for="t in (['slack', 'gmail', 'figma', 'framer'] as const)" :key="t" class="pf-icon" :class="`pf-${t}`">
                  <span class="pf-ring" />
                  <span class="pf-glow" />
                  <span class="pf-tile"><UIcon :name="TOOLS[t].icon" :style="{ width: `${TOOLS[t].w}px`, height: `${TOOLS[t].h}px` }" /></span>
                </span>
              </div>
            </div>
            <div class="pf-abs pf-hand" style="left: 759px; top: 762.73px; width: 167px; height: 167px">
              <svg class="pf-hand-grab" viewBox="0 0 32 32">
                <path d="M8.6 15.2v-3a2.2 2.2 0 0 1 4.4 0V11a2.2 2.2 0 0 1 4.4 0v.3a2.2 2.2 0 0 1 4.4 0v.7a2.2 2.2 0 0 1 4.4 0v7.2c0 5.2-3.6 8.6-8.6 8.6h-1.2c-2.9 0-4.8-1.3-6.4-3.4l-3.3-4.4a2.1 2.1 0 0 1 3.2-2.7l.7.8Z" />
                <path d="M13 11.6v4.2M17.4 11.3v4.4M21.8 12v4.1" />
              </svg>
              <svg class="pf-hand-open" viewBox="0 0 32 32">
                <path d="M8.6 17.4V9.2a2.2 2.2 0 0 1 4.4 0v-3a2.2 2.2 0 0 1 4.4 0V7a2.2 2.2 0 0 1 4.4 0v3a2.2 2.2 0 0 1 4.4 0v9.2c0 5.2-3.6 8.6-8.6 8.6h-1.2c-2.9 0-4.8-1.3-6.4-3.4L5 20a2.1 2.1 0 0 1 3.2-2.7l.4.1Z" />
                <path d="M13 9.2v6.6M17.4 7v8.8M21.8 10v5.8" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      <!-- Client -->
      <div class="pf-g pf-g-client">
        <div class="pf-card pf-shadow-sm" style="left: 807px; top: 152px; width: 652px; height: 138px" />
        <div class="pf-vline" style="left: 1158px; top: 191px" />
        <p class="pf-abs pf-sub" style="left: 1181px; top: 208px">
          Onboarded: 25 Jun
        </p>
        <div class="pf-abs pf-row" style="left: 850.66px; top: 189px; gap: 10px">
          <p class="pf-title">
            Client:
          </p>
          <span class="pf-client-icon"><span class="pf-ring" /><span class="pf-glow" /><span class="pf-face"><UIcon :name="clientIcon" /></span></span>
          <p class="pf-title">
            Unify
          </p>
        </div>
      </div>

      <!-- Client notes -->
      <div class="pf-g pf-g-notes">
        <div class="pf-card pf-shadow-sm" style="left: 1493px; top: 428px; width: 615px; height: 138px" />
        <p class="pf-abs pf-sub" style="left: 1857px; top: 485px">
          Updated: Today
        </p>
        <p class="pf-abs pf-title" style="left: 1603px; top: 478px">
          Client Notes
        </p>
        <span class="pf-abs pf-client-icon" style="left: 1531px; top: 465px"><span class="pf-ring" /><span class="pf-glow" /><span class="pf-face"><UIcon :name="clientIcon" /></span></span>
        <div class="pf-vline" style="left: 1836px; top: 467px" />
      </div>

      <!-- Roles -->
      <div
        v-for="(role, r) in [
          { title: 'Project Manager', sub: 'Managing Project Progress', person: 0 as const, tools: ['slack', 'gmail', 'clickup'] as const },
          { title: 'UX Designer', sub: 'Designing UX Elements', person: 1 as const, tools: ['slack', 'figma', 'framer'] as const },
        ]"
        :key="role.title"
        class="pf-g"
        :class="r ? 'pf-g-ux' : 'pf-g-pm'"
      >
        <div class="pf-card pf-shadow-md" :style="{ left: '1335px', top: `${910 + r * 325}px`, width: '584px', height: '281px' }" />
        <p class="pf-abs pf-title" :style="{ left: '1501.94px', top: `${973.97 + r * 325}px` }">
          {{ role.title }}
        </p>
        <p class="pf-abs pf-sub" :style="{ left: '1501.29px', top: `${1020.84 + r * 325}px` }">
          {{ role.sub }}
        </p>
        <span class="pf-abs pf-avatar pf-avatar-lg" :class="`pf-${people[role.person]}`" :style="{ left: '1376.57px', top: `${958.57 + r * 325}px` }">
          <img v-if="avatar(role.person)" :src="avatar(role.person)" alt="">
          <UIcon v-else name="i-hugeicons-user" class="pf-avatar-icon" />
        </span>
        <div class="pf-abs pf-tech" :style="{ left: '1376.57px', top: `${1079.76 + r * 325}px` }">
          <span class="pf-pill">Tech-Stack</span>
          <span v-for="t in role.tools" :key="t" class="pf-icon" :class="`pf-${t}`">
            <span class="pf-ring" />
            <span class="pf-glow" />
            <span class="pf-tile"><UIcon :name="TOOLS[t].icon" :style="{ width: `${TOOLS[t].w}px`, height: `${TOOLS[t].h}px` }" /></span>
          </span>
        </div>
      </div>

      <!-- Connectors -->
      <svg class="pf-abs pf-svg" style="left: 1121px; top: 626px" width="517" height="285" viewBox="0 0 517 285">
        <path class="pf-draw" style="animation-duration: 0.6s; animation-delay: 1.5s" pathLength="1" d="M12 21V56C12 78.09 29.91 96 52 96H474.5C496.59 96 514.5 113.91 514.5 136V285" />
        <circle class="pf-dot" style="animation-delay: 1.3s" cx="12" cy="12" r="9" />
      </svg>
      <svg class="pf-abs pf-svg" style="left: 600px; top: 626px" width="545" height="195" viewBox="0 0 545 195">
        <path class="pf-draw" style="animation-duration: 0.45s; animation-delay: 5.05s" pathLength="1" d="M533 21V56C533 78.09 515.09 96 493 96H55.75C33.66 96 15.75 113.91 15.75 136V190.85" />
      </svg>
      <svg class="pf-abs pf-svg" style="left: 1121px; top: 277px" width="24" height="82" viewBox="0 0 24 82">
        <path class="pf-draw" style="animation-duration: 0.3s; animation-delay: 0.6s" pathLength="1" d="M12.5 13V82" />
        <circle class="pf-dot" style="animation-delay: 0.45s" cx="12" cy="12" r="9" />
      </svg>
      <svg class="pf-abs pf-svg" style="left: 1615px; top: 1176px" width="24" height="59" viewBox="0 0 24 59">
        <path class="pf-draw" style="animation-duration: 0.25s; animation-delay: 2.65s" pathLength="1" d="M12.5 13V59" />
        <circle class="pf-dot" style="animation-delay: 2.5s" cx="12" cy="12" r="9" />
      </svg>
      <svg class="pf-abs pf-svg" style="left: 1411px; top: 487px" width="82" height="24" viewBox="0 0 82 24">
        <path class="pf-draw" style="animation-duration: 0.3s; animation-delay: 1.5s" pathLength="1" d="M13 12H82" />
        <circle class="pf-dot" style="animation-delay: 1.3s" cx="12" cy="12" r="9" />
      </svg>

      <div class="pf-g pf-g-roles">
        <div class="pf-card pf-shadow-sm" style="left: 1497px; top: 783px; width: 272px; height: 89px; border-radius: 24px" />
        <p class="pf-abs pf-roles">
          Assigned Roles
        </p>
      </div>

      <!-- Dashed guide the subtasks follow -->
      <svg class="pf-abs pf-svg" style="left: 662px; top: 686px" width="473" height="109" viewBox="0 0 473.13 108.52">
        <defs>
          <mask :id="maskId" maskUnits="userSpaceOnUse" x="-10" y="-10" width="493" height="128">
            <path class="pf-draw pf-guide-mask" pathLength="1" d="M471.09 0.1C473.09 39.6 401.59 67.1 343.09 69.6C284.59 72.1 224.59 22.6 147.59 20.1C70.59 17.6 10.59 55.6 9.59 96.1" />
          </mask>
        </defs>
        <path :mask="`url(#${maskId})`" class="pf-guide" d="M471.09 0.1C473.09 39.6 401.59 67.1 343.09 69.6C284.59 72.1 224.59 22.6 147.59 20.1C70.59 17.6 10.59 55.6 9.59 96.1" />
        <path class="pf-arrow-head" d="M18.48 93.1L8.76 105.47L1.47 91.41" />
      </svg>

      <div class="pf-edge pf-edge-1" />
      <div class="pf-edge pf-edge-2" />
    </div>
  </div>
</template>

<style>
.ui-pf {
  --pf-card-bg: #fff;
  --pf-card-border: 2px solid #efeeee;
  --pf-title: #1b1b1b;
  --pf-sub: #989898;
  --pf-pill-bg: #fdf7e8;
  --pf-pill-ring: inset 0 0 0 1.723px #ffebb9;
  --pf-pill-text: #bf9221;
  --pf-pill-weight: 500;
  --pf-vline: #e8e8e8;
  --pf-yellow: #fdf7e8;
  --pf-purple: #f0e8fd;
  --pf-pink: #fde8e8;
  --pf-avatar-icon: rgb(0 0 0 / 0.35);
  --pf-ci-ring: rgb(189 189 189 / 0.2);
  --pf-ci-glow: rgb(190 190 190 / 0.6);
  --pf-ci-face: linear-gradient(#fff 25%, #f8f8f8 99.8%);
  --pf-ci-logo: #3f3f46;
  --pf-icon-pad: 6px;
  --pf-icon-gap: 6px;
  --pf-tile-shadow: none;
  position: relative;
  width: 100%;
  aspect-ratio: 2312 / 1644;
  overflow: hidden;
  font-family: inherit;
}

.dark .ui-pf:not([data-theme="light"]),
.ui-pf[data-theme="dark"] {
  --pf-card-bg: #1a1a1a;
  --pf-card-border: 3.762px solid #202020;
  --pf-title: #fff;
  --pf-sub: rgb(255 255 255 / 0.6);
  --pf-pill-bg: #352d19;
  --pf-pill-ring: none;
  --pf-pill-text: #eeb629;
  --pf-pill-weight: 400;
  --pf-vline: rgb(255 255 255 / 0.8);
  --pf-yellow: #352d19;
  --pf-purple: #2e2653;
  --pf-pink: #59274b;
  --pf-avatar-icon: rgb(255 255 255 / 0.45);
  --pf-ci-ring: rgb(218 218 218 / 0.2);
  --pf-ci-glow: rgb(0 0 0 / 0.6);
  --pf-ci-face: #292929;
  --pf-ci-logo: #ededed;
  --pf-icon-pad: 3.9px;
  --pf-icon-gap: 8px;
  --pf-tile-shadow: 0 37px 10px rgb(0 0 0 / 0), 0 24px 9px rgb(0 0 0 / 0.03), 0 13px 8px rgb(0 0 0 / 0.1), 0 6px 6px rgb(0 0 0 / 0.17), 0 1px 3px rgb(0 0 0 / 0.2);
}

.ui-pf .pf-stage {
  position: absolute;
  left: 0;
  top: 0;
  width: 2312px;
  height: 1644px;
  overflow: hidden;
  transform-origin: 0 0;
}
.ui-pf p { margin: 0; }
.ui-pf .pf-abs, .ui-pf .pf-card, .ui-pf .pf-vline, .ui-pf .pf-unit { position: absolute; }
.ui-pf .pf-g { position: absolute; inset: 0; }
.ui-pf .pf-row { display: flex; align-items: center; }
.ui-pf .pf-svg { display: block; overflow: visible; fill: none; }

/* Edges soften into the page colour */
.ui-pf .pf-edge {
  position: absolute;
  inset: 0;
  z-index: 50;
  pointer-events: none;
  backdrop-filter: blur(4px);
  mask-image: radial-gradient(1069.15px 822px, transparent 50.5%, #000 100%);
}
.ui-pf .pf-edge-1 { background: color-mix(in srgb, var(--ui-pf-fade, var(--ui-bg)) 2%, transparent); }
.ui-pf .pf-edge-2 { background: color-mix(in srgb, var(--ui-pf-fade, var(--ui-bg)) 70%, transparent); }

.ui-pf .pf-card {
  background: var(--pf-card-bg);
  border: var(--pf-card-border);
  border-radius: 37.618px;
}
.ui-pf .pf-shadow-sm { box-shadow: 0 28px 8px rgb(0 0 0 / 0), 0 18px 7px rgb(0 0 0 / 0.01), 0 10px 6px rgb(0 0 0 / 0.02), 0 5px 5px rgb(0 0 0 / 0.03), 0 1px 2px rgb(0 0 0 / 0.04); }
.ui-pf .pf-shadow-md { box-shadow: 0 56px 16px rgb(0 0 0 / 0), 0 36px 14px rgb(0 0 0 / 0.01), 0 20px 12px rgb(0 0 0 / 0.02), 0 9px 9px rgb(0 0 0 / 0.03), 0 2px 5px rgb(0 0 0 / 0.04); }

.ui-pf .pf-title {
  font-weight: 500;
  font-size: 37.618px;
  line-height: 37.618px;
  letter-spacing: -0.7524px;
  color: var(--pf-title);
  white-space: nowrap;
}
.ui-pf .pf-sub {
  font-size: 26.333px;
  line-height: 26.333px;
  letter-spacing: -0.5267px;
  color: var(--pf-sub);
  white-space: nowrap;
}
.ui-pf .pf-roles {
  left: 1633px;
  top: 814px;
  transform: translateX(-50%);
  font-weight: 500;
  font-size: 26.333px;
  line-height: 26.333px;
  letter-spacing: -0.2633px;
  color: var(--pf-sub);
  white-space: nowrap;
}
.ui-pf .pf-vline { width: 2px; height: 60px; background: var(--pf-vline); }

.ui-pf .pf-tech { display: flex; align-items: center; gap: var(--pf-icon-gap); }
.ui-pf .pf-pill {
  flex: none;
  margin-right: calc(8px - var(--pf-icon-gap));
  padding: 13.085px 17.229px;
  border-radius: 68.914px;
  background: var(--pf-pill-bg);
  box-shadow: var(--pf-pill-ring);
  font-weight: var(--pf-pill-weight);
  font-size: 20.674px;
  line-height: 20.674px;
  letter-spacing: -0.4135px;
  color: var(--pf-pill-text);
  white-space: nowrap;
}

/* Tool tile: a soft ring, a coloured glow underneath and the logo tile */
.ui-pf .pf-icon {
  position: relative;
  flex: none;
  width: calc(53.811px + 2 * var(--pf-icon-pad));
  height: calc(53.811px + 2 * var(--pf-icon-pad));
}
.ui-pf .pf-icon .pf-ring {
  position: absolute;
  inset: 0;
  border-radius: calc(12.729px + var(--pf-icon-pad));
  background: var(--pf-ring);
  backdrop-filter: blur(0.889px);
}
.ui-pf .pf-icon .pf-glow {
  position: absolute;
  left: calc(var(--pf-icon-pad) + 1px);
  top: calc(var(--pf-icon-pad) + 48.6px);
  width: 53.664px;
  height: 10.6px;
  border-radius: 12.729px;
  background: var(--pf-glow);
  filter: blur(9.441px);
}
.ui-pf .pf-icon .pf-tile {
  position: absolute;
  left: var(--pf-icon-pad);
  top: var(--pf-icon-pad);
  display: grid;
  place-items: center;
  width: 53.811px;
  height: 53.811px;
  border-radius: 12.729px;
  overflow: hidden;
  background: var(--pf-tile);
  box-shadow: var(--pf-shadow, none);
}
.ui-pf .pf-slack { --pf-ring: rgb(75 20 75 / 0.1); --pf-glow: rgb(75 20 75 / 0.6); --pf-tile: #4b144b; }
.ui-pf .pf-gmail { --pf-ring: #f6f6f6; --pf-glow: rgb(120 120 120 / 0.4); --pf-tile: #fff; --pf-shadow: var(--pf-tile-shadow); }
.ui-pf .pf-figma { --pf-ring: linear-gradient(rgb(41 44 46 / 0.1) 4.6%, rgb(0 0 0 / 0.1) 86.3%); --pf-glow: rgb(68 68 68 / 0.6); --pf-tile: linear-gradient(#292c2e, #000); }
.ui-pf .pf-framer { --pf-ring: linear-gradient(rgb(35 207 253 / 0.1) 4.6%, rgb(32 78 215 / 0.1) 86.3%); --pf-glow: rgb(17 62 244 / 0.6); --pf-tile: linear-gradient(160deg, #23cffd 4.6%, #204ed7 86.3%); color: #fff; }
.ui-pf .pf-clickup { --pf-ring: linear-gradient(rgb(255 103 119 / 0.1) 4.6%, rgb(102 134 251 / 0.1) 86.3%); --pf-glow: rgb(255 100 122 / 0.4); --pf-tile: #fff; --pf-shadow: var(--pf-tile-shadow); }
:is(.dark .ui-pf:not([data-theme="light"]), .ui-pf[data-theme="dark"]) .pf-slack { --pf-ring: rgb(75 20 75 / 0.2); }
:is(.dark .ui-pf:not([data-theme="light"]), .ui-pf[data-theme="dark"]) .pf-gmail { --pf-ring: rgb(153 153 153 / 0.2); --pf-glow: rgb(0 0 0 / 0.6); --pf-tile: #292929; }
:is(.dark .ui-pf:not([data-theme="light"]), .ui-pf[data-theme="dark"]) .pf-figma { --pf-ring: rgb(124 124 124 / 0.2); --pf-glow: rgb(0 0 0 / 0.6); }
:is(.dark .ui-pf:not([data-theme="light"]), .ui-pf[data-theme="dark"]) .pf-framer { --pf-ring: rgb(11 139 248 / 0.2); --pf-glow: rgb(11 139 248 / 0.6); }
:is(.dark .ui-pf:not([data-theme="light"]), .ui-pf[data-theme="dark"]) .pf-clickup { --pf-ring: rgb(168 168 168 / 0.2); --pf-glow: rgb(0 0 0 / 0.6); --pf-tile: #292929; }

.ui-pf .pf-client-icon { position: relative; display: block; flex: none; width: 61.615px; height: 63.6px; }
.ui-pf .pf-client-icon .pf-ring {
  position: absolute;
  inset: 0 0 auto;
  height: 61.615px;
  border-radius: 14.964px;
  background: var(--pf-ci-ring);
  backdrop-filter: blur(0.889px);
}
.ui-pf .pf-client-icon .pf-glow {
  position: absolute;
  left: 4.64px;
  top: 53px;
  width: 53.664px;
  height: 10.6px;
  border-radius: 12.729px;
  background: var(--pf-ci-glow);
  filter: blur(9.441px);
}
.ui-pf .pf-client-icon .pf-face {
  position: absolute;
  left: 4.32px;
  top: 4.32px;
  display: grid;
  place-items: center;
  width: 53.811px;
  height: 53.811px;
  border-radius: 12.729px;
  background: var(--pf-ci-face);
  color: var(--pf-ci-logo);
}
.ui-pf .pf-client-icon .pf-face > * { width: 26px; height: 26px; }

.ui-pf .pf-avatar {
  display: grid;
  flex: none;
  place-items: center;
  width: 50.285px;
  height: 50.285px;
  padding: 8.381px;
  border-radius: 9999px;
}
.ui-pf .pf-avatar img { width: 100%; height: 100%; border-radius: 9999px; object-fit: cover; }
.ui-pf .pf-avatar-lg { width: 106.237px; height: 106.237px; padding: 17.706px; }
.ui-pf .pf-avatar-icon { width: 70%; height: 70%; color: var(--pf-avatar-icon); }
.ui-pf .pf-yellow { background: var(--pf-yellow); }
.ui-pf .pf-purple { background: var(--pf-purple); }
.ui-pf .pf-pink { background: var(--pf-pink); }

.ui-pf .pf-draw { stroke: #82bcff; stroke-width: 5px; stroke-dasharray: 1 1; stroke-dashoffset: 1; animation: ui-pf-draw-line 0.3s ease-in-out both; }
.ui-pf .pf-dot { fill: #fff; stroke: #82bcff; stroke-width: 6px; animation: ui-pf-fade-in 0.2s ease-out both; }
.ui-pf .pf-guide { stroke: #82bcff; stroke-width: 4px; stroke-dasharray: 10 10; }
.ui-pf .pf-guide-mask {
  stroke: #fff;
  stroke-width: 16px;
  animation: ui-pf-draw-line 0.75s cubic-bezier(0.2, 0.75, 0.25, 1) 3.4s both, ui-pf-undraw-line 0.5s ease-in 4.8s both;
}
.ui-pf .pf-arrow-head { stroke: #82bcff; stroke-width: 3.3px; animation: ui-pf-fade-in 0.15s ease-out 4.05s both, ui-pf-fade-out 0.25s ease-out 5.15s both; }

/* Build-up */
.ui-pf .pf-g-client { animation: ui-pf-slide-down 0.55s cubic-bezier(0.22, 0.8, 0.36, 1) both; }
.ui-pf .pf-g-task { animation: ui-pf-fade-up 0.45s cubic-bezier(0.22, 0.8, 0.36, 1) 0.85s both; }
.ui-pf .pf-g-notes { animation: ui-pf-fade-up 0.45s cubic-bezier(0.22, 0.8, 0.36, 1) 1.75s both; }
.ui-pf .pf-g-roles { animation: ui-pf-fade-in 0.4s ease-out 1.8s both; }
.ui-pf .pf-g-pm { animation: ui-pf-fade-up 0.45s cubic-bezier(0.22, 0.8, 0.36, 1) 2.1s both; }
.ui-pf .pf-g-ux { animation: ui-pf-fade-up 0.45s cubic-bezier(0.22, 0.8, 0.36, 1) 2.9s both; }

/* Drag in, drop, let go */
.ui-pf .pf-g-addon { z-index: 55; animation: ui-pf-drag-in 0.75s cubic-bezier(0.2, 0.75, 0.25, 1) 3.4s both; }
.ui-pf .pf-addon-pulse { transform-origin: 615px 1025px; animation: ui-pf-drop-pulse 0.45s ease-in-out 4.18s both; }
.ui-pf .pf-addon-veil { filter: blur(2.2px); opacity: 0.82; animation: ui-pf-clear-veil 0.45s ease-out 4.18s both; }
.ui-pf .pf-unit { transform: rotate(6.86deg); animation: ui-pf-straighten 0.45s cubic-bezier(0.3, 0.9, 0.35, 1) 4.18s both; }
.ui-pf .pf-unit .pf-card {
  box-shadow: 0 388px 109px rgb(0 0 0 / 0), 0 248px 99px rgb(0 0 0 / 0.01), 0 140px 84px rgb(0 0 0 / 0.03), 0 62px 62px rgb(0 0 0 / 0.05), 0 16px 34px rgb(0 0 0 / 0.06);
  animation: ui-pf-settle-shadow 0.45s cubic-bezier(0.3, 0.9, 0.35, 1) 4.18s both;
}
.ui-pf .pf-hand { transform: rotate(-0.85deg); animation: ui-pf-hand-away 0.45s cubic-bezier(0.5, 0, 0.75, 0.6) 4.63s both; }
.ui-pf .pf-hand svg { position: absolute; overflow: visible; fill: #fff; stroke: #000; stroke-width: 1.3px; stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 2px 3px rgb(0 0 0 / 0.25)); }
.ui-pf .pf-hand-grab { inset: 0; width: 100%; height: 100%; animation: ui-pf-fade-out 0.08s linear 4.33s both; }
.ui-pf .pf-hand-open { left: 6px; top: -7px; width: 174px; height: 174px; opacity: 0; animation: ui-pf-fade-in 0.08s linear 4.33s both; }

@keyframes ui-pf-slide-down { from { opacity: 0; transform: translateY(-34px); } to { opacity: 1; transform: none; } }
@keyframes ui-pf-fade-up { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
@keyframes ui-pf-fade-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes ui-pf-fade-out { to { opacity: 0; } }
@keyframes ui-pf-draw-line { to { stroke-dashoffset: 0; } }
@keyframes ui-pf-undraw-line { to { stroke-dashoffset: -1; } }
@keyframes ui-pf-drag-in {
  0% { opacity: 0; transform: translate(-300px, 340px); }
  20% { opacity: 1; }
  100% { opacity: 1; transform: none; }
}
@keyframes ui-pf-drop-pulse {
  0% { transform: scale(1); }
  35% { transform: scale(0.955); }
  70% { transform: scale(1.02); }
  100% { transform: scale(1); }
}
@keyframes ui-pf-hand-away {
  from { opacity: 1; transform: rotate(-0.85deg); }
  to { opacity: 0; transform: translate(-150px, 170px) rotate(-6deg) scale(0.9); }
}
@keyframes ui-pf-clear-veil { to { filter: blur(0); opacity: 1; } }
@keyframes ui-pf-straighten { to { transform: none; } }
@keyframes ui-pf-settle-shadow {
  to { box-shadow: 0 56px 16px rgb(0 0 0 / 0), 0 36px 14px rgb(0 0 0 / 0.01), 0 20px 12px rgb(0 0 0 / 0.02), 0 9px 9px rgb(0 0 0 / 0.03), 0 2px 5px rgb(0 0 0 / 0.04); }
}

@media (prefers-reduced-motion: reduce) {
  .ui-pf .pf-stage *,
  .ui-pf .pf-stage *::before {
    animation-duration: 0.001s !important;
    animation-delay: 0s !important;
  }
}
</style>
