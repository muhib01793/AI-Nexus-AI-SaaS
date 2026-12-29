'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
export default function Home() {
  const router = useRouter(); const [busy, setBusy] = useState(true);
  useEffect(() => { api('/me').then(() => router.replace('/dashboard')).catch(() => router.replace('/login')).finally(() => setBusy(false)); }, [router]);
  return <main className="empty">{busy ? 'Loading your workspace…' : 'Opening AI Nexus…'}</main>;
}
