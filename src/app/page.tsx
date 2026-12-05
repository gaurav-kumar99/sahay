"use client";

import { useState } from "react";
import { DisclaimerBanner } from "@/components/DisclaimerBanner";
import { AiOfflineBanner } from "@/components/AiOfflineBanner";
import { MessageInput } from "@/components/MessageInput";
import { TriageQueue } from "@/components/TriageQueue";
import { TriageApiResponse, TriageItem, UrgencyLevel } from "@/lib/types";
import {
  runPostExtractionPipeline,
  unmergeInQueue,
} from "@/lib/pipeline/postProcess";

export default function HomePage() {
  const [items, setItems] = useState<TriageItem[]>([]);
  const [aiOffline, setAiOffline] = useState(false);
  const [offlineReason, setOfflineReason] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const handleSubmitMessages = async (messages: string[]) => {
    setIsLoading(true);
    setApiError(null);
    try {
      const res = await fetch("/api/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages }),
      });

      const data = await res.json();
      if (!res.ok) {
        setApiError(data.error ?? "Failed to triage messages.");
        return;
      }

      const payload = data as TriageApiResponse;
      setAiOffline(payload.aiOffline);
      setOfflineReason(payload.offlineReason);
      // Merge new items with existing queue while preserving operator edits
      setItems((prev) => runPostExtractionPipeline([...prev, ...payload.items]));
    } catch {
      setApiError("Network error while contacting triage server.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirm = (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, status: "confirmed", operatorEdited: true }
          : item
      )
    );
  };

  const handleReject = (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, status: "rejected", operatorEdited: true }
          : item
      )
    );
  };

  const handleUnmerge = (id: string) => {
    setItems((prev) => unmergeInQueue(prev, id));
  };

  const handleEdit = (
    id: string,
    updates: {
      priority: UrgencyLevel;
      location: string | null;
      peopleCount: number | null;
      injuries: string | null;
      resources: string[];
    }
  ) => {
    setItems((prev) => {
      const updated = prev.map((item) => {
        if (item.id !== id) return item;
        return {
          ...item,
          priority: updates.priority,
          priorityReason: `Operator edited (${item.priority} → ${updates.priority}).`,
          status: "edited" as const,
          operatorEdited: true,
          extraction: {
            ...item.extraction,
            location: updates.location
              ? {
                  value: updates.location,
                  quote: item.extraction.location?.quote ?? "operator-edited",
                }
              : null,
            peopleCount: updates.peopleCount
              ? {
                  value: updates.peopleCount,
                  quote: item.extraction.peopleCount?.quote ?? "operator-edited",
                }
              : null,
            injuries: updates.injuries
              ? {
                  value: updates.injuries,
                  quote: item.extraction.injuries?.quote ?? "operator-edited",
                }
              : null,
            resources:
              updates.resources.length > 0
                ? {
                    value: updates.resources,
                    quote: item.extraction.resources?.quote ?? "operator-edited",
                  }
                : null,
          },
        };
      });
      return runPostExtractionPipeline(updated);
    });
  };

  const criticalCount = items.filter(
    (i) => i.priority === "Critical" && i.status !== "rejected"
  ).length;
  const needsVerificationCount = items.filter(
    (i) => i.audit.needsHumanVerification && i.status === "pending"
  ).length;
  const verifiedCount = items.filter(
    (i) => i.status === "confirmed" || i.status === "edited"
  ).length;

  return (
    <div className="min-h-screen flex flex-col">
      <DisclaimerBanner />

      <header className="border-b border-slate-800 bg-slate-900/70">
        <div className="max-w-5xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Sahay Control Room
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Hindi, Bengali &amp; English disaster message triage — human-verified action queue
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5">
              <span className="text-slate-400">Critical:</span>{" "}
              <span className="font-bold text-red-400">{criticalCount}</span>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5">
              <span className="text-slate-400">Audit Flagged:</span>{" "}
              <span className="font-bold text-amber-300">
                {needsVerificationCount}
              </span>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5">
              <span className="text-slate-400">Verified:</span>{" "}
              <span className="font-bold text-emerald-400">{verifiedCount}</span>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6 space-y-6">
        <AiOfflineBanner visible={aiOffline} reason={offlineReason} />

        {apiError && (
          <div
            role="alert"
            className="bg-rose-950/80 border border-rose-700 text-rose-100 rounded-lg px-4 py-3 text-sm"
          >
            {apiError}
          </div>
        )}

        <MessageInput onSubmitMessages={handleSubmitMessages} isLoading={isLoading} />

        <TriageQueue
          items={items}
          onConfirm={handleConfirm}
          onReject={handleReject}
          onUnmerge={handleUnmerge}
          onEdit={handleEdit}
        />
      </main>
    </div>
  );
}
