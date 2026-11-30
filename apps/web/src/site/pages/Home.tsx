import { Link } from 'react-router';
import { StepArt } from '../art';
import { BeforeAfter } from '../BeforeAfter';
import { proofData } from '../proof-data';
import { Signature } from '../Signature';
import { SignalRouter } from '../SignalRouter';
import { Arrow, LINKS, MaskLines, Pill, SectionHead, SiteLink, TapeTab, useTitle } from '../ui';
import type { CSSProperties } from 'react';

export const WALK_STEPS = [
  { n: 1, title: 'Point and say', body: 'Walk the unit with any camera glasses or a phone. Point at the flaw and say what’s wrong, in your own words.' },
  { n: 2, title: 'Drafted on the device', body: 'Gemini Nano writes the item as you speak: title, trade, room, severity. Zero bars is fine.' },
  { n: 3, title: 'Queued until signal', body: 'Cloud checks wait in a queue on the phone. When the bars return, each one runs exactly once.' },
  { n: 4, title: 'Checked in the cloud', body: 'Gemini checks each item against its photo and outlines the defect, or shows no outline rather than a wrong one.' },
  { n: 5, title: 'Sent to each trade', body: 'The electrician gets the electrical list, the painter gets theirs. A link with the photo and the spot, no app to install.' },
] as const;

export const TRUST = [
  {
    n: 1,
    title: 'No outline beats a wrong outline',
    body: 'The cloud’s box around a defect is shown only when it passes every check: near where you pointed, not on your hand, not on a blank wall. Otherwise you see the pointed-here dot and the reason.',
  },
  {
    n: 2,
    title: 'False “it’s fixed” claims get caught',
    body: 'On the re-walk, when someone says an item is fixed, the cloud compares the before and after photos. If the defect is still there, the item goes back with both photos.',
  },
  {
    n: 3,
    title: 'Every item shows how we know',
    body: 'The frame and the time it was taken, the words that were said, where each AI step ran (on device or cloud) and every human edit.',
  },
  {
    n: 4,
    title: 'A person reviews the unsure ones',
    body: 'Low-confidence drafts, failed checks and rule-based drafts land in a review queue. Only verified items go out to trades on their own.',
  },
];

