/**
 * NARBE A Maze In Stories - the land round the maze (three.js r155).
 *
 * The land round a maze is never just flat textured ground between the paths and the distant background picture: it
 * is built up with trees, rocks, shrubs, things and animals, so the place feels more immersive. Most of it is built
 * simply in code, so it looks good without blowing up the size of the game.
 *
 * place's own, from its look.kit.land (data/themes/*.js):
 *   near:  { kind: weight } on the open ground right beside the paths, seen over the low walls: low things, and now and
 *          then a thin one (a palm) toward the far side of the cell; never against a wall
 *   band:  { kind: weight } from there out into the haze: thick near the maze and thinning outward, in groves and
 *          clearings (value noise)
 *   far:   { kind: weight } a few big shapes toward the haze (a mesa, a house)
 *   shore: { kind: weight } (an island) along the top of its beach, leaning out over the sand
 *   sea:   { kind: weight } out on the water (the island's sea, the harbour)
 *   hills: { h } low hills toward the haze, so the ground does not end in a flat line (h: how high, metres)
 *   dense, nearChance, seaChance, step: how much (chances per spot, the spacing of the spots in metres); and the
 *   place's own colours and textures (leaf, leaf2, bark, crown, bush, rock, stone, glow ...: PAINT below).
 * Everything is a few simple shapes with the light baked into vertex colours like the kit's (the sky, the ground's light
 * and the sun: no lamp reaches out here), batched into a handful of meshes. The graphics setting (api.density) scales
 * how much stands out there; Simple High Contrast gets none of it. The same place always grows the same land: each
 * spot's numbers come from the place (a campaign place's two mazes agree where they overlap).
 *
 * Never on a path or in a wall (outside every cell of both mazes and their travel scenes); never in a block beside the
 * paths; never in a yard's, a view's or a room's keep, nor tall in the line a yard or a view looks out along; never on
 * the water kept clear at a way in or out, nor tall in the way out ahead of it; never on what is built at a way in or
 * out (the kit's endAreas) or on anything the kit stood (its taken spots); on the island, the landing stays clear and
 * the Sea Sprite stays in view from it, the land's things stand on land and the sea's in the sea. Nothing here moves:
 * what would move in life (a boat, a buoy) is shown at rest, and animals are left to js/render/life.js.
 */
window.NMM = window.NMM || {};

