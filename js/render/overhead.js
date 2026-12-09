/**
 * NARBE A Maze In Stories - the map of a maze (Preview the map, Peek Map), on a 2D canvas.
 *
 * The map is the maze's real floor plan: the same per-cell shapes js/render/kit.js builds the 3D walls from (2.4 m
 * corridors, squares at the forks, alcoves where the travel scenes stand), so every corridor, fork and dead end on
 * the map is where it is in the world. Each corridor is tinted by its floor (planks, water, stone...), the travel
 * scenes, landmarks, the characters at dead ends, the treasure chest and the way out are drawn with their own
 * pictures, and the start and the destination are labelled ("From the landing jetty", "To your ship").
 *
 * Showing the map never means drawing the solved route by itself. The way is drawn
 * only when asked for: the narrated tour in Preview (route: true, revealed up to junction `upTo`), or Show the Way in
 * Peek (`way`: the cells from where you are to the exit). A place's second maze shows its first one faded beside it
 * (`sibling`), joined at the archway, so the map also shows where you have been in that place.
 *
 * Each adventure's map has its own look, in its theme:
 *   Pirate  a painted parchment treasure map; the way as red dashes; a big red X
 *   Space   a holographic star chart; glowing paths; the way as gold dashes; a star at the exit
 *   Castle  a castle plan on blueprint paper; the way as yellow dashes
 * Simple High Contrast: black, white paths, a thick yellow way, no paper, no pictures.
 *
 * Explore pieces the map together as you walk (it shows only where you have been, and no direction line: only the map
 * and where you are on it): `explored` draws only the cells walked, with their walls, and a short fading stub where a way
 * from them has not been taken; a landmark once you have stood at its fork, a dead end's character once you have
 * reached it, the travel scenes you walked past, the way in, and the way out once you have been there. The whole map
 * fits the part explored. `ink` draws the newest part in: a sweep along the way it was walked (js/main.js says when).
 * Guided and Preview the Map draw the whole maze, as before.
 *
 * draw(canvas, level, theme, {
 *   marker:   {x, y, yaw} | null     you-are-here / the tour's walker (cell units)
 *   turn:     {junction, turn}       a big arrow showing one turn (the tour), or
 *             {junction: {x, y, heading}, dir}   the way on from a stop (Show the Way)
 *   route:    true                   draw the way the tour teaches (level.route), up to junction `upTo`
 *   upTo:     n                      (with route) only up to route junction n; -1 none
 *   way:      [{x, y}...]            draw this way (Show the Way: from where you are to the exit)
 *   sibling:  level                  the place's other maze, drawn faded (already explored)
 *   treasureTaken: bool              the chest has been found (it is not drawn again)
 *   view:     {cx, cy, span}         look at a part of the map (cells across); none = the whole maze
 *   explored: ["x,y"...]             Explore: draw only these cells (the cells walked) and what is in them
 *   siblingExplored: ["x,y"...]      Explore: of the sibling, only these (its own cells; none: none of it)
 *   ink:      {cells: ["x,y"...], t} the newest explored cells, in the order walked, drawn in t (0-1) of the way
 *   contrast: bool
 * })
 */

window.NMM = window.NMM || {};

