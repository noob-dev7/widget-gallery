/**
 * AreaChartDemos.tsx
 *
 * Same-to-same replicas of the HeroUI Pro "Area Chart" category demos:
 *   default, multi-area, stacked, sparkline, kpi-with-area-chart, custom-tooltip.
 *
 * Only dependency: react. No chart library: every path is drawn by hand
 * (Catmull-Rom smoothing), tooltips/crosshair/dots are custom.
 * Each component is self-contained; drop any of them into a page as-is.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";

/* ------------------------------------------------------------------ */
/* shared styles (light + dark via the .wg-dark class on a wrapper)    */
/* ------------------------------------------------------------------ */
const STYLE = `
:root{--page:#f4f4f5;--card:#ffffff;--text:#111113;--muted:#71717a;--grid:rgba(17,17,19,.15);--tipbg:#ffffff;--tipborder:#e4e4e7;--dotring:#ffffff}
.wg-dark{--page:#09090b;--card:#111113;--text:#f4f4f5;--muted:#8b8b94;--grid:rgba(244,244,245,.15);--tipbg:#1b1b20;--tipborder:#33333d;--dotring:#111113}
.wg-card{width:min(560px,94vw);background:var(--card);color:var(--text);border-radius:16px;padding:20px;box-shadow:0 1px 3px rgba(0,0,0,.1);font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;-webkit-font-smoothing:antialiased}
.wg-hrow{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;gap:12px}
.wg-title{font-size:17px;font-weight:600}
.wg-bignum{font-size:26px;font-weight:700;letter-spacing:-.4px;margin-top:14px}
.wg-sub{color:var(--muted);font-size:12.5px;margin-top:2px}
.wg-legend{display:flex;gap:16px}
.wg-legend span{font-size:12px;color:var(--muted);display:flex;align-items:center;gap:6px}
.wg-dot{width:9px;height:9px;border-radius:50%;display:inline-block}
.wg-tip{position:absolute;pointer-events:none;background:var(--tipbg);border:1px solid var(--tipborder);border-radius:10px;padding:9px 12px;font-size:12px;z-index:5;white-space:nowrap;box-shadow:0 4px 16px rgba(0,0,0,.14);min-width:110px}
.wg-tip .tm{font-weight:600;margin-bottom:4px;font-size:12.5px}
.wg-tip .tr{display:flex;align-items:center;gap:7px;color:var(--muted);margin-top:2px}
.wg-tip .tr b{color:var(--text);margin-left:auto;padding-left:16px}
`;

/** Injects the stylesheet once per app. */
export function useWidgetStyles() {
  useEffect(() => {
    const tag = document.createElement("style");
    tag.textContent = STYLE;
    document.head.appendChild(tag);
    return () => { tag.remove(); };
  }, []);
}

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */
type Pt = [number, number];

