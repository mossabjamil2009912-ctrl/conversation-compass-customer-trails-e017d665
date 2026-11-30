import { describe, it, expect } from "vitest";
import { feasibility, payback, cashFlow } from "@/lib/feasibility-calc";

describe("feasibility (diesel-based math)", () => {
  it("payback uses yearly net (saving minus 1% O&M)", () => {
    const f = cashFlow({ capex: 1000, annualKwh: 1000, dieselPrice: 1.5, escalation: 0 });
    // year 1 saving = 1000 × 0.33 × 1.5 = 495; O&M = 10; net = 485 -> ~2.1 years
    expect(payback(1000, f)).toBe(2.1);
  });
  it("never repays → null", () => {
    expect(feasibility({ capex: 1e6, annualKwh: 10, dieselPrice: 1.1 }).paybackYears).toBeNull();
  });
  it("annual saving = annualKwh × 0.33 L/kWh × dieselPrice ($1.1 default)", () => {
    const r = feasibility({ capex: 298711, annualKwh: 1046336, dieselPrice: 1.1 });
    expect(r.annualSaving).toBeCloseTo(1046336 * 0.33 * 1.1, 2);
    expect(r.annualSaving).toBeCloseTo(379819.97, 1);
    expect(r.paybackYears).toBe(0.8);
  });
  it("25-year net = sum of yearly nets minus capex", () => {
    const r = feasibility({ capex: 5000, annualKwh: 10000, dieselPrice: 1.1 });
    expect(r.lifetimeNet).toBeCloseTo(r.flow.reduce((a, y) => a + y.net, 0) - 5000, 6);
  });
  it("environment equivalents and diesel price as the reference", () => {
    const r = feasibility({ capex: 5000, annualKwh: 10000, dieselPrice: 1.1 });
    expect(r.env.co2PerYear).toBe(7.5);
    expect(r.env.trees).toBe(357);
    expect(r.env.oilBarrels).toBe(17);
    expect(r.env.carKm).toBe(44118);
    expect(r.env.dieselCost).toBeCloseTo(3300 * 1.1, 6);
    expect(r.annualSaving).toBeCloseTo(r.env.dieselCost, 6);
    expect(r.scenarios.map((s) => s.label)).toEqual(["متحفظ", "أساسي", "مرتفع"]);
  });
  it("includes battery replacement in year 12 when batteryCapex is provided", () => {
    const base = feasibility({ capex: 100000, annualKwh: 200000, dieselPrice: 1.1 });
    const withRep = feasibility({ capex: 100000, annualKwh: 200000, dieselPrice: 1.1, batteryCapex: 30000 });
    expect(withRep.batteryReplaceYear).toBe(12);
    expect(withRep.batteryReplaceCost).toBe(30000);
    expect(withRep.flow[11]!.replacement).toBe(30000);
    expect(withRep.flow[11]!.net).toBeCloseTo(base.flow[11]!.net - 30000, 6);
    expect(withRep.lifetimeNet).toBeCloseTo(base.lifetimeNet - 30000, 6);
    expect(withRep.lcoe!).toBeGreaterThan(base.lcoe!);
    const disabled = feasibility({ capex: 100000, annualKwh: 200000, dieselPrice: 1.1, batteryCapex: 30000, batteryReplaceYear: 0 });
    expect(disabled.batteryReplaceCost).toBe(0);
    expect(disabled.lifetimeNet).toBeCloseTo(base.lifetimeNet, 6);
  });
});
