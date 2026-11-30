// /overview — a PM's read on the whole project: how many items are where, which trades and rooms
// carry the most, and how severe. Everything comes from the live punch list, so it updates as walks sync.
import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { AlertTriangle, CircleDot, ClipboardList, Send, CheckCircle2 } from 'lucide-react';
import { useCurrentProject } from '../api/project';
import { useItems, useProject } from '../api/hooks';
import { SEVERITY_LABEL, STATUS_LABEL, TRADE_LABEL, type Severity, type Trade, type ItemOut } from '../api/types';
import { toBars, type Bar } from '../features/overview/bars';
import { itemsToCsv } from '../features/overview/csv';
import { cx } from '../lib/cx';

function Tile({ label, value, tone, Icon }: { label: string; value: number; tone?: 'safety' | 'hold' | 'tape' | 'plain'; Icon: typeof CircleDot }) {
  const ink = tone === 'safety' ? 'text-safety' : tone === 'hold' ? 'text-hold-ink' : tone === 'tape' ? 'text-tape-ink' : 'text-graphite';
  return (
    <div className="rounded-[14px] border border-hairline bg-sheet p-3">
      <p className="flex items-center gap-1.5 text-secondary text-pencil"><Icon aria-hidden size={15} /> {label}</p>
      <p className={cx('mt-1 font-expanded text-display font-semibold tabular-nums', ink)}>{value}</p>
    </div>
  );
}

