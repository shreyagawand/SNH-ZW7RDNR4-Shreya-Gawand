"use client";
import { EXAMPLES } from "./IntentBar";
import { Icon, type IconName } from "./icons";

// parallel to EXAMPLES in IntentBar
const META: { icon: IconName; tag: string }[] = [
  { icon: "alert", tag: "Failure analysis" }, { icon: "trend", tag: "Period report" }, { icon: "compare", tag: "Compare products" }, { icon: "help", tag: "Investigate payment" },
  { icon: "list", tag: "Open payments" }, { icon: "flag", tag: "Needs approval" }, { icon: "download", tag: "Export" }, { icon: "trash", tag: "Blocked for most roles" },
];

export function PromptChips() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {EXAMPLES.map((x, i) => (
        <li key={x}>
          <button className="group flex h-full w-full flex-col gap-3 rounded-2xl border border-slate-200 bg-surface p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-400 hover:shadow-md"
            onClick={() => window.dispatchEvent(new CustomEvent("af:prompt", { detail: x }))}>
            <span className="flex items-center gap-2 text-xs font-medium text-indigo-900">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700"><Icon n={META[i]?.icon ?? "spark"} className="h-4 w-4" /></span>{META[i]?.tag}
            </span>
            <span className="text-sm text-slate-800">{x}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
