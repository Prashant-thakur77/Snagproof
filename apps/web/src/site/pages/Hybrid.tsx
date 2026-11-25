import { lazy, Suspense, type CSSProperties } from 'react';
import { SignalRouter } from '../SignalRouter';
import { Arrow, LINKS, MaskLines, Opener, Pill, SectionHead, SiteLink, TapeTab, useTitle } from '../ui';

const SayDefect = lazy(() => import('../SayDefect'));

const RULES = [
  ['Kill switch', 'An admin can turn any task off from Remote Config. The app says “Turned off by your admin”.'],
  ['Test switches', 'Force everything to the cloud, or everything on the device. This is how the A/B on the proof page is run.'],
  ['Input the device can’t take', 'Audio, video or several photos at once go to the cloud. Offline, they wait in the queue.'],
  ['Too long for the device', 'A prompt over the on-device budget goes to the cloud, or is split into parts when offline.'],
  ['Private site', 'Drafting, matching and summaries stay on the device. If the model isn’t ready, they wait or use rules.'],
  ['Model busy', 'When the on-device model is rate-limited, back off and use the cloud if there is signal.'],
  ['No signal', 'Run on the device. If that’s impossible, queue it or draft from rules.'],
  ['Low battery', 'Below the battery floor, prefer the cloud when online.'],
  ['Default', 'The route set for the task in Remote Config.'],
];

const PLATFORMS = [
  {
    name: 'Android',
    status: 'In this submission',
    kind: 'device' as const,
    device: 'Gemini Nano through Firebase AI Logic (firebase-ai with the on-device extension) on supported phones: Pixel 9, 10 and 11, Galaxy S25 and S26, and others.',
    limits: 'Text and one image per on-device call. Foreground only. About 4,000 tokens per request.',
    stt: 'Android on-device speech recogniser.',
  },
  {
    name: 'Chrome',
    status: 'In this submission',
    kind: 'device' as const,
    device: 'Gemini Nano in Chrome through Firebase AI Logic hybrid inference (firebase/ai). Chrome 148+ on desktop, with the model downloaded after a click.',
    limits: 'Text and images. No audio or video on the device. About 9,000 tokens.',
    stt: 'Chrome Web Speech with on-device processing.',
  },
  {
    name: 'iOS',
    status: 'Coming next',
    kind: 'queued' as const,
    device: 'Apple Foundation Models through Firebase AI Logic, with the same router table.',
    limits: 'Text only on the device; photos go to the cloud.',
    stt: 'Apple on-device speech.',
  },
];