/** Catmull-Rom smoothing: same curve shape the demos use. */
function catmull(pts: Pt[]): string {
  if (pts.length < 2) return "";
  let d = `M ${pts[0][0].toFixed(2)},${pts[0][1].toFixed(2)} `;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C ${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)} `;
  }
  return d;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Count-up animation for KPI numbers. */
export function CountUp({ value, duration = 900, format }: { value: number; duration?: number; format?: (n: number) => string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / duration);
      setN(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{format ? format(n) : Math.round(n).toLocaleString()}</>;
}

/* ------------------------------------------------------------------ */
/* hover plumbing: nearest-month index + tooltip positioning           */
/* ------------------------------------------------------------------ */
function useChartHover(xs: number[], topSeriesYs: number[], W: number, H: number) {
  const ref = useRef<SVGSVGElement | null>(null);
  const [idx, setIdx] = useState<number | null>(null);
  const onMove = (e: React.PointerEvent) => {
    const svg = ref.current;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const px = (e.clientX - r.left) * (svg.viewBox.baseVal.width / r.width);
    let best = 0, bd = Infinity;
    for (let i = 0; i < xs.length; i++) {
      const d = Math.abs(xs[i] - px);
      if (d < bd) { bd = d; best = i; }
    }
    setIdx(best);
  };
  const clear = () => setIdx(null);
  const left = idx === null ? 0 : (xs[idx] / W) * 100;
  const top = idx === null ? 0 : (topSeriesYs[idx] / H) * 100;
  return { ref, idx, onMove, clear, left, top };
}

type TipRow = { name: string; color: string; value: string };

/** Custom tooltip card (mirrors the demos' styled tooltip). */
function ChartTip({ left, top, title, rows, visible }: { left: number; top: number; title: string; rows: TipRow[]; visible: boolean }) {
  return (
    <div className="wg-tip" style={{ left: `${left}%`, top: `calc(${top}% - 44px)`, opacity: visible ? 1 : 0, transition: "opacity .1s ease" }}>
      <div className="tm">{title}</div>
      {rows.map((r) => (
        <div className="tr" key={r.name}>
          <span className="wg-dot" style={{ background: r.color }} />
          {r.name}
          <b>{r.value}</b>
        </div>
      ))}
    </div>
  );
}

const Crosshair = ({ x, y1, y2, show }: { x: number; y1: number; y2: number; show: boolean }) => (
  <line x1={x} y1={y1} x2={x} y2={y2} stroke="var(--muted)" strokeWidth={1} strokeDasharray="4 4" opacity={show ? 0.8 : 0} />
);

const ActiveDot = ({ cx, cy, fill, show }: { cx: number; cy: number; fill: string; show: boolean }) => (
  <circle cx={show ? cx : 0} cy={show ? cy : 0} r={4} fill={fill} stroke="var(--dotring)" strokeWidth={2} opacity={show ? 1 : 0} />
);

/* ------------------------------------------------------------------ */
/* 1. default — "Monthly Revenue"                                      */
/* ------------------------------------------------------------------ */
const REV = [4.1, 5.8, 5.0, 7.1, 6.1, 8.4, 7.8, 9.1, 8.7, 10.1, 9.7, 11.5];
const CW = 520, CH = 220, CL = 44, CR = 8, CT = 12, CB = 190;
const XS12 = MONTHS.map((_, i) => CL + (i * (CW - CL - CR)) / 11);
const yOf = (v: number, vmax: number) => CT + (1 - v / vmax) * (CB - CT);

export function MonthlyRevenueChart({ dark = false }: { dark?: boolean }) {
  useWidgetStyles();
  const ys = useMemo(() => REV.map((v) => yOf(v, 12)), []);
  const hover = useChartHover(XS12, ys, CW, CH);
  const line = catmull(MONTHS.map((_, i) => [XS12[i], ys[i]] as Pt));
  const area = `${line} L ${XS12[11].toFixed(2)},${CB} L ${CL},${CB} Z`;
  const fmt = (v: number) => "$" + (Math.round(v / 100) / 10) + "k";
  return (
    <div className={"wg-card" + (dark ? " wg-dark" : "")}>
      <div className="wg-hrow"><div className="wg-title">Monthly Revenue</div></div>
      <div style={{ position: "relative" }}>
        <svg ref={hover.ref} viewBox={`0 0 ${CW} ${CH}`} style={{ width: "100%", height: "auto", display: "block", touchAction: "pan-y" }}
          onPointerMove={hover.onMove} onPointerDown={hover.onMove} onPointerLeave={hover.clear} onPointerUp={() => setTimeout(hover.clear, 1200)}>
          <defs>
            <linearGradient id="wg-rev" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0a84e8" stopOpacity={0.28} />
              <stop offset="1" stopColor="#0a84e8" stopOpacity={0} />
            </linearGradient>
          </defs>
          {[0, 3, 6, 9, 12].map((t) => (
            <g key={t}>
              <line x1={CL} y1={yOf(t, 12)} x2={CW - CR} y2={yOf(t, 12)} stroke="var(--grid)" strokeWidth={1} />
              <text x={CL - 8} y={yOf(t, 12) + 3.5} fontSize={10} fill="var(--muted)" textAnchor="end">{"$" + t + "k"}</text>
            </g>
          ))}
          <path d={area} fill="url(#wg-rev)" />
          <path d={line} fill="none" stroke="#0a84e8" strokeWidth={2} />
          <Crosshair x={hover.idx === null ? 0 : XS12[hover.idx]} y1={CT} y2={CB} show={hover.idx !== null} />
          <ActiveDot cx={hover.idx === null ? 0 : XS12[hover.idx]} cy={hover.idx === null ? 0 : ys[hover.idx]} fill="#0a84e8" show={hover.idx !== null} />
          {MONTHS.map((m, i) => (
            <text key={m} x={XS12[i]} y={CH - 6} fontSize={10} fill="var(--muted)" textAnchor="middle">{m}</text>
          ))}
        </svg>
        <ChartTip left={hover.left} top={hover.top} visible={hover.idx !== null}
          title={hover.idx === null ? "" : MONTHS[hover.idx]}
          rows={[{ name: "revenue", color: "#0a84e8", value: hover.idx === null ? "" : fmt(REV[hover.idx] * 1000) }]} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2. multi-area — "Traffic Sources"                                   */
/* ------------------------------------------------------------------ */
const ORG = [2, 5, 8, 7, 9.5, 8, 12, 11, 14, 13, 16, 15];
const PAID = [1, 3.5, 6, 4, 5.5, 7, 6.5, 8, 9, 10, 9.5, 9];

export function TrafficSourcesChart({ dark = false }: { dark?: boolean }) {
  useWidgetStyles();
  const oys = useMemo(() => ORG.map((v) => yOf(v, 16)), []);
  const pys = useMemo(() => PAID.map((v) => yOf(v, 16)), []);
  const hover = useChartHover(XS12, oys, CW, CH);
  const oLine = catmull(MONTHS.map((_, i) => [XS12[i], oys[i]] as Pt));
  const pLine = catmull(MONTHS.map((_, i) => [XS12[i], pys[i]] as Pt));
  const oArea = `${oLine} L ${XS12[11].toFixed(2)},${CB} L ${CL},${CB} Z`;
  const pArea = `${pLine} L ${XS12[11].toFixed(2)},${CB} L ${CL},${CB} Z`;
  return (
    <div className={"wg-card" + (dark ? " wg-dark" : "")}>
      <div className="wg-hrow">
        <div className="wg-title">Traffic Sources</div>
        <div className="wg-legend">
          <span><i className="wg-dot" style={{ background: "#0a84e8" }} />Organic</span>
          <span><i className="wg-dot" style={{ background: "#0b3fa8" }} />Paid Ads</span>
        </div>
      </div>
      <div className="wg-bignum"><CountUp value={231856} format={(n) => Math.round(n).toLocaleString()} /></div>
      <div className="wg-sub">Sessions</div>
      <div style={{ position: "relative", marginTop: 10 }}>
        <svg ref={hover.ref} viewBox={`0 0 ${CW} ${CH}`} style={{ width: "100%", height: "auto", display: "block", touchAction: "pan-y" }}
          onPointerMove={hover.onMove} onPointerDown={hover.onMove} onPointerLeave={hover.clear} onPointerUp={() => setTimeout(hover.clear, 1200)}>
          <defs>
            <linearGradient id="wg-org" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0a84e8" stopOpacity={0.28} /><stop offset="1" stopColor="#0a84e8" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="wg-paid" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0b3fa8" stopOpacity={0.28} /><stop offset="1" stopColor="#0b3fa8" stopOpacity={0} />
            </linearGradient>
          </defs>
          {[0, 4, 8, 12, 16].map((t) => (
            <g key={t}>
              <line x1={CL} y1={yOf(t, 16)} x2={CW - CR} y2={yOf(t, 16)} stroke="var(--grid)" strokeWidth={1} />
              <text x={CL - 8} y={yOf(t, 16) + 3.5} fontSize={10} fill="var(--muted)" textAnchor="end">{t === 0 ? "0" : t + "k"}</text>
            </g>
          ))}
          <path d={pArea} fill="url(#wg-paid)" /><path d={pLine} fill="none" stroke="#0b3fa8" strokeWidth={2} />
          <path d={oArea} fill="url(#wg-org)" /><path d={oLine} fill="none" stroke="#0a84e8" strokeWidth={2} />
          <Crosshair x={hover.idx === null ? 0 : XS12[hover.idx]} y1={CT} y2={CB} show={hover.idx !== null} />
          <ActiveDot cx={hover.idx === null ? 0 : XS12[hover.idx]} cy={hover.idx === null ? 0 : oys[hover.idx]} fill="#0a84e8" show={hover.idx !== null} />
          <ActiveDot cx={hover.idx === null ? 0 : XS12[hover.idx]} cy={hover.idx === null ? 0 : pys[hover.idx]} fill="#0b3fa8" show={hover.idx !== null} />
          {MONTHS.map((m, i) => (
            <text key={m} x={XS12[i]} y={CH - 6} fontSize={10} fill="var(--muted)" textAnchor="middle">{m}</text>
          ))}
        </svg>
        <ChartTip left={hover.left} top={hover.top} visible={hover.idx !== null}
          title={hover.idx === null ? "" : MONTHS[hover.idx]}
          rows={[
            { name: "Organic", color: "#0a84e8", value: hover.idx === null ? "" : (ORG[hover.idx] || 0) + "k" },
            { name: "Paid Ads", color: "#0b3fa8", value: hover.idx === null ? "" : (PAID[hover.idx] || 0) + "k" },
          ]} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. stacked — "Traffic Breakdown"                                    */
/* ------------------------------------------------------------------ */
const STACK = [
  { name: "Organic", color: "#38a8f5", vals: [2, 4.5, 7.5, 6.5, 8.5, 7.5, 11, 10, 12, 13, 14.5, 12.5] },
  { name: "Paid Ads", color: "#1a8cf0", vals: [1, 2.5, 4.5, 4, 5, 4.5, 7, 6.5, 8, 8.5, 10, 9] },
  { name: "Referral", color: "#0a6fd6", vals: [0.7, 1.5, 2.5, 2.2, 2.8, 2.5, 3.8, 3.4, 4.2, 4.6, 5.6, 5.2] },
  { name: "Direct", color: "#0a3fa8", vals: [0.4, 1, 2, 1.8, 2.2, 2, 3.2, 3, 3.8, 4, 5.2, 4.8] },
];

export function TrafficBreakdownChart({ dark = false }: { dark?: boolean }) {
  useWidgetStyles();
  const { tops, paths } = useMemo(() => {
    let lower = MONTHS.map(() => 0);
    const topsArr: number[][] = [];
    const pathArr: { color: string; area: string; line: string }[] = [];
    for (const s of STACK) {
      const upper = lower.map((v, i) => v + s.vals[i]);
      const uy = upper.map((v) => yOf(v, 36));
      const ly = lower.map((v) => yOf(v, 36));
      const line = catmull(MONTHS.map((_, i) => [XS12[i], uy[i]] as Pt));
      const down = "L " + MONTHS.map((_, i) => 11 - i).map((i) => `${XS12[i].toFixed(2)},${ly[i].toFixed(2)}`).join(" ") + " Z";
      pathArr.push({ color: s.color, area: `${line} ${down}`, line });
      topsArr.push(uy);
      lower = upper;
    }
    return { tops: topsArr, paths: pathArr };
  }, []);
  const hover = useChartHover(XS12, tops[0], CW, CH);
  return (
    <div className={"wg-card" + (dark ? " wg-dark" : "")}>
      <div className="wg-hrow">
        <div className="wg-title">Traffic Breakdown</div>
        <div className="wg-legend">
          {STACK.map((s) => <span key={s.name}><i className="wg-dot" style={{ background: s.color }} />{s.name}</span>)}
        </div>
      </div>
      <div style={{ position: "relative" }}>
        <svg ref={hover.ref} viewBox={`0 0 ${CW} ${CH}`} style={{ width: "100%", height: "auto", display: "block", touchAction: "pan-y" }}
          onPointerMove={hover.onMove} onPointerDown={hover.onMove} onPointerLeave={hover.clear} onPointerUp={() => setTimeout(hover.clear, 1200)}>
          <defs>
            {STACK.map((s, i) => (
              <linearGradient key={s.name} id={`wg-st${i}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={s.color} stopOpacity={0.3} /><stop offset="1" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          {[0, 9, 18, 27, 36].map((t) => (
            <g key={t}>
              <line x1={CL} y1={yOf(t, 36)} x2={CW - CR} y2={yOf(t, 36)} stroke="var(--grid)" strokeWidth={1} />
              <text x={CL - 8} y={yOf(t, 36) + 3.5} fontSize={10} fill="var(--muted)" textAnchor="end">{t === 0 ? "0" : t + "k"}</text>
            </g>
          ))}
          {paths.map((p, i) => (
            <g key={i}>
              <path d={p.area} fill={`url(#wg-st${i})`} />
              <path d={p.line} fill="none" stroke={p.color} strokeWidth={2} />
            </g>
          ))}
          <Crosshair x={hover.idx === null ? 0 : XS12[hover.idx]} y1={CT} y2={CB} show={hover.idx !== null} />
          {STACK.map((s, i) => (
            <ActiveDot key={s.name} cx={hover.idx === null ? 0 : XS12[hover.idx]} cy={hover.idx === null ? 0 : tops[i][hover.idx]} fill={s.color} show={hover.idx !== null} />
          ))}
          {MONTHS.map((m, i) => (
            <text key={m} x={XS12[i]} y={CH - 6} fontSize={10} fill="var(--muted)" textAnchor="middle">{m}</text>
          ))}
        </svg>
        <ChartTip left={hover.left} top={hover.top} visible={hover.idx !== null}
          title={hover.idx === null ? "" : MONTHS[hover.idx]}
          rows={STACK.map((s, i) => ({ name: s.name, color: s.color, value: hover.idx === null ? "" : s.vals[hover.idx] + "k" }))} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. sparkline — Revenue / Churn / Users                              */
