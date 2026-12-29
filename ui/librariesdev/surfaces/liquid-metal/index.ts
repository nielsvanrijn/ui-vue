export { default as MetalFx } from './MetalFx.vue'
export { default as MetalText } from './MetalText.vue'
export { default as MetalBadge, METAL_BADGE_DEFAULTS, type MetalBadgeCore } from './MetalBadge.vue'
export { useMetalBend } from './useMetalBend'
export { useMetalTextReflection } from './useMetalTextReflection'
export type { MetalFxPreset, MetalFxProps, MetalFxReflectionTarget, MetalFxTarget, MetalFxTheme, MetalFxVariant } from './types'

export { METAL_TEXT_DEFAULTS, type TextInnerShadow } from './engine/textRim'
export { paintTextRun, textMaskDataUrl } from './engine/textMask'

// Page-wide tuning: every metal element reads these
export { BEND, BEND_DEFAULTS, resetBendConfig, setBendConfig, type BendConfig } from './engine/bend/config'
export { GLOW, GLOW_DEFAULTS, GLOW_MARKUP_KEYS, resetGlowConfig, setGlowConfig, subscribeGlowConfig, type GlowConfig } from './engine/glow/config'
export {
  CURSOR_LIGHT,
  CURSOR_LIGHT_DEFAULTS,
  resetCursorLightConfig,
  setCursorLightConfig,
  setCursorSprite,
  type CursorLightConfig,
  type CursorSprite,
} from './engine/cursor/light'
export {
  REFLECTION_OCCLUDER,
  REFLECTION_OCCLUDER_DEFAULTS,
  resetReflectionOccluderConfig,
  setReflectionOccluderConfig,
  type ReflectionOccluderConfig,
} from './engine/reflection/paint'

// The engine, to drive the same renderer without the components
export {
  FIT_CONTAIN,
  FIT_COVER,
  FIT_NONE,
  hexToRgb,
  hexToRgba,
  PRESETS,
  SHAPE_CIRCLE,
  SHAPE_DAISY,
  SHAPE_DIAMOND,
  SHAPE_METABALLS,
  SHAPE_NONE,
  type Preset,
  type PresetMode,
  type PresetName,
  type PresetTheme,
} from './engine/presets'
export {
  createInstance,
  destroyInstance,
  getSharedPreset,
  pauseShared,
  redrawInstance,
  resumeShared,
  setInstanceDeform,
  setSharedPreset,
  setSharedPresetMode,
  updateInstance,
} from './engine/renderer/loop'
export { isMetalFxSupported, type DeformFn, type DeformLayers, type MaskFn, type MetalFxInstance } from './engine/renderer/core'
export { RIM_DEFAULTS, type RimOptions } from './engine/rim'
