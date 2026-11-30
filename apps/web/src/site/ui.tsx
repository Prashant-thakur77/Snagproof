// Small shared pieces for the public site: logo, tape tab, pills, bars, openers, reveal hooks.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';

export const LINKS = {
  app: '/app',
  capture: '/capture',
  check: '/check',
  apk: '/apk/snagproof-judge.apk',
  github: 'https://github.com/Prashant-thakur77/Snagproof',
};

export const NAV = [
  { to: '/how-it-works', label: 'How it works', n: 1 },
  { to: '/hybrid', label: 'Hybrid AI', n: 2 },
  { to: '/proof', label: 'Proof', n: 3 },
  { to: '/field', label: 'For the field', n: 4 },
  { to: '/pm', label: 'For PMs', n: 5 },
  { to: '/get-started', label: 'Get started', n: 6 },
] as const;

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

export function useMedia(query: string): boolean {
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

/** Adds .is-in to every .rv / .rv-mask / .rv-line / .rv-stagger inside the root once it scrolls into view. */
export function useRevealAll(dep: unknown) {
  useEffect(() => {
    const root = document.querySelector('.sp');
    if (!root) return;
    const els = root.querySelectorAll('.rv, .rv-mask, .rv-line, .rv-stagger, [data-reveal]');
    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.05 },
    );
    els.forEach((el) => {
      if (!el.classList.contains('is-in')) io.observe(el);
    });
    return () => io.disconnect();
  }, [dep]);
}

/** In-view flag for one element (plays once). */
export function useInView<T extends Element>(opts: { once?: boolean; threshold?: number } = {}) {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);
  const { once = true, threshold = 0.3 } = opts;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setInView(true);
          if (once) io.disconnect();
        } else if (!once) setInView(false);
      },
      { threshold },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [once, threshold]);
  return [ref, inView] as const;
}

/* ---------- logo ---------- */
export function Mark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 92" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <g fill="none" stroke="currentColor">
        <rect className="mark-bar b1" x="8" y="64" width="14" height="20" fill="currentColor" stroke="none" />
        <rect className="mark-bar b2" x="30" y="48.5" width="11" height="33" strokeWidth="5" />
        <rect className="mark-bar b3" x="49" y="32.5" width="11" height="49" strokeWidth="5" />
      </g>
      <g className="mark-tape" transform="rotate(-6 80 46)">
        <path d="M68 10L71.5 6.5L75 9.5L79 5.5L83 9L87 6L90 9L92 7.5V82.5L88.5 85.5L85 82.5L81 86L77 82.5L73 85.5L70 83L68 84.5Z" fill="var(--tape)" />
        <path d="M73 50L79.5 56.5L89.5 41" fill="none" stroke="#1F1C19" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Snagproof home" viewTransition>
      <Mark className="logo-mark" />
      <span className="logo-word" aria-hidden="true">
        Snagproof
      </span>
    </Link>
  );
}

/* ---------- tape tab ---------- */
// Torn short ends (6 teeth each side), straight long edges.
export const TAPE_PATH = 'M4 1H52L54 5L51 9L55 13L52 17L54 21L51 25L53 29H4L2 25L5 21L1 17L4 13L2 9L5 5Z';

export function TapeTab({
  n,
  size,
  tilt = -3,
  className = '',
  label,
  decorative,
}: {
  n: number | string;
  size?: 'sm' | 'lg';
  tilt?: number;
  className?: string;
  label?: string;
  decorative?: boolean;
}) {
  return (
    <span
      className={`tab ${size ?? ''} ${className}`}
      style={{ '--tilt': `${tilt}deg` } as CSSProperties}
      aria-label={decorative ? undefined : (label ?? `Item ${n}`)}
      aria-hidden={decorative || undefined}
      role={decorative ? undefined : 'img'}
    >
      <svg viewBox="0 0 56 30" preserveAspectRatio="none" aria-hidden="true">
        <path d={TAPE_PATH} />
      </svg>
      <b aria-hidden="true">{n}</b>
    </span>
  );
}

/* ---------- pills ---------- */
export type PillKind = 'device' | 'cloud' | 'queued' | 'rules' | 'checking';

