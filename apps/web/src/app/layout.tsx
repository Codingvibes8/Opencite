import type { Metadata, Viewport } from 'next';
import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'OpenCite — AI visibility tracking',
    template: '%s · OpenCite',
  },
  description:
    'Track how ChatGPT, Perplexity, Gemini, and Claude cite your brand — open source, self-hosted, and bring-your-own-key.',
  applicationName: 'OpenCite',
};

export const viewport: Viewport = {
  themeColor: '#161512',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-screen bg-paper font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
