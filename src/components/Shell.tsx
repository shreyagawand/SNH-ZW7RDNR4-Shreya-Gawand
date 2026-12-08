"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Icon, type IconName } from "./icons";
import { IntentBar } from "./IntentBar";
import { ThemeToggle } from "./ThemeToggle";
import { WorkflowPanel } from "./WorkflowPanel";
import { WorkflowProvider } from "./workflow-context";
import { browserClient } from "@/lib/supabase-browser";

const NAV: { href: string; label: string; icon: IconName; perm?: string }[] = [
  { href: "/", label: "Overview", icon: "home" }, { href: "/payments", label: "Payments", icon: "card" }, { href: "/products", label: "Products", icon: "box" },
  { href: "/reports", label: "Reports", icon: "doc" }, { href: "/workflows", label: "History", icon: "clock" }, { href: "/approvals", label: "Approvals", icon: "shield", perm: "approvals:decide" }, { href: "/settings", label: "Settings", icon: "sliders" },
];

export function Shell({ user, fault, children }: { user: { name: string; role: string; permissions: string[] }; fault: string; children: React.ReactNode }) {
  const path = usePathname(), router = useRouter();
  const items = NAV.filter((n) => !n.perm || user.permissions.includes(n.perm));
  const signOut = async () => { await browserClient().auth.signOut(); router.replace("/login"); router.refresh(); };
  const initials = user.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <WorkflowProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded focus:bg-surface focus:p-2">Skip to content</a>
      {fault !== "off" && <div role="status" className="bg-amber-500 px-4 py-1.5 text-center text-sm font-medium text-black">Fault injection is ON ({fault}). Demo tooling: report saving will fail on purpose.</div>}
      <div className="flex min-h-screen">
        <nav aria-label="Main" className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-surface/80 p-4 backdrop-blur md:flex">
          <Link href="/" className="mb-6 flex items-center gap-2.5 px-2 py-1">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-700 text-white shadow-md shadow-indigo-700/30"><Icon n="spark" className="h-5 w-5" /></span>
            <span className="text-lg font-semibold tracking-tight">AccessFlow</span>
          </Link>
          <ul className="space-y-1">
            {items.map((n) => {
              const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
              return (
                <li key={n.href}>
                  <Link href={n.href} aria-current={active ? "page" : undefined}
                    className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${active ? "bg-indigo-50 font-semibold text-indigo-900" : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"}`}>
                    <Icon n={n.icon} className={`h-[18px] w-[18px] ${active ? "text-indigo-700" : "text-slate-500 group-hover:text-slate-700"}`} />{n.label}
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-auto rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-700 text-xs font-semibold text-white" aria-hidden>{initials}</span>
              <div className="min-w-0 text-sm"><p className="truncate font-medium">{user.name}</p><p className="text-xs capitalize text-slate-600">{user.role}</p></div>
            </div>
            <button onClick={signOut} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-surface px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-100"><Icon n="logout" className="h-4 w-4" />Sign out</button>
          </div>
        </nav>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex items-start gap-3 border-b border-slate-200 bg-surface/80 px-4 py-3 backdrop-blur-md md:px-6">
            <details className="relative md:hidden">
              <summary className="flex h-12 w-11 cursor-pointer list-none items-center justify-center rounded-xl border border-slate-200 bg-surface text-slate-800" aria-label="Menu"><Icon n="menu" /></summary>
              <nav aria-label="Mobile" className="absolute left-0 z-30 mt-2 w-56 rounded-xl border border-slate-200 bg-surface p-1.5 shadow-xl">
                {items.map((n) => <Link key={n.href} href={n.href} onClick={(e) => ((e.currentTarget.closest("details") as HTMLDetailsElement).open = false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-slate-100"><Icon n={n.icon} className="h-[18px] w-[18px] text-slate-500" />{n.label}</Link>)}
                <button onClick={signOut} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-slate-100"><Icon n="logout" className="h-[18px] w-[18px] text-slate-500" />Sign out ({user.name})</button>
              </nav>
            </details>
            <IntentBar />
            <ThemeToggle className="mt-1" />
          </header>
          <div className="flex min-h-0 flex-1">
            <main id="main" className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
            <WorkflowPanel />
          </div>
        </div>
      </div>
    </WorkflowProvider>
  );
}
