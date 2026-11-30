import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { Arrow, LINKS, MaskLines, Opener, Pill, SectionHead, TapeTab, useTitle, type PillKind } from '../ui';
import { GetStartedBand } from './Home';

const ROWS: { n: number; t: string; m: string; s: string; pill: PillKind; flag?: boolean }[] = [
  { n: 3, t: 'Grout cracked', m: 'Bath · Tile', s: 'Needs a look: marked fixed, still visible', pill: 'cloud', flag: true },
  { n: 7, t: 'Outlet cover cracked', m: 'Kitchen · Electrical', s: 'Sent to the electrician', pill: 'cloud' },
  { n: 8, t: 'Cabinet door rubs frame', m: 'Kitchen · Carpentry', s: 'Open', pill: 'cloud' },
  { n: 9, t: 'Caulk gap at backsplash', m: 'Kitchen · Painting', s: 'Open', pill: 'cloud' },
  { n: 12, t: 'Closet door won’t latch', m: 'Bedroom · Doors', s: 'Waiting for signal', pill: 'queued' },
];

const FEATURES = [
  {
    t: 'Owner update, kept on your laptop',
    b: 'A plain summary for the owner: what’s open, what’s risky, what changed this week. Drafted by Gemini Nano in Chrome, so client names and disputes stay on the laptop. Very long projects go to the cloud.',
    pill: 'device' as PillKind,
  },
  {
    t: 'A list and a note for each trade',
    b: 'Each trade gets its own list as a link with photos, the spot and what to do. The short covering note is drafted on the device; you edit it before it goes.',
    pill: 'device' as PillKind,
  },
  {
    t: 'A review queue for the unsure ones',
    b: 'Low-confidence drafts, failed photo checks, rule-based drafts and caught “fixed” claims are grouped by reason. Only verified items go out on their own.',
    pill: 'cloud' as PillKind,
  },
  {
    t: 'An audit log you can hand over',
    b: 'Every change to an item, field by field, with who and when, written by the server. Sign-off happens by hand, or on a re-walk only after a second cloud check says yes.',
    pill: 'rules' as PillKind,
  },
];

