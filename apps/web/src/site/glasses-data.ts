// Stations for the home "glasses" tour. Shared by the DOM captions and the 3D scene.
// Vignettes are plain SVG strings (hex colours, no fonts) so the scene can paint them onto
// canvas textures and the phone list can show the same drawings inline.

export type Station = {
  key: string;
  title: string;
  body: string;
  chip: string;
  quote?: string;
};

export const WALK: Station[] = [
  {
    key: 'wear',
    title: 'Wear them',
    body: 'Put on the glasses and walk. Nothing to hold, so both hands stay free for the ladder and the tape measure.',
    chip: 'Hands free',
  },
  {
    key: 'devices',
    title: 'Any wearable camera',
    body: 'Camera glasses, a helmet or body cam, a clip-on camera, or a phone. Recordings from any wearable come in through your phone’s share sheet today; live glasses streams plug into the same capture adapter next.',
    chip: 'Share sheet today',
  },
  {
    key: 'look',
    title: 'Look',
    body: 'Look at the flaw. The camera on the frame sees what you see, and the frame it saw is kept with the item.',
    chip: 'Camera on the hinge',
  },
  {
    key: 'say',
    title: 'Point and say it',
    body: 'Point with a finger and say what’s wrong in your own words. The pointed spot and the words stay together.',
    chip: 'Mic listening',
    quote: 'Hallway, crack above the outlet.',
  },
  {
    key: 'draft',
    title: 'Drafted on the device',
    body: 'Gemini Nano turns the words into an item: title, trade, room, severity. It runs on the phone, so zero bars is fine.',
    chip: 'Signal: 0 bars',
  },
  {
    key: 'cloud',
    title: 'Checked in the cloud',
    body: 'When the bars return, the queued check runs once. Gemini looks at the photo and outlines the defect, or shows no outline rather than a wrong one.',
    chip: 'Cloud · checked',
  },
  {
    key: 'trades',
    title: 'Every trade gets its list',
    body: 'The electrician gets the electrical list, the painter gets theirs. A link with the photo and the spot, no app to install.',
    chip: '3 trades · 3 links',
  },
];

const G = '#1F1C19';
const Q = '#8E8780';
const J = '#EAE5E0';
const S = '#FDFBF9';
const T = '#6CB2EC';
const TI = '#1A57AD';
const R = '#D23E47';
const L = '#CFF846';

const frame = (inner: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 168" width="480" height="336"><rect width="240" height="168" fill="${S}"/><g stroke="${J}" stroke-width="1">${Array.from(
    { length: 9 },
    (_, i) => `<path d="M${(i + 1) * 24} 0V168"/>`,
  ).join('')}${Array.from({ length: 6 }, (_, i) => `<path d="M0 ${(i + 1) * 24}H240"/>`).join('')}</g>${inner}</svg>`;

/** Hollow signal bars: no signal. */
const noBars = (x: number, y: number) =>
  `<g fill="none" stroke="${Q}" stroke-width="2">${[0, 1, 2, 3]
    .map((i) => `<rect x="${x + i * 8}" y="${y - 6 - i * 5}" width="5" height="${6 + i * 5}"/>`)
    .join('')}</g>`;
const tab = (x: number, y: number, rot = -6) =>
  `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M3 0H33L35 3L33 6L35 9L33 12L35 15L33 18H3L1 15L3 12L1 9L3 6L1 3Z" fill="${T}"/><path d="M11 9.5L16 14L25 4.5" fill="none" stroke="${G}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g>`;
const check = (x: number, y: number, c = TI) =>
  `<path d="M${x} ${y}l5 5 9-10" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
const lines = (x: number, y: number, ws: number[], gap = 12) =>
  ws.map((w, i) => `<path d="M${x} ${y + i * gap}h${w}" stroke="${Q}" stroke-width="2.5" stroke-linecap="round"/>`).join('');
