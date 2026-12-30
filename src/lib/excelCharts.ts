/** Graphiques dessinés en image haute résolution pour les classeurs Excel (exceljs ne crée pas de graphiques natifs). */
export type ChartSpec =
  | { type: "bar" | "line"; title: string; labels: string[]; series: { name: string; values: number[] }[] }
  | { type: "hbar" | "donut"; title: string; labels: string[]; values: number[] };

type Rgb = [number, number, number];
const EXTRA: Rgb[] = [[14, 165, 233], [245, 158, 11], [139, 92, 246], [20, 184, 166], [239, 68, 68], [100, 116, 139]];
const css = (c: Rgb, a = 1) => `rgba(${c.map(Math.round).join(",")},${a})`;
const W = 1120, H = 640, INK = "#1F2937", MUTED = "#6B7280", GRID = "#E5E7EB";
const FONT = "Inter, 'Segoe UI', Arial, sans-serif";

export function compact(v: number, locale: string) {
  const a = Math.abs(v);
  const f = (x: number, d: number) => x.toLocaleString(locale, { maximumFractionDigits: d });
  if (a >= 1e9) return `${f(v / 1e9, 1)} ${locale.startsWith("fr") ? "Md" : "B"}`;
  if (a >= 1e6) return `${f(v / 1e6, 1)} M`;
  if (a >= 1e4) return `${f(v / 1e3, 0)} k`;
  if (a >= 1e3) return `${f(v / 1e3, 1)} k`;
  return f(v, a < 10 ? 2 : 0);
}
/** Bornes d'axe arrondies couvrant les valeurs, zéro toujours inclus. */
export function niceScale(values: number[]) {
  const lo = Math.min(0, ...values), hi = Math.max(0, ...values);
  const span = hi - lo || 1;
  const raw = span / 4, pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  const min = Math.floor(lo / step) * step, max = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let t = min; t <= max + step / 2; t += step) ticks.push(Math.abs(t) < step / 1e6 ? 0 : t);
  return { min, max, ticks };
}
const hasData = (c: ChartSpec) => ("series" in c ? c.series.flatMap((s) => s.values) : c.values).some((v) => Number.isFinite(v) && v !== 0) && c.labels.length > 0;

