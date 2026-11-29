// Where an AI step ran, in words and an icon (never colour alone). Tap to see why the router chose it.
import { useState } from 'react';
import { Cloud, CloudOff, Cpu, ListChecks, Loader2, Lock } from 'lucide-react';
import { cx } from '../lib/cx';

export type InferenceKind = 'on_device' | 'in_cloud' | 'queued' | 'held' | 'rules' | 'running' | 'skipped';

const STYLE: Record<InferenceKind, { label: string; cls: string; Icon: typeof Cpu }> = {
  on_device: { label: 'On device', cls: 'bg-[#CFF846] text-[#3B5700] border-[#B5DE2C]', Icon: Cpu },
  in_cloud: { label: 'Cloud', cls: 'bg-[#D9EAFF] text-[#1E4798] border-[#B9D4F7]', Icon: Cloud },
  queued: { label: 'Waiting for signal', cls: 'bg-[#DFDEDB] text-[#4F4D47] border-dashed border-[#8C8983]', Icon: CloudOff },
  held: { label: 'Held on this device', cls: 'bg-[#DFDEDB] text-[#4F4D47] border-dashed border-[#8C8983]', Icon: Lock },
  rules: { label: 'Rules, no AI', cls: 'bg-[#EBCFAD] text-[#6A4723] border-[#D9B78E]', Icon: ListChecks },
  running: { label: 'Working', cls: 'bg-sheet text-pencil border-hairline', Icon: Loader2 },
  skipped: { label: 'Skipped', cls: 'bg-track text-pencil border-hairline', Icon: ListChecks },
};

export function InferencePill({
  kind,
  model,
  latencyMs,
  why,
  className,
}: {
  kind: InferenceKind;
  model?: string;
  latencyMs?: number;
  why?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const s = STYLE[kind];
  const detail = [model, latencyMs != null && latencyMs > 0 ? `${(latencyMs / 1000).toFixed(1)} s` : null].filter(Boolean).join(', ');
  return (
    <span className={cx('relative inline-flex', className)}>
      <button
        type="button"
        onClick={() => why && setOpen((o) => !o)}
        aria-expanded={why ? open : undefined}
        aria-label={`${s.label}${detail ? `, ${detail}` : ''}${why ? '. Show why.' : ''}`}
        className={cx('inline-flex min-h-7 items-center gap-1 rounded-full border px-2.5 text-[13px] font-medium leading-none', s.cls)}
      >
        <s.Icon aria-hidden size={14} className={kind === 'running' ? 'animate-spin' : undefined} />
        <span>{s.label}</span>
        {detail && <span className="font-normal opacity-80">{detail}</span>}
      </button>
      {open && why && (
        <span role="status" className="absolute left-0 top-full z-20 mt-1 w-64 rounded-[10px] border border-hairline bg-sheet p-2 text-[13px] leading-snug text-graphite shadow-lift">
          Why here: {why}
        </span>
      )}
    </span>
  );
}
