import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Newsreader } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  style: ["normal", "italic"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://bot-nova-ivory.vercel.app"
  ),
  title: {
    default: "BotNova — Answers cited to your PDF. Nothing else.",
    template: "%s · BotNova",
  },
  description:
    "Turn any public brochure or FAQ PDF into a strict document-only support assistant with exact page citations, deterministic refusal with lead capture, and a one-line Shadow DOM embed.",
  openGraph: {
    title: "BotNova — Answers cited to your PDF. Nothing else.",
    description:
      "Strict document-grounded AI assistants with page citations, lead capture on out-of-scope questions, and a 72-hour free trial.",
    siteName: "BotNova",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "BotNova — Answers cited to your PDF. Nothing else.",
    description:
      "Upload a public PDF. Get cited answers, zero hallucinations, and a safe one-line embed script.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${newsreader.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[var(--paper)] font-sans text-[var(--ink)] antialiased">
        {children}
      </body>
    </html>
  );
}
