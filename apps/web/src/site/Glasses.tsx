// Home "glasses" tour: built for AI wearables. A pair of camera glasses travels across a pinned stage
// as you scroll, through the walk and then the other jobs where the same walk-and-say works.
// Desktop: pinned and scrubbed by scroll. Phone and reduced motion: an idle 3D pair, then a plain list.
// The 3D scene is a lazy chunk; captions are always real DOM text; the canvas is aria-hidden.
import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { GlassesArt, WearableIcon, type WearableKind } from './art';
import { BEYOND, N_ALL, N_WALK, STATIONS, WALK } from './glasses-data';
import { Bars, Pill, TapeTab, useMedia, useReducedMotion } from './ui';
import type { SceneMode, TourStore } from './GlassesScene';

const Scene = lazy(() => import('./GlassesScene'));

const WEARABLES: { kind: WearableKind; label: string }[] = [
  { kind: 'glasses', label: 'Camera glasses' },
  { kind: 'helmet', label: 'Helmet or body cam' },
  { kind: 'clip', label: 'Clip-on camera' },
  { kind: 'phone', label: 'Phone' },
];
const TRADES = [
  { n: 12, trade: 'Drywall', title: 'Crack above outlet' },
  { n: 13, trade: 'Electrical', title: 'Outlet cover loose' },
  { n: 14, trade: 'Painting', title: 'Scuff by the door' },
];

/* Scroll budget per station, in viewport heights. The walk gets more room than the use cases. */
const PER_WALK = 0.62;
const PER_BEYOND = 0.42;
const END = N_ALL - 0.5;
const D_WALK = N_WALK * PER_WALK;
const RUN_VH = 100 + (D_WALK + (END - N_WALK) * PER_BEYOND) * 100;

function sFromD(d: number) {
  if (d < 0) return Math.max(-1, d);
  if (d < D_WALK) return d / PER_WALK;
  return N_WALK + (d - D_WALK) / PER_BEYOND;
}
function dFromS(s: number) {
  return s < N_WALK ? s * PER_WALK : D_WALK + (s - N_WALK) * PER_BEYOND;
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Mounts children once the element is within a screen of the viewport; reports on-screen state. */
function useNear<T extends Element>() {
  const ref = useRef<T | null>(null);
  const [near, setNear] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const a = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '100% 0px' });
    const b = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { rootMargin: '0px' });
    a.observe(el);
    b.observe(el);
    return () => {
      a.disconnect();
      b.disconnect();
    };
  }, []);
  return [ref, near, onScreen] as const;
}

function SceneSlot({ store, mode, running, near }: { store: TourStore; mode: SceneMode; running: boolean; near: boolean }) {
  const [gl] = useState(() => typeof window !== 'undefined' && hasWebGL());
  const fallback = <GlassesArt className="gl-fallback" />;
  if (!gl) return fallback;
  if (!near) return null;
  return (
    <SceneBoundary fallback={fallback}>
      <Suspense fallback={null}>
        <Scene store={store} mode={mode} running={running} />
      </Suspense>
    </SceneBoundary>
  );
}

function Caption({ i, active }: { i: number; active: number }) {
  const st = STATIONS[i];
  const beyond = i >= N_WALK;
  return (
    <article className={`gl-cap ${i === active ? 'is-on' : ''} ${i < active ? 'is-past' : ''}`} aria-labelledby={`gl-t-${st.key}`}>
      <p className="readout">
        {beyond ? `Beyond punch lists · ${i - N_WALK + 1} of ${BEYOND.length}` : `The walk · ${i + 1} of ${N_WALK}`}
      </p>
      <h3 id={`gl-t-${st.key}`}>{st.title}</h3>
      {beyond && i === N_WALK ? <p className="gl-where">Where the same walk-and-say works:</p> : null}
      {st.quote ? <blockquote className="gl-quote">“{st.quote}”</blockquote> : null}
      <p className="gl-body">{st.body}</p>
      <span className="gl-chip">{st.chip}</span>
    </article>
  );
}

