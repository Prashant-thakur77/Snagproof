// Art kit: line drawings in graphite, tape strips, redline outlines and revision clouds.
// Colours come from tokens (--art-line, --tape, --redline) so a palette change recolours everything.
import { TAPE_PATH } from './ui';

/** Scalloped revision cloud around a rectangle. */
export function cloudPath(x: number, y: number, w: number, h: number, r = 11): string {
  const pts: [number, number][] = [];
  const nx = Math.max(2, Math.round(w / (r * 1.6)));
  const ny = Math.max(2, Math.round(h / (r * 1.6)));
  for (let i = 0; i < nx; i++) pts.push([x + (w * i) / nx, y]);
  for (let i = 0; i < ny; i++) pts.push([x + w, y + (h * i) / ny]);
  for (let i = 0; i < nx; i++) pts.push([x + w - (w * i) / nx, y + h]);
  for (let i = 0; i < ny; i++) pts.push([x, y + h - (h * i) / ny]);
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i <= pts.length; i++) {
    const [px, py] = pts[i % pts.length];
    const [ax, ay] = pts[i - 1];
    const seg = Math.hypot(px - ax, py - ay) / 2;
    d += `A${(seg * 1.05).toFixed(1)} ${(seg * 1.05).toFixed(1)} 0 0 1 ${px.toFixed(1)} ${py.toFixed(1)}`;
  }
  return d + 'Z';
}

/** A tape strip drawn inside an SVG, centred on (x, y). */
export function SvgTape({ x, y, n, tilt = -4, className = '' }: { x: number; y: number; n: number; tilt?: number; className?: string }) {
  return (
    <g transform={`translate(${x - 21} ${y - 11}) rotate(${tilt} 21 11)`}>
      <g className={className}>
        <g transform="scale(0.75)">
          <path d={TAPE_PATH} fill="var(--tape)" />
        </g>
        <text x="21" y="17" textAnchor="middle" fontFamily="var(--font-marker)" fontSize="16" fill="#1F1C19">
          {n}
        </text>
      </g>
    </g>
  );
}

/** Redline outline: white halo first, then the waxy red line on top. */
export function Outline({ x, y, w, h, on, rx = 8 }: { x: number; y: number; w: number; h: number; on: boolean; rx?: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={rx} pathLength={1} className={`draw ${on ? 'on' : ''}`} fill="none" stroke="#fff" strokeWidth="6" />
      <rect x={x} y={y} width={w} height={h} rx={rx} pathLength={1} className={`draw ${on ? 'on' : ''}`} fill="none" stroke="var(--redline)" strokeWidth="2.5" />
      <rect x={x + 0.6} y={y - 0.6} width={w} height={h} rx={rx} pathLength={1} className={`draw ${on ? 'on' : ''}`} fill="none" stroke="var(--redline)" strokeWidth="0.8" opacity="0.4" />
    </g>
  );
}

export function Dot({ x, y, on }: { x: number; y: number; on: boolean }) {
  return (
    <g className={`dot-pt ${on ? 'on' : ''}`}>
      <circle cx={x} cy={y} r="8" fill="#fff" />
      <circle cx={x} cy={y} r="5.5" fill="var(--tape-ink)" />
    </g>
  );
}

/* Flaw locations on the kitchen wall (viewBox 0 0 480 340). */
export const FLAWS = {
  7: { x: 262, y: 176, box: [246, 158, 34, 40] as const, tab: [300, 150] as const },
  8: { x: 168, y: 80, box: [126, 28, 82, 104] as const, tab: [100, 20] as const },
  9: { x: 92, y: 207, box: [40, 198, 110, 20] as const, tab: [74, 244] as const },
};