/* ------------------------------------------------------------------ */
function Sparkline({ color, vals, gid }: { color: string; vals: number[]; gid: string }) {
  const W = 257, H = 46;
  const px = vals.map((_, i) => 2 + (i * (W - 4)) / (vals.length - 1));
  const vmin = Math.min(...vals), vmax = Math.max(...vals);
  const py = vals.map((v) => H - 6 - ((v - vmin) / (vmax - vmin)) * (H - 14));
  const line = catmull(vals.map((_, i) => [px[i], py[i]] as Pt));
  const area = `${line} L ${px[px.length - 1].toFixed(2)},${H} L ${px[0].toFixed(2)},${H} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: 257, height: 46, marginTop: 10, display: "block" }}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity={0.3} /><stop offset="1" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gid})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.6} />
    </svg>
  );
}

export function SparklineRow({ dark = false }: { dark?: boolean }) {
  useWidgetStyles();
  return (
    <div className={"wg-card" + (dark ? " wg-dark" : "")} style={{ display: "flex", gap: 24, flexWrap: "wrap", justifyContent: "center", width: "auto" }}>
      <div><div className="wg-sub" style={{ fontSize: 13 }}>Revenue</div><Sparkline color="#17c964" vals={[3, 4, 3.6, 5, 4.4, 6, 5.6, 6.8, 6.4, 7.5, 7, 8.2]} gid="wg-sp1" /></div>
      <div><div className="wg-sub" style={{ fontSize: 13 }}>Churn</div><Sparkline color="#f31260" vals={[6, 5.2, 5.8, 4.6, 5, 4, 4.4, 3.6, 3.9, 3.1, 3.4, 2.8]} gid="wg-sp2" /></div>
      <div><div className="wg-sub" style={{ fontSize: 13 }}>Users</div><Sparkline color="#0a84e8" vals={[2, 3.4, 3, 4.6, 4.2, 5.8, 5.4, 7, 6.6, 8.4, 8, 9.6]} gid="wg-sp3" /></div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 5. kpi-with-area-chart                                              */
/* ------------------------------------------------------------------ */
function KpiCard({ label, value, arrow, pct, tail, color, deltaColor, vals, gid, dark }: {
  label: string; value: string; arrow: string; pct: string; tail: string; color: string; deltaColor: string; vals: number[]; gid: string; dark?: boolean;
}) {
  const W = 178, H = 48;
  const px = vals.map((_, i) => 2 + (i * (W - 4)) / (vals.length - 1));
  const vmin = Math.min(...vals), vmax = Math.max(...vals);
  const py = vals.map((v) => 44 - ((v - vmin) / (vmax - vmin)) * 28);
  const line = catmull(vals.map((_, i) => [px[i], py[i]] as Pt));
  const area = `${line} L ${px[px.length - 1].toFixed(2)},${H} L ${px[0].toFixed(2)},${H} Z`;
  return (
    <div className={"wg-card" + (dark ? " wg-dark" : "")} style={{ width: "auto", margin: 0, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
      <div>
        <div className="wg-sub" style={{ fontSize: 13 }}>{label}</div>
        <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: -0.4, marginTop: 6 }}>{value}</div>
        <div style={{ fontSize: 12, marginTop: 4, color: "var(--muted)" }}>
          <span style={{ color: deltaColor, fontWeight: 600 }}>{arrow} {pct}</span> {tail}
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: 178, height: 48, flexShrink: 0 }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity={0.3} /><stop offset="1" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gid})`} />
        <path d={line} fill="none" stroke={color} strokeWidth={1.6} />
      </svg>
    </div>
  );
}