/* Desktop overlays that sit beside the glasses: wearables, the spoken line, the punch card, the trade cards. */
function Overlays({ active }: { active: number }) {
  const k = STATIONS[active]?.key;
  const card = k === 'draft' || k === 'cloud' || k === 'trades';
  return (
    <div className="gl-ov" aria-hidden="true">
      <ul className={`gl-wear ${k === 'devices' ? 'is-on' : ''}`}>
        {WEARABLES.map((w, j) => (
          <li key={w.kind} style={{ '--j': j } as CSSProperties}>
            <WearableIcon kind={w.kind} />
            <span>{w.label}</span>
          </li>
        ))}
      </ul>
      <p className={`gl-say ${k === 'say' ? 'is-on' : ''}`}>
        <span className="gl-say-mic" />“{WALK.find((w) => w.key === 'say')?.quote}”
      </p>
      <div className={`gl-card hud ${card ? 'is-on' : ''} ${k === 'cloud' || k === 'trades' ? 'is-checked' : ''} ${k === 'trades' ? 'is-split' : ''}`}>
        <div className="gl-card-top">
          <TapeTab n={12} decorative />
          {k === 'draft' ? <Pill kind="device" /> : <Pill kind="cloud">Cloud · checked</Pill>}
        </div>
        <p className="gl-card-t">Crack above outlet</p>
        <p className="gl-card-m">Hallway · Drywall · Minor</p>
        <div className="gl-card-sig">
          <Bars level={k === 'draft' ? 0 : 4} label="" />
          <span>{k === 'draft' ? '0 bars · drafted here' : 'Back in signal'}</span>
        </div>
        <span className="gl-stamp">Checked</span>
      </div>
      <div className={`gl-up ${k === 'cloud' ? 'is-on' : ''}`}>
        <svg viewBox="0 0 20 120" preserveAspectRatio="none">
          <path d="M10 120V0" />
        </svg>
        <Pill kind="cloud">Cloud · checked</Pill>
      </div>
      <ul className={`gl-trades ${k === 'trades' ? 'is-on' : ''}`}>
        {TRADES.map((t, j) => (
          <li key={t.trade} className="hud" style={{ '--j': j } as CSSProperties}>
            <span className="readout">{t.trade}</span>
            <span className="gl-tr-row">
              <TapeTab n={t.n} size="sm" decorative />
              <span>{t.title}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Tour() {
  const runRef = useRef<HTMLDivElement | null>(null);
  const store = useMemo<TourStore>(() => ({ s: -1 }), []);
  const [active, setActive] = useState(0);
  const [stageRef, near, onScreen] = useNear<HTMLDivElement>();

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = 0;
      const el = runRef.current;
      if (!el) return;
      const vh = window.innerHeight;
      const top = el.getBoundingClientRect().top;
      const d = top > 0 ? -Math.min(1, top / vh) : -top / vh;
      const s = Math.min(END, sFromD(d));
      store.s = s;
      el.style.setProperty('--gp', String(Math.max(0, s) / (N_ALL - 1)));
      const a = Math.max(0, Math.min(N_ALL - 1, Math.round(s)));
      setActive(a);
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    tick();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [store]);

  const go = (i: number) => {
    const el = runRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY + dFromS(i) * window.innerHeight;
    window.scrollTo({ top, behavior: 'smooth' });
  };

  return (
    <div className="gl-run" ref={runRef} style={{ height: `${RUN_VH}vh` }}>
      <div className="gl-stage" ref={stageRef}>
        <div className="gl-scene">
          <SceneSlot store={store} mode="tour" running={onScreen} near={near} />
        </div>
        <Overlays active={active} />
        <div className="wrap gl-cols">
          <div className="gl-caps">
            {STATIONS.map((_, i) => (
              <Caption key={i} i={i} active={active} />
            ))}
          </div>
        </div>
        <nav className="gl-rail" aria-label="Glasses tour stations">
          <ol>
            {STATIONS.map((st, i) => (
              <li key={st.key} className={i === N_WALK ? 'gl-rail-gap' : ''}>
                <button
                  type="button"
                  className={i === active ? 'is-on' : ''}
                  aria-current={i === active ? 'step' : undefined}
                  aria-label={`${i < N_WALK ? 'The walk' : 'Beyond punch lists'}: ${st.title}`}
                  onClick={() => go(i)}
                >
                  <span className="gl-rail-l" aria-hidden="true">
                    {st.title}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </div>
    </div>
  );
}

function ListVersion({ reduced }: { reduced: boolean }) {
  const store = useMemo<TourStore>(() => ({ s: 0 }), []);
  const [boxRef, near, onScreen] = useNear<HTMLDivElement>();
  return (
    <div className="wrap">
      <div className="gl-idle" ref={boxRef}>
        <SceneSlot store={store} mode={reduced ? 'still' : 'idle'} running={onScreen} near={near} />
      </div>
      <ol className="gl-list">
        {STATIONS.map((st, i) => {
          const beyond = i >= N_WALK;
          return (
            <li key={st.key} className="hud">
              {i === N_WALK ? <p className="gl-where">Beyond punch lists: where the same walk-and-say works</p> : null}
              <p className="readout">{beyond ? `Beyond punch lists · ${i - N_WALK + 1}` : `The walk · ${i + 1}`}</p>
              <h3>{st.title}</h3>
              {st.quote ? <blockquote className="gl-quote">“{st.quote}”</blockquote> : null}
              <p className="gl-body">{st.body}</p>
              {st.key === 'devices' ? (
                <ul className="gl-wear is-on is-static" aria-label="Wearables">
                  {WEARABLES.map((w) => (
                    <li key={w.kind}>
                      <WearableIcon kind={w.kind} />
                      <span>{w.label}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {beyond ? <span className="gl-vig" aria-hidden="true" dangerouslySetInnerHTML={{ __html: (BEYOND[i - N_WALK] as { art: string }).art }} /> : null}
              <span className="gl-chip">{st.chip}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function GlassesTour() {
  const reduced = useReducedMotion();
  const wide = useMedia('(min-width: 768px) and (min-aspect-ratio: 5/4)');
  const pinned = wide && !reduced;
  return (
    <section className={`section gl ${pinned ? 'is-pinned' : 'is-list'}`} id="glasses" aria-labelledby="h-glasses">
      <div className="wrap">
        <div className="sec-head gl-head">
          <p className="readout">AI wearables · glasses, helmet cam, clip-on, phone</p>
          <h2 id="h-glasses">Built for AI wearables.</h2>
          <p className="gl-sub">Hands free: point, talk, done.</p>
          <p className="lead">
            Follow one pair of camera glasses through a walk, then through the other jobs where the same walk-and-say works.
          </p>
          {pinned ? (
            <a className="link gl-skip" href="#two-brains">
              Skip the tour
            </a>
          ) : null}
        </div>
      </div>
      {pinned ? <Tour /> : <ListVersion reduced={reduced} />}
    </section>
  );
}
