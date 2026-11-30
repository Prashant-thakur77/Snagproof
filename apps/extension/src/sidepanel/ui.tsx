import { useState, useSyncExternalStore } from 'react';
import { Cloud, CloudOff, Cpu, ListChecks, Loader2 } from 'lucide-react';
import { sessionCalls, subscribeCalls, type Source } from '../hybrid';

export type PillKind = Source | 'running';

const PILL: Record<PillKind, { label: string; Icon: typeof Cpu }> = {
  on_device: { label: 'On device', Icon: Cpu },
  in_cloud: { label: 'Cloud', Icon: Cloud },
  queued: { label: 'Waiting for signal', Icon: CloudOff },
  rules: { label: 'Rules, no AI', Icon: ListChecks },
  running: { label: 'Working', Icon: Loader2 },
  skipped: { label: 'Skipped', Icon: ListChecks },
};

export const sourceLabel = (s: PillKind) => PILL[s].label;

export function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

/** Where an AI step ran, in words and an icon (never colour alone). Tap for the router's reason. */
export function InferencePill({ kind, latencyMs, model, why }: { kind: PillKind; latencyMs?: number; model?: string; why?: string }) {
  const [open, setOpen] = useState(false);
  const s = PILL[kind];
  const detail = latencyMs != null && latencyMs > 0 ? seconds(latencyMs) : null;
  return (
    <span className="pill-wrap">
      <button
        type="button"
        className={`pill ${kind}`}
        onClick={() => why && setOpen((o) => !o)}
        aria-expanded={why ? open : undefined}
        aria-label={`${s.label}${model && model !== '-' ? `, ${model}` : ''}${detail ? `, ${detail}` : ''}${why ? '. Why here?' : ''}`}
        title={model && model !== '-' ? model : undefined}
      >
        <s.Icon aria-hidden />
        <span>{s.label}</span>
        {detail && <span className="detail">· {detail}</span>}
        {why && <span className="why">Why here?</span>}
      </button>
      {open && why && (
        <span className="why-text" role="status">
          {why}
          {model && model !== '-' ? ` (${model})` : ''}
        </span>
      )}
    </span>
  );
}

export function Mark() {
  return (
    <svg viewBox="0 0 100 92" aria-hidden>
      <g fill="none" stroke="#1F1C19">
        <rect x="8" y="64" width="14" height="20" fill="#1F1C19" stroke="none" />
        <rect x="30" y="48.5" width="11" height="33" strokeWidth="5" />
        <rect x="49" y="32.5" width="11" height="49" strokeWidth="5" />
      </g>
      <g transform="rotate(-6 80 46)">
        <path d="M68 10L71.5 6.5L75 9.5L79 5.5L83 9L87 6L90 9L92 7.5V82.5L88.5 85.5L85 82.5L81 86L77 82.5L73 85.5L70 83L68 84.5Z" fill="#6CB2EC" />
        <path d="M73 50L79.5 56.5L89.5 41" fill="none" stroke="#1F1C19" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

const TASK_NAME: Record<string, string> = { T10: 'Trade message', T11: 'Find punch items' };

export function CallsPanel() {
  const calls = useSyncExternalStore(subscribeCalls, () => sessionCalls().length);
  const list = sessionCalls();
  return (
    <details className="calls">
      <summary>Calls this session ({calls})</summary>
      {list.length === 0 ? (
        <p className="empty">Nothing yet. Each AI call shows here with where it ran and how long it took.</p>
      ) : (
        <ol>
          {list.map((c) => (
            <li key={c.id}>
              <span className="task">{TASK_NAME[c.task] ?? c.task}</span>
              <span>
                {sourceLabel(c.source)}
                {c.ok ? '' : ' · failed'}
                <span className="hint" style={{ display: 'block', margin: 0 }}>{c.explain}</span>
              </span>
              <span className="num">{c.latencyMs > 0 ? seconds(c.latencyMs) : '-'}</span>
            </li>
          ))}
        </ol>
      )}
    </details>
  );
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}
