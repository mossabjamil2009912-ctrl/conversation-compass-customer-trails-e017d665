// Printable RTL HTML for the economic feasibility study — a port of the ACTES reference app's two-page report.
import { FEAS, type Feas } from "@/lib/feasibility-calc";
import { LOGO_B64 } from "@/lib/report-assets/logo";

const esc = (s: string) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const n = (v: number | null | undefined, d = 0) => v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

export type FeasMeta = { company: string; city: string; reference: string; kwp: number; invKw: number; batKwh: number; invName?: string; batName?: string };

const PAD = { t: 12, r: 12, b: 24, l: 58 };
const X = (i: number, len: number) => PAD.l + ((700 - PAD.l - PAD.r) * i) / Math.max(1, len);
const grid = (fn: (t: number) => { y: number; label: string }) => [0, 0.25, 0.5, 0.75, 1].map((t) => { const g = fn(t); return `<line x1="${PAD.l}" y1="${g.y}" x2="${700 - PAD.r}" y2="${g.y}" stroke="#b9c0cf" stroke-dasharray="3 3"/><text x="${PAD.l - 6}" y="${g.y + 3}" text-anchor="end" font-size="9" fill="#555">${g.label}</text>`; }).join("");
const years = (f: Feas) => f.flow.filter((y) => y.year % 5 === 0).map((y) => `<text x="${X(y.year, f.flow.length)}" y="222" text-anchor="middle" font-size="9" fill="#555">${y.year}</text>`).join("");

function cashChart(f: Feas) {
  const len = f.flow.length, vals = f.flow.map((y) => y.cumulative).concat([-f.capex, 0]);
  const max = Math.max(...vals, 1), min = Math.min(...vals, 0);
  const Y = (v: number) => PAD.t + (230 - PAD.t - PAD.b) * (1 - (v - min) / Math.max(1, max - min));
  const path = [`M ${X(0, len)} ${Y(-f.capex)}`, ...f.flow.map((y, i) => `L ${X(i + 1, len)} ${Y(y.cumulative)}`)].join(" ");
  const zero = Y(0), pb = f.paybackYears ? X(f.paybackYears, len) : null;
  return `<svg viewBox="0 0 700 230" width="100%">
<rect x="${PAD.l}" y="${PAD.t}" width="${700 - PAD.l - PAD.r}" height="${230 - PAD.t - PAD.b}" fill="#fff" stroke="#b9c0cf"/>
<rect x="${PAD.l}" y="${PAD.t}" width="${700 - PAD.l - PAD.r}" height="${Math.max(0, zero - PAD.t)}" fill="#ecfdf3"/>
${grid((t) => { const v = min + (max - min) * t; return { y: Y(v), label: n(Math.round(v)) }; })}
<line x1="${PAD.l}" y1="${zero}" x2="${700 - PAD.r}" y2="${zero}" stroke="#333"/>
<path d="${path}" fill="none" stroke="#15803d" stroke-width="2.2"/>
${pb === null ? "" : `<line x1="${pb}" y1="${PAD.t}" x2="${pb}" y2="${230 - PAD.b}" stroke="#c0392b" stroke-dasharray="4 3"/><circle cx="${pb}" cy="${zero}" r="4" fill="#c0392b"/><text x="${pb + 5}" y="${PAD.t + 12}" font-size="9.5" fill="#c0392b" font-weight="bold">Breakeven ${n(f.paybackYears, 1)} y</text>`}
${years(f)}</svg>`;
}

function costChart(f: Feas) {
  const len = f.flow.length, max = Math.max(...f.flow.map((y) => Math.max(y.baselineCumulative, y.solarCumulative)), 1);
  const Y = (v: number) => PAD.t + (230 - PAD.t - PAD.b) * (1 - v / max);
  const base = f.flow.map((y, i) => `${i ? "L" : "M"} ${X(i + 1, len)} ${Y(y.baselineCumulative)}`).join(" ");
  const solar = [`M ${X(0, len)} ${Y(f.capex)}`, ...f.flow.map((y, i) => `L ${X(i + 1, len)} ${Y(y.solarCumulative)}`)].join(" ");
  return `<svg viewBox="0 0 700 230" width="100%">
<rect x="${PAD.l}" y="${PAD.t}" width="${700 - PAD.l - PAD.r}" height="${230 - PAD.t - PAD.b}" fill="#fff" stroke="#b9c0cf"/>
${grid((t) => ({ y: Y(max * t), label: n(Math.round(max * t)) }))}
<path d="${base}" fill="none" stroke="#c0392b" stroke-width="2.2"/>
<path d="${solar}" fill="none" stroke="#15803d" stroke-width="2.2"/>
${years(f)}</svg>`;
}

