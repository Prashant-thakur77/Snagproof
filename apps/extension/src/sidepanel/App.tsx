import { useCallback, useEffect, useState } from 'react';
import { Cpu, Download, Wifi, WifiOff } from 'lucide-react';
import { clearDebugToken, firebaseApp, saveDebugToken, startFirebase, storedDebugToken } from '../firebase';
import { downloadOnDeviceModel, hasPromptApi, onDeviceStatus } from '../hybrid';
import type { ModelStatus } from '../shared/router';
import { CallsPanel, Mark } from './ui';
import { FindItems } from './FindItems';
import { TradeMessageForm } from './TradeMessage';
import { ReplyForm } from './Reply';

const MODEL_TEXT: Record<ModelStatus, string> = {
  available: 'Gemini Nano ready',
  downloadable: 'Gemini Nano not downloaded',
  downloading: 'Gemini Nano downloading',
  unavailable: 'Gemini Nano not available here',
  busy: 'Gemini Nano busy',
  evicted: 'Gemini Nano removed',
};

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

function Header({ ready }: { ready: boolean }) {
  const online = useOnline();
  const [model, setModel] = useState<ModelStatus | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    void onDeviceStatus().then(setModel);
  }, []);
  useEffect(refresh, [refresh]);

  async function download() {
    setError(null);
    setProgress(0);
    try {
      const status = await downloadOnDeviceModel((p) => setProgress(p));
      setModel(status);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      refresh();
    } finally {
      setProgress(null);
    }
  }

  const canDownload = ready && hasPromptApi() && (model === 'downloadable' || model === 'downloading');
  return (
    <header className="header">
      <div className="brand">
        <Mark />
        <h1>Snagproof</h1>
      </div>
      <div className="status-row" aria-live="polite">
        <span className={`chip ${model === 'available' ? 'ok' : 'off'}`} data-testid="model-status">
          <Cpu aria-hidden />
          {model ? MODEL_TEXT[model] : 'Checking Gemini Nano'}
        </span>
        <span className={`chip ${online ? 'ok' : 'off'}`} data-testid="connectivity">
          {online ? <Wifi aria-hidden /> : <WifiOff aria-hidden />}
          {online ? 'Online' : 'No signal'}
        </span>
      </div>
      {model === 'unavailable' && (
        <p className="hint">Without Gemini Nano, every call goes to the cloud. Chrome 138 or later on a supported computer can run it.</p>
      )}
      {canDownload && (
        <div className="download">
          <button type="button" className="btn quiet" onClick={download} disabled={progress != null}>
            <Download aria-hidden />
            {progress != null ? `Downloading the on-device model, ${Math.round(progress * 100)}%` : 'Download the on-device model'}
          </button>
          {progress != null && (
            <div className="progress" role="progressbar" aria-label="Download progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
              <span style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
          )}
        </div>
      )}
      {error && <p className="notice error">Couldn't download the model: {error}</p>}
    </header>
  );
}

function TokenGate({ onDone }: { onDone: (token: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <form
      className="card stack"
      style={{ marginTop: 16 }}
      onSubmit={(e) => {
        e.preventDefault();
        const t = value.trim();
        if (t) onDone(t);
      }}
    >
      <div>
        <h2 style={{ margin: 0, fontSize: 17, lineHeight: '22px', fontWeight: 650 }}>One setup step</h2>
        <p className="hint">
          Firebase App Check protects the AI calls. Extensions can't use the website check, so paste the debug token from the Devpost testing notes. It stays in this browser.
        </p>
      </div>
      <label className="field">
        <span>App Check debug token (from the Devpost testing notes)</span>
        <input
          className="input"
          name="token"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
        />
      </label>
      <button type="submit" className="btn primary wide" disabled={!value.trim()}>
        Save and start
      </button>
    </form>
  );
}

export function App() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [tab, setTab] = useState<'items' | 'message' | 'reply'>('items');

  useEffect(() => {
    void storedDebugToken().then((t) => {
      if (t) startFirebase(t);
      setToken(t);
    });
  }, []);

  const ready = Boolean(token && firebaseApp());

  return (
    <div className="app">
      <Header ready={ready} />
      {token === null && (
        <TokenGate
          onDone={async (t) => {
            await saveDebugToken(t);
            startFirebase(t);
            setToken(t);
          }}
        />
      )}
      {ready && (
        <>
          <div className="tabs" role="tablist" aria-label="Tools">
            <button type="button" role="tab" id="tab-items" aria-controls="panel-items" aria-selected={tab === 'items'} onClick={() => setTab('items')}>
              Punch items
            </button>
            <button type="button" role="tab" id="tab-message" aria-controls="panel-message" aria-selected={tab === 'message'} onClick={() => setTab('message')}>
              Trade message
            </button>
            <button type="button" role="tab" id="tab-reply" aria-controls="panel-reply" aria-selected={tab === 'reply'} onClick={() => setTab('reply')}>
              Reply
            </button>
          </div>
          <section id="panel-items" role="tabpanel" aria-labelledby="tab-items" hidden={tab !== 'items'}>
            <FindItems />
          </section>
          <section id="panel-message" role="tabpanel" aria-labelledby="tab-message" hidden={tab !== 'message'}>
            <TradeMessageForm />
          </section>
          <section id="panel-reply" role="tabpanel" aria-labelledby="tab-reply" hidden={tab !== 'reply'}>
            <ReplyForm />
          </section>
          <CallsPanel />
          <p className="footer">
            Gemini Nano runs in Chrome when it can; Firebase AI Logic sends the work to Gemini in the cloud when it can't.{' '}
            <button
              type="button"
              className="link"
              onClick={async () => {
                await clearDebugToken();
                location.reload();
              }}
            >
              Change App Check token
            </button>
          </p>
        </>
      )}
    </div>
  );
}
