"use client";

import { useState } from "react";
import { Translations } from "@/i18n";
import { TriageItem, UrgencyLevel, VerificationStatus } from "@/lib/types";

interface TriageQueueProps {
  items: TriageItem[];
  onConfirm: (id: string) => void;
  onReject: (id: string) => void;
  onUnmerge: (id: string) => void;
  onRequestPin: (id: string) => void;
  onEdit: (
    id: string,
    updates: {
      priority: UrgencyLevel;
      location: string | null;
      peopleCount: number | null;
      injuries: string | null;
      resources: string[];
    }
  ) => void;
  t: Translations;
}

const PRIORITY_STYLES: Record<UrgencyLevel, string> = {
  Critical: "bg-red-600 text-white border-red-400",
  High: "bg-orange-600 text-white border-orange-400",
  Medium: "bg-amber-500 text-slate-950 border-amber-300",
  Low: "bg-slate-600 text-slate-100 border-slate-500",
};

const STATUS_BADGE: Record<VerificationStatus, string> = {
  pending: "bg-slate-800 text-slate-300 border-slate-700",
  confirmed: "bg-emerald-900/70 text-emerald-200 border-emerald-700",
  edited: "bg-sky-900/70 text-sky-200 border-sky-700",
  rejected: "bg-rose-950/80 text-rose-300 border-rose-800",
};

type QueueFilter = "all" | "needs-verification" | VerificationStatus;