function Bars({ title, bars, hue = 'bg-tape', unit = 'items', hrefFor }: { title: string; bars: Bar[]; hue?: string; unit?: string; hrefFor?: (key: string) => string }) {
  if (bars.length === 0) return null;
  return (
    <section className="rounded-[16px] border border-hairline bg-sheet p-4">
      <h2 className="text-title font-semibold">{title}</h2>
      <ul className="mt-3 space-y-1">
        {bars.map((b) => {
          const row = (
            <span className="grid grid-cols-[9rem_1fr_2rem] items-center gap-3">
              <span className="truncate text-body">{b.label}</span>
              <span className="h-3.5 rounded-[4px] bg-track" role="img" aria-label={`${b.label}: ${b.value} ${unit}`}>
                <span className={cx('block h-full rounded-[4px]', hue)} style={{ width: `${Math.max(4, b.pct * 100)}%` }} />
              </span>
              <span className="text-right text-body font-semibold tabular-nums">{b.value}</span>
            </span>
          );
          return (
            <li key={b.key} title={`${b.label}: ${b.value} ${unit}`}>
              {hrefFor ? (
                <Link to={hrefFor(b.key)} className="-mx-1 block rounded-[8px] px-1 py-1 hover:bg-track" aria-label={`Show ${b.value} ${b.label} ${unit}`}>
                  {row}
                </Link>
              ) : (
                <span className="block py-1">{row}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const SEVERITY_TONE: Record<Severity, string> = { safety: 'bg-safety', functional: 'bg-[#a53e00]', cosmetic: 'bg-[#8c8983]' };

export default function OverviewPage() {
  const { projectId } = useCurrentProject();
  const project = useProject(projectId ?? undefined);
  const items = useItems(projectId ?? undefined);

  const facets = items.data?.facets;
  const counts = items.data?.counts;
  const tradeBars = useMemo(() => (facets ? toBars(facets.trade as Record<string, number>, (k) => TRADE_LABEL[k as keyof typeof TRADE_LABEL] ?? k) : []), [facets]);
  const roomBars = useMemo(() => (facets ? toBars(facets.room, (k) => k) : []), [facets]);
  const sevBars = useMemo(() => {
    if (!facets) return [];
    const order: Severity[] = ['safety', 'functional', 'cosmetic'];
    const max = Math.max(1, ...order.map((s) => facets.severity[s] ?? 0));
    return order
      .map((s) => ({ key: s, label: SEVERITY_LABEL[s], value: facets.severity[s] ?? 0, pct: (facets.severity[s] ?? 0) / max }))
      .filter((b) => b.value > 0);
  }, [facets]);

  const safety = facets?.severity.safety ?? 0;
  const loading = items.isLoading || !counts;

  // Open items grouped by trade — the list each subcontractor is actually handed.
  const byTrade = useMemo(() => {
    const open = (items.data?.items ?? []).filter((i) => i.status !== 'closed');
    const groups = (Object.keys(TRADE_LABEL) as Trade[])
      .map((trade) => ({ trade, items: open.filter((i) => i.trade === trade).sort((a, b) => a.number - b.number) }))
      .filter((g) => g.items.length > 0);
    return groups;
  }, [items.data]);

  function exportCsv() {
    const rows = items.data?.items ?? [];
    if (rows.length === 0) return;
    const name = (project.data?.name ?? 'punch-list').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    const blob = new Blob(['﻿' + itemsToCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}-punch-list.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-[1000px] px-4 pb-16 pt-[calc(var(--sat)+16px)] text-graphite">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="font-expanded text-display font-semibold">Project overview</h1>
        {counts && counts.all > 0 && (
          <span className="ml-auto flex gap-2">
            <button type="button" onClick={() => window.print()} className="min-h-9 rounded-full border border-hairline bg-sheet px-3 text-[13px] font-semibold text-graphite">
              Print report
            </button>
            <button type="button" onClick={exportCsv} className="min-h-9 rounded-full border border-hairline bg-sheet px-3 text-[13px] font-semibold text-graphite">
              Export CSV
            </button>
          </span>
        )}
        <Link to="/app" className={cx('text-body text-tape-ink underline', !(counts && counts.all > 0) && 'ml-auto')}>Punch list</Link>
        <Link to="/console" className="text-body text-tape-ink underline">Hybrid Console</Link>
      </header>
      <p className="mt-2 text-body text-pencil">
        {project.data ? project.data.name : 'Loading the project…'}
        {counts ? ` · ${counts.all} ${counts.all === 1 ? 'item' : 'items'} on the list` : ''}
      </p>

      {loading ? (
        <p className="mt-6 text-body text-pencil">Loading the numbers…</p>
      ) : counts.all === 0 ? (
        <p className="mt-6 rounded-[14px] border border-hairline bg-sheet p-4 text-body text-pencil">
          No items yet. <Link to="/capture" className="text-tape-ink underline">Capture a walk</Link> and they’ll show up here.
        </p>
      ) : (
        <>
          {(() => {
            const pct = counts.all ? Math.round((counts.signed_off / counts.all) * 100) : 0;
            const left = counts.all - counts.signed_off;
            return (
              <section className="mt-5 rounded-[16px] border border-hairline bg-sheet p-4" aria-label="Ready for handover">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-title font-semibold">Ready for handover</h2>
                  <p className="text-body text-pencil">
                    <span className="font-expanded text-card font-semibold text-graphite tabular-nums">{pct}%</span> signed off ·{' '}
                    {left === 0 ? 'nothing left to fix' : `${left} ${left === 1 ? 'item' : 'items'} to go${safety > 0 ? `, ${safety} safety` : ''}`}
                  </p>
                </div>
                <div
                  className="mt-3 h-4 overflow-hidden rounded-[6px] bg-track"
                  role="progressbar"
                  aria-label="Share of items signed off"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={pct}
                >
                  <div className="h-full rounded-[6px] bg-tape transition-[width] duration-500" style={{ width: `${Math.max(pct, pct > 0 ? 3 : 0)}%` }} />
                </div>
              </section>
            );
          })()}

          <section className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5" aria-label="Where the items stand">
            <Tile label="Open" value={counts.open} tone="tape" Icon={CircleDot} />
            <Tile label="Needs a look" value={counts.needs_review} tone="hold" Icon={ClipboardList} />
            <Tile label="Dispatched" value={Math.max(0, counts.all - counts.open - counts.needs_review - counts.signed_off)} Icon={Send} />
            <Tile label="Signed off" value={counts.signed_off} Icon={CheckCircle2} />
            <Tile label="Safety items" value={safety} tone={safety > 0 ? 'safety' : 'plain'} Icon={AlertTriangle} />
          </section>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Bars title="By trade" bars={tradeBars} hrefFor={(k) => `/app?show=all&trade=${encodeURIComponent(k)}`} />
            <Bars title="By room" bars={roomBars} hrefFor={(k) => `/app?show=all&room=${encodeURIComponent(k)}`} />
          </div>

          {sevBars.length > 0 && (
            <section className="mt-4 rounded-[16px] border border-hairline bg-sheet p-4">
              <h2 className="text-title font-semibold">By severity</h2>
              <p className="text-secondary text-pencil">Safety first: these never sign off on the device, only after a cloud check.</p>
              <ul className="mt-3 space-y-2">
                {sevBars.map((b) => (
                  <li key={b.key} title={`${b.label}: ${b.value}`}>
                    <Link to={`/app?show=all&severity=${b.key}`} className="-mx-1 grid grid-cols-[7rem_1fr_2rem] items-center gap-3 rounded-[8px] px-1 py-1 hover:bg-track" aria-label={`Show ${b.value} ${b.label} items`}>
                      <span className="flex items-center gap-1.5 text-body">
                        {b.key === 'safety' && <AlertTriangle aria-hidden size={14} className="text-safety" />}
                        {b.label}
                      </span>
                      <span className="h-3.5 rounded-[4px] bg-track" role="img" aria-label={`${b.label}: ${b.value} items`}>
                        <span className={cx('block h-full rounded-[4px]', SEVERITY_TONE[b.key as Severity])} style={{ width: `${Math.max(4, b.pct * 100)}%` }} />
                      </span>
                      <span className="text-right text-body font-semibold tabular-nums">{b.value}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {counts && counts.all > 0 && project.data && createPortal(
        <article className="print-report" aria-hidden="true">
          <header>
            <p className="pr-kicker">Punch list report</p>
            <h1>{project.data.name}</h1>
            <p className="pr-meta">
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} ·{' '}
              {counts.open} open · {counts.needs_review} need a look · {counts.signed_off} signed off · {safety} safety
            </p>
          </header>
          {byTrade.map((g) => (
            <section key={g.trade} className="pr-trade">
              <h2>{TRADE_LABEL[g.trade]} · {g.items.length}</h2>
              <table>
                <thead>
                  <tr><th>#</th><th>Item</th><th>Room</th><th>Severity</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {g.items.map((i: ItemOut) => (
                    <tr key={i.id}>
                      <td>{i.number}</td>
                      <td>
                        <strong>{i.title}</strong>
                        {i.review_reason && <span className="pr-why">{i.review_reason}</span>}
                      </td>
                      <td>{i.room ?? '—'}</td>
                      <td>{SEVERITY_LABEL[i.severity]}</td>
                      <td>{STATUS_LABEL[i.status]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
          <footer>Open items only, grouped by trade. Prepared with Snagproof; every item links to its photo evidence in the project.</footer>
        </article>,
        document.body,
      )}
    </div>
  );
}
