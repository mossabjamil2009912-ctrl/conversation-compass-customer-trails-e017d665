// Draws the single-line diagram PDF (dark navy layout, same colours as the ACTES reference SLD).
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { SANS_B64 } from "@/lib/report-assets/sans-regular";
import { SANS_BOLD_B64 } from "@/lib/report-assets/sans-bold";
import { LOGO_B64 } from "@/lib/report-assets/logo";
import type { ReportItems } from "@/lib/report-items";
import type { SystemSpec } from "@/lib/pvsyst-calc";
import { sldData, compact } from "@/lib/sld-data";
import { gridSymbol, loadSymbol } from "@/lib/sld-symbols";
import { kwpText } from "@/lib/pvsyst-calc";

const W = 1300, H = 460;
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const BG = hex("#0B2545"), BOXBG = hex("#0E2B50"), HEAD = hex("#1B3A66");
const DC = hex("#F08A80"), AC = hex("#7FA8F5"), COM = hex("#C79BF2"), EARTH = hex("#7EE07E"), YEL = hex("#F5C518");
const WHITE = hex("#FFFFFF"), MUTED = hex("#B9C6DA"), OKBG = hex("#123D3A"), OK = hex("#55E07A");
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
type C = { p: PDFPage; f: PDFFont; b: PDFFont };
// pdf-lib y is bottom-up; we work top-down with Y().
const Y = (y: number) => H - y;
function t(c: C, s: string, x: number, y: number, size = 7, color: RGB = WHITE, bold = false, align: "l" | "c" | "r" = "l") {
  const font = bold ? c.b : c.f;
  const w = font.widthOfTextAtSize(s, size);
  c.p.drawText(s, { x: align === "c" ? x - w / 2 : align === "r" ? x - w : x, y: Y(y), size, font, color });
}
function line(c: C, x1: number, y1: number, x2: number, y2: number, color: RGB, th = 1.2, dash?: number[]) {
  c.p.drawLine({ start: { x: x1, y: Y(y1) }, end: { x: x2, y: Y(y2) }, thickness: th, color, ...(dash ? { dashArray: dash } : {}) });
}
function dot(c: C, x: number, y: number, color: RGB, r = 2) { c.p.drawCircle({ x, y: Y(y), size: r, color }); }
function box(c: C, x: number, y: number, w: number, h: number, title: string, lines: string[], color: RGB) {
  c.p.drawRectangle({ x, y: Y(y + h), width: w, height: h, color: BOXBG, borderColor: color, borderWidth: 1.4 });
  c.p.drawRectangle({ x: x + 1, y: Y(y + 14), width: w - 2, height: 13, color: HEAD });
  const fit = (text: string, base: number, font: PDFFont) => Math.min(base, (w - 12) / Math.max(1, font.widthOfTextAtSize(text, 1)));
  t(c, title, x + w / 2, y + 10, fit(title, 7.5, c.b), WHITE, true, "c");
  const gap = Math.min(12, (h - 33) / Math.max(1, lines.length - 1));
  lines.forEach((s, i) => t(c, s, x + 6, y + 25 + i * gap, fit(s, 7, c.f)));

}
function panelIcon(c: C, x: number, y: number) {
  for (let k = 0; k < 3; k++) {
    const px = x + k * 17;
    c.p.drawRectangle({ x: px, y: Y(y + 12), width: 15, height: 12, borderColor: WHITE, borderWidth: 0.6 });
    line(c, px, y, px + 15, y + 12, WHITE, 0.4); line(c, px + 7.5, y, px + 7.5, y + 12, WHITE, 0.4);
  }
}

