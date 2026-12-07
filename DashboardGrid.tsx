/**
 * DashboardGrid.tsx
 * Pixel-faithful replica of the HeroUI Pro "widget-dashboard-grid" demo,
 * in React + TypeScript. No chart library needed: the charts are hand-drawn
 * SVG with the same smooth Catmull-Rom curves, so the visuals match the
 * original exactly with zero extra dependencies.
 *
 * Usage:
 *   import DashboardGrid from "./DashboardGrid";
 *   <DashboardGrid />   // dark by default, Light/Dark toggle bottom-right
 *
 * Needs only react + react-dom.
 */
import React, { useEffect, useRef, useState } from "react";

/* ---------- data (demo values, same as the original) ---------- */
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const REVENUE = [4.5,5.8,5.2,7.4,6.8,8.9,8.3,9.6,9.1,10.6,10.1,12.0]; // $k
const ORGANIC = [2.8,4.6,8.2,7.7,9.6,8.4];                            // sessions k
const PAID    = [2.0,3.4,5.5,6.8,4.4,6.1];
const UNITS   = [22,32,27,45,38,52,42,55,48,60,52,58];
const SKIP_X  = new Set([4,7,10]); // months the original hides on the revenue x-axis

/* ---------- chart geometry (viewBox 640x260) ---------- */
const W = 640, H = 260, L = 70, R = 16, T = 16, B = 214;
const BAR_W = 30, BAR_GAP = 16;

type Pt = { x: number; y: number };

/** Smooth curve through the points (Catmull-Rom converted to cubic beziers). */
function catmull(pts: Pt[]): string {
  let d = `M ${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)} `;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)];
    const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
    d += `C ${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${p2.x.toFixed(2)},${p2.y.toFixed(2)} `;
  }
  return d;
}

function buildLine(vals: number[], vmax: number) {
  const xs = vals.map((_, i) => L + (i * (W - L - R)) / (vals.length - 1));
  const ys = vals.map((v) => T + (1 - v / vmax) * (B - T));
  const d = catmull(xs.map((x, i) => ({ x, y: ys[i] })));
  return { xs, ys, d, area: `${d}L ${xs[xs.length - 1].toFixed(2)},${B} L ${L},${B} Z` };
}

const REV = buildLine(REVENUE, 12);
const ORG = buildLine(ORGANIC, 10);
const PAID = buildLine(PAID, 10);
const BAR_XS = UNITS.map((_, i) => (W - (12 * BAR_W + 11 * BAR_GAP)) / 2 + i * (BAR_W + BAR_GAP) + BAR_W / 2);
const BAR_YS = UNITS.map((v) => B - (v / 62) * (B - T));
const BAR_H = UNITS.map((v) => (v / 62) * (B - T));

type Series = { ys: number[]; vals: number[]; name: string; color: string };

