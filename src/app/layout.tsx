import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cleave",
  description: "Play, build, and hang out with friends on Cleave.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#121316] text-zinc-100 antialiased">
        {children}
      </body>
    </html>
  );
}
