import type { Metadata } from 'next';
import { ThemeProvider } from '@/components/theme-provider';
import './globals.css';
export const metadata: Metadata = {
  title: { default: 'AI Nexus', template: '%s | AI Nexus' },
  description: 'A secure workspace for customer operations, business knowledge, and AI assistance.',
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><body><ThemeProvider>{children}</ThemeProvider></body></html>;
}