export default function Pm() {
  useTitle('For project managers · Snagproof');
  return (
    <>
      <Opener
        readout="Sheet 5 · Project managers"
        title={['What’s open.', 'Who owns it.', 'The proof.']}
        lead="The punch list in Chrome, built from the walk without anyone typing it up. Every item carries its photo, the words that were said and how it was checked."
        sheet={[
          ['Sheet', 'SP-5'],
          ['For', 'PMs, owners’ reps'],
          ['Where', 'Chrome, desktop first'],
          ['Also', 'Chrome extension'],
        ]}
      />

      <section className="section" aria-labelledby="h-dash">
        <div className="wrap">
          <SectionHead readout="The punch list" title={['Sorted by what', 'needs you first.']} />
          <div className="browser rv">
            <div className="browser-bar">
              <i />
              <i />
              <i />
              <span style={{ marginLeft: 8 }}>snagproof · Unit 2B · punch list</span>
            </div>
            <div className="grid-2 wide-left" style={{ gap: 0 }}>
              <div style={{ borderRight: '1px solid var(--hairline)' }}>
                {ROWS.map((r) => (
                  <div key={r.n} className="icard" style={{ border: 0, borderBottom: '1px solid var(--hairline)', borderRadius: 0, gridTemplateColumns: 'auto 1fr auto', padding: '14px 18px', background: r.flag ? 'var(--redline-tint)' : undefined }}>
                    <TapeTab n={r.n} size="sm" tilt={r.n % 2 ? -3 : 3} />
                    <div>
                      <div className="icard-t" style={{ color: r.flag ? 'var(--redline-ink)' : undefined }}>
                        {r.t}
                      </div>
                      <div className="icard-s" style={{ marginBottom: 0 }}>
                        {r.m} · {r.s}
                      </div>
                    </div>
                    <Pill kind={r.pill} />
                  </div>
                ))}
              </div>
              <div style={{ padding: 20 }} className="stack">
                <p className="readout" style={{ fontSize: 12 }}>
                  How we know · item 3
                </p>
                <ul className="callout-list small">
                  <li>
                    <span className="mono">0:14</span>
                    <span>Frame from the phone camera, with the pointed-here dot</span>
                  </li>
                  <li>
                    <span className="mono">said</span>
                    <span>“Grout’s cracked by the tub.” Transcribed on the device</span>
                  </li>
                  <li>
                    <Pill kind="device" />
                    <span>Drafted by Gemini Nano, no signal</span>
                  </li>
                  <li>
                    <Pill kind="cloud" />
                    <span>Re-walk compared in the cloud: still visible</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section" aria-label="What PMs get">
        <div className="wrap">
          <div className="ruled">
            {FEATURES.map((f, i) => (
              <div key={f.t} className="ruled-row">
                <TapeTab n={i + 1} tilt={i % 2 ? 3 : -4} label={`Feature ${i + 1}`} />
                <h3>{f.t}</h3>
                <div className="stack" style={{ gap: 10 }}>
                  <p className="quiet body">{f.b}</p>
                  <span>
                    <Pill kind={f.pill} />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="h-ext">
        <div className="wrap grid-2" style={{ alignItems: 'center' }}>
          <div className="stack" style={{ gap: 20 }}>
            <p className="readout">Chrome extension</p>
            <h2 id="h-ext">
              <MaskLines lines={['Punch items from', 'your inbox.']} />
            </h2>
            <p className="lead rv">
              Select a snag email from a client or a spreadsheet from a trade, and the Chrome extension pulls out punch items in a side panel. It also drafts trade messages.
              Gemini Nano reads the text on your laptop, so the email never leaves it.
            </p>
            <Pill kind="device">Side panel, Chrome 138+</Pill>
          </div>
          <div className="browser rv" aria-hidden="true">
            <div className="browser-bar">
              <i />
              <i />
              <i />
              <span style={{ marginLeft: 8 }}>Mail · “Snags from the 2B walkthrough”</span>
            </div>
            <div className="grid-2" style={{ gap: 0, gridTemplateColumns: '1.2fr 1fr' }}>
              <div style={{ padding: 18, fontSize: 14, lineHeight: 1.6 }} className="quiet">
                <p>Hi, a few things from Saturday:</p>
                <p style={{ background: 'var(--cloud)', color: 'var(--graphite)', margin: '8px 0' }}>
                  – bedroom closet door won’t latch
                  <br />– paint drips on the bath door frame
                  <br />– kitchen tap drips
                </p>
                <p>Thanks, Dana</p>
              </div>
              <div style={{ borderLeft: '1px solid var(--hairline)', padding: 14, display: 'grid', gap: 8, alignContent: 'start' }}>
                <span className="mono" style={{ fontSize: 12 }}>
                  3 items found
                </span>
                {['Closet door won’t latch', 'Paint drips, bath door', 'Kitchen tap drips'].map((t, i) => (
                  <div key={t} className="icard" style={{ gridTemplateColumns: 'auto 1fr', padding: 8 }}>
                    <TapeTab n={i + 12} size="sm" tilt={-3} />
                    <span className="small" style={{ fontWeight: 600 }}>
                      {t}
                    </span>
                  </div>
                ))}
                <Pill kind="device" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section" aria-label="Open the dashboard">
        <div className="wrap row-wrap" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ fontSize: 'clamp(26px,3vw,44px)' }}>Open the demo project in Chrome.</h2>
          <div className="row-wrap rv-stagger">
            <Link className="btn btn-primary" to={LINKS.app} style={{ '--i': 0 } as CSSProperties}>
              Open the live app <Arrow />
            </Link>
          </div>
        </div>
      </section>
      <GetStartedBand />
    </>
  );
}
