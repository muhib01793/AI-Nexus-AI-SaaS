import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'AI Nexus | Business automation', description: 'Intelligent business automation platform' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
