// Home hero signature: "No bars. Still writing."
// One renderer driven by progress p (0..1). Desktop: p follows scroll while the hero is pinned (CSS sticky).
// Phone: p runs as a 7 s loop with Pause. Reduced motion: final state plus a "Step through" control.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { GroutFrame, KitchenWall, Thumb } from './art';
import { Arrow, Bars, LINKS, Pill, SiteLink, TapeTab, useMedia, useReducedMotion, type PillKind } from './ui';
import { Link } from 'react-router';

type ItemN = 7 | 8 | 9;
const ITEMS: { n: ItemN; title: string; meta: string; quote: string; land: number }[] = [
  { n: 7, title: 'Outlet cover cracked', meta: 'Kitchen · Electrical', quote: 'Outlet cover’s cracked.', land: 0.22 },
  { n: 8, title: 'Cabinet door rubs frame', meta: 'Kitchen · Carpentry', quote: 'Cabinet door rubs the frame on the right.', land: 0.34 },
  { n: 9, title: 'Caulk gap at backsplash', meta: 'Kitchen · Painting', quote: 'Gap in the caulk where the counter meets the tile.', land: 0.46 },
];
const CLAIM_AT = 0.56;
const BARS_UP = [0.64, 0.66, 0.68, 0.7];
const BARS_DOWN = [0.05, 0.08, 0.11, 0.14];
const FLIP_AT = [0.73, 0.745, 0.76];
const SHARP_AT = 0.735;
const OUTLINE_AT = [0.77, 0.785, 0.8];
const CATCH_AT = 0.83;
const CLOUD_AT = 0.86;
const STRIKE_AT = 0.91;
const VERDICT_AT = 0.95;

const STEPS = [
  { p: 0.02, from: 0, label: 'Walking down to the basement' },
  { p: 0.16, from: 0.14, label: 'No signal. Still drafting on the device' },
  { p: 0.5, from: 0.2, label: 'Items keep landing on the device' },
  { p: 0.6, from: 0.52, label: 'The re-walk: “Said fixed”, queued' },
  { p: 0.82, from: 0.63, label: 'Back upstairs: the cloud checks each item' },
  { p: 1, from: 0.83, label: 'Caught: marked fixed, still visible' },
];

function derive(p: number) {
  let bars = 4;
  BARS_DOWN.forEach((t) => {
    if (p >= t) bars--;
  });
  if (p >= BARS_UP[0]) bars = BARS_UP.filter((t) => p >= t).length;
  const dead = bars === 0;
  const landed = ITEMS.map((it) => p >= it.land);
  const dots = ITEMS.map((it) => p >= it.land - 0.05);
  const claim = p >= CLAIM_AT;
  const flipped = FLIP_AT.map((t) => p >= t);
  const sharpSteps = p < SHARP_AT ? 0 : Math.min(3, Math.floor((p - SHARP_AT) / 0.012) + 1);
  const outlines = OUTLINE_AT.map((t) => p >= t);
  const waiting = landed.filter(Boolean).length + (claim ? 1 : 0) - flipped.filter(Boolean).length - (p >= CATCH_AT ? 1 : 0);
  let caption: string | null = null;
  for (const it of ITEMS) if (p >= it.land - 0.06 && p < it.land + 0.06) caption = it.quote;
  if (p >= CLAIM_AT - 0.05 && p < CLAIM_AT + 0.05) caption = 'Bathroom. Item 3, the grout. That’s fixed.';
  if (p < BARS_DOWN[0]) caption = 'Heading down to storage, level B1.';
  return {
    bars,
    dead,
    landed,
    dots,
    claim,
    flipped,
    sharpSteps,
    outlines,
    waiting: Math.max(0, waiting),
    caption,
    online: !dead,
    catchOpen: p >= CATCH_AT,
    cloud: p >= CLOUD_AT,
    strike: p >= STRIKE_AT,
    verdict: p >= VERDICT_AT,
  };
}