export function renderChart(spec: ChartSpec, o: { palette: Rgb[]; locale: string }): string | null {
  if (!hasData(spec)) return null;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) return null;
  const colors = [...o.palette, ...EXTRA];
  const color = (i: number, a = 1) => css(colors[i % colors.length], a);
  const fit = (s: string, max: number) => { if (g.measureText(s).width <= max) return s; let t = s; while (t.length > 1 && g.measureText(t + "…").width > max) t = t.slice(0, -1); return t + "…"; };

  g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, W, H);
  g.strokeStyle = GRID; g.lineWidth = 2; g.strokeRect(1, 1, W - 2, H - 2);
  g.fillStyle = css(o.palette[0]); g.fillRect(0, 0, 10, 84);
  g.fillStyle = INK; g.font = `600 30px ${FONT}`; g.textBaseline = "middle"; g.textAlign = "left";
  g.fillText(fit(spec.title, W - 80), 36, 44);

  if (spec.type === "donut") {
    const pairs = spec.labels.map((l, i) => [l, Math.max(0, spec.values[i] ?? 0)] as [string, number]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const head = pairs.slice(0, 7), rest = pairs.slice(7).reduce((s, [, v]) => s + v, 0);
    if (rest > 0) head.push([o.locale.startsWith("fr") ? "Autres" : "Other", rest]);
    const sum = head.reduce((s, [, v]) => s + v, 0);
    const cx = 300, cy = 360, R = 210;
    let a = -Math.PI / 2;
    head.forEach(([, v], i) => {
      const b = a + (v / sum) * Math.PI * 2;
      g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, a, b); g.closePath(); g.fillStyle = color(i); g.fill();
      g.strokeStyle = "#FFFFFF"; g.lineWidth = 4; g.stroke();
      a = b;
    });
    g.beginPath(); g.arc(cx, cy, R * 0.58, 0, Math.PI * 2); g.fillStyle = "#FFFFFF"; g.fill();
    g.fillStyle = INK; g.textAlign = "center"; g.font = `700 40px ${FONT}`; g.fillText(compact(sum, o.locale), cx, cy - 8);
    g.fillStyle = MUTED; g.font = `22px ${FONT}`; g.fillText("Total", cx, cy + 30);
    g.textAlign = "left";
    const gap = Math.min(64, 440 / head.length), y0 = cy - (gap * (head.length - 1)) / 2;
    head.forEach(([l, v], i) => {
      const y = y0 + i * gap;
      g.fillStyle = color(i); g.fillRect(580, y - 11, 22, 22);
      g.fillStyle = INK; g.font = `24px ${FONT}`; g.fillText(fit(l, 300), 616, y);
      g.fillStyle = MUTED; g.textAlign = "right"; g.fillText(`${compact(v, o.locale)}  ·  ${((v / sum) * 100).toLocaleString(o.locale, { maximumFractionDigits: 1 })} %`, W - 36, y);
      g.textAlign = "left";
    });
    return canvas.toDataURL("image/png");
  }

  if (spec.type === "hbar") {
    const n = spec.labels.length, top = 104, bottom = H - 36, left = 300, right = W - 130;
    const { min, max } = niceScale(spec.values);
    const x = (v: number) => left + ((v - min) / (max - min || 1)) * (right - left);
    const band = (bottom - top) / n, bar = Math.min(40, band * 0.66);
    g.strokeStyle = GRID; g.lineWidth = 2; g.beginPath(); g.moveTo(x(0), top); g.lineTo(x(0), bottom); g.stroke();
    spec.labels.forEach((l, i) => {
      const y = top + band * (i + 0.5), v = spec.values[i] ?? 0;
      g.font = `22px ${FONT}`; g.fillStyle = INK; g.textAlign = "right"; g.fillText(fit(l, left - 36), left - 16, y);
      g.fillStyle = v < 0 ? css([200, 30, 30]) : color(0, 1 - Math.min(0.45, i * 0.035));
      g.fillRect(Math.min(x(0), x(v)), y - bar / 2, Math.max(2, Math.abs(x(v) - x(0))), bar);
      g.fillStyle = MUTED; g.textAlign = "left"; g.fillText(compact(v, o.locale), Math.max(x(v), x(0)) + 10, y);
    });
    return canvas.toDataURL("image/png");
  }

  if (!("series" in spec)) return null;
  const series = spec.series.filter((s) => s.values.length);
  const n = spec.labels.length, top = series.length > 1 ? 140 : 108, bottom = H - 76, left = 118, right = W - 40;
  const { min, max, ticks } = niceScale(series.flatMap((s) => s.values));
  const y = (v: number) => bottom - ((v - min) / (max - min || 1)) * (bottom - top);
  g.font = `20px ${FONT}`;
  ticks.forEach((t) => {
    g.strokeStyle = t === 0 ? "#9CA3AF" : GRID; g.lineWidth = t === 0 ? 2 : 1; g.beginPath(); g.moveTo(left, y(t)); g.lineTo(right, y(t)); g.stroke();
    g.fillStyle = MUTED; g.textAlign = "right"; g.fillText(compact(t, o.locale), left - 12, y(t));
  });
  if (series.length > 1) {
    let lx = 36;
    series.forEach((s, i) => { g.fillStyle = color(i); g.fillRect(lx, 92, 20, 20); g.fillStyle = INK; g.textAlign = "left"; g.font = `22px ${FONT}`; g.fillText(s.name, lx + 28, 103); lx += g.measureText(s.name).width + 70; });
  }
  const band = (right - left) / n;
  const every = Math.max(1, Math.ceil(n / 12));
  g.font = `20px ${FONT}`; g.fillStyle = MUTED; g.textAlign = "center";
  spec.labels.forEach((l, i) => { if (i % every === 0) g.fillText(fit(l, band * every - 8), left + band * (i + 0.5), bottom + 30); });
  if (spec.type === "bar") {
    const w = Math.min(70, (band * 0.72) / series.length);
    series.forEach((s, k) => s.values.forEach((v, i) => {
      const x = left + band * (i + 0.5) - (w * series.length) / 2 + k * w;
      g.fillStyle = color(k); g.fillRect(x + 1, Math.min(y(0), y(v)), w - 2, Math.max(2, Math.abs(y(v) - y(0))));
    }));
  } else {
    series.forEach((s, k) => {
      const pts = s.values.map((v, i) => [left + band * (i + 0.5), y(v)] as [number, number]);
      if (k === 0 && series.length === 1) {
        g.beginPath(); g.moveTo(pts[0][0], y(0)); pts.forEach(([px, py]) => g.lineTo(px, py)); g.lineTo(pts[pts.length - 1][0], y(0)); g.closePath(); g.fillStyle = color(0, 0.12); g.fill();
      }
      g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
      g.strokeStyle = color(k); g.lineWidth = 5; g.lineJoin = "round"; g.stroke();
      if (n <= 40) pts.forEach(([px, py]) => { g.beginPath(); g.arc(px, py, 6, 0, Math.PI * 2); g.fillStyle = "#FFFFFF"; g.fill(); g.strokeStyle = color(k); g.lineWidth = 4; g.stroke(); });
    });
  }
  return canvas.toDataURL("image/png");
}