const ICONS: Record<PillKind, ReactNode> = {
  device: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="4" y="4" width="8" height="8" />
      <path d="M6 1v3M10 1v3M6 12v3M10 12v3M1 6h3M1 10h3M12 6h3M12 10h3" />
    </svg>
  ),
  cloud: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M4.5 12.5h7.5a3 3 0 0 0 .3-6 4.2 4.2 0 0 0-8 1.2 2.4 2.4 0 0 0 .2 4.8Z" />
    </svg>
  ),
  checking: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M4.5 12.5h7.5a3 3 0 0 0 .3-6 4.2 4.2 0 0 0-8 1.2 2.4 2.4 0 0 0 .2 4.8Z" strokeDasharray="3 2" />
    </svg>
  ),
  queued: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.5V8l2.5 1.5" />
    </svg>
  ),
  rules: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="1.5" y="5" width="13" height="6" />
      <path d="M4 5v2.5M6.5 5v1.5M9 5v2.5M11.5 5v1.5" />
    </svg>
  ),
};

const LABELS: Record<PillKind, string> = {
  device: 'On device',
  cloud: 'Cloud',
  queued: 'Queued for cloud',
  rules: 'Rules (no AI)',
  checking: 'Checking…',
};

export function Pill({ kind, children }: { kind: PillKind; children?: ReactNode }) {
  return (
    <span className={`pill pill-${kind}`}>
      {ICONS[kind]}
      {children ?? LABELS[kind]}
    </span>
  );
}

export function Bars({ level, className = '', label }: { level: number; className?: string; label?: string }) {
  return (
    <span className={`bars ${className}`} role="img" aria-label={label ?? `Signal: ${level} of 4 bars`}>
      {[0, 1, 2, 3].map((i) => (
        <i key={i} className={i < level ? 'on' : ''} />
      ))}
    </span>
  );
}

/* ---------- text helpers ---------- */
/** A heading whose lines rise from line masks. Pass lines as an array. */
export function MaskLines({ lines }: { lines: string[] }) {
  return (
    <>
      {lines.map((l, i) => (
        <span key={i} className="rv-mask" style={{ '--i': i } as CSSProperties}>
          <span>{l}</span>
        </span>
      ))}
    </>
  );
}

export function TitleBlock({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="title-block" aria-label="Sheet">
      {rows.map(([k, v]) => (
        <FragmentPair key={k} k={k} v={v} />
      ))}
    </dl>
  );
}
function FragmentPair({ k, v }: { k: string; v: string }) {
  return (
    <>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </>
  );
}

export function Opener({
  readout,
  title,
  lead,
  sheet,
  children,
}: {
  readout: string;
  title: string[];
  lead: string;
  sheet: [string, string][];
  children?: ReactNode;
}) {
  return (
    <header className="opener">
      <div className="wrap">
        <div className="opener-grid">
          <div>
            <p className="readout">{readout}</p>
            <h1 className="page-h">
              {title.map((l, i) => (
                <span key={i} className="lift" style={{ '--i': i } as CSSProperties}>
                  {l}
                </span>
              ))}
            </h1>
            <p className="lead">{lead}</p>
            {children}
          </div>
          <div className="rv">
            <TitleBlock rows={sheet} />
          </div>
        </div>
      </div>
    </header>
  );
}

export function Arrow() {
  return (
    <span className="arr" aria-hidden="true">
      →
    </span>
  );
}

export function SiteLink({ to, children, className }: { to: string; children: ReactNode; className?: string }) {
  return (
    <Link to={to} className={className} viewTransition>
      {children}
    </Link>
  );
}

export function SectionHead({ readout, title, lead }: { readout?: string; title: string[]; lead?: string }) {
  return (
    <div className="sec-head">
      {readout ? <p className="readout">{readout}</p> : null}
      <h2>
        <MaskLines lines={title} />
      </h2>
      {lead ? <p className="lead rv">{lead}</p> : null}
    </div>
  );
}

export function CopyCmd({ cmd }: { cmd: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="cmd">
      <pre>
        <code>{cmd}</code>
      </pre>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(cmd).then(
            () => {
              setDone(true);
              setTimeout(() => setDone(false), 1600);
            },
            () => undefined,
          );
        }}
        aria-label="Copy command"
      >
        {done ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}
