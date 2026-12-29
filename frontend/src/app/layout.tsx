import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "Annapurna — Surplus Food Donation & Safety Triage",
  description:
    "Donate surplus food without signing up. Hybrid food-safety rules + Gemini Vision categorize food as Safe to Eat (Green) or Compost (Red), with live volunteer delivery trail tracking.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col antialiased">
        <Navbar />
        <main className="flex-1">{children}</main>
        <footer className="mt-16 border-t border-stone-200/90 bg-white py-8 text-xs text-stone-500">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6">
            <p>
              <strong className="text-stone-800">Annapurna</strong> · Zero-signup community food rescue &amp; compost diversion.
            </p>
            <p>
              Fail-safe policy: <span className="font-semibold text-emerald-700">GREEN</span> goes to Community Drop Points ·{" "}
              <span className="font-semibold text-red-700">RED</span> goes strictly to Compost Hubs.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
