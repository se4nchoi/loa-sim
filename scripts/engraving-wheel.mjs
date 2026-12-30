// Draws static/part2-engraving-wheel.webp, the stone rose window behind the part 2 engraving slots.
// Shapes are drawn as a height map, then lit from the upper right. Run: node scripts/engraving-wheel.mjs
// Needs sharp, which Wrangler brings along; the site itself doesn't use it.
// The layout (viewBox, orb and medal places) matches src/lib/part2/EngravingWheel.svelte.
import sharp from 'sharp';

const X = -660, Y = -650, W = 1320, H = 1220;
const ORBS = [[0, -480], [446, -172], [345, 350], [-345, 350], [-446, -172]];
const MEDALS = [[0, -190], [186, -61], [138, 133], [-138, 133], [-186, -61]];

const polar = (r, deg) => [r * Math.sin((deg * Math.PI) / 180), -r * Math.cos((deg * Math.PI) / 180)];
const pt = (p) => p.map((v) => v.toFixed(1)).join(' ');
const gray = (h) => `rgb(${Math.round(h * 255)},${Math.round(h * 255)},${Math.round(h * 255)})`;
const svg = (body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${X} ${Y} ${W} ${H}">${body}</svg>`);
const ring = (r, w, h) => `<circle r="${r}" fill="none" stroke="${gray(h)}" stroke-width="${w}"/>`;
const disc = (r, h) => `<circle r="${r}" fill="${gray(h)}"/>`;

/** A scroll that curls in on itself, tapering. */
function curl(x, y, r, start, turns, dir, h, w) {
	let out = '', prev = null;
	for (let i = 0, n = 46; i <= n; i++) {
		const t = i / n, a = ((start + dir * turns * 360 * t) * Math.PI) / 180, q = r * (1 - 0.86 * t);
		const p = [x + q * Math.cos(a), y + q * Math.sin(a)];
		if (prev) out += `<path d="M${pt(prev)}L${pt(p)}" stroke="${gray(h)}" stroke-width="${(w * (1 - 0.55 * t)).toFixed(1)}" stroke-linecap="round"/>`;
		prev = p;
	}
	return out + `<circle cx="${prev[0]}" cy="${prev[1]}" r="${w * 0.62}" fill="${gray(h)}"/>`;
}
const leaf = (x, y, len, wide, deg, h) => `<path transform="translate(${x} ${y}) rotate(${deg})" d="M0 0C${wide} ${-len * 0.3} ${wide * 0.7} ${-len * 0.75} 0 ${-len}C${-wide * 0.7} ${-len * 0.75} ${-wide} ${-len * 0.3} 0 0" fill="${gray(h)}"/>`;

/** One window pane; `cusp` cuts two lobes into its outer edge. */
function pane(r0, r1, a0, a1, cusp) {
	const mid = (a0 + a1) / 2, q = (a1 - a0) / 4;
	const outer = cusp
		? `L${pt(polar(r1 - 16, a0))}Q${pt(polar(r1 + 9, a0 + q * 0.35))} ${pt(polar(r1, a0 + q))}Q${pt(polar(r1 - 3, mid - q * 0.25))} ${pt(polar(r1 - 15, mid))}Q${pt(polar(r1 - 3, mid + q * 0.25))} ${pt(polar(r1, a1 - q))}Q${pt(polar(r1 + 9, a1 - q * 0.35))} ${pt(polar(r1 - 16, a1))}`
		: `L${pt(polar(r1, a0))}A${r1} ${r1} 0 0 1 ${pt(polar(r1, a1))}`;
	return `M${pt(polar(r0, a0))}${outer}L${pt(polar(r0, a1))}A${r0} ${r0} 0 0 0 ${pt(polar(r0, a0))}Z`;
}
const PANES = 15, step = 360 / PANES;
const panes = Array.from({ length: PANES }, (_, i) => [pane(262, 322, i * step + 2, (i + 1) * step - 2, true), pane(221, 252, i * step + 1.6, (i + 1) * step - 1.6, false)]).flat();

const bars = ORBS.map(([x, y], i) => `M${x} ${y}L${MEDALS[i][0]} ${MEDALS[i][1]}`).join('');
// Orbs sit at uneven angles, so the carving between them is placed by the gap it fills.
const angles = ORBS.map(([x, y]) => (Math.atan2(x, -y) * 180) / Math.PI).map((a) => (a + 360) % 360);
const gaps = angles.map((a, i) => { const b = angles[(i + 1) % 5] + (i === 4 ? 360 : 0); return [(a + b) / 2, b - a]; });

const carving = gaps.map(([mid, width]) => {
	const s = Math.min(1.12, width / 66);
	const half = [
		curl(62 * s, -412, 40, 170, 1.35, 1, 0.8, 11), curl(118 * s, -424, 27, 200, 1.2, -1, 0.74, 9), curl(30, -372, 17, 90, 1.1, -1, 0.7, 7),
		leaf(24, -398, 58, 13, 34, 0.76), leaf(92 * s, -390, 44, 11, 74, 0.7), leaf(146 * s, -408, 40, 10, 66, 0.68), leaf(8, -440, 40, 9, 62, 0.7)
	].join('');
	return `<g transform="rotate(${mid})" fill="none">${half}<g transform="scale(-1 1)">${half}</g>${leaf(0, -364, 104, 17, 0, 0.86)}${leaf(0, -372, 46, 22, 0, 0.7)}<circle cy="-474" r="8" fill="${gray(0.85)}"/></g>`;
}).join('');

const emblem = [
	...[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path transform="rotate(${a})" d="M0 ${a % 90 ? -62 : -92}L${a % 90 ? 9 : 12} -30L${a % 90 ? -9 : -12} -30Z" fill="${gray(a % 90 ? 0.55 : 0.68)}"/>`),
	disc(46, 0.55), ring(46, 7, 0.78), disc(38, 0.36), ring(28, 4, 0.66), ring(14, 4, 0.72), disc(7, 0.8),
	...Array.from({ length: 16 }, (_, i) => `<path transform="rotate(${i * 22.5})" d="M0 -30V-38" stroke="${gray(0.7)}" stroke-width="3"/>`),
	...[1, -1].map((s) => `<g transform="scale(${s} 1)">${[0, 1, 2, 3, 4].map((i) => leaf(48 - i * 2, -4 + i * 8, 84 - i * 13, 9, 66 + i * 13, 0.66 - i * 0.05)).join('')}</g>`)
].join('');

const frame = ([x, y]) => `<g transform="translate(${x} ${y})">${disc(112, 0.42)}${ring(108, 7, 0.86)}${ring(96, 4, 0.55)}${ring(83, 9, 0.95)}${disc(77, 0.05)}
${Array.from({ length: 8 }, (_, i) => `<path transform="rotate(${i * 45})" d="${i % 2 ? 'M-7 -110L0 -80L7 -110Z' : 'M0 -86V-122'}" stroke="${gray(0.92)}" stroke-width="${i % 2 ? 1 : 6}" fill="${gray(0.92)}"/>`).join('')}</g>`;
const socket = ([x, y]) => `<g transform="translate(${x} ${y})">${disc(72, 0.4)}${ring(67, 7, 0.8)}${disc(58, 0.08)}</g>`;

const bricks = [];
for (let row = 0, y = Y; y < Y + H; row++, y += 116) {
	bricks.push(`M${X} ${y}H${X + W}`);
	for (let x = X + (row % 2 ? 90 : 200); x < X + W; x += 236) bricks.push(`M${x} ${y}V${y + 116}`);
}

const height = svg(`<rect x="${X}" y="${Y}" width="${W}" height="${H}" fill="${gray(0.3)}"/>
<path d="${bricks.join('')}" stroke="${gray(0.1)}" stroke-width="5"/>
${disc(598, 0.4)}${ring(590, 12, 0.6)}${ring(562, 5, 0.28)}${ring(540, 20, 0.66)}${ring(516, 5, 0.3)}${ring(500, 9, 0.74)}${disc(494, 0.36)}
${carving}
${ring(352, 8, 0.5)}${disc(346, 0.62)}${ring(342, 10, 0.9)}${ring(330, 4, 0.4)}
<path d="${panes.join('')}" fill="${gray(0.22)}"/>${ring(257, 5, 0.8)}${disc(214, 0.6)}${ring(211, 7, 0.86)}${disc(204, 0.14)}
${ring(168, 3, 0.26)}${emblem}
<path d="${bars}" stroke="${gray(0.62)}" stroke-width="34"/><path d="${bars}" stroke="${gray(0.3)}" stroke-width="22"/>
${ORBS.map(frame).join('')}${MEDALS.map(socket).join('')}`);

const albedo = svg(`<defs><radialGradient id="glass" gradientUnits="userSpaceOnUse" cx="190" cy="-230" r="560"><stop offset="0" stop-color="#e6cfc6"/><stop offset="0.5" stop-color="#93868c"/><stop offset="1" stop-color="#4c4853"/></radialGradient></defs>
<rect x="${X}" y="${Y}" width="${W}" height="${H}" fill="#4a4342"/>${`<circle r="598" fill="#54484a"/><circle r="494" fill="#4d4244"/><circle r="346" fill="#51474b"/>`}
<path d="${panes.join('')}" fill="url(#glass)"/><circle r="204" fill="#2c2833"/>
<g transform="scale(1.02)"><circle r="60" fill="#5a4a48"/></g>
<path d="${bars}" stroke="#2a2422" stroke-width="34"/>
${ORBS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="112" fill="#5b4f48"/><circle cx="${x}" cy="${y}" r="77" fill="#050406"/>`).join('')}
${MEDALS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="72" fill="#63523f"/><circle cx="${x}" cy="${y}" r="58" fill="#08060c"/>`).join('')}`);

const raw = async (buffer, blur) => { let s = sharp(buffer).removeAlpha(); if (blur) s = s.blur(blur); return s.raw().toBuffer(); };
const [hFine, hSoft, hWide, color] = await Promise.all([raw(height, 1.3), raw(height, 4), raw(height, 15), raw(albedo, 0.6)]);

// Value noise, a few octaves: grain and stains in the stone.
const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
const noise = (x, y) => {
	const xi = Math.floor(x), yi = Math.floor(y), f = (t) => t * t * (3 - 2 * t), u = f(x - xi), v = f(y - yi);
	return (hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u) * (1 - v) + (hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u) * v;
};
const field = new Float32Array(W * H), stain = new Float32Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
	const i = y * W + x, grain = noise(x / 3, y / 3) * 0.5 + noise(x / 9, y / 9);
	stain[i] = noise(x / 70, y / 70) * 0.6 + noise(x / 22, y / 22) * 0.4;
	field[i] = (hFine[i * 3] * 0.6 + hSoft[i * 3] * 0.4) / 255 * 17 + grain * 0.34;
}

/** The panel's background in EngravingWheel.svelte. */
const PANEL = [16, 13, 14];
const out = Buffer.alloc(W * H * 3);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
	const i = y * W + x, at = (dx, dy) => field[Math.min(H - 1, Math.max(0, y + dy)) * W + Math.min(W - 1, Math.max(0, x + dx))];
	let nx = at(-1, 0) - at(1, 0), ny = at(0, -1) - at(0, 1), nz = 1.5;
	const n = Math.hypot(nx, ny, nz); nx /= n; ny /= n; nz /= n;
	const ux = x + X, uy = y + Y;
	let lx = 430 - ux, ly = -760 - uy, lz = 520;
	const d = Math.hypot(lx, ly, lz); lx /= d; ly /= d; lz /= d;
	const diffuse = Math.max(0, nx * lx + ny * ly + nz * lz), fall = Math.min(1.3, (900 / d) ** 1.5);
	const h = Math.hypot(lx, ly, lz + 1), spec = Math.max(0, (nx * lx + ny * ly + nz * (lz + 1)) / h) ** 26;
	// Hollows sit darker than their surroundings.
	const hollow = Math.min(1.12, Math.max(0.42, 1 + (hFine[i * 3] - hWide[i * 3]) / 190));
	const light = (0.15 + diffuse * fall * 1.12) * hollow * (0.72 + stain[i] * 0.5);
	const tint = [255, 205, 168];
	// Darkens to the panel's color at the picture's edges.
	const cx = Math.max(0, Math.abs(ux) - 300) / 360, cy = Math.max(0, Math.abs(uy + 40) - 260) / 350;
	const t = Math.min(1, Math.max(0, (1 - Math.hypot(cx, cy)) / 0.62)), show = t * t * (3 - 2 * t);
	const warm = [1.1, 1, 0.93];
	for (let c = 0; c < 3; c++) out[i * 3 + c] = PANEL[c] + (Math.min(255, color[i * 3 + c] * light * (1 + (warm[c] - 1) * fall) + spec * fall * 0.13 * tint[c]) - PANEL[c]) * show;
}
const info = await sharp(out, { raw: { width: W, height: H, channels: 3 } }).resize(1056).webp({ quality: 78 }).toFile('static/part2-engraving-wheel.webp');
console.log(info.width, info.height, info.size);
