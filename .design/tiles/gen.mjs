// Builds the three direction tiles from one structure; each direction swaps palette, type and art.
import fs from 'node:fs';
const D = {
  a: {
    name: 'A. Tape and Primer', fonts: 'family=Archivo:wdth,wght@62..125,100..900&family=Martian+Mono:wdth,wght@75..112.5,300..700&family=Permanent+Marker',
    css: `--ground:#F6F3EE;--surface:#FDFBF9;--inset:#EAE5E0;--line:#D5D0CA;--text:#1F1C19;--quiet:#5F5A55;--lead:#6CB2EC;--lead-ink:#1A57AD;--accent:#D23E47;--accent-ink:#B71824;
      --dev:#CFF846;--dev-ink:#3B5700;--cloud:#D9EAFF;--cloud-ink:#1E4798;--queue:#DFDEDB;--queue-ink:#4F4D47;--rules:#EBCFAD;--rules-ink:#6A4723;--ok:#008B00;--ok-ink:#036819;--hold:#FF9044;--hold-ink:#A53E00;--core:#282622;
      --display:'Archivo';--disp-stretch:125%;--disp-w:850;--body:'Archivo';--mono:'Martian Mono';--tabfont:'Permanent Marker';--tabsize:20px;`,
    hero: 'No bars.<br>Still writing<br>the punch list.', art: 'tape',
  },
  b: {
    name: 'B. Redline Set', fonts: 'family=IBM+Plex+Sans+Condensed:wght@300;400;600;700&family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500',
    css: `--ground:#FBFCFD;--surface:#FFFFFF;--inset:#EEF2F6;--line:#C9D3DE;--text:#0F2340;--quiet:#4A5A70;--lead:#1E4798;--lead-ink:#1E4798;--accent:#D23E47;--accent-ink:#B71824;
      --dev:#E3F2C9;--dev-ink:#2F5A00;--cloud:#D9EAFF;--cloud-ink:#1E4798;--queue:#E6E9ED;--queue-ink:#465363;--rules:#F1E4D2;--rules-ink:#6A4723;--ok:#0E8A3A;--ok-ink:#036819;--hold:#F2A65A;--hold-ink:#8F3B00;--core:#0F2340;
      --display:'IBM Plex Sans Condensed';--disp-stretch:100%;--disp-w:300;--body:'IBM Plex Sans';--mono:'IBM Plex Mono';--tabfont:'IBM Plex Mono';--tabsize:15px;`,
    hero: 'Zero bars is<br>not a reason<br>to stop the walk.', art: 'drawing',
  },
  c: {
    name: 'C. Core and Hi-vis', fonts: 'family=Big+Shoulders+Display:wght@500;800;900&family=Big+Shoulders+Stencil+Display:wght@800&family=Atkinson+Hyperlegible+Next:wght@400;600;700&family=Atkinson+Hyperlegible+Mono:wght@400;600',
    css: `--ground:#282622;--surface:#373530;--inset:#1C1B18;--line:#4F4D47;--text:#F3F1EC;--quiet:#B5B0A8;--lead:#CFF846;--lead-ink:#CFF846;--accent:#FF5A4F;--accent-ink:#FF8A80;
      --dev:#CFF846;--dev-ink:#1F2A00;--cloud:#37AAE3;--cloud-ink:#05263A;--queue:#4F4D47;--queue-ink:#F3F1EC;--rules:#AA804E;--rules-ink:#1F1408;--ok:#3FCB4A;--ok-ink:#0A2A0D;--hold:#FF9044;--hold-ink:#2A1200;--core:#1C1B18;
      --display:'Big Shoulders Stencil Display';--disp-stretch:100%;--disp-w:800;--body:'Atkinson Hyperlegible Next';--mono:'Atkinson Hyperlegible Mono';--tabfont:'Big Shoulders Display';--tabsize:20px;`,
    hero: 'NO BARS.<br>KEEP<br>WALKING.', art: 'chalk',
  },
};
const tape = (n, rot = -3, w = 56) => `<span class="tab" style="--r:${rot}deg;width:${w}px"><svg viewBox="0 0 56 30" preserveAspectRatio="none"><path d="M4 1H52L54 5L51 9L55 13L52 17L54 21L51 25L53 29H4L2 25L5 21L1 17L4 13L2 9L5 5Z"/></svg><b>${n}</b></span>`;
const pill = (k, label, icon) => `<span class="pill ${k}"><i>${icon}</i>${label}</span>`;
const bars = n => `<span class="bars">${[1, 2, 3, 4].map(i => `<i class="${i <= n ? 'on' : ''}" style="height:${i * 5 + 2}px"></i>`).join('')}</span>`;
const ICON = { dev: '▣', cloud: '☁', queue: '◌', rules: '≡' };
const rows = [
  [7, 'Outlet cover cracked', 'Kitchen · Electrical', 'dev', 'On device', 0],
  [8, 'Paint holiday above door', 'Hall · Painting', 'dev', 'On device', 0],
  [9, 'Cabinet door rubs frame', 'Kitchen · Millwork', 'queue', 'Queued for cloud', 0],
  [3, 'Marked fixed. Still visible.', 'Bath · Tile', 'cloud', 'Cloud', 1],
  [10, 'Threshold gap 4 mm', 'Entry · Carpentry', 'rules', 'Rules (no AI)', 0],
];
for (const [k, d] of Object.entries(D)) {
  const art = d.art === 'tape' ? `<svg class="scene" viewBox="0 0 600 420"><rect x="0" y="0" width="600" height="420" fill="var(--inset)"/><rect x="380" y="60" width="150" height="300" fill="none" stroke="var(--line)" stroke-width="3"/><rect x="120" y="150" width="56" height="84" rx="6" fill="var(--surface)" stroke="var(--quiet)" stroke-width="2"/><path d="M135 175h26M135 205h26" stroke="var(--quiet)" stroke-width="3"/><path d="M150 160l8 22-6 10 9 26" stroke="var(--accent)" stroke-width="2.5" fill="none"/><path d="M110 140 q40 -18 80 0 q14 40 0 104 q-40 18 -80 0 q-14 -50 0 -104z" fill="none" stroke="var(--accent)" stroke-width="3" stroke-dasharray="0"/><circle cx="158" cy="190" r="9" fill="var(--lead-ink)" stroke="#fff" stroke-width="3"/><line x1="0" y1="330" x2="600" y2="318" stroke="var(--cloud-ink)" stroke-width="2" opacity=".5"/></svg>`
    : d.art === 'drawing' ? `<svg class="scene" viewBox="0 0 600 420"><defs><pattern id="g" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="var(--line)" stroke-width=".6"/></pattern></defs><rect width="600" height="420" fill="url(#g)"/><path d="M60 60H540V360H60Z M300 60V200H540 M60 240H220V360" fill="none" stroke="var(--text)" stroke-width="2.2"/><path d="M220 300a20 20 0 0 1 20-20" fill="none" stroke="var(--text)"/><text x="70" y="52" font-family="var(--mono)" font-size="11" fill="var(--quiet)">A</text><text x="530" y="52" font-family="var(--mono)" font-size="11" fill="var(--quiet)">B</text><path d="M370 120q10-18 28-8q14-14 30 0q20-6 24 12q16 10 4 26q8 20-12 24q-6 18-26 10q-16 12-30 -2q-20 4-22-14q-16-10-4-24q-8-18 8-24z" fill="none" stroke="var(--accent)" stroke-width="2.5"/><path d="M470 100l14 24h-28z" fill="none" stroke="var(--accent)" stroke-width="2"/><text x="466" y="120" font-family="var(--mono)" font-size="10" fill="var(--accent-ink)">3</text><rect x="400" y="370" width="140" height="36" fill="none" stroke="var(--text)"/><text x="408" y="392" font-family="var(--mono)" font-size="10" fill="var(--text)">UNIT 2B · WALK 2 · A-101</text></svg>`
    : `<svg class="scene" viewBox="0 0 600 420"><rect width="600" height="420" fill="var(--inset)"/><g fill="#fff" opacity=".05">${Array.from({ length: 160 }, (_, i) => `<circle cx="${(i * 97) % 600}" cy="${(i * 53) % 420}" r="${1 + (i % 3)}"/>`).join('')}</g><line x1="0" y1="120" x2="600" y2="132" stroke="var(--cloud)" stroke-width="3" opacity=".8"/><line x1="200" y1="0" x2="214" y2="420" stroke="var(--cloud)" stroke-width="3" opacity=".8"/><path d="M190 120l24 12m-12-24v28" stroke="var(--lead)" stroke-width="5"/><text x="240" y="170" font-family="var(--display)" font-size="44" fill="var(--lead)">EL</text><path d="M330 250h120l-20-16m20 16l-20 16" stroke="var(--hold)" stroke-width="6" fill="none"/><text x="330" y="300" font-family="var(--display)" font-size="30" fill="var(--hold)">HOLD</text></svg>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tile ${d.name}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${d.fonts}&display=swap">
<style>:root{${d.css}}
*{box-sizing:border-box}body{margin:0;background:var(--ground);color:var(--text);font:17px/1.55 var(--body),sans-serif}
.wrap{max-width:1440px;margin:0 auto;padding:0 clamp(16px,4vw,56px)}
header{display:flex;justify-content:space-between;align-items:center;padding:18px 0;border-bottom:1px solid var(--line);font:500 13px var(--mono);letter-spacing:.02em}
header nav{display:flex;gap:22px}header nav a{color:var(--text);text-decoration:none}
.logo{display:flex;gap:10px;align-items:center;font:var(--disp-w) 20px var(--display);font-stretch:var(--disp-stretch)}
.cta{background:var(--text);color:var(--ground);padding:12px 18px;border-radius:4px;font:600 14px var(--body);text-decoration:none;display:inline-flex;min-height:48px;align-items:center}
.hero{display:grid;grid-template-columns:1.1fr .9fr;gap:40px;padding:56px 0 40px;align-items:end}
h1{font:var(--disp-w) clamp(44px,7.4vw,124px)/.9 var(--display);font-stretch:var(--disp-stretch);letter-spacing:-.02em;margin:0 0 24px}
.lead{max-width:34ch;font-size:clamp(17px,1.4vw,20px);color:var(--quiet);margin:0 0 28px}
.readout{display:flex;gap:18px;align-items:center;font:500 13px var(--mono);color:var(--quiet);margin-bottom:18px}
.bars{display:inline-flex;gap:3px;align-items:flex-end}.bars i{width:6px;background:var(--line);display:block}.bars i.on{background:var(--text)}
.scene{width:100%;height:auto;display:block;border:1px solid var(--line)}
.stage{position:relative}.stage .tab{position:absolute}
.tab{position:relative;display:inline-grid;place-items:center;height:30px;transform:rotate(var(--r))}.tab svg{position:absolute;inset:0;width:100%;height:100%}.tab path{fill:var(--lead)}
.tab b{position:relative;font:400 var(--tabsize) var(--tabfont);color:var(--text)}
${k === 'c' ? '.tab b{color:#1C1B18;font-weight:900}' : ''}${k === 'b' ? '.tab path{fill:#9CC8F2}.tab b{font-weight:600;color:#0F2340}' : ''}
.pill{display:inline-flex;gap:6px;align-items:center;padding:4px 10px 4px 8px;border-radius:999px;font:600 12.5px var(--mono);white-space:nowrap}
.pill i{font-style:normal}.dev{background:var(--dev);color:var(--dev-ink)}.cloud{background:var(--cloud);color:var(--cloud-ink)}.queue{background:var(--queue);color:var(--queue-ink);outline:1.5px dashed var(--queue-ink);outline-offset:-1.5px}.rules{background:var(--rules);color:var(--rules-ink)}
section{padding:48px 0;border-top:1px solid var(--line)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:40px}
h2{font:var(--disp-w) clamp(30px,4vw,60px)/1 var(--display);font-stretch:var(--disp-stretch);margin:0 0 16px;letter-spacing:-.01em}
.app{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:14px;max-width:420px}
.app .top{display:flex;justify-content:space-between;align-items:center;font:600 13px var(--mono);padding:4px 4px 12px;color:var(--quiet)}
.row{display:grid;grid-template-columns:auto 1fr;gap:12px;padding:12px 6px;border-top:1px solid var(--line);align-items:center;min-height:64px}
.row .t{font-weight:600;font-size:15px;line-height:1.25}.row .s{color:var(--quiet);font-size:13px}.row .p{margin-top:5px}
.row.flag .t{color:var(--accent-ink)}.strike{text-decoration:line-through;text-decoration-color:var(--accent);text-decoration-thickness:2px}
.swatches{display:flex;flex-wrap:wrap;gap:8px}.sw{width:92px;font:11px/1.3 var(--mono);color:var(--quiet)}.sw div{height:52px;border:1px solid var(--line);margin-bottom:4px}
.motifs{display:flex;flex-wrap:wrap;gap:22px;align-items:center}
.stamp{display:inline-grid;place-items:center;width:104px;height:104px;border:4px double var(--ok);border-radius:50%;color:var(--ok);font:700 13px/1.1 var(--mono);text-align:center;transform:rotate(-9deg)}
.redcheck{font:600 15px var(--body);color:var(--accent-ink);border:2px solid var(--accent);padding:10px 14px;border-radius:2px}
@media(max-width:820px){.hero,.two{grid-template-columns:1fr}header nav{display:none}}
</style></head><body><div class="wrap">
<header><span class="logo">${tape('S', -4, 40)} Snagproof</span><nav><a href="#">How it works</a><a href="#">Hybrid</a><a href="#">Proof</a><a href="#">Field</a><a href="#">PMs</a></nav><a class="cta" href="#">Try the demo project</a></header>
<div class="hero"><div><div class="readout">${bars(0)} NO SIGNAL · UNIT 2B · BASEMENT</div><h1>${d.hero}</h1><p class="lead">Point at the problem and say what's wrong. Snagproof drafts the item on your phone in about 2 seconds, then the cloud checks it when the bars come back.</p><a class="cta" href="#">Try the demo project</a></div>
<div class="stage">${art}${tape(7, -3)}<span style="position:absolute;left:4%;bottom:6%">${pill('dev', 'On device · 1.4 s', ICON.dev)}</span></div></div>
<section class="two"><div><h2>Marked fixed.<br>Still visible.</h2><p class="lead">On the re-walk the painter says item 3 is done. Back upstairs the phone reconnects, the cloud compares before and after, and redlines the claim.</p>
<div class="motifs">${pill('dev', 'On device', ICON.dev)}${pill('cloud', 'Cloud', ICON.cloud)}${pill('queue', 'Queued for cloud', ICON.queue)}${pill('rules', 'Rules (no AI)', ICON.rules)}</div><p></p>
<div class="motifs"><span class="stamp">SIGNED<br>OFF<br>NOV 30</span><span class="redcheck">✕ Claim rejected: crack still visible</span>${tape(12, 4)}${tape(3, -5)}</div></div>
<div class="app"><div class="top"><span>Unit 2B · To do 5</span><span>${bars(1)} 3 checks waiting</span></div>${rows.map(([n, t, s, kk, lab, flag]) => `<div class="row ${flag ? 'flag' : ''}">${tape(n, n % 2 ? -3 : 2, 48)}<div><div class="t">${flag ? '<span class="strike">Fixed</span> ' : ''}${t}</div><div class="s">${s}</div><div class="p">${pill(kk, lab, ICON[kk])}</div></div></div>`).join('')}</div></section>
<section><h2 style="font-size:28px">Palette in use</h2><div class="swatches">${['ground', 'surface', 'inset', 'line', 'text', 'quiet', 'lead', 'lead-ink', 'accent', 'dev', 'cloud', 'queue', 'rules', 'ok', 'hold', 'core'].map(v => `<div class="sw"><div style="background:var(--${v})"></div>${v}</div>`).join('')}</div></section>
</div></body></html>`;
  fs.writeFileSync(new URL(`./tile-${k}.html`, import.meta.url), html);
}
console.log('tiles written');