/** Unit 2B kitchen wall, elevation. Flaws: cracked outlet cover (7), cabinet door rubbing (8), caulk gap (9). */
export function KitchenWall({
  dots,
  tabs,
  outlines,
}: {
  dots: Record<number, boolean>;
  tabs: Record<number, boolean>;
  outlines: Record<number, boolean>;
}) {
  return (
    <svg className="wall-svg" viewBox="0 0 480 340" aria-hidden="true">
      <rect x="0" y="0" width="480" height="340" className="art-fill" />
      {/* drawing grid labels */}
      <g fontFamily="var(--font-mono)" fontSize="9" fill="var(--art-quiet)">
        <text x="6" y="12">A</text>
        <text x="230" y="12">B</text>
        <text x="462" y="12">C</text>
      </g>
      {/* floor */}
      <path className="art-line" strokeWidth="2.5" d="M0 318H480" />
      {/* upper cabinets */}
      <g className="art-line" strokeWidth="2.5">
        <rect x="30" y="30" width="96" height="100" />
        <rect x="126" y="30" width="80" height="100" transform="rotate(1.6 126 30)" />
      </g>
      <g className="art-line" strokeWidth="1.5">
        <path d="M112 74v22M140 74v22" />
        <path d="M206 34l0 96" className="art-quiet" strokeDasharray="3 3" />
      </g>
      {/* backsplash + counter */}
      <path className="art-quiet" strokeWidth="1.5" d="M20 150H300M20 150V208M300 150V208" />
      <g className="art-quiet" strokeWidth="1">
        {[44, 68, 92, 116, 140, 164, 188, 212, 236, 260, 284].map((x) => (
          <path key={x} d={`M${x} 150V208`} />
        ))}
        <path d="M20 179H300" />
      </g>
      <path className="art-line" strokeWidth="2.5" d="M14 208H306V218H14Z" />
      {/* caulk gap (9) */}
      <path className="art-line" strokeWidth="1.5" d="M48 210.5C66 212 84 209 104 212S134 210 146 211" />
      {/* base cabinets */}
      <g className="art-line" strokeWidth="2.5">
        <rect x="20" y="218" width="280" height="100" />
        <path d="M110 218V318M200 218V318" />
      </g>
      <g className="art-line" strokeWidth="1.5">
        <path d="M95 244v20M125 244v20M215 244v20" />
        <path d="M20 236H300" className="art-quiet" />
      </g>
      {/* outlet (7) with a cracked cover */}
      <g className="art-line" strokeWidth="2">
        <rect x="250" y="162" width="24" height="32" rx="2" fill="var(--stage-bg, #fff)" />
      </g>
      <g className="art-line" strokeWidth="1.5">
        <path d="M257 171h10M257 185h10" />
        <path d="M262 162l-3 9 5 6-4 8 3 9" stroke="var(--art-line)" strokeWidth="1.3" />
      </g>
      {/* door + switch */}
      <g className="art-line" strokeWidth="2.5">
        <path d="M352 318V58H452V318" />
      </g>
      <g className="art-line" strokeWidth="1.5">
        <circle cx="366" cy="196" r="4" />
        <rect x="326" y="150" width="12" height="20" />
      </g>
      {/* scan line */}
      <rect className="scanline" x="0" y="0" width="2" height="340" fill="var(--chalk)" opacity="0" />
      {/* marks */}
      {([7, 8, 9] as const).map((n) => {
        const f = FLAWS[n];
        const [bx, by, bw, bh] = f.box;
        return (
          <g key={n}>
            <Outline x={bx} y={by} w={bw} h={bh} on={!!outlines[n]} />
            <Dot x={f.x} y={f.y} on={!!dots[n]} />
            <SvgTape x={f.tab[0]} y={f.tab[1]} n={n} tilt={n === 8 ? 5 : -5} className={`wall-tab ${tabs[n] ? 'on' : ''}`} />
          </g>
        );
      })}
    </svg>
  );
}

