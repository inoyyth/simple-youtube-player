import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "StreamQueue — YouTube Playlist & Search Player",
  description:
    "Search YouTube videos, load YouTube playlists, and manage an interactive playback queue powered by Next.js and YouTube Data API v3.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#0b0d12] text-slate-100">
        {children}
      </body>
    </html>
  );
}