export default function Home() {
  useTitle('Snagproof: no bars, still writing the punch list');
  return (
    <>
      <Signature />

      {/* Two brains */}
      <section className="section" aria-labelledby="h-brains" id="two-brains">
        <div className="wrap">
          <div className="grid-2 wide-left" style={{ alignItems: 'end', marginBottom: 'clamp(32px,5vw,64px)' }}>
            <div className="stack" style={{ gap: 20 }}>
              <p className="readout">Hybrid inference · the Smart Router</p>
              <h2 id="h-brains">
                <MaskLines lines={['Two brains.', 'One punch list.']} />
              </h2>
            </div>
            <p className="lead rv">
              Fast, private work runs on the device with Gemini Nano. Checks that need a big vision model run on Gemini in the cloud. The router picks for
              every task, every time, and says why. Drag the bars to take the walk underground.
            </p>
          </div>
          <SignalRouter />
          <p className="small quiet" style={{ marginTop: 16 }}>
            Same decision table on Android and in Chrome. Built on Firebase AI Logic hybrid inference.{' '}
            <SiteLink to="/hybrid" className="link">
              All 11 tasks and the platform details
            </SiteLink>
          </p>
        </div>
      </section>

      {/* The walk */}
      <section className="section" aria-labelledby="h-walk">
        <div className="wrap">
          <SectionHead readout="The walk, start to finish" title={['Walk it once.', 'Get a punch list with proof.']} />
          <ol className="steps rv-stagger" style={{ listStyle: 'none', margin: 0 }} aria-label="Five steps">
            {WALK_STEPS.map((s, i) => (
              <li key={s.n} className="step" style={{ '--i': i } as CSSProperties}>
                <TapeTab n={s.n} tilt={i % 2 ? 3 : -4} label={`Step ${s.n}`} />
                <div className="step-art">
                  <StepArt step={s.n} />
                </div>
                <h3>{s.title}</h3>
                <p className="small quiet">{s.body}</p>
              </li>
            ))}
          </ol>
          <p style={{ marginTop: 24 }}>
            <SiteLink to="/how-it-works" className="link">
              How it works, step by step
            </SiteLink>
          </p>
        </div>
      </section>

      {/* Trust + proof */}
      <section className="section" aria-labelledby="h-trust">
        <div className="wrap">
          <div className="grid-2">
            <div className="stack" style={{ gap: 28 }}>
              <SectionHead readout="Trust" title={['Marked fixed.', 'Still visible.']} lead="The re-walk is where punch lists go wrong. A trade says it’s done, nobody checks, and the owner finds it at move-in. Snagproof looks." />
              <BeforeAfter />
            </div>
            <div className="ruled" style={{ alignSelf: 'start' }}>
              {TRUST.map((t) => (
                <div key={t.n} className="ruled-row" style={{ gridTemplateColumns: 'auto 1fr' }}>
                  <TapeTab n={t.n} size="sm" tilt={t.n % 2 ? -4 : 3} label={`Point ${t.n}`} />
                  <div className="stack" style={{ gap: 8 }}>
                    <h3>{t.title}</h3>
                    <p className="quiet">{t.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="h-proof">
        <div className="wrap">
          <SectionHead readout="Proof" title={['Every number', 'comes from a script.']} lead="The eval scripts replay labelled walks through the same app with only the router changed. First results: text only, 3 labelled walks, run in the cloud because Gemini Nano was unavailable on the eval machine. On-device numbers are being measured." />
          <div className="ruled">
            {[...proofData.rows.slice(0, 3), ...proofData.rows.filter((x) => x.id === 'on-device')].map((r, i) => (
              <div key={r.id} className="ruled-row">
                <TapeTab n={i + 1} tilt={i % 2 ? 3 : -4} label={`Number ${i + 1}`} />
                <h3>{r.label}</h3>
                <div className="stack" style={{ gap: 8 }}>
                  {r.value ? <span className="proof-num">{r.value}</span> : <span className="proof-pending">Being measured · numbers land here from the eval scripts</span>}
                  <p className="small quiet">{r.meaning}</p>
                </div>
              </div>
            ))}
          </div>
          <p style={{ marginTop: 24 }}>
            <SiteLink to="/proof" className="link">
              How each number is measured
            </SiteLink>
          </p>
        </div>
      </section>

      {/* Platforms */}
      <section className="section" aria-labelledby="h-plat">
        <div className="wrap">
          <SectionHead readout="Where it runs" title={['On the phone in your hand.', 'In the Chrome you already use.']} />
          <div className="platforms rv-stagger">
            <div className="plat" style={{ '--i': 0 } as CSSProperties}>
              <Pill kind="device">Android app</Pill>
              <h3>Android, for the walk</h3>
              <p className="quiet">
                Record with the phone camera or import video from any camera glasses. Gemini Nano drafts on Pixel 9 and newer, Galaxy S25 and newer, and
                other supported phones. Other phones use the cloud when there is signal.
              </p>
              <a className="link" href={LINKS.apk}>
                Android app (APK)
              </a>
            </div>
            <div className="plat" style={{ '--i': 1 } as CSSProperties}>
              <Pill kind="cloud">Chrome web app</Pill>
              <h3>Chrome, for the desk and the walk</h3>
              <p className="quiet">
                The punch list, trades, re-walks and the owner summary. Capture on Chrome records a walk from a laptop or tablet camera and drafts items
                with Gemini Nano in Chrome.
              </p>
              <div className="row-wrap">
                <Link className="link" to={LINKS.app}>
                  Open the live app
                </Link>
                <Link className="link" to={LINKS.capture}>
                  Capture on Chrome
                </Link>
              </div>
            </div>
            <div className="plat" style={{ '--i': 2 } as CSSProperties}>
              <Pill kind="device">Side panel</Pill>
              <h3>Chrome extension</h3>
              <p className="quiet">
                Select an email or a spreadsheet of snags and turn it into punch items, read on the laptop by Gemini Nano, and draft trade messages. iOS
                with Apple Foundation Models is coming next.
              </p>
              <SiteLink to="/pm" className="link">
                What PMs get
              </SiteLink>
            </div>
          </div>
        </div>
      </section>

      {/* Who it's for */}
      <section className="section" aria-labelledby="h-who">
        <div className="wrap">
          <SectionHead readout="Who it’s for" title={['Built for both ends', 'of the punch list.']} />
          <div className="who">
            <SiteLink to="/field" className="who-card">
              <TapeTab n={4} tilt={-4} label="For the field" />
              <h3 style={{ fontSize: 'clamp(26px,2.4vw,40px)' }}>Inspectors and supers</h3>
              <p className="quiet">Gloves on, one hand free, no bars. Big targets, a Sun mode for glare, and items that land while you are still at the flaw.</p>
              <span className="link">
                For the field <Arrow />
              </span>
            </SiteLink>
            <SiteLink to="/pm" className="who-card">
              <TapeTab n={5} tilt={3} label="For PMs" />
              <h3 style={{ fontSize: 'clamp(26px,2.4vw,40px)' }}>Project managers</h3>
              <p className="quiet">What’s open, who owns it, and the proof. Trade lists, an owner update kept on your laptop, a review queue and an audit log.</p>
              <span className="link">
                For PMs <Arrow />
              </span>
            </SiteLink>
          </div>
        </div>
      </section>

      <GetStartedBand />
    </>
  );
}

export function GetStartedBand() {
  return (
    <section className="section band on-core" aria-labelledby="h-start">
      <div className="wrap grid-2" style={{ alignItems: 'start' }}>
        <div className="stack" style={{ gap: 20 }}>
          <p className="readout" style={{ color: 'var(--on-core-quiet)' }}>
            Get started
          </p>
          <h2 id="h-start">
            <MaskLines lines={['Try it in', 'two minutes.']} />
          </h2>
          <p className="lead">The live app opens on a demo project with real walks. No sign-up.</p>
        </div>
        <ul className="band-rows">
          <li>
            <Link to={LINKS.app}>
              <TapeTab n={1} tilt={-4} label="Option 1" />
              <span>
                <strong>Open the live app</strong>
                <span className="s">The punch list, walks, trades and re-walks</span>
              </span>
              <Arrow />
            </Link>
          </li>
          <li>
            <Link to={LINKS.capture}>
              <TapeTab n={2} tilt={3} label="Option 2" />
              <span>
                <strong>Try Capture on Chrome</strong>
                <span className="s">Point your camera, say a defect, watch it draft</span>
              </span>
              <Arrow />
            </Link>
          </li>
          <li>
            <a href={LINKS.apk}>
              <TapeTab n={3} tilt={-2} label="Option 3" />
              <span>
                <strong>Android app (APK)</strong>
                <span className="s">For Pixel 9 and newer, Galaxy S25 and newer</span>
              </span>
              <Arrow />
            </a>
          </li>
          <li>
            <Link to="/get-started" viewTransition>
              <TapeTab n={4} tilt={4} label="Option 4" />
              <span>
                <strong>Judge notes and setup</strong>
                <span className="s">App Check token, device requirements, run it locally</span>
              </span>
              <Arrow />
            </Link>
          </li>
        </ul>
      </div>
    </section>
  );
}
