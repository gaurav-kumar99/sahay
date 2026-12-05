"use client";

import { useCallback, useState } from "react";
import { DisclaimerBanner } from "@/components/DisclaimerBanner";
import { AiOfflineBanner } from "@/components/AiOfflineBanner";
import { DashboardStats } from "@/components/DashboardStats";
import { MessageInput } from "@/components/MessageInput";
import { SimulateNightPanel } from "@/components/SimulateNightPanel";
import { TrustPanel } from "@/components/TrustPanel";
import { TriageQueue } from "@/components/TriageQueue";
import { VerifiedMap } from "@/components/VerifiedMap";
import { getTranslations, UiLocale } from "@/i18n";
import { TriageApiResponse, TriageItem, UrgencyLevel } from "@/lib/types";
import {
  runPostExtractionPipeline,
  unmergeInQueue,
} from "@/lib/pipeline/postProcess";
import { setItemPin } from "@/lib/pipeline/mapPins";

export default function HomePage() {
  const [locale, setLocale] = useState<UiLocale>("en");
  const t = getTranslations(locale);

  const [items, setItems] = useState<TriageItem[]>([]);
  const [aiOffline, setAiOffline] = useState(false);
  const [offlineReason, setOfflineReason] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [pinningItemId, setPinningItemId] = useState<string | null>(null);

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
    // Rejecting the report removes any verified map pin
    if (pinningItemId === id) setPinningItemId(null);
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: "rejected",
              operatorEdited: true,
              verifiedPin: undefined,
            }
          : item
      )
    );
  };

  const handleUnmerge = (id: string) => {
    if (pinningItemId === id) setPinningItemId(null);
    setItems((prev) => unmergeInQueue(prev, id));
  };

  const handlePlacePin = (itemId: string, lat: number, lng: number) => {
    setItems((prev) => setItemPin(prev, itemId, { lat, lng }));
    setPinningItemId(null);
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
        const prevLocation = item.extraction.location?.value ?? null;
        const locationChanged = prevLocation !== updates.location;
        return {
          ...item,
          priority: updates.priority,
          priorityReason: `Operator edited (${item.priority} → ${updates.priority}).`,
          status: "edited" as const,
          operatorEdited: true,
          // Editing the location removes the pin so operator can re-verify
          verifiedPin: locationChanged ? undefined : item.verifiedPin,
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
      <DisclaimerBanner text={t.disclaimer} />

      <header className="border-b border-slate-800 bg-slate-900/70">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white">
              {t.appTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">{t.appSubtitle}</p>
          </div>

          <div className="flex items-center gap-1.5" role="group" aria-label={t.languageLabel}>
            {(
              [
                { code: "en", label: "English" },
                { code: "hi", label: "हिन्दी" },
                { code: "bn", label: "বাংলা" },
              ] as const
            ).map((lang) => (
              <button
                key={lang.code}
                type="button"
                aria-pressed={locale === lang.code}
                onClick={() => setLocale(lang.code)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition cursor-pointer ${
                  locale === lang.code
                    ? "bg-sky-600 text-white border-sky-500"
                    : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-4 py-4 sm:py-6 space-y-5 sm:space-y-6">
        <AiOfflineBanner visible={aiOffline} reason={offlineReason} t={t} />

        {apiError && (
          <div
            role="alert"
            className="bg-rose-950/80 border border-rose-700 text-rose-100 rounded-lg px-4 py-3 text-sm"
          >
            {apiError}
          </div>
        )}

        <DashboardStats items={items} t={t} />

        <MessageInput
          onSubmitMessages={handleSubmitMessages}
          isLoading={isLoading}
          t={t}
        />

        <SimulateNightPanel
          onBatchTriaged={handleBatchTriaged}
          onResetSimulated={handleResetSimulated}
          t={t}
        />

        <VerifiedMap
          items={items}
          pinningItemId={pinningItemId}
          onPlacePin={handlePlacePin}
          onCancelPinning={() => setPinningItemId(null)}
          t={t}
        />

        <TriageQueue
          items={items}
          onConfirm={handleConfirm}
          onReject={handleReject}
          onUnmerge={handleUnmerge}
          onRequestPin={(id) => setPinningItemId(id)}
          onEdit={handleEdit}
          t={t}
        />

        <TrustPanel t={t} />
      </main>
    </div>
  );
}
