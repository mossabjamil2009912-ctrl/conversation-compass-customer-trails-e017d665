import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const loginAccess = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ mode: z.enum(["user", "admin"]), password: z.string().max(200) }).parse(d))
  .handler(async ({ data }) => {
    const { passwordMatches, quoteSession } = await import("./quote-access.server");
    const expected = data.mode === "admin" ? process.env["DASHBOARD_PASSWORD"] : process.env["QUOTE_USER_PASSWORD"];
    // User mode needs no password (owner's choice); admin stays protected.
    if (data.mode === "admin" && !passwordMatches(data.password, expected)) throw new Error("كلمة المرور غير صحيحة");
    const session = await quoteSession(process.env["QUOTE_SESSION_SECRET"]);
    await session.clear();
    await session.update({ mode: data.mode, quoteIds: [] });
    return { mode: data.mode };
  });

export const getAccess = createServerFn({ method: "GET" }).handler(async () => {
  const { quoteSession } = await import("./quote-access.server");
  const session = await quoteSession(process.env["QUOTE_SESSION_SECRET"]);
  return { mode: session.data.mode ?? null };
});

export const logoutAccess = createServerFn({ method: "POST" }).handler(async () => {
  const { quoteSession } = await import("./quote-access.server");
  await (await quoteSession(process.env["QUOTE_SESSION_SECRET"])).clear();
  return { ok: true };
});