import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sahay — Disaster Message Triage",
  description:
    "Explainable, human-verified disaster message triage for control-room operators.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-950 text-slate-100 font-sans">
        {children}
      </body>
    </html>
  );
}