/** Evidence thumbnail; `sharp` 0..3 steps from the coarse on-device frame to the cloud's full frame. */
export function Thumb({ n, sharp }: { n: 7 | 8 | 9 | 3; sharp: number }) {
  const blur = [2.6, 1.6, 0.7, 0][Math.max(0, Math.min(3, sharp))];
  const view: Record<number, string> = { 7: '232 146 60 60', 8: '112 18 110 110', 9: '36 180 120 60', 3: '40 20 120 110' };
  return (
    <svg viewBox={view[n]} preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ filter: blur ? `blur(${blur}px)` : undefined }}>
      {n === 3 ? <GroutTiles crack /> : <ThumbWall />}
    </svg>
  );
}

function ThumbWall() {
  return (
    <g>
      <rect x="0" y="0" width="480" height="340" fill="#EAE5E0" />
      <g stroke="#1F1C19" fill="none" strokeWidth="2.5">
        <rect x="30" y="30" width="96" height="100" />
        <rect x="126" y="30" width="80" height="100" transform="rotate(1.6 126 30)" />
        <path d="M14 208H306V218H14Z" />
        <rect x="250" y="162" width="24" height="32" rx="2" fill="#FDFBF9" />
      </g>
      <g stroke="#1F1C19" fill="none" strokeWidth="1.5">
        <path d="M112 74v22M140 74v22M257 171h10M257 185h10" />
        <path d="M262 162l-3 9 5 6-4 8 3 9" />
        <path d="M48 210.5C66 212 84 209 104 212S134 210 146 211" />
      </g>
      <g stroke="#8E8780" strokeWidth="1">
        {[44, 68, 92, 116, 140, 164, 188, 212, 236, 260, 284].map((x) => (
          <path key={x} d={`M${x} 150V208`} />
        ))}
      </g>
    </g>
  );
}

/** Bathroom floor tiles with a grout crack (item 3). viewBox 0 0 200 150. */
export function GroutTiles({ crack = true, regrouted = false }: { crack?: boolean; regrouted?: boolean }) {
  const lines = [];
  for (let x = 0; x <= 200; x += 40) lines.push(<path key={`x${x}`} d={`M${x} 0V150`} />);
  for (let y = 0; y <= 150; y += 40) lines.push(<path key={`y${y}`} d={`M0 ${y}H200`} />);
  return (
    <g>
      <rect width="200" height="150" fill={regrouted ? '#F7F5F1' : '#ECE7DF'} />
      <g stroke={regrouted ? '#CFC9C0' : '#8A8178'} strokeWidth={regrouted ? 3.5 : 3}>
        {lines}
      </g>
      {regrouted ? null : <path d="M118 40h4v6h-4z M42 118h5v4h-5z" fill="#6F675F" />}
      {crack ? (
        <path d="M80 62l6 6-3 5 7 4-2 6 8 5-1 5 7 4" stroke="#1F1C19" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      ) : null}
    </g>
  );
}

/** Before or after frame of item 3 with an optional revision cloud around the crack. */
export function GroutFrame({ after, cloud }: { after?: boolean; cloud?: boolean }) {
  return (
    <svg viewBox="0 0 200 150" aria-hidden="true">
      <GroutTiles crack regrouted={after} />
      {after ? (
        <g>
          <path d={cloudPath(66, 50, 58, 58, 9)} pathLength={1} className={`draw ${cloud ? 'on' : ''}`} fill="none" stroke="#fff" strokeWidth="6" />
          <path d={cloudPath(66, 50, 58, 58, 9)} pathLength={1} className={`draw ${cloud ? 'on' : ''}`} fill="none" stroke="var(--redline)" strokeWidth="2.5" />
          <g className={`fade ${cloud ? 'on' : ''}`}>
            <path d="M142 46l10-18 10 18Z" fill="#fff" stroke="var(--redline)" strokeWidth="2" />
            <text x="152" y="43" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10" fontWeight="700" fill="var(--redline-ink)">
              2
            </text>
          </g>
        </g>
      ) : null}
    </svg>
  );
}

