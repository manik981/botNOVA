import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#eef2f2",
};

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://bot-nova-ivory.vercel.app"
  ),
  title: {
    default: "BotNova — Build custom chatbots from your PDFs",
    template: "%s · BotNova",
  },
  description:
    "BotNova helps you build custom support chatbots from your brochures, FAQs, or price lists. Your bots answer only from your PDFs and ask for contact details instead of guessing.",
  openGraph: {
    title: "BotNova — Build custom chatbots from your PDFs",
    description:
      "Create your own PDF-powered website chatbot in minutes. Free 72-hour trial, no card needed.",
    siteName: "BotNova",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "BotNova — Build custom chatbots from your PDFs",
    description:
      "Create custom chatbots from your PDFs and add your bot to any site with one line of code.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[var(--paper)] font-sans text-[var(--ink)] antialiased">
        {children}
      </body>
    </html>
  );
}