/* ---------- styles ---------- */
const CSS = `
.wdg-root{--bg:#09090b;--card:#111113;--border:#232329;--text:#f4f4f5;--muted:#8b8b94;--gridc:#232329;background:var(--bg);color:var(--text);font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;padding:22px 14px;min-height:100vh;-webkit-font-smoothing:antialiased}
.wdg-root.light{--bg:#f4f4f5;--card:#ffffff;--border:#e4e4e7;--text:#18181b;--muted:#71717a;--gridc:#e4e4e7}
.wdg-root *{box-sizing:border-box;margin:0;padding:0}
.wdg-wrap{max-width:820px;margin:0 auto}
.wdg-hd{display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:10px;margin-bottom:16px}
.wdg-hd h1{font-size:21px;font-weight:700;letter-spacing:-.3px}
.wdg-sub{color:var(--muted);font-size:13px;margin-top:3px}
.wdg-pill{border:1px solid var(--border);background:var(--card);color:var(--muted);font-size:12px;padding:7px 13px;border-radius:9px}
.wdg-tg{position:fixed;bottom:16px;right:16px;z-index:9;border:1px solid var(--border);background:var(--card);color:var(--muted);font-size:12px;padding:7px 13px;border-radius:9px;cursor:pointer;font-family:inherit;transition:transform .15s ease}
.wdg-tg:hover{transform:translateY(-2px)}.wdg-tg:active{transform:scale(.94)}
.wdg-grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:14px}
@media(max-width:700px){.wdg-grid4{grid-template-columns:repeat(2,1fr)}}
.wdg-card{background:var(--card);border:1px solid var(--border);border-radius:18px;padding:18px;margin-bottom:14px;transition:transform .22s cubic-bezier(.2,.8,.3,1),box-shadow .22s ease,border-color .22s ease;animation:wdg-rise .55s cubic-bezier(.2,.8,.3,1) backwards;cursor:pointer}
.wdg-card:hover{transform:translateY(-2px);box-shadow:0 10px 34px rgba(59,130,246,.14);border-color:#33333d}
.wdg-root.light .wdg-card:hover{box-shadow:0 10px 30px rgba(37,99,235,.12)}
.wdg-card:active{transform:scale(.985);transition-duration:.09s}
.wdg-chead{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:10px}
.wdg-chead h2{font-size:16px;font-weight:700}
.wdg-chmeta{color:var(--muted);font-size:12.5px}
.wdg-badge{font-size:12.5px;font-weight:700;padding:4px 11px;border-radius:999px;background:rgba(34,197,94,.16);color:#4ade80;white-space:nowrap;border:1px solid rgba(74,222,128,.45);box-shadow:0 0 18px rgba(34,197,94,.55),0 0 6px rgba(34,197,94,.6),inset 0 0 10px rgba(34,197,94,.22);text-shadow:0 0 9px rgba(74,222,128,.9)}
.wdg-badge.down{background:rgba(239,68,68,.12);color:#f87171;border-color:rgba(248,113,113,.45);box-shadow:0 0 18px rgba(239,68,68,.55),0 0 6px rgba(239,68,68,.6),inset 0 0 10px rgba(239,68,68,.22);text-shadow:0 0 9px rgba(248,113,113,.9)}
.wdg-lbl{color:var(--muted);font-size:13px}
.wdg-vrow{display:flex;align-items:center;gap:10px;margin-top:10px;flex-wrap:wrap}
.wdg-val{font-size:28px;font-weight:700;letter-spacing:-.6px;font-variant-numeric:tabular-nums}
.wdg-legend{display:flex;gap:16px}
.wdg-legend div{font-size:13px;display:flex;align-items:center;gap:7px}
.wdg-dot{width:9px;height:9px;border-radius:50%;display:inline-block}
.wdg-chart{width:100%;height:auto;display:block;touch-action:pan-y}
.wdg-tip{position:absolute;pointer-events:none;background:#1b1b20;border:1px solid #33333d;border-radius:12px;padding:10px 14px;font-size:13px;opacity:0;transition:opacity .12s ease,left .05s linear,top .05s linear;z-index:5;white-space:nowrap;box-shadow:0 8px 24px rgba(0,0,0,.55)}
.wdg-root.light .wdg-badge{color:#16a34a;text-shadow:0 0 6px rgba(34,197,94,.55);border-color:rgba(22,163,74,.45)}
.wdg-root.light .wdg-badge.down{color:#dc2626;text-shadow:0 0 6px rgba(239,68,68,.55);border-color:rgba(220,38,38,.45)}
.wdg-root.light .wdg-tip{background:#fff;border-color:#e4e4e7;box-shadow:0 6px 20px rgba(0,0,0,.12)}
.wdg-tip .tm{font-weight:700;margin-bottom:5px;font-size:14px}
.wdg-tip .tr{display:flex;align-items:center;gap:8px;color:var(--muted);margin-top:3px}
.wdg-tip .tr b{margin-left:auto;padding-left:14px}
@keyframes wdg-rise{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
@keyframes wdg-fadein{from{opacity:0}to{opacity:1}}
.wdg-revl{stroke-dasharray:1800;stroke-dashoffset:1800;animation:wdg-draw 1.4s cubic-bezier(.3,.7,.2,1) .5s forwards}
@keyframes wdg-draw{to{stroke-dashoffset:0}}
.wdg-reva{opacity:0;animation:wdg-fadein .9s ease .9s forwards}
.wdg-tline{stroke-dasharray:1400;stroke-dashoffset:1400;animation:wdg-draw 1.3s cubic-bezier(.3,.7,.2,1) .55s forwards}
.wdg-tline2{stroke-dasharray:1400;stroke-dashoffset:1400;animation:wdg-draw 1.3s cubic-bezier(.3,.7,.2,1) .7s forwards}
.wdg-bar{transform-box:fill-box;transform-origin:50% 100%;animation:wdg-grow .8s cubic-bezier(.2,.8,.3,1) backwards;transition:fill .15s ease}
@keyframes wdg-grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@media(prefers-reduced-motion:reduce){.wdg-root *{animation:none!important;transition:none!important}}
`;

