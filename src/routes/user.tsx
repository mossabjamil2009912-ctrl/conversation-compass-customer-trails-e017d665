import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { QuoteBuilder } from "@/components/QuoteBuilder";
import { FrontendRedirect } from "@/components/FrontendRedirect";
import { loginAccess } from "@/lib/quote-access.functions";
import logo from "@/assets/actes-logo.png";

export const Route = createFileRoute("/user")({
  head: () => ({ meta: [
    { title: "ACTES — إنشاء عرض سعر" },
    { name: "description", content: "إنشاء عرض سعر لمنظومة طاقة شمسية من أكتس." },
    { property: "og:title", content: "ACTES — إنشاء عرض سعر" },
    { property: "og:description", content: "إنشاء عرض سعر لمنظومة طاقة شمسية من أكتس." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: UserPage,
});

// Direct link: always signs in as user (no password), never shows the admin choice.
function UserPage() {
  const login = useServerFn(loginAccess);
  const qc = useQueryClient();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    localStorage.removeItem("actes_pw");
    void login({ data: { mode: "user", password: "" } })
      .then(() => { if (active) { qc.clear(); setReady(true); } })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [login, qc]);
  return <div dir="rtl" className="flex min-h-screen flex-col bg-background lg:h-screen lg:overflow-hidden">
    <FrontendRedirect />
    <header className="flex shrink-0 items-center justify-center border-b border-border px-4 py-3">
      <img src={logo} alt="ACTES أكتس" className="h-10 w-auto" />
    </header>
    <div className="min-h-0 flex-1">
      {ready ? <QuoteBuilder pw="" userMode /> : <p className="p-8 text-center text-sm text-muted-foreground">{error ? "تعذر الفتح؛ تحقق من الاتصال" : "جارٍ الفتح..."}</p>}
    </div>
  </div>;
}
