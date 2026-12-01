import { PdfView } from "@/components/PdfView";
import { HtmlZoomView } from "@/components/HtmlZoomView";
// User-mode study buttons shown after the quote: PVsyst, SLD diagram, economic feasibility.
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { X, Download, Printer, Sun, Moon, RotateCw } from "lucide-react";
import { itemsFromLines, itemLabel } from "@/lib/report-items";
import { getStudySite } from "@/lib/user-reports.functions";
import { CITY_AR, DIR_LABEL, simulate, SANAA_SITE, type Direction, type SystemSpec } from "@/lib/pvsyst-calc";
import type { SldOrientation, SldTheme } from "@/lib/sld-pdf";
import { useBackLayer } from "@/lib/use-back-layer";

export type ReportLine = { key: string; name: string; qty: number; price?: number | undefined; category?: string | null | undefined; specs?: string[] | undefined };
const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660));
const num = (s: string, re: RegExp) => { const m = digits(s).match(re); return m?.[1] ? parseFloat(m[1]) : 0; };

export function specFromLines(lines: ReportLine[]): SystemSpec | null {
  const inv = lines.filter((l) => l.category === "inverters");
  const pv = lines.filter((l) => l.category === "panels");
  const bat = lines.filter((l) => l.category === "batteries");
  const kw = inv.length ? num(inv[0]!.name, /(\d+(?:\.\d+)?)\s*كيلو/) : 0;
  const panels = pv.reduce((a, l) => a + l.qty, 0);
  if (!kw || !panels) return null;
  return {
    kw, invCount: inv.reduce((a, l) => a + l.qty, 0) || 1,
    three: inv.some((l) => /_3P/.test(l.key) || /3\s*فاز/.test(l.name)),
    panels, panelW: num(pv[0]!.name, /(\d{3,4})\s*وات/) || 720,
    batKwh: bat.reduce((a, l) => a + l.qty * num(l.name, /(\d+(?:\.\d+)?)\s*كيلو/), 0),
  };
}

type View = { title: string; url?: string; html?: string; file: string; isSld?: boolean; extra?: { label: string; file: string; data: string } | undefined };
const big = "rounded-xl border px-3 py-3 text-sm font-bold";
const chip = (on: boolean) => `rounded-lg border px-2 py-2 text-xs font-bold ${on ? "border-primary bg-primary/10 text-primary" : "bg-card"}`;
const save = (url: string, file: string) => { const a = document.createElement("a"); a.href = url; a.download = file; a.click(); };