NMM.Overhead = (function () {
    'use strict';

    const G = () => NMM.Generator;
    const images = new Map();
    let redraw = null;

    /** An image that redraws the last map when it arrives. */
    function img(src) {
        if (images.has(src)) return images.get(src);
        const im = new Image();
        im.onload = function () { if (redraw) redraw(); };
        im.src = src;
        images.set(src, im);
        return im;
    }
    const ready = im => im && im.complete && im.naturalWidth > 0;
    const hasArt = id => !!(NMM.ArtIndex && NMM.ArtIndex.art[id]);
    const hasTex = id => !!(NMM.ArtIndex && NMM.ArtIndex.tex.indexOf(id) >= 0);

    // Each floor's tint on the map (by its sound group): water blue, wood brown, stone grey...
    const GROUP_TINT = { wood: '#9a6a34', stone: '#8c8c90', crunchy: '#d8bc84', soft: '#6f9a4a', water: '#2f8ac8', metal: '#7a8ca8' };

    function palette(theme, contrast) {
        if (contrast) return { style: 'contrast', bg: '#000000', path: '#ffffff', edge: '#ffffff', route: '#ffe600', glow: 'rgba(255,230,0,0.5)', text: '#ffffff', label: '#000000', marker: '#00e5ff', ink: '#000000', tint: 0 };
        const m = theme.map || {};
        const glow = { parchment: 'rgba(255,120,60,0.45)', starchart: 'rgba(255,216,74,0.5)', blueprint: 'rgba(255,224,102,0.45)' }[m.style] || 'rgba(255,200,80,0.4)';
        return {
            style: m.style || 'parchment', bg: m.style === 'starchart' ? '#0b1730' : m.style === 'blueprint' ? '#284a7a' : '#efdcae',
            path: m.path || '#c99f63', edge: m.edge || '#6b4a24', route: m.route || '#c4281c', glow: glow, text: m.ink || '#3a240c',
            label: m.label || 'rgba(250,240,210,0.92)', marker: m.marker || '#1f5fd1', ink: '#ffffff',
            tint: m.style === 'starchart' ? 0.28 : m.style === 'blueprint' ? 0.32 : 0.38
        };
    }

    const key = (x, y) => x + ',' + y;

    /**
     * The floor plan of a level in cell units: rects of walkway (from the kit's own shapes where the place has a
     * maze kit, else a path strip through each cell), each with the cell it belongs to (`k`) and the cell you walk to
     * see it (`own`: a travel scene's alcove is seen from the corridor beside it). `inset`: how far a corridor's walls
     * stand in from the cell's edge.
     */
    const plans = new WeakMap();
    function planOf(level, theme) {
        if (plans.has(level)) return plans.get(level);
        const area = theme.areas[level.area], look = area && area.look;
        const out = [];
        if (NMM.Kit && look && look.kit) {
            const kit = Object.assign({ depth: 0.8, square: 0.25, alcove: 0.55 }, look.kit);
            for (const [k, c] of NMM.Kit.cellsOf(level, kit)) {
                const own = c.sight && c.sight.hx != null ? key(c.sight.hx, c.sight.hy) : k;
                for (const r of NMM.Kit.shapeOf(c, kit.depth).rects) out.push({ k: k, own: own, c: c, r: [r[0] / 4, r[1] / 4, r[2] / 4, r[3] / 4] });
            }
            plans.set(level, { rects: out, kit: kit, inset: kit.depth / 4 });
        } else {
            const w = 0.28;
            for (const c of level.cells) {
                const k = c.x + ',' + c.y, cx = c.x + 0.5, cy = c.y + 0.5;
                out.push({ k: k, own: k, c: c, r: [cx - w, cy - w, cx + w, cy + w] });
                if (c.open[0]) out.push({ k: k, own: k, c: c, r: [cx - w, c.y, cx + w, cy] });
                if (c.open[1]) out.push({ k: k, own: k, c: c, r: [cx, cy - w, c.x + 1, cy + w] });
                if (c.open[2]) out.push({ k: k, own: k, c: c, r: [cx - w, cy, cx + w, c.y + 1] });
                if (c.open[3]) out.push({ k: k, own: k, c: c, r: [c.x, cy - w, cx, cy + w] });
            }
            plans.set(level, { rects: out, kit: null, inset: 0.5 - w });
        }
        return plans.get(level);
    }

    // --- Explore: only where you have been -----------------------------------------------------------------------

    const cellMaps = new WeakMap();
    /** A level's cells by "x,y". */
    function cellMap(level) {
        let m = cellMaps.get(level);
        if (!m) { m = new Map(level.cells.map(c => [key(c.x, c.y), c])); cellMaps.set(level, m); }
        return m;
    }
    /**
     * What of a level Explore draws: E, the cells explored (of this level); R, those drawn whole now; front, the one
     * being drawn in while `ink` sweeps the newest in ({ k, dir: the way the sweep moves through it, band: the part
     * reached }).
     */
    function shownOf(level, explored, ink) {
        const cells = cellMap(level), E = new Set();
        for (const k of explored || []) if (cells.has(k)) E.add(k);
        const R = new Set(E);
        let front = null;
        if (ink && Array.isArray(ink.cells) && ink.t < 1) {
            const F = ink.cells.filter(k => E.has(k)), s = Math.max(0, ink.t || 0) * F.length, i = Math.floor(s);
            F.forEach((k, j) => { if (j >= i) R.delete(k); });
            if (i < F.length) front = frontOf(cells, R, F[i], i ? F[i - 1] : null, s - i);
            if (front && front.whole) { R.add(front.k); front = null; }
        }
        return { cells: cells, E: E, R: R, front: front };
    }
    /** The cell being drawn in, from the side it was walked into from (the cell walked from, else one already drawn);
     *  a cell with nothing drawn next to it shows whole from half way. */
    function frontOf(cells, R, k, prev, f) {
        const c = cells.get(k);
        let from = -1;
        for (let d = 0; d < 4; d++) {
            if (!c.open[d]) continue;
            const nk = key(c.x + G().DX[d], c.y + G().DY[d]);
            if (nk === prev && R.has(nk)) { from = d; break; }
            if (from < 0 && R.has(nk)) from = d;
        }
        if (from < 0) return f >= 0.5 ? { k: k, whole: true } : null;
        const dir = (from + 2) % 4, b = [c.x, c.y, c.x + 1, c.y + 1];
        if (dir === 0) b[1] = c.y + 1 - f; else if (dir === 1) b[2] = c.x + f; else if (dir === 2) b[3] = c.y + f; else b[0] = c.x + 1 - f;
        return { k: k, dir: dir, band: b };
    }
    function cut(r, b) {
        const x0 = Math.max(r[0], b[0]), y0 = Math.max(r[1], b[1]), x1 = Math.min(r[2], b[2]), y1 = Math.min(r[3], b[3]);
        return x1 - x0 > 1e-6 && y1 - y0 > 1e-6 ? [x0, y0, x1, y1] : null;
    }
    // A stub where a way has not been taken: a corridor's width, out from the cell's edge, fading (its first step solid,
    // over the wall line across the opening). Simple High Contrast: solid and shorter.
    const STUB = { len: 0.5, a: [1, 0.7, 0.4, 0.15] }, STUB_HC = { len: 0.32, a: [1, 1] };
    /**
     * Explore's pieces of floor to draw: [{ r (cell units), q (its floor plan rect: its floor's tint), grow ([N, E, S, W]:
     * which sides get a wall), a (how solid) }]: every rect of a cell drawn whole, the part of the cell being drawn in
     * that the sweep has reached (no wall across its front), and the stubs out of the cells drawn whole.
     */
    function piecesOf(pl, s, contrast) {
        const out = [], ALL = [true, true, true, true], f = s.front;
        for (const q of pl.rects) {
            if (s.R.has(q.own)) { out.push({ r: q.r, q: q, grow: ALL, a: 1 }); continue; }
            if (!f || q.own !== f.k || q.c.sight) continue;
            const r = cut(q.r, f.band);
            if (!r) continue;
            const grow = ALL.slice();
            if (Math.abs([r[1], r[2], r[3], r[0]][f.dir] - [f.band[1], f.band[2], f.band[3], f.band[0]][f.dir]) < 1e-6) grow[f.dir] = false;
            out.push({ r: r, q: q, grow: grow, a: 1 });
        }
        const st = contrast ? STUB_HC : STUB, step = st.len / st.a.length, w = pl.inset;
        for (const k of s.R) {
            const c = s.cells.get(k);
            for (let d = 0; d < 4; d++) {
                if (!c.open[d]) continue;
                const nk = key(c.x + G().DX[d], c.y + G().DY[d]);
                if (!s.cells.has(nk) || s.R.has(nk)) continue;
                const grow = d % 2 ? [true, false, true, false] : [false, true, false, true];
                st.a.forEach((a, i) => {
                    const a0 = i * step, a1 = (i + 1) * step;
                    const r = d === 0 ? [c.x + w, c.y - a1, c.x + 1 - w, c.y - a0] : d === 1 ? [c.x + 1 + a0, c.y + w, c.x + 1 + a1, c.y + 1 - w]
                        : d === 2 ? [c.x + w, c.y + 1 + a0, c.x + 1 - w, c.y + 1 + a1] : [c.x - a1, c.y + w, c.x - a0, c.y + 1 - w];
                    out.push({ r: r, q: null, grow: grow, a: a });
                });
            }
        }
        return out;
    }

    /** Where a fork's landmark stands, in cell units (the same spot the 3D maze puts it). */
    function landmarkAt(j, plan) {
        if (plan.kit && NMM.Kit) { const s = NMM.Kit.landmarkSpot(j, plan.kit.square); return { x: s.x / 4, y: s.z / 4 }; }
        return NMM.Decorator.landmarkSpot(j, NMM.Decorator.OUTSIDE);
    }

    function draw(canvas, level, theme, o) {
        o = o || {};
        redraw = () => draw(canvas, level, theme, o);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(1, Math.round(canvas.clientWidth * dpr)), H = Math.max(1, Math.round(canvas.clientHeight * dpr));
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
        const g = canvas.getContext('2d');
        if (!g) return;
        const P = palette(theme, !!o.contrast);
        const plan = planOf(level, theme);

        // Paper.
        g.fillStyle = P.bg;
        g.fillRect(0, 0, W, H);
        const paperId = theme.id + '/map';
        if (!o.contrast && hasTex(paperId)) { const p = img('assets/tex/' + paperId + '.jpg'); if (ready(p)) g.drawImage(p, 0, 0, W, H); }

        // The place's other maze (in this maze's frame).
        const sib = o.sibling && o.sibling.origin && level.origin ? { level: o.sibling, dx: o.sibling.origin.x - level.origin.x, dy: o.sibling.origin.y - level.origin.y } : null;
        // Explore: only where you have been (in the other maze too: siblingExplored, else none of it).
        const seen = o.explored ? shownOf(level, o.explored, o.ink) : null;
        const sibSeen = seen && sib ? shownOf(sib.level, o.siblingExplored, null) : null;
        /** Cell (x, y) is drawn (Explore: walked; drawn in by now). */
        const has = (x, y) => !seen || seen.R.has(key(x, y));

        // The view: the whole maze (and its sibling), or a window that follows the tour. Explore: the part of this maze
        // explored (with half a cell round it for the stubs; the other maze shows where it falls in that).
        let bx0 = 0, by0 = 0, bx1 = level.width, by1 = level.height;
        if (seen && seen.E.size) {
            bx0 = by0 = Infinity; bx1 = by1 = -Infinity;
            for (const k of seen.E) { const c = seen.cells.get(k); bx0 = Math.min(bx0, c.x - 0.5); by0 = Math.min(by0, c.y - 0.5); bx1 = Math.max(bx1, c.x + 1.5); by1 = Math.max(by1, c.y + 1.5); }
        } else if (sib && !seen) {
            for (const c of sib.level.cells) { bx0 = Math.min(bx0, c.x + sib.dx); by0 = Math.min(by0, c.y + sib.dy); bx1 = Math.max(bx1, c.x + sib.dx + 1); by1 = Math.max(by1, c.y + sib.dy + 1); }
        }
        const pad = Math.min(W, H) * 0.1;
        let cs, ox, oy;
        if (o.view) {
            cs = Math.min((W - 2 * pad) / o.view.span, (H - 2 * pad) / (o.view.span * H / W));
            cs = Math.min(cs, 120 * dpr);
            ox = W / 2 - o.view.cx * cs; oy = H / 2 - o.view.cy * cs;
        } else {
            const bw = bx1 - bx0, bh = by1 - by0;
            cs = Math.min((W - 2 * pad) / bw, (H - 2 * pad) / bh, 110 * dpr);
            ox = (W - cs * bw) / 2 - bx0 * cs; oy = (H - cs * bh) / 2 - by0 * cs;
        }
        const X = x => ox + x * cs, Y = y => oy + y * cs;
        g.save();
        g.beginPath(); g.rect(pad * 0.4, pad * 0.4, W - pad * 0.8, H - pad * 0.8); g.clip();

        // Floor plan: walls (an edge round every walkway), the walkways, each corridor tinted by its floor.
        const edgeW = P.style === 'starchart' ? cs * 0.11 : Math.max(2, cs * 0.07);
        const fillPlan = (pl, dx, dy, fill, grow) => {
            g.fillStyle = fill;
            for (const q of pl.rects) g.fillRect(X(q.r[0] + dx) - grow, Y(q.r[1] + dy) - grow, (q.r[2] - q.r[0]) * cs + grow * 2, (q.r[3] - q.r[1]) * cs + grow * 2);
        };
        const paint = (pl, lv, dx, dy) => {
            if (P.style === 'starchart') { fillPlan(pl, dx, dy, 'rgba(127,216,255,0.6)', edgeW); fillPlan(pl, dx, dy, '#2f6fa8', 0); }
            else if (P.style === 'blueprint') { fillPlan(pl, dx, dy, '#e8f0ff', edgeW); fillPlan(pl, dx, dy, P.path, 0); }
            else { fillPlan(pl, dx, dy, P.edge, edgeW); fillPlan(pl, dx, dy, P.path, 0); }
            if (P.tint) {
                const surf = NMM.Decorator.surfaceMap(lv);
                g.globalAlpha = P.tint;
                for (const q of pl.rects) {
                    const sid = surf.get(q.k), s = sid && theme.surfaces[sid], col = s && GROUP_TINT[s.group];
                    if (!col || q.c.square) continue;
                    g.fillStyle = col;
                    g.fillRect(X(q.r[0] + dx), Y(q.r[1] + dy), (q.r[2] - q.r[0]) * cs, (q.r[3] - q.r[1]) * cs);
                }
                g.globalAlpha = 1;
            }
        };
        // Explore: the cells walked with their walls, the one being drawn in as far as the sweep has reached, and short
        // fading stubs where a way has not been taken.
        const paintSeen = (pl, lv, dx, dy, s, base) => {
            const pieces = piecesOf(pl, s, !!o.contrast);
            const box = (p, w) => {
                const n = p.grow[0] ? w : 0, e = p.grow[1] ? w : 0, so = p.grow[2] ? w : 0, we = p.grow[3] ? w : 0;
                g.fillRect(X(p.r[0] + dx) - we, Y(p.r[1] + dy) - n, (p.r[2] - p.r[0]) * cs + we + e, (p.r[3] - p.r[1]) * cs + n + so);
            };
            g.fillStyle = P.style === 'starchart' ? 'rgba(127,216,255,0.6)' : P.style === 'blueprint' ? '#e8f0ff' : P.edge;
            for (const p of pieces) { g.globalAlpha = base * p.a; box(p, edgeW); }
            g.fillStyle = P.style === 'starchart' ? '#2f6fa8' : P.path;
            for (const p of pieces) { g.globalAlpha = base * p.a; box(p, 0); }
            if (P.tint) {
                const surf = NMM.Decorator.surfaceMap(lv);
                for (const p of pieces) {
                    const sid = p.q && surf.get(p.q.k), sf = sid && theme.surfaces[sid], col = sf && GROUP_TINT[sf.group];
                    if (!col || p.q.c.square) continue;
                    g.globalAlpha = base * P.tint * p.a;
                    g.fillStyle = col;
                    box(p, 0);
                }
            }
            g.globalAlpha = 1;
        };
        if (seen) {
            if (sibSeen && sibSeen.E.size) paintSeen(planOf(sib.level, theme), sib.level, sib.dx, sib.dy, sibSeen, 0.4);
            paintSeen(plan, level, 0, 0, seen, 1);
        } else {
            if (sib) { g.globalAlpha = 0.4; paint(planOf(sib.level, theme), sib.level, sib.dx, sib.dy); g.globalAlpha = 1; }
            paint(plan, level, 0, 0);
        }

        // The way (only when asked for).
        let wayPts = null;
        if (o.route) {
            const upTo = o.upTo == null ? Infinity : o.upTo;
            const lastIdx = upTo < 0 ? 0 : upTo >= level.junctions.length ? level.route.length - 1 : level.junctions[upTo].routeIndex;
            if (lastIdx > 0) wayPts = NMM.Walker.smoothPath(level.route.slice(0, lastIdx + 1));
        } else if (o.way && o.way.length > 1) wayPts = NMM.Walker.smoothPath(o.way);
        if (wayPts) {
            g.lineJoin = 'round'; g.lineCap = 'round';
            g.strokeStyle = P.glow; g.lineWidth = cs * 0.34; g.setLineDash([]);
            stroke(g, wayPts, X, Y);
            g.strokeStyle = P.route; g.lineWidth = Math.max(3, cs * 0.12); g.setLineDash(o.contrast ? [] : [cs * 0.22, cs * 0.16]);
            stroke(g, wayPts, X, Y);
            g.setLineDash([]);
        }

        // Pictures: travel scenes, who waits at each dead end, the treasure chest, the way out (Explore: the scenes you
        // walked past, the dead ends you reached).
        const pic = (id, x, y, size) => {
            if (o.contrast || !hasArt(id)) return false;
            const im = img('assets/art/' + id + '.' + ((NMM.ArtIndex && NMM.ArtIndex.ext) || 'png'));
            if (!ready(im)) return true;
            const s = NMM.ArtIndex.art[id], k = size / Math.max(s[0], s[1]);
            g.drawImage(im, x - s[0] * k / 2, y - s[1] * k / 2, s[0] * k, s[1] * k);
            return true;
        };
        for (const s of level.sights || []) {
            if (seen && !has(s.hx, s.hy)) continue;
            if (!pic(theme.id + '/sight-' + s.id, X(s.x + 0.5), Y(s.y + 0.5), cs * 0.9)) {
                g.fillStyle = P.edge; g.beginPath(); g.arc(X(s.x + 0.5), Y(s.y + 0.5), cs * 0.12, 0, Math.PI * 2); g.fill();
            }
        }
        for (const e of level.ends || []) {
            if (!has(e.x, e.y)) continue;
            const ex2 = X(e.x + 0.5 + G().DX[e.dir] * 0.18), ey2 = Y(e.y + 0.5 + G().DY[e.dir] * 0.18);
            if (e.kind === 'treasure') {
                if (o.treasureTaken) continue;
                if (!pic(theme.id + '/chest', ex2, ey2, cs * 0.8)) star(g, ex2, ey2, cs * 0.32, '#e0a400', P.edge);
            } else if (e.gag) {
                if (!pic(theme.id + '/gag-' + e.gag, ex2, ey2, cs * 0.62)) { g.fillStyle = P.edge; g.beginPath(); g.arc(ex2, ey2, cs * 0.1, 0, Math.PI * 2); g.fill(); }
            }
        }

        // Names scale with the map; on a whole big maze (small cells) only the start and the way out are named.
        const font = Math.max(10 * dpr, Math.min(cs * 0.3, 22 * dpr)), named = cs >= 30 * dpr;
        g.font = 'bold ' + font + 'px "Baloo 2", "Segoe UI", sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        const tag = (text, x, y) => {
            const tw = g.measureText(text).width + font * 0.6;
            g.fillStyle = P.label; roundRect(g, x - tw / 2, y - font * 0.62, tw, font * 1.24, font * 0.4); g.fill();
            g.fillStyle = P.text; g.fillText(text, x, y + font * 0.04);
        };

        // The start (the way you came in) and the way out (Explore: once you have been there).
        const s0 = level.start, back = (s0.heading + 2) % 4, ex = level.exit, exD = level.exitDir != null ? level.exitDir : 0;
        const atStart = has(s0.x, s0.y), atExit = has(ex.x, ex.y);
        if (atStart) {
            g.fillStyle = P.route; g.strokeStyle = P.ink; g.lineWidth = Math.max(2, cs * 0.05);
            g.beginPath(); g.arc(X(s0.x + 0.5), Y(s0.y + 0.5), cs * 0.2, 0, Math.PI * 2); g.fill(); g.stroke();
        }
        const exArch = level.exitInfo && level.exitInfo.arch;
        if (atExit) {
            if (exArch) arch(g, X(ex.x + 0.5 + G().DX[exD] * 0.32), Y(ex.y + 0.5 + G().DY[exD] * 0.32), cs * 0.36, P);
            else if (P.style === 'parchment' || P.style === 'contrast') drawX(g, X(ex.x + 0.5), Y(ex.y + 0.5), cs * 0.32, P.route, Math.max(4, cs * 0.13));
            else star(g, X(ex.x + 0.5), Y(ex.y + 0.5), cs * 0.36, P.route, P.ink);
            if (!exArch) pic(theme.id + '/exit-' + level.area, X(ex.x + 0.5 + G().DX[exD] * 0.55), Y(ex.y + 0.5 + G().DY[exD] * 0.55), cs * 1.1);
        }
        const name = (info, fallback) => (info && info.name && info.name !== 'the way in' ? info.name : fallback);
        if (atStart) tag('From ' + name(level.startInfo, 'the start'), X(s0.x + 0.5 + G().DX[back] * 0.95), Y(s0.y + 0.5 + G().DY[back] * 0.95));
        if (atExit) tag('To ' + name(level.exitInfo, 'the way out'), X(ex.x + 0.5 + G().DX[exD] * (exArch ? 1.0 : 1.35)), Y(ex.y + 0.5 + G().DY[exD] * (exArch ? 1.0 : 1.35)));

        // Landmarks: their picture, and their name (Explore: once you have stood at their fork).
        for (const j of level.forks || []) {
            if (!j.landmark || !has(j.x, j.y)) continue;
            const p = landmarkAt(j, plan), px = X(p.x), py = Y(p.y);
            // (`art`: a landmark shown with another picture, as the jingle with the heap of gold)
            const lmd = theme.landmarks && theme.landmarks[j.landmark];
            if (!pic(theme.id + '/' + ((lmd && lmd.art) || 'lm-' + j.landmark), px, py - cs * 0.1, cs * 0.85)) {
                g.fillStyle = '#ffd84a'; g.strokeStyle = P.edge; g.lineWidth = Math.max(2, cs * 0.05);
                g.beginPath(); g.arc(px, py, cs * 0.13, 0, Math.PI * 2); g.fill(); g.stroke();
            }
            // The name goes on the far side of the landmark, away from the fork, so it never covers a path.
            const away = p.y >= j.y + 0.5 ? 1 : -1;
            if (named) tag(theme.landmarks[j.landmark].name, px, py + away * cs * 0.6 - (away < 0 ? cs * 0.1 : 0));
        }

        // A turn being told: one elbow arrow from the fork's middle out along the way to go, and the walker
        // waiting just before the fork, so the two never sit on top of each other (the arrows never overlap).
        let marker = o.marker;
        if (o.turn && o.turn.junction) {
            const j = o.turn.junction, e = o.turn.dir != null ? { dir: o.turn.dir } : (j.exits || []).find(x => x.turn === o.turn.turn);
            if (e) {
                turnArrow(g, j, e.dir, X, Y, cs, P);
                if (marker && Math.hypot(marker.x - (j.x + 0.5), marker.y - (j.y + 0.5)) < 0.3) {
                    const h = j.heading;
                    marker = { x: j.x + 0.5 - G().DX[h] * 0.5, y: j.y + 0.5 - G().DY[h] * 0.5, yaw: marker.yaw };
                }
            }
        }
        if (marker) {
            const m = marker, r = cs * 0.24;
            g.save();
            g.translate(X(m.x), Y(m.y));
            // a soft ring so "you are here" stands out on any paper
            g.fillStyle = o.contrast ? 'rgba(0,229,255,0.35)' : 'rgba(255,255,255,0.45)';
            g.beginPath(); g.arc(0, 0, r * 1.9, 0, Math.PI * 2); g.fill();
            g.rotate(m.yaw);
            g.fillStyle = o.contrast ? '#00e5ff' : P.marker; g.strokeStyle = o.contrast ? '#000000' : '#ffffff'; g.lineWidth = Math.max(2, cs * 0.06);
            g.beginPath(); g.moveTo(0, -r * 1.3); g.lineTo(r, r); g.lineTo(0, r * 0.45); g.lineTo(-r, r); g.closePath();
            g.fill(); g.stroke();
            g.restore();
        }
        g.restore();
    }

    /** The turn: a thick elbow from just before the fork's middle, through it, out along the chosen way. */
    function turnArrow(g, j, dir, X, Y, cs, P) {
        const h = j.heading, cx = j.x + 0.5, cy = j.y + 0.5;
        const pts = [[cx - G().DX[h] * 0.12, cy - G().DY[h] * 0.12], [cx, cy], [cx + G().DX[dir] * 0.62, cy + G().DY[dir] * 0.62]];
        const tip = [cx + G().DX[dir] * 0.98, cy + G().DY[dir] * 0.98];
        const draw = (color, w) => {
            g.strokeStyle = color; g.fillStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
            g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.stroke();
            // the head, pointing along the chosen way
            const px = -G().DY[dir], py = G().DX[dir], b = pts[2], s = 0.3 + (w - cs * 0.17) / cs;
            g.beginPath();
            g.moveTo(X(tip[0] + G().DX[dir] * (w - cs * 0.17) / cs), Y(tip[1] + G().DY[dir] * (w - cs * 0.17) / cs));
            g.lineTo(X(b[0] + px * s), Y(b[1] + py * s));
            g.lineTo(X(b[0] - px * s), Y(b[1] - py * s));
            g.closePath(); g.fill();
        };
        draw('#1a1008', cs * 0.17 + Math.max(4, cs * 0.1));   // ink outline
        draw(P.marker, cs * 0.17);
    }

    function stroke(g, pts, X, Y) {
        g.beginPath();
        pts.forEach((p, i) => (i ? g.lineTo(X(p.x), Y(p.y)) : g.moveTo(X(p.x), Y(p.y))));
        g.stroke();
    }
    function roundRect(g, x, y, w, h, r) {
        g.beginPath();
        if (g.roundRect) { g.roundRect(x, y, w, h, r); return; }
        g.rect(x, y, w, h);
    }
    function drawX(g, x, y, r, color, w) {
        g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke();
    }
    function star(g, x, y, r, fill, edge) {
        g.beginPath();
        for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
            g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = edge; g.lineWidth = Math.max(1.5, r * 0.12); g.stroke();
    }
    /** An archway (the way into the place's next part): a round-topped doorway. */
    function arch(g, x, y, r, P) {
        g.beginPath();
        g.moveTo(x - r, y + r); g.lineTo(x - r, y); g.arc(x, y, r, Math.PI, 0); g.lineTo(x + r, y + r); g.closePath();
        g.fillStyle = P.route; g.fill(); g.strokeStyle = P.ink; g.lineWidth = Math.max(2, r * 0.18); g.stroke();
    }

    /**
     * Where a close view should look: the whole maze when it fits comfortably, else a window `span` (13) cells
     * across centred on (x, y), kept inside the maze (the tour follows the walker; Peek zooms in round you).
     */
    function viewFor(level, x, y, canvas, span) {
        span = span || 13;
        if (Math.max(level.width, level.height) <= span + 2) return null;
        const half = span / 2, aspect = canvas && canvas.clientWidth ? canvas.clientHeight / canvas.clientWidth : 0.56;
        const halfY = half * aspect;
        return {
            cx: Math.max(half - 1, Math.min(level.width - half + 1, x)),
            cy: Math.max(halfY - 1, Math.min(level.height - halfY + 1, y)),
            span: span
        };
    }

    return { draw: draw, viewFor: viewFor, planOf: planOf };
})();
