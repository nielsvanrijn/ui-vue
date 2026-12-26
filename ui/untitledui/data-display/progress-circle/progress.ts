export interface ProgressCircleProps {
  /** Position between `min` and `max`; sets the arc and the percentage shown */
  value: number
  min?: number
  max?: number
  /** Radius, stroke width and type scale */
  size?: 'xxs' | 'xs' | 'sm' | 'md' | 'lg'
  /** Caption above the value, or below the circle at `xxs` */
  label?: string
  /** Formats the text in the middle; defaults to the percentage with a `%` suffix */
  valueFormatter?: (value: number, percentage: number) => string | number
}

export const progressSizes = {
  xxs: { strokeWidth: 6, radius: 29, value: 'text-sm font-semibold', label: 'text-xs/4.5 font-medium', half: 'bottom-0.5' },
  xs: { strokeWidth: 16, radius: 72, value: 'text-display-xs font-semibold', label: 'text-xs/4.5 font-medium', half: 'bottom-0.5' },
  sm: { strokeWidth: 20, radius: 90, value: 'text-display-sm font-semibold', label: 'text-xs/4.5 font-medium', half: 'bottom-2' },
  md: { strokeWidth: 24, radius: 108, value: 'text-display-md font-semibold', label: 'text-sm font-medium', half: 'bottom-1' },
  lg: { strokeWidth: 28, radius: 126, value: 'text-display-lg font-semibold', label: 'text-sm font-medium', half: 'bottom-0' },
}

export function percentOf(value: number, min: number, max: number) {
  return Math.round(((value - min) * 100) / (max - min))
}
