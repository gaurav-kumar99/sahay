"use client";

interface AiOfflineBannerProps {
  visible: boolean;
  reason?: string;
}

export function AiOfflineBanner({ visible, reason }: AiOfflineBannerProps) {
  if (!visible) return null;

  return (
    <div
      role="alert"
      className="bg-red-950/80 border border-red-700 text-red-100 rounded-lg px-4 py-3 text-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
    >
      <div>
        <span className="font-semibold text-red-200">AI offline:</span>{" "}
        <span>
          Using deterministic keyword-based fallback extraction. Verify all cards carefully.
        </span>
      </div>
      {reason && (
        <span className="text-xs text-red-300 font-mono truncate max-w-md" title={reason}>
          {reason}
        </span>
      )}
    </div>
  );
}
