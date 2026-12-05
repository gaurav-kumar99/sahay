"use client";

export function DisclaimerBanner({ text }: { text: string }) {
  return (
    <div
      role="status"
      className="bg-amber-950 text-amber-100 border-b border-amber-800 px-4 py-2 text-xs sm:text-sm font-medium text-center"
    >
      {text}
    </div>
  );
}