export function Signature() {
  const reduced = useReducedMotion();
  const desktop = useMedia('(min-width: 1000px)');
  const pinned = desktop && !reduced;
  const [p, setP] = useState(() => (reduced ? 1 : 0));
  const [paused, setPaused] = useState(false);
  const [step, setStep] = useState(STEPS.length - 1);
  const secRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const progRef = useRef<HTMLDivElement | null>(null);

  // Desktop: progress follows scroll through the pinned section.
  useEffect(() => {
    if (!pinned) return;
    let raf = 0;
    const tick = () => {
      raf = 0;
      const el = secRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const total = el.offsetHeight - window.innerHeight;
      const np = Math.min(1, Math.max(0, -r.top / Math.max(1, total)));
      progRef.current?.style.setProperty('--p', String(np));
      setP((old) => (Math.abs(old - np) > 0.002 ? np : old));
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
  }, [pinned]);

  // Phone: a 7 s loop (plus a 2.2 s hold on the verdict) while the stage is on screen.
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (pinned || reduced) return;
    const el = stageRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.intersectionRatio >= 0.5), { threshold: [0, 0.5, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, [pinned, reduced]);
  const tRef = useRef(0);
  useEffect(() => {
    if (pinned || reduced || paused || !visible) return;
    let raf = 0;
    let last = performance.now();
    const LOOP = 7000;
    const HOLD = 2200;
    const frame = (now: number) => {
      tRef.current = (tRef.current + (now - last)) % (LOOP + HOLD);
      last = now;
      const np = Math.min(1, tRef.current / LOOP);
      progRef.current?.style.setProperty('--p', String(np));
      setP(np);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [pinned, reduced, paused, visible]);

  // Reduced motion: stepped states.
  useEffect(() => {
    if (reduced) setP(STEPS[step].p);
  }, [reduced, step]);
  useEffect(() => {
    if (!pinned && !reduced) progRef.current?.style.setProperty('--p', String(p));
  }, [p, pinned, reduced]);

  const s = useMemo(() => derive(p), [p]);
  const nextStep = useCallback(() => setStep((i) => (i + 1) % STEPS.length), []);

  const readout = s.dead
    ? '[ NO SIGNAL ]'
    : p < BARS_UP[0]
      ? 'UNIT 2B · STAIR B · LEVEL B1'
      : s.bars < 4
        ? 'UNIT 2B · BACK UPSTAIRS'
        : 'UNIT 2B · LEVEL 1 · ONLINE';
  const routeTo: PillKind = s.dead ? 'device' : p > 0.6 ? 'cloud' : 'device';

  return (
    <section ref={secRef} className={`hero ${pinned ? 'is-pinned' : ''}`} aria-labelledby="hero-h">
      <div className="hero-pin">
        <div className="wrap hero-in">
          <div className="hero-copy">
            <p className="readout">
              <Bars level={s.bars} label={`Signal in the demo: ${s.bars} of 4 bars`} />
              <span>Punch walks · any camera glasses or a phone</span>
            </p>
            <h1 id="hero-h" className="hero-h">
              No bars. Still writing the punch list.
            </h1>
            <p className="lead">
              Point at the problem and say what’s wrong. Snagproof drafts the punch item on the device as you speak, even in a basement with zero bars.
              When signal returns, the cloud checks each item against its photo and catches false “it’s fixed” claims.
            </p>
            <div className="row-wrap">
              <Link className="btn btn-primary" to={LINKS.app}>
                Open the live app <Arrow />
              </Link>
              <Link className="btn btn-ghost" to={LINKS.capture}>
                Try Capture on Chrome
              </Link>
            </div>
            <p className="small quiet">
              <SiteLink to="/hybrid" className="link">
                See what runs where
              </SiteLink>{' '}
              · Firebase AI Logic hybrid inference: Gemini Nano on the device, Gemini in the cloud.
            </p>
          </div>

          <div>
            <div ref={stageRef} className={`stage ${s.dead ? 'is-dead' : ''}`} role="img" aria-label="Animated demo: the signal drops to zero in a basement, three punch items are still drafted on the device, then the signal returns, the cloud checks each item and catches a false fixed claim on item 3.">
              <div className="stage-hud" aria-hidden="true">
                <div className="hud-left">
                  <Bars level={s.bars} />
                  <span className={`hud-text ${s.dead ? 'hud-nosig' : ''}`}>{readout}</span>
                </div>
                <div className="hud-route">
                  <span className="hide-sm">Running</span>
                  <Pill kind={routeTo} />
                </div>
              </div>
              <div className="stage-body" aria-hidden="true">
                <div className="stage-wall">
                  <KitchenWall
                    dots={{ 7: s.dots[0], 8: s.dots[1], 9: s.dots[2] }}
                    tabs={{ 7: s.landed[0], 8: s.landed[1], 9: s.landed[2] }}
                    outlines={{ 7: s.outlines[0], 8: s.outlines[1], 9: s.outlines[2] }}
                  />
                  <div className="caption">
                    <svg className="mic" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                      <rect x="5.5" y="1.5" width="5" height="8" rx="2.5" />
                      <path d="M3 7.5a5 5 0 0 0 10 0M8 12.5V15" />
                    </svg>
                    {s.caption ? <q>{s.caption}</q> : <span style={{ opacity: 0.6 }}>Listening…</span>}
                  </div>
                  <div className={`catch ${s.catchOpen ? 'on' : ''}`}>
                    <div className="catch-head">
                      <TapeTab n={3} size="sm" tilt={-4} />
                      <span>Grout cracked · Bath · Tile</span>
                    </div>
                    <div className="catch-frames">
                      <figure>
                        <GroutFrame />
                        <figcaption>First walk</figcaption>
                      </figure>
                      <figure>
                        <GroutFrame after cloud={s.cloud} />
                        <figcaption>Re-walk, said fixed</figcaption>
                      </figure>
                    </div>
                    <div className={`verdict ${s.strike ? 'strike' : ''} ${s.verdict ? 'final' : ''}`}>
                      <span className="struck">Fixed</span>
                      <strong>Marked fixed. Still visible.</strong>
                      <p>The item goes back to the tiler with both photos and the words that were said.</p>
                    </div>
                  </div>
                </div>
                <div className="stage-list">
                  <div className="list-head">
                    <span>Unit 2B</span>
                    <span className="tnum">{s.waiting > 0 ? `${s.waiting} ${s.waiting === 1 ? 'check' : 'checks'} waiting` : s.catchOpen ? '1 needs a look' : ''}</span>
                  </div>
                  {ITEMS.map((it, i) => {
                    const kind: PillKind = s.flipped[i] ? 'cloud' : 'device';
                    return (
                      <div key={it.n} className={`icard ${s.landed[i] ? '' : 'is-off'}`}>
                        <TapeTab n={it.n} size="sm" tilt={i % 2 ? 3 : -3} className={s.landed[i] ? 'press-in' : ''} />
                        <div>
                          <div className="icard-t">{it.title}</div>
                          <div className="icard-s">{it.meta}</div>
                          <Pill kind={kind}>{kind === 'device' ? 'On device · no signal' : s.outlines[i] ? 'Cloud · outlined' : 'Cloud · checking'}</Pill>
                        </div>
                        <div className="thumb">
                          <Thumb n={it.n} sharp={s.flipped[i] ? s.sharpSteps : 0} />
                        </div>
                      </div>
                    );
                  })}
                  <div className={`icard ${s.claim ? '' : 'is-off'} ${s.verdict ? 'is-flag' : ''}`}>
                    <TapeTab n={3} size="sm" tilt={-2} />
                    <div>
                      <div className="icard-t">Grout cracked</div>
                      <div className="icard-s">Bath · Tile · {s.verdict ? <b style={{ color: 'var(--redline-ink)' }}>Still visible</b> : <span className="said-fixed">Said fixed</span>}</div>
                      {s.catchOpen ? <Pill kind="cloud">Cloud · compared</Pill> : <Pill kind="queued" />}
                    </div>
                    <div className="thumb">
                      <Thumb n={3} sharp={s.catchOpen ? 3 : 0} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="hero-ctl">
              {reduced ? (
                <>
                  <span className="small quiet" aria-live="polite">
                    Step {step + 1} of {STEPS.length}: {STEPS[step].label}
                  </span>
                  <button type="button" className="ctl-btn" onClick={nextStep}>
                    Step through <Arrow />
                  </button>
                </>
              ) : pinned ? (
                <>
                  <span className="small quiet">{p < 0.02 ? 'Scroll to walk down to the basement' : STEPS.reduce((a, st) => (p >= st.from ? st.label : a), STEPS[0].label)}. Illustration of a walk.</span>
                  <div className="hero-progress" ref={progRef} aria-hidden="true">
                    <i />
                  </div>
                </>
              ) : (
                <>
                  <div className="hero-progress" ref={progRef} aria-hidden="true" style={{ '--p': p } as CSSProperties}>
                    <i />
                  </div>
                  <button type="button" className="ctl-btn" onClick={() => setPaused((v) => !v)} aria-pressed={paused}>
                    {paused ? 'Play' : 'Pause'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