export default function Hybrid() {
  useTitle('Hybrid AI · Snagproof');
  return (
    <>
      <Opener
        readout="Sheet 2 · The Smart Router"
        title={['Two brains.', 'One list.']}
        lead="Gemini Nano on the device writes the punch list while you walk. Gemini in the cloud checks the work when there is signal. A router decides for every task, every call, and tells you why."
        sheet={[
          ['Sheet', 'SP-2'],
          ['SDK', 'Firebase AI Logic'],
          ['On device', 'Gemini Nano'],
          ['Cloud', 'Gemini'],
        ]}
      />

      <section className="section" aria-labelledby="h-play">
        <div className="wrap">
          <SectionHead
            readout="Try it"
            title={['Take the walk', 'underground.']}
            lead="Drag the bars, turn the on-device model off, or mark the site private. Each task re-routes the way the app does. Try moving a task across the chalk line."
          />
          <SignalRouter all pluck />
        </div>
      </section>

      <section className="section" aria-labelledby="h-rules">
        <div className="wrap grid-2 wide-right">
          <div className="stack" style={{ gap: 20, alignSelf: 'start' }}>
            <p className="readout">Decision order</p>
            <h2 id="h-rules">
              <MaskLines lines={['First match wins.']} />
            </h2>
            <p className="lead rv">
              The same table runs on Android and in Chrome, with shared test cases, so a task lands in the same place on every platform. Every
              decision carries a reason that the app shows on the pill.
            </p>
            <p className="small quiet rv">
              Each answer records whether it ran on the device or in the cloud, the model, the time it took and the reason. Those records feed the “How
              this walk was processed” screen and the proof numbers.
            </p>
          </div>
          <ol className="ruled rv-stagger" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {RULES.map(([t, b], i) => (
              <li key={t} className="ruled-row" style={{ gridTemplateColumns: 'auto 1fr', paddingBlock: 16, '--i': i } as CSSProperties}>
                <TapeTab n={i + 1} size="sm" tilt={i % 2 ? 3 : -3} label={`Rule ${i + 1}`} />
                <div>
                  <h3 style={{ fontSize: 19 }}>{t}</h3>
                  <p className="small quiet" style={{ marginTop: 4 }}>
                    {b}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section" aria-labelledby="h-plat">
        <div className="wrap">
          <SectionHead readout="Per platform" title={['On the device', 'depends on the device.']} lead="The cloud side is the same everywhere: Gemini through Firebase AI Logic. The on-device side is each platform’s own model." />
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Platform</th>
                  <th scope="col">On-device model</th>
                  <th scope="col">Limits we design around</th>
                  <th scope="col">Speech</th>
                  <th scope="col">Cloud</th>
                </tr>
              </thead>
              <tbody>
                {PLATFORMS.map((p) => (
                  <tr key={p.name}>
                    <th scope="row" style={{ textAlign: 'left', padding: 12, verticalAlign: 'top' }}>
                      <div className="stack" style={{ gap: 8 }}>
                        <span style={{ fontWeight: 700, fontSize: 18 }}>{p.name}</span>
                        <Pill kind={p.kind}>{p.status}</Pill>
                      </div>
                    </th>
                    <td>{p.device}</td>
                    <td className="quiet">{p.limits}</td>
                    <td className="quiet">{p.stt}</td>
                    <td className="quiet">Gemini in the cloud</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="h-say">
        <div className="wrap grid-2">
          <SectionHead
            readout="Say a defect"
            title={['Draft one now,', 'in this browser.']}
            lead="Type what an inspector would say. In Chrome with Gemini Nano downloaded, it drafts on this computer. Anywhere else it uses Gemini in the cloud. The pill says which one ran."
          />
          <Suspense fallback={<p className="quiet">Loading…</p>}>
            <SayDefect />
          </Suspense>
        </div>
      </section>

      <section className="section" aria-labelledby="h-ops">
        <div className="wrap">
          <SectionHead readout="Safety switches" title={['Kept honest', 'from the console.']} />
          <div className="platforms rv-stagger">
            {[
              ['App Check on every call', 'Firebase AI Logic, Firestore, Storage and Functions only answer apps that pass App Check: reCAPTCHA Enterprise on the web, Play Integrity on Android, debug tokens for judges.'],
              ['Remote Config routes and kill switches', 'Each task’s route, the cloud model names, the token budgets and a kill switch per task live in Remote Config. A model change needs no release.'],
              ['What stays on the phone', 'Audio is transcribed on the device. On a private site, the words of the walk, the open-item list and the owner summary never leave it.'],
            ].map(([t, b], i) => (
              <div key={t} className="plat" style={{ '--i': i } as CSSProperties}>
                <TapeTab n={i + 1} size="sm" tilt={i % 2 ? 3 : -3} label={`Point ${i + 1}`} />
                <h3>{t}</h3>
                <p className="quiet">{b}</p>
              </div>
            ))}
          </div>
          <div className="row-wrap" style={{ marginTop: 40 }}>
            <a className="btn btn-primary" href={LINKS.check}>
              Open the AI check page <Arrow />
            </a>
            <SiteLink to="/proof" className="btn btn-ghost">
              See the proof
            </SiteLink>
          </div>
        </div>
      </section>
    </>
  );
}
