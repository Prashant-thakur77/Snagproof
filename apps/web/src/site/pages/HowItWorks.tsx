import type { CSSProperties } from 'react';
import { GroutFrame, StepArt } from '../art';
import { Arrow, LINKS, Opener, Pill, SectionHead, SiteLink, TapeTab, useTitle } from '../ui';
import { GetStartedBand } from './Home';

const STEPS = [
  {
    n: 1,
    title: 'Point and say',
    lead: 'Walk in, say the room, point at the flaw and say what’s wrong.',
    body: [
      'Snagproof listens with the phone’s own speech recogniser, so the words never leave the device. Say the room as you walk in (“Kitchen”) and it carries over to every item until you say another.',
      'Hold your finger on the problem for a second. The app finds the fingertip in the frame and keeps the best still frame as the evidence photo, with a pointed-here dot where you pointed.',
    ],
    pills: ['device'] as const,
    note: 'Speech to text: on device',
  },
  {
    n: 2,
    title: 'Drafted on the device',
    lead: 'The item is written while you are still standing at the flaw.',
    body: [
      'Gemini Nano labels each sentence (room, defect, or a status like “that’s fixed”) and drafts the punch item: a short title, what to do, the trade, the room, the spot and how serious it is.',
      'This runs on the device through Firebase AI Logic hybrid inference, so it works with zero bars. If a phone has no on-device model and no signal, a provisional item is drafted from rules and rewritten when the cloud is back.',
    ],
    pills: ['device', 'rules'] as const,
    note: 'Label and draft: on device, rules as a last resort',
  },
  {
    n: 3,
    title: 'Queued until there is signal',
    lead: 'Cloud work waits on the phone and runs once when the bars come back.',
    body: [
      'Items and photos are saved locally first. Every cloud task goes into a queue on the device with a key, so each check runs exactly once, even if two phones sync the same walk.',
      'The HUD shows how many checks are waiting. Nothing flashes and nothing is lost when you walk into a stairwell.',
    ],
    pills: ['queued'] as const,
    note: 'Verify, outline, compare: queued for cloud',
  },
  {
    n: 4,
    title: 'Checked in the cloud',
    lead: 'Gemini compares each item with its photo and the words that were said.',
    body: [
      'The cloud check confirms the photo shows the defect and the item says what the inspector said. Then it tries to outline the defect.',
      'The outline is shown only if it passes every check: near where you pointed, not on your hand, not a box around a blank wall. Otherwise you keep the pointed-here dot and the reason. No outline beats a wrong outline.',
    ],
    pills: ['cloud'] as const,
    note: 'Verify and outline: Gemini in the cloud',
  },
  {
    n: 5,
    title: 'Sent to each trade',
    lead: 'The electrician gets the electrical list. The painter gets theirs.',
    body: [
      'Each trade gets a link with the photo, the spot and what to do. No app to install. A short covering note is drafted on the PM’s laptop.',
      'Verified items can go out on their own. Anything unsure lands in the review queue first.',
    ],
    pills: ['device', 'cloud'] as const,
    note: 'Trade note: on device · Sending: Firebase',
  },
];

