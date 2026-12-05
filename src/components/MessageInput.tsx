"use client";

import { useEffect, useRef, useState } from "react";
import { Translations } from "@/i18n";

interface MessageInputProps {
  onSubmitMessages: (messages: string[]) => Promise<void>;
  isLoading: boolean;
  t: Translations;
}

type VoiceLang = "hi-IN" | "bn-IN" | "en-IN";

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const SAMPLE_MESSAGES = [
  "Sector 14 bridge ke paas 12 log phanse hain, paani badh raha hai, 2 bacche ghayal hain. Call 9876543210",
  "রামনগর স্কুলের কাছে বন্যার জল ঢুকে গেছে, ১৫ জন লোক আটকে আছে, নৌকা আর খাবার দরকার।",
  "3 people trapped under collapsed wall near Station Road, 1 unconscious, heavy bleeding. Send ambulance!",
  "Need tarpaulin and drinking water at Ward 4 relief camp. No injuries reported.",
];

export function MessageInput({
  onSubmitMessages,
  isLoading,
  t,
}: MessageInputProps) {
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [singleText, setSingleText] = useState("");
  const [bulkText, setBulkText] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Voice input state
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [voiceLang, setVoiceLang] = useState<VoiceLang>("hi-IN");
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    setVoiceSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const toggleVoice = () => {
    setVoiceError(null);
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceSupported(false);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = voiceLang;
    rec.interimResults = false;
    rec.continuous = false;

    rec.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0]?.transcript ?? "")
        .join(" ")
        .trim();
      if (transcript) {
        // Put transcript in the text box for operator review — NEVER auto-submit
        if (mode === "single") {
          setSingleText((prev) => (prev ? `${prev} ${transcript}` : transcript));
        } else {
          setBulkText((prev) => (prev ? `${prev}\n${transcript}` : transcript));
        }
      }
    };

    rec.onerror = (ev) => {
      setVoiceError(`Mic error: ${ev.error}`);
      setIsListening(false);
    };

    rec.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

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
      setError(t.input.emptyError);
      return;
    }

    if (messages.length > 50) {
      setError(t.input.maxBulkError);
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
      className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-lg bg-slate-950 p-1 border border-slate-800" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "single"}
            onClick={() => setMode("single")}
            className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition ${
              mode === "single"
                ? "bg-sky-600 text-white"
                : "text-slate-300 hover:text-white"
            }`}
          >
            {t.input.singleTab}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "bulk"}
            onClick={() => setMode("bulk")}
            className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition ${
              mode === "bulk"
                ? "bg-sky-600 text-white"
                : "text-slate-300 hover:text-white"
            }`}
          >
            {t.input.bulkTab}
          </button>
        </div>

        <button
          type="button"
          onClick={loadSamples}
          className="text-xs sm:text-sm text-sky-400 hover:text-sky-300 underline underline-offset-2 cursor-pointer"
        >
          {mode === "single" ? t.input.loadSampleSingle : t.input.loadSampleBulk}
        </button>
      </div>

      {/* Voice Input Bar */}
      <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-200">{t.voice.title}</span>
          {voiceSupported ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="voice-lang">
                Speech language
              </label>
              <select
                id="voice-lang"
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value as VoiceLang)}
                disabled={isListening}
                className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
              >
                <option value="hi-IN">hi-IN (Hindi)</option>
                <option value="bn-IN">bn-IN (Bengali)</option>
                <option value="en-IN">en-IN (English)</option>
              </select>
              <button
                type="button"
                aria-pressed={isListening}
                onClick={toggleVoice}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                  isListening
                    ? "bg-red-600 hover:bg-red-500 text-white"
                    : "bg-slate-800 hover:bg-slate-700 text-slate-100"
                }`}
              >
                {isListening ? t.voice.stop : t.voice.start}
              </button>
              {isListening && (
                <span className="text-xs text-red-300 animate-pulse">
                  {t.voice.listening}
                </span>
              )}
            </div>
          ) : (
            <span className="text-xs text-slate-400">{t.voice.unsupported}</span>
          )}
        </div>
        <p className="text-[11px] text-slate-400">{t.voice.privacyNote}</p>
        {voiceError && (
          <p role="alert" className="text-xs text-rose-400">
            {voiceError}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        {mode === "single" ? (
          <div>
            <label htmlFor="single-msg" className="sr-only">
              {t.input.singleTab}
            </label>
            <textarea
              id="single-msg"
              rows={3}
              maxLength={2000}
              value={singleText}
              onChange={(e) => setSingleText(e.target.value)}
              placeholder={t.input.placeholderSingle}
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        ) : (
          <div>
            <label htmlFor="bulk-msg" className="sr-only">
              {t.input.bulkTab}
            </label>
            <textarea
              id="bulk-msg"
              rows={5}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={t.input.placeholderBulk}
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs text-red-400">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-400">{t.input.piiNote}</p>
          <button
            type="submit"
            disabled={isLoading}
            className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-sm font-semibold transition cursor-pointer"
          >
            {isLoading ? t.input.submitting : t.input.submit}
          </button>
        </div>
      </form>
    </section>
  );
}
