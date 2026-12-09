/**
 * NARBE A Maze In Stories - an adventure's world map (the journey screen, and the briefing before each campaign maze),
 * on a 2D canvas.
 *
 * The campaign map looks like the game itself, never a flowchart of shapes and lines: it shows the real look of the
 * world, topographically and accurately. So the map is the adventure's world seen from above, drawn from the real data:
 *   - each place is its two real mazes (data/campaigns.js place(), as the game builds them), laid out where the world
 *     puts it (world.spots[area].at, turned rot quarter turns): its footprint (one, round both mazes) is its wall mass
 *     seen from above in its own wall look (hedge, jungle, ship's planking, sea rock, containers, bookshelves, stone:
 *     assets/tex/<theme>/mat-*), squared off for a building (spot.shape 'block': a wharf, a base, gardens, rooms),
 *     ragged for rock and jungle (spot.rough), lit from the top left; its corridors in their own floors with the
 *     shadows of their walls, and the ground beside its paths open or massed as js/render/kit.js groundOf builds it
 *     (clearings, lawns, the launch apron). The Docks are a wharf of warehouses on the harbour water: beside a pier
 *     walked, its water and sheds, as in the game;
 *   - the world round them: Harbour Island and Jungle Island in the sea (one island round each land's places, its
 *     coast wandering), with beaches and shallows, the sea reaching up to a door a boat leaves from or puts in at (the
 *     cave mouth, the hidden cove), the Sea Sprite with her hold inside her; Earth, the space station, the asteroid and
 *     the green planet among the stars; the castle's grounds inside the curtain wall and moat, its keep, its tower and
 *     the cellars under it;
 *   - between two places, the real way over the terrain, from the place's real way out to the next one's real way in:
 *     a wake over the sea and a wade up the beach, the steps down the cliff, a row round the headland (off the beach),
 *     a rocket's arc, the portal's leap (world.links via; a portal ring at each end), a door, a secret passage, stairs
 *     (worked out over the world, never a straight line). A way in deep among a maze's corridors is marked where it is
 *     (a doorway, a flight of steps), never drawn across the maze.
 * What it may show follows the Peek Map (js/render/overhead.js): Guided may show every maze's
 * corridors whole; Explore only the cells walked (js/game/errands.js explored), and a place's way out only once it has
 * been reached (until then the way on leaves the place's edge nearest the next place). Neither ever shows the things to
 * find, the people at dead ends, the errand items or arrows: the world map draws no pictures at all.
 * Progress: the place the journey is in is ringed and glows, with a you-are-here dot at the way in of the maze you are
 * in; places done are drawn plainly, a tick by the name; places still ahead are dimmed under a haze, their look showing.
 * Simple High Contrast: black, white and yellow only.
 * Cheap on a low-end tablet: an adventure's world is worked out once, a place at a time (no long freeze), its picture
 * is painted once per size and progress and kept, and each draw only adds the markers.
 *
 * draw(canvas, themeId, {
 *   current:  areaId                    the place the journey is in (ringed)
 *   done:     areaId => bool            places finished
 *   follow:   bool                      Guided (every corridor) or Explore (only the cells walked)
 *   explored: n => packed | ["x,y"...]  Explore: where you have walked in maze n (js/game/walker.js packCells)
 *   at:       n                         the maze the journey is in (where the you-are-here dot goes)
 *   from:     'start' | 'exit'          came into it by its way in, or back in through its way out
 *   contrast: bool
 *   trace:    {}                        (tests) filled in with what was drawn
 * })
 * prepare(themeId) works the world out at once (tests, tools) and returns it.
 */

window.NMM = window.NMM || {};