NMM.Land = (function () {
    'use strict';

    const CELL = 4, DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0], TAU = Math.PI * 2;
    const key = (x, y) => x + ',' + y;
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    function hash2(x, y) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
    function seeded(a) {
        return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }
    const seedOf = (i, j, salt) => Math.imul((i | 0) + 7919, 73856093) ^ Math.imul((j | 0) + 104729, 19349663) ^ salt;
    function noise(x, y) {
        const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
        const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
        return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
    }
    /** '#rrggbb' (sRGB) to linear [r, g, b], as the kit bakes its colours. */
    function lin(c) { const n = parseInt(String(c).replace('#', ''), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map(v => Math.pow(v, 2.2)); }
    /** The place's number (js/render/kit.js placeHash): a campaign place's two mazes share it. */
    function placeHash(lv) {
        const id = lv.campaign ? 'place|' + lv.campaign.theme + '|' + (lv.area || '') : String(lv.seed == null ? '' : lv.seed) + '|' + (lv.area || '') + '|' + (lv.difficulty || '');
        let hs = 7;
        for (const ch of id) hs = (Math.imul(hs, 31) + ch.charCodeAt(0)) | 0;
        return hs;
    }
    function exitDirOf(m) {
        if (NMM.Kit && NMM.Kit.exitDir) return NMM.Kit.exitDir(m);
        if (m.exitDir != null) return m.exitDir;
        const ex = m.exit, b = m.route && m.route[m.route.length - 2];
        return b ? [0, 1, 2, 3].find(k => b.x + DX[k] === ex.x && b.y + DY[k] === ex.y) || 0 : 0;
    }

    // --- drawing: batches of triangles with the light baked in -------------------------------------------------------

    function drawer(api) {
        const THREE = api.THREE, batches = new Map();
        let count = 0;
        const light = typeof api.light === 'function' ? api.light
            : (x, y, z, nx, ny, nz, ao) => { const k = (0.72 + 0.28 * ny) * (ao == null ? 1 : ao); return [k, k, k]; };
        function batch(tex, both, glow) {
            const k = (tex || '') + '|' + (both ? 'both' : 'front');
            if (batches.has(k)) return batches.get(k);
            const t = tex && api.tex ? api.tex(tex) : null;
            const o = { color: 0xffffff, vertexColors: true };
            if (t) o.map = t;
            if (both) o.side = THREE.DoubleSide;
            const b = { key: k, tex: !!t, m: new THREE.MeshBasicMaterial(o), p: [], c: [], u: [], i: [] };
            batches.set(k, b);
            return b;
        }
        /**
         * What a surface is made of: spec '#rrggbb' (a plain colour) or { tex, tint, col, tile } (a texture tinted, or
         * its own colour `col` where there is no texture: the tests); o.both: seen from both sides (leaves, a sail);
         * o.glow: it gives light itself (unlit).
         */
        function paint(spec, o) {
            o = o || {};
            const s = typeof spec === 'string' ? { col: spec } : spec || {};
            const b = batch(s.tex || null, !!o.both, !!o.glow);
            return { b: b, col: lin(b.tex ? s.tint || '#ffffff' : s.col || s.tint || '#808080'), tile: s.tile || 2, glow: !!o.glow };
        }
        /** The same paint a shade lighter or darker (k), or tinted (k: [r, g, b]). */
        const shade = (P, k) => ({ b: P.b, col: Array.isArray(k) ? P.col.map((v, i) => v * k[i]) : P.col.map(v => v * k), tile: P.tile, glow: P.glow });
        function vert(P, x, y, z, nx, ny, nz, ao, u, v) {
            const b = P.b, c = P.col;
            if (P.glow) b.c.push(c[0], c[1], c[2]);
            else { const L = light(x, y, z, nx, ny, nz, ao); b.c.push(L[0] * c[0], L[1] * c[1], L[2] * c[2]); }
            b.p.push(x, y, z); b.u.push(u || 0, v || 0);
            return b.p.length / 3 - 1;
        }
        /** A triangle, wound to face (nx, ny, nz) when given. */
        function tri(P, a, b, c, nx, ny, nz) {
            count++;
            if (nx != null) {
                const p = P.b.p;
                const ax = p[3 * b] - p[3 * a], ay = p[3 * b + 1] - p[3 * a + 1], az = p[3 * b + 2] - p[3 * a + 2];
                const bx = p[3 * c] - p[3 * a], by = p[3 * c + 1] - p[3 * a + 1], bz = p[3 * c + 2] - p[3 * a + 2];
                if ((ay * bz - az * by) * nx + (az * bx - ax * bz) * ny + (ax * by - ay * bx) * nz < 0) { P.b.i.push(a, c, b); return; }
            }
            P.b.i.push(a, b, c);
        }
        /** A triangle facing away from the point (ox, oy, oz) (the inside of a ball, a rock). */
        function triOut(P, a, b, c, ox, oy, oz) {
            const p = P.b.p;
            tri(P, a, b, c, (p[3 * a] + p[3 * b] + p[3 * c]) / 3 - ox, (p[3 * a + 1] + p[3 * b + 1] + p[3 * c + 1]) / 3 - oy, (p[3 * a + 2] + p[3 * b + 2] + p[3 * c + 2]) / 3 - oz);
        }
        // (darker at the foot of a thing, as the kit's light is)
        const aoAt = (y, base, h) => 0.66 + 0.34 * sstep(base, base + h, y);

        /** A frustum from a to b (radius ra at a, rb at b; rb 0: a cone), n sides; o.cap closes the top, o.base: the ground. */
        function tube(P, a, b, ra, rb, n, o) {
            o = o || {};
            const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz) || 1e-6;
            const ax = dx / len, ay = dy / len, az = dz / len;
            let ux = az, uz = -ax, ul = Math.hypot(ux, uz);
            if (ul < 1e-4) { ux = 1; uz = 0; ul = 1; }
            ux /= ul; uz /= ul;
            const wx = ay * uz, wy = az * ux - ax * uz, wz = -ay * ux;
            const base = o.base == null ? Math.min(a[1], b[1]) : o.base, aoH = o.aoH || 1.2, rot = o.rot || 0;
            const slope = (ra - rb) / len, tile = P.tile, circ = TAU * Math.max(ra, rb, 0.04);
            const ids = [], rad = [];
            for (let k = 0; k <= n; k++) {
                const t = rot + k / n * TAU, c = Math.cos(t), s = Math.sin(t);
                const rx = ux * c + wx * s, ry = wy * s, rz = uz * c + wz * s;
                let nx = rx + ax * slope, ny = ry + ay * slope, nz = rz + az * slope;
                const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
                const u = k / n * circ / tile;
                const pa = [a[0] + rx * ra, a[1] + ry * ra, a[2] + rz * ra], pb = [b[0] + rx * rb, b[1] + ry * rb, b[2] + rz * rb];
                ids.push(vert(P, pa[0], pa[1], pa[2], nx, ny, nz, o.ao != null ? o.ao : aoAt(pa[1], base, aoH), u, 0),
                    vert(P, pb[0], pb[1], pb[2], nx, ny, nz, o.ao != null ? o.ao : aoAt(pb[1], base, aoH), u, len / tile));
                rad.push([rx, ry, rz]);
            }
            for (let k = 0; k < n; k++) {
                const r0 = rad[k], r1 = rad[k + 1], mx = r0[0] + r1[0], my = r0[1] + r1[1], mz = r0[2] + r1[2];
                tri(P, ids[2 * k], ids[2 * k + 2], ids[2 * k + 1], mx, my, mz);
                if (rb > 0) tri(P, ids[2 * k + 2], ids[2 * k + 3], ids[2 * k + 1], mx, my, mz);
            }
            if (o.cap && rb > 0) {
                const c0 = vert(P, b[0], b[1], b[2], ax, ay, az, 1, 0, 0), ring = [];
                for (let k = 0; k < n; k++) { const r = rad[k]; ring.push(vert(P, b[0] + r[0] * rb, b[1] + r[1] * rb, b[2] + r[2] * rb, ax, ay, az, 1, r[0] * rb / tile, r[2] * rb / tile)); }
                for (let k = 0; k < n; k++) tri(P, c0, ring[k], ring[(k + 1) % n], ax, ay, az);
            }
        }
        /**
         * A lumpy ball (a rock, a bush, a crown): centre, radii; o.seg round, o.ring up, o.from (the sine of its lowest
         * latitude: -1 the whole ball, -0.3 a rock sunk in the ground), o.rough (lumps, from o.R), o.close (its underside
         * closed), o.yaw, o.base (the ground), o.ao (a fixed shade).
         */
        function blob(P, cx, cy, cz, rx, ry, rz, o) {
            const n = o.seg || 7, m = o.ring || 3, R = o.R || seeded(1), rough = o.rough || 0, from = o.from == null ? -1 : o.from;
            const base = o.base == null ? cy - ry : o.base, aoH = o.aoH || Math.max(0.6, ry * 1.4), yaw = o.yaw || 0, tile = P.tile;
            const rows = [], lump = [];
            for (let j = 0; j < m; j++) { const row = []; for (let k = 0; k < n; k++) row.push(1 + rough * (R() - 0.5) * 2); lump.push(row); }
            for (let j = 0; j < m; j++) {
                const sl = from + (1 - from) * j / m, cl = Math.sqrt(Math.max(0, 1 - sl * sl)), row = [];
                for (let k = 0; k <= n; k++) {
                    const f = lump[j][k % n], t = yaw + (k + (j & 1) * 0.5) / n * TAU;
                    const ex = Math.cos(t) * cl, ez = Math.sin(t) * cl;
                    const x = cx + ex * rx * f, y = cy + sl * ry * f, z = cz + ez * rz * f;
                    let nx = ex / rx, ny = sl / ry, nz = ez / rz; const nl = Math.hypot(nx, ny, nz) || 1;
                    row.push(vert(P, x, y, z, nx / nl, ny / nl, nz / nl, o.ao != null ? o.ao : aoAt(y, base, aoH), k / n * TAU * Math.max(rx, rz) / tile, (y - base) / tile));
                }
                rows.push(row);
            }
            const top = vert(P, cx, cy + ry * (1 + rough * (R() - 0.5)), cz, 0, 1, 0, o.ao != null ? o.ao : 1, 0.5, (cy + ry - base) / tile);
            for (let j = 0; j + 1 < m; j++) for (let k = 0; k < n; k++) {
                const a = rows[j][k], b = rows[j][k + 1], c = rows[j + 1][k], d = rows[j + 1][k + 1];
                triOut(P, a, b, c, cx, cy, cz); triOut(P, b, d, c, cx, cy, cz);
            }
            for (let k = 0; k < n; k++) triOut(P, rows[m - 1][k], rows[m - 1][k + 1], top, cx, cy, cz);
            if (o.close) {
                const by = cy + from * ry, bot = vert(P, cx, by + ry * 0.12, cz, 0, -1, 0, o.ao != null ? o.ao * 0.8 : 0.7, 0.5, 0);
                for (let k = 0; k < n; k++) tri(P, rows[0][k], rows[0][k + 1], bot, 0, -1, 0);
            }
        }
        /**
         * A turned shape round an upright axis at (x, z): rows [[y, r], ...] from the bottom up (the last r 0: a point),
         * n sides; o.rough lumps (o.R), o.cap closes a flat top, o.yaw, o.base; o.paints: a paint per band between rows.
         */
        function lathe(P, x, z, rows, n, o) {
            o = o || {};
            const R = o.R || seeded(1), rough = o.rough || 0, yaw = o.yaw || 0, base = o.base == null ? rows[0][0] : o.base, aoH = o.aoH || 1.4;
            const lump = [];
            for (let k = 0; k < n; k++) lump.push(1 + rough * (R() - 0.5) * 2);
            // (each row's own small wobble on top of the shape's lumps; the same all the way round its seam)
            const ph0 = Math.floor(R() * 1e6);
            const fOf = (j, k) => (j === 0 || rows[j][1] === 0 ? 1 : lump[k % n] * (1 + rough * 0.4 * (hash2(j * 31 + (k % n), n + (ph0 & 1023)) - 0.5)));
            const ring = (j, Pj) => {
                const [y, r] = rows[j], out = [];
                const dr = j + 1 < rows.length ? rows[j + 1][1] - rows[Math.max(0, j - 1)][1] : r - rows[j - 1][1];
                const dy = j + 1 < rows.length ? rows[j + 1][0] - rows[Math.max(0, j - 1)][0] : y - rows[j - 1][0];
                for (let k = 0; k <= n; k++) {
                    const t = yaw + k / n * TAU, c = Math.cos(t), s = Math.sin(t), f = fOf(j, k);
                    // (the normal leans up where the shape narrows)
                    let nx = c * dy, ny = -dr, nz = s * dy; const nl = Math.hypot(nx, ny, nz) || 1;
                    out.push(vert(Pj, x + c * r * f, y, z + s * r * f, nx / nl, ny / nl, nz / nl, o.ao != null ? o.ao : aoAt(y, base, aoH), k / n * TAU * Math.max(r, 0.3) / Pj.tile, (y - base) / Pj.tile));
                }
                return out;
            };
            for (let j = 0; j + 1 < rows.length; j++) {
                const Pj = o.paints && o.paints[j] ? o.paints[j] : P;
                const A = ring(j, Pj), Bq = ring(j + 1, Pj);
                // (the band faces out from its run: out and up where it narrows going up, in and up on a crater's inside)
                const dr = rows[j + 1][1] - rows[j][1], dy = rows[j + 1][0] - rows[j][0];
                for (let k = 0; k < n; k++) {
                    const t = yaw + (k + 0.5) / n * TAU, c = Math.cos(t), s = Math.sin(t), nx = c * dy, ny = -dr, nz = s * dy;
                    tri(Pj, A[k], A[k + 1], Bq[k], nx, ny, nz);
                    if (rows[j + 1][1] > 0) tri(Pj, A[k + 1], Bq[k + 1], Bq[k], nx, ny, nz);
                }
            }
            const last = rows[rows.length - 1];
            if (o.cap && last[1] > 0) {
                const Pc = o.capPaint || (o.paints && o.paints[rows.length - 2]) || P, j = rows.length - 1;
                const c0 = vert(Pc, x, last[0] + (o.dome || 0), z, 0, 1, 0, 1, x / Pc.tile, z / Pc.tile), rr = [];
                for (let k = 0; k < n; k++) { const t = yaw + k / n * TAU, f = fOf(j, k); rr.push(vert(Pc, x + Math.cos(t) * last[1] * f, last[0], z + Math.sin(t) * last[1] * f, 0, 1, 0, 1, (x + Math.cos(t) * last[1]) / Pc.tile, (z + Math.sin(t) * last[1]) / Pc.tile)); }
                for (let k = 0; k < n; k++) tri(Pc, c0, rr[k], rr[(k + 1) % n], 0, 1, 0);
            }
        }
        /** A box standing at (x, z) from ya to yb, half sizes hx (along yaw) and hz, turned yaw; o.bottom; o.top false. */
        function box(P, x, z, ya, yb, hx, hz, yaw, o) {
            o = o || {};
            const c = Math.cos(yaw || 0), s = Math.sin(yaw || 0), tile = P.tile, base = o.base == null ? ya : o.base;
            const at = (i, j) => [x + c * hx * i - s * hz * j, z + s * hx * i + c * hz * j];
            for (const [i0, j0, i1, j1, nx, nz] of [[1, -1, 1, 1, c, s], [1, 1, -1, 1, -s, c], [-1, 1, -1, -1, -c, -s], [-1, -1, 1, -1, s, -c]]) {
                const p = at(i0, j0), q = at(i1, j1), w = Math.hypot(q[0] - p[0], q[1] - p[1]) / tile, h = (yb - ya) / tile;
                const a0 = o.ao != null ? o.ao : aoAt(ya, base, 1), a1 = o.ao != null ? o.ao : aoAt(yb, base, 1);
                const v = [vert(P, p[0], ya, p[1], nx, 0, nz, a0, 0, 0), vert(P, q[0], ya, q[1], nx, 0, nz, a0, w, 0), vert(P, q[0], yb, q[1], nx, 0, nz, a1, w, h), vert(P, p[0], yb, p[1], nx, 0, nz, a1, 0, h)];
                tri(P, v[0], v[1], v[2], nx, 0, nz); tri(P, v[0], v[2], v[3], nx, 0, nz);
            }
            const faces = o.top === false ? [] : [[yb, 1]];
            if (o.bottom) faces.push([ya, -1]);
            for (const [y, ny] of faces) {
                const v = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(q => { const p = at(q[0], q[1]); return vert(P, p[0], y, p[1], 0, ny, 0, ny > 0 ? 1 : 0.7, p[0] / tile, p[1] / tile); });
                tri(P, v[0], v[1], v[2], 0, ny, 0); tri(P, v[0], v[2], v[3], 0, ny, 0);
            }
        }
        /** A flat piece through pts (convex, in order round it), lit as facing n (leaves: o.both paints show both sides). */
        function flat(P, pts, n, ao) {
            // (its texture across the plane it lies in)
            const up = Math.abs(n[1]) > 0.7, side = Math.abs(n[0]) > Math.abs(n[2]);
            const ids = pts.map(p => vert(P, p[0], p[1], p[2], n[0], n[1], n[2], ao == null ? 1 : ao, (up ? p[0] : side ? p[2] : p[0]) / P.tile, (up ? -p[2] : p[1]) / P.tile));
            for (let i = 1; i + 1 < ids.length; i++) tri(P, ids[0], ids[i], ids[i + 1], n[0], n[1], n[2]);
        }
        /**
         * A leaf or blade along a centre line (pts), w[i] half wide at each point (0: a point), its flat across `side`
         * ([x, z], horizontal): seen from both sides, lit as its upper face faces (tipped toward the sky).
         */
        function blade(P, pts, w, side, ao, fold) {
            const sx = side[0], sz = side[1], L = [], Rr = [], fd = fold || 0;
            for (let i = 0; i < pts.length; i++) {
                const p = pts[i], h = w[i], a = ao == null ? 1 : Array.isArray(ao) ? ao[i] : ao;
                const q = pts[Math.min(i + 1, pts.length - 1)], r = pts[Math.max(i - 1, 0)];
                const tx = q[0] - r[0], ty = q[1] - r[1], tz = q[2] - r[2];
                // (the leaf's face: its run crossed with its width, the upper side, leaned toward the sky)
                let nx = ty * sz, ny = tz * sx - tx * sz, nz = -ty * sx;
                if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
                const n0 = Math.hypot(nx, ny, nz) || 1;
                nx /= n0; ny = ny / n0 + 0.7; nz /= n0;
                const nl = Math.hypot(nx, ny, nz) || 1;
                nx /= nl; ny /= nl; nz /= nl;
                // (fold: its edges a little below its middle, a leaf's V, so it never thins to a line seen edge on)
                if (h > 0) { L.push(vert(P, p[0] + sx * h, p[1] - fd * h, p[2] + sz * h, nx, ny, nz, a, 0, 0)); Rr.push(vert(P, p[0] - sx * h, p[1] - fd * h, p[2] - sz * h, nx, ny, nz, a, 1, 0)); }
                else { const v = vert(P, p[0], p[1], p[2], nx, ny, nz, a, 0.5, 0); L.push(v); Rr.push(v); }
            }
            for (let i = 0; i + 1 < pts.length; i++) {
                if (L[i] !== Rr[i]) tri(P, L[i], Rr[i], L[i + 1]);
                if (L[i + 1] !== Rr[i + 1]) tri(P, Rr[i], Rr[i + 1], L[i + 1]);
            }
        }
        function meshes(root) {
            const out = [];
            for (const b of batches.values()) {
                if (!b.i.length) continue;
                const g = new THREE.BufferGeometry();
                g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
                g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
                g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
                g.setIndex(b.i);
                g.computeBoundingSphere();
                const mesh = new THREE.Mesh(g, b.m);
                mesh.userData.land = b.key;
                mesh.matrixAutoUpdate = false;
                mesh.updateMatrix();
                root.add(mesh);
                out.push({ mesh: mesh, tris: b.i.length / 3 });
            }
            return out;
        }
        return { paint, shade, vert, tri, tube, blob, lathe, box, flat, blade, meshes, light, count: () => count, density: api.density == null ? 1 : api.density };
    }

    // --- what grows and stands out there ----------------------------------------------------------------------------
    // Each kind: r (how much ground it takes, m), h (how tall, m), low (low enough for the open ground right beside the
    // paths), thin (a thin trunk or pole: may stand toward the far side of the cell beside the paths), sea (stands in
    // the water), long (a run of fence or hedge: its ground is checked along it), draw(K, P, x, y, z, R, s, o).
    // P is the place's paints (paintsOf); s a size; o.lean (radians) a direction to lean; o.sea the water's level.

    /** A palm: its trunk bending away along `a`, fronds drooping round its top, a few coconuts. */
    function palm(K, P, x, y, z, R, s, a, lean) {
        const h = (4.4 + R() * 2.4) * s, ca = Math.cos(a), sa = Math.sin(a);
        const full = K.close(x, z), N = full ? 7 : 4, sides = full ? 7 : 5;
        const px = x + ca * h * lean, py = y + h, pz = z + sa * h * lean;
        let last;
        for (let i = 0; i <= N; i++) {
            const t = i / N, bend = t * t * h * lean, radius = (0.22 - t * 0.104) * Math.sqrt(s);
            for (const rim of (full && i > 0 && i < N ? [true, false] : [false])) {
                const ring = [], mat = rim ? K.shade(P.bark, 1.46) : P.bark2;
                for (let j = 0; j < sides; j++) {
                    const u = Math.cos(j * TAU / sides + a), v = Math.sin(j * TAU / sides + a), r = radius * (rim ? 1.12 : 1);
                    ring.push(K.vert(mat, x + ca * bend + u * r, y + h * t - (i === 0 ? 0.19 : rim ? 0.073 : 0),
                        z + sa * bend + v * r, u, rim ? 0.24 : 0, v, 0.61 + t * 0.37));
                }
                if (last) for (let j = 0; j < sides; j++) {
                    const q = (j + 1) % sides;
                    K.tri(mat, last[j], ring[j], ring[q]); K.tri(mat, last[j], ring[q], last[q]);
                }
                last = ring;
            }
        }
        const nf = 7 + Math.floor(R() * 3), a0 = R() * TAU;
        for (let k = 0; k < nf; k++) {
            const b = a0 + k / nf * TAU + (R() - 0.5) * 0.35, L = 1.8 + R() * 0.8, cb = Math.cos(b), sb = Math.sin(b), droop = 0.55 + R() * 0.5;
            if (full) {
                const frond = k & 1 ? P.leaf : P.leaf2;
                const at = (t, w) => [px + cb * L * t - sb * w, py + t * (1.92 - t * (1.79 + droop)) - Math.abs(w) * 0.56, pz + sb * L * t + cb * w];
                for (const sg of [-1, 1]) {
                    const m = K.shade(frond, sg > 0 ? [1.52, 1.13, 0.81] : [0.79, 0.84, 0.97]);
                    for (let i = 0; i < 5; i++) {
                        const t = i / 5, w = sg * (0.11 + 0.25 * Math.sin((t + 0.09) * Math.PI));
                        const part = [at(t, 0), at(t + 0.2, 0), at(Math.min(t + 0.29, 1), w * (i === 4 ? 0.09 : 1)), at(t + 0.06, w * 0.89)];
                        K.flat(m, part, [cb * (t - 0.37) - sg * sb * 0.4, 0.84, sb * (t - 0.37) + sg * cb * 0.4], 0.81 + t * 0.49);
                    }
                }
            } else K.blade(k & 1 ? P.leaf : P.leaf2, [[px, py, pz], [px + cb * L * 0.38, py + 0.28, pz + sb * L * 0.38], [px + cb * L * 0.74, py + 0.02 - droop * 0.3, pz + sb * L * 0.74], [px + cb * L, py - droop * 0.95, pz + sb * L]],
                [0.04, 0.3, 0.24, 0], [-sb, cb], [0.95, 1, 1, 0.92], 0.45);
        }
        K.blob(P.nut, px, py - 0.14, pz, 0.24, 0.17, 0.24, { seg: 5, ring: 2, from: -0.7, R: R, ao: 0.8 });
        return h;
    }
    /** A tree with a round crown of leaves (lumps of the place's leaf texture) on a short trunk. */
    function roundTree(K, P, x, y, z, R, s, tall) {
        const th = (1.7 + R() * 1.1) * s * (tall || 1), tr = (0.15 + R() * 0.07) * s, a = R() * TAU, lean = R() * 0.3;
        const tx = x + Math.cos(a) * lean, tz = z + Math.sin(a) * lean, cr = (1.35 + R() * 0.75) * s;
        const full = K.close(x, z);
        const knee = [tx, y + th * 0.64, tz];
        K.tube(P.bark, [x, y - 0.15, z], knee, tr * 1.53, tr, 6, { base: y });
        K.tube(P.bark2, [tx, knee[1] - 0.094, tz], [x, y + th + cr * 0.68, z], tr * 1.11, tr * 0.63, 6, { base: y });
        const light = K.shade(P.crown, [1.6, 1.54, 1.27]), warm = K.shade(P.crown2, [1.36, 1.29, 1.12]);
        K.blob(light, x, y + th + cr * 1.22, z, cr * 0.84, cr * 0.76, cr * 0.82, { seg: 7, ring: 3, from: -0.78, rough: 0.22, R, close: true, ao: 1, yaw: a });
        const n = full ? 4 : 3;
        for (let i = 0; i < n; i++) {
            const b = a + i * TAU / n + R() * 0.51, dx = Math.cos(b), dz = Math.sin(b);
            const side = cr * (0.54 + R() * 0.25), r = cr * (0.45 + R() * 0.31);
            const tip = [tx + dx * side, y + th + cr * (0.41 + R() * 0.33), tz + dz * side];
            K.tube(i & 1 ? P.bark2 : P.bark, knee, tip, tr * 0.69, tr * 0.32, 4, { base: y });
            K.blob(i & 1 ? warm : P.crown, ...tip, r, r * (0.63 + R() * 0.42), r, { seg: full ? 6 : 5, ring: full ? 3 : 2, from: -0.7, rough: 0.16, R, close: true, ao: 1, yaw: b });
            if (full) {
                K.tube(P.bark, [x, y + 0.56, z], [x + dx * tr * 4.2, y - 0.05, z + dz * tr * 4.2], tr * 0.98, 0, 4, { base: y });
                K.blob(light, tip[0] + dx * r * 0.43, tip[1] + r * 0.52, tip[2] + dz * r * 0.43, r * 0.68, r * 0.48, r * 0.61,
                    { seg: 5, ring: 3, from: -0.5, rough: 0.16, R, close: true, ao: 1, yaw: a });
            }
        }
        return th + cr * 1.7;
    }

    const KINDS = {
        // -- plants -------------------------------------------------------------------------------------------------
        palm: {
            r: 0.6, h: 6.5, thin: true,
            draw: (K, P, x, y, z, R, s, o) => palm(K, P, x, y, z, R, s, o && o.lean != null ? o.lean + (R() - 0.5) * 0.7 : R() * TAU, o && o.lean != null ? 0.2 + R() * 0.12 : 0.06 + R() * 0.12)
        },
        fern: {
            r: 0.8, h: 0.8, low: true,
            draw: (K, P, x, y, z, R, s) => {
                const n = 6 + Math.floor(R() * 4), a0 = R() * TAU;
                for (let k = 0; k < n; k++) {
                    const b = a0 + k / n * TAU + (R() - 0.5) * 0.5, L = (0.55 + R() * 0.45) * s, up = (0.35 + R() * 0.35) * s, cb = Math.cos(b), sb = Math.sin(b);
                    K.blade(k & 1 ? P.fern : P.fern2, [[x + cb * 0.04, y, z + sb * 0.04], [x + cb * L * 0.45, y + up, z + sb * L * 0.45], [x + cb * L, y + up * 0.3, z + sb * L]], [0.03, 0.13 * s, 0], [-sb, cb], [0.7, 1, 0.95], 0.3);
                }
            }
        },
        bigleaf: {
            r: 0.9, h: 1.4, low: true,
            draw: (K, P, x, y, z, R, s) => {
                const n = 4 + Math.floor(R() * 3), a0 = R() * TAU;
                for (let k = 0; k < n; k++) {
                    const b = a0 + k / n * TAU + (R() - 0.5) * 0.6, cb = Math.cos(b), sb = Math.sin(b), hs = (0.45 + R() * 0.65) * s, out = (0.18 + R() * 0.22) * s;
                    const bx = x + cb * out, bz = z + sb * out, by = y + hs, L = (0.6 + R() * 0.45) * s;
                    K.blade(P.stem, [[x, y, z], [bx, by, bz]], [0.04, 0.025], [-sb, cb], [0.7, 0.9]);
                    K.blade(k & 1 ? P.leaf : P.leaf2, [[bx, by, bz], [bx + cb * L * 0.45, by + 0.1, bz + sb * L * 0.45], [bx + cb * L, by - 0.28 * s, bz + sb * L]], [0.1, 0.3 * s, 0], [-sb, cb], null, 0.35);
                }
            }
        },
        bush: {
            r: 0.9, h: 1.1, low: true,
            draw: (K, P, x, y, z, R, s) => {
                const n = 1 + Math.floor(R() * 2);
                for (let i = 0; i < n; i++) {
                    const a = R() * TAU, d = i ? 0.4 * s : 0, rr = (0.55 + R() * 0.3) * s * (i ? 0.78 : 1);
                    K.blob(i ? P.bush2 : P.bush, x + Math.cos(a) * d, y + rr * 0.3, z + Math.sin(a) * d, rr, rr * (0.72 + R() * 0.18), rr, { seg: 7, ring: 3, from: -0.45, rough: 0.12, R: R, base: y, yaw: R() * TAU });
                }
            }
        },
        scrub: {
            r: 0.6, h: 0.6, low: true,
            draw: (K, P, x, y, z, R, s) => {
                const n = 2 + Math.floor(R() * 2);
                for (let i = 0; i < n; i++) {
                    const a = R() * TAU, d = i ? 0.25 * s : 0, rr = (0.28 + R() * 0.2) * s;
                    K.blob(i & 1 ? P.scrub2 : P.scrub, x + Math.cos(a) * d, y + rr * 0.25, z + Math.sin(a) * d, rr, rr * 0.75, rr, { seg: 5, ring: 2, from: -0.4, rough: 0.3, R: R, base: y });
                }
                // (dry twigs poking out of it, so it reads as a shrub and not a cushion)
                const m = 4 + Math.floor(R() * 3);
                for (let i = 0; i < m; i++) {
                    const b = R() * TAU, cb = Math.cos(b), sb = Math.sin(b), out = (0.3 + R() * 0.3) * s, up = (0.5 + R() * 0.35) * s;
                    K.blade(P.twig, [[x + cb * 0.05, y, z + sb * 0.05], [x + cb * out * 0.55, y + up * 0.7, z + sb * out * 0.55], [x + cb * out, y + up, z + sb * out]], [0.03 * s, 0.02 * s, 0], [-sb, cb], [0.75, 0.9, 1]);
                }
            }
        },
        tree: { r: 1.9, h: 6, draw: (K, P, x, y, z, R, s) => roundTree(K, P, x, y, z, R, s, 1) },
        conifer: {
            r: 1.3, h: 7,
            draw: (K, P, x, y, z, R, s) => {
                const hh = (5 + R() * 3) * s, r0 = (1.15 + R() * 0.35) * s;
                K.tube(P.bark, [x, y - 0.1, z], [x, y + hh * 0.32, z], 0.16 * s, 0.12 * s, 5, { base: y });
                for (let i = 0; i < 3; i++) {
                    const yb = y + hh * (0.16 + i * 0.23), yt = y + hh * (0.52 + i * 0.24);
                    K.tube(i & 1 ? P.needles2 : P.needles, [x, yb, z], [x, Math.min(yt, y + hh), z], r0 * (1 - i * 0.24), 0, 7, { ao: 0.82 + i * 0.07, rot: R() * TAU });
                    K.flat(P.needles2, Array.from({ length: 7 }, (_, k) => [x + Math.cos(k / 7 * TAU) * r0 * (1 - i * 0.24), yb, z + Math.sin(k / 7 * TAU) * r0 * (1 - i * 0.24)]), [0, -1, 0], 0.55);
                }
            }
        },
        /** A clipped yew or cypress: one tall rounded cone of hedge. */
        cypress: {
            r: 0.7, h: 2.6,
            draw: (K, P, x, y, z, R, s) => {
                const hh = (1.9 + R() * 1.3) * s, rr = (0.45 + R() * 0.15) * s;
                K.blob(P.bush, x, y + hh * 0.42, z, rr, hh * 0.52, rr, { seg: 7, ring: 4, from: -0.75, rough: 0.05, R: R, base: y, aoH: hh * 0.6 });
            }
        },
        /** An alien plant: a few curling stalks with glowing tips, leaves at their foot (the ruins' glowing plants). */
        alienplant: {
            r: 0.7, h: 1.4, low: true,
            draw: (K, P, x, y, z, R, s) => {
                const n = 2 + Math.floor(R() * 3), a0 = R() * TAU;
                for (let k = 0; k < n; k++) {
                    const b = a0 + k / n * TAU + (R() - 0.5) * 0.6, cb = Math.cos(b), sb = Math.sin(b), hh = (0.7 + R() * 0.7) * s, curl = 0.25 + R() * 0.25;
                    let px = x, py = y - 0.05, pz = z;
                    for (let i = 1; i <= 2; i++) {
                        const t = i / 2, nx = x + cb * curl * Math.sin(t * 2.2), ny = y + hh * t, nz = z + sb * curl * Math.sin(t * 2.2);
                        K.tube(P.stalk, [px, py, pz], [nx, ny, nz], 0.05 * s * (1.2 - (t - 0.5) * 0.5), 0.05 * s * (1.2 - t * 0.5), 3, { base: y });
                        px = nx; py = ny; pz = nz;
                    }
                    K.blob(k & 1 ? P.glow : P.glow2, px, py + 0.06, pz, 0.09 * s, 0.13 * s, 0.09 * s, { seg: 4, ring: 2, from: -0.8, R: R });
                    K.blade(k & 1 ? P.leaf : P.leaf2, [[x, y + 0.02, z], [x + cb * 0.3 * s, y + 0.22 * s, z + sb * 0.3 * s], [x + cb * 0.6 * s, y + 0.05, z + sb * 0.6 * s]], [0.03, 0.12 * s, 0], [-sb, cb]);
                }
            }
        },
        /** A giant mushroom: a pale stem, a broad cap, its gills glowing softly underneath. */
        mushroom: {
            r: 1.2, h: 3,
            draw: (K, P, x, y, z, R, s) => {
                const hh = (1.5 + R() * 1.8) * s, cr = (0.75 + R() * 0.6) * s, a = R() * TAU, lean = 0.15 + R() * 0.25;
                const tx = x + Math.cos(a) * lean, tz = z + Math.sin(a) * lean;
                K.tube(P.stem, [x, y - 0.05, z], [tx, y + hh, tz], 0.2 * s, 0.13 * s, 6, { base: y });
                K.blob(R() < 0.5 ? P.cap : P.cap2, tx, y + hh - 0.05, tz, cr, cr * 0.48, cr, { seg: 9, ring: 3, from: 0, rough: 0.06, R: R, ao: 1 });
                K.flat(P.glow2, Array.from({ length: 9 }, (_, k) => [tx + Math.cos(-k / 9 * TAU) * cr * 0.97, y + hh - 0.04, tz + Math.sin(-k / 9 * TAU) * cr * 0.97]), [0, -1, 0]);
            }
        },
        /** A flowerbed: dark earth edged low, flowers in the place's colours. */
        flowers: {
            r: 1.0, h: 0.5, low: true,
            draw: (K, P, x, y, z, R, s) => {
                const yaw = Math.floor(R() * 4) * Math.PI / 2 + (R() - 0.5) * 0.3, hx = (0.7 + R() * 0.5) * s, hz = 0.38 * s, c = Math.cos(yaw), sn = Math.sin(yaw);
                K.box(P.soil, x, z, y - 0.05, y + 0.12, hx, hz, yaw);
                const n = 7 + Math.floor(R() * 6), heads = [];
                for (let i = 0; i < n; i++) {
                    const u = (R() * 2 - 1) * hx * 0.85, v = (R() * 2 - 1) * hz * 0.7, fx = x + c * u - sn * v, fz = z + sn * u + c * v, fy0 = y + 0.2 + R() * 0.25, fr = 0.07 + R() * 0.05;
                    // (a head over another within a few millimetres of its height lifted just clear of it: as high, the two showed
                    // through each other)
                    let fy = fy0;
                    for (let k = 0; k < heads.length; k++) { const h = heads[k]; if (Math.abs(h[2] - fy) < 0.005 && Math.hypot(h[0] - fx, h[1] - fz) < h[3] + fr) { fy = h[2] + 0.006; k = -1; } }
                    heads.push([fx, fz, fy, fr]);
                    K.blade(P.stem, [[fx, y + 0.1, fz], [fx, fy, fz]], [0.03, 0.02], [c, sn], 0.8);
                    const fp = P.blooms[Math.floor(R() * P.blooms.length)], b = R() * TAU;
                    K.flat(fp, [0, 1, 2, 3, 4].map(k => [fx + Math.cos(b + k / 5 * TAU) * fr, fy + Math.cos(k / 5 * TAU) * fr * 0.32, fz + Math.sin(b + k / 5 * TAU) * fr]), [0, 1, 0]);
                }
            }
        },

        // -- rock and stone -----------------------------------------------------------------------------------------
        boulder: {
            r: 1.0, h: 0.9, low: true,
            draw: (K, P, x, y, z, R, s) => {
                const rr = (0.55 + R() * 0.55) * s;
                K.blob(P.rock, x, y + rr * 0.12, z, rr * (0.95 + R() * 0.3), rr * (0.55 + R() * 0.3), rr * (0.8 + R() * 0.3), { seg: 7, ring: 3, from: -0.35, rough: 0.2, R: R, base: y, yaw: R() * TAU });
            }
        },
        stones: {
            r: 0.8, h: 0.4, low: true,
            draw: (K, P, x, y, z, R, s) => {
                const n = 2 + Math.floor(R() * 3);
                for (let i = 0; i < n; i++) {
                    const a = R() * TAU, d = i ? (0.3 + R() * 0.35) * s : 0, rr = (0.16 + R() * 0.2) * s;
                    K.blob(P.rock, x + Math.cos(a) * d, y + rr * 0.1, z + Math.sin(a) * d, rr * 1.2, rr * 0.7, rr, { seg: 5, ring: 2, from: -0.3, rough: 0.25, R: R, base: y, yaw: R() * TAU });
                }
            }
        },
        /** A rock pinnacle, lumpy, narrowing up. */
        spire: {
            r: 1.5, h: 6,
            draw: (K, P, x, y, z, R, s) => {
                const hh = (3.2 + R() * 4) * s, r0 = (0.9 + R() * 0.6) * s;
                K.lathe(P.rock, x, z, [[y - 0.3, r0 * 1.15], [y + hh * 0.3, r0 * 0.85], [y + hh * 0.65, r0 * 0.6], [y + hh * 0.9, r0 * 0.38], [y + hh, 0]], 6, { rough: 0.22, R: R, yaw: R() * TAU, base: y, aoH: 2.5 });
            }
        },
        /** A mesa far off: a wide rock with steep sides and a flat top. */
        mesa: {
            r: 9, h: 10,
            draw: (K, P, x, y, z, R, s) => {
                // (a butte: a skirt of scree, then sheer red cliffs up to a flat top, its buttresses the lumps)
                const hh = (6 + R() * 5) * s, r0 = (4 + R() * 3) * s;
                K.lathe(P.rock, x, z, [[y - 0.3, r0 * 1.5], [y + hh * 0.22, r0 * 1.06], [y + hh * 0.3, r0], [y + hh * 0.94, r0 * 0.93], [y + hh, r0 * 0.88]], 9,
                    { rough: 0.18, R: R, yaw: R() * TAU, base: y, aoH: 5, cap: true, capPaint: P.rockTop, paints: [P.rockTop, P.rock, P.rock, P.rock] });
            }
        },
        /** A crater: a low ring of rim, the ground inside it a little darker. */
        crater: {
            r: 2.6, h: 0.5, low: true,
            draw: (K, P, x, y, z, R, s) => {
                const r0 = (1.3 + R() * 1.3) * s, hh = (0.22 + R() * 0.22) * s, n = 12;
                K.lathe(P.ground, x, z, [[y - 0.03, r0 * 1.7], [y + hh, r0 * 1.02], [y + 0.02, r0 * 0.7]], n, { rough: 0.08, R: R, base: y - 0.5, aoH: 0.6 });
                K.flat(P.groundDark, Array.from({ length: n }, (_, k) => [x + Math.cos(-k / n * TAU) * r0 * 0.74, y + 0.025, z + Math.sin(-k / n * TAU) * r0 * 0.74]), [0, 1, 0], 0.8);
            }
        },
        /** Glowing crystals, a small cluster (never tall: the singing crystals are a landmark). */
        crystals: {
            r: 0.6, h: 0.9, low: true,
            draw: (K, P, x, y, z, R, s) => {
                const n = 3 + Math.floor(R() * 3);
                for (let i = 0; i < n; i++) {
                    const a = R() * TAU, tilt = 0.15 + R() * 0.45, len = (0.35 + R() * 0.55) * s * (i ? 0.75 : 1), rr = (0.07 + R() * 0.06) * s;
                    const bx = x + Math.cos(a) * 0.12 * i, bz = z + Math.sin(a) * 0.12 * i;
                    const dx = Math.cos(a) * Math.sin(tilt), dy = Math.cos(tilt), dz = Math.sin(a) * Math.sin(tilt);
                    const m = [bx + dx * len * 0.78, y + dy * len * 0.78, bz + dz * len * 0.78], tp = [bx + dx * len, y + dy * len, bz + dz * len];
                    const G = i & 1 ? P.glow : P.glow2;
                    K.tube(G, [bx, y - 0.05, bz], m, rr, rr * 0.9, 5, { rot: R() });
                    K.tube(G, m, tp, rr * 0.9, 0, 5, { rot: R() });
                }
            }
        },
        /** A broken bit of old wall: a few blocks of stone stepping down, one fallen beside it. */
        ruin: {
            r: 1.8, h: 2.2,
            draw: (K, P, x, y, z, R, s) => {
                const yaw = R() * TAU, c = Math.cos(yaw), sn = Math.sin(yaw), n = 2 + Math.floor(R() * 2), w = 0.95 * s;
                let hh = (1.4 + R() * 0.9) * s;
                for (let i = 0; i < n; i++) {
                    const u = (i - (n - 1) / 2) * w * 1.02;
                    K.box(P.stone, x + c * u, z + sn * u, y - 0.15, y + hh, w / 2, 0.26 * s, yaw + (R() - 0.5) * 0.05);
                    hh *= 0.5 + R() * 0.35;
                    if (hh < 0.35) hh = 0.35;
                }
                const u = (n / 2 + 0.6) * w, v = (R() - 0.5) * 1.2;
                K.box(P.stone, x + c * u - sn * v, z + sn * u + c * v, y - 0.1, y + 0.32 * s, w * 0.48, 0.26 * s, yaw + 0.6 + R());
            }
        },
        /** A broken column on its plinth, now and then a drum fallen beside it. */
        column: {
            r: 0.8, h: 2.6,
            draw: (K, P, x, y, z, R, s) => {
                const rr = (0.26 + R() * 0.1) * s, hh = (1.1 + R() * 1.7) * s, yaw = R() * TAU;
                K.box(P.stone, x, z, y - 0.1, y + 0.3 * s, rr * 1.55, rr * 1.55, yaw);
                K.tube(P.stone, [x, y + 0.3 * s, z], [x, y + 0.3 * s + hh, z], rr, rr * 0.92, 8, { cap: true, base: y });
                if (R() < 0.45) {
                    const a = R() * TAU, d = rr * 2.6 + 0.3, fx = x + Math.cos(a) * d, fz = z + Math.sin(a) * d, b = a + Math.PI / 2 + (R() - 0.5);
                    const l = (0.5 + R() * 0.4) * s;
                    K.tube(P.stone, [fx - Math.cos(b) * l, y + rr * 0.9, fz - Math.sin(b) * l], [fx + Math.cos(b) * l, y + rr * 0.9, fz + Math.sin(b) * l], rr * 0.92, rr * 0.92, 8, { cap: true, base: y - 0.2, aoH: 1 });
                }
            }
        },
        /** A stone urn of flowers on a plinth (the castle grounds). */
        urn: {
            r: 0.6, h: 1.6,
            draw: (K, P, x, y, z, R, s) => {
                const yaw = R() * TAU;
                K.box(P.stone, x, z, y - 0.1, y + 0.75 * s, 0.3 * s, 0.3 * s, yaw);
                K.box(P.stone, x, z, y + 0.75 * s, y + 0.84 * s, 0.36 * s, 0.36 * s, yaw, { ao: 1 });
                const b = y + 0.84 * s;
                K.lathe(P.stone, x, z, [[b, 0.12 * s], [b + 0.12 * s, 0.26 * s], [b + 0.4 * s, 0.3 * s], [b + 0.52 * s, 0.22 * s], [b + 0.58 * s, 0.27 * s]], 8, { base: y, aoH: 1, ao: 0.95 });
                K.blob(P.bush, x, b + 0.62 * s, z, 0.3 * s, 0.22 * s, 0.3 * s, { seg: 6, ring: 2, from: -0.4, rough: 0.12, R: R, ao: 1 });
            }
        },

        // -- made things --------------------------------------------------------------------------------------------
        /** A white fuel tank with an orange band and a domed top, on a concrete footing. */
        tank: {
            r: 1.8, h: 4.5,
            draw: (K, P, x, y, z, R, s) => {
                const rr = (1.0 + R() * 0.5) * s, hh = (2.4 + R() * 1.4) * s, b = y + 0.25;
                K.box(P.concrete, x, z, y - 0.1, b, rr * 1.2, rr * 1.2, R() * TAU);
                K.tube(P.white, [x, b, z], [x, b + hh * 0.62, z], rr, rr, 10, { base: y, aoH: 1.5 });
                K.tube(P.band, [x, b + hh * 0.62, z], [x, b + hh * 0.78, z], rr, rr, 10, { ao: 1 });
                K.tube(P.white, [x, b + hh * 0.78, z], [x, b + hh, z], rr, rr, 10, { ao: 1 });
                K.lathe(P.white, x, z, [[b + hh, rr], [b + hh + rr * 0.3, rr * 0.75], [b + hh + rr * 0.45, 0]], 10, { ao: 1 });
            }
        },
        /** A floodlight mast: a tall pole, a frame of lamps at its top (lit at dusk and night as the kit's lamps are). */
        mast: {
            r: 0.6, h: 9, thin: true,
            draw: (K, P, x, y, z, R, s) => {
                const hh = (7.5 + R() * 2) * s, yaw = R() * TAU, c = Math.cos(yaw), sn = Math.sin(yaw);
                K.box(P.concrete, x, z, y - 0.1, y + 0.3, 0.4, 0.4, yaw);
                K.tube(P.metal, [x, y + 0.3, z], [x, y + hh, z], 0.13, 0.09, 5, { base: y });
                K.box(P.metal, x, z, y + hh, y + hh + 0.12, 0.8, 0.08, yaw, { ao: 1 });
                for (const u of [-0.55, 0, 0.55]) {
                    const lx = x + c * u, lz = z + sn * u;
                    K.box(P.metal, lx, lz, y + hh + 0.12, y + hh + 0.5, 0.22, 0.12, yaw, { ao: 1 });
                    K.flat(P.lamp, [[lx + c * 0.18 - sn * 0.13, y + hh + 0.16, lz + sn * 0.18 + c * 0.13], [lx - c * 0.18 - sn * 0.13, y + hh + 0.16, lz - sn * 0.18 + c * 0.13], [lx - c * 0.18 - sn * 0.13, y + hh + 0.46, lz - sn * 0.18 + c * 0.13], [lx + c * 0.18 - sn * 0.13, y + hh + 0.46, lz + sn * 0.18 + c * 0.13]], [-sn, 0, c]);
                    K.flat(P.lamp, [[lx + c * 0.18 + sn * 0.13, y + hh + 0.16, lz + sn * 0.18 - c * 0.13], [lx - c * 0.18 + sn * 0.13, y + hh + 0.16, lz - sn * 0.18 - c * 0.13], [lx - c * 0.18 + sn * 0.13, y + hh + 0.46, lz - sn * 0.18 - c * 0.13], [lx + c * 0.18 + sn * 0.13, y + hh + 0.46, lz + sn * 0.18 - c * 0.13]], [sn, 0, -c]);
                }
            }
        },
        /** A run of wire fence: posts and three wires (the launch field). */
        fence: {
            r: 1, h: 2, long: true,
            draw: (K, P, x, y, z, R, s, o) => {
                const yaw = o.yaw, c = Math.cos(yaw), sn = Math.sin(yaw), half = o.len / 2, n = Math.max(2, Math.round(o.len / 2.4));
                for (let i = 0; i <= n; i++) { const u = -half + i * o.len / n; K.box(P.metal, x + c * u, z + sn * u, y - 0.1, y + 1.9, 0.05, 0.05, yaw); }
                for (const h of [0.35, 1.1, 1.85]) K.box(P.wire, x, z, y + h - 0.015, y + h + 0.015, half, 0.012, yaw, { ao: 1, top: h > 1.8 });
            }
        },
        /** A concrete pad, a few crates or drums on it. */
        slab: {
            r: 2.2, h: 1.2, low: true,
            draw: (K, P, x, y, z, R, s) => {
                const yaw = Math.floor(R() * 4) * Math.PI / 2 + (R() - 0.5) * 0.2, hx = (1.8 + R() * 0.6) * s, hz = (1.3 + R() * 0.5) * s, c = Math.cos(yaw), sn = Math.sin(yaw);
                K.box(P.concrete, x, z, y - 0.05, y + 0.12, hx, hz, yaw);
                const n = 1 + Math.floor(R() * 3);
                for (let i = 0; i < n; i++) {
                    const u = (R() * 2 - 1) * (hx - 0.5), v = (R() * 2 - 1) * (hz - 0.5), px = x + c * u - sn * v, pz = z + sn * u + c * v;
                    if (R() < 0.5) K.box(P.crate, px, pz, y + 0.12, y + 0.12 + 0.7 * s, 0.35 * s, 0.35 * s, yaw + (R() - 0.5) * 0.5);
                    else K.tube(P.drum, [px, y + 0.12, pz], [px, y + 0.12 + 0.85 * s, pz], 0.28 * s, 0.28 * s, 8, { cap: true, base: y });
                }
            }
        },
        /** A hedge, clipped square, in a straight run. */
        hedge: {
            r: 0.6, h: 1.4, long: true, low: true,
            draw: (K, P, x, y, z, R, s, o) => K.box(P.hedge, x, z, y - 0.05, y + (1.0 + R() * 0.45) * s, o.len / 2, 0.42, o.yaw)
        },
        /** A white picket fence along a garden's edge. */
        picket: {
            r: 0.4, h: 1.0, long: true, low: true,
            draw: (K, P, x, y, z, R, s, o) => {
                const yaw = o.yaw, c = Math.cos(yaw), sn = Math.sin(yaw), half = o.len / 2, nx = -sn, nz = c;
                for (const h of [0.3, 0.72]) K.box(P.paint, x + nx * 0.04, z + nz * 0.04, y + h - 0.04, y + h + 0.04, half, 0.025, yaw, { ao: 1 });
                const n = Math.max(3, Math.round(o.len / 0.3));
                for (let i = 0; i <= n; i++) {
                    const u = -half + i * o.len / n, px = x + c * u, pz = z + sn * u, w = 0.045;
                    const pts = [[px - c * w, y - 0.05, pz - sn * w], [px + c * w, y - 0.05, pz + sn * w], [px + c * w, y + 0.86, pz + sn * w], [px, y + 0.96, pz], [px - c * w, y + 0.86, pz - sn * w]];
                    K.flat(P.pickets, pts, [nx, 0.25, nz], 0.95);
                }
            }
        },
        /** A garden shed: plank walls, a pitched roof, its painted door. */
        shed: {
            r: 1.9, h: 2.6,
            draw: (K, P, x, y, z, R, s) => {
                const yaw = Math.floor(R() * 4) * Math.PI / 2 + (R() - 0.5) * 0.4, hx = 1.1 * s, hz = 0.85 * s, wh = 1.9 * s, rh = 0.7 * s, c = Math.cos(yaw), sn = Math.sin(yaw);
                K.box(P.planks, x, z, y - 0.05, y + wh, hx, hz, yaw, { top: false });
                const at = (u, v, h) => [x + c * u - sn * v, y + h, z + sn * u + c * v];
                for (const sg of [-1, 1]) {
                    K.flat(P.roof, [at(-hx - 0.12, 0, wh + rh), at(hx + 0.12, 0, wh + rh), at(hx + 0.12, sg * (hz + 0.15), wh - 0.08), at(-hx - 0.12, sg * (hz + 0.15), wh - 0.08)], [-sn * sg * 0.6, 0.8, c * sg * 0.6]);
                    K.flat(P.planks, [at(sg * hx, -hz, wh), at(sg * hx, hz, wh), at(sg * hx, 0, wh + rh)], [c * sg, 0, sn * sg]);
                }
                const d = hz + 0.01;
                K.flat(P.door, [at(-0.38 * s, d, 0), at(0.38 * s, d, 0), at(0.38 * s, d, 1.6 * s), at(-0.38 * s, d, 1.6 * s)], [-sn, 0, c], 0.9);
            }
        },
        /** A house far off, its windows lit (the hometown). */
        house: {
            r: 5, h: 7,
            draw: (K, P, x, y, z, R, s) => {
                const yaw = Math.floor(R() * 4) * Math.PI / 2 + (R() - 0.5) * 0.15, hx = (3.2 + R() * 1.2) * s, hz = (2.5 + R() * 0.6) * s, wh = (3.6 + R() * 1.8) * s, rh = (1.8 + R() * 0.8) * s, c = Math.cos(yaw), sn = Math.sin(yaw);
                const walls = P.walls[Math.floor(R() * P.walls.length)];
                K.box(walls, x, z, y - 0.1, y + wh, hx, hz, yaw, { top: false });
                const at = (u, v, h) => [x + c * u - sn * v, y + h, z + sn * u + c * v];
                for (const sg of [-1, 1]) {
                    K.flat(P.roof, [at(-hx - 0.25, 0, wh + rh), at(hx + 0.25, 0, wh + rh), at(hx + 0.25, sg * (hz + 0.35), wh - 0.15), at(-hx - 0.25, sg * (hz + 0.35), wh - 0.15)], [-sn * sg * 0.6, 0.8, c * sg * 0.6]);
                    K.flat(walls, [at(sg * hx, -hz, wh), at(sg * hx, hz, wh), at(sg * hx, 0, wh + rh)], [c * sg, 0, sn * sg]);
                    // lit windows along both long sides, two rows on a tall house
                    const rowsN = wh > 4.4 * s ? 2 : 1, nW = Math.max(2, Math.floor(hx / 1.4));
                    for (let r = 0; r < rowsN; r++) for (let i = 0; i < nW; i++) {
                        if (R() < 0.25) continue;
                        const u = -hx + (i + 0.5) * 2 * hx / nW, h0 = 0.9 + r * 1.9, v = sg * (hz + 0.02);
                        K.flat(P.window, [at(u - 0.36, v, h0), at(u + 0.36, v, h0), at(u + 0.36, v, h0 + 0.85), at(u - 0.36, v, h0 + 0.85)], [-sn * sg, 0, c * sg]);
                    }
                }
                const chx = hx * (R() < 0.5 ? -0.55 : 0.55);
                const cp = at(chx, -hz * 0.3, 0);
                K.box(P.brick, cp[0], cp[2], y + wh + rh * 0.4, y + wh + rh + 0.9, 0.3, 0.3, yaw, { ao: 0.9 });
            }
        },
        /** An iron lamp post with its lantern lit, a soft pool of light on the grass at its foot. */
        lamppost: {
            r: 0.5, h: 3, thin: true,
            draw: (K, P, x, y, z, R, s) => {
                const hh = 2.7 * s;
                K.flat(P.pool, Array.from({ length: 10 }, (_, k) => [x + Math.cos(-k / 10 * TAU) * 1.6, y + 0.03, z + Math.sin(-k / 10 * TAU) * 1.6]), [0, 1, 0]);
                K.tube(P.iron, [x, y - 0.05, z], [x, y + 0.3, z], 0.13, 0.1, 6, { base: y });
                K.tube(P.iron, [x, y + 0.3, z], [x, y + hh, z], 0.06, 0.05, 5, { base: y });
                K.box(P.lamp, x, z, y + hh, y + hh + 0.34, 0.13, 0.13, R() * TAU, { ao: 1 });
                K.tube(P.iron, [x, y + hh + 0.34, z], [x, y + hh + 0.56, z], 0.2, 0, 4, { ao: 1, rot: Math.PI / 4 });
            }
        },

        // -- on the water -------------------------------------------------------------------------------------------
        /** A mooring pile, its foot dark and wet. */
        pile: {
            r: 0.4, h: 1.4, sea: true,
            draw: (K, P, x, y, z, R, s) => {
                const top = y + (0.7 + R() * 1.0) * s, rr = 0.15 + R() * 0.05, lean = (R() - 0.5) * 0.12, a = R() * TAU;
                const tx = x + Math.cos(a) * lean, tz = z + Math.sin(a) * lean;
                K.tube(P.wet, [x, y - 0.6, z], [x + (tx - x) * 0.4, y + 0.3, z + (tz - z) * 0.4], rr, rr, 6, { ao: 0.7 });
                K.tube(P.wood, [x + (tx - x) * 0.4, y + 0.3, z + (tz - z) * 0.4], [tx, top, tz], rr, rr * 0.95, 6, { cap: true, ao: 0.95 });
            }
        },
        /** A dolphin: a few piles leaning together, bound with rope. */
        dolphin: {
            r: 0.9, h: 2.0, sea: true,
            draw: (K, P, x, y, z, R, s) => {
                const n = 3 + Math.floor(R() * 2), top = y + (1.4 + R() * 0.6) * s, a0 = R() * TAU;
                for (let i = 0; i < n; i++) {
                    const a = a0 + i / n * TAU, fx = x + Math.cos(a) * 0.42, fz = z + Math.sin(a) * 0.42, tx = x + Math.cos(a) * 0.17, tz = z + Math.sin(a) * 0.17;
                    K.tube(P.wet, [fx, y - 0.6, fz], [fx + (tx - fx) * 0.3, y + 0.3, fz + (tz - fz) * 0.3], 0.15, 0.15, 6, { ao: 0.7 });
                    K.tube(P.wood, [fx + (tx - fx) * 0.3, y + 0.3, fz + (tz - fz) * 0.3], [tx, top - i * 0.08, tz], 0.15, 0.14, 6, { cap: true, ao: 0.95 });
                }
                K.tube(P.rope, [x, top - 0.55, z], [x, top - 0.35, z], 0.42, 0.38, 8, { ao: 0.9 });
            }
        },
        /** A buoy at rest on the water, red or green. */
        buoy: {
            r: 0.5, h: 1.2, sea: true,
            draw: (K, P, x, y, z, R, s) => {
                const B = R() < 0.5 ? P.red : P.green, rr = 0.34 * s;
                K.tube(B, [x, y - 0.3, z], [x, y + 0.55 * s, z], rr, rr * 0.9, 8, { ao: 1 });
                K.tube(B, [x, y + 0.55 * s, z], [x, y + 1.0 * s, z], rr * 0.9, 0, 8, { ao: 1 });
                K.tube(P.white, [x, y + 0.2 * s, z], [x, y + 0.32 * s, z], rr * 1.01, rr * 1.0, 8, { ao: 1 });
            }
        },
        /** A rowing boat at rest, moored to a pile beside it. */
        rowboat: {
            r: 1.6, h: 1.4, sea: true,
            draw: (K, P, x, y, z, R, s) => {
                const a = R() * TAU, ca = Math.cos(a), sa = Math.sin(a), L = 2.6 * s;
                boat(K, P, x, y - 0.06, z, a, L, R);
                const px = x + ca * L * 0.62 - sa * 0.75, pz = z + sa * L * 0.62 + ca * 0.75;
                KINDS.pile.draw(K, P, px, y, pz, R, 1);
                K.tube(P.rope, [x + ca * L * 0.45, y + 0.52, z + sa * L * 0.45], [px, y + 0.85, pz], 0.025, 0.025, 3, { ao: 0.9 });
            }
        },
        /** A little sailing boat at anchor, her sail furled along the boom. */
        dinghy: {
            r: 2.2, h: 5, sea: true,
            draw: (K, P, x, y, z, R, s) => {
                const a = R() * TAU, ca = Math.cos(a), sa = Math.sin(a), L = 3.6 * s;
                boat(K, P, x, y - 0.06, z, a, L, R);
                const mx = x + ca * L * 0.15, mz = z + sa * L * 0.15, mh = 4.2 * s;
                K.tube(P.wood, [mx, y + 0.2, mz], [mx, y + mh, mz], 0.06, 0.045, 5, { ao: 1 });
                const bx = mx - ca * L * 0.55, bz = mz - sa * L * 0.55;
                K.tube(P.wood, [mx, y + 1.25, mz], [bx, y + 1.3, bz], 0.04, 0.04, 4, { ao: 1 });
                K.tube(P.sail, [mx - ca * 0.15, y + 1.38, mz - sa * 0.15], [bx + ca * 0.15, y + 1.42, bz + sa * 0.15], 0.15, 0.1, 6, { ao: 1 });
            }
        },
        // -- the island's sea ---------------------------------------------------------------------------------------
        /** A rock in the sea, half under the water. */
        searock: {
            r: 0.9, h: 0.6, sea: true,
            draw: (K, P, x, y, z, R, s) => {
                const rr = (0.6 + R() * 0.7) * s;
                K.blob(P.rock, x, y - rr * 0.25, z, rr * (1 + R() * 0.3), rr * (0.6 + R() * 0.3), rr * (0.85 + R() * 0.3), { seg: 7, ring: 3, from: -0.2, rough: 0.22, R: R, base: y - 0.2, yaw: R() * TAU, aoH: 0.5 });
            }
        },
        /** A sea stack: a tall rock standing up out of the sea, a tuft of green on top. */
        stack: {
            r: 2.0, h: 6, sea: true,
            draw: (K, P, x, y, z, R, s) => {
                const hh = (3.5 + R() * 4) * s, r0 = (1.3 + R() * 0.8) * s;
                K.lathe(P.rock, x, z, [[y - 0.6, r0 * 1.2], [y + hh * 0.25, r0], [y + hh * 0.7, r0 * 0.82], [y + hh, r0 * 0.6]], 7, { rough: 0.2, R: R, yaw: R() * TAU, base: y, aoH: 1.5, cap: true, capPaint: P.top });
                if (R() < 0.7) K.blob(P.bush, x, y + hh + 0.1, z, r0 * 0.6, r0 * 0.3, r0 * 0.6, { seg: 6, ring: 2, from: -0.3, rough: 0.15, R: R, ao: 1 });
                if (R() < 0.4) palm(K, P, x + (R() - 0.5) * r0 * 0.5, y + hh, z + (R() - 0.5) * r0 * 0.5, R, 0.7 * s, R() * TAU, 0.2);
            }
        },
        /** A little island: a beach of sand round a green top, a palm or three, ferns and a rock. */
        islet: {
            r: 4.5, h: 7, sea: true,
            draw: (K, P, x, y, z, R, s) => {
                const r0 = (2.6 + R() * 2.2) * s, top = y + 0.55 + R() * 0.35, n = 12;
                K.lathe(P.sand, x, z, [[y - 0.5, r0 * 1.35], [y + 0.04, r0 * 1.06], [top - 0.25, r0 * 0.72], [top, r0 * 0.5]], n, { rough: 0.12, R: R, base: y - 0.5, aoH: 0.4, paints: [P.sandWet, P.sand, P.top], cap: true, capPaint: P.top, dome: 0.18 });
                const np = 1 + Math.floor(R() * 3);
                for (let i = 0; i < np; i++) {
                    const a = R() * TAU, d = r0 * (0.15 + R() * 0.3);
                    palm(K, P, x + Math.cos(a) * d, top, z + Math.sin(a) * d, R, 0.85 + R() * 0.3, a + (R() - 0.5) * 0.8, 0.18 + R() * 0.12);
                }
                for (let i = 0; i < 2; i++) { const a = R() * TAU, d = r0 * 0.3; KINDS.fern.draw(K, P, x + Math.cos(a) * d, top - 0.05, z + Math.sin(a) * d, R, 0.9); }
                const a = R() * TAU;
                KINDS.searock.draw(K, P, x + Math.cos(a) * r0 * 1.1, y, z + Math.sin(a) * r0 * 1.1, R, 0.8);
            }
        }
    };

    /** A small open boat along `a` on the water at y: a painted hull, two seats. */
    function boat(K, P, x, y, z, a, L, R) {
        const ca = Math.cos(a), sa = Math.sin(a), hull = P.hulls[Math.floor(R() * P.hulls.length)];
        const at = (t, w, h) => [x + ca * (t - 0.5) * L - sa * w, y + h, z + sa * (t - 0.5) * L + ca * w];
        const half = t => (t < 0.62 ? 0.62 * Math.pow(Math.sin(Math.PI / 2 * t / 0.62), 0.75) : 0.62 - (t - 0.62) * 0.36) * L / 2.7;
        const S = [0, 0.2, 0.45, 0.7, 1], rows = [[1, 0.55], [0.75, 0.22], [0, 0.02]];
        const pts = S.map(t => rows.map(([wf, h]) => [at(t, half(t) * wf, h), at(t, -half(t) * wf, h)]));
        for (let i = 0; i + 1 < S.length; i++) for (let r = 0; r + 1 < rows.length; r++) for (const sd of [0, 1]) {
            const Pq = r === 0 ? hull : P.hullLow;
            const q = [pts[i][r][sd], pts[i + 1][r][sd], pts[i + 1][r + 1][sd], pts[i][r + 1][sd]];
            const mx = (q[0][0] + q[1][0]) / 2 - x, mz = (q[0][2] + q[1][2]) / 2 - z;
            // (fanned from its corner toward the stern: from the bow's, at the stem both sides drew the same sliver, in
            // stripes)
            K.flat(Pq, [q[1], q[2], q[3], q[0]], [mx, 0.2, mz], 0.95);
        }
        const tp = pts[S.length - 1];
        K.flat(P.hullLow, [tp[0][0], tp[0][1], tp[1][1], tp[2][0], tp[1][0]], [ca, 0, sa], 0.9);
        K.flat(P.inside, S.map((t, i) => pts[i][0][0]).concat(S.map((t, i) => pts[S.length - 1 - i][0][1])).filter((p, i, arr) => i === 0 || p !== arr[i - 1]).map(p => [p[0], y + 0.18, p[2]]), [0, 1, 0], 0.85);
        for (const t of [0.42, 0.72]) { const c = at(t, 0, 0.4); K.box(P.seat, c[0], c[2], c[1] - 0.03, c[1] + 0.03, 0.1, half(t) * 0.9, a, { ao: 0.95 }); }
    }

    const SCENES = {
        harbour:    { edge: ['wash'], middle: ['jetty', 'cutter', 'quay', 'trawler'], skyline: ['port', 'cutter', 'stack'], palette: { rock: 'pirate/mat-searock' } },
        fleet:      { middle: ['cutter', 'cutter', 'port'], skyline: ['stack', 'dinghy', 'quay'], fringe: ['pile', 'dinghy', 'buoy', 'rowboat', 'wash'], water: true,
            palette: { wood: 'pirate/mat-beam', rock: 'pirate/mat-searock', bush: 'pirate/mat-jungle', top: 'pirate/floor-leaves' } },
        rainforest: { edge: ['roots', 'spring'], middle: ['crossing', 'terrace', 'crossing', 'karst'], skyline: ['karst', 'stack'], thicket: 'bromeliads', coast: 'headland' },
        spaceport:  { edge: ['drift'], middle: ['depot', 'rover', 'gantry', 'control'], skyline: ['gantry', 'tank', 'depot', 'mast'], route: 'tyres' },
        orbit:      { middle: ['relay'], skyline: ['shard'], fringe: ['shard'], palette: { rock: 'space/mat-asteroid', metal: 'space/mat-metal' } },
        badlands:   { edge: ['scree'], middle: ['rift', 'vein', 'excavation'], skyline: ['rift', 'spire'], route: 'rails' },
        sanctuary:  { edge: ['pool', 'scree'], middle: ['arcade', 'spireGarden', 'springCourt'], skyline: ['spireGarden', 'arcade'], route: 'stones' },
        village:    { edge: ['meadow'], middle: ['cottage', 'orchard', 'pergola'], skyline: ['house', 'grove'], route: 'lane', thicket: 'wildflowers' },
        gardens:    { edge: ['meadow', 'roots'], middle: ['well', 'arbour', 'lodge'], skyline: ['curtain', 'turret'], route: 'lane', thicket: 'wildflowers' },
        citadel:    { middle: ['turret', 'curtain'], skyline: ['curtain', 'grove'], fringe: ['lodge', 'conifer', 'tree', 'lamppost', 'cypress'],
            palette: { crown: 'castle/mat-hedge', bush: 'castle/mat-hedge', stone: 'castle/mat-towerstone', wood: 'castle/mat-darkwood' } },
        wildwood:   { middle: ['grove', 'arbour'], skyline: ['curtain', 'grove'], fringe: ['cypress', 'fern', 'tree', 'bush', 'conifer'],
            palette: { crown: 'castle/mat-hedge', bush: 'castle/mat-hedge', stone: 'castle/mat-towerstone' } }
    };

    function frame(K, P, x, y, z, R, scale, opt) {
        const a = opt.yaw || 0, c = Math.cos(a), s = Math.sin(a), detail = opt.detail !== false;
        const at = (u, h, v) => [x + (c * u - s * v) * scale, y + h * scale, z + (s * u + c * v) * scale];
        function block(m, u, v, bottom, top, w, d, tilt = 0, underside = false) {
            const p = at(u, bottom, v);
            K.box(m, p[0], p[2], p[1], y + top * scale, w * scale / 2, d * scale / 2, a + tilt, { base: y, bottom: underside });
        }
        function rod(m, from, to, r, r1 = r, sides = 5, cap = false) {
            K.tube(m, at(...from), at(...to), r * scale, r1 * scale, sides, { base: y, cap: cap });
        }
        function turned(m, u, v, rows, paints, sides = 8, rough = 0) {
            const p = at(u, 0, v);
            K.lathe(m, p[0], p[2], rows.map(([h, r]) => [y + h * scale, r * scale]), sides,
                { paints, base: y, cap: true, R, rough, yaw: a });
        }
        function face(m, points, nx = 0, ny = 1, nz = 0) {
            K.flat(m, points.map(q => at(...q)), [nx * c - nz * s, ny, nx * s + nz * c]);
        }
        function lump(m, u, h, v, w, t, d, rough = 0.17) {
            const p = at(u, h, v);
            K.blob(m, p[0], p[1], p[2], w * scale, t * scale, d * scale, { seg: 6, ring: 2, rough, R, base: y, yaw: a + R() });
        }
        function piece(kind, u, h, v, size, o) {
            KINDS[kind].draw(K, P, ...at(u, h, v), R, size * scale, o || {});
        }
        function bank(m, u, v, w, d, h, base = 0, deep = 0.06) {
            const n = 9, peak = at(u - w * 0.15, base + h, v + d * 0.14);
            const apex = K.vert(m, ...peak, 0, 1, 0, 1.08, peak[0] / m.tile, -peak[2] / m.tile);
            const ring = [], edge = [];
            for (let i = 0; i < n; i++) {
                const t = i * TAU / n, dx = Math.cos(t), dz = Math.sin(t), k = 0.78 + R() * 0.22;
                const px = dx * w * k, pz = dz * d * k;
                const p = at(u + px * 0.64, base + h * (0.48 + R() * 0.32), v + pz * 0.64);
                const q = at(u + px, base - deep, v + pz);
                const angle = Math.atan2(h * 1.4, Math.hypot(px, pz));
                const nx = (dx * c - dz * s) * Math.sin(angle), nz = (dx * s + dz * c) * Math.sin(angle);
                ring.push(K.vert(m, ...p, nx, Math.cos(angle), nz, 0.72 + R() * 0.26, p[0] / m.tile, -p[2] / m.tile));
                edge.push(K.vert(m, ...q, 0, 1, 0, 0.92, q[0] / m.tile, -q[2] / m.tile));
            }
            for (let i = 0; i < n; i++) {
                const j = (i + 1) % n;
                K.tri(m, apex, ring[j], ring[i]); K.tri(m, ring[i], ring[j], edge[i]); K.tri(m, ring[j], edge[j], edge[i]);
            }
        }
        function wash(u, v, w, h = 0.023) {
            const crest = K.paint('#bde9e2');
            for (let i = 0; i < (detail ? 5 : 2); i++) {
                const b = v + w * (i - 2) * 0.21, p = u + (R() - 0.5) * w, l = (0.22 + R() * 0.4) * w;
                face(crest, [[p - l, h, b], [p, h + 0.01, b + 0.032], [p + l, h, b - 0.04], [p, h, b - 0.045]]);
            }
        }
        function roof(u, v, w, d, base, rise, paint = P.roof) {
            for (const side of [-1, 1]) face(paint, [[u - w, base + rise, v], [u + w, base + rise, v],
                [u + w, base, v + d * side], [u - w, base, v + d * side]], 0, 0.8, side * 0.6);
        }
        function flag(u, v, h, m) {
            rod(P.iron, [u, h - 0.35, v], [u, h + 0.9, v], 0.038, 0.02, 4);
            face(m, [[u, h + 0.89, v], [u + 1.12, h + 0.64, v + 0.2], [u, h + 0.39, v]], 0, 0.24, 0.96);
        }
        return { K, P, at, R, detail, a, scale, block, rod, turned, face, lump, piece, bank, wash, roof, flag };
    }

    function group(name, r, h, build, flags) {
        KINDS[name] = Object.assign({ r, h, draw: (K, P, x, y, z, R, s, o) => build(frame(K, P, x, y, z, R, s, o || {})) }, flags);
    }


    function verge(F, kind) {
        const { K, P, bank, lump, rod, face, R, detail, wash } = F;
        const wet = kind === 'spring' || kind === 'pool', rock = kind === 'scree' || kind === 'drift';
        const m = kind === 'drift' ? P.rockTop : kind === 'scree' ? P.rock : P.ground;
        bank(m, -0.14, -0.28, 1.16, 0.85, 0.25 + R() * 0.25);
        if (wet) {
            const colour = K.paint(kind === 'pool' ? '#4bd1bf' : '#59c0b7');
            bank(colour, 0.12, 0.36, 1.08, 0.64, 0.018, 0.024, 0.052);
            wash(0.17, 0.35, 0.4, 0.046);
        }
        if (kind === 'roots') {
            for (let i = -1; i <= 1; i++) {
                const knee = [i * 0.31, 0.21 + R() * 0.16, 0.08];
                rod(P.bark, [-0.37, 0, -0.65], knee, 0.107, 0.071, 4);
                rod(P.bark2, knee, [i * 0.77, -0.04, 0.85], 0.071, 0.025, 4);
            }
        }
        if (rock || wet) {
            for (let i = 0; i < (detail ? 4 : 2); i++) {
                const t = 0.1 + R() * 0.18;
                lump(i % 2 ? P.rock : K.shade(P.rock, 1.3), 0.42 + R() * 0.37, 0.085, i * 0.32 - 0.5, t, t * 0.9, t * 0.82);
            }
        }
        if (!rock) for (let j = 0; j < (detail ? 4 : 2); j++) {
            const u = R() * 1.4 - 0.8, v = R() * 0.72 - 0.64;
            for (let i = -1; i <= 1; i++) {
                const t = 0.29 + R() * 0.28;
                face(i ? P.fern : P.leaf2, [[u - 0.08, 0, v], [u + 0.09, 0, v], [u + i * 0.27, t, v + 0.16]], 0, 0.77, 0.64);
            }
            if (kind === 'meadow') {
                const h = 0.54 + R() * 0.17;
                rod(P.stem, [u, 0, v], [u + 0.05, h, v], 0.013, 0.009, 3);
                face(P.blooms[j % P.blooms.length], [[u - 0.06, h, v], [u + 0.04, h - 0.07, v + 0.04 + j * 0.013], [u + 0.13, h, v], [u + 0.03, h + 0.075, v - 0.025 - j * 0.012]], 0, 0.52, 0.85);
            }
        }
    }
    for (const k of ['roots', 'spring', 'pool', 'drift', 'scree', 'meadow']) group(k, 1.46, 0.82, F => verge(F, k), { low: true });
    group('wash', 1.1, 0.05, F => F.wash(0, 0, 0.95), { sea: true, low: true });

    function flowering(F, tropical) {
        const { K, P, at, R, face } = F;
        const n = tropical ? 11 : 9, b = R() * TAU, r = tropical ? 0.79 : 0.55;
        const light = K.shade(P.fern, tropical ? [1.95, 1.56, 0.7] : [2.22, 1.62, 1.12]);
        for (let j = 0; j < n; j++) {
            const t = b + j * 2.399, dx = Math.cos(t), dz = Math.sin(t), len = (0.42 + R() * 0.55) * r, h = (1.31 - len) * r;
            const side = [-Math.sin(t + F.a), Math.cos(t + F.a)];
            K.blade(j % 3 ? light : P.fern2, [at(0, 0, 0), at(dx * len * 0.43, h * 0.73, dz * len * 0.43), at(dx * len, h, dz * len)],
                [0.02, (tropical ? 0.132 : 0.062) * F.scale, 0], side, [0.49, 0.88, 1.23], 0.59);
        }
        const flower = tropical ? K.paint('#ff6d2c', { both: true }) : P.blooms[Math.floor(R() * P.blooms.length)];
        for (let i = 0; i < 5; i++) {
            const a = i * TAU / 5 + b, x = Math.cos(a), z = Math.sin(a);
            face(flower, [[0, r * 0.73, 0], [0.11 * x - 0.091 * z, r * 0.82, 0.11 * z + 0.091 * x],
                [0.19 * x, r * 1.01, 0.19 * z], [0.09 * x + 0.091 * z, r * 0.84, 0.09 * z - 0.091 * x]], -x * 0.23, 0.97, -z * 0.23);
        }
    }
    group('bromeliads', 0.86, 0.85, F => flowering(F, true), { low: true });
    group('wildflowers', 0.63, 0.6, F => flowering(F, false), { low: true });
    group('headland', 2.97, 11.9, F => {
        const { P, R, turned, lump, piece } = F;
        const h = 4.73 + R() * 3.43;
        turned(P.rock, 0, 0, [[-0.38, 2.58], [h * 0.37, 2.24], [h - 0.82, 1.73], [h, 1.26]], [P.rock, P.rock, P.top], 8, 0.112);
        for (const i of [-1, 1]) {
            lump(P.bush, i * 0.88, h - 0.019, 0.3, 1.14, 0.58, 0.94);
            if (i > 0 || R() > 0.5) piece('palm', i * 0.63, h - 0.15, -0.39, 0.58 + R() * 0.23, { lean: F.a + (i > 0 ? 0 : Math.PI) });
        }
    }, { sea: true });
    group('karst', 4.24, 12, F => {
        const { P, K, R, turned, lump, piece } = F;
        for (const i of [-1, 0, 1]) {
            const r = i ? 1.39 : 2.27, x = i * 2.12, z = i ? 0.55 : -0.82, h = (i ? 4.7 : 8.5) + R() * 3.55;
            turned(P.rock, x, z, [[-0.48, r * 1.14], [h * 0.21, r], [h * 0.7, r * 0.76], [h * 0.93, r * 0.55], [h, r * 0.41]],
                [K.shade(P.rock, 0.67), P.rock, P.rock, P.bush], 7, 0.21);
            lump(P.bush, x, h, z, r * 0.65, 0.61, r * 0.56);
            if (i === 1 && F.detail) piece('palm', x, h, z, 0.75, { lean: F.a });
        }
    }, { sea: true });

    function reef(F, crossing) {
        const { K, P, bank, block, rod, wash, face, R, piece, detail, lump } = F;
        const water = K.paint('#44b9c0'), foam = K.paint('#a8e6cd');
        for (const i of [-1, 1]) {
            bank(P.sand, i * 2.4, 0, 2.32, 3.72, 1.08, 0, 0.36);
            bank(P.top, i * 2.64, -0.9, 1.85, 2.06, 1.02, 0.32, 0.36);
            piece('palm', i * 2.92, 0.7, -1.14, 0.75 + R() * 0.2, { lean: F.a + (i < 0 ? Math.PI : 0) });
            if (detail) piece('fern', i * 2.17, 0.83, 0.91, 1.33);
            lump(P.rock, i * 1.2, 0.26, -2.22, 1.83, 1.34 + R(), 1.38);
        }
        if (crossing) {
            for (const [y1, z1, y2, z2, w1, w2] of [[1.04, -1.12, 0.34, -0.91, 0.37, 0.45], [0.34, -0.91, -0.06, 2.4, 0.45, 1.13]]) {
                face(water, [[-w1, y1, z1], [w1, y1, z1], [w2, y2, z2], [-w2, y2, z2]], 0, 0.7, 0.7);
                for (const i of [-1, 1]) face(foam, [[i * w1 * 0.8, y1 + 0.012, z1 + 0.012], [i * w1, y1 + 0.012, z1 + 0.012], [i * w2 * 0.7, y2, z2]], 0, 0.7, 0.7);
            }
            for (const j of [-0.49, 0.49]) {
                for (const i of [-1.86, 1.86]) rod(P.bark, [i, 0.34, j], [i, 2.33, j], 0.1, 0.085, 5, true);
                for (let i = -2; i < 2; i++) {
                    const point = k => [k * 0.93, 1.72 + k * k * 0.107, j];
                    rod(P.rope, point(i), point(i + 1), 0.046, 0.046, 3);
                    if (detail && i > -2) rod(P.rope, point(i), [i * 0.93, 0.89 + i * i * 0.107, j], 0.023, 0.023, 3);
                }
            }
            for (let i = -6; i <= 6; i++) {
                const h = 0.84 + i * i * 0.012;
                block(i & 1 ? P.bark : P.bark2, i * 0.33, 0, h, h + 0.095, 0.311, 1.18, (R() - 0.5) * 0.025, true);
            }
            wash(0, 2.11, 0.88);
        } else {
            for (let j = 0; j < 4; j++) for (let i = -3; i <= 3; i++) {
                if (i === 0 || j > 3.6 - Math.abs(i) * 0.6 + R() * 0.5) continue;
                block(i % 2 ? P.stone : K.shade(P.stone, 0.82), i * 0.93, -0.75, 0.87 + j * 0.64, 1.5 + j * 0.64, 0.91, 0.82, (R() - 0.5) * 0.035);
            }
            block(P.stone, 0, -0.75, 3.42, 3.94, 3.1, 0.84, 0.078, true);
            for (let i = 0; i < 3; i++) block(P.stone, 0, 0.8 - i * 0.45, -0.16, 0.24 + i * 0.29, 2.8 - i * 0.23, 0.56);
            if (detail) piece('fern', -1, 3.87, -0.75, 1.1);
        }
    }
    group('crossing', 5.85, 7, F => reef(F, true), { sea: true });
    group('terrace', 5.85, 7, F => reef(F, false), { sea: true });

    function brightwork(F, length, w) {
        const { rod, P, detail, block, R } = F;
        const seam = R() < 0.56 ? P.rope : P.white;
        for (const side of [-1, 1]) {
            let last;
            for (const t of [0, 0.2, 0.45, 0.7, 1]) {
                const half = (t < 0.62 ? 0.62 * Math.pow(Math.sin(Math.PI / 2 * t / 0.62), 0.75) : 0.62 - (t - 0.62) * 0.36) * length / 2.7;
                const here = [(t - 0.5) * length, 0.493, side * half];
                if (last) {
                    rod(seam, last, here, 0.055, 0.055, 4);
                    if (detail) {
                        const lower = p => [p[0], 0.214, p[2] * 0.804];
                        rod(P.white, lower(last), lower(here), 0.032, 0.032, 3);
                    }
                }
                last = here;
            }
        }
        block(P.planks, 0, 0, 0.29, 0.53, length * 0.54, w);
    }
    group('trawler', 3.59, 3.71, F => {
        const { K, P, rod, block, at, a, scale, R, wash, flag } = F;
        boat(K, P, ...at(0, -0.055, 0), a, 6.31 * scale, R);
        brightwork(F, 6.31, 1.51);
        block(P.white, 0.58, 0, 0.52, 1.13, 2.06, 1.69);
        block(P.iron, 0.58, 0, 1.13, 1.95, 1.97, 1.61);
        for (const j of [-1, 0, 1]) block(P.window, 0.58 + 0.61 * j, 0, 1.26, 1.81, 0.452, 1.66);
        block(P.hulls[0], 0.58, 0, 1.94, 2.12, 2.31, 1.9, 0, true);
        rod(P.iron, [1.21, 2.08, 0], [1.21, 2.72, 0], 0.15, 0.14, 6, true);
        rod(P.wood, [-1.03, 0.28, 0], [-1.03, 3.34, 0], 0.084, 0.057);
        rod(P.rope, [-1.03, 3.22, 0], [-2.95, 0.47, 0], 0.029, 0.029, 3);
        block(P.crate, -1.44, 0, 0.53, 1.21, 0.72, 0.72, 0.047);
        flag(-1.03, 0, 3.02, P.hulls[1]); wash(0, 1.28, 0.99);
    }, { sea: true });
    group('cutter', 3.84, 7.2, F => {
        const { K, P, rod, face, at, a, scale, R, wash, detail, flag, block } = F;
        boat(K, P, ...at(0, -0.055, 0), a, 6.6 * scale, R);
        brightwork(F, 6.6, 1.38);
        block(P.wood, 0.59, 0, 0.51, 0.96, 1.5, 1.16);
        block(P.white, 0.59, 0, 0.96, 1.04, 1.63, 1.28);
        block(P.iron, 0.59, 0, 0.68, 0.9, 1.22, 1.19);
        rod(P.wood, [-0.32, 0.29, 0], [-0.32, 6.56, 0], 0.079, 0.048, 6);
        rod(P.wood, [-0.55, 1.3, 0], [2.72, 1.14, 0.55], 0.048, 0.04);
        const canvas = K.paint(['#fff0c2', '#e6905c', '#e0d9bd', '#76b2cf'][Math.floor(R() * 4)], { both: true });
        const hem = t => [-0.3 + 2.9 * t, 1.34 - 0.13 * t, 0.05 + t * 0.47 + Math.sin(t * Math.PI) * 0.43];
        for (let i = 0; i < 5; i++) {
            const l = i / 5, r = l + 0.2, tip = [-0.36, 6.04, 0.04];
            face(canvas, [tip, hem(l), hem(r)], 0.38 - l, 0.29, 0.87);
            if (detail) rod(P.rope, tip, hem(l), 0.009, 0.015, 3);
        }
        face(P.pickets, [[-0.54, 5.82, 0], [-0.76, 1.56, 0.05], [-2.94, 0.87, 0]], 0, 0.24, 0.96);
        if (detail) for (const i of [-1, 1]) rod(P.rope, [-0.32, 6.23, 0], [i * 3.14, 0.48, 0], 0.016, 0.016, 3);
        flag(-0.32, 0, 6.02, P.hulls[0]); wash(-0.08, 1.38, 1.15);
    }, { sea: true });
    function dock(F, shed, distant) {
        const { P, block, rod, piece, face, R, roof, detail, wash } = F;
        const h = distant ? 1.35 : 0.86;
        block(P.wood, 0, 0, h - 0.29, h, 7.8, shed ? 4.4 : 2.2);
        for (const u of [-3.63, 0, 3.63]) for (const v of [-1, 1]) {
            const w = v * (shed ? 2.1 : 1.04);
            rod(P.wet, [u, -0.24, w], [u, h + 0.43, w], 0.149, 0.134, 5, true);
            if (detail) rod(P.rope, [u, h + 0.15, w], [u, h + 0.28, w], 0.153, 0.15, 6);
        }
        if (shed) {
            const wh = h + 2.65 + (distant ? 2.2 : R()), w = distant ? 3.17 : 2.48;
            const paint = F.K.shade(P.planks, [1.76, 1.74, 1.66]);
            block(paint, 0, -0.5, h, wh, w * 2, 2.58);
            roof(0, -0.5, w + 0.2, 1.54, wh - 0.08, 1.34);
            block(P.wood, 0, -0.5, wh + 1.21, wh + 1.38, 2 * w + 0.49, 0.17);
            block(P.wood, 0, 1.012, wh - 0.22, wh - 0.064, 2 * w + 0.41, 0.13);
            for (const i of [-1, 1]) {
                face(P.planks, [[i * w, wh, -1.79], [i * w, wh, 0.79], [i * w, wh + 1.26, -0.5]], i, 0, 0);
                block(P.wood, i * (w - 0.09), 0.83, h, wh, 0.14, 0.12);
                for (let j = 0; j < (distant ? 2 : 1); j++) {
                    const y = h + 1.51 + j * 1.83, u = i * 1.56;
                    block(P.iron, u, 0.827, y - 0.1, y + 0.85, 0.91, 0.102);
                    block(P.window, u, 0.88, y, y + 0.73, 0.72, 0.05);
                    if (detail) {
                        block(P.wood, u, 0.913, y, y + 0.74, 0.066, 0.045);
                        block(P.wood, u, 0.929, y + 0.34, y + 0.4, 0.74, 0.044);
                        block(P.wood, u, 0.94, y - 0.15, y - 0.038, 1.11, 0.23);
                    }
                }
            }
            block(P.iron, 0, 0.84, h, h + 2.3, 1.83, 0.13);
            if (detail) {
                const timber = F.K.shade(P.planks, 2.8);
                for (const i of [-1, 1]) {
                    block(timber, i * 0.421, 0.921, h, h + 2.21, 0.817, 0.078);
                    block(P.wood, i * 0.88, 0.976, h, h + 2.39, 0.12, 0.151);
                    rod(P.wood, [i * 0.76, h + 0.14, 0.993], [i * 0.079, h + 2.11, 0.993], 0.083, 0.083, 4);
                    rod(P.wood, [i * w, h - 0.087, 1.96], [i * (w - 0.53), -0.107, 1.96], 0.107, 0.094, 4);
                    for (const hh of [0.19, 2.01]) block(P.iron, i * 0.54, 1.079, h + hh, h + hh + 0.084, 0.72, 0.07);
                }
                block(P.wood, 0, 0.97, h + 2.28, h + 2.41, 2.17, 0.205);
                for (let i = 0; i < 3; i++) {
                    const top = h + 0.95 + i * 0.011;
                    rod(P.drum, [1.31 + 0.64 * i, h, 1.47], [1.31 + 0.64 * i, top, 1.47], 0.294, 0.291, 7, true);
                }
            }
            if (distant) block(P.brick, 1.84, -0.67, wh + 0.25, wh + 2.37, 0.52, 0.48);
        }
        if (!distant) {
            for (let i = 0; i < 3; i++) block(P.crate, -2.39 + i * 0.74, shed ? 1.42 : 0, h, h + 0.71 + 0.013 * i, 0.7, 0.7, i * 0.025);
            block(P.crate, -1.97, shed ? 1.42 : 0.04, h + 0.721, h + 1.38, 0.66, 0.66, 0.17);
            if (!shed) {
                piece('pile', 2.55, 0, 1.91, 1);
                boat(F.K, P, ...F.at(1.13, -0.045, 2.11), F.a, 2.53 * F.scale, R);
                rod(P.rope, [1.87, 0.46, 2.11], [2.55, 0.76, 1.91], 0.028, 0.028, 3);
            }
        }
        if (detail) wash(-1.34, 2.64, 1.51);
    }
    group('jetty', 4.8, 2.35, F => dock(F, false, false), { sea: true });
    group('quay', 4.8, 6, F => dock(F, true, false), { sea: true });
    group('port', 4.8, 8.5, F => dock(F, true, true), { sea: true });


    function truss(F, from, to, h, w, n) {
        const { rod, P } = F;
        for (const i of [-1, 1]) rod(P.metal, [from[0] + i * w, from[1] + i * h, from[2]], [to[0] + i * w, to[1] + i * h, to[2]], 0.084, 0.084, 4);
        const p = i => {
            const f = i / n, d = i & 1 ? 1 : -1;
            return [from[0] * (1 - f) + to[0] * f + d * w, from[1] * (1 - f) + to[1] * f + d * h, from[2]];
        };
        for (let i = 0; i < n; i++) {
            const a = p(i), b = p(i + 1), inset = i % 2 ? 0.03 : -0.03;
            a[2] += inset; b[2] += inset;
            rod(P.band, a, b, 0.052, 0.052, 3);
        }
    }
    group('gantry', 3.85, 11, F => {
        const { P, block, rod, R, detail } = F, h = 7.2 + R() * 3.5;
        block(P.concrete, 0, 0, -0.15, 0.22, 6.2, 3.7);
        for (const d of [-0.84, 0.84]) truss(F, [-1.2, 0.21, d], [-1.2, h, d], 0, 0.87, 5);
        for (let i = 1; i <= 3; i++) block(P.white, -1.2, 0, h * i / 3, h * i / 3 + 0.27, 2.28, 2.14, 0, true);
        block(P.band, 0.84, 0, h + 0.28, h + 0.68, 4.89, 1.21, 0, true);
        rod(P.wire, [-1.85, h + 1.63, 0], [3.12, h + 0.53, 0], 0.038);
        rod(P.metal, [-1.85, h + 0.15, 0], [-1.85, h + 1.66, 0], 0.112);
        block(P.lamp, -1.85, 0, h + 1.66, h + 1.85, 0.25, 0.25);
        if (detail) {
            rod(P.iron, [2.82, h + 0.32, 0], [2.82, h * 0.47, 0], 0.019);
            block(P.band, 2.82, 0, h * 0.47 - 0.31, h * 0.47, 0.32, 0.28, 0, true);
            block(P.crate, 1.8, 0, 0.22, 1.35, 1.38, 1.38);
        }
    });
    group('control', 3.2, 12, F => {
        const { K, P, turned, block, rod, R } = F, h = 5.8 + R() * 2.5;
        const glass = K.paint('#387db2', { glow: true });
        turned(P.white, 0, 0, [[-0.22, 1.92], [0.35, 1.91], [0.36, 1.25], [h - 0.86, 0.99],
            [h, 1.92], [h + 0.25, 1.94], [h + 1.55, 2.33], [h + 1.64, 2.53], [h + 1.96, 2.54], [h + 2.16, 1.2]],
        [P.metal, P.concrete, P.white, P.metal, P.band, glass, P.white, P.white, P.metal], 10);
        for (let i = 0; i < 10; i++) {
            const t = i * TAU / 10, c = Math.cos(t), s = Math.sin(t);
            rod(P.metal, [1.94 * c, h + 0.22, 1.94 * s], [2.33 * c, h + 1.58, 2.33 * s], 0.052, 0.063, 4);
        }
        rod(P.metal, [0, h + 2, 0], [0, h + 3.7, 0], 0.11, 0.065);
        block(P.lamp, 0, 0, h + 3.7, h + 3.85, 0.17, 0.17);
        block(P.band, 0, 1.17, 0.38, 2.28, 0.86, 0.19);
    });
    group('rover', 2.58, 3, ({ K, P, block, rod, face }) => {
        block(P.iron, 0, 0, 0.42, 0.78, 3.22, 1.4);
        block(P.white, 0, 0, 0.77, 1.12, 3.51, 1.58);
        block(P.metal, 0.65, 0, 1.12, 1.89, 1.52, 1.44);
        block(K.paint('#295677', { glow: true }), 0.65, 0, 1.34, 1.85, 1.57, 1.46);
        block(P.white, 0.65, 0, 1.89, 2, 1.66, 1.54);
        block(P.band, -0.84, 0, 1.12, 1.61, 1.1, 1.32);
        rod(P.iron, [-0.43, 1.49, -0.41], [-0.6, 2.9, -0.41], 0.038, 0.021);
        for (const i of [-1, 1]) {
            block(P.lamp, 1.77, i * 0.55, 0.87, 1.03, 0.07, 0.26);
            for (const u of [-1.26, 0, 1.26]) {
                rod(P.iron, [u, 0.45, 0.6 * i], [u, 0.45, 1.03 * i], 0.46, 0.46, 8, true);
                rod(P.white, [u, 0.45, 1.02 * i], [u, 0.45, 1.07 * i], 0.24, 0.21, 6, true);
            }
            face(K.shade(P.ground, 0.54), [[-2.19, 0.021, 0.65 * i], [1.62, 0.021, 0.65 * i], [1.62, 0.021, i], [-2.07, 0.021, i]]);
        }
    });
    group('depot', 4.8, 5.4, F => {
        for (const i of [-1, 1]) {
            F.piece('tank', i * 2.39, 0, 0, 1);
            F.rod(F.P.metal, [i * 2.39, 2.42, 0], [i * 2.39, 2.42, 1.88], 0.144);
        }
        F.rod(F.P.metal, [-2.39, 2.42, 1.88], [2.39, 2.42, 1.88], 0.147);
        truss(F, [-1.6, 2.7, 1.89], [1.6, 2.7, 1.89], 0.23, 0, 5);
    });

    function satellite(F) {
        const { K, P, face, rod, turned, detail, R } = F;
        const cells = K.paint('#27338f', { both: true }), blue = K.paint('#325dae', { both: true });
        const tilt = (R() - 0.5) * 0.68;
        const shell = K.shade(P.metal, 1.52);
        turned(P.white, 0, 0, [[-1.41, 0.24], [-0.95, 0.65], [-0.53, 0.66], [-0.42, 0.69], [0.75, 0.69], [0.86, 0.67], [1.37, 0.33]],
            [P.metal, shell, P.band, shell, P.glow, P.metal], 12);
        rod(P.metal, [0, 0.22, 0.42], [0, 0.22, 0.86], 0.51, 0.46, 12, true);
        rod(P.iron, [0, 0.22, 0.83], [0, 0.22, 0.91], 0.36, 0.36, 12, true);
        rod(P.glow, [0, 0.22, 0.91], [0, 0.22, 0.96], 0.24, 0.21, 12, true);
        rod(P.white, [0, 1.79, 0], [0, 2.18, 0], 0.09, 0.62, 11);
        rod(P.iron, [0, 1.34, 0], [0, 2.3, 0], 0.07, 0.03);
        rod(P.glow, [0, 2.26, 0], [0, 2.41, 0], 0.08, 0.043, 5, true);
        for (const sign of [-1, 1]) {
            const pt = (d, t) => [d * sign - t * tilt, d * sign * tilt + t, -t * 0.36];
            rod(P.metal, pt(0.43, 0), pt(4.44, 0), 0.09, 0.05);
            for (let i = 0; i < 4; i++) {
                const l = 1.02 + i * 0.82;
                for (const j of [-1, 1]) face(i % 2 ? cells : blue, [pt(l, j * 0.06), pt(l + 0.77, j * 0.06), pt(l + 0.77, j * 0.93), pt(l, j * 0.93)], 0, 0.42, 0.91);
            }
            if (detail) {
                for (const j of [-1, 1]) rod(P.white, pt(1.02, j * 0.94), pt(4.25, j * 0.94), 0.029, 0.029, 3);
                for (let j = 0; j <= 4; j++) rod(P.rope, pt(1 + j * 0.82, -0.93), pt(1 + j * 0.82, 0.93), 0.03, 0.03, 3);
                for (let j = -3; j <= 3; j++) if (j) rod(P.wire, pt(1.01, j * 0.23), pt(4.28, j * 0.23), 0.011, 0.011, 3);
            }
        }
    }
    group('relay', 5, 5, satellite);
    group('shard', 1.04, 1.43, ({ lump, K, P, R }) => lump(K.shade(P.rock, R() < 0.5 ? [1.14, 0.83, 1.49] : [1.75, 1.46, 1.22]), 0, 0, 0, 0.83, 0.36 + R() * 0.54, 0.57, 0.37));

    function ridge(F, count) {
        const { K, P, R, turned } = F;
        for (let i = 0; i < count; i++) {
            const h = i ? 2.2 + R() * 3 : 4.5 + R() * 3.75;
            const r = i ? 0.64 + R() * 0.36 : 1.47;
            turned(P.rock, [0, -2.14, 2.33][i], -0.6 + i * 0.44, [[-0.19, r * 1.55], [h * 0.34, r], [h * 0.4, r * 0.9],
                [h * 0.86, r * 0.67], [h, r * 0.3]], [P.rockTop, K.shade(P.rock, 1.55), P.rock, P.rockTop], 7, 0.25);
        }
    }
    group('rift', 4.4, 8.2, F => ridge(F, 3));
    group('vein', 3.9, 8.2, F => {
        ridge(F, 2);
        F.bank(F.P.ground, 1.64, 0.4, 1.54, 1.33, 0.52);
        for (let i = 0; i < 4; i++) F.piece('crystals', -0.72 + i * 0.91, 0, 1.47, 0.67 + F.R() * 0.33);
    });
    group('excavation', 4.32, 4.5, F => {
        const { P, rod, block } = F;
        truss(F, [-3.15, 3.45, 0], [3.15, 3.45, 0], 0.55, 0, 7);
        for (const i of [-1, 1]) {
            for (const v of [-1, 1]) rod(P.metal, [i * 2.45, -0.08, v * 1.21], [i * 2.45, 3.94, 0], 0.155, 0.101);
            block(P.glow, i * 2.45, 0, 3.91, 4.17, 0.36, 0.36);
        }
        rod(P.iron, [0, 3.81, 0], [0, 1.76, 0], 0.058);
        block(P.metal, 0, 0, 1.24, 1.86, 1.35, 1.06, 0, true);
        block(P.band, 0, 0, 1.83, 1.94, 1.43, 1.12);
        F.piece('stones', 0.64, 0, 0.82, 1.56);
    });

    function obelisk(F, u, v, h) {
        const { P, turned } = F;
        turned(P.stone, u, v, [[-0.07, 0.87], [0.47, 0.87], [0.61, 0.58], [h * 0.66, 0.41], [h * 0.69, 0.43], [h * 0.77, 0.69], [h * 0.81, 0.66], [h, 0]],
            [P.stone, P.stone, P.stone, P.glow, P.stone, P.glow2, P.stone], 6);
    }
    group('spireGarden', 4.22, 11, F => {
        obelisk(F, 0, -1, 9 + F.R() * 2);
        for (const i of [-1, 1]) obelisk(F, 2.47 * i, 0.55, 4 + F.R() * 2);
        if (F.detail) F.piece('mushroom', 0.56, 0, 1.91, 0.9);
    });
    group('arcade', 3.77, 5.3, F => {
        const { P, block, turned, rod } = F;
        for (let i = -1; i <= 1; i++) {
            const u = i * 2.48;
            turned(P.stone, u, 0, [[-0.11, 0.71], [0.48, 0.71], [0.76, 0.39], [4, 0.33], [4.09, 0.55], [4.47, 0.58]],
                [P.stone, P.glow2, P.stone, P.glow, P.stone], 7);
            if (i < 1) {
                block(P.stone, u + 1.24, 0, 4.46, 4.97, 2.45, 1.32, 0, true);
                for (const sign of [-1, 1]) rod(P.stone, [u + 1.24 + sign * 1.22, 3.25, 0], [u + 1.24 + sign * 0.29, 4.58, 0], 0.28, 0.224, 5);
            }
        }
        if (F.detail) F.piece('alienplant', -2.09, 0, 1.04, 0.89);
    });
    group('springCourt', 3.84, 4.7, F => {
        const { P, piece, turned } = F;
        turned(P.stone, 0, 0, [[-0.16, 2.3], [0.27, 2.3], [0.33, 2.09], [0.23, 1.92]], [P.stone, P.stone, P.glow2], 12);
        obelisk(F, -0.21, -0.49, 4.7);
        for (const i of [-1, 1]) piece('mushroom', i * 2.56, 0, 0.22, 0.81);
    });


    function lodge(F, stone) {
        const { K, P, R, block, face, roof, piece, detail } = F;
        const wall = stone ? P.stone : P.walls[Math.floor(R() * P.walls.length)], h = 2.86 + R() * 0.71;
        const tile = stone ? K.paint('#433560', { both: true }) : R() < 0.5 ? P.roof : K.paint('#5f717e', { both: true });
        block(wall, 0, -0.51, -0.14, h, 5.45, 3.74);
        roof(0, -0.51, 3.1, 2.13, h - 0.11, 1.92, tile);
        block(stone ? P.stone : P.brick, -1.78, -1, h, h + 2.61, 0.64, 0.65);
        block(P.iron, -1.78, -1, h + 2.62, h + 2.79, 0.76, 0.79);
        block(P.planks, 0, 1.4, 0, 2.23, 1.3, 0.15);
        block(stone ? P.wood : P.door, 0, 1.5, 0, 2.06, 1.01, 0.066);
        block(P.window, 0, 1.542, 1.45, 1.87, 0.49, 0.03);
        block(P.stone, 0, 1.78, -0.07, 0.18, 1.6, 0.62);
        for (const sign of [-1, 1]) {
            const u = sign * 1.68;
            face(wall, [[sign * 2.725, h, -2.38], [sign * 2.725, h, 1.36], [sign * 2.725, h + 1.81, -0.51]], sign, 0, 0);
            block(P.planks, u, 1.41, 0.92, 2.43, 1.08, 0.18);
            block(P.window, u, 1.49, 1.04, 2.31, 0.88, 0.091);
            block(P.wood, u, 1.54, 1, 2.34, 0.081, 0.065);
            block(P.wood, u, 1.55, 1.78, 1.88, 0.96, 0.068);
            block(P.planks, 2.67 * sign, 1.4, 0, h, 0.18, 0.22);
            if (detail) {
                block(P.wood, u, 1.65, 0.78, 1, 1.31, 0.31);
                piece('flowers', u, 0.91, 1.74, 0.56);
                piece('bush', u, 0, 2.14, 0.77);
            }
        }
        if (detail) roof(0, 1.76, 0.93, 0.49, 2.19, 0.55, tile);
    }
    group('lodge', 4.48, 6.5, F => lodge(F, true));
    group('cottage', 4.48, 6.5, F => lodge(F, false));
    group('orchard', 4.85, 6.2, F => {
        const { K, P, R, piece, lump, detail } = F;
        for (const i of [-1, 1]) {
            piece('tree', i * 2.29, 0, i * 0.9 - 0.94, 0.94);
            if (detail) {
                lump(P.bush, i * 2.29, 2.94, i * 0.9 + 0.34, 0.91, 0.68, 0.7);
                for (let j = -1; j <= 1; j++) lump(K.paint('#fb6546'), 2.29 * i + j * 0.42, 2.81 + R() * 0.43, i * 0.9 + 0.79, 0.1, 0.12, 0.1, 0.08);
            }
        }
        piece('picket', 0, 0, 1.91, 1, { len: 5.7, yaw: F.a });
        piece('flowers', -1.07, 0, 3.07, 0.82);
    });
    function trellis(F, castle) {
        const { P, R, block, lump, piece, rod, detail } = F;
        const upright = castle ? P.stone : P.paint;
        for (const i of [-1, 1]) {
            for (const j of [-1, 1]) {
                block(upright, i * 1.86, j * 1.1, -0.05, 2.56, 0.2, 0.18);
                rod(upright, [i * 1.86, 1.86, j * 1.1], [i * 1.22, 2.57, j * 1.1], 0.079, 0.076, 4);
            }
            block(upright, 0, i * 1.1, 2.56, 2.79, 4.55, 0.24, 0, true);
            if (detail) piece(castle ? 'cypress' : 'flowers', i * 1.86, 0, 1.83, 0.8);
        }
        for (let i = -3; i <= 3; i++) block(upright, i * 0.67, 0, 2.78, 2.95, 0.104, 3.02, 0, true);
        for (let i = 0; i < 7; i++) {
            const u = (i - 3) * 0.58, v = R() - 0.09;
            lump(i & 1 ? P.bush : P.bush2, u, 2.96, v, 0.77, 0.59, 1.04);
            if (detail) for (let j = 0; j < 2; j++) lump(P.blooms[(i + j) % P.blooms.length], u + j * 0.21, 2.41 + R() * 0.4, v + 0.79, 0.13, 0.18, 0.12);
        }
        block(P.planks, 0, -0.55, 0.43, 0.55, 2.68, 0.56, 0, true);
        for (const i of [-1, 1]) block(P.planks, i * 1.16, -0.55, -0.07, 0.45, 0.19, 0.42);
    }
    group('arbour', 3.7, 4, F => trellis(F, true));
    group('pergola', 3.7, 4, F => trellis(F, false));
    group('well', 3.74, 3.8, F => {
        const { P, turned, block, rod, roof, piece } = F;
        turned(P.stone, 0, 0, [[-0.12, 1.26], [0.17, 1.26], [0.19, 1.07], [1, 1.07], [1.04, 1.17], [1.27, 1.17],
            [1.28, 0.88], [0.85, 0.86]], [P.stone, P.stone, P.stone, P.stone, P.stone, P.stone, P.iron], 12);
        for (const i of [-1, 1]) {
            block(P.wood, i * 1.01, 0, 1.26, 2.98, 0.16, 0.26);
            piece('cypress', i * 2.24, 0, -1.13, 1.24);
        }
        rod(P.wood, [-1.45, 2.24, 0], [1.38, 2.24, 0], 0.085, 0.085, 7, true);
        rod(P.rope, [-0.46, 2.24, 0], [0.46, 2.24, 0], 0.15, 0.15, 8, true);
        rod(P.rope, [0.14, 2.24, 0.14], [0.14, 1.26, 0.14], 0.022);
        turned(P.wood, 0.14, 0.14, [[1.21, 0.21], [1.53, 0.25], [1.61, 0.24]], [P.wood, P.iron], 8);
        roof(0, 0, 1.56, 1.21, 2.63, 0.98);
        if (F.detail) piece('flowers', -1.61, 0, 1.1, 0.88);
    });
    group('grove', 4.7, 11, F => {
        const { P, R, piece, bank } = F;
        bank(P.ground, 0, 0, 4.5, 3.9, 1.05);
        for (let i = -1; i <= 1; i++) {
            const h = 0.48 + (i ? 0 : 0.36);
            piece('conifer', i * 2.55, h, i === 0 ? -0.84 : 0.51, (i ? 0.74 : 1.1) + R() * 0.43);
        }
    });
    function tower(F, u, v, h, size) {
        const { P, K, turned, face, block, flag, R, detail } = F;
        const m = K.shade(P.stone, 1.32), pale = K.shade(P.stone, 1.93);
        const roof = K.shade(P.stone, [0.31, 0.43, 1.13]), trim = K.paint('#cc994c');
        const n = detail ? 14 : 10, span = Math.PI / n, radius = size * Math.cos(span);
        const spire = 2.8 + R() * 2.86;
        turned(m, u, v, [[-0.27, size * 1.23], [h * 0.36, size], [h - 3.46, size], [h - 3.38, size * 1.07],
            [h - 3.18, size * 1.065], [h - 3.14, size], [h - 1.14, size], [h - 0.77, size * 1.12],
            [h - 0.54, size * 1.13], [h - 0.51, size * 1.08], [h, size * 1.09], [h + 0.031, size * 1.31],
            [h + 0.21, size * 1.29], [h + spire * 0.28, size * 0.88], [h + spire * 0.74, size * 0.3], [h + spire, 0]],
        [m, m, pale, pale, m, m, m, pale, m, m, P.iron, trim, roof, roof, roof], n);
        for (let i = 0; i < n; i++) {
            const a = TAU * (i + 0.5) / n, sn = Math.sin(a), cs = Math.cos(a);
            if (!detail && sn < -0.3) continue;
            const at = (w, y, d) => [u + cs * (radius + d) - sn * w, h + y, v + sn * (radius + d) + cs * w];
            const light = R() > 0.3 ? P.window : K.paint('#354173');
            if (detail) {
                const p = at(0, 0, 0.063);
                block(m, p[0], p[2], h - 1.42, h - 0.81, 0.24, 0.22, a);
            }
            if ((i & 1) && i !== n - 1) continue;
            const arch = (paint, w, bottom, t, d) => face(paint, [at(-w, bottom, d), at(w, bottom, d), at(w, t - 0.42, d),
                at(w * 0.58, t - 0.14, d), at(0, t, d), at(-w * 0.58, t - 0.14, d), at(-w, t - 0.42, d)], cs, 0, sn);
            if (detail) {
                arch(pale, 0.351, -3.06, -1.41, 0.012);
                arch(P.iron, 0.278, -2.98, -1.52, 0.028);
            }
            arch(light, 0.211, -2.91, -1.57, 0.048);
            if (detail) {
                face(P.iron, [at(-0.026, -3, 0.064), at(0.026, -3, 0.064), at(0.026, -1.55, 0.064), at(-0.026, -1.55, 0.064)], cs, 0, sn);
                face(P.iron, [at(-0.24, -2.18, 0.078), at(0.24, -2.18, 0.078), at(0.24, -2.12, 0.078), at(-0.24, -2.12, 0.078)], cs, 0, sn);
            }
        }
        turned(trim, u, v, [[h + spire - 0.28, 0.097], [h + spire + 0.08, 0.14], [h + spire + 0.25, 0]], 0, 6);
        flag(u, v, h + spire + 0.07, P.hulls[0]);
    }
    group('turret', 3.29, 18.5, F => tower(F, 0, 0, 9.9 + F.R() * 3.6, 2.28));
    group('curtain', 5.68, 15.6, F => {
        const { P, R, block } = F, h = 5.91 + R() * 2;
        block(P.stone, 0, 0, -0.18, h, 7.14, 1.4);
        for (let i = -2; i <= 2; i++) block(P.stone, i * 0.91, 0, h, h + 0.81, 0.55, 1.26);
        for (const i of [-1, 1]) tower(F, i * 3.55, 0, h + 1.34 + R() * 1.67, 1.43);
    });

    /** The place's paints: its own colours and textures (look.kit.land), the rest as below. */
    function paintsOf(K, L, kit) {
        const t = (tex, col, tile, tint) => (tex ? { tex: tex, col: col, tile: tile || 2, tint: tint } : col);
        const O = kit.outside || {};
        const leaf = L.leaf || '#3c7d32', leaf2 = L.leaf2 || '#4f9440';
        const P = {
            leaf: K.paint(leaf, { both: true }), leaf2: K.paint(leaf2, { both: true }),
            fern: K.paint(L.fern || leaf2, { both: true }), fern2: K.paint(L.fern2 || leaf, { both: true }),
            stem: K.paint(L.stem || '#4a6a2a', { both: true }),
            bark: K.paint(L.bark || '#6a5038'), bark2: K.paint(L.bark2 || L.bark || '#7c6248'),
            nut: K.paint(L.nut || '#6a5030'),
            crown: K.paint(t(L.crown, L.crownCol || leaf, 1.4, L.crownTint)), crown2: K.paint(t(L.crown, L.crownCol || leaf2, 1.4, L.crownTint2 || L.crownTint)),
            needles: K.paint(t(L.crown, L.needles || '#2c4a2c', 1.2, L.needlesTint || '#9fb09a')), needles2: K.paint(t(L.crown, L.needles2 || '#24402a', 1.2, L.needlesTint2 || '#8a9e88')),
            bush: K.paint(t(L.bush, L.bushCol || leaf, 1.2, L.bushTint)), bush2: K.paint(t(L.bush, L.bushCol2 || leaf2, 1.2, L.bushTint2 || L.bushTint)),
            hedge: K.paint(t(L.hedge || L.bush, L.bushCol || leaf, 1.2, L.hedgeTint || L.bushTint)),
            scrub: K.paint(L.scrub || '#7a7440'), scrub2: K.paint(L.scrub2 || '#8a6a3c'), twig: K.paint(L.twig || '#6a5440', { both: true }),
            rock: K.paint(t(L.rock, L.rockCol || '#7a7466', 2.2, L.rockTint)),
            rockTop: K.paint(t(L.rockTopTex || L.rock, L.rockCol || '#7a7466', 3, L.rockTopTint || L.rockTint)),
            stone: K.paint(t(L.stone, L.stoneCol || '#8a8478', 1.4, L.stoneTint)),
            ground: K.paint(t(O.ground, L.groundCol || '#7a6a50', O.tile || 3)), groundDark: K.paint(t(O.ground, L.groundCol || '#7a6a50', O.tile || 3, '#b8b0c0')),
            sand: K.paint(t(L.sand, '#d8c38c', 3)), sandWet: K.paint(t(L.sand, '#b8a578', 3, '#c8bca0')), top: K.paint(t(L.top, '#4a6a30', 3)),
            glow: K.paint(L.glow || kit.crystal || '#8fe8ff', { glow: true }), glow2: K.paint(L.glow2 || L.glow || kit.crystal || '#8fe8ff', { glow: true }),
            stalk: K.paint(L.stalk || '#3a6a7a'), cap: K.paint(L.cap || '#c45ad8'), cap2: K.paint(L.cap2 || L.cap || '#8a5ad8'),
            soil: K.paint(L.soil || '#4a3326'), blooms: (L.blooms || ['#ff6f9a', '#ffd84a', '#ffffff', '#b77cff', '#ff8a3a']).map(c => K.paint(c, { both: true })),
            concrete: K.paint(t(L.concrete, '#b8b0a4', 2)), white: K.paint(L.white || '#e8e6e0'), band: K.paint(L.stripe || '#d8692c'),
            metal: K.paint(t(L.metal, '#9aa0a6', 2)), wire: K.paint('#8a9096'), lamp: K.paint(L.lamp || kit.light && kit.light.glow || '#fff4dc', { glow: true }),
            crate: K.paint(t(L.crate || kit.crate, '#9a7a4a', 0.8)), drum: K.paint(t(L.drum || kit.barrel, '#4a6a8a', 1)),
            paint: K.paint(L.pickets || '#f2f0e8'), pickets: K.paint(L.pickets || '#f2f0e8', { both: true }),
            planks: K.paint(t(L.wood, '#8a6a48', 1.6, L.woodTint)), roof: K.paint(L.roof || '#7a4a3a', { both: true }), door: K.paint(L.door || (kit.door && kit.door.color) || '#4f7fa8'),
            walls: (L.walls || ['#e8d8c0', '#d8c8a8', '#c8d8e0']).map(c => K.paint(typeof c === 'string' && c.indexOf('/') > 0 ? { tex: c, col: '#c87a5a', tile: 2 } : c)),
            brick: K.paint(t(L.brick, '#a05a40', 1.5)), window: K.paint(L.window || '#ffd890', { glow: true }),
            iron: K.paint(L.iron || '#2a2a30'), pool: K.paint(t(O.ground, L.groundCol || '#5a6a50', O.tile || 3, L.pool || '#ffd9a0')),
            wood: K.paint(t(L.wood, '#6a5038', 1.2, L.woodTint)), wet: K.paint(t(L.wood, '#3a3028', 1.2, '#6a6a5a')), rope: K.paint(L.rope || '#b89a62'),
            red: K.paint('#c8402e'), green: K.paint('#3a8a4a'), sail: K.paint('#efe8d8'),
            hulls: (L.hulls || ['#b4432c', '#2f5f8a', '#e6dfcf', '#3a7a5a']).map(c => K.paint(c, { both: true })), hullLow: K.paint(L.hullLow || '#e6dfcf', { both: true }),
            inside: K.paint('#8a6440', { both: true }), seat: K.paint('#8a6440')
        };
        if (L.poolLight) P.pool = K.paint(t(O.ground, L.groundCol || '#5a6a50', O.tile || 3, L.poolLight));
        return P;
    }

    /** Picks a kind by weight from a list { kind: weight } (only the kinds `ok` lets through). */
    function pick(list, R, ok) {
        let total = 0;
        for (const k in list) if (KINDS[k] && (!ok || ok(KINDS[k]))) total += list[k];
        if (total <= 0) return null;
        let r = R() * total;
        for (const k in list) {
            if (!KINDS[k] || (ok && !ok(KINDS[k]))) continue;
            r -= list[k];
            if (r <= 0) return k;
        }
        return null;
    }

    // --- where things may stand ---------------------------------------------------------------------------------------

    /**
     * Builds the land round the maze. api (from js/render/kit.js): THREE, root, level, theme, look, kit (the place's kit
     * config), contrast, density, tex(id), light(x, y, z, nx, ny, nz, ao) (the kit's baked light, no lamps), pathY,
     * cells (the kit's cells), ground (groundOf), OPEN, MASS, island, beyond, spots, free(x, z, r), inEndArea(x, z, r),
     * ends { start, exit } (how they are built: 'beach', 'cliff', 'open' ...).
     * Returns { placed: [{ kind, x, z, r, y, zone }], tris, meshes }.
     */
    function build(api) {
        const out = { placed: [], tris: 0, meshes: 0 };
        const look = api.look || {}, kit = api.kit || look.kit || {}, L = kit.land;
        if (!L || api.contrast || !api.THREE || !api.root || !api.level) return out;
        const scene = typeof L.scene === 'string' ? SCENES[L.scene] : L.scene;
        if (!look.outdoor && !scene) return out;
        const lv = api.level, th = api.theme || {}, O = kit.outside || {};
        const y0 = api.pathY == null ? 0.02 : api.pathY;
        const gy = y0 + (O.y == null ? -0.04 : O.y);                      // the outside ground's level (the tower's, far below)
        const fog = kit.light && kit.light.fog, FAR = (fog && fog[2]) || 32;
        const dens = clamp(api.density == null ? 1 : +api.density, 0.2, 1);
        const ph = placeHash(lv), org = lv.campaign && lv.origin ? lv.origin : { x: 0, y: 0 }, OX = org.x * CELL, OZ = org.y * CELL;
        const ground = api.ground || null, OPEN = api.OPEN || 'open', MASS = api.MASS || 'mass';
        const island = api.island || null, harbour = !!(kit.harbour && O.water) || !!(scene && scene.water);
        const seaY = island ? island.seaY : harbour ? y0 + (O.y == null ? -0.45 : O.y) : null;
        const free = api.free || (() => true), inEndArea = api.inEndArea || (() => false);
        const KEEP = (NMM.Decorator && NMM.Decorator.KEEP) || {};
        const settingOf = id => (NMM.Decorator && NMM.Decorator.settingOf ? NMM.Decorator.settingOf(th, { look: { kit: kit } }, id) : null);

        // The cells nothing stands in: both mazes' paths and walls, their travel scenes' and the cells those keep, the
        // water kept clear at the ways in and out; and where only low things stand: the line a yard or a view looks out
        // along, and the way ahead out of a way in or out.
        const B = api.beyond && api.beyond.level ? api.beyond : null;
        const mazes = [[lv, 0, 0, true]];
        if (B) mazes.push([B.level, B.dx, B.dy, false]);
        const solid = new Set(), keep = new Set(), lowOnly = new Set(), own = new Set(), zones = [];
        for (const [m, dx, dy, mine] of mazes) {
            for (const c of m.cells || []) { solid.add(key(c.x + dx, c.y + dy)); if (mine) own.add(key(c.x, c.y)); }
            for (const w of m.water || []) keep.add(key(w.x + dx, w.y + dy));
            for (const s of m.sights || []) {
                const sx = s.x + dx, sy = s.y + dy, d = s.dir, px = -DY[d], py = DX[d];
                solid.add(key(sx, sy));
                if (mine) own.add(key(sx, sy));
                const st = settingOf(s.id), K = st && KEEP[st];
                for (const [t, u] of K || []) keep.add(key(sx + DX[d] * t + px * u, sy + DY[d] * t + py * u));
                if (st === 'view' || st === 'yard') for (let t = 1; t <= 6; t++) for (let u = -1; u <= 1; u++) lowOnly.add(key(sx + DX[d] * t + px * u, sy + DY[d] * t + py * u));
            }
            const ends = [[m.start, m.start ? (m.start.heading + 2) % 4 : 0], [m.exit, m.exit ? exitDirOf(m) : 0]];
            for (const [at, d] of ends) {
                if (!at) continue;
                const px = -DY[d], py = DX[d];
                for (let t = 1; t <= 7; t++) for (let u = -1 - Math.floor(t / 3); u <= 1 + Math.floor(t / 3); u++) {
                    const k = key(at.x + dx + DX[d] * t + px * u, at.y + dy + DY[d] * t + py * u);
                    if (t <= 2 && Math.abs(u) <= 1) keep.add(k); else lowOnly.add(k);
                }
                // (what a way in or out builds beyond its wall: the landing beach, the cliff steps, the pad: kept clear)
                if (mine) {
                    const ox = at.x * CELL + 2 + DX[d] * 2, oz = at.y * CELL + 2 + DY[d] * 2;
                    zones.push({ ox: ox, oz: oz, d: d, u: 8, v0: -1, v1: 2 * CELL + 1 });
                }
            }
        }
        if (api.cells) for (const k of api.cells.keys()) solid.add(k);
        const inZone = (x, z, r) => zones.some(Z => {
            const v = (x - Z.ox) * DX[Z.d] + (z - Z.oz) * DY[Z.d], u = (x - Z.ox) * -DY[Z.d] + (z - Z.oz) * DX[Z.d];
            return v > Z.v0 - r && v < Z.v1 + r && Math.abs(u) < Z.u + r;
        });
        const cellOf = (x, z) => key(Math.floor(x / CELL), Math.floor(z / CELL));
        /** How far (x, z) is from the nearest cell nothing stands in (looking two cells round; 9 further). */
        const nearSolid = (x, z) => {
            const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
            let best = 9;
            for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
                if (!solid.has(key(cx + i, cz + j))) continue;
                const ax = (cx + i) * CELL, az = (cz + j) * CELL;
                best = Math.min(best, Math.hypot(Math.max(ax - x, 0, x - ax - CELL), Math.max(az - z, 0, z - az - CELL)));
            }
            return best;
        };

        // How far every spot is from the mazes (both: what grows thins out from them) and from this one (what could be
        // seen from it): a chamfer distance over a 2 m grid.
        let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9;
        for (const k of own) { const p = k.split(','), x = +p[0], z = +p[1]; bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z); }
        if (bx0 > bx1) return out;
        const reach = FAR + 4, G = 2;
        const rx0 = bx0 * CELL - reach, rx1 = (bx1 + 1) * CELL + reach, rz0 = bz0 * CELL - reach, rz1 = (bz1 + 1) * CELL + reach;
        const gw = Math.ceil((rx1 - rx0) / G) + 1, gh = Math.ceil((rz1 - rz0) / G) + 1;
        const field = set => {
            const f = new Float32Array(gw * gh);
            for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) f[j * gw + i] = set.has(cellOf(rx0 + i * G, rz0 + j * G)) ? 0 : 1e6;
            const a = G, b = G * Math.SQRT2;
            for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
                let v = f[j * gw + i];
                if (i > 0) v = Math.min(v, f[j * gw + i - 1] + a);
                if (j > 0) { v = Math.min(v, f[(j - 1) * gw + i] + a); if (i > 0) v = Math.min(v, f[(j - 1) * gw + i - 1] + b); if (i + 1 < gw) v = Math.min(v, f[(j - 1) * gw + i + 1] + b); }
                f[j * gw + i] = v;
            }
            for (let j = gh - 1; j >= 0; j--) for (let i = gw - 1; i >= 0; i--) {
                let v = f[j * gw + i];
                if (i + 1 < gw) v = Math.min(v, f[j * gw + i + 1] + a);
                if (j + 1 < gh) { v = Math.min(v, f[(j + 1) * gw + i] + a); if (i + 1 < gw) v = Math.min(v, f[(j + 1) * gw + i + 1] + b); if (i > 0) v = Math.min(v, f[(j + 1) * gw + i - 1] + b); }
                f[j * gw + i] = v;
            }
            // (beyond the grid: the distance at its edge and on out from there)
            return (x, z) => {
                const cx = clamp(x, rx0, rx0 + (gw - 1.001) * G), cz = clamp(z, rz0, rz0 + (gh - 1.001) * G);
                const fx = (cx - rx0) / G, fz = (cz - rz0) / G, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
                const A = f[j * gw + i], Bv = f[j * gw + i + 1], C = f[(j + 1) * gw + i], D = f[(j + 1) * gw + i + 1];
                return (A + (Bv - A) * u) + ((C + (D - C) * u) - (A + (Bv - A) * u)) * v + Math.hypot(x - cx, z - cz);
            };
        };
        const distAll = field(solid), ownSet = new Set(own);
        const distOwn = field(ownSet);

        const outsideLight = (x, y, z, nx, ny, nz, ao) => {
            const k = (0.46 + ny * 0.27 + Math.max(0, nx * 0.6 + ny * 0.58 + nz * 0.52) * 0.51) * ao;
            return harbour ? [k, k * 0.91, k * 0.77] : [k * 0.59, k * 0.74, k];
        };
        const K = drawer(look.outdoor ? api : Object.assign({}, api, { light: outsideLight }));
        K.close = (x, z) => dens > 0.5 && distAll(x, z) < 14 * dens;
        const P = paintsOf(K, scene && scene.palette ? Object.assign({}, scene.palette, L) : L, kit);
        const placed = out.placed;
        // (what is placed, by 4 m cell, to keep things from standing in each other)
        const byCell = new Map();
        const roomFor = (x, z, r) => {
            const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
            for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
                const list = byCell.get(key(cx + i, cz + j));
                if (list) for (const q of list) if (Math.hypot(q.x - x, q.z - z) < (q.r + r) * 0.85) return false;
            }
            return true;
        };
        const mark = (x, z, r) => { const k = cellOf(x, z); if (!byCell.has(k)) byCell.set(k, []); byCell.get(k).push({ x: x, z: z, r: r }); };
        const put = (kind, x, z, r, y, zone, extra) => {
            const it = Object.assign({ kind: kind, x: x, z: z, r: r, y: y, zone: zone }, extra || {});
            placed.push(it);
            if (it.len) { const c = Math.cos(it.yaw), s = Math.sin(it.yaw); for (let u = -it.len / 2; u <= it.len / 2 + 0.01; u += 1) mark(x + c * u, z + s * u, r); }
            else mark(x, z, r);
            return it;
        };

        // The Sea Sprite at anchor, seen from the landing (the beach): nothing tall in between, nor round her.
        const ship = island && api.spots && (api.spots.pics || []).find(p => (p.keys || []).indexOf('seasprite') >= 0);
        const shipView = (x, z, r) => {
            if (!ship) return false;
            const ax = lv.start.x * CELL + 2, az = lv.start.y * CELL + 2, vx = ship.x - ax, vz = ship.z - az, l2 = vx * vx + vz * vz;
            if (Math.hypot(x - ship.x, z - ship.z) < (ship.maxW || 12) / 2 + 6 + r) return true;
            const t = ((x - ax) * vx + (z - az) * vz) / (l2 || 1);
            if (t < 0 || t > 1.3) return false;
            const lat = Math.abs((x - ax) * vz - (z - az) * vx) / Math.sqrt(l2 || 1);
            return lat < 3 + r + t * ((ship.maxW || 12) / 2 + 3);
        };
        // (on the island: land is where the island's land is, the sea where its water is deep enough to float a thing)
        const onLand = (x, z, r) => !island || (island.land.has(cellOf(x, z)) && island.dist(x, z) <= 0.01 && [[r, 0], [-r, 0], [0, r], [0, -r]].every(q => island.land.has(cellOf(x + q[0], z + q[1]))));
        const atSea = (x, z, r) => (island ? island.dist(x, z) >= 3.2 + r : harbour ? !ground || ground.get(cellOf(x, z)) !== MASS : false);

        /** Whether kind k (radius r) may stand at (x, z) in `zone`; checks every rule above. */
        const fits = (k, x, z, r, zone, o) => {
            const ck = cellOf(x, z), kd = KINDS[k];
            if (solid.has(ck) || keep.has(ck)) return false;
            if (ground && ground.get(ck) === MASS) return false;
            if ((!kd.low || kd.sea) && lowOnly.has(ck)) return false;
            const ns = nearSolid(x, z);
            if (ns < r + (zone === 'near' ? 0.9 : 0.6)) return false;
            if (zone === 'near' && kd.thin && ns < 2.1) return false;
            if (!free(x, z, r + 0.2) || inEndArea(x, z, r + 0.4) || inZone(x, z, r)) return false;
            if (!kd.low && shipView(x, z, r)) return false;
            if (kd.sea ? !atSea(x, z, r) : !onLand(x, z, Math.min(r, 1.2))) return false;
            if (island && !kd.sea && zone !== 'shore' && island.dist(x, z) > 0) return false;
            if (o && o.len) {
                // (a run of fence or hedge: every metre of it)
                const c = Math.cos(o.yaw), s = Math.sin(o.yaw);
                for (let u = -o.len / 2; u <= o.len / 2 + 0.01; u += 1) {
                    const px = x + c * u, pz = z + s * u, pk = cellOf(px, pz);
                    if (solid.has(pk) || keep.has(pk) || (ground && ground.get(pk) === MASS) || (!kd.low && lowOnly.has(pk))) return false;
                    if (nearSolid(px, pz) < r + 0.7 || !free(px, pz, r + 0.2) || inEndArea(px, pz, r + 0.4) || inZone(px, pz, r) || !roomFor(px, pz, r)) return false;
                }
                return true;
            }
            return roomFor(x, z, r);
        };

        // How likely something grows at d metres from the mazes: thick near, thinning toward the haze, none past it.
        const dense = (L.dense == null ? 0.5 : L.dense) * (scene ? 0.76 : 1);
        const fall = (d, tall) => (d > FAR * (tall ? 0.82 : 0.95) ? 0 : 1 - 0.8 * sstep(5, FAR * 0.85, d));
        // (groves and clearings: a slow value noise over the place's ground)
        const clump = (x, z) => 0.2 + 1.6 * sstep(0.28, 0.72, noise((x + OX) / 15 + 11.3, (z + OZ) / 15 + 5.7));

        const draw = (k, x, y, z, R, s, o) => KINDS[k].draw(K, P, x, y, z, R, s, o || {});
        const sizeOf = R => 0.8 + R() * 0.4;
        const longOf = (k, R) => (KINDS[k].long ? { len: 3 + Math.round(R() * 4), yaw: Math.floor(R() * 2) * Math.PI / 2 + (R() - 0.5) * 0.12 } : null);


        const clearDisk = (x, z, r, tall) => {
            for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
                for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) {
                    const k = key(i, j), g = ground && ground.get(k);
                    if (g !== MASS && !(tall && (g === OPEN || lowOnly.has(k))) && !solid.has(k) && !keep.has(k)) continue;
                    if (Math.hypot(Math.max(i * CELL - x, 0, x - (i + 1) * CELL), Math.max(j * CELL - z, 0, z - (j + 1) * CELL)) <= r) return false;
                }
            }
            return true;
        };
        if (scene && api.overlooks && api.overlooks.length) {
            const views = [], centers = [], edgeOnly = !!scene.fringe;
            for (const o of api.overlooks) {
                const [ax, az, bx, bz, nx, nz] = o.face;
                if (Math.hypot(bx - ax, bz - az) < 1.69) continue;
                const seed = seedOf(o.x + org.x, o.y + org.y, ph ^ Math.imul(o.s + 3, 0x6b8b4567));
                views.push({ x: (ax + bx) / 2, z: (az + bz) / 2, nx, nz, seed, priority: seeded(seed)() });
            }
            views.sort((a, b) => a.priority - b.priority);
            const attempt = (view, k, d, side, s, R, zone, detail) => {
                const kd = KINDS[k];
                if (!kd) return false;
                const { nx, nz } = view;
                const x = view.x - d * nx + side * nz, z = view.z - d * nz - side * nx;
                const yaw = Math.atan2(-nx, nz) + (R() - 0.5) * 0.64;
                const r = kd.r * s;
                if (distOwn(x, z) > FAR - 1 || !clearDisk(x, z, r + 0.22, !kd.low)) return false;
                if (island && !kd.sea && (!ground || ground.get(cellOf(x, z)) !== OPEN || !onLand(x, z, r))) return false;
                if (!fits(k, x, z, r, zone)) return false;
                if (centers.some(p => Math.hypot(x - p.x, z - p.z) < p.r + r + (kd.low ? 0.1 : 1.35))) return false;
                if (edgeOnly && Math.abs(side) > d * 0.77) return false;
                if (!kd.low) for (let t = 1.23; t < d - r; t += 1.4) {
                    const cell = cellOf(view.x + (x - view.x) * t / d, view.z + (z - view.z) * t / d);
                    if (solid.has(cell) || (ground && ground.get(cell) === MASS)) return false;
                }
                let y = kd.sea ? seaY : gy;
                if (k === 'relay') y = 0.71 + R() * 2.1;
                if (k === 'shard') y = 1.48 + (R() - 0.5) * d * 0.7;
                let lift = 0;
                if (island && island.cliffs && (k === 'crossing' || k === 'terrace')) {
                    lift = gy - y - 0.23;
                    K.lathe(P.rock, x, z, [[y - 0.35, r * 0.94], [y + 0.56, r * 0.88], [y + lift - 0.56, r * 0.95], [y + lift, r * 0.92]], 11,
                        { cap: true, capPaint: P.top, rough: 0.038, yaw, R, aoH: lift });
                }
                draw(k, x, y + lift, z, R, s, { yaw, detail });
                const p = put(k, x, z, r, y, zone, { yaw, scale: s });
                if (zone === 'district' || zone === 'far') centers.push(p);
                return true;
            };
            const pickOne = (list, R) => list[Math.floor(R() * list.length)];
            let count = 0;
            for (const far of [false, true]) {
                const kinds = far ? scene.skyline : scene.middle;
                if (!kinds || !kinds.length) continue;
                const max = Math.ceil((far ? 43 : 26) * dens);
                for (const w of views) {
                    if (count >= max || K.count() > (island ? 20500 : 13500) * dens) break;
                    const R = seeded(w.seed ^ (far ? 0x6a09e667 : 0x85ebca6b));
                    if (R() > (edgeOnly && !far ? 0.66 + 0.34 * dens : dens)) continue;
                    const side = R() < 0.5 ? -1 : 1;
                    for (let i = 0; i < (edgeOnly ? 6 : 3); i++) {
                        const k = pickOne(kinds, R);
                        const d = far ? FAR * (0.58 + R() * 0.21)
                            : edgeOnly ? 8 + R() * 5 : island ? 14 + R() * 7 : 8 + R() * 9;
                        const u = side * (i % 2 ? -1 : 1) * (0.12 + R() * (far ? 0.6 : 0.35)) * d;
                        const s = (0.78 + R() * 0.37) * (k === 'relay' ? 0.69 : 1);
                        if (attempt(w, k, d, u, s, R, far ? 'far' : 'district', !far && dens > 0.48)) { count++; break; }
                    }
                }
            }
            if (edgeOnly) for (const w of views) {
                for (let i = 0; i < 14; i++) {
                    const R = seeded(w.seed ^ Math.imul(i + 1, 0x32730be9));
                    if (R() > dens || K.count() > 9200 * dens) continue;
                    const k = pickOne(scene.fringe, R);
                    const d = 4 + (FAR * 0.79 - 4) * R(), u = (R() - 0.5) * d * 1.39;
                    attempt(w, k, d, u, k === 'shard' ? 0.19 + R() * 0.68 : 0.73 + R() * 0.61, R, 'fringe', false);
                }
            }
            if (scene.route) {
                const joined = new Set();
                for (const p of centers) {
                    if (p.zone === 'far' || joined.has(p)) continue;
                    const R = seeded(seedOf(Math.round(p.x + OX), Math.round(p.z + OZ), ph ^ 0x70a7));
                    const near = centers.filter(q => q !== p && !joined.has(q));
                    const len = q => Math.hypot(p.x - q.x, p.z - q.z);
                    near.sort((a, b) => len(a) - len(b));
                    for (const q of near.slice(0, 3)) {
                        const d = len(q);
                        if (d > 26 || d < p.r + q.r + 2) continue;
                        const ux = (q.x - p.x) / d, uz = (q.z - p.z) / d, bow = (R() - 0.5) * d * 0.18;
                        const n = Math.ceil((d - (p.r + q.r) * 0.65) / 0.77);
                        const line = [];
                        for (let i = 0; i <= n; i++) {
                            const f = i / n, t = p.r * 0.65 * (1 - f) + (d - q.r * 0.65) * f, v = bow * Math.sin(f * Math.PI);
                            const x = p.x + ux * t - uz * v, z = p.z + uz * t + ux * v;
                            if (!clearDisk(x, z, 1.34, true) || !free(x, z, 1.2) || inZone(x, z, 1.2) || inEndArea(x, z, 1.2)) break;
                            if (i > 0 && i < n && t > p.r + 1.25 && t < d - q.r - 1.25 && !roomFor(x, z, 1.05)) break;
                            line.push({ x, z });
                        }
                        if (line.length !== n + 1) continue;
                        const route = scene.route, up = [0, 1, 0], h = gy + 0.024 + R() * 0.015;
                        const road = route === 'lane' ? K.paint('#c7a877') : K.shade(P.ground, 0.49);
                        for (let i = 0; i < n; i++) {
                            const { x, z } = line[i], dx = line[i + 1].x - x, dz = line[i + 1].z - z;
                            const at = (t, w, lift) => [x + dx * t - uz * w, h + lift, z + dz * t + ux * w];
                            const strip = (m, a, b, l, r, lift) => K.flat(m, [at(a, l, lift), at(a, r, lift), at(b, r, lift), at(b, l, lift)], up);
                            if (route === 'rails') {
                                strip(P.iron, 0.32, 0.63, -0.85, 0.85, 0);
                                for (const j of [-0.61, 0.61]) strip(P.metal, 0, 1, j - 0.08, j + 0.08, 0.038);
                            } else if (route === 'tyres') {
                                for (const j of [-0.73, 0.73]) strip(road, 0, 1, j - 0.17, j + 0.17, 0);
                            } else if (route === 'stones') strip(P.stone, 0.05, 0.93, -0.75 - R() * 0.09, 0.71 + R() * 0.15, 0);
                            else strip(road, 0, 1, -0.73, 0.73, 0);
                            mark(x, z, 1.13);
                        }
                        joined.add(p); joined.add(q);
                        break;
                    }
                }
            }
            if (scene.edge && scene.edge.length) for (const w of views) {
                if (K.count() > (island ? 24300 : 18000) * dens) break;
                const R = seeded(w.seed ^ 0x3c6ef372);
                if (R() > dens * 0.86) continue;
                const k = pickOne(scene.edge, R);
                attempt(w, k, 2.81 + R() * 1.11, (R() - 0.5) * 2.1, 0.62 + 0.43 * R(), R, 'near', dens > 0.48);
            }
        }

        // 1. a few big shapes toward the haze
        if (L.far) {
            const S = 16;
            const i0 = Math.floor((rx0 + OX) / S), i1 = Math.ceil((rx1 + OX) / S), j0 = Math.floor((rz0 + OZ) / S), j1 = Math.ceil((rz1 + OZ) / S);
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
                const R = seeded(seedOf(i, j, ph ^ 0x2545f491));
                const x = (i + 0.2 + R() * 0.6) * S - OX, z = (j + 0.2 + R() * 0.6) * S - OZ, roll = R();
                const d = distAll(x, z);
                if (d < FAR * 0.6 || d > FAR + 6 || distOwn(x, z) > FAR + 8) continue;
                if (roll > (L.farChance == null ? 0.45 : L.farChance) * dens) continue;
                const k = pick(L.far, R);
                if (!k) continue;
                const s = sizeOf(R), r = KINDS[k].r * s;
                if (!fits(k, x, z, r, 'far')) continue;
                draw(k, x, gy, z, R, s);
                put(k, x, z, r, gy, 'far');
            }
        }

        // 2. the island's shore: palms along the top of the beach leaning out over the sand, rocks at the water's edge
        if (island && L.shore) {
            const lands = [...island.land].sort();
            for (const k of lands) {
                const p = k.split(','), cx = +p[0], cz = +p[1];
                if (solid.has(k) || keep.has(k) || (ground && ground.get(k) === MASS)) continue;
                // (the island's far shores, round the other maze, lie out in the haze from this one)
                if (distOwn(cx * CELL + 2, cz * CELL + 2) > FAR) continue;
                for (let d = 0; d < 4; d++) {
                    if (island.land.has(key(cx + DX[d], cz + DY[d]))) continue;
                    const R = seeded(seedOf(cx + org.x, cz + org.y, ph ^ (d * 0x9e3779b1) ^ 0x68e31da4));
                    const px = -DY[d], pz = DX[d], mx = cx * CELL + 2 + DX[d] * 2, mz = cz * CELL + 2 + DY[d] * 2;
                    for (const t of [-1, 1]) {
                        const along = t * (0.9 + R() * 0.6) + (R() - 0.5) * 0.4, inset = 0.5 + R() * 1.0, roll = R();
                        const x = mx + px * along - DX[d] * inset, z = mz + pz * along - DY[d] * inset;
                        if (roll > (L.shoreChance == null ? 0.55 : L.shoreChance) * dens) continue;
                        const kd = pick(L.shore, R);
                        if (!kd) continue;
                        const s = sizeOf(R), r = KINDS[kd].r * s;
                        if (!fits(kd, x, z, r, 'shore')) continue;
                        draw(kd, x, gy, z, R, s, { lean: Math.atan2(DY[d], DX[d]) });
                        put(kd, x, z, r, gy, 'shore');
                    }
                    // a rock at the water's edge now and then
                    const rr = R(), along = (R() - 0.5) * 3, x = mx + px * along + DX[d] * (2.4 + R() * 0.5), z = mz + pz * along + DY[d] * (2.4 + R() * 0.5), rk = cellOf(x, z);
                    // (never on a path of the other maze where this one has no island round it, nor in the way out ahead
                    // of a way in or out)
                    const clear = !solid.has(rk) && !keep.has(rk) && !lowOnly.has(rk) && nearSolid(x, z) >= 1.3;
                    if (!island.cliffs && rr < 0.22 * dens && clear && island.dist(x, z) > 1.8 && island.dist(x, z) < 3.6 && free(x, z, 0.8) && !inEndArea(x, z, 0.8) && !inZone(x, z, 0.8) && !shipView(x, z, 0.8) && roomFor(x, z, 0.7)) {
                        const s = 0.7 + R() * 0.3;
                        K.blob(P.rock, x, seaY + 0.05, z, (0.45 + R() * 0.4) * s, (0.3 + R() * 0.2) * s, (0.4 + R() * 0.35) * s, { seg: 6, ring: 3, from: -0.3, rough: 0.22, R: R, base: seaY, yaw: R() * TAU, aoH: 0.4 });
                        put('searock', x, z, 0.7, seaY, 'shore');
                    }
                }
            }
        }

        // 3. the open ground beside the paths, and out from there into the haze
        const step = L.step || 3;
        if (L.near || L.band || L.sea) {
            const i0 = Math.floor((rx0 + OX) / step), i1 = Math.ceil((rx1 + OX) / step), j0 = Math.floor((rz0 + OZ) / step), j1 = Math.ceil((rz1 + OZ) / step);
            const nearChance = (L.nearChance == null ? 0.3 : L.nearChance) * dens;
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
                const R = seeded(seedOf(i, j, ph ^ 0x1b873593));
                const x = (i + 0.1 + R() * 0.8) * step - OX, z = (j + 0.1 + R() * 0.8) * step - OZ, roll = R();
                const ck = cellOf(x, z);
                if (solid.has(ck) || keep.has(ck)) continue;
                const g = ground ? ground.get(ck) : undefined;
                if (g === MASS) continue;
                const d = distAll(x, z);
                if (distOwn(x, z) > FAR) continue;
                let zone = g === OPEN || (!ground && d < CELL - 0.5) ? 'near' : 'band', list = zone === 'near' ? L.near : L.band;
                // (the island: its own plants on its open ground beside the paths; the sand and the sea have theirs, below)
                if (island) { if (g !== OPEN || island.dist(x, z) > 0) continue; zone = 'near'; list = L.near; }
                if (harbour) { if (zone === 'near') continue; zone = 'sea'; list = L.sea; }
                if (!list) continue;
                const chance = zone === 'near' ? nearChance : zone === 'sea' ? (L.seaChance == null ? 0.1 : L.seaChance) * dens * fall(d, true) : dense * dens * fall(d, false) * clump(x, z);
                if (roll > chance) continue;
                const k = pick(list, R, zone === 'near' ? kd => kd.low || kd.thin : null);
                if (!k) continue;
                if (zone === 'band' && (d > FAR * (KINDS[k].low ? 0.63 : 0.81) || K.count() > 51500)) continue;
                const s = sizeOf(R), r = KINDS[k].r * s, o = longOf(k, R);
                if (!fits(k, x, z, r, zone, o)) continue;
                const y = KINDS[k].sea ? seaY : gy;
                draw(k, x, y, z, R, s, o);
                put(k, x, z, r, y, zone, o ? { len: o.len, yaw: o.yaw } : null);
            }
        }

        if (island && scene && scene.coast && KINDS[scene.coast]) {
            const name = scene.coast, candidates = [];
            for (const k of island.land) {
                const [i, j] = k.split(',').map(Number);
                for (let d = 0; d < 4; d++) {
                    if (island.land.has(key(i + DX[d], j + DY[d]))) continue;
                    const R = seeded(seedOf(i + org.x, j + org.y, ph ^ Math.imul(0x622a3c21, d + 7)));
                    const priority = R();
                    if (priority > 0.71 * dens) continue;
                    const depth = 9.2 + R() * 10, u = (R() - 0.5) * 7;
                    const x = i * CELL + 2 + DX[d] * depth - DY[d] * u, z = j * CELL + 2 + DY[d] * depth + DX[d] * u;
                    if (distOwn(x, z) > FAR * 0.76) continue;
                    candidates.push({ x, z, R, priority });
                }
            }
            candidates.sort((a, b) => a.priority - b.priority);
            const limit = Math.min(52700, K.count() + 9300 * dens);
            for (const { x, z, R } of candidates) {
                if (K.count() > limit) break;
                const s = 0.77 + R() * 0.42, r = KINDS[name].r * s;
                if (!clearDisk(x, z, r, true) || !fits(name, x, z, r, 'sea') || !roomFor(x, z, r + 0.66)) continue;
                const yaw = R() * TAU;
                draw(name, x, seaY, z, R, s, { yaw });
                put(name, x, z, r, seaY, 'sea', { yaw, scale: s });
            }
        }

        // 4. out on the island's sea: islets, sea stacks, rocks (never between the landing and the ship)
        if (island && L.sea) {
            const S = L.seaStep || 9;
            const i0 = Math.floor((rx0 + OX) / S), i1 = Math.ceil((rx1 + OX) / S), j0 = Math.floor((rz0 + OZ) / S), j1 = Math.ceil((rz1 + OZ) / S);
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
                const R = seeded(seedOf(i, j, ph ^ 0x7feb352d));
                const x = (i + 0.15 + R() * 0.7) * S - OX, z = (j + 0.15 + R() * 0.7) * S - OZ, roll = R();
                const d = distAll(x, z), dl = island.dist(x, z);
                if (distOwn(x, z) > FAR || dl < 6 || K.count() > 54800) continue;
                if (roll > (L.seaChance == null ? 0.3 : L.seaChance) * dens * fall(d, true)) continue;
                const k = pick(L.sea, R);
                if (!k) continue;
                const s = sizeOf(R), r = KINDS[k].r * s;
                if (dl < 5 + r || !fits(k, x, z, r, 'sea')) continue;
                draw(k, x, seaY, z, R, s);
                put(k, x, z, r, seaY, 'sea');
            }
        }

        if (scene && scene.thicket && ground && KINDS[scene.thicket]) {
            const kind = scene.thicket, kd = KINDS[kind], cap = Math.min(59400, K.count() + 6800 * dens);
            for (const [k, g] of ground) {
                if (K.count() > cap) break;
                if (g !== OPEN || keep.has(k) || solid.has(k)) continue;
                const [i, j] = k.split(',').map(Number);
                const R = seeded(seedOf(i + org.x, j + org.y, ph ^ 0x453a849));
                if (R() > dens * 0.86 || distOwn(i * CELL + 2, j * CELL + 2) >= FAR - 4) continue;
                const x0 = i * CELL + 1.3 + R() * 1.4, z0 = j * CELL + 1.3 + R() * 1.4;
                for (let q = 0; q < 4; q++) {
                    const b = R() * TAU, d = R() * 1.9, s = 0.53 + R() * 0.65, r = kd.r * s;
                    const x = x0 + d * Math.cos(b), z = z0 + d * Math.sin(b);
                    if (ground.get(cellOf(x, z)) !== OPEN || !clearDisk(x, z, r, false) || !fits(kind, x, z, r, 'near')) continue;
                    draw(kind, x, gy, z, R, s);
                    put(kind, x, z, r, gy, 'near');
                    if (q > 0) break;
                }
            }
        }
        // 5. low hills toward the haze (the same ground as the plain, rising out of it)
        if (L.hills && !island && !harbour && O.ground) {
            const Hh = (L.hills.h || 3), dA = Math.max(10, FAR * (L.hills.at || 0.5)), dB = FAR + 12, S = 5, M = FAR + 30;
            const hx0 = Math.floor((rx0 - 26) / S) * S, hz0 = Math.floor((rz0 - 26) / S) * S, nx = Math.ceil((rx1 - rx0 + 52) / S), nz = Math.ceil((rz1 - rz0 + 52) / S);
            const hAt = (x, z) => {
                const d = Math.min(distAll(x, z), M);
                const n = noise((x + OX) / 21 + 3.3, (z + OZ) / 21 + 9.1), n2 = noise((x + OX) / 9 + 1.7, (z + OZ) / 9 + 4.2);
                return Hh * sstep(dA, dB, d) * (0.35 + 0.65 * n + 0.2 * (n2 - 0.5)) - 0.12;
            };
            const hs = [];
            for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) hs.push(hAt(hx0 + i * S, hz0 + j * S));
            const ids = new Map();
            const vid = (i, j) => {
                const k = j * (nx + 1) + i;
                if (ids.has(k)) return ids.get(k);
                const x = hx0 + i * S, z = hz0 + j * S, h = hs[k];
                const hl = hs[j * (nx + 1) + Math.max(0, i - 1)], hr = hs[j * (nx + 1) + Math.min(nx, i + 1)], hu = hs[Math.max(0, j - 1) * (nx + 1) + i], hd = hs[Math.min(nz, j + 1) * (nx + 1) + i];
                let gx = (hl - hr) / (2 * S), gz = (hu - hd) / (2 * S); const nl = Math.hypot(gx, 1, gz);
                const v = K.vert(P.ground, x, gy + h, z, gx / nl, 1 / nl, gz / nl, 1, x / P.ground.tile, -z / P.ground.tile);
                ids.set(k, v);
                return v;
            };
            let quads = 0;
            for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
                const a = j * (nx + 1) + i;
                if (Math.max(hs[a], hs[a + 1], hs[a + nx + 1], hs[a + nx + 2]) <= 0) continue;
                if (distOwn(hx0 + (i + 0.5) * S, hz0 + (j + 0.5) * S) > FAR + 9) continue;
                const v00 = vid(i, j), v10 = vid(i + 1, j), v01 = vid(i, j + 1), v11 = vid(i + 1, j + 1);
                K.tri(P.ground, v00, v01, v10, 0, 1, 0); K.tri(P.ground, v10, v01, v11, 0, 1, 0);
                quads++;
            }
            out.hills = quads;
        }

        const made = K.meshes(api.root);
        out.meshes = made.length;
        out.tris = made.reduce((a, m) => a + m.tris, 0);
        return out;
    }

    return { build: build, KINDS: KINDS };
})();
