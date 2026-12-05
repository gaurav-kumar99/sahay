"use client";

import { useCallback, useState } from "react";
import { DisclaimerBanner } from "@/components/DisclaimerBanner";
import { AiOfflineBanner } from "@/components/AiOfflineBanner";
import { DashboardStats } from "@/components/DashboardStats";
import { MessageInput } from "@/components/MessageInput";
import { SimulateNightPanel } from "@/components/SimulateNightPanel";
import { TrustPanel } from "@/components/TrustPanel";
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
      setItems((prev) => runPostExtractionPipeline([...prev, ...payload.items]));
    } catch {
      setApiError("Network error while contacting triage server.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleBatchTriaged = useCallback(
    (batchItems: TriageItem[], offline: boolean, reason?: string) => {
      setAiOffline(offline);
      setOfflineReason(reason);
      setItems((prev) => runPostExtractionPipeline([...prev, ...batchItems]));
    },
    []
  );

  const handleResetSimulated = useCallback(() => {
    setItems((prev) =>
      runPostExtractionPipeline(prev.filter((item) => !item.isSimulated))
    );
  }, []);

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

        <DashboardStats items={items} />

        <MessageInput onSubmitMessages={handleSubmitMessages} isLoading={isLoading} />

        <SimulateNightPanel
          onBatchTriaged={handleBatchTriaged}
          onResetSimulated={handleResetSimulated}
        />

        <TriageQueue
          items={items}
          onConfirm={handleConfirm}
          onReject={handleReject}
          onUnmerge={handleUnmerge}
          onEdit={handleEdit}
        />

        <TrustPanel />
      </main>
    </div>
  );
}
