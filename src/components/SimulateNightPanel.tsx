"use client";

import { useEffect, useRef, useState } from "react";
import simulateMessages from "@/data/simulateNight.json";
import { Translations } from "@/i18n";
import { TriageApiResponse, TriageItem } from "@/lib/types";

interface SimulateNightPanelProps {
  onBatchTriaged: (
    items: TriageItem[],
    aiOffline: boolean,
    offlineReason?: string
  ) => void;
  onResetSimulated: () => void;
  t: Translations;
}

const BATCH_SIZE = 4;
const BASE_INTERVAL_MS = 12_000; // 10 batches * 12s = 120s (~2 minutes at 1x)

export function SimulateNightPanel({
  onBatchTriaged,
  onResetSimulated,
  t,
}: SimulateNightPanelProps) {
  const [isRunning, setIsRunning] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);
  const [statusNote, setStatusNote] = useState<string>("Ready (40 synthetic messages)");
  const [forceFallback, setForceFallback] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backoffRef = useRef<number>(0);

  const total = simulateMessages.length;

  useEffect(() => {
    if (!isRunning) {
      if (timerRef.current) clearTimeout(timerRef.current);
      return;
    }

    if (cursor >= total) {
      setIsRunning(false);
      setStatusNote(`Completed (${total}/${total} simulated messages replayed)`);
      return;
    }

    let cancelled = false;

    const runBatch = async () => {
      const batch = simulateMessages.slice(cursor, cursor + BATCH_SIZE);
      setStatusNote(
        `Replaying ${cursor + 1}–${Math.min(cursor + BATCH_SIZE, total)} of ${total}...`
      );

      try {
        const res = await fetch("/api/triage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: batch, forceFallback }),
        });

        if (res.status === 429) {
          const waitMs = backoffRef.current > 0 ? backoffRef.current * 2 : 4000;
          backoffRef.current = waitMs;
          setStatusNote(
            `Rate limited (429): backing off ${Math.round(waitMs / 1000)}s, then switching to fallback...`
          );
          setForceFallback(true);
          if (!cancelled) {
            timerRef.current = setTimeout(() => {
              if (!cancelled) void runBatch();
            }, waitMs);
          }
          return;
        }

        const data = (await res.json()) as TriageApiResponse;
        if (!res.ok) {
          setStatusNote("Simulation paused due to server error.");
          setIsRunning(false);
          return;
        }

        backoffRef.current = 0;
        if (
          data.aiOffline &&
          data.offlineReason &&
          /429|resource_exhausted|quota|rate/i.test(data.offlineReason)
        ) {
          setForceFallback(true);
        }

        const tagged = data.items.map((item) => ({
          ...item,
          isSimulated: true,
        }));
        onBatchTriaged(tagged, data.aiOffline, data.offlineReason);

        const nextCursor = cursor + batch.length;
        if (!cancelled) {
          setCursor(nextCursor);
        }
      } catch {
        if (!cancelled) {
          setStatusNote("Network error during simulation; paused.");
          setIsRunning(false);
        }
      }
    };

    const delay = cursor === 0 ? 0 : Math.round(BASE_INTERVAL_MS / speed);
    timerRef.current = setTimeout(() => {
      if (!cancelled) void runBatch();
    }, delay);

    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isRunning, cursor, speed, total, forceFallback, onBatchTriaged]);

  const handleReset = () => {
    setIsRunning(false);
    if (timerRef.current) clearTimeout(timerRef.current);
    setCursor(0);
    setForceFallback(false);
    backoffRef.current = 0;
    setStatusNote(`Ready (${total} synthetic messages)`);
    onResetSimulated();
  };

  return (
    <section
      aria-label="Simulate Night replay"
      className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-white flex flex-wrap items-center gap-2">
            {t.simulate.title}
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-purple-950 text-purple-200 border border-purple-800">
              {t.simulate.badge}
            </span>
          </h2>
          <p className="text-xs text-slate-400">{t.simulate.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs text-slate-300 flex items-center gap-1.5">
            {t.simulate.speed}
            <select
              aria-label="Replay speed"
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value) as 1 | 2 | 4)}
              className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
            >
              <option value={1}>1x (~2 min)</option>
              <option value={2}>2x (~1 min)</option>
              <option value={4}>4x (~30s)</option>
            </select>
          </label>

          {!isRunning ? (
            <button
              type="button"
              onClick={() => setIsRunning(true)}
              disabled={cursor >= total}
              className="px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-600 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
            >
              {cursor > 0 && cursor < total ? t.simulate.resume : t.simulate.start}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsRunning(false)}
              className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-600 text-white text-xs font-semibold transition cursor-pointer"
            >
              {t.simulate.pause}
            </button>
          )}

          <button
            type="button"
            onClick={handleReset}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer"
          >
            {t.simulate.reset}
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 text-xs text-slate-300">
        <span>{statusNote}</span>
        <span className="font-mono">
          {cursor}/{total}
        </span>
      </div>
      <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
        <div
          className="h-full bg-purple-500 transition-all duration-300"
          style={{ width: `${Math.round((cursor / total) * 100)}%` }}
        />
      </div>
    </section>
  );
}
