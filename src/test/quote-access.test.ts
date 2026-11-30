import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ mode: null as "user" | "admin" | null, quoteIds: [] as string[] }));
vi.mock("@tanstack/react-start/server", () => ({
  useSession: vi.fn(async () => ({ data: { mode: state.mode, quoteIds: state.quoteIds } })),
}));
import { passwordMatches, requireQuoteAccess } from "@/lib/quote-access.server";

describe("Quote-only access", () => {
  beforeEach(() => { state.mode = null; state.quoteIds = []; });
  const secret = "test-only-session-encryption-key-of-64-characters-not-a-real-secret";
  it("rejects quote reads without a verified session", async () => {
    await expect(requireQuoteAccess("", "test-admin", secret)).rejects.toThrow("غير مصرح");
  });
  it("permits the verified user to access quote calculations without the admin password", async () => {
    state.mode = "user";
    expect((await requireQuoteAccess("", "test-admin", secret)).mode).toBe("user");
  });
  it("does not turn a user session into administrator access", async () => {
    state.mode = "user";
    const access = await requireQuoteAccess("test-user", "test-admin", secret);
    expect(access.mode).toBe("user");
    expect(passwordMatches("test-user", "test-admin")).toBe(false);
  });
  it("keeps existing administrator credentials working", async () => {
    expect(await requireQuoteAccess("test-admin", "test-admin", secret)).toEqual({ mode: "admin", session: null });
  });
  it("rejects missing passwords and different length passwords safely", () => {
    expect(passwordMatches("", undefined)).toBe(false);
    expect(passwordMatches("x", "test-admin")).toBe(false);
    expect(passwordMatches("test-admin", "test-admin")).toBe(true);
  });
  it("retains only the current user's quote IDs rather than exposing all saved quotes", async () => {
    state.mode = "user"; state.quoteIds = ["user-quote-1"];
    const access = await requireQuoteAccess("", "test-admin", secret);
    expect(access.session?.data.quoteIds).toEqual(["user-quote-1"]);
    expect(access.session?.data.quoteIds).not.toContain("admin-quote-1");
  });
});