NMM.WorldMap = (function () {
    'use strict';

    const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
    const key = (x, y) => x + ',' + y;
    const TAU = Math.PI * 2;
    const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const U = () => NMM.Util;

    // --- the game's own textures ------------------------------------------------------------------------------

    // Each floor's and material's average colour (measured from assets/tex): its fill while its picture loads, and
    // where a path is too thin on the map to show more than its colour.
    const MEAN = {
        'castle/floor-carpet': '#631a4c', 'castle/floor-cobbles': '#5d4f3d', 'castle/floor-drawbridge': '#864727', 'castle/floor-flagstones': '#8c7764',
        'castle/floor-floorboards': '#65361d', 'castle/floor-grass': '#335a14', 'castle/floor-gravel': '#c29e84', 'castle/floor-leaves': '#b94c1e',
        'castle/floor-marble': '#8f7e75', 'castle/floor-moat': '#374e2d', 'castle/floor-puddles': '#54575c', 'castle/floor-rug': '#9d2c13',
        'castle/floor-steps': '#b87e4b', 'castle/floor-straw': '#ab855d', 'castle/mat-bookshelf': '#73412c', 'castle/mat-damask': '#a62517',
        'castle/mat-darkwood': '#4a1a07', 'castle/mat-dungeonstone': '#4c4a3d', 'castle/mat-gravel': '#bda390', 'castle/mat-hedge': '#325c10',
        'castle/mat-marble': '#f0ebe5', 'castle/mat-paving': '#8b8976', 'castle/mat-portraits': '#865132', 'castle/mat-stone': '#a08c7b',
        'castle/mat-towerstone': '#d2bda4', 'castle/mat-wainscot': '#793109',
        'pirate/floor-bridge': '#83562e', 'pirate/floor-cobbles': '#9a794a', 'pirate/floor-coins': '#b57925', 'pirate/floor-deck': '#c97b2f',
        'pirate/floor-leaves': '#726226', 'pirate/floor-mud': '#814820', 'pirate/floor-pebbles': '#726f6b', 'pirate/floor-planks': '#947558',
        'pirate/floor-puddles': '#7e624f', 'pirate/floor-rock': '#4d4743', 'pirate/floor-sacks': '#b2763a', 'pirate/floor-sand': '#e6aa5d',
        'pirate/floor-shallows': '#629e71', 'pirate/floor-shells': '#d8a578', 'pirate/mat-barrel': '#a35118', 'pirate/mat-beam': '#5b2710',
        'pirate/mat-crate': '#e18831', 'pirate/mat-deckboards': '#b6641c', 'pirate/mat-goldrock': '#693a2c', 'pirate/mat-jungle': '#507e20',
        'pirate/mat-mossystone': '#717b37', 'pirate/mat-planks': '#602e18', 'pirate/mat-quaystone': '#988b7d', 'pirate/mat-ruinfloor': '#837b61',
        'pirate/mat-searock': '#2e4448', 'pirate/mat-warehouse': '#6c7d86',
        'space/floor-boards': '#d7751d', 'space/floor-concrete': '#bfa384', 'space/floor-crystal': '#b1abe4', 'space/floor-glass': '#5d7e80',
        'space/floor-goo': '#786c61', 'space/floor-grating': '#5b6671', 'space/floor-gravel': '#c25533', 'space/floor-lawn': '#61931b',
        'space/floor-mat': '#23649d', 'space/floor-moondust': '#bab0b2', 'space/floor-moss': '#317b99', 'space/floor-puddles': '#a7795c',
        'space/floor-reddust': '#cb522b', 'space/floor-rock': '#7d6e71', 'space/mat-alienfloor': '#7d688b', 'space/mat-alienstone': '#715c81',
        'space/mat-asteroid': '#806b67', 'space/mat-barrier': '#876d1e', 'space/mat-bricks': '#cf5f35', 'space/mat-container': '#e6cac0',
        'space/mat-drum': '#0358c8', 'space/mat-gardenhedge': '#56890c', 'space/mat-metal': '#b2afae', 'space/mat-panels': '#e0dad5',
        'space/mat-supplycrate': '#efbf8f'
    };
    const meanOf = (id, fallback) => MEAN[id] || fallback || '#808080';
    const hasTex = id => !!(id && NMM.ArtIndex && NMM.ArtIndex.tex && NMM.ArtIndex.tex.indexOf(id) >= 0);
    const images = new Map();
    let texGen = 0, texTimer = null, lastDraw = null;
    /** A texture's picture once it has arrived (the last map is redrawn then), else null. */
    function image(id) {
        if (!hasTex(id) || typeof Image === 'undefined') return null;
        let im = images.get(id);
        if (!im) {
            im = new Image();
            im.onload = arrived;
            im.src = 'assets/tex/' + id + '.jpg';
            images.set(id, im);
        }
        return im.complete && im.naturalWidth > 0 ? im : null;
    }
    function arrived() {
        texGen++;
        if (texTimer || typeof setTimeout === 'undefined') return;
        // (a dozen pictures arrive together: one redraw for them all)
        texTimer = setTimeout(() => { texTimer = null; if (lastDraw) lastDraw(); }, 150);
    }
    function canvasOf(w, h) {
        if (typeof document === 'undefined' || !document.createElement) return null;
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
        return c;
    }
    const swatches = new Map();
    /** A texture shrunk to px across (the map's scale), to repeat as a pattern. */
    function swatch(id, px) {
        const im = image(id);
        if (!im) return null;
        px = clamp(Math.round(px), 4, 256);
        const k = id + '@' + px;
        if (swatches.has(k)) return swatches.get(k);
        if (swatches.size > 160) swatches.clear();
        let c = canvasOf(px, px);
        try {
            const g = c && c.getContext('2d');
            if (!g) c = null;
            else { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, px, px); }
        } catch (e) { c = null; }
        swatches.set(k, c);
        return c;
    }
    /** Fill with a texture, px a repeat (its average colour while it loads). */
    function useTex(g, id, px, fallback) {
        const c = id ? swatch(id, px) : null;
        let p = null;
        if (c) { try { p = g.createPattern(c, 'repeat'); } catch (e) { p = null; } }
        g.fillStyle = p || meanOf(id, fallback);
    }

    // --- small geometry -----------------------------------------------------------------------------------------

    function convexHull(pts) {
        const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        if (p.length < 3) return p;
        const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
        const lo = [], hi = [];
        for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
        for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
        return lo.slice(0, -1).concat(hi.slice(0, -1));
    }
    function areaOf(poly) { let a = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
    /** A convex polygon grown by r all round, its corners rounded. */
    function grow(poly, r) {
        if (poly.length < 3) {
            const b = boxOf([poly]);
            poly = [[b[0], b[1]], [b[2] + 1e-3, b[1]], [b[2] + 1e-3, b[3] + 1e-3], [b[0], b[3] + 1e-3]];
        }
        const P = areaOf(poly) < 0 ? poly.slice().reverse() : poly, n = P.length, out = [];
        for (let i = 0; i < n; i++) {
            const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n];
            const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, l2 = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
            const a1 = Math.atan2(-(b[0] - a[0]) / l1, (b[1] - a[1]) / l1), a2 = Math.atan2(-(c[0] - b[0]) / l2, (c[1] - b[1]) / l2);
            let sw = a2 - a1;
            while (sw < 0) sw += TAU;
            while (sw >= TAU) sw -= TAU;
            if (sw > Math.PI) sw = 0;
            const k = Math.max(1, Math.ceil(sw / 0.4));
            for (let j = 0; j <= k; j++) { const t = a1 + sw * j / k; out.push([b[0] + Math.cos(t) * r, b[1] + Math.sin(t) * r]); }
        }
        return out;
    }
    function inPoly(poly, x, y) {
        let inside = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const a = poly[i], b = poly[j];
            if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
        }
        return inside;
    }
    function boxOf(polys) {
        const b = [Infinity, Infinity, -Infinity, -Infinity];
        for (const poly of polys) for (const p of poly) { if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1]; if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1]; }
        return b;
    }
    /** A closed outline walked round in steps of about `step`. */
    function resample(poly, step) {
        const out = [];
        for (let i = 0; i < poly.length; i++) {
            const a = poly[i], b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(L / step));
            for (let j = 0; j < k; j++) out.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]);
        }
        return out;
    }
    /** Small smooth value noise (0..1), the same every time. */
    function hash3(x, y, s) {
        let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) >>> 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }
    function noise(x, y, s) {
        const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const a = hash3(xi, yi, s), b = hash3(xi + 1, yi, s), c = hash3(xi, yi + 1, s), d = hash3(xi + 1, yi + 1, s);
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    /** A natural edge: an outline nudged out (never in, so nothing of the place is cut) by up to amp cells of noise. */
    function rough(poly, amp, s) {
        if (!amp) return poly;
        const pts = resample(poly, 0.8), n = pts.length, out = [];
        const sgn = areaOf(pts) < 0 ? -1 : 1;
        for (let i = 0; i < n; i++) {
            const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], p = pts[i];
            const nx = (b[1] - a[1]) * sgn, ny = -(b[0] - a[0]) * sgn, L = Math.hypot(nx, ny) || 1;
            const w = (noise(p[0] * 0.16, p[1] * 0.16, s) * 0.75 + noise(p[0] * 0.5, p[1] * 0.5, s + 7) * 0.25) * amp;
            out.push([p[0] + nx / L * w, p[1] + ny / L * w]);
        }
        return out;
    }
    function circle(x, y, r) { const out = [], k = Math.max(16, Math.ceil(r * 2.5)); for (let i = 0; i < k; i++) { const a = i / k * TAU; out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } return out; }
    function rrect(x0, y0, x1, y1, r) { return grow([[x0 + r, y0 + r], [x1 - r, y0 + r], [x1 - r, y1 - r], [x0 + r, y1 - r]], r); }
    /** A built place's plan: every cell (x, y) whose row and column both reach past it on either side, filled in (so
     *  no corridor's shape shows), grown by margin and squared off to q cells: a building's outline, its walls straight. */
    function blockOf(cells, margin, q) {
        const rows = new Map(), cols = new Map();
        for (const c of cells) {
            const x = c[0], y = c[1], r = rows.get(y), k = cols.get(x);
            if (r) { r[0] = Math.min(r[0], x); r[1] = Math.max(r[1], x + 1); } else rows.set(y, [x, x + 1]);
            if (k) { k[0] = Math.min(k[0], y); k[1] = Math.max(k[1], y + 1); } else cols.set(x, [y, y + 1]);
        }
        let y0 = Infinity, y1 = -Infinity;
        for (const y of rows.keys()) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const L = [], R = [];
        for (let y = y0; y <= y1; y++) {
            let lo = Infinity, hi = -Infinity;
            const r = rows.get(y);
            if (r) for (let x = r[0]; x < r[1]; x++) { const k = cols.get(x); if (k && k[0] <= y && y < k[1]) { lo = Math.min(lo, x); hi = Math.max(hi, x + 1); } }
            L.push(lo); R.push(hi);
        }
        // (a row of nothing between two mazes takes the rows either side of it)
        for (let i = 0; i < L.length; i++) if (!isFinite(L[i])) {
            let a = i, b = i;
            while (a >= 0 && !isFinite(L[a])) a--;
            while (b < L.length && !isFinite(L[b])) b++;
            L[i] = Math.min(a >= 0 ? L[a] : Infinity, b < L.length ? L[b] : Infinity);
            R[i] = Math.max(a >= 0 ? R[a] : -Infinity, b < R.length ? R[b] : -Infinity);
        }
        // grown by margin (a row takes its neighbours' reach within the margin), in bands q rows deep, squared to q
        const k = Math.ceil(margin), top = Math.floor((y0 - k) / q) * q, bottom = Math.ceil((y1 + 1 + k) / q) * q;
        const bands = [];
        for (let b0 = top; b0 < bottom; b0 += q) {
            let lo = Infinity, hi = -Infinity;
            for (let y = b0 - k; y < b0 + q + k; y++) { const i = y - y0; if (i >= 0 && i < L.length) { lo = Math.min(lo, L[i]); hi = Math.max(hi, R[i]); } }
            if (isFinite(lo)) bands.push([b0, Math.floor((lo - margin) / q) * q, Math.ceil((hi + margin) / q) * q]);
        }
        const pts = [];
        for (const b of bands) pts.push([b[2], b[0]], [b[2], b[0] + q]);
        for (let i = bands.length - 1; i >= 0; i--) { const b = bands[i]; pts.push([b[1], b[0] + q], [b[1], b[0]]); }
        const out = [];
        for (let i = 0; i < pts.length; i++) {
            const a = pts[(i + pts.length - 1) % pts.length], p = pts[i], c = pts[(i + 1) % pts.length];
            if ((a[0] === p[0] && p[0] === c[0]) || (a[1] === p[1] && p[1] === c[1])) continue;
            out.push(p);
        }
        return out;
    }
    function chaikin(pts, it) {
        for (let k = 0; k < it; k++) {
            if (pts.length < 3) return pts;
            const out = [pts[0]];
            for (let i = 0; i < pts.length - 1; i++) {
                const p = pts[i], q = pts[i + 1];
                out.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]);
            }
            out.push(pts[pts.length - 1]);
            pts = out;
        }
        return pts;
    }
    /** Corners only: drop the points along a straight run (an 8-way grid path becomes its turns). */
    function corners(pts) {
        if (pts.length < 3) return pts;
        const out = [pts[0]];
        for (let i = 1; i < pts.length - 1; i++) {
            const a = out[out.length - 1], b = pts[i], c = pts[i + 1];
            if (Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1e-6) out.push(b);
        }
        out.push(pts[pts.length - 1]);
        return out;
    }
    /** A smooth curve through points (Catmull-Rom), n steps a span. */
    function spline(pts, n) {
        if (pts.length < 3) return pts.slice();
        const out = [pts[0]], P = [pts[0]].concat(pts, [pts[pts.length - 1]]);
        for (let i = 1; i < P.length - 2; i++) {
            const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
            for (let k = 1; k <= n; k++) {
                const t = k / n, t2 = t * t, t3 = t2 * t;
                out.push([0, 1].map(c => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
            }
        }
        return out;
    }
    function bezierPts(p0, p1, p2, p3, n) {
        const out = [];
        for (let i = 0; i <= n; i++) {
            const t = i / n, u = 1 - t;
            out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
        }
        return out;
    }
    function polyPath(g, poly, v) {
        if (!poly || poly.length < 2) return;
        g.moveTo(v.X(poly[0][0]), v.Y(poly[0][1]));
        for (let i = 1; i < poly.length; i++) g.lineTo(v.X(poly[i][0]), v.Y(poly[i][1]));
        g.closePath();
    }
    function linePath(g, pts, v) {
        g.beginPath();
        pts.forEach((p, i) => (i ? g.lineTo(v.X(p[0]), v.Y(p[1])) : g.moveTo(v.X(p[0]), v.Y(p[1]))));
    }
    function fillPolys(g, polys, v, style) {
        if (!polys || !polys.length) return;
        if (style) g.fillStyle = style;
        g.beginPath();
        for (const p of polys) polyPath(g, p, v);
        g.fill();
    }
    function strokePolys(g, polys, v, style, w) {
        if (!polys || !polys.length) return;
        g.strokeStyle = style; g.lineWidth = w;
        g.beginPath();
        for (const p of polys) polyPath(g, p, v);
        g.stroke();
    }
    const shift = (poly, dx, dy) => poly.map(p => [p[0] + dx, p[1] + dy]);
    function near(poly, x, y, d) {
        for (let i = 0; i < poly.length; i++) {
            const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
            const u = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / L2, 0, 1);
            if (Math.hypot(x - a[0] - dx * u, y - a[1] - dy * u) < d) return true;
        }
        return false;
    }

    // --- a field over the world, and the shapes where it is low (coasts, the castle wall) -----------------------------

    /** A grid over the world, one sample a cell corner: grid point (i, j) is world point (x0 + i, y0 + j). */
    function gridOver(b, margin) {
        const x0 = Math.floor(b[0] - margin), y0 = Math.floor(b[1] - margin), x1 = Math.ceil(b[2] + margin), y1 = Math.ceil(b[3] + margin);
        return { x0: x0, y0: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    }
    /** How far each grid point is from the polygons, in cells (a chamfer distance; 0 inside them). */
    function distanceFrom(G, polys) {
        const n = G.w * G.h, D = new Float32Array(n).fill(1e6);
        for (const poly of polys) {
            const b = boxOf([poly]);
            for (let j = Math.max(0, Math.floor(b[1]) - G.y0); j <= Math.min(G.h - 1, Math.ceil(b[3]) - G.y0); j++) {
                for (let i = Math.max(0, Math.floor(b[0]) - G.x0); i <= Math.min(G.w - 1, Math.ceil(b[2]) - G.x0); i++) {
                    if (inPoly(poly, G.x0 + i, G.y0 + j)) D[j * G.w + i] = 0;
                }
            }
        }
        const W = G.w, H = G.h, R2 = Math.SQRT2;
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
            const k = j * W + i;
            let d = D[k];
            if (i > 0) d = Math.min(d, D[k - 1] + 1);
            if (j > 0) { d = Math.min(d, D[k - W] + 1); if (i > 0) d = Math.min(d, D[k - W - 1] + R2); if (i < W - 1) d = Math.min(d, D[k - W + 1] + R2); }
            D[k] = d;
        }
        for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) {
            const k = j * W + i;
            let d = D[k];
            if (i < W - 1) d = Math.min(d, D[k + 1] + 1);
            if (j < H - 1) { d = Math.min(d, D[k + W] + 1); if (i < W - 1) d = Math.min(d, D[k + W + 1] + R2); if (i > 0) d = Math.min(d, D[k + W - 1] + R2); }
            D[k] = d;
        }
        return D;
    }
    /** Add the region where field F <= lev to the current path (marching squares; whole squares joined in runs). */
    function contour(g, G, F, lev, v) {
        const W = G.w, H = G.h;
        for (let j = 0; j < H - 1; j++) {
            let run = -1;
            const flush = i => { if (run >= 0) { g.rect(v.X(G.x0 + run), v.Y(G.y0 + j), (i - run) * v.s, v.s); run = -1; } };
            for (let i = 0; i < W - 1; i++) {
                const a = F[j * W + i], b = F[j * W + i + 1], c = F[(j + 1) * W + i + 1], d = F[(j + 1) * W + i];
                const ia = a <= lev, ib = b <= lev, ic = c <= lev, id = d <= lev;
                if (ia && ib && ic && id) { if (run < 0) run = i; continue; }
                flush(i);
                if (!(ia || ib || ic || id)) continue;
                const X0 = G.x0 + i, Y0 = G.y0 + j, pts = [];
                const C = [[X0, Y0, a, ia], [X0 + 1, Y0, b, ib], [X0 + 1, Y0 + 1, c, ic], [X0, Y0 + 1, d, id]];
                for (let k = 0; k < 4; k++) {
                    const p = C[k], q = C[(k + 1) % 4];
                    if (p[3]) pts.push([p[0], p[1]]);
                    if (p[3] !== q[3]) { const t = (lev - p[2]) / ((q[2] - p[2]) || 1e-6); pts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
                }
                if (pts.length >= 3) polyPath(g, pts, v);
            }
            flush(W - 1);
        }
    }
    function fillField(g, G, F, lev, v, style) { if (style) g.fillStyle = style; g.beginPath(); contour(g, G, F, lev, v); g.fill(); }
    /** The line where F crosses lev, as short strokes. */
    function outlineField(g, G, F, lev, v, style, w) {
        g.strokeStyle = style; g.lineWidth = w;
        g.beginPath();
        for (let j = 0; j < G.h - 1; j++) for (let i = 0; i < G.w - 1; i++) {
            const a = F[j * G.w + i], b = F[j * G.w + i + 1], c = F[(j + 1) * G.w + i + 1], d = F[(j + 1) * G.w + i];
            const pts = [], C = [[0, 0, a], [1, 0, b], [1, 1, c], [0, 1, d]];
            for (let k = 0; k < 4; k++) {
                const p = C[k], q = C[(k + 1) % 4];
                if ((p[2] <= lev) !== (q[2] <= lev)) { const t = (lev - p[2]) / ((q[2] - p[2]) || 1e-6); pts.push([G.x0 + i + p[0] + (q[0] - p[0]) * t, G.y0 + j + p[1] + (q[1] - p[1]) * t]); }
            }
            if (pts.length >= 2) { g.moveTo(v.X(pts[0][0]), v.Y(pts[0][1])); g.lineTo(v.X(pts[1][0]), v.Y(pts[1][1])); }
            if (pts.length === 4) { g.moveTo(v.X(pts[2][0]), v.Y(pts[2][1])); g.lineTo(v.X(pts[3][0]), v.Y(pts[3][1])); }
        }
        g.stroke();
    }
    function fieldAt(G, F, x, y) {
        const i = clamp(Math.round(x - G.x0), 0, G.w - 1), j = clamp(Math.round(y - G.y0), 0, G.h - 1);
        return F[j * G.w + i];
    }
    /** Where the field is at most lev: its extent, as a box. */
    function fieldBox(G, F, lev) {
        const b = [Infinity, Infinity, -Infinity, -Infinity];
        for (let j = 0; j < G.h; j++) for (let i = 0; i < G.w; i++) if (F[j * G.w + i] <= lev) {
            const x = G.x0 + i, y = G.y0 + j;
            if (x < b[0]) b[0] = x;
            if (y < b[1]) b[1] = y;
            if (x > b[2]) b[2] = x;
            if (y > b[3]) b[3] = y;
        }
        return b;
    }

    // --- the world: worked out once per adventure, a step at a time --------------------------------------------------

    const models = new Map();
    const orderOf = camp => camp.levels.map(L => L.area).filter((a, i, all) => all.indexOf(a) === i);
    function begin(tid) {
        const camp = NMM.Campaigns[tid];
        const order = orderOf(camp);
        return { tid: tid, camp: camp, th: NMM.Themes[tid], world: camp.world, style: camp.world.style || 'islands', order: order, todo: order.slice(), places: [], stage: 0, ready: false };
    }
    /** The adventure's world, worked out for at most `budget` ms this time (null: all of it now). Null until ready. */
    function model(tid, budget) {
        let m = models.get(tid);
        if (!m) { m = begin(tid); models.set(tid, m); }
        const t0 = now();
        while (!m.ready) {
            if (m.todo.length) m.places.push(placeOf(m, m.todo.shift(), m.places.length));
            else if (m.stage === 0) { layOut(m); m.stage = 1; }
            else { routesOf(m); boundsOf(m); m.ready = true; }
            if (budget != null && now() - t0 >= budget) break;
        }
        return m.ready ? m : null;
    }
    const exitDirOf = lv => (NMM.Kit && NMM.Kit.exitDir ? NMM.Kit.exitDir(lv) : lv.exitDir || 0);
    /** The ground beside a maze's paths ('open' / 'mass'), as js/render/kit.js builds it outdoors. */
    function groundRound(lv, th, kit, look) {
        const out = new Map();
        if (!(NMM.Kit && NMM.Kit.groundOf && NMM.Kit.cellsOf)) return out;
        try {
            const B = NMM.Kit.beyondOf ? NMM.Kit.beyondOf(lv) : null;
            const gm = NMM.Kit.groundOf(lv, NMM.Kit.cellsOf(lv, kit, th, B), kit, th, look, { beyond: B });
            for (const [k, v] of gm) out.set(k, v === 'water' || v === 'open' ? 'open' : 'mass');
        } catch (e) { /* (no ground beside the paths: the place's mass all round them) */ }
        return out;
    }
    /** One place in its own frame: both mazes' walkways (the Peek Map's plan), the walls' shadow faces, the cells, the
     *  ground beside the paths, and the ways in and out. Nothing else of the levels is read: no things, no people. */
    function placeOf(m, areaId, idx) {
        const tid = m.tid, th = m.th, area = th.areas[areaId] || {}, look = area.look || {}, kitL = look.kit || {};
        const kit = Object.assign({ depth: 0.8, square: 0.25, alcove: 0.55 }, kitL);
        const pl = NMM.Campaigns.place(tid, areaId);
        const spot = (m.world.spots || {})[areaId] || {};
        const P = {
            id: areaId, idx: idx, name: spot.label || area.name || areaId, spot: spot, outdoor: !!look.outdoor, harbour: !!kitL.harbour,
            w: pl.width, h: pl.height, rot: (((spot.rot | 0) % 4) + 4) % 4, parts: [], ground: new Map()
        };
        const CELL = (NMM.Kit && NMM.Kit.CELL) || 4;
        const floorTex = kit.floor && kit.floor.mat, plazaTex = (kit.plaza && kit.plaza.mat) || floorTex;
        P.tex = { mass: (kit.wall && kit.wall.mat) || null, floor: floorTex, plaza: plazaTex, ground: (kit.outside && kit.outside.ground) || floorTex };
        const grounded = P.outdoor && (kitL.grounds || kitL.harbour);
        pl.parts.forEach((lv, i) => {
            const ox = lv.origin ? lv.origin.x : 0, oy = lv.origin ? lv.origin.y : 0;
            const n = lv.campaign ? lv.campaign.n : m.camp.levels.findIndex(L => L.area === areaId && L.part === i + 1);
            const part = { n: n, lv: lv, rects: [], faces: [], cells: [], keys: new Set() };
            const plan = NMM.Overhead && NMM.Overhead.planOf ? NMM.Overhead.planOf(lv, th) : null;
            const surf = NMM.Decorator && NMM.Decorator.surfaceMap ? NMM.Decorator.surfaceMap(lv) : new Map();
            const texOf = (c, k) => {
                if (c && (c.square || c.kind === 'niche')) return plazaTex;
                const sid = surf.get(k);
                return sid && hasTex(tid + '/floor-' + sid) ? tid + '/floor-' + sid : floorTex;
            };
            if (plan) {
                const faced = new Set();
                for (const q of plan.rects) {
                    part.rects.push({ own: q.own, r: [q.r[0] + ox, q.r[1] + oy, q.r[2] + ox, q.r[3] + oy], tex: texOf(q.c, q.own) });
                    if (faced.has(q.k) || !q.c || !q.c.open || !plan.kit || !(NMM.Kit && NMM.Kit.shapeOf)) continue;
                    faced.add(q.k);
                    for (const f of NMM.Kit.shapeOf(q.c, plan.kit.depth).faces) {
                        part.faces.push({ own: q.own, f: [f[0] / CELL + ox, f[1] / CELL + oy, f[2] / CELL + ox, f[3] / CELL + oy, f[4], f[5]] });
                    }
                }
            } else {
                // (no plan: a path strip down the middle of each cell)
                const w = 0.3;
                for (const c of lv.cells) {
                    const k = key(c.x, c.y), cx = c.x + 0.5 + ox, cy = c.y + 0.5 + oy, tex = texOf(null, k);
                    part.rects.push({ own: k, r: [cx - w, cy - w, cx + w, cy + w], tex: tex });
                    for (let d = 0; d < 4; d++) if (c.open[d]) part.rects.push({ own: k, r: [Math.min(cx, cx + DX[d] * 0.5) - (DX[d] ? 0 : w), Math.min(cy, cy + DY[d] * 0.5) - (DY[d] ? 0 : w), Math.max(cx, cx + DX[d] * 0.5) + (DX[d] ? 0 : w), Math.max(cy, cy + DY[d] * 0.5) + (DY[d] ? 0 : w)], tex: tex });
                }
            }
            for (const c of lv.cells) { part.cells.push([c.x + ox, c.y + oy, key(c.x, c.y)]); part.keys.add(key(c.x, c.y)); }
            // (a travel scene's alcove is part of the place's footprint; drawn with the corridor it opens off)
            for (const s of lv.sights || []) part.cells.push([s.x + ox, s.y + oy, null]);
            if (grounded) {
                for (const [k, v] of groundRound(lv, th, kit, look)) {
                    const p = k.split(','), pk = key(+p[0] + ox, +p[1] + oy);
                    if (!P.ground.has(pk)) P.ground.set(pk, v);
                }
            }
            part.exitKey = key(lv.exit.x, lv.exit.y);
            P.parts.push(part);
        });
        const p1 = pl.parts[0], p2 = pl.parts[pl.parts.length - 1];
        const end = (lv, c, d) => ({ x: c.x + 0.5 + (lv.origin ? lv.origin.x : 0), y: c.y + 0.5 + (lv.origin ? lv.origin.y : 0), dir: d });
        P.localEnds = {
            entry: end(p1, p1.start, (p1.start.heading + 2) % 4), mid: end(p1, p1.exit, exitDirOf(p1)),
            midIn: end(p2, p2.start, (p2.start.heading + 2) % 4), exit: end(p2, p2.exit, exitDirOf(p2))
        };
        return P;
    }

    // Place frame -> world: turned rot quarter turns clockwise, its turned box's top-left corner at spot.at.
    function tf(P, x, y) {
        if (P.rot === 1) return [P.ax + (P.h - y), P.ay + x];
        if (P.rot === 2) return [P.ax + (P.w - x), P.ay + (P.h - y)];
        if (P.rot === 3) return [P.ax + y, P.ay + (P.w - x)];
        return [P.ax + x, P.ay + y];
    }
    function trect(P, r) { const a = tf(P, r[0], r[1]), b = tf(P, r[2], r[3]); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; }
    function tvec(P, x, y) { for (let i = 0; i < P.rot; i++) { const t = x; x = -y; y = t; } return [x, y]; }
    const tdir = (P, d) => (d + P.rot) % 4;

    /** Every place where the world puts it, then the world round them. */
    function layOut(m) {
        let cursor = 0;
        for (const P of m.places) {
            const at = P.spot.at;
            if (Array.isArray(at)) { P.ax = at[0]; P.ay = at[1]; }
            else { P.ax = cursor; P.ay = 0; }       // (no place in the world for it yet: side by side)
            cursor = Math.max(cursor, P.ax + (P.rot % 2 ? P.h : P.w)) + 24;
            worldOf(P);
        }
        m.shapes = [];
        (STYLES[m.style] || STYLES.islands).settle(m);
    }
    /** A place in the world: its walkways, shadows, ground and ends, and its footprint (one, round both its mazes:
     *  where one maze ends and the other begins is not given away). */
    function worldOf(P) {
        const margin = P.spot.margin == null ? 1.4 : P.spot.margin;
        const pts = [];
        P.cellAt = new Map();
        P.parts.forEach((part, pi) => {
            part.wrects = part.rects.map(q => ({ own: q.own, r: trect(P, q.r), tex: q.tex }));
            part.shade = [];
            for (const fc of part.faces) {
                const f = fc.f, a = tf(P, f[0], f[1]), b = tf(P, f[2], f[3]), n = tvec(P, f[4], f[5]);
                // (the light comes from the top left: walls on the north and west sides of a walkway shade it)
                if (Math.abs(n[0]) < 0.5 && n[1] > 0.5) part.shade.push({ own: fc.own, s: 0, a: Math.min(a[0], b[0]), b: Math.max(a[0], b[0]), at: a[1] });
                else if (Math.abs(n[1]) < 0.5 && n[0] > 0.5) part.shade.push({ own: fc.own, s: 1, a: Math.min(a[1], b[1]), b: Math.max(a[1], b[1]), at: a[0] });
            }
            part.wcells = part.cells.map(c => { const r = trect(P, [c[0], c[1], c[0] + 1, c[1] + 1]); return [Math.round(r[0]), Math.round(r[1]), c[2]]; });
            for (const c of part.wcells) {
                pts.push([c[0], c[1]], [c[0] + 1, c[1]], [c[0] + 1, c[1] + 1], [c[0], c[1] + 1]);
                if (c[2]) P.cellAt.set(key(c[0], c[1]), [pi, c[2]]);
            }
        });
        P.core = convexHull(pts);
        // A building (spot.shape 'block': a wharf, rooms, a base) is squared off; anything else is the land or rock
        // its mazes are cut into, its edge as rough as spot.rough. Either way one footprint round both mazes.
        if (P.spot.shape === 'block') {
            const cells = [];
            for (const part of P.parts) for (const c of part.wcells) cells.push(c);
            P.hull = blockOf(cells, margin, P.spot.step || 2);
            P.ring = blockOf(cells, margin + 1.6, P.spot.step || 2);
        } else {
            P.hull = rough(grow(P.core, margin), P.spot.rough || 0, 11 + P.idx * 7);
            P.ring = grow(convexHull(P.hull), 1.4);
        }
        P.hulls = [P.hull];
        // The ground beside the paths, and the cells (of which maze) each patch lies beside: Explore shows a patch
        // once a cell beside it has been walked.
        P.wground = [];
        for (const [k, v] of P.ground) {
            const p = k.split(','), r = trect(P, [+p[0], +p[1], +p[0] + 1, +p[1] + 1]), x = Math.round(r[0]), y = Math.round(r[1]);
            const adj = [];
            for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const c = P.cellAt.get(key(x + dx, y + dy)); if (c) adj.push(c); }
            P.wground.push({ x: x, y: y, v: v, adj: adj });
        }
        P.ends = {};
        for (const [k, e] of Object.entries(P.localEnds)) {
            const c = tf(P, e.x, e.y), d = tdir(P, e.dir);
            P.ends[k] = { cx: c[0], cy: c[1], x: c[0] + DX[d] * 0.5, y: c[1] + DY[d] * 0.5, dir: d };
        }
        P.box = boxOf([P.hull]);
        P.mid = [(P.box[0] + P.box[2]) / 2, (P.box[1] + P.box[3]) / 2];
    }
    const membersOf = (m, reg) => m.places.filter(P => P.spot.region === reg.id);

    // --- each adventure's world round its places ---------------------------------------------------------------------

    /** Land round some shapes: how far each grid point is from them, with a coast that wanders (by up to `wander`
     *  more cells, in long bays and headlands), never in by more than `cap` (so the shapes stay on dry land). */
    function landField(G, polys, seed, wander, cap) {
        const D = distanceFrom(G, polys), big = wander || 0, most = cap == null ? Infinity : cap;
        for (let j = 0; j < G.h; j++) for (let i = 0; i < G.w; i++) {
            const x = G.x0 + i, y = G.y0 + j, k = j * G.w + i;
            D[k] += Math.min(most, (noise(x * 0.09, y * 0.09, seed) - 0.5) * 3.2 + (noise(x * 0.3, y * 0.3, seed + 3) - 0.5) * 1.1 + (big ? (noise(x * 0.035, y * 0.035, seed + 5) - 0.5) * 2 * big : 0));
        }
        return D;
    }

    const STYLES = {
        // Pirate: islands in the sea, the Sea Sprite under sail between them.
        islands: {
            settle(m) {
                for (const P of m.places) if (P.spot.vessel) shipOf(m, P);
                const all = [];
                for (const P of m.places) all.push(P.vessel ? P.vessel.outline : P.hull);
                for (const reg of m.world.regions || []) for (const a of reg.add || []) all.push(circle(a[0], a[1], a[2]));
                const G = gridOver(boxOf(all), 18);
                const F = new Float32Array(G.w * G.h).fill(1e6);
                m.lands = [];
                for (const reg of m.world.regions || []) {
                    let polys = [];
                    for (const P of membersOf(m, reg)) if (!P.spot.water && !P.spot.vessel) polys.push(P.hull);
                    for (const a of reg.add || []) polys.push(circle(a[0], a[1], a[2]));
                    if (!polys.length) continue;
                    // (one island round all of it, not a blob round each place: its coast wanders in bays and headlands)
                    if (reg.whole !== false) polys = [convexHull([].concat(...polys))];
                    const lift = reg.shore == null ? 3 : reg.shore;
                    const D = landField(G, polys, reg.seed || 1, reg.wander || 0, lift - 1.2);
                    for (let k = 0; k < F.length; k++) F[k] = Math.min(F[k], D[k] - lift);
                    m.lands.push({ reg: reg, D: D, lift: lift });
                }
                m.G = G; m.F = F;         // F <= 0 land; up to 1.7 the beach; then the shallows
                // Where a boat sets off from a place or puts in at one (the cave mouth, the hidden cove), the sea comes
                // up to its door: an inlet from the nearest open water (spot.cove false: a beach, landed on as it is).
                for (const l of m.world.links || []) {
                    if (l.by !== 'sail' && l.by !== 'row') continue;
                    for (const [id, end] of [[l.from, 'exit'], [l.to, 'entry']]) {
                        const P = m.places.find(p => p.id === id);
                        if (P && !P.spot.vessel && !P.spot.water && P.spot.cove !== false) inletTo(m, P, P.ends[end]);
                    }
                }
                m.terrain = (x, y) => (fieldAt(G, F, x, y) <= 0.9 ? 'land' : 'water');
                m.depth = (x, y) => fieldAt(G, F, x, y);
                m.shapes = all;
                m.extent = fieldBox(G, F, 2.2);
            },
            paint(g, m, v, S) { paintIslands(g, m, v, S); }
        },
        // Space: planets, the asteroid and the space station among the stars.
        stars: {
            settle(m) {
                m.bodies = [];
                for (const reg of m.world.regions || []) {
                    const mem = membersOf(m, reg), pts = [];
                    for (const P of mem) pts.push(...P.hull);
                    if (!pts.length && !reg.at) continue;
                    const b = boxOf([pts.length ? pts : [reg.at]]);
                    const cx = reg.at ? reg.at[0] : (b[0] + b[2]) / 2, cy = reg.at ? reg.at[1] : (b[1] + b[3]) / 2;
                    let r = 0;
                    for (const p of pts) r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cy));
                    r = Math.max(r + (reg.pad == null ? 4 : reg.pad), reg.r || 0);
                    const body = { reg: reg, x: cx, y: cy, r: r, members: mem, rocky: reg.kind === 'rock' };
                    body.outline = body.rocky ? rough(circle(cx, cy, r - 1.5), 3, reg.seed || 5) : circle(cx, cy, r);
                    m.bodies.push(body);
                    // (a planet too big for the map shows only the part round its places: its curve still tells it)
                    m.shapes.push(reg.crop ? grow(convexHull(pts), reg.crop) : body.outline);
                }
                for (const P of m.places) if (P.spot.vessel) stationOf(m, P);
                for (const P of m.places) if (!P.spot.region && !P.vessel) m.shapes.push(P.hull);
                m.terrain = () => 'space';
            },
            paint(g, m, v, S) { paintStars(g, m, v, S); }
        },
        // Castle: the grounds by moonlight, the curtain wall and moat, the keep, the tower, the cellars under it all.
        plan: {
            settle(m) {
                m.blocks = [];
                for (const reg of m.world.regions || []) {
                    const mem = membersOf(m, reg);
                    if (!mem.length) continue;
                    const pad = reg.pad == null ? 2 : reg.pad;
                    const b = boxOf(mem.map(P => P.hull));
                    let outline = null;
                    if (reg.kind === 'keep' || reg.kind === 'below' || reg.kind === 'tower') outline = rrect(b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad, reg.kind === 'below' ? 2.5 : 1.2);
                    m.blocks.push({ reg: reg, outline: outline, box: [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad], members: mem });
                }
                // The curtain wall round everything (wall cells out), the moat outside it.
                const all = [];
                for (const bl of m.blocks) all.push(...(bl.outline ? [bl.outline] : bl.members.map(P => P.hull)));
                const G = gridOver(boxOf(all), 16);
                const D = distanceFrom(G, all);
                const wall = m.world.wall == null ? 5 : m.world.wall;
                for (let k = 0; k < D.length; k++) { const x = G.x0 + (k % G.w), y = G.y0 + Math.floor(k / G.w); D[k] += (noise(x * 0.05, y * 0.05, 9) - 0.5) * 1.2; }
                m.G = G; m.F = D; m.wall = wall;
                m.terrain = (x, y) => (fieldAt(G, D, x, y) > wall + 0.6 ? 'moat' : 'land');
                m.shapes = all;
                m.extent = fieldBox(G, D, wall + 6);
            },
            paint(g, m, v, S) { paintCastle(g, m, v, S); }
        }
    };

    /** An inlet of the sea from the nearest open water (round no other place) up to just outside a door. */
    function inletTo(m, P, e) {
        const G = m.G, F = m.F, W = G.w, H = G.h, N = W * H;
        const blocked = new Uint8Array(N);
        m.nearby = m.nearby || new Map();     // (each place's ground and the strip round it, worked out once)
        for (const Q of m.places) {
            if (Q === P || Q.vessel) continue;
            if (!m.nearby.has(Q.id)) {
                const poly = convexHull(Q.hull), b = boxOf([poly]), list = [];
                for (let j = Math.max(0, Math.floor(b[1] - 3) - G.y0); j <= Math.min(H - 1, Math.ceil(b[3] + 3) - G.y0); j++)
                    for (let i = Math.max(0, Math.floor(b[0] - 3) - G.x0); i <= Math.min(W - 1, Math.ceil(b[2] + 3) - G.x0); i++)
                        if (inPoly(poly, G.x0 + i, G.y0 + j) || near(poly, G.x0 + i, G.y0 + j, 2.5)) list.push(j * W + i);
                m.nearby.set(Q.id, list);
            }
            for (const k of m.nearby.get(Q.id)) blocked[k] = 1;
        }
        const sx = clamp(Math.round(e.cx + DX[e.dir] * 1.5 - G.x0), 0, W - 1), sy = clamp(Math.round(e.cy + DY[e.dir] * 1.5 - G.y0), 0, H - 1);
        const prev = new Int32Array(N).fill(-1), queue = [sy * W + sx];
        prev[queue[0]] = queue[0];
        let goal = -1;
        for (let n = 0; n < queue.length; n++) {
            const k = queue[n];
            if (F[k] > 4.5) { goal = k; break; }
            const x = k % W, y = (k - x) / W;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx, ny = y + dy, nk = ny * W + nx;
                if (nx < 0 || ny < 0 || nx >= W || ny >= H || prev[nk] >= 0 || blocked[nk]) continue;
                prev[nk] = k; queue.push(nk);
            }
        }
        if (goal < 0) return;
        const R = 2.6;
        for (let k = goal; ; k = prev[k]) {
            const x = k % W, y = (k - x) / W;
            for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
                const d = Math.hypot(dx, dy), nx = x + dx, ny = y + dy;
                if (d > R + 0.5 || nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
                const kk = ny * W + nx, f = 3.8 - d * 0.95;
                if (f <= F[kk]) continue;
                F[kk] = f;
                for (const L of m.lands) L.D[kk] = Math.max(L.D[kk], f + L.lift);
            }
            if (prev[k] === k) break;
        }
    }

    /** The Sea Sprite round the Ship's Hold: a hull pointed at the bow (spot.bow: the way she sails), a stern rounded. */
    function shipOf(m, P) {
        const b = boxOf([P.core]), bow = P.spot.bow || 'E', pad = 2.4;
        const x0 = b[0] - pad, y0 = b[1] - pad, x1 = b[2] + pad, y1 = b[3] + pad;
        const along = bow === 'E' || bow === 'W';
        const beam = along ? y1 - y0 : x1 - x0, L = beam * 0.62, r = beam * 0.3;
        // (built pointing east, then turned)
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, half = (along ? x1 - x0 : y1 - y0) / 2, hb = beam / 2;
        const pts = [].concat(
            [[-half + r, -hb], [half, -hb]],
            bezierPts([half, -hb], [half + L * 0.55, -hb], [half + L * 0.92, -hb * 0.35], [half + L, 0], 10).slice(1),
            bezierPts([half + L, 0], [half + L * 0.92, hb * 0.35], [half + L * 0.55, hb], [half, hb], 10).slice(1),
            [[-half + r, hb]],
            bezierPts([-half + r, hb], [-half - r * 0.55, hb], [-half - r * 0.55, -hb], [-half + r, -hb], 10).slice(1, -1));
        const rot = { E: p => p, S: p => [-p[1], p[0]], W: p => [-p[0], -p[1]], N: p => [p[1], -p[0]] }[bow] || (p => p);
        const at = p => { const q = rot(p); return [cx + q[0], cy + q[1]]; };
        const outline = pts.map(at);
        P.vessel = {
            kind: 'ship', outline: outline, dir: rot([1, 0]), beam: beam, at: at, tail: -half - r * 0.3,
            bow: at([half + L + 2.5, 0]), stern: at([-half - r * 0.3 - 2.5, 0]),
            deck: outline.map(p => [p[0] + (cx - p[0]) * 0.06, p[1] + (cy - p[1]) * 0.06])
        };
        P.ring = grow(convexHull(outline), 1.4);
    }
    /** The space station round its corridors: a hull of white panels, solar wings either side. */
    function stationOf(m, P) {
        const b = boxOf([P.core]), pad = 2, x0 = b[0] - pad, y0 = b[1] - pad, x1 = b[2] + pad, y1 = b[3] + pad;
        const wide = x1 - x0 >= y1 - y0, wings = [];
        const span = Math.max(x1 - x0, y1 - y0) * 0.5, thick = Math.min(x1 - x0, y1 - y0) * 0.38;
        if (wide) { const cx = (x0 + x1) / 2; wings.push([cx - thick / 2, y0 - span - 3, cx + thick / 2, y0 - 3], [cx - thick / 2, y1 + 3, cx + thick / 2, y1 + span + 3]); }
        else { const cy = (y0 + y1) / 2; wings.push([x0 - span - 3, cy - thick / 2, x0 - 3, cy + thick / 2], [x1 + 3, cy - thick / 2, x1 + span + 3, cy + thick / 2]); }
        P.vessel = { kind: 'station', outline: rrect(x0, y0, x1, y1, 3), box: [x0, y0, x1, y1], wings: wings, wide: wide };
        // (the whole station is the place: its panelled corridors fill the hull)
        P.hull = rrect(x0 + 0.9, y0 + 0.9, x1 - 0.9, y1 - 0.9, 2.2); P.hulls = [P.hull];
        P.ring = grow(convexHull(P.vessel.outline), 1.4);
        m.shapes.push(P.vessel.outline);
        for (const w of wings) m.shapes.push([[w[0], w[1]], [w[2], w[3]]]);
    }

    // --- the ways between places: from a place's real way out to the next one's real way in -----------------------

    /** A* over the world grid (8 ways), cost(i, j) per cell (Infinity: no way), start to goal. Cell centres. */
    function astar(G, cost, s, t) {
        const W = G.w, H = G.h, n = W * H, gs = new Float32Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), shut = new Uint8Array(n);
        const heap = [], h = (i, j) => { const dx = Math.abs(i - t[0]), dy = Math.abs(j - t[1]); return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy); };
        const push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; const tmp = heap[p]; heap[p] = heap[i]; heap[i] = tmp; i = p; } };
        const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let q = i; if (l < heap.length && heap[l][0] < heap[q][0]) q = l; if (r < heap.length && heap[r][0] < heap[q][0]) q = r; if (q === i) break; const tmp = heap[q]; heap[q] = heap[i]; heap[i] = tmp; i = q; } } return top; };
        const sk = s[1] * W + s[0], tk = t[1] * W + t[0];
        gs[sk] = 0; push(sk, h(s[0], s[1]));
        while (heap.length) {
            const k = pop()[1];
            if (shut[k]) continue;
            shut[k] = 1;
            if (k === tk) break;
            const i = k % W, j = (k - i) / W;
            for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
                if (!di && !dj) continue;
                const ni = i + di, nj = j + dj;
                if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
                const c = cost(ni, nj);
                if (!isFinite(c)) continue;
                if (di && dj && (!isFinite(cost(i + di, j)) || !isFinite(cost(i, j + dj)))) continue;
                const nk = nj * W + ni, g2 = gs[k] + c * (di && dj ? Math.SQRT2 : 1);
                if (g2 < gs[nk]) { gs[nk] = g2; from[nk] = k; push(nk, g2 + h(ni, nj)); }
            }
        }
        if (from[tk] < 0 && tk !== sk) return null;
        const out = [];
        for (let k = tk; k >= 0; k = from[k]) { out.push([G.x0 + (k % W) + 0.5, G.y0 + Math.floor(k / W) + 0.5]); if (k === sk) break; }
        return out.reverse();
    }
    /** Every link of the world (data/campaigns.js world.links) as a route: `pts` from the real way out, `alt` from
     *  the edge of the place nearest the next one (Explore, before its way out has been reached). */
    function routesOf(m) {
        m.routes = [];
        const byId = new Map(m.places.map(P => [P.id, P]));
        const links = m.world.links || [];
        if (m.style === 'stars') {
            for (const l of links) {
                const A = byId.get(l.from), B = byId.get(l.to);
                if (!A || !B) continue;
                const b = B.ends.entry, a = A.ends.exit;
                const fly = (p0, d0) => {
                    const p3 = [b.cx, b.cy], db = [DX[b.dir], DY[b.dir]], dist = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]), L = Math.min(60, dist);
                    // (a portal's leap goes where world.links says, round the rest; a flight arcs up and over)
                    if (l.by === 'portal') return l.via ? spline([p0].concat(l.via, [p3]), 12) : bezierPts(p0, [p0[0], p0[1] - dist * 0.3], [p3[0], p3[1] - dist * 0.3], p3, 40);
                    const lift = dist * 0.16;
                    const c1 = [p0[0] + d0[0] * L * 0.35, p0[1] + d0[1] * L * 0.35 - lift], c2 = [p3[0] + db[0] * L * 0.35, p3[1] + db[1] * L * 0.35 - lift];
                    return l.via ? spline([p0, c1].concat(l.via, [c2, p3]), 10) : bezierPts(p0, c1, c2, p3, 40);
                };
                const out = nearestOut(A, [b.cx, b.cy]);
                const r = { from: A.id, to: B.id, by: l.by, kind: l.by === 'portal' ? 'portal' : 'fly', pts: fly([a.cx, a.cy], [DX[a.dir], DY[a.dir]]), alt: fly(out.p, out.d) };
                r.ptsT = r.pts.map(() => 'space'); r.altT = r.alt.map(() => 'space');
                m.routes.push(r);
            }
            return;
        }
        const G = gridOver(boxOf(m.shapes), 16), W = G.w, N = W * G.h;
        // Who owns each cell (a place's footprint: k + 1), its corridors, and what no way crosses (a vessel's side).
        const owner = new Uint8Array(N), corr = new Uint8Array(N), hard = new Uint8Array(N);
        const mark = (poly, fn) => {
            const b = boxOf([poly]);
            for (let j = Math.max(0, Math.floor(b[1]) - G.y0); j <= Math.min(G.h - 1, Math.ceil(b[3]) - G.y0); j++)
                for (let i = Math.max(0, Math.floor(b[0]) - G.x0); i <= Math.min(W - 1, Math.ceil(b[2]) - G.x0); i++)
                    if (inPoly(poly, G.x0 + i + 0.5, G.y0 + j + 0.5)) fn(j * W + i);
        };
        for (const P of m.places) {
            mark(P.hull, k => { owner[k] = P.idx + 1; });
            if (P.vessel) mark(P.vessel.outline, k => { hard[k] = 1; });
            for (const part of P.parts) for (const c of part.wcells) {
                const i = c[0] - G.x0, j = c[1] - G.y0;
                if (i >= 0 && j >= 0 && i < W && j < G.h) corr[j * W + i] = P.idx + 1;
            }
        }
        const terrain = m.terrain || (() => 'land');
        const cellOf = (x, y) => [clamp(Math.floor(x) - G.x0, 0, W - 1), clamp(Math.floor(y) - G.y0, 0, G.h - 1)];
        for (const l of links) {
            const A = byId.get(l.from), B = byId.get(l.to);
            if (!A || !B) continue;
            const water = l.by === 'sail' || l.by === 'row';
            const own = new Set([A.idx + 1, B.idx + 1]);
            const run = (s, t, lanes) => {
                const lane = new Set();
                for (const e of lanes) for (let k = 0; k <= (e.door == null ? 2 : e.door); k++) {
                    const c = cellOf(e.cx + DX[e.dir] * k, e.cy + DY[e.dir] * k);
                    lane.add(c[1] * W + c[0]);
                }
                const cost = (i, j) => {
                    const k = j * W + i;
                    if (lane.has(k)) return 1;
                    if (hard[k]) return Infinity;
                    // (a way in deep inside a place, its corridors all round it, is reached across them: not drawn there)
                    if (corr[k]) return own.has(corr[k]) ? 14 : Infinity;
                    const o = owner[k];
                    if (o && !own.has(o)) return Infinity;
                    const t2 = terrain(G.x0 + i + 0.5, G.y0 + j + 0.5);
                    // (a boat keeps off the beach, out in open water, where the sea is deep enough)
                    let c = water ? (t2 === 'water' ? 1 + (m.depth ? Math.max(0, 3.5 - m.depth(G.x0 + i + 0.5, G.y0 + j + 0.5)) * 0.5 : 0) : 6) : t2 === 'land' ? 1 : 25;
                    // (through a place's own edge: its walls, or a harbour's water)
                    if (o) c += m.places[o - 1].harbour ? 0.3 : 4;
                    return c;
                };
                const path = astar(G, cost, cellOf(s[0], s[1]), cellOf(t[0], t[1]));
                const pts = path ? chaikin(corners(path), 3) : [s, t];
                pts[0] = s.slice(); pts[pts.length - 1] = t.slice();
                // Does it cross the corridors of the place it leaves (or reaches) on its way out of (into) it?
                const crosses = (cells, who) => {
                    for (const p of cells) {
                        const c = cellOf(p[0], p[1]), k = c[1] * W + c[0];
                        if (owner[k] !== who && corr[k] !== who) return false;
                        if (corr[k] === who && !lane.has(k)) return true;
                    }
                    return false;
                };
                const grid = path || [];
                return { pts: pts, crossS: crosses(grid, A.idx + 1), crossE: crosses(grid.slice().reverse(), B.idx + 1) };
            };
            const goal = B.vessel ? B.vessel.stern : [B.ends.entry.cx, B.ends.entry.cy];
            const inLane = B.vessel ? [] : [Object.assign({ door: B.spot.door }, B.ends.entry)];
            const start = A.vessel ? A.vessel.bow : [A.ends.exit.cx, A.ends.exit.cy];
            const r = { from: A.id, to: B.id, by: l.by, kind: l.by, steps: !!l.steps || l.by === 'stairs' };
            const way = run(start, goal, (A.vessel ? [] : [Object.assign({ door: A.spot.door }, A.ends.exit)]).concat(inLane));
            r.pts = way.pts; r.crossA = way.crossS; r.crossB = way.crossE;
            if (A.vessel) { r.alt = r.pts; r.altCrossB = r.crossB; }
            else { const out = nearestOut(A, goal), alt = run(out.p, goal, inLane); r.alt = alt.pts; r.altCrossB = alt.crossE; }
            r.ptsT = steady(r.pts.map(p => terrain(p[0], p[1])));
            r.altT = steady(r.alt.map(p => terrain(p[0], p[1])));
            m.routes.push(r);
        }
    }
    /** What a way crosses, point by point, without flickering along a shore: a run of under 4 points joins the one before. */
    function steady(T) {
        const out = T.slice();
        for (let i = 1; i < out.length;) {
            let j = i;
            while (j < out.length && T[j] === T[i]) j++;
            if (j - i < 4 && T[i] !== out[i - 1]) for (let k = i; k < j; k++) out[k] = out[i - 1];
            i = j;
        }
        return out;
    }
    /** The point just outside a place's footprint nearest a target, and the way out from it. */
    function nearestOut(P, t) {
        const poly = P.vessel ? P.vessel.outline : P.hull;
        let best = null;
        for (let i = 0; i < poly.length; i++) {
            const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
            const u = clamp(((t[0] - a[0]) * dx + (t[1] - a[1]) * dy) / L2, 0, 1), p = [a[0] + dx * u, a[1] + dy * u];
            const d = Math.hypot(t[0] - p[0], t[1] - p[1]);
            if (!best || d < best.d) best = { d: d, p: p };
        }
        const c = P.mid, dx = best.p[0] - c[0], dy = best.p[1] - c[1], L = Math.hypot(dx, dy) || 1;
        return { p: [best.p[0] + dx / L * 1.2, best.p[1] + dy / L * 1.2], d: [dx / L, dy / L] };
    }
    function boundsOf(m) {
        const polys = m.shapes.slice();
        for (const r of m.routes) polys.push(r.pts, r.alt);
        let b = boxOf(polys);
        if (m.extent && isFinite(m.extent[0])) b = [Math.min(b[0], m.extent[0]), Math.min(b[1], m.extent[1]), Math.max(b[2], m.extent[2]), Math.max(b[3], m.extent[3])];
        const pad = m.world.pad == null ? 3 : m.world.pad;
        m.bounds = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad];
    }

    // --- what the journey shows ----------------------------------------------------------------------------------

    /** Cells shown of a place's maze: those walked (Explore). */
    function walkedOf(o, part) {
        const ex = o.explored;
        let v = typeof ex === 'function' ? ex(part.n) : ex && typeof ex === 'object' ? ex[part.n] : null;
        if (typeof v === 'string') v = NMM.Walker && NMM.Walker.unpackCells ? NMM.Walker.unpackCells(part.lv, v) : [];
        const out = new Set();
        for (const k of Array.isArray(v) ? v : []) if (part.keys.has(String(k))) out.add(String(k));
        return out;
    }
    function hashSet(s) { let h = 0; for (const k of s) { for (let i = 0; i < k.length; i++) h = (Math.imul(h, 31) + k.charCodeAt(i)) | 0; h = (h ^ (h >>> 7)) | 0; } return (h >>> 0).toString(36); }
    function stateOf(m, o) {
        const hc = !!o.contrast, follow = !!o.follow, done = typeof o.done === 'function' ? o.done : () => false;
        const cur = m.order.indexOf(o.current);
        const S = { hc: hc, follow: follow, cur: cur, places: [], byId: new Map() };
        const parts = [hc ? 'hc' : 'c', follow ? 'g' : 'e', cur];
        for (const P of m.places) {
            const isDone = !!done(P.id);
            const state = P.idx === cur ? 'current' : isDone ? 'done' : cur >= 0 && P.idx > cur ? 'ahead' : 'plain';
            const shown = P.parts.map(part => (follow ? null : walkedOf(o, part)));
            const last = P.parts.length - 1;
            const exitKnown = follow || isDone || shown[last].has(P.parts[last].exitKey);
            const ps = { P: P, state: state, done: isDone, shown: shown, exitKnown: exitKnown };
            S.places.push(ps); S.byId.set(P.id, ps);
            parts.push(P.id + ':' + state + (isDone ? '+' : '') + (exitKnown ? 'x' : '') + (follow ? '' : shown.map(s => s.size + '.' + hashSet(s)).join('/')));
        }
        // Where you are: the way in of the maze the journey is in (or its way out, walking back in).
        let here = null;
        const L = o.at != null ? m.camp.levels[o.at] : null;
        const P = L ? m.places.find(p => p.id === L.area) : m.places[cur];
        if (P) {
            const second = L ? L.part === 2 : false, back = o.from === 'exit';
            const e = back ? (second ? P.ends.exit : P.ends.mid) : second ? P.ends.midIn : P.ends.entry;
            here = { x: e.cx, y: e.cy, P: P };
        }
        S.here = here;
        S.key = parts.join('|') + '|' + texGen;
        return S;
    }

    // --- painting -------------------------------------------------------------------------------------------------

    function viewOf(m, W, H, dpr) {
        const b = m.bounds, bw = b[2] - b[0], bh = b[3] - b[1];
        const pad = Math.min(W, H) * 0.02;
        const s = Math.min((W - 2 * pad) / bw, (H - 2 * pad) / bh);
        const ox = (W - s * bw) / 2 - b[0] * s, oy = (H - s * bh) / 2 - b[1] * s;
        return { W: W, H: H, dpr: dpr, s: s, ox: ox, oy: oy, X: x => ox + x * s, Y: y => oy + y * s, wx: px => (px - ox) / s, wy: py => (py - oy) / s };
    }
    // Each adventure's haze over what is still ahead, its you-are-here colour, its labels.
    const LOOK = {
        // (haze: a dimming, then a thin mist over it: the place's colours flattened, its look still there)
        islands: { haze: ['rgba(0,12,24,0.18)', 'rgba(200,220,234,0.22)'], marker: '#e0262b', ring: '#ffd84a', label: 'rgba(255,248,226,0.95)', ink: '#3a240c', region: 'rgba(255,252,236,0.9)' },
        stars: { haze: ['rgba(4,6,24,0.3)', 'rgba(150,165,210,0.16)'], marker: '#ff4fa8', ring: '#ffd84a', label: 'rgba(10,26,52,0.9)', ink: '#c8f4ff', region: 'rgba(200,236,255,0.85)' },
        plan: { haze: ['rgba(4,8,28,0.24)', 'rgba(160,178,220,0.18)'], marker: '#ff8a1f', ring: '#ffd84a', label: 'rgba(16,24,56,0.9)', ink: '#eef3ff', region: 'rgba(230,236,255,0.85)' }
    };
    const HC = { bg: '#000000', line: '#ffffff', ring: '#ffe600' };

    /** The picture of the world at this size and progress, kept (the next draw only adds the markers). */
    const bases = [];
    function baseOf(m, W, H, dpr, S) {
        const k = m.tid + '|' + W + 'x' + H + '|' + S.key;
        const hit = bases.find(b => b.k === k);
        if (hit) { hit.cached = true; return hit; }
        const c = canvasOf(W, H), g = c && c.getContext('2d');
        if (!g) return null;
        const v = viewOf(m, W, H, dpr), trace = { places: {} };
        (STYLES[m.style] || STYLES.islands).paint(g, m, v, S);
        paintRoutes(g, m, v, S, false, trace);
        for (const ps of S.places) paintPlace(g, m, ps, v, S, trace);
        paintRoutes(g, m, v, S, true);
        paintHaze(g, m, v, S);
        const labels = paintLabels(g, m, v, S);
        const base = { k: k, canvas: c, view: v, trace: trace, labels: labels, cached: false };
        bases.unshift(base);
        if (bases.length > 3) bases.length = 3;
        return base;
    }

    // Pirate ------------------------------------------------------------------------------------------------------
    function paintIslands(g, m, v, S) {
        const W = v.W, H = v.H, s = v.s, G = m.G, F = m.F;
        if (S.hc) {
            g.fillStyle = HC.bg; g.fillRect(0, 0, W, H);
            outlineField(g, G, F, 0.9, v, HC.line, Math.max(2, s * 0.4));
            for (const P of m.places) if (P.vessel) strokePolys(g, [P.vessel.outline], v, HC.line, Math.max(2, s * 0.4));
            return;
        }
        // The open sea: the game's own water, deepened, with light catching the waves.
        useTex(g, 'pirate/floor-shallows', s * 12, '#2f86b0'); g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(12,58,118,0.6)'; g.fillRect(0, 0, W, H);
        const sea = g.createLinearGradient(0, 0, 0, H);
        sea.addColorStop(0, 'rgba(120,200,235,0.14)'); sea.addColorStop(1, 'rgba(0,16,50,0.2)');
        g.fillStyle = sea; g.fillRect(0, 0, W, H);
        // The shallows round each island: clear water over sand, lighter toward the shore.
        for (const [lev, a] of [[8, 0.2], [5.5, 0.28], [3.4, 0.4]]) {
            g.globalAlpha = a; useTex(g, 'pirate/floor-shallows', s * 8, '#58b8b0');
            fillField(g, G, F, lev, v);
        }
        g.globalAlpha = 1;
        // Waves out at sea (never on the shallows).
        const r = U().rng('nmm-worldmap-waves-' + m.tid);
        g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = Math.max(1, s * 0.2);
        g.beginPath();
        for (let i = 0; i < 220; i++) {
            const x = v.wx(r() * W), y = v.wy(r() * H), w = 1 + r() * 1.4;
            if (fieldAt(G, F, x, y) < 9 || m.places.some(P => inPoly(P.vessel ? P.vessel.outline : P.hull, x, y))) continue;
            g.moveTo(v.X(x - w), v.Y(y)); g.quadraticCurveTo(v.X(x - w / 2), v.Y(y - w * 0.35), v.X(x), v.Y(y)); g.quadraticCurveTo(v.X(x + w / 2), v.Y(y - w * 0.35), v.X(x + w), v.Y(y));
        }
        g.stroke();
        // Surf on the beach, the beach, then the land.
        fillField(g, G, F, 2.1, v, 'rgba(255,255,255,0.5)');
        useTex(g, 'pirate/floor-sand', s * 5, '#e6aa5d'); fillField(g, G, F, 1.7, v);
        fillField(g, G, F, 0.35, v, 'rgba(120,80,30,0.2)');
        for (const L of m.lands) {
            const ground = L.reg.ground || 'pirate/floor-leaves';
            useTex(g, ground, s * 6, meanOf(ground)); fillField(g, G, L.D, L.lift, v);
            if (L.reg.tint) fillField(g, G, L.D, L.lift, v, L.reg.tint);
        }
        dressIslands(g, m, v);
        for (const P of m.places) if (P.vessel) paintShip(g, m, P, v);
    }
    /** Roofs in Harbour Island's town, palms on Jungle Island: never on a place, a way or the beach. */
    function dressIslands(g, m, v) {
        const s = v.s;
        for (const L of m.lands) {
            const reg = L.reg, dress = reg.dress;
            if (!dress) continue;
            const r = U().rng('nmm-worldmap-dress-' + m.tid + '-' + reg.id), G = m.G;
            const n = reg.dressN || 60, spots = [], gap = dress === 'houses' ? 2.4 : 3;
            for (let i = 0; i < n * 10 && spots.length < n; i++) {
                const x = G.x0 + r() * G.w, y = G.y0 + r() * G.h;
                if (fieldAt(G, L.D, x, y) > L.lift - 1.2 || fieldAt(G, m.F, x, y) > -1.2) continue;
                if (m.places.some(P => inPoly(P.vessel ? P.vessel.outline : P.hull, x, y) || near(P.hull, x, y, 1.6))) continue;
                if (m.routes && m.routes.some(rt => rt.pts.concat(rt.alt).some(p => Math.hypot(p[0] - x, p[1] - y) < 2.4))) continue;
                if (spots.some(p => Math.hypot(p[0] - x, p[1] - y) < gap)) continue;
                spots.push([x, y, r()]);
            }
            spots.sort((a, b) => a[1] - b[1]);
            for (const [x, y, k] of spots) {
                const X = v.X(x), Y = v.Y(y);
                if (dress === 'palms') {
                    const R = s * (1.2 + k * 0.6);
                    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(X + R * 0.35, Y + R * 0.4, R * 0.85, 0, TAU); g.fill();
                    for (let f = 0; f < 7; f++) {
                        const a = f / 7 * TAU + k * 3;
                        g.fillStyle = f % 2 ? '#4f9a32' : '#2f7a26';
                        g.beginPath(); g.moveTo(X, Y);
                        g.quadraticCurveTo(X + Math.cos(a - 0.4) * R * 0.75, Y + Math.sin(a - 0.4) * R * 0.75, X + Math.cos(a) * R, Y + Math.sin(a) * R);
                        g.quadraticCurveTo(X + Math.cos(a + 0.4) * R * 0.75, Y + Math.sin(a + 0.4) * R * 0.75, X, Y); g.fill();
                    }
                    g.fillStyle = '#7a5a2c'; g.beginPath(); g.arc(X, Y, R * 0.16, 0, TAU); g.fill();
                } else if (dress === 'houses') {
                    const w = s * (1.6 + k * 1.1), h = s * (1.3 + (1 - k) * 0.7), roof = ['#a2523a', '#8a5a3a', '#b0664a', '#7a4636'][Math.floor(k * 4)];
                    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(X - w / 2 + s * 0.35, Y - h / 2 + s * 0.35, w, h);
                    g.fillStyle = roof; g.fillRect(X - w / 2, Y - h / 2, w, h);
                    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(X - w / 2, Y - h / 2, w, h / 2);
                    g.fillStyle = 'rgba(40,16,8,0.45)'; g.fillRect(X - w / 2, Y - Math.max(0.5, s * 0.08), w, Math.max(1, s * 0.16));
                }
            }
        }
    }
    function paintShip(g, m, P, v) {
        const V = P.vessel, s = v.s;
        // her wake spreading behind her, her shadow on the water, the hull, the deck inside her rails
        const hb = V.beam / 2, t = V.tail;
        g.lineCap = 'round';
        for (const side of [-1, 1]) {
            g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = Math.max(1.5, s * 0.4);
            linePath(g, [V.at([t + 3, side * hb * 0.6]), V.at([t - 7, side * (hb * 0.6 + 3.5)])], v); g.stroke();
        }
        g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = Math.max(3, s * 2.4);
        linePath(g, [V.at([t + 1, 0]), V.at([t - 6, 0])], v); g.stroke();
        fillPolys(g, [shift(V.outline, 0.8, 1)], v, 'rgba(0,16,40,0.4)');
        strokePolys(g, [V.outline], v, 'rgba(255,255,255,0.45)', Math.max(2, s * 1.2));
        fillPolys(g, [V.outline], v, meanOf('pirate/mat-beam'));
        useTex(g, 'pirate/mat-deckboards', s * 4, meanOf('pirate/mat-deckboards')); fillPolys(g, [V.deck], v);
        strokePolys(g, [V.deck], v, 'rgba(70,30,10,0.9)', Math.max(1.5, s * 0.45));
        // the bowsprit, out past the bow
        const d = V.dir, b = V.bow;
        g.strokeStyle = '#5b2710'; g.lineWidth = Math.max(2, s * 0.5);
        g.beginPath(); g.moveTo(v.X(b[0] - d[0] * 6), v.Y(b[1] - d[1] * 6)); g.lineTo(v.X(b[0] - d[0] * 1.5), v.Y(b[1] - d[1] * 1.5)); g.stroke();
    }

    // Space -------------------------------------------------------------------------------------------------------
    function paintStars(g, m, v, S) {
        const W = v.W, H = v.H, s = v.s;
        if (S.hc) {
            g.fillStyle = HC.bg; g.fillRect(0, 0, W, H);
            for (const b of m.bodies) strokePolys(g, [b.outline], v, HC.line, Math.max(2, s * 0.45));
            for (const P of m.places) if (P.vessel) {
                strokePolys(g, [P.vessel.outline], v, HC.line, Math.max(2, s * 0.4));
                g.strokeStyle = HC.line; g.lineWidth = Math.max(2, s * 0.35);
                for (const w of P.vessel.wings) g.strokeRect(v.X(w[0]), v.Y(w[1]), (w[2] - w[0]) * s, (w[3] - w[1]) * s);
            }
            return;
        }
        const sky = g.createLinearGradient(0, 0, W, H);
        sky.addColorStop(0, '#0b1030'); sky.addColorStop(0.55, '#070a20'); sky.addColorStop(1, '#130a2c');
        g.fillStyle = sky; g.fillRect(0, 0, W, H);
        const r = U().rng('nmm-worldmap-stars-' + m.tid);
        for (let i = 0; i < 4; i++) {
            const x = r() * W, y = r() * H, R = Math.min(W, H) * (0.35 + r() * 0.4);
            const neb = g.createRadialGradient(x, y, 0, x, y, R);
            neb.addColorStop(0, ['rgba(120,80,200,0.16)', 'rgba(60,120,220,0.14)', 'rgba(200,90,180,0.12)'][i % 3]); neb.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = neb; g.fillRect(x - R, y - R, R * 2, R * 2);
        }
        for (let i = 0; i < 320; i++) {
            const x = r() * W, y = r() * H, a = 0.3 + r() * 0.7, R = Math.max(0.6, Math.min(W, H) * (0.0012 + r() * 0.0022));
            g.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')';
            g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
        }
        for (const b of m.bodies) paintBody(g, m, b, v);
        for (const P of m.places) if (P.vessel) paintStation(g, m, P, v);
    }
    /** A planet (its surface, the ground round its places, its air, lit from the top left) or the asteroid. */
    function paintBody(g, m, b, v) {
        const s = v.s, reg = b.reg, X = v.X(b.x), Y = v.Y(b.y), R = b.r * s;
        if (!b.rocky) {
            const glow = g.createRadialGradient(X, Y, R * 0.94, X, Y, R * 1.12);
            glow.addColorStop(0, reg.air || 'rgba(120,190,255,0.55)'); glow.addColorStop(1, 'rgba(120,190,255,0)');
            g.fillStyle = glow; g.beginPath(); g.arc(X, Y, R * 1.12, 0, TAU); g.fill();
        }
        if (reg.surface) useTex(g, reg.surface, s * 8, reg.color || '#4a6a9a');
        else g.fillStyle = reg.color || '#2f6fc0';
        fillPolys(g, [b.outline], v);
        if (reg.tint) fillPolys(g, [b.outline], v, reg.tint);
        // Land round each place on it (Earth: the desert round the launch base, the lawns round home), a rough coast.
        if (reg.lands) {
            const G = gridOver([b.x - b.r, b.y - b.r, b.x + b.r, b.y + b.r], 1);
            for (const P of b.members) {
                const look = reg.lands[P.id];
                if (!look) continue;
                const D = landField(G, [convexHull(P.hull)], (reg.seed || 3) + P.idx * 5, reg.wander || 0, (reg.shore || 5) - 1.2);
                for (let j = 0; j < G.h; j++) for (let i = 0; i < G.w; i++) if (Math.hypot(G.x0 + i - b.x, G.y0 + j - b.y) > b.r - 1) D[j * G.w + i] = 1e6;
                useTex(g, look, s * 6, meanOf(look)); fillField(g, G, D, reg.shore || 5, v);
            }
        }
        if (b.rocky || reg.craters) {
            const r = U().rng('nmm-worldmap-craters-' + reg.id);
            for (let i = 0; i < (reg.craters || 30); i++) {
                const a = r() * TAU, d = Math.sqrt(r()) * b.r * 0.9, x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d, cr = 0.8 + r() * 2.6;
                if (b.members.some(P => inPoly(P.hull, x, y) || near(P.hull, x, y, cr + 0.6))) continue;
                g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(v.X(x), v.Y(y), cr * s, 0, TAU); g.fill();
                g.fillStyle = 'rgba(255,255,255,0.13)'; g.beginPath(); g.arc(v.X(x - cr * 0.2), v.Y(y - cr * 0.2), cr * s * 0.72, 0, TAU); g.fill();
            }
        }
        const shade = g.createRadialGradient(X - R * 0.45, Y - R * 0.45, R * 0.1, X, Y, R * 1.02);
        shade.addColorStop(0, 'rgba(255,255,255,0.12)'); shade.addColorStop(0.62, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,24,0.5)');
        fillPolys(g, [b.outline], v, shade);
    }
    function paintStation(g, m, P, v) {
        const V = P.vessel, s = v.s, B = V.box;
        for (const w of V.wings) {
            const x0 = v.X(w[0]), y0 = v.Y(w[1]), ww = (w[2] - w[0]) * s, hh = (w[3] - w[1]) * s;
            // the truss to the hull, the panel's shadow, the blue cells in their frame
            g.fillStyle = '#9aa6b4';
            if (V.wide) { const cx = x0 + ww / 2, a = Math.min(y0 + hh, v.Y(B[3])), b = Math.max(y0, v.Y(B[1])); g.fillRect(cx - s * 0.35, Math.min(a, b), s * 0.7, Math.abs(b - a)); }
            else { const cy = y0 + hh / 2, a = Math.min(x0 + ww, v.X(B[2])), b = Math.max(x0, v.X(B[0])); g.fillRect(Math.min(a, b), cy - s * 0.35, Math.abs(b - a), s * 0.7); }
            g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(x0 + s * 0.6, y0 + s * 0.6, ww, hh);
            g.fillStyle = '#1d3f8a'; g.fillRect(x0, y0, ww, hh);
            g.fillStyle = 'rgba(150,200,255,0.4)';
            const step = Math.max(3, s * 2.2);
            for (let x = x0 + step; x < x0 + ww - 1; x += step) g.fillRect(x, y0, Math.max(1, s * 0.15), hh);
            for (let y = y0 + step; y < y0 + hh - 1; y += step) g.fillRect(x0, y, ww, Math.max(1, s * 0.15));
            g.strokeStyle = '#d0d8e4'; g.lineWidth = Math.max(1, s * 0.25); g.strokeRect(x0, y0, ww, hh);
        }
        fillPolys(g, [shift(V.outline, 0.7, 0.7)], v, 'rgba(0,0,0,0.45)');
        useTex(g, 'space/mat-metal', s * 4, '#b2afae'); fillPolys(g, [V.outline], v);
        strokePolys(g, [V.outline], v, '#eef3fa', Math.max(1.5, s * 0.35));
    }

    // Castle ------------------------------------------------------------------------------------------------------
    function paintCastle(g, m, v, S) {
        const W = v.W, H = v.H, s = v.s, G = m.G, F = m.F, wall = m.wall;
        if (S.hc) {
            g.fillStyle = HC.bg; g.fillRect(0, 0, W, H);
            outlineField(g, G, F, wall + 1.2, v, HC.line, Math.max(2, s * 0.5));
            outlineField(g, G, F, wall, v, HC.line, Math.max(1.5, s * 0.3));
            for (const bl of m.blocks) if (bl.outline) strokePolys(g, [bl.outline], v, HC.line, Math.max(2, s * 0.4));
            return;
        }
        // The grounds by moonlight: grass, the moat, the curtain wall, the grass and gravel inside it.
        useTex(g, 'castle/floor-grass', s * 7, '#335a14'); g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(16,24,64,0.42)'; g.fillRect(0, 0, W, H);
        useTex(g, 'castle/floor-moat', s * 7, '#374e2d'); fillField(g, G, F, wall + 4.6, v);
        fillField(g, G, F, wall + 4.6, v, 'rgba(18,40,96,0.42)');
        fillField(g, G, F, wall + 2.1, v, 'rgba(0,0,0,0.4)');
        useTex(g, 'castle/mat-stone', s * 3, '#a08c7b'); fillField(g, G, F, wall + 1.5, v);
        fillField(g, G, F, wall + 1.5, v, 'rgba(10,16,48,0.25)');
        fillField(g, G, F, wall + 0.9, v, 'rgba(255,255,255,0.12)');
        useTex(g, 'castle/floor-grass', s * 6, '#335a14'); fillField(g, G, F, wall, v);
        fillField(g, G, F, wall, v, 'rgba(16,24,64,0.32)');
        useTex(g, 'castle/mat-gravel', s * 4, '#bda390'); fillField(g, G, F, 1.6, v);
        fillField(g, G, F, 1.6, v, 'rgba(16,24,64,0.34)');
        for (const bl of m.blocks) {
            if (!bl.outline) continue;
            const kind = bl.reg.kind;
            const mat = kind === 'tower' ? 'castle/mat-towerstone' : kind === 'below' ? 'castle/mat-dungeonstone' : 'castle/mat-stone';
            fillPolys(g, [shift(bl.outline, 0.7, 0.9)], v, 'rgba(0,0,0,0.45)');
            useTex(g, mat, s * 3, meanOf(mat)); fillPolys(g, [bl.outline], v);
            fillPolys(g, [bl.outline], v, kind === 'below' ? 'rgba(6,8,20,0.5)' : 'rgba(10,16,48,0.2)');
            strokePolys(g, [bl.outline], v, kind === 'below' ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.4)', Math.max(1, s * 0.3));
        }
    }

    // A place -----------------------------------------------------------------------------------------------------
    function paintPlace(g, m, ps, v, S, trace) {
        const P = ps.P, s = v.s, hc = S.hc, T = trace.places[P.id] = { state: ps.state, drawn: true, cells: {} };
        const indoor = !P.outdoor, massTex = P.tex.mass;
        const shownCell = (i, k) => !ps.shown[i] || ps.shown[i].has(k);
        // The footprint: the wall mass seen from above, in the place's own wall look (a harbour's: its warehouses, on
        // piles in the water), its shadow to the bottom right; a building's walls edged, rock and jungle left ragged.
        if (hc) {
            fillPolys(g, P.hulls, v, '#000000');
            g.setLineDash(ps.state === 'ahead' ? [s * 1.2, s * 1] : []);
            strokePolys(g, P.hulls, v, HC.line, Math.max(1.5, s * 0.3));
            g.setLineDash([]);
        } else {
            const built = P.spot.shape === 'block' || (P.vessel && P.vessel.kind === 'station');
            if (!P.vessel || P.vessel.kind !== 'ship') fillPolys(g, P.hulls.map(h => shift(h, 0.55, 0.7)), v, P.harbour ? 'rgba(0,20,40,0.45)' : 'rgba(0,0,0,0.38)');
            useTex(g, massTex, Math.max(10, s * 4), meanOf(massTex)); fillPolys(g, P.hulls, v);
            if (P.spot.tint) fillPolys(g, P.hulls, v, P.spot.tint);
            else if (indoor) fillPolys(g, P.hulls, v, 'rgba(0,0,0,0.12)');
            if (P.harbour) strokePolys(g, P.hulls, v, '#3a2614', Math.max(1.5, s * 0.45));
            else {
                // its rim lit from the top left and shaded to the bottom right: a block standing up off the ground
                const b = boxOf(P.hulls), rim = g.createLinearGradient(v.X(b[0]), v.Y(b[1]), v.X(b[2]), v.Y(b[3]));
                rim.addColorStop(0, 'rgba(255,246,220,0.5)'); rim.addColorStop(0.45, 'rgba(255,246,220,0)');
                rim.addColorStop(0.55, 'rgba(0,0,0,0)'); rim.addColorStop(1, 'rgba(0,0,0,0.5)');
                strokePolys(g, P.hulls, v, rim, Math.max(1.5, s * (built ? 0.45 : 0.7)));
                strokePolys(g, P.hulls, v, built ? 'rgba(20,12,6,0.55)' : 'rgba(0,0,0,0.25)', Math.max(1, s * 0.18));
            }
        }
        // The ground beside the paths (a lawn, a clearing; a harbour's sheds), where a cell beside it is shown.
        if (P.wground.length && !hc) {
            const open = [], mass = [];
            for (const gc of P.wground) {
                if (!gc.adj.some(a => shownCell(a[0], a[1]))) continue;
                (gc.v === 'open' ? open : mass).push(gc);
            }
            if (P.harbour) {
                // (beside a pier walked: the harbour's water under it, the sheds along it)
                if (open.length) {
                    useTex(g, 'pirate/floor-shallows', s * 6, '#58a0a8');
                    g.beginPath();
                    for (const c of open) g.rect(v.X(c.x), v.Y(c.y), s, s);
                    g.fill();
                    g.fillStyle = 'rgba(14,70,120,0.4)'; g.fill();
                }
                paintSheds(g, mass, v);
            } else if (open.length) {
                const gt = P.tex.ground;
                useTex(g, gt, s * 3, meanOf(gt));
                g.beginPath();
                for (const c of open) g.rect(v.X(c.x), v.Y(c.y), s, s);
                g.fill();
                // (open ground lies below the walls round it: their shadow along its top and left edges)
                const isOpen = new Set(open.map(c => key(c.x, c.y)));
                g.fillStyle = 'rgba(0,0,0,0.25)';
                g.beginPath();
                for (const c of open) {
                    if (!isOpen.has(key(c.x, c.y - 1))) g.rect(v.X(c.x), v.Y(c.y), s, s * 0.25);
                    if (!isOpen.has(key(c.x - 1, c.y))) g.rect(v.X(c.x), v.Y(c.y), s * 0.25, s);
                }
                g.fill();
            }
        }
        // The walkways: each corridor in its own floor, the squares in the place's paving (a pier's edge round them).
        const byTex = new Map();
        P.parts.forEach((part, i) => {
            const cells = new Set();
            for (const q of part.wrects) {
                if (!shownCell(i, q.own)) continue;
                cells.add(q.own);
                const t = q.tex || P.tex.floor;
                if (!byTex.has(t)) byTex.set(t, []);
                byTex.get(t).push(q.r);
            }
            T.cells[part.n] = Array.from(cells);
        });
        if (P.harbour && !hc) {
            g.fillStyle = 'rgba(40,26,14,0.85)';
            g.beginPath();
            const e = 0.14;
            for (const rects of byTex.values()) for (const r of rects) g.rect(v.X(r[0] - e), v.Y(r[1] - e), (r[2] - r[0] + 2 * e) * s, (r[3] - r[1] + 2 * e) * s);
            g.fill();
        }
        const thin = s * 0.6 < 6;
        for (const [t, rects] of byTex) {
            if (hc) g.fillStyle = HC.line;
            else if (thin) g.fillStyle = meanOf(t, '#9a8a70');
            else useTex(g, t, s * 1.2, meanOf(t, '#9a8a70'));
            g.beginPath();
            for (const r of rects) g.rect(v.X(r[0]), v.Y(r[1]), (r[2] - r[0]) * s, (r[3] - r[1]) * s);
            g.fill();
            if (!hc && indoor) { g.fillStyle = 'rgba(255,236,190,0.1)'; g.fill(); }
        }
        // The walls' shadows across the walkways (the light from the top left).
        if (!hc && s >= 2.5) {
            const sh = Math.max(0.14, 0.8 / s) * s;
            g.fillStyle = indoor ? 'rgba(0,0,0,0.42)' : 'rgba(0,0,0,0.3)';
            g.beginPath();
            P.parts.forEach((part, i) => {
                for (const f of part.shade) {
                    if (!shownCell(i, f.own)) continue;
                    if (f.s === 0) g.rect(v.X(f.a), v.Y(f.at), (f.b - f.a) * s, sh);
                    else g.rect(v.X(f.at), v.Y(f.a), sh, (f.b - f.a) * s);
                }
            });
            g.fill();
        }
    }
    /** A harbour's sheds from above: a roof on each, its ridge along it. */
    function paintSheds(g, cells, v) {
        if (!cells.length) return;
        const s = v.s;
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath();
        for (const c of cells) g.rect(v.X(c.x + 0.2), v.Y(c.y + 0.25), s * 0.92, s * 0.92);
        g.fill();
        useTex(g, 'pirate/mat-warehouse', s * 2, meanOf('pirate/mat-warehouse')); g.beginPath();
        for (const c of cells) g.rect(v.X(c.x + 0.04), v.Y(c.y + 0.04), s * 0.92, s * 0.92);
        g.fill();
        g.fillStyle = 'rgba(150,70,50,0.55)'; g.fill();
        g.fillStyle = 'rgba(40,16,8,0.5)'; g.beginPath();
        for (const c of cells) g.rect(v.X(c.x + 0.04), v.Y(c.y + 0.45), s * 0.92, Math.max(1, s * 0.1));
        g.fill();
    }

    // Routes ------------------------------------------------------------------------------------------------------
    /** Under the places: each way whole; over them: only its ends inside the places it joins. */
    function paintRoutes(g, m, v, S, over, trace) {
        for (const r of m.routes) {
            const A = S.byId.get(r.from), B = S.byId.get(r.to);
            if (!A || !B) continue;
            const real = A.exitKnown, pts = real ? r.pts : r.alt, T = real ? r.ptsT : r.altT;
            if (trace) (trace.ways = trace.ways || []).push({ from: r.from, to: r.to, real: real });
            const ahead = B.state === 'ahead';
            if (!over) { strokeRoute(g, r, pts, T, v, S, ahead, false); continue; }
            if (r.kind === 'portal') {
                // (no trail across the places: the portal itself where you step in, once found, and where it sets you down)
                if (real) portalRing(g, pts[0], v, S, ahead);
                portalRing(g, pts[pts.length - 1], v, S, ahead);
                continue;
            }
            // (the stretch inside the place it leaves, from its way out, and inside the one it reaches, to its way in)
            const inside = (P, p) => !P.vessel && inPoly(P.hull, p[0], p[1]);
            let a = 0;
            while (real && a < pts.length && inside(A.P, pts[a])) a++;
            let b = pts.length;
            while (b > 0 && inside(B.P, pts[b - 1])) b--;
            // (a way out or in deep among the corridors: a door mark there, no line across the maze)
            if (a > 0) { if (r.crossA) doorMark(g, r, pts[0], v, S, ahead); else strokeRoute(g, r, pts.slice(0, a + 1), T.slice(0, a + 1), v, S, ahead, true); }
            if (b < pts.length) { if (real ? r.crossB : r.altCrossB) doorMark(g, r, pts[pts.length - 1], v, S, ahead); else strokeRoute(g, r, pts.slice(Math.max(0, b - 1)), T.slice(Math.max(0, b - 1)), v, S, ahead, true); }
        }
    }
    /** Where a way comes up into a place (stairs: a flight of steps; a door: a doorway), drawn at that spot. */
    function doorMark(g, r, p, v, S, ahead) {
        const x = v.X(p[0]), y = v.Y(p[1]), R = Math.max(4, v.s * 1.1);
        g.globalAlpha = ahead && !S.hc ? 0.6 : 1;
        g.fillStyle = S.hc ? '#000000' : 'rgba(30,18,8,0.85)'; g.fillRect(x - R, y - R, R * 2, R * 2);
        g.fillStyle = S.hc ? HC.line : r.kind === 'secret' ? '#e2cea0' : '#d8c4a0';
        if (r.steps) { for (let i = 0; i < 3; i++) g.fillRect(x - R * 0.7, y - R * 0.75 + i * R * 0.56, R * 1.4, R * 0.32); }
        else g.fillRect(x - R * 0.45, y - R * 0.7, R * 0.9, R * 1.4);
        g.globalAlpha = 1;
    }
    function portalRing(g, p, v, S, ahead) {
        const x = v.X(p[0]), y = v.Y(p[1]), R = Math.max(4, v.s * 1.6);
        g.globalAlpha = ahead && !S.hc ? 0.6 : 1;
        if (!S.hc) { g.fillStyle = 'rgba(255,138,224,0.35)'; g.beginPath(); g.arc(x, y, R * 1.6, 0, TAU); g.fill(); }
        g.fillStyle = S.hc ? '#000000' : '#2a0d3a'; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
        g.strokeStyle = S.hc ? HC.line : '#ff8ae0'; g.lineWidth = Math.max(1.5, R * 0.3);
        g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke();
        if (!S.hc) { g.fillStyle = '#9ff8ff'; g.beginPath(); g.arc(x, y, R * 0.35, 0, TAU); g.fill(); }
        g.globalAlpha = 1;
    }
    function strokeRoute(g, r, pts, T, v, S, ahead, stub) {
        if (pts.length < 2) return;
        const s = v.s, kind = r.kind;
        g.lineCap = 'round'; g.lineJoin = 'round';
        if (S.hc) {
            g.strokeStyle = HC.line; g.lineWidth = Math.max(2, s * 0.45);
            g.setLineDash(ahead ? [s * 1.4, s * 1.1] : []);
            linePath(g, pts, v); g.stroke(); g.setLineDash([]);
            return;
        }
        // runs by what they cross: water (a wake), land (a path), space (a flight)
        const runs = [];
        let cur = null;
        pts.forEach((p, i) => {
            const t = kind === 'fly' || kind === 'portal' ? kind : (kind === 'sail' || kind === 'row') && T[i] === 'water' ? 'wake' : 'path';
            if (!cur || cur.w !== t) { const prev = cur ? cur.pts[cur.pts.length - 1] : null; cur = { w: t, pts: prev ? [prev, p] : [p] }; runs.push(cur); }
            else cur.pts.push(p);
        });
        g.globalAlpha = ahead ? 0.55 : 1;
        for (const run of runs) {
            if (run.pts.length < 2) continue;
            if (run.w === 'wake') {
                g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = Math.max(3, s * (kind === 'row' ? 1 : 1.8));
                linePath(g, run.pts, v); g.stroke();
                g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = Math.max(1.5, s * 0.32);
                g.setLineDash([s * 1.3, s * 1.1]); linePath(g, run.pts, v); g.stroke(); g.setLineDash([]);
            } else if (run.w === 'path') {
                const paved = kind === 'door' || kind === 'stairs';
                g.strokeStyle = 'rgba(40,24,10,0.6)'; g.lineWidth = Math.max(3, s * 1.3);
                linePath(g, run.pts, v); g.stroke();
                g.strokeStyle = kind === 'secret' ? 'rgba(226,206,160,0.95)' : paved ? '#c9b89a' : '#ddb97c'; g.lineWidth = Math.max(2, s * 0.8);
                if (kind === 'secret') g.setLineDash([s * 0.9, s * 0.8]);
                linePath(g, run.pts, v); g.stroke(); g.setLineDash([]);
                if (r.steps && !stub) {
                    // steps: rungs across the way
                    g.strokeStyle = 'rgba(50,30,12,0.85)'; g.lineWidth = Math.max(1, s * 0.22);
                    g.beginPath();
                    let acc = 0;
                    for (let i = 1; i < run.pts.length; i++) {
                        const a = run.pts[i - 1], b = run.pts[i], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
                        acc += L;
                        if (acc < 0.9) continue;
                        acc = 0;
                        const nx = -dy / L * 0.65, ny = dx / L * 0.65;
                        g.moveTo(v.X(b[0] + nx), v.Y(b[1] + ny)); g.lineTo(v.X(b[0] - nx), v.Y(b[1] - ny));
                    }
                    g.stroke();
                }
            } else {
                // a flight: a soft glowing trail and dots along it (the portal in its own magic colours)
                const portal = run.w === 'portal';
                g.strokeStyle = portal ? 'rgba(120,255,230,0.22)' : 'rgba(255,224,138,0.2)'; g.lineWidth = Math.max(5, s * 2.2);
                linePath(g, run.pts, v); g.stroke();
                g.strokeStyle = portal ? '#ff8ae0' : '#ffe08a'; g.lineWidth = Math.max(2, s * 0.5);
                g.setLineDash([s * 0.6, s * 1.2]); linePath(g, run.pts, v); g.stroke(); g.setLineDash([]);
            }
        }
        g.globalAlpha = 1;
    }

    // Haze over the places still ahead ---------------------------------------------------------------------------------
    function paintHaze(g, m, v, S) {
        if (S.hc) return;
        const L = LOOK[m.style] || LOOK.islands;
        for (const ps of S.places) {
            if (ps.state !== 'ahead') continue;
            const P = ps.P;
            for (const h of L.haze) fillPolys(g, [P.vessel ? P.vessel.outline : P.hull], v, h);
        }
    }

    // Names -------------------------------------------------------------------------------------------------------
    function paintLabels(g, m, v, S) {
        const L = LOOK[m.style] || LOOK.islands, out = [];
        const font = clamp(Math.min(v.W * 0.018, v.H * 0.044), 12 * v.dpr, 21 * v.dpr);
        g.textAlign = 'center'; g.textBaseline = 'middle';
        const boxes = [];
        const free = (x, y, w, h) => x - w / 2 >= 2 && x + w / 2 <= v.W - 2 && y - h / 2 >= 2 && y + h / 2 <= v.H - 2 &&
            !boxes.some(b => Math.abs(b[0] - x) < (b[2] + w) / 2 + 3 && Math.abs(b[1] - y) < (b[3] + h) / 2 + 2);
        g.font = '700 ' + font.toFixed(1) + 'px "Baloo 2", "Segoe UI", sans-serif';
        for (const ps of S.places) {
            const P = ps.P, tw = g.measureText(P.name).width + font * (ps.done ? 2 : 1), th = font * 1.4;
            const bx = P.vessel ? boxOf([P.vessel.outline]) : P.box;
            const cx = v.X((bx[0] + bx[2]) / 2), cy = v.Y((bx[1] + bx[3]) / 2), top = v.Y(bx[1]), bot = v.Y(bx[3]), left = v.X(bx[0]), right = v.X(bx[2]);
            const pref = P.spot.labelAt || 'below';
            const tries = { below: [cx, bot + th * 0.65], above: [cx, top - th * 0.65], right: [right + tw / 2 + 4, cy], left: [left - tw / 2 - 4, cy], in: [cx, bot - th * 0.8] };
            let at = null;
            for (const o of [pref, 'below', 'above', 'right', 'left', 'in']) if (free(tries[o][0], tries[o][1], tw, th)) { at = tries[o]; break; }
            if (!at) at = [clamp(tries[pref][0], tw / 2 + 2, v.W - tw / 2 - 2), clamp(tries[pref][1], th / 2 + 2, v.H - th / 2 - 2)];
            boxes.push([at[0], at[1], tw, th]);
            out.push({ id: P.id, x: at[0], y: at[1], w: tw, h: th });
            const cur = ps.state === 'current', ahead = ps.state === 'ahead';
            g.globalAlpha = ahead && !S.hc ? 0.8 : 1;
            g.fillStyle = S.hc ? '#000000' : cur ? 'rgba(255,232,140,0.97)' : L.label;
            g.beginPath();
            if (g.roundRect) g.roundRect(at[0] - tw / 2, at[1] - th / 2, tw, th, th * 0.3); else g.rect(at[0] - tw / 2, at[1] - th / 2, tw, th);
            g.fill();
            if (S.hc || cur) { g.strokeStyle = S.hc ? (cur ? HC.ring : HC.line) : '#a07808'; g.lineWidth = Math.max(1.5, font * (S.hc && cur ? 0.16 : 0.1)); g.stroke(); }
            let tx = at[0];
            if (ps.done) {
                const r = th * 0.3, x = at[0] - tw / 2 + font * 0.5 + r, y = at[1];
                g.fillStyle = S.hc ? '#ffffff' : '#2e9e5b'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
                g.strokeStyle = S.hc ? '#000000' : '#ffffff'; g.lineWidth = Math.max(1.5, r * 0.32);
                g.beginPath(); g.moveTo(x - r * 0.5, y); g.lineTo(x - r * 0.12, y + r * 0.42); g.lineTo(x + r * 0.55, y - r * 0.45); g.stroke();
                tx += font * 0.5;
            }
            g.fillStyle = S.hc ? '#ffffff' : cur ? '#3a240c' : L.ink;
            g.fillText(P.name, tx, at[1] + font * 0.04);
            g.globalAlpha = 1;
        }
        // The lands round them: islands, planets (plain lettering on a dark band).
        const small = font * 0.8;
        g.font = 'italic 700 ' + small.toFixed(1) + 'px "Baloo 2", "Segoe UI", sans-serif';
        for (const reg of m.world.regions || []) {
            // (an island named for its place, as Jungle Island is, carries the name once: on the place)
            if (!reg.name || reg.label === false || m.places.some(P => P.name === reg.name)) continue;
            const where = regionSpot(m, reg);
            if (!where) continue;
            const tw = g.measureText(reg.name).width + small * 0.8, th = small * 1.25, x = v.X(where[0]), y = v.Y(where[1]);
            if (!free(x, y, tw, th)) continue;
            boxes.push([x, y, tw, th]);
            out.push({ id: reg.id, x: x, y: y, w: tw, h: th, region: true });
            g.fillStyle = S.hc ? '#000000' : 'rgba(0,0,0,0.45)';
            g.fillRect(x - tw / 2, y - th / 2, tw, th);
            g.fillStyle = S.hc ? '#ffffff' : L.region;
            g.fillText(reg.name, x, y + small * 0.04);
        }
        return out;
    }
    /** Where a region's name goes: its `label` [x, y] in the world, else above its places. */
    function regionSpot(m, reg) {
        if (Array.isArray(reg.label)) return reg.label;
        const mem = m.places.filter(P => P.spot.region === reg.id);
        if (!mem.length) return null;
        const b = boxOf(mem.map(P => P.hull));
        return [(b[0] + b[2]) / 2, b[1] - 3];
    }

    // The markers: drawn every time, over the kept picture --------------------------------------------------------------
    function paintMarkers(g, m, v, S, trace) {
        const L = LOOK[m.style] || LOOK.islands, s = v.s;
        const cur = S.places.find(p => p.state === 'current');
        if (cur) {
            const P = cur.P, ring = [P.ring];
            g.lineJoin = 'round';
            strokePolys(g, ring, v, S.hc ? 'rgba(255,230,0,0.4)' : 'rgba(255,216,74,0.4)', Math.max(7, s * 2.4));
            strokePolys(g, ring, v, S.hc ? HC.ring : L.ring, Math.max(3, s * 0.7));
            trace.ring = P.id;
        }
        if (S.here) {
            const x = v.X(S.here.x), y = v.Y(S.here.y), r = Math.max(5 * v.dpr, Math.min(v.W, v.H) * 0.014);
            g.fillStyle = S.hc ? 'rgba(255,230,0,0.4)' : 'rgba(255,255,255,0.55)';
            g.beginPath(); g.arc(x, y, r * 2.1, 0, TAU); g.fill();
            g.fillStyle = S.hc ? '#000000' : '#ffffff';
            g.beginPath(); g.arc(x, y, r * 1.35, 0, TAU); g.fill();
            g.fillStyle = S.hc ? HC.ring : L.marker;
            g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
            trace.here = { x: S.here.x, y: S.here.y, area: S.here.P.id };
        }
    }

    // --- drawing -------------------------------------------------------------------------------------------------

    const SKY = { islands: '#2c6f9c', stars: '#070b1e', plan: '#1f2c20' };
    let waiting = null;
    function draw(canvas, tid, o) {
        o = o || {};
        const camp = NMM.Campaigns && NMM.Campaigns[tid];
        if (!canvas || !camp || !camp.world) return;
        lastDraw = () => draw(canvas, tid, o);
        const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
        const W = Math.max(1, Math.round((canvas.clientWidth || 0) * dpr)), H = Math.max(1, Math.round((canvas.clientHeight || 0) * dpr));
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
        const g = canvas.getContext && canvas.getContext('2d');
        // (a hidden canvas, or a page not laid out yet: nothing to see)
        if (!g || W < 24 || H < 24) return;
        let m = null;
        try { m = model(tid, o.sync ? null : 40); }
        catch (e) { if (o.trace) o.trace.error = String(e && e.stack || e); if (o.sync) throw e; }
        if (!m) {
            // Still working the world out: its sea or sky now, the rest a moment later (a step at a time).
            g.fillStyle = o.contrast ? '#000000' : SKY[camp.world.style] || '#203040'; g.fillRect(0, 0, W, H);
            if (!waiting && typeof setTimeout !== 'undefined') {
                waiting = setTimeout(function next() {
                    waiting = null;
                    let ready = null;
                    try { ready = model(tid, 40); } catch (e) { return; }
                    if (ready) { if (lastDraw) lastDraw(); } else waiting = setTimeout(next, 30);
                }, 30);
            }
            return;
        }
        const St = stateOf(m, o);
        const base = baseOf(m, W, H, dpr, St);
        if (!base) return;
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        g.drawImage(base.canvas, 0, 0);
        const trace = o.trace || {};
        paintMarkers(g, m, base.view, St, trace);
        if (o.trace) {
            Object.assign(o.trace, {
                cached: !!base.cached, places: base.trace.places, contrast: St.hc, follow: St.follow,
                current: m.order[St.cur] || null, done: St.places.filter(p => p.done).map(p => p.P.id), ahead: St.places.filter(p => p.state === 'ahead').map(p => p.P.id),
                labels: base.labels, view: base.view, order: m.order.slice(), routes: m.routes.length, ways: base.trace.ways || []
            });
        }
    }

    /** Work an adventure's world out now (tests and tools; the game does it a step at a time as the map is drawn). */
    function prepare(tid) { return model(tid, null); }

    return { draw: draw, prepare: prepare };
})();
