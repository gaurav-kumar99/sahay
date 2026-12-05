"use client";

import { useEffect, useState } from "react";
import { EvalModeReport, EvalRunReport } from "@/lib/types";

function pct(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}

function ModeMetricsCard({ report }: { report: EvalModeReport }) {
  const [showFailed, setShowFailed] = useState(false);

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-white uppercase">
            {report.mode}
          </span>
          <span className="text-xs text-slate-400 font-mono">
            {report.model} · {report.promptVersion} · n={report.sampleSize}
          </span>
        </div>
        <span className="text-[11px] text-slate-400">
          {new Date(report.date).toLocaleString()}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="bg-slate-900 border border-slate-800 rounded p-2">
          <div className="text-slate-400">Urgency Acc</div>
          <div className="text-base font-bold text-sky-300">
            {pct(report.urgencyAccuracy)}
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded p-2">
          <div className="text-slate-400">Critical Missed</div>
          <div
            className={`text-base font-bold ${
              report.criticalMissed === 0 ? "text-emerald-400" : "text-red-400"
            }`}
          >
            {report.criticalMissed}
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded p-2">
          <div className="text-slate-400">Hallucination (Before)</div>
          <div className="text-base font-bold text-amber-300">
            {pct(report.hallucinationRateBeforeCheck)}
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded p-2">
          <div className="text-slate-400">Hallucination (After)</div>
          <div className="text-base font-bold text-emerald-400">
            {pct(report.hallucinationRateAfterCheck)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-slate-300">
        <div>Location Acc: <span className="font-semibold">{pct(report.fieldAccuracy.location)}</span></div>
        <div>People Acc: <span className="font-semibold">{pct(report.fieldAccuracy.peopleCount)}</span></div>
        <div>Injuries Acc: <span className="font-semibold">{pct(report.fieldAccuracy.injuries)}</span></div>
        <div>Resources Acc: <span className="font-semibold">{pct(report.fieldAccuracy.resources)}</span></div>
      </div>

      {report.failedExamples.length > 0 && (
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setShowFailed((s) => !s)}
            className="text-xs text-amber-300 hover:text-amber-200 underline underline-offset-2 cursor-pointer"
          >
            {showFailed
              ? "Hide failed examples"
              : `Show ${report.failedExamples.length} failed examples`}
          </button>

          {showFailed && (
            <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
              {report.failedExamples.map((ex) => (
                <li
                  key={ex.id}
                  className="bg-slate-900 border border-slate-800 rounded p-2 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-slate-400">{ex.id}</span>
                    <span className="text-slate-300">
                      Expected: <span className="font-semibold">{ex.expectedUrgency}</span> · Got:{" "}
                      <span className="font-semibold text-amber-300">{ex.predictedUrgency}</span>
                    </span>
                  </div>
                  <p className="text-slate-200">{ex.message}</p>
                  <p className="text-rose-300">{ex.mismatches.join(" | ")}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function TrustPanel() {
  const [report, setReport] = useState<EvalRunReport | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/eval")
      .then((r) => r.json())
      .then((d: { report: EvalRunReport | null }) => {
        if (d.report) setReport(d.report);
      })
      .catch(() => {});
  }, []);

  const runEval = async (includeGemini: boolean) => {
    setIsRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/eval", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ includeGemini }),
      });
      const data = (await res.json()) as { report?: EvalRunReport; error?: string };
      if (!res.ok || !data.report) {
        setError(data.error ?? "Evaluation failed.");
        return;
      }
      setReport(data.report);
    } catch {
      setError("Network error while running evaluation.");
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <section
      aria-label="Trust and evaluation panel"
      className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-white">
            Trust Panel (Labelled Test Set · n=32)
          </h2>
          <p className="text-xs text-slate-400">
            Live accuracy, Critical missed count, and hallucination rate (before &amp; after evidence check).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => runEval(false)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 text-xs font-semibold transition cursor-pointer"
          >
            {isRunning ? "Evaluating..." : "Run Fallback Eval"}
          </button>
          <button
            type="button"
            disabled={isRunning}
            onClick={() => runEval(true)}
            className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
          >
            {isRunning ? "Evaluating..." : "Run Gemini + Fallback Eval"}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs text-rose-400">
          {error}
        </p>
      )}

      {!report ? (
        <p className="text-xs text-slate-400">
          No evaluation run saved yet. Click a button above to compute live metrics.
        </p>
      ) : (
        <div className="space-y-3">
          {report.gemini ? (
            <ModeMetricsCard report={report.gemini} />
          ) : (
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-400">
              Gemini evaluation skipped: {report.geminiSkippedReason ?? "Not run."}
            </div>
          )}
          <ModeMetricsCard report={report.fallback} />
        </div>
      )}
    </section>
  );
}