export function TriageQueue({
  items,
  onConfirm,
  onReject,
  onUnmerge,
  onRequestPin,
  onEdit,
  t,
}: TriageQueueProps) {
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedReportsId, setExpandedReportsId] = useState<string | null>(null);
  const [draftPriority, setDraftPriority] = useState<UrgencyLevel>("High");
  const [draftLocation, setDraftLocation] = useState("");
  const [draftPeople, setDraftPeople] = useState("");
  const [draftInjuries, setDraftInjuries] = useState("");
  const [draftResources, setDraftResources] = useState("");

  const startEdit = (item: TriageItem) => {
    setEditingId(item.id);
    setDraftPriority(item.priority);
    setDraftLocation(item.extraction.location?.value ?? "");
    setDraftPeople(item.extraction.peopleCount?.value?.toString() ?? "");
    setDraftInjuries(item.extraction.injuries?.value ?? "");
    setDraftResources(item.extraction.resources?.value.join(", ") ?? "");
  };

  const saveEdit = (id: string) => {
    const parsedPeople = Number.parseInt(draftPeople, 10);
    onEdit(id, {
      priority: draftPriority,
      location: draftLocation.trim() || null,
      peopleCount: Number.isInteger(parsedPeople) && parsedPeople > 0 ? parsedPeople : null,
      injuries: draftInjuries.trim() || null,
      resources: draftResources
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setEditingId(null);
  };

  const filtered =
    filter === "all"
      ? items
      : filter === "needs-verification"
        ? items.filter((item) => item.audit.needsHumanVerification)
        : items.filter((item) => item.status === filter);

  return (
    <section aria-label="Ranked action queue" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-100">
          {t.queue.title} ({filtered.length})
        </h2>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter queue by status">
          {(
            [
              { key: "all", label: t.queue.filters.all },
              { key: "needs-verification", label: t.queue.filters.needsVerification },
              { key: "pending", label: t.queue.filters.pending },
              { key: "confirmed", label: t.queue.filters.confirmed },
              { key: "edited", label: t.queue.filters.edited },
              { key: "rejected", label: t.queue.filters.rejected },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize border transition ${
                filter === tab.key
                  ? "bg-sky-600 text-white border-sky-500"
                  : "bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-8 text-center text-sm text-slate-400">
          {t.queue.empty}
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((item) => {
            const isEditing = editingId === item.id;
            const isMerged = item.reports.length > 1;
            const showAllReports = expandedReportsId === item.id;

            return (
              <li
                key={item.id}
                className={`bg-slate-900 border rounded-xl p-4 space-y-3 transition ${
                  item.status === "rejected"
                    ? "border-slate-800 opacity-60"
                    : item.audit.needsHumanVerification
                      ? "border-amber-700/80"
                      : "border-slate-800 hover:border-slate-700"
                }`}
              >
                {/* Header badges */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${PRIORITY_STYLES[item.priority]}`}
                    >
                      {item.priority}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium border capitalize ${STATUS_BADGE[item.status]}`}
                    >
                      {item.status}
                    </span>
                    {item.isSimulated && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-purple-950 text-purple-200 border border-purple-700">
                        Simulated
                      </span>
                    )}
                    {isMerged && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-950 text-indigo-200 border border-indigo-700">
                        {item.reports.length} reports, 1 incident
                      </span>
                    )}
                    {item.possibleDuplicateIds.length > 0 && (
                      <span
                        title={item.possibleDuplicateReason}
                        className="px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-950 text-yellow-200 border border-yellow-700"
                      >
                        Possible duplicate
                      </span>
                    )}
                    {item.audit.needsHumanVerification && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-950 text-amber-200 border border-amber-700">
                        Needs human verification
                      </span>
                    )}
                    {item.lifeThreateningOverride && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-950 text-red-200 border border-red-800">
                        Life-threat guardrail
                      </span>
                    )}
                    <span className="text-xs text-slate-400">
                      {item.source === "gemini" ? "Gemini" : "Fallback"} ·{" "}
                      {Math.round(item.extraction.confidence * 100)}% conf · lang:{" "}
                      {item.extraction.language}
                    </span>
                  </div>

                  {item.maskedPiiCount > 0 && (
                    <span className="text-xs text-emerald-300 bg-emerald-950/60 border border-emerald-800 px-2 py-0.5 rounded">
                      {item.maskedPiiCount} PII masked
                    </span>
                  )}
                </div>

                {/* Auditor reasons */}
                {item.audit.needsHumanVerification && (
                  <div
                    role="note"
                    className="bg-amber-950/50 border border-amber-800 rounded-lg px-3 py-2 text-xs text-amber-100 space-y-1"
                  >
                    <p className="font-semibold text-amber-200">
                      Auditor: Needs human verification
                    </p>
                    <ul className="list-disc list-inside space-y-0.5">
                      {item.audit.reasons.map((r, idx) => (
                        <li key={idx}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Conflicts & possible duplicate note */}
                {item.conflicts.length > 0 && (
                  <div className="bg-rose-950/40 border border-rose-800 rounded-lg px-3 py-2 text-xs text-rose-200">
                    <span className="font-semibold">Conflict detected:</span>{" "}
                    {item.conflicts.map((c) => c.summary).join(" · ")}
                  </div>
                )}

                {item.possibleDuplicateReason && (
                  <p className="text-xs text-yellow-200 bg-yellow-950/30 border border-yellow-800/70 rounded-lg px-3 py-1.5">
                    {item.possibleDuplicateReason}
                  </p>
                )}

                {/* Masked message(s) */}
                <div className="space-y-2">
                  <p className="text-sm text-slate-100 bg-slate-950 border border-slate-800 rounded-lg p-3 whitespace-pre-wrap break-words">
                    {item.maskedMessage}
                  </p>

                  {isMerged && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedReportsId(showAllReports ? null : item.id)
                        }
                        className="text-xs text-indigo-300 hover:text-indigo-200 underline underline-offset-2"
                      >
                        {showAllReports
                          ? "Hide merged reports"
                          : `View all ${item.reports.length} original reports`}
                      </button>

                      {showAllReports && (
                        <ul className="space-y-1.5 pl-3 border-l-2 border-indigo-800">
                          {item.reports.map((rep, idx) => (
                            <li
                              key={rep.id}
                              className="text-xs text-slate-300 bg-slate-950/80 border border-slate-800 rounded p-2"
                            >
                              <span className="text-slate-500 mr-1.5">
                                #{idx + 1}:
                              </span>
                              {rep.maskedMessage}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>

                {/* Explainable reason (required on every card) */}
                <p className="text-xs sm:text-sm text-amber-200 bg-amber-950/30 border border-amber-900/60 rounded-lg px-3 py-2">
                  <span className="font-semibold">Reason:</span> {item.priorityReason}
                </p>

                {/* Structured extracted facts + quotes */}
                {!isEditing ? (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                    <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
                      <dt className="text-slate-400 font-medium">Location</dt>
                      <dd className="text-slate-100 mt-0.5">
                        {item.extraction.location ? (
                          <>
                            <span className="font-semibold">
                              {item.extraction.location.value}
                            </span>
                            <span className="block text-slate-400 italic mt-0.5">
                              &ldquo;{item.extraction.location.quote}&rdquo;
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-500">null</span>
                        )}
                      </dd>
                    </div>

                    <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
                      <dt className="text-slate-400 font-medium">People</dt>
                      <dd className="text-slate-100 mt-0.5">
                        {item.extraction.peopleCount ? (
                          <>
                            <span className="font-semibold">
                              {item.extraction.peopleCount.value}
                            </span>
                            <span className="block text-slate-400 italic mt-0.5">
                              &ldquo;{item.extraction.peopleCount.quote}&rdquo;
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-500">null</span>
                        )}
                      </dd>
                    </div>

                    <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
                      <dt className="text-slate-400 font-medium">Injuries</dt>
                      <dd className="text-slate-100 mt-0.5">
                        {item.extraction.injuries ? (
                          <>
                            <span className="font-semibold">
                              {item.extraction.injuries.value}
                            </span>
                            <span className="block text-slate-400 italic mt-0.5">
                              &ldquo;{item.extraction.injuries.quote}&rdquo;
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-500">null</span>
                        )}
                      </dd>
                    </div>

                    <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
                      <dt className="text-slate-400 font-medium">Resources</dt>
                      <dd className="text-slate-100 mt-0.5">
                        {item.extraction.resources ? (
                          <>
                            <span className="font-semibold">
                              {item.extraction.resources.value.join(", ")}
                            </span>
                            <span className="block text-slate-400 italic mt-0.5">
                              &ldquo;{item.extraction.resources.quote}&rdquo;
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-500">null</span>
                        )}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-950 border border-slate-700 rounded-lg p-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-slate-300">Priority</span>
                      <select
                        value={draftPriority}
                        onChange={(e) => setDraftPriority(e.target.value as UrgencyLevel)}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-100"
                      >
                        <option value="Critical">Critical</option>
                        <option value="High">High</option>
                        <option value="Medium">Medium</option>
                        <option value="Low">Low</option>
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-300">Location</span>
                      <input
                        type="text"
                        value={draftLocation}
                        onChange={(e) => setDraftLocation(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-100"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-300">People count</span>
                      <input
                        type="number"
                        min={1}
                        value={draftPeople}
                        onChange={(e) => setDraftPeople(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-100"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-300">Injuries</span>
                      <input
                        type="text"
                        value={draftInjuries}
                        onChange={(e) => setDraftInjuries(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-100"
                      />
                    </label>

                    <label className="space-y-1 sm:col-span-2">
                      <span className="text-slate-300">Resources (comma-separated)</span>
                      <input
                        type="text"
                        value={draftResources}
                        onChange={(e) => setDraftResources(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-100"
                      />
                    </label>
                  </div>
                )}

                {/* Planner: Suggestion only (never dispatches) */}
                {item.suggestedPlan.length > 0 && (
                  <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-3 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-sky-300">
                        {t.queue.suggestedTitle}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 text-[11px]">
                        {t.queue.suggestionOnly}
                      </span>
                    </div>
                    <ol className="space-y-1">
                      {item.suggestedPlan.map((step) => (
                        <li key={step.priorityOrder} className="text-slate-200">
                          <span className="font-semibold text-sky-200">
                            {step.priorityOrder}. {step.teamOrResource}
                          </span>{" "}
                          <span className="text-slate-400">— {step.reason}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* Operator verification actions */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!isEditing ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onConfirm(item.id)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        {t.queue.confirm}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        {t.queue.edit}
                      </button>
                      <button
                        type="button"
                        onClick={() => onReject(item.id)}
                        className="px-3 py-1.5 rounded-lg bg-rose-800 hover:bg-rose-700 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        {t.queue.reject}
                      </button>
                      {(item.status === "confirmed" || item.status === "edited") && (
                        <button
                          type="button"
                          onClick={() => onRequestPin(item.id)}
                          className="px-3 py-1.5 rounded-lg bg-teal-800 hover:bg-teal-700 text-white text-xs font-semibold transition cursor-pointer"
                        >
                          {item.verifiedPin ? `${t.queue.pinnedLabel} ✓` : t.queue.pinOnMap}
                        </button>
                      )}
                      {isMerged && (
                        <button
                          type="button"
                          onClick={() => onUnmerge(item.id)}
                          className="px-3 py-1.5 rounded-lg bg-indigo-800 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
                        >
                          {t.queue.unmerge}
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => saveEdit(item.id)}
                        className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        {t.queue.save}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        {t.queue.cancel}
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