export async function buildSld(name: string, spec: SystemSpec, when = new Date(), items: ReportItems = {}): Promise<Uint8Array> {
  const q = sldData(spec, items), { d, plan } = q;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const p = doc.addPage([W, H]);
  const c: C = { p, f: await doc.embedFont(b64(SANS_B64), { subset: false }), b: await doc.embedFont(b64(SANS_BOLD_B64), { subset: false }) };
  const logo = await doc.embedPng(b64(LOGO_B64));
  doc.setTitle(`${name} - SLD`); doc.setAuthor("ACTES");
  p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: BG });
  const lw = 80, lh = logo.height / logo.width * lw;
  p.drawRectangle({ x: W - lw - 22, y: H - lh - 16, width: lw + 12, height: lh + 12, color: WHITE });
  p.drawImage(logo, { x: W - lw - 16, y: H - lh - 10, width: lw, height: lh });
  t(c, `Single Line Diagram — ${when.toLocaleDateString("en-GB")}`, 900, 28, 8, MUTED);
  t(c, `PV Array · ${kwpText(d.kwp)} kWp · ${spec.panels} Mod`, 28, 28, 10, DC, true);
  t(c, "Used / Limit   ·   ~ Calculated, not measured   ·   — Unspecified", 28, 44, 7, MUTED);
  // Actual string lengths and tracker connections (an overview when more than six strings).
  const shown = Math.min(6, plan.strings);
  for (let i = 0; i < shown; i++) {
    const conn = plan.connections[i]; if (!conn) continue;
    const y = 78 + i * 32;
    panelIcon(c, 28, y);
    t(c, `S${i + 1}: ${conn.panels} x ${d.panelW} Wp`, 88, y + 7, 7);
    t(c, `Inv ${conn.inverter} / MPPT ${conn.mppt} · ${compact(conn.panels * q.panelVmp)} Vmp`, 88, y + 18, 6, MUTED);
    line(c, 195, y + 8, 228, y + 8, DC, 1.2);
    line(c, 228, y + 8, 228, 156, DC, 1.2);
  }
  if (plan.strings > shown) t(c, `+ ${plan.strings - shown} Str · ${plan.strings} total`, 28, 284, 7, MUTED);
  if (!plan.valid) t(c, "PV layout: review voltage / current limits", 28, 68, 8, DC, true);
  const ix = 475, iy = 88, iw = 208, ih = 152;
  if (q.dc.length) {
    box(c, 250, 88, 175, 152, "DC Protection Board", q.dcRows, DC);
    line(c, 228, 156, 250, 156, DC);
    t(c, q.cables.pv, 200, 150, 6, DC, false);
    line(c, 425, 156, ix, 156, DC);
  } else { line(c, 228, 156, ix, 156, DC); t(c, q.cables.pv, 240, 150, 6, DC); }
  box(c, ix, iy, iw, ih, q.inverterTitle, q.inverterRows, AC);
  // Battery is present only when actually quoted; no invented DC breaker or BMS connection.
  if (items.battery && d.batCount) {
    box(c, 250, 270, 208, Math.max(90, 28 + q.batteryRows.length * 10), q.batteryTitle, q.batteryRows, DC);
    line(c, 458, 320, 570, 320, DC); line(c, 570, 320, 570, iy + ih, DC);
    dot(c, 570, iy + ih, DC); t(c, "BAT", 575, 270, 7, DC);
    const comm = items.battery.specs?.find((s) => /CAN|RS485/i.test(s));
    if (comm) { line(c, 458, 352, 604, 352, COM, 1, [3, 2]); line(c, 604, 352, 604, iy + ih, COM, 1, [3, 2]); t(c, /CAN/i.test(comm) ? "BMS: CAN" : "BMS: RS485", 474, 348, 7, COM); }
  }
  // AC equipment follows the quote; electrical interfaces do not imply extra quoted equipment.
  line(c, ix + iw, 156, 750, 156, AC);
  t(c, "Grid", 703, 150, 7, AC);
  const end = q.ac.length ? 938 : 750;
  if (q.ac.length) box(c, 750, 88, 188, 132, "AC Protection Board", q.acRows, AC);
  else t(c, `Iac~: ${compact(q.acI)} A`, 755, 145, 7, MUTED);
  if (q.rcds.length && !q.ac.length) t(c, q.acRows.filter((s) => s.startsWith("RCD:")).join(" · "), 755, 175, 6, MUTED);
  if (q.spdAc.length && !q.ac.length) t(c, q.acRows.filter((s) => s.startsWith("SPD:")).join(" · "), 755, 190, 6, MUTED);
  line(c, end, 156, 1159, 156, AC);
  if (q.meter) { c.p.drawCircle({ x: 1050, y: Y(156), size: 12, borderColor: AC, borderWidth: 1.2 }); t(c, "kWh", 1050, 159, 6, AC, true, "c"); t(c, "Meter", 1050, 136, 7, AC, true, "c"); }
  const vtxt = `${spec.three ? "400/230" : "230"} V · 50 Hz`;
  for (const seg of gridSymbol(1180, 90)) line(c, ...seg, AC, 1.5);
  t(c, "Grid", 1180, 179, 11, AC, true, "c"); t(c, vtxt, 1180, 193, 7, MUTED, false, "c");
  // EPS is an inverter output, not an assumed extra protection board.
  line(c, ix + iw, 212, 708, 212, AC); line(c, 708, 212, 708, 298, AC); line(c, 708, 298, 1152, 298, AC);
  t(c, "EPS", 714, 254, 7, AC);
  t(c, q.cables.eps, ix + iw + 4, 207, 6, AC);
  const eps = (items.equipment ?? []).filter((l) => /EPS|backup/i.test(l.name));
  if (q.epsRows.length) box(c, 750, 265, 188, Math.max(68, 30 + q.epsRows.length * 11), "EPS Backup Board", q.epsRows, AC);
  else if (eps.length) box(c, 750, 265, 188, 68, "EPS Backup Board", eps.map((l) => `${l.qty} x ${(l.specs ?? []).find((s) => /MCB|RCD|A\b/i.test(s)) ?? "—"}`), AC);
  for (const seg of loadSymbol(1180, 255)) line(c, ...seg, AC, 1.5);
  t(c, "Load", 1180, 342, 11, AC, true, "c"); t(c, vtxt, 1180, 356, 7, MUTED, false, "c");
  if (q.grounded) {
    const ge = 404;
    line(c, 28, ge, 1260, ge, EARTH, 1.6);
    t(c, "PE", 28, ge - 5, 8, EARTH, true);
    const taps: [number, string][] = [[70, "PV"], [570, "Inverter"], [1180, "Load"]];
    if (q.dc.length) taps.push([330, q.spdDc.length ? "DC + SPD" : "DC"]);
    if (q.ac.length) taps.push([844, q.spdAc.length ? "AC + SPD" : "AC"]);
    for (const [x, label] of taps) { line(c, x, ge - 15, x, ge, EARTH, 0.8, [2, 2]); t(c, label, x, ge + 14, 6, EARTH, false, "c"); }
    if (q.cables.peSub) t(c, `Sub: ${q.cables.peSub}`, 120, ge - 5, 6, EARTH);
    if (q.cables.peMain) t(c, `Main: ${q.cables.peMain}`, 1250, ge - 5, 6, EARTH, false, "r");
    line(c, 1260, ge, 1260, ge + 8, EARTH);
    [12, 8, 4].forEach((w, i) => line(c, 1260 - w, ge + 8 + i * 4, 1260 + w, ge + 8 + i * 4, EARTH));
  }
  if (q.lightning) t(c, "LPS · As quoted", 28, 380, 7, EARTH);
  t(c, "ACTES · Quote-derived SLD · Verify installation and protection coordination on site", 28, H - 10, 6, MUTED);
  return doc.save();
}
