import type { Metadata } from "next";
import "./globals.css";
import "./adaptation.css";
export const metadata: Metadata = { title: "MetaLab — Seu próximo deck começa no meta", description: "Explore os principais decks Pokémon TCG do Limitless e gere listas de 60 cartas com base em resultados reais de torneios." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="pt-BR"><body>{children}</body></html>; }