export function UserReports({ lines, total, dailyKwh, loads, city, customer }: { lines: ReportLine[]; total: number; dailyKwh: number | null; loads?: number[] | null | undefined; city: string; customer: string }) {
  const siteFn = useServerFn(getStudySite);
  const spec = specFromLines(lines);
  const items = itemsFromLines(lines);
  const [dlg, setDlg] = useState<"pv" | "fe" | null>(null);
  const [tilt, setTilt] = useState("15"); const [dir, setDir] = useState<Direction>("s"); const [pitch, setPitch] = useState("5");
  const [cty, setCty] = useState<string>(Object.entries(CITY_AR).find(([, l]) => city && city.includes(l.split(" ")[0]!))?.[0] ?? "sanaa");
  const [company, setCompany] = useState(customer); const [diesel, setDiesel] = useState("1.1");
  const [repYear, setRepYear] = useState("12"); const [repPct, setRepPct] = useState("100");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [sldTheme, setSldTheme] = useState<SldTheme>("dark");
  const [sldOrient, setSldOrient] = useState<SldOrientation>("landscape");
  const who = (customer || company || "Customer").trim();
  const batteryCapex = lines.filter((l) => l.category === "batteries").reduce((s, l) => s + (l.price ?? 0) * l.qty, 0);

  const pdfView = (title: string, bin: Uint8Array, file: string, extra?: View["extra"], isSld = false) => setView((prev) => {
    if (prev?.url) URL.revokeObjectURL(prev.url);
    return { title, url: URL.createObjectURL(new Blob([bin as BlobPart], { type: "application/pdf" })), file, extra, isSld };
  });
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(null); try { await fn(); setDlg(null); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };

  const pvsyst = () => run(async () => {
    const t = Number(digits(tilt)); if (!(t >= 0 && t <= 60)) throw new Error("الميلان بين 0 و 60 درجة");
    const p = Number(digits(pitch)); if (!(p > 2.38 && p <= 30)) throw new Error("التباعد بين الصفوف يجب أن يكون بين 2.5 و 30 متر");
    const site = await siteFn({ data: { city: cty, tilt: t, dir } });
    const { buildReport } = await import("@/lib/pvsyst-pdf");
    pdfView("دراسة PVsyst", await buildReport(who, { ...spec!, dailyKwh, loads: loads ?? null, pitch: p }, site, new Date(), items), `${who}_PVsyst.pdf`);
  });
  const sld = () => run(async () => {
    setSldTheme("dark"); setSldOrient("landscape");
    const { buildSld } = await import("@/lib/sld-pdf"); const { buildSldDxf } = await import("@/lib/sld-dxf");
    pdfView("مخطط SLD", await buildSld(who, spec!, new Date(), items, { theme: "dark", orientation: "landscape" }), `${who}_SLD.pdf`, { label: "ملف أوتوكاد DXF", file: `${who}_SLD.dxf`, data: buildSldDxf(who, spec!, items.battery?.qty, items) }, true);
  });
  const updateSld = (nextTheme: SldTheme, nextOrient: SldOrientation) => run(async () => {
    setSldTheme(nextTheme); setSldOrient(nextOrient);
    const { buildSld } = await import("@/lib/sld-pdf");
    const bin = await buildSld(who, spec!, new Date(), items, { theme: nextTheme, orientation: nextOrient });
    setView((prev) => {
      if (!prev) return prev;
      if (prev.url) URL.revokeObjectURL(prev.url);
      return { ...prev, url: URL.createObjectURL(new Blob([bin as BlobPart], { type: "application/pdf" })) };
    });
  });
  const feas = () => run(async () => {
    if (!company.trim()) throw new Error("أدخل اسم الشركة");
    const dp = Number(digits(diesel)); if (!(dp > 0)) throw new Error("أدخل سعر لتر الديزل");
    const ry = Number(digits(repYear)); const rp = Number(digits(repPct));
    if (batteryCapex > 0 && (!(ry >= 0 && ry <= 25) || !(rp >= 0 && rp <= 200))) throw new Error("تحقق من سنة ونسبة استبدال البطاريات");
    const [{ feasibility }, { simulateDay }, { feasibilityHtml }] = await Promise.all([
      import("@/lib/feasibility-calc"),
      import("@/lib/feasibility-day"),
      import("@/lib/feasibility-report"),
    ]);
    const site = await siteFn({ data: { city: cty, tilt: 15, dir: "s" } }).catch(() => SANAA_SITE);
    const sim = simulate({ ...spec!, dailyKwh, loads: loads ?? null }, site);
    const annualKwh = Math.round(dailyKwh ? Math.min(sim.produced, dailyKwh * 365) : sim.produced);
    const f = feasibility({ capex: total, annualKwh, dieselPrice: dp, batteryCapex, batteryReplaceYear: ry, batteryReplacePct: rp / 100 });
    const day = simulateDay({ dailyPvKwh: sim.produced / 365, batKwh: spec!.batKwh, invKw: spec!.kw * spec!.invCount, loads: loads ?? null, dailyLoadKwh: dailyKwh });
    const pos = lines.filter((l) => l.qty > 0);
    const firstSpecs = (cats: string[], fallback: string) => pos.filter((l) => l.category && cats.includes(l.category)).flatMap((l) => l.specs ?? []).slice(0, 3).join(" • ") || fallback;
    const hasCat = (cats: string[]) => pos.some((l) => l.category && cats.includes(l.category));
    const panelBrand = items.panel?.brand ? `${items.panel.brand} ` : "";
    const equipment = [
      { component: "الألواح الشمسية", qtyPower: `${spec!.panels} لوح ${panelBrand}${spec!.panelW}W — ${sim.kwp.toFixed(2)} kWp`, spec: firstSpecs(["panels"], "ألواح شمسية عالية الكفاءة Tier-1 ثنائية الوجه") },
      { component: "الإنفرترات الهجينة", qtyPower: itemLabel(items.inverter) || `${spec!.invCount} × ${spec!.kw} kW`, spec: firstSpecs(["inverters"], "تحويل نقي Pure Sine، تتبع MPPT متعدد، حماية من الغبار والرطوبة، مراقبة عن بعد") },
      ...(spec!.batKwh > 0 ? [{ component: "سعة التخزين", qtyPower: `${items.battery?.qty ? `${items.battery.qty} بطارية ` : ""}${itemLabel(items.battery)} — ${spec!.batKwh} kWh`, spec: firstSpecs(["batteries"], "كيمياء LiFePO4 آمنة، عمق تفريغ 90%، نظام إدارة بطاريات BMS ذكي") }] : []),
      ...(hasCat(["cables", "ac_cables"]) ? [{ component: "كابلات DC/AC", qtyPower: "حسب التصميم الهندسي", spec: firstSpecs(["cables", "ac_cables"], "كابلات شمسية مقاومة للأشعة فوق البنفسجية، مقاطع محسوبة لفاقد جهد أقل من 2%") }] : []),
      ...(hasCat(["dc_boxes", "ac_panels", "grounding", "lightning"]) ? [{ component: "الحمايات", qtyPower: "لوحات DC و AC", spec: firstSpecs(["dc_boxes", "ac_panels", "grounding", "lightning"], "قواطع وفيوزات DC، مانعات صواعق SPD، تأريض كامل للمنظومة") }] : []),
      ...(hasCat(["mounts"]) ? [{ component: "الهياكل", qtyPower: "هياكل تثبيت", spec: firstSpecs(["mounts"], "حديد مجلفن أو ألمنيوم مقاوم للصدأ وبزاوية ميل مثالية") }] : []),
    ];
    setView({
      title: "دراسة الجدوى الاقتصادية",
      html: feasibilityHtml(f, {
        company: company.trim(),
        city: CITY_AR[cty] ?? "صنعاء",
        reference: `ACT-FS-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`,
        kwp: sim.kwp,
        panels: spec!.panels,
        panelW: spec!.panelW,
        panelLabel: `${spec!.panels} لوح ${panelBrand}${spec!.panelW}W`,
        invKw: spec!.kw * spec!.invCount,
        invCount: spec!.invCount,
        invName: itemLabel(items.inverter),
        batKwh: spec!.batKwh,
        batCount: items.battery?.qty,
        batName: itemLabel(items.battery),
        areaM2: sim.area,
        gcrPct: sim.gcr,
        equipment,
        day,
      }),
      file: `دراسة جدوى - ${company.trim()}`,
    });
  });
  const printHtml = () => { const w = window.open("", "_blank"); if (!w || !view?.html) return; w.document.write(view.html.replace("</body>", "<script>onload=()=>print()</script></body>")); w.document.close(); };
  const close = () => { if (view?.url) URL.revokeObjectURL(view.url); setView(null); };
  useBackLayer(dlg !== null, () => { if (!busy) setDlg(null); });
  useBackLayer(view !== null, close);

  if (!spec) return null;
  return <>
    <button type="button" onClick={() => setDlg("pv")} className={big}>دراسة PVsyst</button>
    <button type="button" disabled={busy} onClick={() => void sld()} className={big}>{busy && !dlg ? "جارٍ الإنشاء..." : "مخطط SLD"}</button>
    <button type="button" onClick={() => setDlg("fe")} className={big}>دراسة الجدوى الاقتصادية</button>
    {err && !dlg && <p className="text-center text-xs font-semibold text-destructive">{err}</p>}
    {dlg && <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4" onClick={() => !busy && setDlg(null)}>
      <div className="flex w-full max-w-sm flex-col gap-3 rounded-xl bg-card p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between"><b>{dlg === "pv" ? "دراسة PVsyst" : "دراسة الجدوى الاقتصادية"}</b><button type="button" aria-label="إغلاق" onClick={() => setDlg(null)}><X className="h-4 w-4" /></button></div>
        {dlg === "pv" ? <>
          <div className="text-xs font-bold">الميلان (درجة)</div>
          <div className="grid grid-cols-5 gap-1">{["5", "10", "15", "20", "25"].map((v) => <button key={v} type="button" onClick={() => setTilt(v)} className={chip(tilt === v)}>{v}°</button>)}</div>
          <input value={tilt} onChange={(e) => setTilt(e.target.value.replace(/[^\d.٠-٩]/g, ""))} inputMode="decimal" aria-label="ميلان آخر" placeholder="ميلان آخر" className="h-10 rounded-lg border bg-background px-3 text-center text-sm" />
          <div className="text-xs font-bold">الاتجاه</div>
          <div className="grid grid-cols-3 gap-1">{(Object.keys(DIR_LABEL) as Direction[]).map((d) => <button key={d} type="button" onClick={() => setDir(d)} className={chip(dir === d)}>{DIR_LABEL[d]}</button>)}</div>
          <div className="text-xs font-bold">التباعد بين الصفوف (متر)</div>
          <div className="grid grid-cols-4 gap-1">{["3", "4", "5", "6"].map((v) => <button key={v} type="button" onClick={() => setPitch(v)} className={chip(pitch === v)}>{v} م</button>)}</div>
          <input value={pitch} onChange={(e) => setPitch(e.target.value.replace(/[^\d.٠-٩]/g, ""))} inputMode="decimal" aria-label="التباعد بين الصفوف" placeholder="التباعد بالمتر" className="h-10 rounded-lg border bg-background px-3 text-center text-sm" />
        </> : <>
          <input value={company} onChange={(e) => setCompany(e.target.value)} aria-label="اسم الشركة" placeholder="اسم الشركة" className="h-11 rounded-lg border bg-background px-3 text-center text-sm" />
          <label className="flex items-center justify-between gap-2 text-xs font-bold">سعر لتر الديزل بالدولار<input value={diesel} onChange={(e) => setDiesel(e.target.value.replace(/[^\d.٠-٩]/g, ""))} inputMode="decimal" className="h-9 w-24 rounded-lg border bg-background px-2 text-center text-sm" /></label>
          {batteryCapex > 0 && <>
            <label className="flex items-center justify-between gap-2 text-xs font-bold">سنة استبدال البطاريات (0 = بدون)<input value={repYear} onChange={(e) => setRepYear(e.target.value.replace(/[^\d٠-٩]/g, ""))} inputMode="numeric" className="h-9 w-24 rounded-lg border bg-background px-2 text-center text-sm" /></label>
            <label className="flex items-center justify-between gap-2 text-xs font-bold">نسبة تكلفة الاستبدال (%)<input value={repPct} onChange={(e) => setRepPct(e.target.value.replace(/[^\d.٠-٩]/g, ""))} inputMode="decimal" className="h-9 w-24 rounded-lg border bg-background px-2 text-center text-sm" /></label>
          </>}
        </>}
        <label className="flex flex-col gap-1 text-xs font-bold">المحافظة
          <select value={cty} onChange={(e) => setCty(e.target.value)} className="h-10 rounded-lg border bg-background px-2 text-sm">{Object.entries(CITY_AR).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        {err && <p className="text-center text-xs font-semibold text-destructive">{err}</p>}
        <button type="button" disabled={busy} onClick={() => void (dlg === "pv" ? pvsyst() : feas())} className="rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-50">{busy ? "جارٍ الإنشاء..." : "إنشاء الدراسة"}</button>
      </div>
    </div>}
    {view && <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-2" onClick={close}>
      <div className="flex h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-card shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-1.5 border-b p-2">
          <b className="flex-1 truncate text-sm">{view.title}</b>
          {view.isSld && <>
            <button type="button" disabled={busy} onClick={() => void updateSld(sldTheme === "dark" ? "light" : "dark", sldOrient)} className="flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-xs font-semibold hover:bg-muted disabled:opacity-50" aria-label={sldTheme === "dark" ? "تغيير الخلفية إلى أبيض" : "تغيير الخلفية إلى أزرق"}>
              {sldTheme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{sldTheme === "dark" ? "خلفية بيضاء" : "خلفية زرقاء"}</span>
            </button>
            <button type="button" disabled={busy} onClick={() => void updateSld(sldTheme, sldOrient === "landscape" ? "portrait" : "landscape")} className="flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-xs font-semibold hover:bg-muted disabled:opacity-50" aria-label={sldOrient === "landscape" ? "تحويل إلى طولي" : "تحويل إلى عرضي"}>
              <RotateCw className="h-3.5 w-3.5" />
              <span>{sldOrient === "landscape" ? "طولي" : "عرضي"}</span>
            </button>
          </>}
          <button type="button" aria-label="إغلاق" onClick={close} className="rounded-md p-1.5 hover:bg-muted"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex min-h-0 w-full flex-1 flex-col bg-background">
          {view.url ? <PdfView url={view.url} autoRotate={!view.isSld} /> : <HtmlZoomView title={view.title} html={view.html ?? ""} />}
        </div>
        <div className="flex flex-wrap gap-2 border-t p-2">
          {view.url ? <button type="button" onClick={() => save(view.url!, view.file)} className="flex flex-1 items-center justify-center gap-1 rounded-md bg-primary py-2 text-sm font-bold text-primary-foreground"><Download className="h-4 w-4" />حفظ PDF</button>
            : <button type="button" onClick={printHtml} className="flex flex-1 items-center justify-center gap-1 rounded-md bg-primary py-2 text-sm font-bold text-primary-foreground"><Printer className="h-4 w-4" />طباعة / حفظ PDF</button>}
          {view.extra && <button type="button" onClick={() => { const u = URL.createObjectURL(new Blob([view.extra!.data], { type: "application/dxf" })); save(u, view.extra!.file); setTimeout(() => URL.revokeObjectURL(u), 5000); }} className="flex flex-1 items-center justify-center gap-1 rounded-md bg-ink py-2 text-sm font-bold text-ink-foreground"><Download className="h-4 w-4" />{view.extra.label}</button>}
        </div>
      </div>
    </div>}
  </>;
}