export function feasibilityHtml(f: Feas, m: FeasMeta, date = new Date()) {
  const K = (k: string, v: string) => `<div class="kpi"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
  const ds = date.toLocaleDateString("en-GB");
  const logo = `data:image/png;base64,${LOGO_B64}`;
  const head = (title: string, sub: string) => `<div class="head"><div><h1>${title}</h1><p>${sub}</p></div><img src="${logo}" alt="ACTES" /></div>`;
  const hasRep = f.batteryReplaceCost > 0;
  const flowRows = f.flow.map((y) => `<tr${y.replacement > 0 ? ' class="base"' : ""}><td>${y.year}</td><td>${n(y.kwh)}</td><td>${n(y.dieselPrice, 2)}</td><td>${n(y.saving)}</td><td>${n(y.om)}</td>${hasRep ? `<td>${y.replacement > 0 ? n(y.replacement) : "—"}</td>` : ""}<td>${n(y.net)}</td><td class="${y.cumulative >= 0 ? "pos" : "neg"}">${n(y.cumulative)}</td></tr>`).join("");
  const scenRows = f.scenarios.map((s) => `<tr${s.key === "base" ? ' class="base"' : ""}><td>${esc(s.label)}</td><td>${esc(s.note)}</td><td>${n(s.dieselPrice, 2)}</td><td>${n(s.annualSaving)}</td><td>${s.payback ? `${n(s.payback, 1)} y` : "—"}</td><td>${n(s.lifetimeNet)}</td></tr>`).join("");
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${esc(`دراسة الجدوى الاقتصادية — ${m.company}`)}</title>
<style>
  *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{margin:0;font-family:"Segoe UI",Tahoma,Arial,sans-serif;color:#111;font-size:9.5pt;background:#fff}
  .page{width:190mm;max-width:100%;min-height:270mm;padding:0 0 10mm;margin:0 auto;page-break-after:always}
  .page:last-child{page-break-after:auto}
  .head{display:flex;align-items:center;justify-content:space-between;gap:3mm;border-bottom:2pt solid #15803d;padding-bottom:3mm}
  .head img{width:26mm}
  .head h1{margin:0;font-size:15pt;color:#15803d}
  .head p{margin:1mm 0 0;font-size:9pt;color:#555}
  h2{margin:7mm 0 2mm;font-size:11.5pt;color:#1c3f94;border-right:3pt solid #1c3f94;padding-right:3mm}
  .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:1.5mm}
  .kpi{border:.6pt solid #b9c0cf;padding:2.5mm;text-align:center;min-width:0;overflow-wrap:anywhere}
  .kpi span{display:block;font-size:7.8pt;color:#555}
  .kpi b{display:block;margin-top:1mm;font-size:11pt;color:#1c3f94}
  .kpi.wide{grid-column:span 2}.kpi.wide b{font-size:9pt}
  table{width:100%;border-collapse:collapse;font-size:8.2pt}
  th,td{border:.5pt solid #b9c0cf;padding:1.1mm 1.5mm;text-align:center}
  th{background:#dfe4ee;font-size:8pt}
  tr.base{background:#eef3ff;font-weight:bold}
  .pos{color:#15803d;font-weight:bold}.neg{color:#c0392b}
  .legend{text-align:center;font-size:8.5pt;margin-top:1mm}
  .legend b{margin:0 3mm}
  .note{margin-top:4mm;font-size:8pt;line-height:1.8;color:#444;border-top:.5pt solid #b9c0cf;padding-top:2.5mm}
  .foot{margin-top:5mm;font-size:8pt;color:#666;display:flex;justify-content:space-between;border-top:.5pt solid #b9c0cf;padding-top:2mm}
  @media screen{body{padding:4mm}}
</style></head><body>

<div class="page">
  ${head("دراسة الجدوى الاقتصادية والوفر البيئي", `المرجع: ${esc(m.reference)} — العميل: ${esc(m.company)} — الموقع: ${esc(m.city || "—")} — التاريخ: ${ds}`)}

  <h2>بيانات المنظومة</h2>
  <div class="kpis">
    ${K("قدرة الألواح", m.kwp ? `${n(m.kwp, 2)} kWp` : "—")}
    ${K("قدرة الإنفرتر", m.invKw ? `${n(m.invKw, 1)} kW` : "—")}
    ${K("سعة التخزين", m.batKwh ? `${n(m.batKwh, 1)} kWh` : "—")}
    ${K("الإنتاج السنوي", `${n(f.annualKwh)} kWh`)}
    ${m.invName ? `<div class="kpi wide"><span>الإنفرتر</span><b>${esc(m.invName)}</b></div>` : ""}
    ${m.batName ? `<div class="kpi wide"><span>البطارية</span><b>${esc(m.batName)}</b></div>` : ""}
  </div>

  <h2>المؤشرات المالية الرئيسية</h2>
  <div class="kpis">
    ${K("تكلفة المنظومة", `${n(f.capex)} $`)}
    ${K("الوفر السنوي", `${n(f.annualSaving)} $`)}
    ${K("الوفر الشهري", `${n(f.monthlySaving)} $`)}
    ${K("فترة الاسترداد", f.paybackYears ? `${n(f.paybackYears, 1)} سنة` : "—")}
    ${K("صافي الوفر 25 سنة", `${n(f.lifetimeNet)} $`)}
    ${K("LCOE", f.lcoe ? `${n(f.lcoe, 3)} $/kWh` : "—")}
    ${K("العائد على الاستثمار", f.roi === null ? "—" : `${n(f.roi)} %`)}
    ${K("إنتاج العمر التشغيلي", `${n(f.lifetimeKwh)} kWh`)}
  </div>

  <h2>منحنى التدفق النقدي التراكمي ونقطة كسر التعادل</h2>
  ${cashChart(f)}
  <div class="legend">المحور الأفقي: السنوات — المحور الرأسي: الرصيد التراكمي بالدولار</div>

  <h2>مقارنة التكلفة المتراكمة</h2>
  ${costChart(f)}
  <div class="legend"><b style="color:#c0392b">■ تكلفة الديزل</b><b style="color:#15803d">■ منظومة ACTES</b></div>

  <div class="foot"><span>ACTES Energy Systems &amp; Solutions</span><span>صفحة 1/2</span></div>
</div>

<div class="page">
  ${head("جدول التدفق النقدي وتحليل الحساسية", `المرجع: ${esc(m.reference)} — ${esc(m.company)}`)}

  <h2>تحليل الحساسية — ثلاثة سيناريوهات</h2>
  <table><thead><tr><th>السيناريو</th><th>الفرضية</th><th>سعر الديزل $/لتر</th><th>الوفر السنوي $</th><th>الاسترداد</th><th>صافي 25 سنة $</th></tr></thead><tbody>${scenRows}</tbody></table>

  <h2>جدول التدفق النقدي لـ 25 سنة</h2>
  <table><thead><tr><th>السنة</th><th>الإنتاج kWh</th><th>سعر الديزل $/لتر</th><th>الوفر $</th><th>الصيانة $</th>${hasRep ? "<th>استبدال البطاريات $</th>" : ""}<th>الصافي $</th><th>التراكمي $</th></tr></thead><tbody>${flowRows}</tbody></table>

  <h2>الأثر البيئي والمكافئات</h2>
  <div class="kpis">
    ${K("خفض CO₂ سنوياً", `${n(f.env.co2PerYear, 1)} طن`)}
    ${K("خفض CO₂ خلال 25 سنة", `${n(f.env.co2Lifetime, 1)} طن`)}
    ${K("الديزل الموفّر", `${n(f.env.dieselL)} لتر/سنة`)}
    ${K("تكلفة الديزل المتفاداة", `${n(f.env.dieselCost)} $/سنة`)}
    ${K("مكافئ الأشجار", `${n(f.env.trees)} شجرة/سنة`)}
    ${K("براميل نفط موفّرة", `${n(f.env.oilBarrels)} برميل/سنة`)}
    ${K("كيلومترات عوادم متفاداة", `${n(f.env.carKm)} كم/سنة`)}
    ${K("معامل الانبعاث", `${FEAS.co2KgPerKwh} kgCO₂/kWh`)}
  </div>

  <div class="note">
    الفرضيات: عمر تشغيلي ${FEAS.years} سنة، تدهور أداء الألواح ${FEAS.degradation * 100}% سنوياً، تكلفة تشغيل وصيانة ${FEAS.omPct * 100}% من قيمة المنظومة سنوياً،
    ${hasRep ? `استبدال البطاريات بتكلفة ${n(f.batteryReplaceCost)} $ في السنة ${f.batteryReplaceYear}،` : ""}
    احتساب الوفر على أساس استهلاك مولد الديزل ${FEAS.dieselLPerKwh} لتر لكل كيلوواط ساعة بسعر ${n(f.dieselPrice, 2)} دولار/لتر مع تصاعد سنوي ${n(f.escalation * 100, 1)}%،
    ومعدل خصم ${FEAS.discount * 100}%. الأرقام تقديرية أُعدّت بواسطة القسم الهندسي — أكتس لأنظمة الطاقة وحلولها.
  </div>

  <div class="foot"><span>ACTES Energy Systems &amp; Solutions</span><span>صفحة 2/2</span></div>
</div>
</body></html>`;
}