/* ---------- step drawings for "The walk" (viewBox 0 0 160 120) ---------- */
export function StepArt({ step }: { step: 1 | 2 | 3 | 4 | 5 }) {
  return (
    <svg viewBox="0 0 160 120" aria-hidden="true">
      <rect width="160" height="120" fill="var(--joint)" />
      {step === 1 ? (
        <g>
          <rect x="70" y="34" width="22" height="30" rx="2" fill="var(--sheet)" stroke="var(--graphite)" strokeWidth="2" />
          <path d="M77 43h8M77 55h8" stroke="var(--graphite)" strokeWidth="1.5" />
          <path d="M20 108c10-14 22-22 36-30l14-8" stroke="var(--graphite)" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <circle cx="76" cy="66" r="6" fill="#fff" />
          <circle cx="76" cy="66" r="4" fill="var(--tape-ink)" />
          <path d="M104 30q10 6 0 14M110 24q16 12 0 26" stroke="var(--pencil)" strokeWidth="1.5" fill="none" />
        </g>
      ) : null}
      {step === 2 ? (
        <g>
          <rect x="44" y="12" width="72" height="100" rx="8" fill="var(--sheet)" stroke="var(--graphite)" strokeWidth="2" />
          <rect x="52" y="30" width="56" height="30" fill="var(--sheet)" stroke="var(--hairline)" />
          <g transform="translate(55 34) scale(0.4)">
            <path d={TAPE_PATH} fill="var(--tape)" />
          </g>
          <path d="M80 38h22M80 46h16" stroke="var(--graphite)" strokeWidth="2" />
          <rect x="52" y="66" width="44" height="10" rx="5" fill="var(--dev)" />
          <g fill="var(--graphite)">
            <rect x="52" y="22" width="3" height="3" />
            <rect x="57" y="20" width="3" height="5" opacity="0.25" />
            <rect x="62" y="18" width="3" height="7" opacity="0.25" />
          </g>
        </g>
      ) : null}
      {step === 3 ? (
        <g>
          <rect x="18" y="40" width="40" height="40" fill="var(--queued)" stroke="var(--queued-ink)" strokeDasharray="4 3" strokeWidth="1.5" />
          <path d="M66 60h40" stroke="var(--chalk)" strokeWidth="3" />
          <path d="M100 54l8 6-8 6" stroke="var(--chalk)" strokeWidth="3" fill="none" />
          <path d="M118 74h26a8 8 0 0 0 1-16 11 11 0 0 0-21 3 6 6 0 0 0-6 13Z" fill="var(--cloud)" stroke="var(--cloud-ink)" strokeWidth="1.5" />
          <g fill="var(--graphite)">
            <rect x="30" y="66" width="3" height="4" />
            <rect x="35" y="63" width="3" height="7" />
            <rect x="40" y="60" width="3" height="10" />
            <rect x="45" y="57" width="3" height="13" />
          </g>
        </g>
      ) : null}
      {step === 4 ? (
        <g>
          <rect x="30" y="18" width="100" height="84" fill="var(--sheet)" stroke="var(--graphite)" strokeWidth="2" />
          <rect x="66" y="44" width="22" height="30" rx="2" fill="none" stroke="var(--graphite)" strokeWidth="2" />
          <path d="M77 44l-2 8 4 5-3 7 2 10" stroke="var(--graphite)" strokeWidth="1.3" fill="none" />
          <rect x="58" y="36" width="38" height="46" rx="6" fill="none" stroke="#fff" strokeWidth="5" />
          <rect x="58" y="36" width="38" height="46" rx="6" fill="none" stroke="var(--redline)" strokeWidth="2.5" />
        </g>
      ) : null}
      {step === 5 ? (
        <g>
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(${26 + i * 8} ${20 + i * 26})`}>
              <rect width="100" height="22" fill="var(--sheet)" stroke="var(--graphite)" strokeWidth="1.5" />
              <g transform="translate(6 4) scale(0.32)">
                <path d={TAPE_PATH} fill="var(--tape)" />
              </g>
              <path d="M32 11h52" stroke="var(--pencil)" strokeWidth="2" />
            </g>
          ))}
        </g>
      ) : null}
    </svg>
  );
}

/* ---------- wearables (generic, no brand) ---------- */
/** Static camera glasses: the fallback when WebGL is not available. viewBox 0 0 480 220. */
export function GlassesArt({ className = '' }: { className?: string }) {
  const rim = 'M0 -46C40 -50 74 -46 84 -30C92 -14 88 22 70 38C52 52 -52 52 -70 38C-88 22 -92 -14 -84 -30C-74 -46 -40 -50 0 -46Z';
  return (
    <svg className={className} viewBox="0 0 480 220" aria-hidden="true">
      <ellipse cx="240" cy="200" rx="190" ry="10" fill="var(--graphite)" opacity="0.08" />
      <g fill="none" stroke="var(--graphite)" strokeLinejoin="round" strokeLinecap="round">
        <path d="M424 74L456 92L462 160" strokeWidth="11" />
        <path d="M56 74L40 90" strokeWidth="11" />
      </g>
      {[148, 332].map((x) => (
        <g key={x} transform={`translate(${x} 104)`}>
          <path d={rim} fill="#2c3a46" fillOpacity="0.16" stroke="var(--graphite)" strokeWidth="16" />
          <path d="M-52 -22C-40 -32 -22 -34 -8 -30" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity="0.7" />
        </g>
      ))}
      <path d="M226 84Q240 74 254 84" fill="none" stroke="var(--graphite)" strokeWidth="11" strokeLinecap="round" />
      <rect x="408" y="62" width="30" height="34" rx="9" fill="var(--graphite)" />
      <rect x="42" y="62" width="30" height="34" rx="9" fill="var(--graphite)" />
      <circle cx="423" cy="79" r="10" fill="none" stroke="var(--tape)" strokeWidth="3.5" />
      <circle cx="423" cy="79" r="5.5" fill="#0b0a09" />
      <g transform="translate(436 116) rotate(62)">
        <path d="M3 0H33L35 3L33 6L35 9L33 12L35 15L33 18H3L1 15L3 12L1 9L3 6L1 3Z" fill="var(--tape)" />
        <path d="M11 9.5L16 14L25 4.5" fill="none" stroke="#1F1C19" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export type WearableKind = 'glasses' | 'helmet' | 'clip' | 'phone';
/** Small line icons for the wearable family. viewBox 0 0 64 48. */
export function WearableIcon({ kind }: { kind: WearableKind }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  return (
    <svg viewBox="0 0 64 48" aria-hidden="true" className="wear-ic">
      {kind === 'glasses' ? (
        <>
          <rect x="6" y="16" width="22" height="16" rx="6" {...p} />
          <rect x="36" y="16" width="22" height="16" rx="6" {...p} />
          <path d="M28 20q4-3 8 0M6 18L2 14M58 18l4-4" {...p} />
          <circle cx="56" cy="14" r="3" fill="var(--tape)" />
        </>
      ) : kind === 'helmet' ? (
        <>
          <path d="M10 34a22 22 0 0 1 44 0Z" {...p} />
          <path d="M6 34h52M32 12v8" {...p} />
          <rect x="40" y="16" width="14" height="9" rx="2" {...p} />
          <circle cx="54" cy="20.5" r="2.5" fill="var(--tape)" />
        </>
      ) : kind === 'clip' ? (
        <>
          <rect x="18" y="8" width="28" height="34" rx="6" {...p} />
          <circle cx="32" cy="22" r="7" {...p} />
          <circle cx="32" cy="22" r="2.5" fill="var(--tape)" />
          <path d="M24 42v4M40 42v4M26 34h12" {...p} />
        </>
      ) : (
        <>
          <rect x="20" y="4" width="24" height="40" rx="4" {...p} />
          <path d="M29 38h6" {...p} />
          <circle cx="32" cy="11" r="2.5" fill="var(--tape)" />
        </>
      )}
    </svg>
  );
}
