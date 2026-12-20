import type { Metadata } from "next";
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

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://bot-nova-ivory.vercel.app"
  ),
  title: {
    default: "BotNova — A chatbot that only uses your PDF",
    template: "%s · BotNova",
  },
  description:
    "Upload your brochure, FAQ, or price list. Customers get straight answers with page numbers. When something is missing, the bot asks for their email or phone instead of guessing.",
  openGraph: {
    title: "BotNova — A chatbot that only uses your PDF",
    description:
      "Simple, accurate chat assistant built from your PDF. Free 72-hour trial, no card needed.",
    siteName: "BotNova",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "BotNova — A chatbot that only uses your PDF",
    description:
      "Upload a public PDF. Get clear answers with page numbers and paste one line of code on your website.",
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
