'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect, useState } from 'react';
import { api, setOrganization } from '@/lib/api';
import { useTheme } from '@/components/theme-provider';

type User = { name: string; email: string };
type Organization = { id: string; name: string; slug: string };
type Membership = { organization: Organization };

const nav = [
  ['Overview', '/dashboard', '◫'],
  ['Leads', '/leads', '◉'],
  ['Customers', '/customers', '◍'],
  ['Support', '/tickets', '▤'],
  ['AI assistant', '/assistant', '✳'],
  ['Knowledge base', '/knowledge', '▧'],
  ['ML insights', '/insights', '⌁'],
  ['Voice assistant', '/voice', '◖'],
  ['Automations', '/workflows', '↻'],
  ['Agent activity', '/agent', '◷'],
  ['Administration', '/admin', '⚙'],
] as const;

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useTheme();
  const [identity, setIdentity] = useState<User | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activeOrganization, setActiveOrganization] = useState('');
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([
      api<{ user: User; organizationId: string }>('/me'),
      api<Membership[]>('/organizations'),
    ]).then(([profile, memberships]) => {
      if (!alive) return;
      setIdentity(profile.user);
      const available = memberships.map(item => item.organization);
      setOrganizations(available);
      const stored = localStorage.getItem('nexus_org');
      const selected = available.find(org => org.id === stored)?.id
        ?? available.find(org => org.id === profile.organizationId)?.id
        ?? available[0]?.id
        ?? profile.organizationId;
      if (selected) {
        setActiveOrganization(selected);
        setOrganization(selected);
      }
    }).catch(() => {
      if (alive) router.replace('/login');
    }).finally(() => {
      if (alive) setLoading(false);
    });
    return () => { alive = false; };
  }, [router]);

  async function logout() {
    try { await api('/auth/logout', { method: 'POST' }); }
    finally {
      localStorage.removeItem('nexus_org');
      router.replace('/login');
    }
  }

  function changeOrganization(organizationId: string) {
    setOrganization(organizationId);
    setActiveOrganization(organizationId);
    setMobileOpen(false);
    router.push('/dashboard');
  }

  const currentPage = nav.find(([, url]) => path === url || path.startsWith(`${url}/`))?.[0] ?? 'Overview';

  if (loading) return <main className="workspace-loading" aria-busy="true" aria-label="Loading workspace">
    <span className="brandmark">N</span><div className="loading-line" />
  </main>;

  return <div className="shell">
    {mobileOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <aside className={`sidebar ${mobileOpen ? 'is-open' : ''}`} aria-label="Workspace navigation">
      <Link href="/dashboard" className="brand" onClick={() => setMobileOpen(false)}>
        <span className="brandmark">N</span><span className="brandword">AI Nexus</span>
      </Link>
      {organizations.length > 1 && <div className="organization-select-wrap">
        <label className="sr-only" htmlFor="organization-select">Active organization</label>
        <select id="organization-select" className="organization-select" value={activeOrganization} onChange={event => changeOrganization(event.target.value)}>
          {organizations.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}
        </select>
      </div>}
      <div className="navlabel">Workspace</div>
      <nav aria-label="Main navigation">
        {nav.map(([name, url, icon]) => {
          const active = path === url || path.startsWith(`${url}/`);
          return <Link key={url} href={url} className={`navitem ${active ? 'active' : ''}`} title={name} aria-current={active ? 'page' : undefined} onClick={() => setMobileOpen(false)}>
            <span className="navicon" aria-hidden="true">{icon}</span><span className="navtext">{name}</span>
          </Link>;
        })}
      </nav>
      <div className="sidefoot">Secure organization workspace<br />AI Nexus · v0.1</div>
    </aside>

    <div className="main" key={activeOrganization}>
      <header className="topbar">
        <div className="topbar-start">
          <button className="btn icon-button mobile-menu-button" aria-label="Open navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}>☰</button>
          <div className="crumb"><span className="desktop-crumb">Workspace&nbsp; / &nbsp;</span><b>{currentPage}</b></div>
        </div>
        <div className="topbar-actions">
          <button className="btn icon-button" onClick={toggleTheme} aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`} title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}>
            {resolvedTheme === 'dark' ? '☼' : '◐'}
          </button>
          <details className="user-menu">
            <summary className="userchip" aria-label="Open account menu">
              <span className="avatar">{identity?.name?.slice(0, 1).toUpperCase() ?? 'U'}</span>
              <span className="profile-name">{identity?.name ?? identity?.email ?? 'Account'}</span>
              <span className="micro" aria-hidden="true">⌄</span>
            </summary>
            <div className="user-menu-panel">
              <div className="user-menu-identity"><strong>{identity?.name}</strong><span>{identity?.email}</span></div>
              <button className="btn ghost" onClick={logout}>Sign out</button>
            </div>
          </details>
        </div>
      </header>
      {children}
    </div>
  </div>;
}
