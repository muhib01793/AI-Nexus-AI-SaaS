'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

type DashboardData = { leads: number; openTickets: number; customers: number; resolvedTickets: number; generatedAt: string };
type Ticket = { id: string; subject: string; status: string; priority: string; createdAt: string };

const shortcuts = [
  { label: 'Ask the assistant', detail: 'Get a quick answer or explore company knowledge.', href: '/assistant', icon: '✳' },
  { label: 'Add a lead', detail: 'Create a lead record for your team.', href: '/leads', icon: '◉' },
  { label: 'Upload knowledge', detail: 'Make a company document available to AI.', href: '/knowledge', icon: '▧' },
  { label: 'Review support', detail: 'See ticket status and customer requests.', href: '/tickets', icon: '▤' },
];

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [error, setError] = useState('');
  const [activityError, setActivityError] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.allSettled([api<DashboardData>('/dashboard'), api<Ticket[]>('/tickets')]).then(([summary, recent]) => {
      if (!alive) return;
      if (summary.status === 'fulfilled') setData(summary.value);
      else setError(summary.reason instanceof Error ? summary.reason.message : 'Could not load organization metrics.');
      if (recent.status === 'fulfilled') setTickets(recent.value.slice(0, 5));
      else setActivityError(recent.reason instanceof Error ? recent.reason.message : 'Recent tickets are unavailable.');
    });
    return () => { alive = false; };
  }, []);

  return <main className="content">
    <div className="pagehead">
      <div><div className="eyebrow">Workspace overview</div><h1 className="title">Your business, at a glance</h1><p className="subtitle">Live organization records and practical shortcuts for the work ahead.</p></div>
      <Link className="btn" href="/assistant">Ask AI Nexus <span aria-hidden="true">↗</span></Link>
    </div>

    {error && <div className="notice error" role="alert">Dashboard metrics could not load: {error}</div>}
    {!data && !error && <section className="grid cards" aria-label="Loading dashboard metrics" aria-busy="true">{[0, 1, 2, 3].map(item => <div className="card skeleton-card" key={item}><div className="loading-line"/><div className="loading-line"/></div>)}</section>}
    {data && <section className="grid cards" aria-label="Current organization metrics">
      {[
        ['Open tickets', data.openTickets, 'Open, in progress, or waiting'],
        ['Active leads', data.leads, 'Current pipeline records'],
        ['Customers', data.customers, 'Records in this organization'],
        ['Resolved tickets', data.resolvedTickets, 'Resolved or closed'],
      ].map(([label, value, note]) => <article className="card" key={String(label)}>
        <div className="metric-label">{label}</div><div className="metric-value">{value}</div><div className="metric-note">{note}</div>
      </article>)}
    </section>}

    <section className="grid dashboard-columns">
      <div className="panel">
        <div className="panel-heading-row"><div><h2 className="panel-title">Recent support activity</h2><p className="panel-subtitle">Latest tickets recorded for this organization.</p></div><Link className="text-link" href="/tickets">All tickets <span aria-hidden="true">↗</span></Link></div>
        {activityError && <div className="notice error" role="alert">{activityError}</div>}
        {!activityError && !data && <div className="loading-line" aria-label="Loading recent activity" />}
        {data && !activityError && tickets.length === 0 && <div className="empty"><div className="empty-mark">▤</div>No tickets yet. New support requests will show up here.</div>}
        {tickets.length > 0 && <div className="table-wrap"><table className="table"><thead><tr><th>Request</th><th>Status</th><th>Priority</th><th>Created</th></tr></thead><tbody>
          {tickets.map(ticket => <tr key={ticket.id}><td><b>{ticket.subject}</b></td><td><span className="pill">{ticket.status.replaceAll('_', ' ')}</span></td><td>{ticket.priority}</td><td>{new Date(ticket.createdAt).toLocaleDateString()}</td></tr>)}
        </tbody></table></div>}
        {data && <div className="micro dashboard-refresh">Counts refreshed {new Date(data.generatedAt).toLocaleTimeString()}</div>}
      </div>

      <div className="panel">
        <h2 className="panel-title">Quick actions</h2><p className="panel-subtitle">Jump into a common task.</p>
        <div className="quick-actions">{shortcuts.map(item => <Link href={item.href} className="quick-action" key={item.href}>
          <span className="quick-action-icon" aria-hidden="true">{item.icon}</span><span className="quick-action-copy"><strong>{item.label}</strong><small>{item.detail}</small></span><span className="quick-action-arrow" aria-hidden="true">↗</span>
        </Link>)}</div>
      </div>
    </section>

    <section className="dashboard-footnote"><span className="dashboard-footnote-icon" aria-hidden="true">✓</span><span><strong>Grounded in your workspace.</strong> AI answers can use organization knowledge when relevant. Review source references before relying on company-specific details.</span></section>
  </main>;
}
