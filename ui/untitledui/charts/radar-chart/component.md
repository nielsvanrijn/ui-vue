# Radar chart

Comparison with the original, an MIT port of `components/application/charts/radar-charts.demo.tsx` (with the legend and tooltip of `charts-base.tsx`) from the Untitled UI React repo. The original draws with Recharts; this is hand-written SVG with the same geometry.
Method: dark and light screenshots of the default preview on untitledui.com/react/components/radar-charts and of ours, at 1440 and 390 wide, each cropped to the same box around the chart; the tooltip compared by hovering the same spot near "Tue". Diffs are mean RGB difference on a 0–255 scale.

## Comparison report

The chart matches: mean diff **0.05 / 0.04** (dark / light) at 1440 and **0.02 / 0.01** at 390.

- **Geometry as Recharts:** 500px tall, radius 80% of the smaller side (after the 20px legend), centred; five rings and seven spokes; labels 8px outside the grid, with the original's nudges for the top and bottom labels; value pills sized to their text (measured after mount).
- **Series:** brand 600, pink 500 and sky 500 (`var(--uui-*)`, so dark mode follows), 2px lines with a 20% fill. `data`, `series`, `categoryKey`, `max`, `tickCount`, `height` and `legend` are props; the default data is the original's.
- **Tooltip:** shown while the pointer is inside the chart, for the nearest axis: the axis name and each series' value, a 2px brand spoke and 4px active dots, placed 10px from the pointer and flipped at the edges, with Recharts' 400ms glide. Colours as the original (neutral 950 / 900 surface, neutral 300 text, their shadow-lg).
- **Keyboard:** the chart is focusable; arrow keys step the tooltip through the axes (Recharts' accessibility layer does the same).

## Open points

- The tooltip sits about 5px higher than Recharts' at the same pointer position.
- Before mount the chart renders at 480px wide and then takes its container's width.
