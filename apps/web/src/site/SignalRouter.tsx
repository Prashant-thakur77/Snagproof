// Play 1 (signal slider) and play 2 (pluck the chalk line): the visitor changes the signal, the model and
// the privacy setting, and every task row re-routes within one frame with its reason.
import { useState, type CSSProperties } from 'react';
import { decide, TASKS, type RouterState, type Where } from './tasks';
import { Pill, type PillKind } from './ui';

const SIGNAL_WORDS = ['No signal', '1 bar', '2 bars', '3 bars', 'Full signal'];

export function SignalRouter({ all = false, pluck = false }: { all?: boolean; pluck?: boolean }) {
  const [state, setState] = useState<RouterState>({ signal: 4, modelReady: true, privateSite: false });
  const [moved, setMoved] = useState<Record<string, boolean>>({});
  const [snap, setSnap] = useState<string | null>(null);
  const [note, setNote] = useState<string>('Drag the bars or use the arrow keys. Every row re-routes as the signal changes.');
  const tasks = all ? TASKS : TASKS.filter((t) => t.core);

  const setSignal = (n: number) => {
    const v = Math.max(0, Math.min(4, n));
    setState((s) => ({ ...s, signal: v }));
    setNote(
      v === 0
        ? 'No signal. On-device tasks keep running; cloud checks wait in the queue and run once when the bars return.'
        : `${SIGNAL_WORDS[v]}. Cloud checks run now; drafting still happens on the device because it is faster and private.`,
    );
  };

  const onMove = (id: string) => {
    const t = TASKS.find((x) => x.id === id)!;
    if (t.stays && !moved[id]) {
      setSnap(id);
      setNote(`${t.name} can’t move to the device. ${t.stays}`);
      setTimeout(() => setSnap(null), 400);
      return;
    }
    setMoved((m) => ({ ...m, [id]: !m[id] }));
    setNote(moved[id] ? `${t.name} is back where the router puts it.` : `${t.name} moved to the cloud. ${t.moveCost ?? ''}`);
  };

  return (
    <div className={`router ${state.signal === 0 ? 'is-dead' : ''}`}>
      <div className="router-ctl">
        <div className="signal">
          <div
            className="signal-meter"
            role="slider"
            tabIndex={0}
            aria-label="Signal strength"
            aria-valuemin={0}
            aria-valuemax={4}
            aria-valuenow={state.signal}
            aria-valuetext={SIGNAL_WORDS[state.signal]}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                e.preventDefault();
                setSignal(state.signal + 1);
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                e.preventDefault();
                setSignal(state.signal - 1);
              } else if (e.key === 'Home') setSignal(0);
              else if (e.key === 'End') setSignal(4);
            }}
            onPointerDown={(e) => {
              const el = e.currentTarget;
              el.setPointerCapture(e.pointerId);
              const fromX = (x: number) => {
                const r = el.getBoundingClientRect();
                return Math.round(((x - r.left) / r.width) * 4 + 0.3);
              };
              setSignal(fromX(e.clientX));
              const move = (ev: PointerEvent) => setSignal(fromX(ev.clientX));
              const up = () => {
                el.removeEventListener('pointermove', move);
                el.removeEventListener('pointerup', up);
              };
              el.addEventListener('pointermove', move);
              el.addEventListener('pointerup', up);
            }}
          >
            {[1, 2, 3, 4].map((n) => (
              <button key={n} type="button" tabIndex={-1} aria-hidden="true" className={state.signal >= n ? 'on' : ''} />
            ))}
          </div>
          <div>
            <div className="signal-read tnum">{SIGNAL_WORDS[state.signal]}</div>
            <button type="button" className="rrow-move" style={{ marginTop: 6 }} onClick={() => setSignal(state.signal === 0 ? 4 : 0)}>
              {state.signal === 0 ? 'Back upstairs' : 'Go to the basement'}
            </button>
          </div>
        </div>
        <div className="toggles">
          <label className="toggle">
            <input type="checkbox" checked={state.modelReady} onChange={(e) => setState((s) => ({ ...s, modelReady: e.target.checked }))} />
            On-device model ready
          </label>
          <label className="toggle">
            <input type="checkbox" checked={state.privateSite} onChange={(e) => setState((s) => ({ ...s, privateSite: e.target.checked }))} />
            Private site
          </label>
        </div>
        <button
          type="button"
          className="rrow-move"
          onClick={() => {
            setState({ signal: 4, modelReady: true, privateSite: false });
            setMoved({});
            setNote('Reset to full signal with the on-device model ready.');
          }}
        >
          Reset
        </button>
      </div>
      <div className="router-cols" aria-hidden="true">
        <span>Task</span>
        <span>On device</span>
        <span>Cloud</span>
        <span>Why here</span>
      </div>
      <div className="router-body" role="list">
        {tasks.map((t, i) => {
          const d = decide(t, state, !!moved[t.id]);
          const onDevice = d.where === 'device' || d.where === 'rules';
          return (
            <div key={t.id} role="listitem" className={`rrow ${snap === t.id ? 'is-snap' : ''}`} style={{ '--i': i } as CSSProperties}>
              <div className="rrow-name">
                {t.name}
                <small>{t.what}</small>
                {pluck ? (
                  <button type="button" className="rrow-move" onClick={() => onMove(t.id)}>
                    {moved[t.id] ? 'Put it back' : t.home === 'device' ? 'Move to the cloud' : 'Try moving to the device'}
                  </button>
                ) : null}
              </div>
              <div className="rrow-pill-m">
                <WherePill where={d.where} />
              </div>
              <div className="rrow-cell">
                <span className={`slot ${onDevice ? 'on' : ''}`} style={{ '--from': '24px' } as CSSProperties}>
                  {onDevice ? <WherePill where={d.where} /> : null}
                </span>
              </div>
              <div className="rrow-cell">
                <span className={`slot ${!onDevice ? 'on' : ''}`} style={{ '--from': '-24px' } as CSSProperties}>
                  {!onDevice ? <WherePill where={d.where} /> : null}
                </span>
              </div>
              <div className="rrow-why">{d.reason}</div>
            </div>
          );
        })}
      </div>
      <p className="router-note" aria-live="polite">
        {note}
      </p>
    </div>
  );
}

function WherePill({ where }: { where: Where }) {
  const kind: PillKind = where;
  return <Pill kind={kind}>{where === 'queued' ? 'Queued' : undefined}</Pill>;
}
