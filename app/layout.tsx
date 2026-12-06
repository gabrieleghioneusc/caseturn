import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter, Inter_Tight } from "next/font/google";
import "./globals.css";

// Dynasty Labs type: Inter for the UI, Inter Tight for the wordmark and the interviewer's lines, Geist Mono for labels and numbers.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const interTight = Inter_Tight({ subsets: ["latin"], weight: ["300", "400", "500"], variable: "--font-inter-tight" });
const geistMono = Geist_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  title: { default: "CaseTurn", template: "%s · CaseTurn" },
  description: "Spoken case interview practice",
  icons: { icon: "/brand/dynasty-labs-mark.svg" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FBFAF8" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="system" className={`${inter.variable} ${interTight.variable} ${geistMono.variable}`}>
      <body className="min-h-screen font-sans text-[14px] leading-relaxed">{children}</body>
    </html>
  );
}