/* ---------- count-up number ---------- */
function CountUp({ raw, dec }: { raw: string; dec: number }) {
  const [txt, setTxt] = useState(() => {
    const to = parseFloat(raw.replace(/[^0-9.]/g, ""));
    const pre = raw.match(/^[^0-9]*/)?.[0] ?? "";
    const suf = raw.match(/[^0-9.]*$/)?.[0] ?? "";
    return pre + (0).toLocaleString("en-IN", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + suf;
  });
  useEffect(() => {
    const to = parseFloat(raw.replace(/[^0-9.]/g, ""));
    const pre = raw.match(/^[^0-9]*/)?.[0] ?? "";
    const suf = raw.match(/[^0-9.]*$/)?.[0] ?? "";
    const fmt = (v: number) => pre + v.toLocaleString("en-IN", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + suf;
    let t0: number | null = null;
    let raf = 0;
    const step = (ts: number) => {
      if (t0 === null) t0 = ts;
      let p = Math.min((ts - t0) / 950, 1);
      p = 1 - Math.pow(1 - p, 3);
      setTxt(fmt(to * p));
      if (p < 1) raf = requestAnimationFrame(step);
      else setTxt(raw);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [raw, dec]);
  return <>{txt}</>;
}

/* ---------- shared hover logic: dashed crosshair + dot + tooltip ---------- */
function useChartHover(xs: number[], series: Series[], months: string[]) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);

  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current, tip = tipRef.current;
    if (!svg || !tip) return;
    const r = svg.getBoundingClientRect();
    const px = (e.clientX - r.left) * (W / r.width);
    let best = 0, bd = Infinity;
    for (let i = 0; i < xs.length; i++) {
      const d = Math.abs(xs[i] - px);
      if (d < bd) { bd = d; best = i; }
    }
    const xh = svg.querySelector<SVGLineElement>(".wdg-xh");
    if (xh) { xh.setAttribute("x1", String(xs[best])); xh.setAttribute("x2", String(xs[best])); xh.setAttribute("opacity", ".9"); }
    const dots = svg.querySelectorAll<SVGCircleElement>(".wdg-hdot");
    series.forEach((s, si) => {
      if (dots[si]) { dots[si].setAttribute("cx", String(xs[best])); dots[si].setAttribute("cy", String(s.ys[best])); dots[si].setAttribute("opacity", "1"); }
    });
    tip.querySelector(".tm")!.textContent = months[best];
    const rows = tip.querySelectorAll<HTMLElement>(".tr b");
    series.forEach((s, si) => { if (rows[si]) rows[si].textContent = s.vals[best].toLocaleString("en-IN"); });
    let left = xs[best] * (r.width / W);
    const top = series[0].ys[best] * (r.height / H);
    tip.style.opacity = "1";
    const tw = tip.offsetWidth || 130;
    left = Math.max(tw / 2 + 6, Math.min(r.width - tw / 2 - 6, left));
    tip.style.left = `${left - tw / 2}px`;
    tip.style.top = `${Math.max(4, top - tip.offsetHeight - 14)}px`;
  };
  const hide = () => {
    const svg = svgRef.current, tip = tipRef.current;
    if (!svg || !tip) return;
    tip.style.opacity = "0";
    const xh = svg.querySelector<SVGLineElement>(".wdg-xh");
    if (xh) xh.setAttribute("opacity", "0");
    svg.querySelectorAll<SVGCircleElement>(".wdg-hdot").forEach((d) => d.setAttribute("opacity", "0"));
  };
  const up = () => { window.setTimeout(hide, 1400); };
  return { svgRef, tipRef, move, hide, up };
}

/* ---------- tooltip box ---------- */
function Tip({ innerRef, rows }: { innerRef: React.RefObject<HTMLDivElement | null>; rows: Array<{ name: string; color: string }> }) {
  return (
    <div className="wdg-tip" ref={innerRef}>
      <div className="tm"></div>
      {rows.map((r) => (
        <div className="tr" key={r.name}>
          <span className="wdg-dot" style={{ background: r.color }}></span>
          {r.name}
          <b></b>
        </div>
      ))}
    </div>
  );
}

/* ---------- chart cards ---------- */
function RevenueCard() {
  const h = useChartHover(REV.xs, [{ ys: REV.ys, vals: REVENUE.map((v) => Math.round(v * 1000)), name: "revenue", color: "#3b82f6" }], MONTHS);
  return (
    <div className="wdg-card">
      <div className="wdg-chead"><h2>Revenue</h2><span className="wdg-badge">↑ 12.5%</span></div>
      <div style={{ position: "relative" }}>
        <svg ref={h.svgRef} className="wdg-chart" viewBox={`0 0 ${W} ${H}`} onPointerMove={h.move} onPointerDown={h.move} onPointerLeave={h.hide} onPointerUp={h.up}>
          <defs>
            <linearGradient id="wdg-areag" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#3b82f6" stopOpacity=".34" />
              <stop offset="1" stopColor="#3b82f6" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 3, 6, 9, 12].map((v) => {
            const y = T + (1 - v / 12) * (B - T);
            return (
              <g key={v}>
                <line x1={L} y1={y} x2={W - R} y2={y} style={{ stroke: "var(--gridc)" }} strokeWidth="1" strokeDasharray={v > 0 ? "3 4" : "0"} />
                <text x={L - 10} y={y + 7} fill="#8b8b94" fontSize="20" textAnchor="end">${v}k</text>
              </g>
            );
          })}
          <path className="wdg-reva" d={REV.area} fill="url(#wdg-areag)" />
          <path className="wdg-revl" d={REV.d} fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round" />
          <line className="wdg-xh" y1={T} y2={B} stroke="#8b8b94" strokeWidth="1" strokeDasharray="4 4" opacity="0" />
          <circle className="wdg-hdot" r="4.5" fill="#3b82f6" stroke="#111113" strokeWidth="2" opacity="0" />
          <rect x={L} y={T} width={W - L - R} height={B - T} fill="transparent" style={{ pointerEvents: "all" }} />
          {MONTHS.map((m, i) => (SKIP_X.has(i) ? null : (
            <text key={m} x={REV.xs[i]} y={H - 6} fill="#8b8b94" fontSize="16" textAnchor="middle">{m}</text>
          )))}
        </svg>
        <Tip innerRef={h.tipRef} rows={[{ name: "revenue", color: "#3b82f6" }]} />
      </div>
    </div>
  );
}

