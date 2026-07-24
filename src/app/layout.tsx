import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IA Prova",
  description: "Banco de questoes e trilhas de estudo para concursos com apoio de IA.",
  manifest: "/manifest.webmanifest"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