export function KpiCards({ dark = false }: { dark?: boolean }) {
  useWidgetStyles();
  return (
    <div className={"wg-dark-wrap" + (dark ? " wg-dark" : "")} style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 12, width: "min(830px,94vw)" }}>
      <KpiCard label="Total Revenue" value="$228,451" arrow="↑" pct="+3.3%" tail="last 30d" color="#0a84e8" deltaColor="#17c964" vals={[40, 46, 43, 52, 50, 58, 56, 66, 64, 76, 74, 88]} gid="wg-k1" />
      <KpiCard label="Bounce Rate" value="42.3%" arrow="↓" pct="-5.9%" tail="vs last 7d" color="#f31260" deltaColor="#f31260" vals={[58, 55, 56, 52, 53, 50, 51, 48, 49, 46, 47, 45]} gid="wg-k2" />
      <KpiCard label="Active Users" value="98K" arrow="↑" pct="+10.9%" tail="this month" color="#17c964" deltaColor="#17c964" vals={[20, 28, 26, 38, 36, 48, 46, 60, 58, 72, 70, 86]} gid="wg-k3" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 6. custom-tooltip — "Sessions"                                      */
/* ------------------------------------------------------------------ */
const ORG6 = [2, 5, 8, 7, 9.5, 8, 12, 11, 14, 13, 16, 15];
const PAID6 = [1, 3, 5, 6, 4, 5.5, 7, 6.5, 8, 9, 10, 9.5];

