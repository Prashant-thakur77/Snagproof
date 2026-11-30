// Shared shell for the public site: header, menu sheet, footer finale and the tape-strip page transition.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import './site.css';
import { Arrow, LINKS, Logo, Mark, NAV, TAPE_PATH, TapeTab, prefersReducedMotion, useRevealAll } from './ui';

export default function SiteLayout() {
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [wipeN, setWipeN] = useState<number | null>(null);
  const first = useRef(true);
  const motion = !prefersReducedMotion();

  // Page background for overscroll, restored when leaving the site.
  useEffect(() => {
    const html = document.documentElement;
    const prev = html.style.background;
    html.style.background = '#F6F3EE';
    return () => {
      html.style.background = prev;
    };
  }, []);

  // Tape strip carrying the destination's number on each page change.
  useEffect(() => {
    setMenuOpen(false);
    if (first.current) {
      first.current = false;
      return;
    }
    if (!motion) return;
    const n = NAV.find((x) => x.to === pathname)?.n ?? 0;
    setWipeN(n);
    const t = setTimeout(() => setWipeN(null), 700);
    return () => clearTimeout(t);
  }, [pathname, motion]);

  // Header hides on scroll down and returns on scroll up.
  useEffect(() => {
    let last = window.scrollY;
    let raf = 0;
    const on = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = window.scrollY;
        if (Math.abs(y - last) > 6) {
          setHidden(y > last && y > 120);
          last = y;
        }
      });
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  useRevealAll(pathname);

  return (
    <div className="sp" data-motion={motion ? 'on' : 'off'}>
      <ScrollRestoration />
      <a href="#main" className="sr-only" onFocus={(e) => e.currentTarget.classList.remove('sr-only')} onBlur={(e) => e.currentTarget.classList.add('sr-only')}>
        Skip to content
      </a>
      <header className={`hdr ${hidden && !menuOpen ? 'is-hidden' : ''}`}>
        <div className="wrap hdr-in">
          <Logo />
          <nav className="nav" aria-label="Main">
            {NAV.map((l) => (
              <NavLink key={l.to} to={l.to} viewTransition>
                {l.label}
              </NavLink>
            ))}
          </nav>
          <Link to={LINKS.app} className="btn btn-primary hdr-cta">
            Open the live app
          </Link>
          <MenuButton open={menuOpen} onToggle={() => setMenuOpen((v) => !v)} />
        </div>
      </header>
      <Menu open={menuOpen} onClose={() => setMenuOpen(false)} />
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
      {wipeN !== null ? (
        <div className="wipe run" aria-hidden="true" key={pathname}>
          <svg viewBox="0 0 56 30" preserveAspectRatio="none">
            <path d={TAPE_PATH} />
          </svg>
          {wipeN > 0 ? <b>{wipeN}</b> : null}
        </div>
      ) : null}
    </div>
  );
}

function MenuButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="menu-btn" aria-expanded={open} aria-controls="site-menu" onClick={onToggle}>
      <span className="burger" aria-hidden="true">
        <i />
        <i />
      </span>
      {open ? 'Close' : 'Menu'}
    </button>
  );
}