function TrafficCard() {
  const series: Series[] = [
    { ys: ORG.ys, vals: ORGANIC.map((v) => Math.round(v * 1000)), name: "organic", color: "#60a5fa" },
    { ys: PAID.ys, vals: PAID.map((v) => Math.round(v * 1000)), name: "paid", color: "#1d4ed8" },
  ];
  const h = useChartHover(ORG.xs, series, ["Jan", "Feb", "Mar", "Apr", "May", "Jun"]);
  return (
    <div className="wdg-card">
      <div className="wdg-chead">
        <h2>Traffic</h2>
        <div className="wdg-legend">
          <div><span className="wdg-dot" style={{ background: "#60a5fa" }}></span>Organic</div>
          <div><span className="wdg-dot" style={{ background: "#1d4ed8" }}></span>Paid</div>
        </div>
      </div>
      <div style={{ position: "relative" }}>
        <svg ref={h.svgRef} className="wdg-chart" viewBox={`0 0 ${W} ${H}`} onPointerMove={h.move} onPointerDown={h.move} onPointerLeave={h.hide} onPointerUp={h.up}>
          {[0, 3, 5, 8, 10].map((v) => {
            const y = T + (1 - v / 10) * (B - T);
            return (
              <g key={v}>
                <line x1={L} y1={y} x2={W - R} y2={y} style={{ stroke: "var(--gridc)" }} strokeWidth="1" strokeDasharray={v > 0 ? "3 4" : "0"} />
                <text x={L - 10} y={y + 7} fill="#8b8b94" fontSize="20" textAnchor="end">{v === 0 ? "0" : `${v}k`}</text>
              </g>
            );
          })}
          <path className="wdg-tline" d={PAID.d} fill="none" stroke="#1d4ed8" strokeWidth="2.5" strokeLinecap="round" />
          <path className="wdg-tline2" d={ORG.d} fill="none" stroke="#60a5fa" strokeWidth="2.5" strokeLinecap="round" />
          <line className="wdg-xh" y1={T} y2={B} stroke="#8b8b94" strokeWidth="1" strokeDasharray="4 4" opacity="0" />
          <circle className="wdg-hdot" r="4.5" fill="#60a5fa" stroke="#111113" strokeWidth="2" opacity="0" />
          <circle className="wdg-hdot" r="4.5" fill="#1d4ed8" stroke="#111113" strokeWidth="2" opacity="0" />
          <rect x={L} y={T} width={W - L - R} height={B - T} fill="transparent" style={{ pointerEvents: "all" }} />
          {["Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((m, i) => (
            <text key={m} x={ORG.xs[i]} y={H - 6} fill="#8b8b94" fontSize="16" textAnchor="middle">{m}</text>
          ))}
        </svg>
        <Tip innerRef={h.tipRef} rows={series.map((s) => ({ name: s.name, color: s.color }))} />
      </div>
    </div>
  );
}