export function SessionsCustomTooltipChart({ dark = false }: { dark?: boolean }) {
  useWidgetStyles();
  const oys = useMemo(() => ORG6.map((v) => yOf(v, 16)), []);
  const pys = useMemo(() => PAID6.map((v) => yOf(v, 16)), []);
  const hover = useChartHover(XS12, oys, CW, CH);
  const oLine = catmull(MONTHS.map((_, i) => [XS12[i], oys[i]] as Pt));
  const pLine = catmull(MONTHS.map((_, i) => [XS12[i], pys[i]] as Pt));
  const oArea = `${oLine} L ${XS12[11].toFixed(2)},${CB} L ${CL},${CB} Z`;
  const pArea = `${pLine} L ${XS12[11].toFixed(2)},${CB} L ${CL},${CB} Z`;
  return (
    <div className={"wg-card" + (dark ? " wg-dark" : "")}>
      <div className="wg-hrow">
        <div className="wg-title">Sessions</div>
        <div className="wg-legend">
          <span><i className="wg-dot" style={{ background: "#0a84e8" }} />Organic</span>
          <span><i className="wg-dot" style={{ background: "#0b3fa8" }} />Paid Ads</span>
        </div>
      </div>
      <div style={{ position: "relative" }}>
        <svg ref={hover.ref} viewBox={`0 0 ${CW} ${CH}`} style={{ width: "100%", height: "auto", display: "block", touchAction: "pan-y" }}
          onPointerMove={hover.onMove} onPointerDown={hover.onMove} onPointerLeave={hover.clear} onPointerUp={() => setTimeout(hover.clear, 1200)}>
          <defs>
            <linearGradient id="wg-c6o" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0a84e8" stopOpacity={0.28} /><stop offset="1" stopColor="#0a84e8" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="wg-c6p" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0b3fa8" stopOpacity={0.28} /><stop offset="1" stopColor="#0b3fa8" stopOpacity={0} />
            </linearGradient>
          </defs>
          {[0, 4, 8, 12, 16].map((t) => (
            <g key={t}>
              <line x1={CL} y1={yOf(t, 16)} x2={CW - CR} y2={yOf(t, 16)} stroke="var(--grid)" strokeWidth={1} />
              <text x={CL - 8} y={yOf(t, 16) + 3.5} fontSize={10} fill="var(--muted)" textAnchor="end">{t === 0 ? "0" : t + "k"}</text>
            </g>
          ))}
          <path d={pArea} fill="url(#wg-c6p)" /><path d={pLine} fill="none" stroke="#0b3fa8" strokeWidth={2} />
          <path d={oArea} fill="url(#wg-c6o)" /><path d={oLine} fill="none" stroke="#0a84e8" strokeWidth={2} />
          <Crosshair x={hover.idx === null ? 0 : XS12[hover.idx]} y1={CT} y2={CB} show={hover.idx !== null} />
          <ActiveDot cx={hover.idx === null ? 0 : XS12[hover.idx]} cy={hover.idx === null ? 0 : oys[hover.idx]} fill="#0a84e8" show={hover.idx !== null} />
          <ActiveDot cx={hover.idx === null ? 0 : XS12[hover.idx]} cy={hover.idx === null ? 0 : pys[hover.idx]} fill="#0b3fa8" show={hover.idx !== null} />
          {MONTHS.map((m, i) => (
            <text key={m} x={XS12[i]} y={CH - 6} fontSize={10} fill="var(--muted)" textAnchor="middle">{m}</text>
          ))}
        </svg>
        <ChartTip left={hover.left} top={hover.top} visible={hover.idx !== null}
          title={hover.idx === null ? "" : MONTHS[hover.idx]}
          rows={[
            { name: "Organic", color: "#0a84e8", value: hover.idx === null ? "" : (ORG6[hover.idx] || 0) + "k" },
            { name: "Paid Ads", color: "#0b3fa8", value: hover.idx === null ? "" : (PAID6[hover.idx] || 0) + "k" },
          ]} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* gallery: all six on one page (dark = second render, theme toggle)   */
/* ------------------------------------------------------------------ */
export default function AreaChartGallery() {
  const [dark, setDark] = useState(false);
  const box = (label: string, node: React.ReactNode) => (
    <div style={{ marginBottom: 28 }}>
      <div style={{ fontSize: 12, color: "#8b8b94", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 8 }}>{label}</div>
      {node}
    </div>
  );
  return (
    <div style={{ background: dark ? "#09090b" : "#f4f4f5", minHeight: "100vh", padding: 32, fontFamily: "Inter,ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif" }}>
      <div style={{ maxWidth: 640, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: 22, fontWeight: 700, color: dark ? "#f4f4f5" : "#111113" }}>Area Chart — 6 demos</div>
            <div style={{ fontSize: 13, color: "#8b8b94", marginTop: 2 }}>Same-to-same HeroUI Pro replicas</div>
          </div>
          <button onClick={() => setDark(!dark)} style={{ padding: "8px 14px", borderRadius: 10, border: "1px solid #3f3f46", background: "transparent", color: dark ? "#f4f4f5" : "#111113", cursor: "pointer" }}>
            {dark ? "Dark" : "Light"}
          </button>
        </div>
        {box("default", <MonthlyRevenueChart dark={dark} />)}
        {box("multi area", <TrafficSourcesChart dark={dark} />)}
        {box("stacked", <TrafficBreakdownChart dark={dark} />)}
        {box("sparkline", <SparklineRow dark={dark} />)}
        {box("kpi with area chart", <KpiCards dark={dark} />)}
        {box("custom tooltip", <SessionsCustomTooltipChart dark={dark} />)}
      </div>
    </div>
  );
}
