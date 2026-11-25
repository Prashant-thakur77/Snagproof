import { useState, type CSSProperties } from 'react';
import { Arrow, Bars, LINKS, MaskLines, Opener, Pill, SectionHead, TapeTab, useTitle } from '../ui';
import { GetStartedBand } from './Home';

function PhoneScreen({ sun }: { sun: boolean }) {
  const ink = sun ? '#0E0C0A' : 'var(--graphite)';
  const quiet = sun ? '#3A3632' : 'var(--pencil)';
  const line = sun ? '#8E8780' : 'var(--hairline)';
  return (
    <div className={`phone ${sun ? 'sun' : ''}`} style={{ transition: 'background-color 280ms' }}>
      <div className="phone-screen" style={{ color: ink }}>
        <div className="row-wrap" style={{ justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>
          <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
            <Bars level={0} /> NO SIGNAL
          </span>
          <span style={{ color: quiet }}>Unit 2B · Kitchen</span>
        </div>
        <div style={{ aspectRatio: '4 / 3', background: sun ? '#F1EEE8' : 'var(--joint)', border: `1px solid ${line}`, display: 'grid', placeItems: 'center' }}>
          <svg viewBox="0 0 120 90" width="70%" aria-hidden="true">
            <rect x="50" y="24" width="20" height="30" rx="2" fill="none" stroke={ink} strokeWidth="2" />
            <path d="M60 24l-2 8 4 5-3 7 2 10" stroke={ink} strokeWidth="1.3" fill="none" />
            <circle cx="60" cy="40" r="5" fill="#fff" />
            <circle cx="60" cy="40" r="3.5" fill="var(--tape-ink)" />
          </svg>
        </div>
        <p style={{ fontStyle: 'italic', fontSize: 15 }}>“Outlet cover’s cracked.”</p>
        <div className="icard" style={{ gridTemplateColumns: 'auto 1fr', borderColor: line }}>
          <TapeTab n={7} size="sm" tilt={-3} />
          <div>
            <div className="icard-t" style={{ color: ink }}>
              Outlet cover cracked
            </div>
            <div className="icard-s" style={{ color: quiet }}>
              Kitchen · Electrical
            </div>
            <Pill kind="device">On device</Pill>
          </div>
        </div>
        <div className="rec" role="img" aria-label="Record button, 72 dp" />
        <p style={{ textAlign: 'center', fontSize: 13, color: quiet }}>3 checks waiting for signal</p>
      </div>
    </div>
  );
}

export default function Field() {
  useTitle('For the field · Snagproof');
  const [sun, setSun] = useState(false);
  return (
    <>
      <Opener
        readout="Sheet 4 · Inspectors and supers"
        title={['Gloves on.', 'One hand free.', 'No bars.']}
        lead="Built for the walk itself: a basement with no signal, a stairwell, bright sun through scratched glasses. You talk and point. The list keeps up."
        sheet={[
          ['Sheet', 'SP-4'],
          ['For', 'Inspectors, supers'],
          ['App', 'Android, Chrome'],
          ['Targets', '48 dp, Record 72 dp'],
        ]}
      />

      <section className="section" aria-labelledby="h-capture">
        <div className="wrap grid-2" style={{ alignItems: 'center' }}>
          <div className="stack" style={{ gap: 20 }}>
            <p className="readout">The capture screen</p>
            <h2 id="h-capture">
              <MaskLines lines={['One big button.', 'Then talk.']} />
            </h2>
            <p className="lead rv">Press Record once and keep walking. Say the room when you go in, point at each problem and say what’s wrong. Items land under the camera as you go.</p>
            <ul className="callout-list rv-stagger">
              {[
                ['“Kitchen.”', 'Sets the room for the items that follow.'],
                ['“Outlet cover’s cracked.”', 'A new item, drafted on the device.'],
                ['“Item 3, the grout. That’s fixed.”', 'On a re-walk: matched to item 3, checked when there is signal.'],
              ].map(([q, a], i) => (
                <li key={q} style={{ '--i': i } as CSSProperties}>
                  <TapeTab n={i + 1} size="sm" tilt={i % 2 ? 3 : -3} label={`Example ${i + 1}`} />
                  <div>
                    <strong style={{ fontStyle: 'italic' }}>{q}</strong>
                    <p className="small quiet">{a}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <PhoneScreen sun={false} />
        </div>
      </section>

      <section className="section core-band" aria-labelledby="h-dead">
        <div className="wrap grid-2" style={{ alignItems: 'end' }}>
          <div className="stack" style={{ gap: 20 }}>
            <p className="readout">
              <Bars level={0} label="No signal" /> [ No signal ]
            </p>
            <h2 id="h-dead">
              <MaskLines lines={['Dead zones are', 'where the defects are.']} />
            </h2>
          </div>
          <div className="stack" style={{ gap: 16 }}>
            <p className="lead">
              Basements, stairwells, elevator cores and new builds without Wi-Fi. A cloud-only app stops exactly there, and inspectors go back to paper.
            </p>
            <p className="quiet">
              Snagproof drafts on the device and saves items, photos and audio locally. When you walk back into signal, the queued checks run once each,
              and the pills turn from On device to Cloud. You don’t press anything.
            </p>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="h-sun">
        <div className="wrap grid-2" style={{ alignItems: 'center' }}>
          <div className="stack" style={{ gap: 20 }}>
            <p className="readout">Sun mode</p>
            <h2 id="h-sun">
              <MaskLines lines={['Readable in', 'full sun.']} />
            </h2>
            <p className="lead rv">Outside, Sun mode pushes the screen to pure white with near-black text and heavier lines, so every word clears 7:1 contrast. Try it.</p>
            <div className="row-wrap">
              <button type="button" className={`btn ${sun ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={sun} onClick={() => setSun((v) => !v)}>
                Sun mode: {sun ? 'on' : 'off'}
              </button>
            </div>
            <p className="small quiet">Every status has a word and an icon, never colour alone. Targets are 48 dp, the Record button 72 dp, sized for gloves.</p>
          </div>
          <PhoneScreen sun={sun} />
        </div>
      </section>

      <section className="section" aria-labelledby="h-glasses">
        <div className="wrap grid-2">
          <SectionHead
            readout="Any camera glasses"
            title={['Bring the glasses', 'you already have.']}
            lead="Snagproof isn’t tied to one brand. Record the walk on any glasses that save video, then import the file into the app. The same steps run on the recording: speech, pointing, drafting, checking."
          />
          <div className="panel stack" style={{ gap: 14, alignSelf: 'end' }}>
            <h3>Or just the phone</h3>
            <p className="quiet">Hold it up, or clip it to your vest. Gemini Nano drafts on Pixel 9 and newer, Galaxy S25 and newer, and other supported phones. Other phones draft in the cloud when there is signal; without it they save a rough draft from rules and rewrite it once online.</p>
            <div className="row-wrap">
              <a className="btn btn-primary" href={LINKS.apk}>
                Android app (APK) <Arrow />
              </a>
              <a className="btn btn-ghost" href={LINKS.capture}>
                Try Capture on Chrome
              </a>
            </div>
          </div>
        </div>
      </section>
      <GetStartedBand />
    </>
  );
}
