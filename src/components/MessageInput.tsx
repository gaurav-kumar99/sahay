"use client";

import { useState } from "react";

interface MessageInputProps {
  onSubmitMessages: (messages: string[]) => Promise<void>;
  isLoading: boolean;
}

const SAMPLE_MESSAGES = [
  "Sector 14 bridge ke paas 12 log phanse hain, paani badh raha hai, 2 bacche ghayal hain. Call 9876543210",
  "রামনগর স্কুলের কাছে বন্যার জল ঢুকে গেছে, ১৫ জন লোক আটকে আছে, নৌকা আর খাবার দরকার।",
  "3 people trapped under collapsed wall near Station Road, 1 unconscious, heavy bleeding. Send ambulance!",
  "Need tarpaulin and drinking water at Ward 4 relief camp. No injuries reported.",
];

export function MessageInput({ onSubmitMessages, isLoading }: MessageInputProps) {
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [singleText, setSingleText] = useState("");
  const [bulkText, setBulkText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const messages =
      mode === "single"
        ? [singleText.trim()].filter(Boolean)
        : bulkText
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean);

    if (messages.length === 0) {
      setError("Please enter at least one message.");
      return;
    }

    if (messages.length > 50) {
      setError("Maximum 50 messages per bulk submission.");
      return;
    }

    await onSubmitMessages(messages);
    if (mode === "single") setSingleText("");
    else setBulkText("");
  };

  const loadSamples = () => {
    setError(null);
    if (mode === "single") {
      setSingleText(SAMPLE_MESSAGES[0]);
    } else {
      setBulkText(SAMPLE_MESSAGES.join("\n"));
    }
  };

  return (
    <section
      aria-label="Incoming message intake"
      className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-lg bg-slate-950 p-1 border border-slate-800" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "single"}
            onClick={() => setMode("single")}
            className={`px-3 py-1.5 text-sm font-medium rounded-md transition ${
              mode === "single"
                ? "bg-sky-600 text-white"
                : "text-slate-300 hover:text-white"
            }`}
          >
            Single Message
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "bulk"}
            onClick={() => setMode("bulk")}
            className={`px-3 py-1.5 text-sm font-medium rounded-md transition ${
              mode === "bulk"
                ? "bg-sky-600 text-white"
                : "text-slate-300 hover:text-white"
            }`}
          >
            Bulk (1 per line)
          </button>
        </div>

        <button
          type="button"
          onClick={loadSamples}
          className="text-xs sm:text-sm text-sky-400 hover:text-sky-300 underline underline-offset-2"
        >
          Load sample {mode === "single" ? "message" : "batch"}
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        {mode === "single" ? (
          <div>
            <label htmlFor="single-msg" className="sr-only">
              Disaster message
            </label>
            <textarea
              id="single-msg"
              rows={3}
              maxLength={2000}
              value={singleText}
              onChange={(e) => setSingleText(e.target.value)}
              placeholder="Paste Hindi, Bengali (or romanized), or English distress message... Phone/ID numbers are masked automatically."
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        ) : (
          <div>
            <label htmlFor="bulk-msg" className="sr-only">
              Bulk disaster messages, one per line
            </label>
            <textarea
              id="bulk-msg"
              rows={5}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder="Paste multiple messages, one per line (max 50)..."
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs text-red-400">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-slate-400">
            Phone &amp; ID numbers are masked before AI processing and UI display.
          </p>
          <button
            type="submit"
            disabled={isLoading}
            className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-sm font-semibold transition cursor-pointer"
          >
            {isLoading ? "Triaging..." : "Triage & Rank"}
          </button>
        </div>
      </form>
    </section>
  );
}