function MonthlySalesCard() {
  const series: Series[] = [{ ys: BAR_YS, vals: UNITS, name: "units sold", color: "#3b82f6" }];
  const h = useChartHover(BAR_XS, series, MONTHS);
  return (
    <div className="wdg-card">
      <div className="wdg-chead"><h2>Monthly Sales</h2><span className="wdg-chmeta">Units sold — Jan to Dec 2025</span></div>
      <div style={{ position: "relative" }}>
        <svg ref={h.svgRef} className="wdg-chart" viewBox={`0 0 ${W} ${H}`} onPointerMove={h.move} onPointerDown={h.move} onPointerLeave={h.hide} onPointerUp={h.up}>
          {[30, 45, 60].map((v) => {
            const y = B - (v / 62) * (B - T);
            return (
              <g key={v}>
                <line x1={42} y1={y} x2={W - 16} y2={y} style={{ stroke: "var(--gridc)" }} strokeWidth="1" strokeDasharray="3 4" />
                <text x={32} y={y + 7} fill="#8b8b94" fontSize="20" textAnchor="end">{v}</text>
              </g>
            );
          })}
          <line x1={42} y1={B} x2={W - 16} y2={B} style={{ stroke: "var(--gridc)" }} strokeWidth="1" />
          {UNITS.map((v, i) => (
            <rect
              key={i}
              className="wdg-bar"
              style={{ animationDelay: `${(0.45 + i * 0.05).toFixed(2)}s` }}
              x={BAR_XS[i] - BAR_W / 2}
              y={B - BAR_H[i]}
              width={BAR_W}
              height={BAR_H[i]}
              rx={BAR_W / 2}
              fill="#3b82f6"
              onPointerEnter={(e) => (e.currentTarget as SVGRectElement).setAttribute("fill", "#60a5fa")}
              onPointerLeave={(e) => (e.currentTarget as SVGRectElement).setAttribute("fill", "#3b82f6")}
            />
          ))}
          {MONTHS.map((m, i) => (
            <text key={m} x={BAR_XS[i]} y={H - 6} fill="#8b8b94" fontSize="16" textAnchor="middle">{m}</text>
          ))}
        </svg>
        <Tip innerRef={h.tipRef} rows={[{ name: "units sold", color: "#3b82f6" }]} />
      </div>
    </div>
  );
}

/* ---------- main component ---------- */
export default function DashboardGrid() {
  const [light, setLight] = useState(false);
  const kpis = [
    { label: "Revenue", raw: "$228K", dec: 0, up: true, delta: "↑ 12.5%" },
    { label: "Orders", raw: "1,234", dec: 0, up: true, delta: "↑ 8.2%" },
    { label: "Customers", raw: "8,921", dec: 0, up: true, delta: "↑ 3.1%" },
    { label: "Conversion", raw: "3.2%", dec: 1, up: false, delta: "↓ 0.4%" },
  ];
  return (
    <div className={"wdg-root" + (light ? " light" : "")}>
      <style>{CSS}</style>
      <button className="wdg-tg" onClick={() => setLight(!light)}>{light ? "Dark" : "Light"}</button>
      <div className="wdg-wrap">
        <div className="wdg-hd">
          <div><h1>Overview</h1><div className="wdg-sub">Performance for the last 12 months</div></div>
          <div className="wdg-pill">Jan 2025 – Dec 2025 &nbsp;▾</div>
        </div>
        <div className="wdg-grid4">
          {kpis.map((k, i) => (
            <div className="wdg-card" style={{ animationDelay: `${(0.05 + i * 0.07).toFixed(2)}s` }} key={k.label}>
              <div className="wdg-lbl">{k.label}</div>
              <div className="wdg-vrow">
                <span className="wdg-val"><CountUp raw={k.raw} dec={k.dec} /></span>
                <span className={"wdg-badge" + (k.up ? "" : " down")}>{k.delta}</span>
              </div>
            </div>
          ))}
        </div>
        <RevenueCard />
        <TrafficCard />
        <MonthlySalesCard />
      </div>
    </div>
  );
}
