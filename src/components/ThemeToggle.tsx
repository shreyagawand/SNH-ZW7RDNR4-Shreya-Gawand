"use client";
import { useEffect, useState } from "react";
import { Icon } from "./icons";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => {
    const read = () => setDark(document.documentElement.classList.contains("dark"));
    read();
    // follow the OS while the user has not made an explicit choice
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onOs = () => { if (!localStorage.getItem("af:theme")) { document.documentElement.classList.toggle("dark", mq.matches); read(); } };
    mq.addEventListener("change", onOs);
    return () => mq.removeEventListener("change", onOs);
  }, []);
  const flip = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("af:theme", next ? "dark" : "light");
    setDark(next);
  };
  return (
    <button type="button" onClick={flip} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "Light mode" : "Dark mode"}
      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-surface text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 ${className}`}>
      {dark === null ? <span className="h-5 w-5" /> : <Icon n={dark ? "sun" : "moon"} />}
    </button>
  );
}
