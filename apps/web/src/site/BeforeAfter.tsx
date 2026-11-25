// Play 3: before/after wipe on the caught claim. A native range input carries keyboard, touch and screen readers.
import { useState, type CSSProperties } from 'react';
import { GroutFrame } from './art';

export function BeforeAfter() {
  const [x, setX] = useState(72);
  const atEnd = x <= 30;
  return (
    <figure style={{ margin: 0 }} className="stack">
      <div className="wipe-ba" style={{ '--x': `${x}%`, aspectRatio: '4 / 3' } as CSSProperties}>
        <div className="ba-layer">
          <GroutFrame />
        </div>
        <div className="ba-layer ba-after">
          <GroutFrame after cloud={atEnd} />
        </div>
        <span className="ba-label" style={{ left: 10 }}>
          First walk
        </span>
        <span className="ba-label" style={{ right: 10 }}>
          Re-walk · said fixed
        </span>
        <input
          className="ba-range"
          type="range"
          min={0}
          max={100}
          value={x}
          step={1}
          aria-label="Wipe between the first walk and the re-walk photo"
          aria-valuetext={`${100 - x}% of the re-walk photo showing`}
          onChange={(e) => setX(Number(e.target.value))}
        />
        <div className="ba-handle" aria-hidden="true">
          <span>⇆</span>
        </div>
      </div>
      <figcaption className="small quiet" aria-live="polite">
        {atEnd ? (
          <>
            <b style={{ color: 'var(--redline-ink)' }}>Marked fixed. Still visible.</b> The cloud compared both photos and drew a revision cloud around the crack.
          </>
        ) : (
          'Drag the handle left to uncover the re-walk photo. The grout was redone, but look at the crack.'
        )}
      </figcaption>
    </figure>
  );
}