export default function HowItWorks() {
  useTitle('How it works · Snagproof');
  return (
    <>
      <Opener
        readout="Sheet 1 · The walk"
        title={['Walk it once.', 'Get a punch list', 'with proof.']}
        lead="One walk through the unit with a phone or camera glasses. Every flaw you point at becomes a punch item on the spot, checked in the cloud later and sent to the right trade."
        sheet={[
          ['Sheet', 'SP-1'],
          ['Unit', '2B, level 1 and B1'],
          ['Walk', 'First walk + re-walk'],
          ['Steps', '5'],
        ]}
      />

      <section className="section" aria-label="Steps">
        <div className="wrap">
          <div className="ruled">
            {STEPS.map((s, i) => (
              <article key={s.n} className="ruled-row" style={{ paddingBlock: 'clamp(28px,4vw,56px)' }}>
                <TapeTab n={s.n} size="lg" tilt={i % 2 ? 4 : -4} label={`Step ${s.n}`} />
                <div className="stack" style={{ gap: 14 }}>
                  <h2 style={{ fontSize: 'clamp(28px,3vw,48px)' }}>{s.title}</h2>
                  <p className="lead">{s.lead}</p>
                  <div className="row-wrap">
                    {s.pills.map((p) => (
                      <Pill key={p} kind={p} />
                    ))}
                  </div>
                  <p className="mono quiet" style={{ letterSpacing: 0 }}>
                    {s.note}
                  </p>
                </div>
                <div className="stack" style={{ gap: 16 }}>
                  <div className="step-art rv" style={{ maxWidth: 420 }}>
                    <StepArt step={s.n as 1 | 2 | 3 | 4 | 5} />
                  </div>
                  {s.body.map((b, j) => (
                    <p key={j} className="body">
                      {b}
                    </p>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="h-sources">
        <div className="wrap grid-2">
          <SectionHead
            readout="Capture sources"
            title={['Any camera glasses.', 'Or just the phone.']}
            lead="Snagproof doesn’t need one brand of glasses. It needs a video and the sound of you talking."
          />
          <ul className="callout-list rv-stagger" style={{ alignSelf: 'end' }}>
            {[
              ['Phone camera, live', 'Record on the Android app or in Chrome with Capture on Chrome. Items draft while you walk.'],
              ['Camera glasses, imported', 'Record the walk on any glasses that save video, then import the file. The same pipeline runs on the recording.'],
              ['Laptop or tablet in Chrome', 'Capture on Chrome uses the camera and microphone in the browser, with Gemini Nano in Chrome when it is available.'],
            ].map(([t, b], i) => (
              <li key={t} style={{ '--i': i } as CSSProperties}>
                <TapeTab n={i + 1} size="sm" tilt={i % 2 ? 3 : -3} label={`Source ${i + 1}`} />
                <div>
                  <h3 style={{ fontSize: 20 }}>{t}</h3>
                  <p className="quiet small" style={{ marginTop: 4 }}>
                    {b}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section core-band" aria-labelledby="h-rewalk">
        <div className="wrap grid-2" style={{ alignItems: 'center' }}>
          <div className="stack" style={{ gap: 20 }}>
            <p className="readout">The re-walk</p>
            <h2 id="h-rewalk">“That one’s fixed.” Is it?</h2>
            <p className="lead">
              On the re-walk you say which items are done. Snagproof matches each claim to an open item on the device, then the cloud compares the
              before and after photos.
            </p>
            <ul className="callout-list" style={{ borderColor: '#4a4540' }}>
              <li style={{ borderColor: '#4a4540' }}>
                <Pill kind="device" />
                <span>Matching “item 3, the grout” to the open item runs on the device, offline.</span>
              </li>
              <li style={{ borderColor: '#4a4540' }}>
                <Pill kind="queued" />
                <span>Until there is signal the card reads “Said fixed. Checking when online.”</span>
              </li>
              <li style={{ borderColor: '#4a4540' }}>
                <Pill kind="cloud" />
                <span>Gemini compares both photos. Still visible: the item goes back to the trade. Gone: a second check confirms before sign-off.</span>
              </li>
            </ul>
          </div>
          <figure className="stack" style={{ margin: 0 }}>
            <div className="grid-2" style={{ gap: 12, gridTemplateColumns: '1fr 1fr' }}>
              <div style={{ border: '1px solid #4a4540' }}>
                <GroutFrame />
              </div>
              <div style={{ border: '1px solid #4a4540' }}>
                <GroutFrame after cloud />
              </div>
            </div>
            <figcaption className="small quiet">Item 3, grout cracked in the bathroom. First walk on the left, the re-walk on the right: marked fixed, still visible.</figcaption>
          </figure>
        </div>
      </section>

      <section className="section" aria-label="Next">
        <div className="wrap row-wrap" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ fontSize: 'clamp(26px,3vw,44px)' }}>See which step runs where, and why.</h2>
          <div className="row-wrap">
            <SiteLink to="/hybrid" className="btn btn-primary">
              Hybrid AI <Arrow />
            </SiteLink>
            <a href={LINKS.app} className="btn btn-ghost">
              Open the live app
            </a>
          </div>
        </div>
      </section>
      <GetStartedBand />
    </>
  );
}
