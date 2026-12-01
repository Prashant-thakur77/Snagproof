import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Arrow, CopyCmd, LINKS, Opener, Pill, SectionHead, TapeTab, useTitle } from '../ui';

const LIVE = 'https://snagproof-hybrid.web.app';

function Row({ n, title, body, action, children }: { n: number; title: string; body: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <article className="ruled-row" style={{ paddingBlock: 'clamp(28px,4vw,48px)' }}>
      <TapeTab n={n} size="lg" tilt={n % 2 ? -4 : 3} label={`Path ${n}`} />
      <div className="stack" style={{ gap: 12 }}>
        <h2 style={{ fontSize: 'clamp(26px,2.6vw,40px)' }}>{title}</h2>
        <div className="quiet">{body}</div>
        {action ? <div className="row-wrap">{action}</div> : null}
      </div>
      <div className="stack" style={{ gap: 12 }}>
        {children}
      </div>
    </article>
  );
}

export default function GetStarted() {
  useTitle('Get started · Snagproof');
  return (
    <>
      <Opener
        readout="Sheet 6 · For judges and testers"
        title={['Try it in', 'two minutes.']}
        lead="The live web app opens on a demo project with real walks. No sign-up. On-device AI needs a recent Chrome or a supported Android phone; everything else works in any modern browser through the cloud."
        sheet={[
          ['Sheet', 'SP-6'],
          ['Live', 'snagproof-hybrid.web.app'],
          ['Android', 'Judge APK'],
          ['Source', 'GitHub'],
        ]}
      />

      <section className="section" aria-label="Ways to try it">
        <div className="wrap">
          <div className="ruled">
            <Row
              n={1}
              title="Open the live app"
              body={
                <p>
                  The punch list, walks, trades and re-walks on the demo project. Open a walk to see its items and where each AI step ran, then its re-walk
                  to see which “fixed” claims held up.
                </p>
              }
              action={
                <Link className="btn btn-primary" to={LINKS.app}>
                  Open the live app <Arrow />
                </Link>
              }
            >
              <p className="mono quiet" style={{ letterSpacing: 0 }}>
                {LIVE}/app
              </p>
            </Row>
            <Row
              n={2}
              title="Try Capture on Chrome"
              body={
                <p>
                  Allow the camera and microphone, point at something and say what’s wrong. The item drafts on this computer when Gemini Nano is ready in
                  Chrome, otherwise in the cloud. The pill tells you which. To test the dead zone, turn on airplane mode after the page loads.
                </p>
              }
              action={
                <>
                  <Link className="btn btn-primary" to={LINKS.capture}>
                    Try Capture on Chrome <Arrow />
                  </Link>
                  <Link className="btn btn-ghost" to={LINKS.check}>
                    AI check page
                  </Link>
                </>
              }
            >
              <p className="small quiet">The AI check page shows whether Gemini Nano is available in your browser, lets you download it with one click, and runs a test call each way.</p>
            </Row>
            <Row
              n={3}
              title="Android app (APK)"
              body={
                <p>
                  The judge build has its App Check debug token built in. Install it, allow camera and microphone, and walk. On a supported phone, turn on airplane
                  mode to see items draft with zero bars.
                </p>
              }
              action={
                <a className="btn btn-primary" href={LINKS.apk}>
                  Android app (APK) <Arrow />
                </a>
              }
            >
              <p className="small quiet">If the download isn’t available yet, build it from source (below) with your own debug token.</p>
            </Row>
            <Row
              n={4}
              title="The project manager’s tools"
              body={
                <p>
                  Everything a PM does after the walk, live on the demo project. Ask the punch list in plain words, read the project at a glance and print
                  a report for each trade, import a walk video so the cloud finds what was missed, and watch every task’s routing in the Hybrid Console.
                </p>
              }
              action={
                <>
                  <Link className="btn btn-primary" to="/overview">
                    Project overview <Arrow />
                  </Link>
                  <Link className="btn btn-ghost" to="/ask">
                    Ask the punch list
                  </Link>
                  <Link className="btn btn-ghost" to="/sweep">
                    Walk-video sweep
                  </Link>
                  <Link className="btn btn-ghost" to="/console">
                    Hybrid Console
                  </Link>
                  <Link className="btn btn-ghost" to="/assistant">
                    Owner update
                  </Link>
                </>
              }
            >
              <p className="small quiet">
                The Chrome extension adds three tools to any page: find punch items in an email, draft a trade message, and draft a reply to a GC or owner. All
                three prefer Gemini Nano in Chrome.
              </p>
            </Row>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="h-token">
        <div className="wrap grid-2">
          <SectionHead
            readout="App Check"
            title={['About the', 'judge token.']}
            lead="Firebase AI Logic only answers apps that pass App Check. The live site uses reCAPTCHA Enterprise, so it works in a normal browser with no setup."
          />
          <div className="stack" style={{ gap: 16, alignSelf: 'end' }}>
            <p className="body">
              A debug token is only needed for a local dev server, the Chrome extension or a self-built Android app. The tokens are in the Devpost testing
              notes, not in the repo. Open any page once with the token in the address; the browser keeps it.
            </p>
            <CopyCmd cmd={`${LIVE}/check?judge=<token>`} />
            <p className="small quiet">For your own Firebase project: Firebase console, App Check, Apps, Manage debug tokens, Add.</p>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="h-req">
        <div className="wrap">
          <SectionHead readout="Device requirements" title={['What on-device', 'needs.']} lead="Without these, every feature still works through Gemini in the cloud, and the pills say Cloud instead of On device." />
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Where</th>
                  <th scope="col">On-device model</th>
                  <th scope="col">Needs</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row" style={{ textAlign: 'left', padding: 12 }}>
                    Chrome, desktop
                  </th>
                  <td>
                    <Pill kind="device">Gemini Nano in Chrome</Pill>
                  </td>
                  <td>Chrome 148+ on Windows, macOS or Linux. 22 GB free disk, a GPU with more than 4 GB of memory or 16 GB RAM and 4 cores. Click Download the on-device model on /capture or /check.</td>
                </tr>
                <tr>
                  <th scope="row" style={{ textAlign: 'left', padding: 12 }}>
                    Android
                  </th>
                  <td>
                    <Pill kind="device">Gemini Nano</Pill>
                  </td>
                  <td>Pixel 9, 10 and 11, Galaxy S25 and S26, and other supported phones. Other phones run the same app through the cloud and queue work offline.</td>
                </tr>
                <tr>
                  <th scope="row" style={{ textAlign: 'left', padding: 12 }}>
                    iOS
                  </th>
                  <td>
                    <Pill kind="queued">Coming next</Pill>
                  </td>
                  <td>Not in this submission.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="h-local">
        <div className="wrap grid-2">
          <SectionHead readout="Run it locally" title={['From source.']} lead="Node and pnpm for the web app; Android Studio or the Gradle wrapper for Android." />
          <div className="stack" style={{ gap: 12 }}>
            <p className="mono quiet" style={{ letterSpacing: 0 }}>
              Web
            </p>
            <CopyCmd cmd={`git clone ${LINKS.github}.git && cd Snagproof`} />
            <CopyCmd cmd="pnpm -C apps/web install && pnpm -C apps/web dev" />
            <p className="small quiet">Opens on http://localhost:5173. Add ?judge=&lt;token&gt; once for App Check.</p>
            <p className="mono quiet" style={{ letterSpacing: 0, marginTop: 12 }}>
              Android
            </p>
            <CopyCmd cmd={`cd apps/android\necho "appcheck.debugToken=<token>" >> local.properties\n./gradlew :app:assembleJudge`} />
            <div className="row-wrap" style={{ marginTop: 12 }}>
              <a className="btn btn-ghost" href={LINKS.github} rel="noopener">
                GitHub repository <Arrow />
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="h-limits">
        <div className="wrap grid-2">
          <SectionHead readout="Known limits" title={['Said plainly.']} />
          <div className="faq">
            {[
              ['Is iOS included?', 'No. The router table and prompts are shared, but the iOS app with Apple Foundation Models is coming next.'],
              ['Is the Chrome extension included?', 'Yes. Load apps/extension/dist (or the release zip) unpacked in chrome://extensions, paste the App Check debug token once, then select text on any page and choose Find punch items with Snagproof.'],
              ['Why do I see Cloud instead of On device?', 'Your browser or phone has no on-device model yet. Chrome downloads Gemini Nano only after a click on /capture or /check; Android needs a supported phone.'],
              ['Where are the proof numbers?', 'On the proof page. They are text only, over 3 labelled walks, and every number is read from the eval results files in the repo.'],
              ['Does my audio leave the phone?', 'Speech is transcribed on the device. On a private site, drafting, matching and summaries stay on the device too.'],
            ].map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <div className="quiet">{a}</div>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
