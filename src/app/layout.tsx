import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Duckgeon Master 2 — VTT Táctico Modular",
  description:
    "Mesa virtual táctica de D&D 5e con rejilla hexagonal/cuadrada, Canvas 2D ligero, Appwrite 2.0 Realtime y HUD modular.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark">
      <body className="min-h-screen bg-[#0c1017] text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