const ln = `stroke="${G}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const line = `fill="none" ${ln}`;

export const BEYOND: (Station & { art: string })[] = [
  {
    key: 'inspect',
    title: 'Home inspections',
    body: 'An inspector walks the house and says what they see. Each finding keeps its photo as proof for the report.',
    chip: 'Report with photo proof',
    art: frame(
      `<path d="M26 136V88L70 54L114 88V136Z" fill="${J}" ${ln}/><path d="M58 136V108H82V136" ${line}/><rect x="88" y="96" width="16" height="14" ${line}/>` +
        `<rect x="134" y="30" width="80" height="112" rx="3" fill="${S}" ${ln}/><rect x="158" y="24" width="32" height="12" rx="2" fill="${T}"/>` +
        `<rect x="146" y="46" width="56" height="38" fill="${J}" stroke="${G}" stroke-width="2"/><path d="M150 78l13-15 9 9 8-7 18 13" fill="none" stroke="${TI}" stroke-width="2.5" stroke-linejoin="round"/>` +
        lines(146, 100, [52, 40, 46]) +
        tab(36, 64, -8),
    ),
  },
  {
    key: 'handover',
    title: 'Property handover',
    body: 'The buyer and the builder walk the new home together and leave with one snag list they both saw made.',
    chip: 'Snag list for the buyer',
    art: frame(
      `<rect x="30" y="30" width="62" height="110" fill="${J}" ${ln}/><circle cx="80" cy="88" r="4" fill="${G}"/><path d="M22 140H100" ${line}/>` +
        `<g transform="translate(112 112) rotate(-20)"><circle cx="0" cy="0" r="10" ${line}/><path d="M10 0H40M30 0V8M36 0V6" ${line}/></g>` +
        `<rect x="136" y="26" width="80" height="116" rx="3" fill="${S}" ${ln}/>` +
        [0, 1, 2, 3].map((i) => `<rect x="146" y="${42 + i * 24}" width="12" height="12" fill="none" stroke="${G}" stroke-width="2"/>`).join('') +
        check(147, 48) +
        check(147, 72) +
        check(147, 96) +
        lines(166, 48, [40, 32, 38, 28], 24) +
        tab(162, 118, -4),
    ),
  },
  {
    key: 'claims',
    title: 'Insurance claims',
    body: 'Damage is documented on the spot, room by room, even in a basement with no signal. The list is drafted on the device.',
    chip: 'Offline, on the spot',
    art: frame(
      `<path d="M12 40H228" ${line}/><path d="M60 40c0 14 8 18 22 18s30-6 38 4 26 4 26-10V40" fill="${J}" stroke="${Q}" stroke-width="2"/>` +
        `<path d="M96 64q4 10 0 14q-4-4 0-14Z" fill="${T}"/><path d="M118 70q3 8 0 11q-3-3 0-11Z" fill="${T}"/>` +
        `<path d="M50 34c-6-2-10 4-6 8-6 2-4 10 2 10 0 6 8 8 12 4 4 6 12 4 12-2 6 2 10-4 6-8 6-2 4-10-2-10 0-6-8-8-12-4-4-6-12-4-12 2Z" fill="none" stroke="${R}" stroke-width="2.5" transform="translate(42 6) scale(1.5)"/>` +
        `<g fill="none" stroke="${G}" stroke-width="3"><path d="M40 92V82H50M190 82H200V92M200 132V142H190M50 142H40V132"/></g>` +
        noBars(188, 160) +
        `<rect x="40" y="150" width="58" height="12" rx="6" fill="${L}"/>`,
    ),
  },
  {
    key: 'facilities',
    title: 'Facilities maintenance',
    body: 'A technician’s rounds through plant rooms and basements with no signal, each fault said out loud and drafted on the device.',
    chip: 'Plant room · no signal',
    art: frame(
      `<path d="M10 60H150V130H230" fill="none" stroke="${G}" stroke-width="14" stroke-linejoin="round"/><path d="M10 60H150V130H230" fill="none" stroke="${J}" stroke-width="8" stroke-linejoin="round"/>` +
        `<path d="M70 30V60" ${line}/><circle cx="70" cy="28" r="14" fill="${S}" ${ln}/><path d="M70 14V42M56 28H84" stroke="${G}" stroke-width="2.5"/>` +
        `<circle cx="196" cy="74" r="20" fill="${S}" ${ln}/><path d="M196 74l10-10" stroke="${G}" stroke-width="3" stroke-linecap="round"/><path d="M196 130V94" ${line}/>` +
        `<path d="M144 92q6 4 0 10q-6-6 0-10Z" fill="${T}"/>` +
        tab(100, 76, 6) +
        noBars(24, 150),
    ),
  },
  {
    key: 'hotel',
    title: 'Hotel room turnover',
    body: 'Housekeeping checks a room in a minute and says what maintenance needs to fix, without typing on a cart.',
    chip: 'Room checks',
    art: frame(
      `<path d="M20 120V70M20 104H130V120M130 104V86H58V104" ${line}/><rect x="28" y="84" width="26" height="16" rx="5" fill="${J}" ${ln}/><path d="M20 120h6M124 120h6" ${line}/>` +
        `<path d="M150 54h22l-4-18h-14Z" fill="${J}" ${ln}/><path d="M161 54V96M150 96h22" ${line}/>` +
        `<rect x="184" y="34" width="42" height="96" rx="3" fill="${S}" ${ln}/>` +
        check(191, 54) +
        check(191, 78) +
        `<circle cx="198" cy="106" r="7" fill="none" stroke="${R}" stroke-width="2.5"/>` +
        tab(70, 134, -3),
    ),
  },
  {
    key: 'rental',
    title: 'Rental move-in and move-out',
    body: 'A condition report with a photo for every mark, made once at move-in and walked again at move-out, so both sides can agree.',
    chip: 'Both sides agree',
    art: frame(
      [24, 132]
        .map(
          (x) =>
            `<rect x="${x}" y="30" width="84" height="112" rx="3" fill="${S}" ${ln}/><rect x="${x + 10}" y="42" width="64" height="34" fill="${J}" stroke="${G}" stroke-width="2"/><path d="M${x + 14} 70l12-13 8 8 8-6 14 11" fill="none" stroke="${TI}" stroke-width="2.5" stroke-linejoin="round"/>` +
            lines(x + 10, 92, [56, 44]) +
            check(x + 10, 122),
        )
        .join('') + `<path d="M112 84h16M112 92h16" stroke="${G}" stroke-width="3" stroke-linecap="round"/>`,
    ),
  },
  {
    key: 'factory',
    title: 'Factory quality checks',
    body: 'Defects called out on the line as they pass, drafted privately on the device before anything leaves the floor.',
    chip: 'Private, on device',
    art: frame(
      `<rect x="14" y="110" width="212" height="18" rx="9" fill="${J}" ${ln}/>` +
        [34, 76, 118, 160, 202].map((x) => `<circle cx="${x}" cy="119" r="4" fill="${G}"/>`).join('') +
        [30, 98, 166].map((x) => `<rect x="${x}" y="70" width="44" height="40" fill="${S}" ${ln}/><path d="M${x} 82h44" stroke="${G}" stroke-width="2"/>`).join('') +
        `<path d="M110 92l8 6-6 5" fill="none" stroke="${R}" stroke-width="2.5" stroke-linecap="round"/><circle cx="120" cy="90" r="30" fill="none" stroke="${R}" stroke-width="2.5"/>` +
        tab(150, 36, -6) +
        `<rect x="22" y="142" width="64" height="12" rx="6" fill="${L}"/>`,
    ),
  },
  {
    key: 'field',
    title: 'Solar, roofing and field service',
    body: 'Rooftops and remote sites with no signal: the list is written there and checked once the bars come back.',
    chip: 'No-signal sites',
    art: frame(
      `<circle cx="196" cy="36" r="14" fill="none" stroke="${G}" stroke-width="3"/>` +
        [0, 45, 90, 135, 180, 225, 270, 315]
          .map((a) => {
            const r1 = 20;
            const r2 = 27;
            const c = Math.cos((a * Math.PI) / 180);
            const s = Math.sin((a * Math.PI) / 180);
            return `<path d="M${(196 + c * r1).toFixed(1)} ${(36 + s * r1).toFixed(1)}L${(196 + c * r2).toFixed(1)} ${(36 + s * r2).toFixed(1)}" stroke="${G}" stroke-width="2.5" stroke-linecap="round"/>`;
          })
          .join('') +
        `<path d="M14 140L90 70L166 140Z" fill="${J}" ${ln}/>` +
        `<path d="M60 112L90 84L120 112L106 126L76 126Z" fill="${T}" stroke="${G}" stroke-width="2.5" stroke-linejoin="round"/><path d="M90 84L91 126M68 119L113 119M75 98L105 98" stroke="${G}" stroke-width="1.8"/>` +
        `<path d="M146 122l6-6" stroke="${R}" stroke-width="2.5" stroke-linecap="round"/>` +
        noBars(180, 150),
    ),
  },
];

export const STATIONS: Station[] = [...WALK, ...BEYOND];
export const N_WALK = WALK.length;
export const N_ALL = STATIONS.length;
