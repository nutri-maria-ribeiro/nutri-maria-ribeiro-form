import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Maria Ribeiro Nutricionista — Formulário',
  description:
    'Responda as perguntas e converse pelo WhatsApp para entender o melhor caminho para o seu objetivo.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-white text-neutral-800 antialiased">{children}</body>
    </html>
  );
}
