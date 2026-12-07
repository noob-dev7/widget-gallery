# widget-gallery

Same-to-same replicas of HeroUI Pro component demos, plus an interactive dashboard.

- `/index.html` - gallery index (links to every demo)
- `/dashboard.html` - Overview Dashboard replica (KPI cards, charts, tooltips)
- `/area-chart/` - six Area Chart demo replicas (default, multi-area, stacked, sparkline, KPI with area chart, custom tooltip)
- `/area-chart/tsx/AreaChartDemos.tsx` - all six Area Chart demos as one React + TypeScript file (only dependency: react)
- `DashboardGrid.tsx` - the dashboard as a self-contained React + TypeScript component

The HTML demos are dependency-free (hand-drawn SVG, Catmull-Rom smoothing, custom tooltip/crosshair/dot).
Every demo supports `?theme=dark`.
