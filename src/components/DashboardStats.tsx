"use client";

import { Translations } from "@/i18n";
import { TriageItem } from "@/lib/types";

interface DashboardStatsProps {
  items: TriageItem[];
  t: Translations;
}

export function DashboardStats({ items, t }: DashboardStatsProps) {
  const active = items.filter((i) => i.status !== "rejected");
  const critical = active.filter((i) => i.priority === "Critical").length;
  const high = active.filter((i) => i.priority === "High").length;
  const medium = active.filter((i) => i.priority === "Medium").length;
  const low = active.filter((i) => i.priority === "Low").length;

  const needsVerification = items.filter(
    (i) => i.audit.needsHumanVerification
  ).length;
  const confirmed = items.filter((i) => i.status === "confirmed").length;
  const rejected = items.filter((i) => i.status === "rejected").length;
  const duplicateClusters = items.filter((i) => i.reports.length > 1).length;

  const cards = [
    { label: t.stats.critical, value: critical, color: "text-red-400" },
    { label: t.stats.high, value: high, color: "text-orange-400" },
    { label: t.stats.medium, value: medium, color: "text-amber-300" },
    { label: t.stats.low, value: low, color: "text-slate-300" },
    { label: t.stats.needsVerification, value: needsVerification, color: "text-amber-400" },
    { label: t.stats.confirmed, value: confirmed, color: "text-emerald-400" },
    { label: t.stats.rejected, value: rejected, color: "text-rose-400" },
    { label: t.stats.duplicateClusters, value: duplicateClusters, color: "text-indigo-300" },
  ];

  return (
    <section
      aria-label="Live triage dashboard counts"
      className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2"
    >
      {cards.map((c) => (
        <div
          key={c.label}
          className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-center"
        >
          <div className={`text-lg font-bold ${c.color}`}>{c.value}</div>
          <div className="text-[11px] text-slate-400 leading-tight">{c.label}</div>
        </div>
      ))}
    </section>
  );
}