function Menu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    const el = ref.current!;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusables = () => [...el.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')];
    requestAnimationFrame(() => el.querySelector<HTMLElement>('.menu-btn')?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'Tab') {
        const f = focusables();
        if (!f.length) return;
        const firstEl = f[0];
        const lastEl = f[f.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
      const o = opener.current as HTMLElement | null;
      if (o && document.contains(o)) o.focus();
      else document.querySelector<HTMLElement>('.sp .menu-btn')?.focus();
    };
  }, [open, onClose]);

  return (
    <div id="site-menu" ref={ref} className={`menu ${open ? 'is-open' : ''}`} role="dialog" aria-modal="true" aria-label="Menu" aria-hidden={!open} inert={!open}>
      <div className="wrap">
        <div className="menu-top">
          <Logo />
          <button type="button" className="menu-btn" aria-expanded={open} aria-controls="site-menu" onClick={onClose} style={{ display: 'inline-flex' }}>
            <span className="burger" aria-hidden="true">
              <i />
              <i />
            </span>
            Close
          </button>
        </div>
        <ul className="menu-list">
          {NAV.map((l, i) => (
            <li key={l.to} style={{ '--i': i } as CSSProperties}>
              <NavLink to={l.to} viewTransition onClick={onClose}>
                <TapeTab n={l.n} tilt={i % 2 ? 4 : -4} decorative />
                <span className="menu-label">{l.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
        <div className="menu-foot">
          <Link to={LINKS.app} className="btn btn-primary">
            Open the live app <Arrow />
          </Link>
          <Link to={LINKS.capture} className="btn btn-ghost">
            Try Capture on Chrome
          </Link>
        </div>
      </div>
    </div>
  );
}

function Footer() {
  const wallRef = useRef<HTMLDivElement | null>(null);
  const [tabs, setTabs] = useState<{ x: number; y: number; n: number; r: number }[]>([]);

  useEffect(() => {
    const el = wallRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.classList.add('is-in');
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const press = useCallback((x: number, y: number) => {
    setTabs((t) => [...t.slice(-23), { x, y, n: (t.at(-1)?.n ?? 0) + 1, r: Math.round(Math.random() * 12 - 6) }]);
  }, []);
  const onWall = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('a')) return;
    const r = e.currentTarget.getBoundingClientRect();
    press(e.clientX - r.left, e.clientY - r.top);
  };

  return (
    <footer className="ftr">
      <div className="wrap">
        <div className="ftr-cols">
          <div className="stack">
            <p className="lead" style={{ color: 'var(--graphite)', maxWidth: '28ch' }}>
              Walk it once. Get a punch list with proof.
            </p>
            <p className="small quiet" style={{ maxWidth: '36ch' }}>
              Runs on Firebase AI Logic hybrid inference: Gemini Nano on Android and in Chrome, Gemini in the cloud.
            </p>
          </div>
          <div>
            <h3>Product</h3>
            <ul>
              <li><Link to="/how-it-works" viewTransition>How it works</Link></li>
              <li><Link to="/hybrid" viewTransition>Hybrid AI</Link></li>
              <li><Link to="/proof" viewTransition>Proof</Link></li>
            </ul>
          </div>
          <div>
            <h3>For</h3>
            <ul>
              <li><Link to="/field" viewTransition>Inspectors and supers</Link></li>
              <li><Link to="/pm" viewTransition>Project managers</Link></li>
              <li><Link to="/get-started" viewTransition>Judges and testers</Link></li>
            </ul>
          </div>
          <div>
            <h3>Try it</h3>
            <ul>
              <li><Link to={LINKS.app}>Open the live app</Link></li>
              <li><Link to={LINKS.capture}>Capture on Chrome</Link></li>
              <li><Link to={LINKS.check}>AI check page</Link></li>
              <li><a href={LINKS.apk}>Android app (APK)</a></li>
            </ul>
          </div>
          <div>
            <h3>Source</h3>
            <ul>
              <li><a href={LINKS.github} rel="noopener">GitHub repository</a></li>
              <li><Link to="/get-started" viewTransition>Run it locally</Link></li>
            </ul>
          </div>
        </div>
      </div>
      <div
        className="ftr-wall grid-dots"
        ref={wallRef}
        onClick={onWall}
      >
        <div className="wrap">
          <div className="ftr-word" aria-hidden="true">
            <Mark className="fw-mark" />
            <span className="fw-letters">
              {'Snagproof'.split('').map((c, i) => (
                <span key={i} style={{ '--i': i } as CSSProperties}>
                  {c}
                </span>
              ))}
            </span>
          </div>
        </div>
        <div className="ftr-tabs" aria-hidden="true">
          {tabs.map((t) => (
            <span key={t.n} style={{ left: t.x, top: t.y, position: 'absolute' }}>
              <TapeTab n={t.n} tilt={t.r} className="press-in" />
            </span>
          ))}
        </div>
      </div>
      <div className="wrap ftr-base">
        <span>Snagproof · punch walks for construction</span>
        <button
          type="button"
          className="ftr-press"
          onClick={() => {
            const r = wallRef.current?.getBoundingClientRect();
            if (r) press(40 + Math.random() * (r.width - 80), 30 + Math.random() * (r.height - 60));
          }}
        >
          {tabs.length ? `${tabs.length} on the wall. Press another strip of tape` : 'Click the wall to press on a strip of tape'}
        </button>
      </div>
    </footer>
  );
}
