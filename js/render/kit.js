/**
 * NARBE A Maze In Stories - the maze kit: a maze built like a game level, not a path on a lawn.
 *
 * Each place should feel like a maze you can get lost in, a believable space built like a video game level, never
 * a rough mock-up. So an area with `look.kit`:
 *   - is a real MAZE: solid walls taller than you (hedges, ship's planking, cave rock, bookcases...) so you cannot see
 *     over them, corridors 2.4 m wide between them, the rest of the 4 m cell is wall;
 *   - opens into a little SQUARE at every fork, at the start and at the exit (a plaza outdoors, a room indoors), where
 *     the fork's landmark stands in the front corner under its own lamp: each fork is a place you remember;
 *   - is built from real pieces at real sizes with seamless material textures (assets/tex/<theme>/mat-*.jpg):
 *     kerbs or skirting, ribs, ceiling beams, panelling, battlements, picture frames, lamp posts, torches, lanterns,
 *     ceiling lights, crates, barrels, rocks, crystals... - no painted pictures of walls, no cardboard scenery;
 *   - keeps every path's SPOKEN FLOOR: each corridor shows the surface its footsteps say (the shells, the puddles...);
 *   - is LIT: light is baked into every corner of the geometry (vertex colours): dark at the foot of the walls and in
 *     corners, warm pools under each lamp, cool moonlight or dim hold light elsewhere. A lamp only lights the
 *     passages it can see (never through a wall). Rock and hedge walls are shaped and shaded as relief.
 *     Cut-out characters take the light of where they stand.
 * Everything is unlit MeshBasicMaterial (+ vertex colours, + fog): cheap on any PC, the same in the Node renderer.
 *
 * look.kit (all optional except wall/floor):
 *   wall    { mat, h, tile, hedge: clipped-hedge bulge + ragged top, rough: metres of rock relief, ragged: top (m) }
 *   floor   { mat, tile }  - corridors use the spoken surface's floor-<id> texture; mat is the fallback
 *   plaza   { mat, tile }  - the squares;   ceiling { mat, tile, rough, stalactites }   (indoors)
 *   trim    { mat, h, d, tile } kerb/skirting;  ribs { mat, every | at: 'ends', w, d, tile };  beams { mat, every, w, h }
 *   dado    { mat, h, tile, rail }  lower wall panelling with a rail;  crenel { mat, w, gap, h, d } battlements
 *   pictures{ sets: [{ tex, grid: [cols, rows], shape: PAINT_SHAPES, pad, skip }] (or mat: one 2 x 2 sheet), chance,
 *           frame }  paintings in gold frames, a different one in every frame in sight (pickPainting)
 *   stone   plinths and the exit arch;  crate, barrel, barrelTop: prop materials
 *   lamp    'post' | 'torch' | 'orb' (stand on the floor) | 'lantern' | 'panel' (ceiling) | 'sconce' (wall)
 *   flame   'torch' | 'candle';  lampEvery: corridor cells between lamps (indoors)
 *   props   crates barrels topiary table boulder stalagmite crystals goldheap pillar planter cones pedestal
 *   light   { sky, ground, sun: { dir, color, k }, lamp, lampK, range, glow, fog: [colour, near, far] }
 *   outside { ground, y, tile, view }  what lies beyond the maze's outer walls: the ground (water below a quay, the
 *           grounds far below a tower) and, indoors, the sky seen through windows (`view`, a sky panorama)
 *   overlook { kind: 'rail' | 'window' | false, h | sill + top, bars }  controlled openings, windows, railings and
 *           overlooks where the surroundings can be seen: some outer walls
 *           of corridors on the edge of the maze are low (outdoors) or have a window (indoors), only where nothing
 *           of the maze lies beyond, so what you see out there is the place's surroundings
 *
 * Every start has an archway behind it (the way you came in: for a place's second maze, the archway its first maze
 * ended at); a maze that ends at the archway into the place's next part (`level.exitInfo.arch`) ends at a lit archway.
 *
 * build(api) adds the walls, floors, ceiling, trims, lamps and props to api.root and returns
 * { light(x, y, z): [r, g, b], spots, lamps, props, ... }, used by world.js to place and tint the cut-outs.
 */

window.NMM = window.NMM || {};

NMM.Kit = (function () {
    'use strict';

    const CELL = 4;
    const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
    const key = (x, y) => x + ',' + y;
    const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

    /** Small smooth value noise (deterministic), for hedge bulges, rock relief and ragged tops. */
    function hash2(x, y) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
    /** Random numbers from a seed (the same seed, the same numbers: what must come out alike in both mazes of a place). */
    function seeded(a) {
        return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }
    /** A number for the place a maze is in: a campaign place's two mazes share it (their ground, what stands on it). */
    function placeHash(lv) {
        const id = lv.campaign ? 'place|' + lv.campaign.theme + '|' + (lv.area || '') : String(lv.seed == null ? '' : lv.seed) + '|' + (lv.area || '') + '|' + (lv.difficulty || '');
        let hs = 7;
        for (const ch of id) hs = (Math.imul(hs, 31) + ch.charCodeAt(0)) | 0;
        return hs;
    }
    /** A travel scene's setting here (js/maze/decorator.js settingOf): 'room', 'yard', 'view', or null (its alcove). */
    function sceneSetting(th, kit, id) {
        return NMM.Decorator && NMM.Decorator.settingOf ? NMM.Decorator.settingOf(th, { look: { kit: kit } }, id) : null;
    }
    function noise(x, y) {
        const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
        const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
        return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
    }
    function hex(c) { const n = parseInt(String(c).replace('#', ''), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map(v => Math.pow(v, 2.2)); }

    /** Geometry with positions, uvs and colours (lighting baked per vertex). */
    function VBatch() { this.p = []; this.u = []; this.c = []; this.i = []; }
    VBatch.prototype.vert = function (x, y, z, u, v, col) { this.p.push(x, y, z); this.u.push(u, v); this.c.push(col[0], col[1], col[2]); return this.p.length / 3 - 1; };
    VBatch.prototype.tri = function (a, b, c) { this.i.push(a, b, c); };
    VBatch.prototype.mesh = function (THREE, mat) {
        if (!this.i.length) return null;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, this.rgba ? 4 : 3));
        g.setIndex(this.i);
        if (!mat.isMeshBasicMaterial || mat.envMap) g.computeVertexNormals();
        g.computeBoundingSphere();
        return new THREE.Mesh(g, mat);
    };

    /**
     * The cells to build: the maze's own, plus each travel scene's alcove. Each gets `c`, how far its walls stand in
     * from the cell edge (corridors: `depth`, so 2.4 m wide; squares: a little, so nearly the whole cell).
     */
    function cellsOf(lv, kit, th, beyond) {
        const out = new Map();
        const d = kit.depth;
        for (const c of lv.cells) {
            const square = c.kind === 'junction' || c.kind === 'start' || c.kind === 'exit';
            out.set(key(c.x, c.y), { x: c.x, y: c.y, kind: c.kind, open: c.open.slice(), c: square ? kit.square : d, square: square });
        }
        for (const s of lv.sights || []) {
            const host = out.get(key(s.hx, s.hy));
            if (host) host.open[s.dir] = true;
            const open = [false, false, false, false];
            open[(s.dir + 2) % 4] = true;
            // A boat is moored in a berth: the niche is water, below a quay edge, with low quay walls round it.
            const berth = !!(th && th.sights && th.sights[s.id] && th.sights[s.id].water);
            // (a room is the whole cell, seen through its doorway, and so is a yard, its low walls at the cell's edge so a
            // fuel truck or a swing set fits at its real size; a view keeps the alcove's size: sceneSetting)
            const scene = berth ? null : sceneSetting(th, kit, s.id);
            out.set(key(s.x, s.y), { x: s.x, y: s.y, kind: 'niche', open: open, c: scene === 'room' || scene === 'yard' ? (kit.roomInset || 0.15) : kit.alcove, square: true, sight: s, berth: berth, scene: scene });
        }
        // The place's other maze through the archway between them (beyondOf): its ways built as they stand, bare (no
        // scenes, landmarks or homes: those are its own), and the two squares either side of the archway opening onto
        // each other (`join`: the side the archway is on).
        if (beyond && beyond.level) {
            // (only as far as could ever be seen from this maze: past the fog's far end nothing shows; a way that runs
            // on out of that reach is closed off there, unseen)
            const fog = kit.light && kit.light.fog, reach = Math.ceil(((fog && fog[2]) || 32) / CELL) + 1;
            const mine = [...out.values()];
            const near = (x, y) => mine.some(m => Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) <= reach);
            const added = [];
            for (const c of beyond.level.cells) {
                const k = key(c.x + beyond.dx, c.y + beyond.dy);
                if (out.has(k) || !near(c.x + beyond.dx, c.y + beyond.dy)) continue;
                const square = c.kind === 'junction' || c.kind === 'start' || c.kind === 'exit';
                const b = { x: c.x + beyond.dx, y: c.y + beyond.dy, kind: square ? 'junction' : c.kind === 'treasure' ? 'deadend' : c.kind, open: c.open.slice(), c: square ? kit.square : d, square: square, beyond: true };
                out.set(k, b); added.push(b);
            }
            for (const b of added) for (let s = 0; s < 4; s++) {
                const n = out.get(key(b.x + DX[s], b.y + DY[s]));
                if (b.open[s] && !(n && n.beyond)) b.open[s] = false;
            }
            for (const [c0, s] of [[lv.exit, exitDir(lv)], [lv.start, (lv.start.heading + 2) % 4]]) {
                const a = out.get(key(c0.x, c0.y)), b = out.get(key(c0.x + DX[s], c0.y + DY[s]));
                if (!a || !b || !b.beyond) continue;
                a.open[s] = true; b.open[(s + 2) % 4] = true;
                a.join = s; b.join = (s + 2) % 4;
            }
        }
        return out;
    }

    /**
     * The place's other maze, through the archway between them, in this maze's frame: { level, dx, dy } or null. A
     * campaign place is one layout holding two mazes that touch only there (data/campaigns.js, Generator.area). An
     * archway is never blocked off: it shows something behind it that carries on the story, so the next part is built
     * behind it as it stands (and, from the second part, the first part
     * behind the archway you came in through).
     */
    function beyondOf(lv) {
        if (!lv || !lv.campaign || !lv.origin || !NMM.Campaigns || !NMM.Campaigns.place) return null;
        const pl = NMM.Campaigns.place(lv.campaign.theme, lv.area), other = pl && pl.parts && pl.parts[2 - lv.campaign.part];
        if (!other || !other.origin || !other.cells) return null;
        return { level: other, dx: other.origin.x - lv.origin.x, dy: other.origin.y - lv.origin.y };
    }

    /**
     * A cell's walls, as faces [ax, az, bx, bz, nx, nz] in metres (a -> b along the wall, n into the walkway), and its
     * walkable rectangles [x0, z0, x1, z1]. Corridors are `d` in from each side; open sides carry an arm out to the
     * edge; squares stand `c` in, with shoulders where an arm meets them.
     */
    function shapeOf(cell, d) {
        const X0 = cell.x * CELL, Z0 = cell.y * CELL, c = cell.c, E = CELL;
        const faces = [], rects = [[X0 + c, Z0 + c, X0 + E - c, Z0 + E - c]];
        // Side s as a frame: point(along, inset) and the inward normal.
        const frame = s => {
            if (s === 0) return { p: (a, i) => [X0 + a, Z0 + i], n: [0, 1] };
            if (s === 2) return { p: (a, i) => [X0 + E - a, Z0 + E - i], n: [0, -1] };
            if (s === 1) return { p: (a, i) => [X0 + E - i, Z0 + a], n: [-1, 0] };
            return { p: (a, i) => [X0 + i, Z0 + E - a], n: [1, 0] };
        };
        for (let s = 0; s < 4; s++) {
            const f = frame(s);
            const face = (a1, i1, a2, i2, n) => { const p = f.p(a1, i1), q = f.p(a2, i2); faces.push([p[0], p[1], q[0], q[1], n[0], n[1]]); };
            if (!cell.open[s]) { face(c, c, E - c, c, f.n); continue; }
            if (c < d) { face(c, c, d, c, f.n); face(E - d, c, E - c, c, f.n); }
            // the arm's two sides, from the cell edge in to the square
            const along = s === 0 ? [1, 0] : s === 2 ? [-1, 0] : s === 1 ? [0, 1] : [0, -1];
            face(d, 0, d, c, along);
            face(E - d, c, E - d, 0, [-along[0], -along[1]]);
            const a = f.p(d, 0), b = f.p(E - d, c);
            rects.push([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]);
        }
        return { faces: faces, rects: rects };
    }

    function distToFaces(faces, x, z) {
        let best = 9;
        for (const f of faces) {
            const dx = f[2] - f[0], dz = f[3] - f[1], l2 = dx * dx + dz * dz;
            const t = l2 ? Math.max(0, Math.min(1, ((x - f[0]) * dx + (z - f[1]) * dz) / l2)) : 0;
            best = Math.min(best, Math.hypot(x - (f[0] + dx * t), z - (f[1] + dz * t)));
        }
        return best;
    }

    /** Where a fork's landmark stands: its front corner (as you arrive), clear of every way through the square. */
    function landmarkSpot(j, sq) {
        const h = j.heading, side = j.corner === 'left' ? (h + 3) % 4 : (h + 1) % 4, off = 2 - sq - 0.72;
        return { x: j.x * CELL + 2 + (DX[h] + DX[side]) * off, z: j.y * CELL + 2 + (DY[h] + DY[side]) * off };
    }

    /** Where a dead end's character lives (data/themes/*.js gags[id].home; outdoors its `out` when it has one). */
    function homeIn(th, look, gag) {
        const g = gag && th.gags && th.gags[gag], h = g && g.home;
        if (!h) return null;
        return look.outdoor && h.out ? Object.assign({}, h, h.out, { out: null }) : h;
    }
    // Homes that need no end wall behind them (js/maze/decorator.js): the rest keep theirs (no quay rail there; at the
    // harbour a shed stands behind it).
    const OPEN_HOMES = NMM.Decorator.OPEN_HOMES;
    // Landmarks that stand against a wall of their square, and how a landmark stands in a level's place
    // (js/maze/decorator.js mountOf: 'ceiling', 'wall', 'ground', 'far' ...; null: on its little plinth).
    const WALL_MOUNTS = NMM.Decorator.WALL_MOUNTS || ['wall', 'shelf', 'hearth'];
    const mountIn = (th, lv, id) => (NMM.Decorator.mountOf ? NMM.Decorator.mountOf(th, lv.area, id) : null);

    /**
     * The harbour (look.kit.harbour: the Docks are quays and piers over the water): plenty of open water in view, and
     * partly blocked areas where it makes sense, while the walk stays on set paths. Every empty cell beside the maze is open water (the path's side there is a low quay wall) or a shed (a warehouse
     * with a roof: the path's side there is its wall):
     *   - open water wherever something needs it: the ship's quay and the landing jetty (level.water), a boat's berth
     *     and anything that looks out to sea (sights `water` / `by: 'water'`: water on its three other sides and beyond),
     *     a fork's landmark that belongs at the quay's edge (landmarks `by: 'water'`: its corner);
     *   - a shed round an archway (o.exitArch: the way on into the place's next part; o.startArch: the way you came in
     *     from its first part): a gateway through a warehouse, not a doorway standing alone on a pier;
     *   - a shed behind a landmark that belongs against a building (`by: 'wall'`: the shell shop, the tavern), and
     *     behind a dead end's home that needs its end wall (the store room door, the rat hole);
     *   - else a shed between two paths and on the inside of every corner (a turn stays blind), and along a quay about
     *     `sheds` of the rest, in runs (value noise); the rest is open water.
     * Returns Map 'x,y' -> 'water' | 'shed' for every empty cell touching the maze (further out is all open water).
     *
     * The other outdoor places the same way (look.kit.grounds; every adventure has reasonable spots to see outward
     * from): 'open' ground (a lawn,
     * a clearing, the launch apron, the crater floor: a low wall there) or 'mass' (a block of hedge, jungle, stacked
     * containers, rock: the path's side there is its wall), `share` of the cells along one path being mass.
     */
    function groundOf(lv, cells, kit, th, look, o) {
        o = o || {};
        const HBR = !!kit.harbour, hb = kit.harbour || kit.grounds || {}, out = new Map(), forced = new Map();
        const OPEN = HBR ? 'water' : 'open', MASS = HBR ? 'shed' : 'mass';
        const force = (x, y, v, strong) => {
            const k = key(x, y);
            if (cells.has(k)) return;
            const p = forced.get(k);
            if (p && (p.strong || !strong)) return;
            forced.set(k, { v: v, strong: !!strong });
        };
        // What each maze of the place needs (o.beyond: the other one, through the archway), the first part's first, so
        // both parts' builds agree on every cell between them.
        // (o.exitBy / o.startBy: 'mass' a block round an archway or a building; 'open' ground behind the beach, the pad,
        // the park; older callers say exitArch / startArch)
        const byOr = (by, arch) => (by !== undefined ? by : arch ? 'mass' : null);
        const mazes = [{ lv: lv, dx: 0, dy: 0, exitBy: byOr(o.exitBy, o.exitArch), startBy: byOr(o.startBy, o.startArch) }];
        if (o.beyond && o.beyond.level) {
            const B = o.beyond.level, by = endByOf(B, kit, th);
            mazes.push({ lv: B, dx: o.beyond.dx, dy: o.beyond.dy, exitBy: by.exit, startBy: by.start });
            const part = m => (m.lv.campaign ? m.lv.campaign.part : 0);
            mazes.sort((a, b) => part(a) - part(b));
        }
        for (const M of mazes) {
            const m = M.lv, F = (x, y, v, strong) => force(x + M.dx, y + M.dy, v, strong);
            for (const w of m.water || []) F(w.x, w.y, OPEN, true);
            for (const s of m.sights || []) {
                const sg = th.sights && th.sights[s.id];
                if (!sg || !(sg.water || sg.by === 'water')) continue;
                for (const d of [s.dir, (s.dir + 1) % 4, (s.dir + 3) % 4]) F(s.x + DX[d], s.y + DY[d], OPEN, true);
                const px = -DY[s.dir], py = DX[s.dir];
                for (let t = 1; t <= 2; t++) for (let u = -1; u <= 1; u++) F(s.x + DX[s.dir] * t + px * u, s.y + DY[s.dir] * t + py * u, OPEN, true);
            }
            // (a room is a building: its walls stand all round it; a yard and a view are open ground round about:
            // js/maze/decorator.js KEEP, the cells it kept for them)
            for (const s of m.sights || []) {
                const st = sceneSetting(th, kit, s.id), keep = st && NMM.Decorator && NMM.Decorator.KEEP && NMM.Decorator.KEEP[st];
                if (!keep) continue;
                const px = -DY[s.dir], py = DX[s.dir];
                if (st !== 'room') F(s.x, s.y, OPEN, true);
                for (const [t, u] of keep) F(s.x + DX[s.dir] * t + px * u, s.y + DY[s.dir] * t + py * u, st === 'room' ? MASS : OPEN, st !== 'room');
            }
            for (const [by, c, d] of [[M.exitBy, m.exit, exitDir(m)], [M.startBy, m.start, (m.start.heading + 2) % 4]]) {
                if (by === 'mass') for (let u = -1; u <= 1; u++) F(c.x + DX[d] - DY[d] * u, c.y + DY[d] + DX[d] * u, MASS, true);
                else if (by === 'open') for (let t = 1; t <= 2; t++) for (let u = -1; u <= 1; u++) F(c.x + DX[d] * t - DY[d] * u, c.y + DY[d] * t + DX[d] * u, OPEN, true);
            }
            for (const j of m.forks || []) {
                const lm = j.landmark && th.landmarks && th.landmarks[j.landmark];
                if (!lm) continue;
                // (and elsewhere one mounted on a wall, mountIn: a block behind its wall, so it stands full height. A
                // cuckoo clock or a stable front on a low garden wall made no sense)
                const v = lm.by ? (lm.by === 'water' ? OPEN : MASS) : WALL_MOUNTS.indexOf(mountIn(th, m, j.landmark)) >= 0 ? MASS : null;
                if (!v) continue;
                const h = j.heading, side = j.corner === 'left' ? (h + 3) % 4 : (h + 1) % 4;
                F(j.x + DX[h] + DX[side], j.y + DY[h] + DY[side], v);
                for (const d of [h, side]) F(j.x + DX[d], j.y + DY[d], v);
            }
            for (const e of m.ends || []) {
                const hm = e.kind === 'deadend' && homeIn(th, look, e.gag);
                if (hm && OPEN_HOMES.indexOf(hm.set) < 0) F(e.x + DX[e.dir], e.y + DY[e.dir], MASS);
            }
            // (open ground beyond the corner of a landmark that stands far out on it at its real size, mountIn 'far': the
            // rocket engine on its test stand, the ice cream van. After the homes, whose end walls keep their block)
            for (const j of m.forks || []) {
                if (!j.landmark || mountIn(th, m, j.landmark) !== 'far') continue;
                const h = j.heading, side = j.corner === 'left' ? (h + 3) % 4 : (h + 1) % 4;
                F(j.x + DX[h] + DX[side], j.y + DY[h] + DY[side], OPEN);
                for (const d of [h, side]) F(j.x + DX[d], j.y + DY[d], OPEN);
            }
        }
        // (each maze its own runs of sheds; a campaign place's two mazes share theirs, in the place's own frame)
        const hs = placeHash(lv);
        const org = lv.campaign && lv.origin ? lv.origin : { x: 0, y: 0 };
        const ox = ((hs >>> 0) % 997) * 0.37 + org.x, oy = ((hs >>> 10) % 991) * 0.41 + org.y, share = HBR ? (hb.sheds == null ? 0.3 : hb.sheds) : (hb.share == null ? 0.45 : hb.share);
        for (const c of cells.values()) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
            const x = c.x + dx, y = c.y + dy, k = key(x, y);
            if (cells.has(k) || out.has(k)) continue;
            const f = forced.get(k);
            if (f) { out.set(k, f.v); continue; }
            let n = 0;
            for (let d = 0; d < 4; d++) if (cells.has(key(x + DX[d], y + DY[d]))) n++;
            out.set(k, n >= 2 || (n === 1 && shedNoise(x + ox, y + oy) < share) ? MASS : OPEN);
        }
        return out;
    }
    /** Smooth noise (0..1, evenly spread) for runs of sheds along a quay: a run is two or three cells long. */
    function shedNoise(x, y) {
        const v = noise(x * 0.55, y * 0.55) * 0.6 + noise(x * 0.55 + 31.7, y * 0.55 + 7.3) * 0.4;
        // (sums of noise bunch round the middle: spread back out to an even 0..1)
        return Math.max(0, Math.min(1, 0.5 + (v - 0.5) * 2.4));
    }
    /**
     * The empty cell behind wall face f of cell c (the mass the wall belongs to): straight back, or, for a short wall
     * at a corner (an arm's side, a square's shoulder, an alcove's mouth), the cell across that corner. Null when the
     * maze is there.
     */
    function behindOf(cells, c, f) {
        const mx = (f[0] + f[2]) / 2, mz = (f[1] + f[3]) / 2, cx = c.x * CELL + 2, cz = c.y * CELL + 2;
        const len = Math.hypot(f[2] - f[0], f[3] - f[1]) || 1;
        // along the wall, toward its end further from the cell's middle
        const far = Math.hypot(f[2] - cx, f[3] - cz) > Math.hypot(f[0] - cx, f[1] - cz) ? 1 : -1;
        const tx = (f[2] - f[0]) / len * far, tz = (f[3] - f[1]) / len * far;
        for (const [back, side] of [[1.3, 0], [0.3, 1.2], [1.3, 1.2]]) {
            const k = key(Math.floor((mx - f[4] * back + tx * side) / CELL), Math.floor((mz - f[5] * back + tz * side) / CELL));
            if (!cells.has(k)) return k;
        }
        return null;
    }

    /**
     * The way in and the way out, built as the story says, never a plain brick wall (the way from the ship's hold
     * into the jungle is the island's beach, where you start), so the little logical things are accounted for.
     * Per place: how you came in (data/campaigns.js places[area].from: the ladder down from the deck hatch, the landing
     * beach, the steps down the cliff ...) and how its own way out stands (the ladder up to the deck, the cave mouth,
     * your front door ...). Not the archway between a place's two mazes (an open archway: throughArch), nor the docks'
     * jetty and ship, the rocket or the escape pod out on the open ground (kit.start / kit.exit 'open'), nor a way out
     * that is its own gateway (kit.exit 'none': the treasure chest, the portal). Each kind:
     *   open   the square's wall opens onto it (steps, a passage, the open air); else it is built against the wall
     *   deep   free cells it needs straight back from the square (the place's other maze, the travel scenes and the
     *          cells they keep are taken); wide: with the cells either side free as well
     *   by     outdoors, what lies on the ground behind it: 'open' ground (the beach, the landing pad, the park) or a
     *          'mass' (the building, the gatehouse, the house)
     *   else   without that room: the next kind to try ('trail': out between the walls onto the open ground; 'shut':
     *          a door; 'none': the way out's own picture at the wall). Never the archway walled up behind (you never
     *          walk into a brick wall to enter a new maze: you go through a door, or a clear way forward)
     */
    const END_KINDS = {
        hatch: { open: false },                                                  // a ladder up to an open hatch in the deck above
        beach: { open: true, deep: 3, wide: 3, by: 'open', else: 'trail' },       // the landing beach, the sea, the ship at anchor
        steps: { open: true, deep: 1, else: 'shut' },                             // stone steps up to the daylight or the floor above
        ivy: { open: true, deep: 1, else: 'shut' },                               // a short rock passage out to the cove, ivy hung across it
        building: { open: true, deep: 1, by: 'mass', else: 'shut' },              // the door of mission control, its hall behind
        airlock: { open: true, deep: 1, else: 'shut' },                           // a round hatch, the docking tube behind
        pad: { open: true, deep: 1, by: 'open', else: 'shut' },                   // the landing pad, the shuttle on it
        pod: { open: true, deep: 2, wide: 1, by: 'open', else: 'trail' },         // the escape pod where it came down
        park: { open: true, deep: 2, by: 'open', else: 'trail' },                 // a garden gate onto the park, the rocket on the lawn
        gatehouse: { open: true, deep: 1, by: 'mass', else: 'shut' },             // the castle gates, open, the gate passage behind
        greatdoor: { open: true, deep: 1, by: 'mass', else: 'shut' },             // great double doors swung open
        bookcase: { open: true, deep: 1, else: 'none' },                          // a bookcase swung open on a stone passage
        panel: { open: true, deep: 1, else: 'shut' },                             // a wall panel swung open on the secret passage
        grand: { open: true, deep: 1, else: 'none' },                             // the grand staircase
        turret: { open: true, deep: 1, else: 'shut' },                            // the tower door, the stairs down behind it
        climb: { open: true, deep: 1, else: 'none' },                             // steps up to the very top of the tower
        house: { open: true, deep: 1, by: 'mass', else: 'none' },                 // your own front door
        cliff: { open: true, deep: 3, wide: 3, by: 'open', else: 'none' },        // the stone gate at the top of the cliffs
        mouth: { open: true, deep: 2, wide: 1, else: 'none' },                    // the cave mouth, the sea, the rowing boat
        trail: { open: true, deep: 1, by: 'open', else: 'shut' },                 // out between the walls onto the open ground
        shut: { open: false, by: 'mass' }                                          // a door, shut (no room behind the wall)
    };
    const ENDS = {
        'pirate/hold': { start: 'hatch', exit: 'hatch' },
        'pirate/jungle': { start: 'beach', exit: 'cliff' },
        'pirate/caves': { start: 'steps', exit: 'mouth' },
        'pirate/treasure': { start: 'ivy' },
        'space/launch': { start: 'building' },
        'space/station': { start: 'airlock', exit: 'airlock' },
        'space/asteroids': { start: 'pad' },
        'space/ruins': { start: 'pod' },
        'space/home': { start: 'park', exit: 'house' },
        'castle/courtyard': { start: 'gatehouse', exit: 'greatdoor' },
        'castle/library': { start: 'greatdoor', exit: 'bookcase' },
        'castle/portrait': { start: 'panel', exit: 'grand' },
        'castle/dungeon': { start: 'steps', exit: 'steps' },
        'castle/tower': { start: 'turret', exit: 'climb' }
    };
    /** Cells taken round a level: its own, its travel scenes and the cells they keep, its open water, and its place's other maze's. */
    function takenRound(lv, th, kit) {
        const out = new Set();
        const add = (m, dx, dy) => {
            for (const c of m.cells) out.add(key(c.x + dx, c.y + dy));
            for (const w of m.water || []) out.add(key(w.x + dx, w.y + dy));
            for (const s of m.sights || []) {
                out.add(key(s.x + dx, s.y + dy));
                const st = sceneSetting(th, kit, s.id), keep = st && NMM.Decorator && NMM.Decorator.KEEP && NMM.Decorator.KEEP[st];
                const px = -DY[s.dir], py = DX[s.dir];
                for (const [t, u] of keep || []) out.add(key(s.x + dx + DX[s.dir] * t + px * u, s.y + dy + DY[s.dir] * t + py * u));
            }
        };
        add(lv, 0, 0);
        const B = beyondOf(lv);
        if (B) add(B.level, B.dx, B.dy);
        return out;
    }
    /** The blocks a home's end wall wants behind it (a door, a shelf in the wall: groundOf), round a level: its own dead
     *  ends' and its place's other maze's. */
    function homeBlocksRound(lv, th) {
        const out = new Set(), area = th.areas && th.areas[lv.area], look = area && area.look;
        if (!look) return out;
        const add = (m, dx, dy) => {
            for (const e of m.ends || []) {
                const hm = e.kind === 'deadend' && homeIn(th, look, e.gag);
                if (hm && OPEN_HOMES.indexOf(hm.set) < 0) out.add(key(e.x + DX[e.dir] + dx, e.y + DY[e.dir] + dy));
            }
        };
        add(lv, 0, 0);
        const B = beyondOf(lv);
        if (B) add(B.level, B.dx, B.dy);
        return out;
    }
    /** Free room behind cell `at` along d: cells straight back (deep), and with the cells either side free too (wide), up to 5. */
    function roomOf(taken, at, d) {
        let deep = 0, wide = 0;
        for (let k = 1; k <= 5; k++) { if (taken.has(key(at.x + DX[d] * k, at.y + DY[d] * k))) break; deep = k; }
        for (let k = 1; k <= 5; k++) {
            if ([-1, 0, 1].some(u => taken.has(key(at.x + DX[d] * k - DY[d] * u, at.y + DY[d] * k + DX[d] * u)))) break;
            wide = k;
        }
        return { deep: deep, wide: wide };
    }
    /**
     * How a level's way in and way out are built (ENDS): { start, exit }, each an END_KINDS name, 'arch' or 'none' (no
     * room for it here), or null (as before: the archway, the open jetty, the place's own way out).
     */
    function endsOf(lv, th, kit) {
        const E = ENDS[th.id + '/' + lv.area], out = { start: null, exit: null };
        if (!E || !lv.start || !lv.exit) return out;
        let taken = null, blocks = null;
        const fit = (kind, at, d, tries) => {
            const K = END_KINDS[kind];
            if (!K || !(K.deep || K.wide)) return kind;
            // (without the room: the next kind it names, in turn)
            const next = () => (K.else && (tries || 0) < 4 ? fit(K.else, at, d, (tries || 0) + 1) : K.else || 'shut');
            taken = taken || takenRound(lv, th, kit);
            const r = roomOf(taken, at, d);
            // (open ground behind it, the cells groundOf opens: never where a home's end wall wants its block, or its
            // door would open onto nothing; a home next to the way in keeps its block, and the way in is a door)
            if (K.by === 'open') {
                blocks = blocks || homeBlocksRound(lv, th);
                for (let t = 1; t <= 2; t++) for (let u = -1; u <= 1; u++) if (blocks.has(key(at.x + DX[d] * t - DY[d] * u, at.y + DY[d] * t + DX[d] * u))) return next();
            }
            return r.deep >= (K.deep || 0) && r.wide >= (K.wide || 0) ? kind : next();
        };
        // (the way in from the place's first maze, and the archway on into its second, stay open archways)
        if (E.start && !(lv.campaign && lv.campaign.part === 2) && !(kit.start === 'open' && lv.startOpen)) out.start = fit(E.start, lv.start, (lv.start.heading + 2) % 4);
        if (E.exit && !(lv.exitInfo && lv.exitInfo.arch)) out.exit = fit(E.exit, lv.exit, exitDir(lv));
        // (one island, one shore: a landing beach and cliffs down to the same sea never both, kit.island: the jungle
        // lands you on its beach, and its old stone gate stands against the far wall)
        if (out.start === 'beach' && out.exit === 'cliff') out.exit = END_KINDS.cliff.else;
        return out;
    }
    /** What lies on the outdoor ground behind a way in or out of this style: a block ('mass'), 'open' ground, or nothing asked. */
    const endBy = s => (s === 'arch' ? 'mass' : END_KINDS[s] ? END_KINDS[s].by || null : null);
    /** The ground behind a level's way in and way out (groundOf, for the place's other maze): { start, exit }. */
    function endByOf(m, kit, th) {
        const b = endsOf(m, th, kit);
        const ex = m.exitInfo && m.exitInfo.arch ? 'arch' : b.exit ? b.exit : kit.exit === 'open' ? (m.exitOpen ? 'open' : kit.exitElse || 'arch') : kit.exit || 'arch';
        const st = kit.start === 'open' && m.startOpen ? 'open' : b.start || 'arch';
        return { exit: ex === 'open' ? null : endBy(ex), start: st === 'open' ? null : endBy(st) };
    }

    // The Portrait Hall's paintings (kit.pictures.sets, data/themes/castle.js): each sheet's shape, its canvas in metres
    // (head-and-shoulders 4:5, the first four square, full length 2:3, landscape 3:2); tools/cut.py PAINT_CELL lays them.
    const PAINT_SHAPES = { square: { w: 0.8, h: 0.8 }, bust: { w: 0.8, h: 1.0 }, tall: { w: 0.8, h: 1.2 }, wide: { w: 1.26, h: 0.84 } };
    const FLOOR_LAMPS = ['post', 'torch', 'orb'];
    const LAMP_Y = { lantern: null, panel: null, post: 2.55, torch: 2.15, orb: 1.5, sconce: 2.05 };

    function build(api) {
        const THREE = api.THREE, root = api.root, lv = api.level, th = api.theme, look = api.look, contrast = api.contrast;
        const kit = Object.assign({ depth: 0.8, square: 0.25, alcove: 0.55 }, look.kit);
        const tid = th.id, rnd = api.rnd;
        const H = kit.wall.h, y0 = api.pathY;
        const lampKind = kit.lamp || 'post';
        // (a campaign stage: the place's other maze, built bare behind the archway between them: beyondOf)
        const beyond = api.beyond && api.beyond.level ? api.beyond : null;
        const cells = cellsOf(lv, kit, th, beyond);
        const rough = kit.wall.rough || 0, hedge = !!kit.wall.hedge;
        // A harbour just below the quays (kit.outside.water): its level, where walls, quay edges and berths go down to.
        const OUT = kit.outside || null;
        // (the open ground's level outside, where it lies a little below the paths)
        const groundY = y0 + (OUT && OUT.ground && OUT.y != null && OUT.y < 0 && OUT.y > -0.6 ? OUT.y : 0);
        const seaY = look.outdoor && OUT && OUT.ground && OUT.water && OUT.y != null && OUT.y < -0.1 && OUT.y > -0.6 ? y0 + OUT.y : null;
        // A berth's water: the harbour itself outdoors, else a pool of the place's water a little below the floor.
        const berthY = seaY != null ? seaY : y0 - 0.32;
        // Open water the maze keeps clear (lv.water, from the generator: behind an open start, beyond an open way out).
        const waterAt = new Set((lv.water || []).map(w => key(w.x, w.y)));
        const waterOf = (x, y, d) => (NMM.Generator && NMM.Generator.waterOf ? NMM.Generator.waterOf({ x: x, y: y }, d) : []);
        const clearAhead = (x, y, d) => { const w = waterOf(x, y, d); return w.length > 0 && w.every(k => !cells.has(k)); };
        // The way out (kit.exit): 'arch' (default) an archway set into the far wall of the last square; 'none' the
        // exit stands against that wall itself (it brings its own frame: a gate, a portal, a cave mouth, a chest);
        // 'open' the far wall opens onto the world outside and the exit waits out there (a ship at the quay). Only
        // where open water or ground is kept clear beyond it (the generator's open exit; a ship in an archway with
        // passages behind it made no sense): otherwise kit.exitElse.
        const exD = exitDir(lv), exCell = cells.get(key(lv.exit.x, lv.exit.y));
        const outX = lv.exit.x + DX[exD], outY = lv.exit.y + DY[exD];
        let exitStyle = lv.exitInfo && lv.exitInfo.arch ? 'arch' : (kit.exit || 'arch');
        const atEdge = outX < 0 || outY < 0 || outX >= lv.width || outY >= lv.height;
        if (exitStyle === 'open' && !(lv.exitOpen || clearAhead(lv.exit.x, lv.exit.y, exD) || (atEdge && !lv.water))) exitStyle = kit.exitElse || 'arch';
        // How the way in and the way out are built as the story says (ENDS, endsOf): the ladder up to the deck hatch,
        // the landing beach, the cave mouth ... ('built'); without the room for it, the archway or the way out's own
        // picture against the wall.
        const ends = endsOf(lv, th, kit);
        if (ends.exit) exitStyle = END_KINDS[ends.exit] ? 'built' : ends.exit;
        const exitKind = exitStyle === 'built' ? ends.exit : null;
        const exitOpen = !!exitKind && END_KINDS[exitKind].open && !!exCell;
        if ((exitStyle === 'open' || exitOpen) && exCell) exCell.open[exD] = true;
        // The way you came in (kit.start): an archway in the start's back wall, or 'open' (the docks' landing jetty:
        // the start's back opens onto the harbour, where open water was kept clear), or built as the story says.
        const stD = (lv.start.heading + 2) % 4, stCell = cells.get(key(lv.start.x, lv.start.y));
        const startOpen = kit.start === 'open' && !!lv.startOpen && !!stCell;
        if (startOpen) stCell.open[stD] = true;
        const startKind = !startOpen && stCell && ends.start && END_KINDS[ends.start] ? ends.start : null;
        const startOpenBuilt = !!startKind && END_KINDS[startKind].open;
        if (startOpenBuilt) stCell.open[stD] = true;
        const shapes = new Map();
        for (const [k, c] of cells) shapes.set(k, shapeOf(c, kit.depth));
        const junctionAt = new Map((lv.forks || []).map(j => [key(j.x, j.y), j]));
        const landmarkAt = new Map();
        for (const j of lv.forks || []) if (j.landmark) landmarkAt.set(j.id, landmarkSpot(j, kit.square));
        const homeOf = gag => homeIn(th, look, gag);
        // Homes that need their end wall standing (a doorway, a hole in it, a web across it): no quay rail there.
        const endWalls = new Set();
        for (const e of lv.ends || []) { const h = e.kind === 'deadend' && homeOf(e.gag); if (h && OPEN_HOMES.indexOf(h.set) < 0) endWalls.add(key(e.x, e.y) + ',' + e.dir); }
        // The way you came in: an archway in the start's back wall (or, open, the start square's edge). Where the
        // place's other maze is through it (cellsOf `join`), the archway stands open between the two squares, on the
        // line between their cells.
        const stJoin = !!(stCell && stCell.join === stD), exJoin = !!(exCell && exCell.join === exD);
        const stBack = startOpen || startOpenBuilt || stJoin ? 2 : 2 - (stCell ? stCell.c : kit.square);
        const startWall = { x: lv.start.x * CELL + 2 + DX[stD] * stBack, z: lv.start.y * CELL + 2 + DY[stD] * stBack };
        const exBack = exitStyle === 'open' || exitOpen || exJoin ? 2 : 2 - (exCell ? exCell.c : kit.square);
        const exitWall = { x: lv.exit.x * CELL + 2 + DX[exD] * exBack, z: lv.exit.y * CELL + 2 + DY[exD] * exBack };
        // Where cut-outs stand against a wall (the way out, dead ends, travel scenes, landmarks): ribs and paintings
        // keep clear of them (a rib stood right in front of a character).
        const clearSpots = [[exitWall.x, exitWall.z, 1.7], [startWall.x, startWall.z, 1.7]];
        // (a dead end with a home built in it keeps its end wall and the last metre of its side walls clear)
        for (const e of lv.ends || []) {
            const home = e.kind === 'deadend' && homeOf(e.gag), at = home ? 1.0 : 1.2;
            clearSpots.push([e.x * CELL + 2 + DX[e.dir] * at, e.y * CELL + 2 + DY[e.dir] * at, home ? 1.45 : 0.9]);
        }
        for (const s of lv.sights || []) clearSpots.push([s.x * CELL + 2 + DX[s.dir] * 1.4, s.y * CELL + 2 + DY[s.dir] * 1.4, 1.6]);
        for (const s of landmarkAt.values()) clearSpots.push([s.x, s.z, 0.75]);
        const keepsClear = (x, z) => clearSpots.every(c => Math.hypot(c[0] - x, c[1] - z) > c[2]);

        // Overlooks: outer walls of edge corridors with nothing of the maze beyond them.
        const OV = kit.overlook === false ? null : Object.assign(look.outdoor ? { kind: 'rail', h: 1.05 } : { kind: 'window', sill: 1.0, top: 2.45 }, kit.overlook || {});
        const overlooks = new Map();     // 'x,y,s' -> { x, y, s }
        // The harbour (groundOf): open water or a shed beside every path. Each wall face is a low quay wall where open
        // water lies behind it (any length: an arm's side and a square's shoulder too), else the wall of a shed.
        const HB = kit.harbour && OV && OV.kind === 'rail' && seaY != null ? kit.harbour : null;
        // The other outdoor places the same way (kit.grounds): open ground or a block of hedge, jungle, containers or
        // rock beside every path; low walls onto the open ground, the rest of the wall the block's side.
        const GR = HB || (kit.grounds && OV && OV.kind === 'rail' && look.outdoor ? kit.grounds : null);
        const OPEN = HB ? 'water' : 'open', MASS = HB ? 'shed' : 'mass';
        const ground = GR ? groundOf(lv, cells, kit, th, look, { exitBy: exitStyle === 'arch' ? 'mass' : exitKind ? endBy(exitKind) : null, startBy: startOpen ? null : startKind ? endBy(startKind) : 'mass', beyond: beyond }) : null;
        // (out on the open ground behind a built way in or out: the beach, the landing pad, the park, the cliff top)
        const openOut = look.outdoor && ((startKind && endBy(startKind) === 'open') || (exitKind && endBy(exitKind) === 'open'));
        // What is built at a way in or out (BUILD, below) keeps scenery off it (the far landmarks, the open ground's dress).
        const endAreas = [];
        const inEndArea = (x, z, r) => endAreas.some(a => x > a[0] - r && x < a[2] + r && z > a[1] - r && z < a[3] + r);
        // (outdoors a building at a way in or out stands in the block behind it, endBy 'mass': mission control, the
        // gatehouse, the keep, your own house. The block keeps its sides, so the walls round it close as they always
        // did, and the building stands inside them and rises out of them: the block's flat top is left off)
        const builtCells = new Set();
        if (ground && look.outdoor) {
            for (const [kind, at, d] of [[startKind, lv.start, stD], [exitKind, lv.exit, exD]]) {
                const k = kind && kind !== 'shut' && endBy(kind) === 'mass' ? key(at.x + DX[d], at.y + DY[d]) : null;
                if (k && !cells.has(k) && ground.get(k) === MASS) builtCells.add(k);
            }
        }
        // Jungle Island (kit.island; a real island, and its beach is where you start): the ground is an island round the place's mazes and their travel scenes, reaching a cell out
        // beyond them, and the sea lies all round it out into the haze. Its shore is a beach running down into the sea
        // or, where you leave by the old stone gate at the top of the island's cliffs, cliffs (endsOf never asks for both).
        let island = null;
        if (kit.island && look.outdoor && ground) {
            const solid = new Set(cells.keys());
            const scenesOf = (ss, dx, dy) => {
                for (const s of ss || []) {
                    solid.add(key(s.x + dx, s.y + dy));
                    const st = sceneSetting(th, kit, s.id), keep = st && NMM.Decorator && NMM.Decorator.KEEP && NMM.Decorator.KEEP[st];
                    const px = -DY[s.dir], py = DX[s.dir];
                    for (const [t, u] of keep || []) solid.add(key(s.x + dx + DX[s.dir] * t + px * u, s.y + dy + DY[s.dir] * t + py * u));
                }
            };
            scenesOf(lv.sights, 0, 0);
            if (beyond) scenesOf(beyond.level.sights, beyond.dx, beyond.dy);
            const land = new Set(ground.keys());
            for (const k of solid) { const p = k.split(','), x = +p[0], y = +p[1]; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) land.add(key(x + dx, y + dy)); }
            const IS = kit.island === true ? {} : kit.island, cliffs = exitKind === 'cliff';
            /** How far (x, z) lies from the land, 0 on it (looking 3 cells round; further is far out at sea). */
            const dist = (x, z) => {
                const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
                let best = 99;
                for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
                    if (!land.has(key(cx + dx, cz + dz))) continue;
                    const ax = (cx + dx) * CELL, az = (cz + dz) * CELL;
                    best = Math.min(best, Math.hypot(Math.max(ax - x, 0, x - ax - CELL), Math.max(az - z, 0, z - az - CELL)));
                }
                return best;
            };
            island = {
                land: land, solid: solid, cliffs: cliffs, dist: dist,
                seaY: y0 + (cliffs ? (IS.cliff != null ? IS.cliff : -4.6) : (IS.sea != null ? IS.sea : -0.45)),
                // (the beach: sand from the land's edge down into the sea, about 2.6 m out to the water's edge, then the
                // seabed; an inlet two cells across holds water down its middle)
                sandY: (x, z) => { const d = dist(x, z); return groundY - Math.max(0, d - 0.4) * 0.15 - Math.max(0, d - 2.2) * 0.15; }
            };
        }
        const lowFaces = new Map();      // face -> its overlook (the harbour, and every place with grounds)
        const sideOf = f => (f[4] === 0 && f[5] === 1 ? 0 : f[4] === -1 && f[5] === 0 ? 1 : f[4] === 0 && f[5] === -1 ? 2 : 3);
        if (GR) {
            // (a gun platform's parapet is low enough for its cannon to look over)
            const parapet = new Map();
            for (const s of lv.sights || []) { const sg = th.sights && th.sights[s.id]; if (sg && sg.build === 'cannon') parapet.set(key(s.x, s.y), 0.78); }
            for (const [k, sh] of shapes) {
                const c = cells.get(k);
                if (c.berth) continue;          // (a berth is open water all round: the boat moored there is what you see)
                if (c.scene === 'room') continue;   // (a room's walls stand full height all round: it is a building)
                for (const f of sh.faces) {
                    let b = behindOf(cells, c, f);
                    // (a yard's or a view's wall is low all round: the pieces beside its way in have the path behind
                    // them and stood up as tall pillars. Theirs is the open ground beside the yard on their side)
                    if (!b && (c.scene === 'yard' || c.scene === 'view') && c.sight) {
                        const d = c.sight.dir, px = -DY[d], py = DX[d];
                        const u = ((f[0] + f[2]) / 2 - c.x * CELL - 2) * px + ((f[1] + f[3]) / 2 - c.y * CELL - 2) * py >= 0 ? 1 : -1;
                        const bk = key(c.x + px * u, c.y + py * u);
                        if (!cells.has(bk)) b = bk;
                    }
                    if (!b || (ground.get(b) || OPEN) !== OPEN) continue;
                    // (a dead end's home that needs its end wall keeps it)
                    if (endWalls.has(k + ',' + sideOf(f))) continue;
                    const o = { x: c.x, y: c.y, s: sideOf(f), forced: true, byGround: true, harbour: !!HB, behind: b };
                    if (parapet.has(k)) o.h = parapet.get(k);
                    lowFaces.set(f, o);
                }
            }
        }
        // At the harbour a landmark that belongs against a building stands in front of its own front (`set`: the shell
        // shop, the tavern), built into the square's wall beside the landmark's corner (a shed's wall): u along the
        // wall from that corner, v out from it. Ribs keep clear of it. At a crossing the square has no wall there, only
        // corner stubs: the front goes in the wall of the way on ahead, on the landmark's side (else the side way's far
        // wall), round the same corner and with the same shed behind it, starting as near the landmark as it fits.
        const setFrames = [];
        const longFace = (k, s) => { const sh = shapes.get(k); return sh ? sh.faces.find(q => sideOf(q) === s && Math.hypot(q[2] - q[0], q[3] - q[1]) > 2) || null : null; };
        if (HB) for (const j of lv.forks || []) {
            const lm = j.landmark && th.landmarks && th.landmarks[j.landmark];
            if (!lm || !lm.set) continue;
            const k = key(j.x, j.y), c = cells.get(k), h = j.heading, side = j.corner === 'left' ? (h + 3) % 4 : (h + 1) % 4;
            const ws = !c.open[h] ? h : !c.open[side] ? side : null;
            let f = ws == null ? null : longFace(k, ws), fk = k, shift = 0;
            if (ws == null) {
                const tries = [[key(j.x + DX[h], j.y + DY[h]), side], [key(j.x + DX[side], j.y + DY[side]), h]];
                for (const [tk, ts] of tries) {
                    const q = longFace(tk, ts);
                    if (q && !lowFaces.has(q)) { f = q; fk = tk; shift = 1.2; break; }
                }
            }
            if (!f || lowFaces.has(f)) continue;
            const qx = c.x * CELL + 2 + (DX[h] + DX[side]) * 2, qz = c.y * CELL + 2 + (DY[h] + DY[side]) * 2;
            const atA = Math.hypot(f[0] - qx, f[1] - qz) < Math.hypot(f[2] - qx, f[3] - qz);
            const ox = atA ? f[0] : f[2], oz = atA ? f[1] : f[3], len = Math.hypot(f[2] - f[0], f[3] - f[1]);
            const tx = (atA ? f[2] - f[0] : f[0] - f[2]) / len, tz = (atA ? f[3] - f[1] : f[1] - f[3]) / len, nx = f[4], nz = f[5];
            const S = { set: lm.set, fork: j, face: f, ck: fk, len: len, shift: shift };
            S.W = (u, v, y) => [ox + tx * (u - shift) + nx * v, y, oz + tz * (u - shift) + nz * v];
            S.behind = [ox + tx * len / 2 - nx, oz + tz * len / 2 - nz];
            for (const u of [1.6, 2.2, 2.8, 3.4]) { const p = S.W(u, 0, 0); clearSpots.push([p[0], p[2], 0.45]); }
            setFrames.push(S);
        }
        // Landmarks that stand against a wall of their square (mountIn 'wall', 'shelf', 'hearth'; every object belongs
        // where it is): the clock, the air vent, the airlock, the fireplace, the stable door, the galley hearth. On the wall ahead as you
        // arrive (else the wall beside the corner), at their real size, from the corner along it. P.at(u, v, y): u metres
        // along the wall from the square's middle toward the landmark's corner, v out from the wall's line. Ribs, windows
        // and paintings keep off that stretch of wall, and a lamp on the wall goes on another.
        // (the galley hearth's stone top: a little over a kerb as high as it; level with it, the two tops showed through
        // each other)
        const hearthTop = y0 + (kit.trim && Math.abs((kit.trim.h || 0) - 0.22) < 0.015 ? kit.trim.h + 0.02 : 0.22);
        const lmPlans = new Map();      // fork id -> { m, j, lm, k, h, side; on a wall: ws, f, face, at, u, v, W, ph, pw, foot }
        const mountFaces = new Set();   // the wall faces they stand against
        const lmArt = id => (th.landmarks[id] && th.landmarks[id].art) || 'lm-' + id;
        const artAspect = id => { const a = NMM.ArtIndex && NMM.ArtIndex.art && NMM.ArtIndex.art[tid + '/' + lmArt(id)]; return a ? a[0] / a[1] : 1; };
        const realH = id => (NMM.Sizes && NMM.Sizes.of ? NMM.Sizes.of(tid, 'lm-' + id) : 1.8);
        // (in front of the wall's relief, its kerb or skirting, its panelling's rail)
        const proud = Math.max(rough, kit.trim && !rough ? kit.trim.d || 0 : 0, hedge ? 0.1 : 0, kit.dado && kit.dado.rail ? 0.06 : 0) + 0.04;
        for (const j of lv.forks || []) {
            if (!j.landmark || !landmarkAt.has(j.id)) continue;
            const m = mountIn(th, lv, j.landmark);
            if (!m) continue;
            const k = key(j.x, j.y), c = cells.get(k), h = j.heading, side = j.corner === 'left' ? (h + 3) % 4 : (h + 1) % 4, lm = th.landmarks[j.landmark];
            const P = { m: m, j: j, lm: lm, k: k, h: h, side: side };
            lmPlans.set(j.id, P);
            if (WALL_MOUNTS.indexOf(m) < 0) continue;
            // (the wall ahead, else the one beside the corner; not one that is low with open ground behind it)
            let ws = null, f = null;
            for (const s of [h, side]) {
                const q = c && !c.open[s] ? longFace(k, s) : null;
                if (q && !(GR && lowFaces.has(q))) { ws = s; f = q; break; }
            }
            if (!f) { P.m = 'ground'; continue; }
            const cd = ws === h ? side : h, wl = 2 - c.c, cx = j.x * CELL + 2, cz = j.y * CELL + 2, L = 2 * wl - 0.1;
            P.ws = ws; P.f = f; P.wl = wl; P.face = Math.atan2(-DX[ws], -DY[ws]);
            P.at = (u, v, y) => [cx + DX[ws] * (wl - v) + DX[cd] * u, y, cz + DY[ws] * (wl - v) + DY[cd] * u];
            // what stands there: its picture's height and width, and how much wall it takes
            let ph, pw, W, v, foot = y0;
            if (m === 'hearth') {
                // (a brick hearth 1.6 m wide; the stew pot over its fire, on the hearth stone)
                ph = Math.min(realH(j.landmark), 1.15); pw = ph * artAspect(j.landmark);
                if (pw > 1.3) { ph *= 1.3 / pw; pw = 1.3; }
                W = 1.6; v = 0.38; foot = hearthTop;
            } else if (m === 'shelf') {
                // (a plank on brackets at 1.9 m, the owl perched on it)
                ph = 0.85; pw = ph * artAspect(j.landmark);
                if (pw > 0.9) { ph *= 0.9 / pw; pw = 0.9; }
                W = 0.95; v = 0.17; foot = y0 + 1.95;
            } else {
                // (`at`: how high its foot is; `tall`: up to the ceiling's beams; `breast`: on a chimney breast built
                // out from the wall; `stable`: in a stable's timber front; `front`: hung on a shed's timber front, as
                // the cuckoo clock in the garden is)
                const at = lm.at || 0, bh = kit.beams && kit.ceiling ? kit.beams.h : 0, extra = lm.breast ? 0.3 : lm.stable || lm.front ? 0.7 : 0;
                ph = lm.tall ? H - bh - at : Math.min(realH(j.landmark), H - at - 0.15);
                pw = ph * artAspect(j.landmark);
                if (pw + extra > L) { ph *= (L - extra) / pw; pw = L - extra; }
                W = pw + extra; foot = y0 + at;
                v = lm.breast ? 0.37 : lm.stable || lm.front ? proud + 0.02 : lm.flat ? proud : Math.max(proud + 0.06, rough + Math.max(0.2, pw / 2 * Math.sin(0.3) + 0.06));
            }
            const u = Math.max(0, Math.min(0.93, wl - W / 2 - 0.03));
            Object.assign(P, { u: u, v: v, W: W, ph: ph, pw: pw, foot: foot });
            mountFaces.add(f);
            for (let t = -W / 2; t <= W / 2 + 0.01; t += 0.4) { const p = P.at(u + t, 0, 0); clearSpots.push([p[0], p[2], 0.55]); }
        }
        if (OV && !GR) {
            let x0 = Infinity, y0c = Infinity, x1 = -Infinity, y1 = -Infinity;
            for (const c of cells.values()) { x0 = Math.min(x0, c.x); y0c = Math.min(y0c, c.y); x1 = Math.max(x1, c.x); y1 = Math.max(y1, c.y); }
            // A window (indoors) only on the maze's outermost row or column on that side: past the line of that wall
            // there is nothing of the maze at all (indoors the rest of the building would hang over the drop outside).
            // A low wall (outdoors) wherever the ground just beyond is open: the rest of the maze out there is seen
            // as it is, walls standing on the ground (their backs are drawn too, below).
            const edge = (c, s) => (s === 0 ? c.y === y0c : s === 2 ? c.y === y1 : s === 1 ? c.x === x1 : c.x === x0);
            const open = (c, s) => {
                for (let t = 1; t <= 3; t++) for (let u = -1; u <= 1; u++) if (cells.has(key(c.x + DX[s] * t + DY[s] * u, c.y + DY[s] * t - DX[s] * u))) return false;
                return true;
            };
            // (where the ground drops far away, as round a tower top, the rest of the maze would float: edge only)
            const low = kit.outside && kit.outside.ground && (kit.outside.y == null || kit.outside.y > -0.6);
            const clearBeyond = (c, s) => (OV.kind === 'window' || !low ? edge(c, s) : open(c, s));
            const cand = [];
            // Any corridor, bend or fork square (not the start or the exit: their archways) with a wall on that side.
            for (const c of cells.values()) {
                // (the other maze, behind the archway, keeps its own: none here)
                if (c.kind === 'start' || c.kind === 'exit' || c.kind === 'niche' || c.beyond) continue;
                for (let s = 0; s < 4; s++) {
                    if (c.open[s] || !clearBeyond(c, s)) continue;
                    const wx = c.x * CELL + 2 + DX[s] * 1.4, wz = c.y * CELL + 2 + DY[s] * 1.4;
                    if (keepsClear(wx, wz) && keepsClear(wx - DY[s] * 1.0, wz + DX[s] * 1.0) && keepsClear(wx + DY[s] * 1.0, wz - DX[s] * 1.0)) cand.push({ x: c.x, y: c.y, s: s });
                }
            }
            const order = cand.map(c => [rnd(), c]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
            // A low wall (outdoors) wherever a wall faces the open water kept clear by an open way out or start, and
            // round a boat's berth: the quay opens wide onto the harbour there (more open areas to see the water).
            const forced = [];
            if (OV.kind === 'rail') for (const c of cells.values()) for (let s = 0; s < 4; s++) {
                if (c.open[s] || c.beyond || endWalls.has(key(c.x, c.y) + ',' + s)) continue;
                if (c.berth || waterAt.has(key(c.x + DX[s], c.y + DY[s]))) forced.push({ x: c.x, y: c.y, s: s, forced: true });
            }
            for (const c of forced) overlooks.set(c.x + ',' + c.y + ',' + c.s, c);
            // A few more, spread out (controlled openings, not a maze of fences): about one per `per` cells (30), at
            // least `gap` cells apart (4), at most `max` (10). The docks have many (a harbour seen all along the quays).
            const want = forced.length + Math.max(2, Math.min(OV.max || 10, Math.round(cells.size / (OV.per || 30))));
            const gap = OV.gap || 4;
            const chosen = [];
            for (const c of order) {
                if (overlooks.size >= want) break;
                if (overlooks.has(c.x + ',' + c.y + ',' + c.s)) continue;
                if (chosen.some(o => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) < gap)) continue;
                chosen.push(c);
                overlooks.set(c.x + ',' + c.y + ',' + c.s, c);
            }
        }
        const overlookOf = (k, f) => {
            if (GR) return lowFaces.get(f) || null;
            if (!overlooks.size) return null;
            const s = f[4] === 0 && f[5] === 1 ? 0 : f[4] === -1 && f[5] === 0 ? 1 : f[4] === 0 && f[5] === -1 ? 2 : 3;
            const o = overlooks.get(k + ',' + s);
            return o && Math.hypot(f[2] - f[0], f[3] - f[1]) > 2 ? o : null;
        };
        // (a landmark's wall that is low after all, as with open water kept clear behind it: on the ground in its corner)
        for (const P of lmPlans.values()) if (P.f && overlookOf(P.k, P.f)) { mountFaces.delete(P.f); P.f = null; P.at = null; P.m = 'ground'; }

        // --- light -----------------------------------------------------------------------------------------
        const L = kit.light || {};
        // The place's own tint and the time of day (js/render/life.js grade, passed by world.js): multipliers on the
        // shade (sky and ground light), the sun and the lamps. None in high contrast or without it (the tests).
        const GRADE = !contrast && api.grade ? api.grade : null;
        const tintBy = (c, m) => (m ? c.map((v, i) => v * m[i]) : c);
        const sky = tintBy(hex(L.sky || '#808080'), GRADE && GRADE.amb), gnd = tintBy(hex(L.ground || '#303030'), GRADE && GRADE.amb);
        const sunDir = L.sun ? (function () { const v = L.sun.dir, n = Math.hypot(v[0], v[1], v[2]); return [v[0] / n, v[1] / n, v[2] / n]; })() : null;
        const sunCol = L.sun ? tintBy(hex(L.sun.color).map(v => v * (L.sun.k || 1)), GRADE && GRADE.sun) : null;
        const lampCol = tintBy(hex(L.lamp || '#ffc070').map(v => v * (L.lampK || 2)), GRADE && GRADE.lamp);
        const R = L.range || 7;
        const lamps = [];               // { x, y, z, cells: Set of cell keys it lights }
        const localLamps = new Map(), noLamps = [];
        // (torches and lanterns of a built way in or out, beyond the maze's cells: they light what is built there, by the
        // cell key it is built with; not the maze's own lamps)
        const endLights = [];
        // (the dark past a built way in or out: endOnward's passage in shadow, F.shade; what is built there, by the cell
        // key it is built with, darkens toward it: { ck, k(x, y, z): 1 lit as it is ... near 0 dark })
        const endShades = [];
        // Which cells a lamp can light: its own and those within two steps along the maze (never through a wall).
        function reachOf(cx, cy) {
            const seen = new Set([key(cx, cy)]);
            let front = [[cx, cy]];
            for (let step = 0; step < 2; step++) {
                const next = [];
                for (const [x, y] of front) {
                    const c = cells.get(key(x, y));
                    if (!c) continue;
                    for (let s = 0; s < 4; s++) {
                        if (!c.open[s]) continue;
                        const nk = key(x + DX[s], y + DY[s]);
                        if (cells.has(nk) && !seen.has(nk)) { seen.add(nk); next.push([x + DX[s], y + DY[s]]); }
                    }
                }
                front = next;
            }
            return seen;
        }
        function lit(x, y, z, nx, ny, nz, ck, ao) {
            const t = 0.5 + 0.5 * ny;
            let r = gnd[0] + (sky[0] - gnd[0]) * t, g = gnd[1] + (sky[1] - gnd[1]) * t, b = gnd[2] + (sky[2] - gnd[2]) * t;
            if (sunDir) {
                const k = Math.max(0, nx * sunDir[0] + ny * sunDir[1] + nz * sunDir[2]) * (ny > 0.5 ? 0.55 : 1);
                r += sunCol[0] * k; g += sunCol[1] * k; b += sunCol[2] * k;
            }
            for (const l of ck ? localLamps.get(ck) || noLamps : lamps) {
                const vx = l.x - x, vy = l.y - y, vz = l.z - z, d = Math.hypot(vx, vy, vz);
                if (d >= R) continue;
                const ndl = nx === 0 && ny === 0 && nz === 0 ? 0.7 : Math.max(0, (nx * vx + ny * vy + nz * vz) / (d || 1)) * 0.85 + 0.15;
                const fall = Math.pow(1 - (d / R) * (d / R), 2) / (1 + d * d * 0.08);
                r += lampCol[0] * ndl * fall; g += lampCol[1] * ndl * fall; b += lampCol[2] * ndl * fall;
            }
            for (const l of endLights) {
                if (ck !== l.ck) continue;
                const vx = l.x - x, vy = l.y - y, vz = l.z - z, d = Math.hypot(vx, vy, vz), lr = l.r || 5;
                if (d >= lr) continue;
                const ndl = nx === 0 && ny === 0 && nz === 0 ? 0.7 : Math.max(0, (nx * vx + ny * vy + nz * vz) / (d || 1)) * 0.85 + 0.15;
                const fall = Math.pow(1 - (d / lr) * (d / lr), 2) / (1 + d * d * 0.08) * (l.k || 1), c = l.col || lampCol;
                r += c[0] * ndl * fall; g += c[1] * ndl * fall; b += c[2] * ndl * fall;
            }
            let k = ao == null ? 1 : ao;
            for (const S of endShades) if (ck === S.ck) k *= S.k(x, y, z);
            return [Math.min(1.5, r * k), Math.min(1.5, g * k), Math.min(1.5, b * k)];
        }
        const LIT1 = [1, 1, 1];
        // (high contrast has no light, but the dark past a built way in or out is black there too: a point endShades
        // darkens carries how far as a negative mark, a colour nothing else has; hcDark draws those parts black)
        const hcLit = (x, y, z, ck) => { let k = 1; for (const S of endShades) if (ck === S.ck) k *= S.k(x, y, z); return k < 1 ? [-k, -k, -k] : LIT1; };
        const litOr = (x, y, z, nx, ny, nz, ck, ao) => (contrast ? hcLit(x, y, z, ck) : lit(x, y, z, nx, ny, nz, ck, ao));

        // --- materials ---------------------------------------------------------------------------------------
        const mats = {};
        // Simple High Contrast (no background to speak of: black and white): nothing
        // built has a colour. Black, white and the floor's dark grey stay as they are; any other colour goes by how light
        // it is: on a spot's main thing (hcMain: a character's home, what a landmark stands on, hangs from or is built
        // as, a travel scene's build and what holds its picture, a way in or out) black or white, so that it reads
        // clearly; on everything else (props, rooms' furniture, shop fronts) a dim grey, so that the background stays back.
        let hcMain = false;
        const hcKeep = { '000000': 1, 'ffffff': 1, '2a2a2a': 1 };
        function hcColor(c) {
            let h = String(c).replace('#', '').toLowerCase();
            if (h.length === 3) h = h.split('').map(x => x + x).join('');
            if (hcKeep[h]) return '#' + h;
            if (!/^[0-9a-f]{6}$/.test(h)) return '#ffffff';
            const n = parseInt(h, 16), Y = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
            if (hcMain) return Y < 0.2 ? '#000000' : '#ffffff';
            const v = Math.round(255 * (0.16 + 0.32 * Y)).toString(16).padStart(2, '0');
            return '#' + v + v + v;
        }
        /** As hcMain while fn builds (a spot's main thing), whatever it returns. */
        function asMain(fn) { const was = hcMain; hcMain = true; try { return fn(); } finally { hcMain = was; } }
        function mat(id, color, group) {
            const k = (id || '') + '|' + (color || '') + '|' + (group || '') + (contrast && hcMain ? '|main' : '');
            if (mats[k]) return mats[k];
            const t = contrast || !id ? null : api.tex(id);
            const m = new THREE.MeshBasicMaterial(t ? { map: t, vertexColors: true } : { color: contrast ? hcColor(color || '#777777') : color || '#777777', vertexColors: !contrast });
            return (mats[k] = { m: m, b: new VBatch(), group });
        }
        /** Things that give light themselves (flames, lamp glass, crystals): unlit, one colour (white in high contrast). */
        const glows = {};
        function glow(color) {
            if (glows[color]) return glows[color];
            return (glows[color] = { m: new THREE.MeshBasicMaterial({ color: contrast ? '#ffffff' : color }), b: new VBatch() });
        }
        const PLAIN = contrast ? { wall: '#000000', floor: '#2a2a2a', trim: '#ffffff' } : { wall: '#556655', floor: '#8a8070', trim: '#6a6a6a' };
        const stoneM = () => mat(kit.stone || (kit.trim && kit.trim.mat) || null, PLAIN.trim);

        // --- travel scenes in rooms (js/maze/decorator.js settingOf) ------------------------------------------------
        // A scene's size and room make sense for what it is: a computer is not in a small alcove but in a room with
        // computers in it. A room is the whole cell beside the path, seen through a
        // doorway in the path's wall: its own floor and lamp, a ceiling (outdoors a roof: it is a building), furnished in
        // 3D for what it is (ROOMS, below), and what it is known for at its back at its real size.
        // kit.room: { light: 'panel' | 'lantern' | 'sconce', door: 'frame' | 'cave' (a rough opening in the rock), wall: its
        // own wall texture, ceil: its ceiling's (outdoors), h: its height inside (outdoors) }.
        const RM = Object.assign({ light: lampKind === 'panel' || lampKind === 'sconce' ? lampKind : 'lantern', door: rough > 0.1 ? 'cave' : 'frame' }, kit.room || {});
        const roomH = look.outdoor ? (RM.h || Math.min(H, 3.0)) : H;
        const doorH = Math.min(Math.max(2.3, Math.min(2.8, H * 0.72)), roomH - 0.45);
        const rooms = [];               // { cell, k, s, d, px, pz, cx, cz, P(u, v) -> [x, z], lamp }
        for (const c of cells.values()) {
            if (c.scene !== 'room' || c.beyond) continue;
            const s = c.sight, d = s.dir, px = -DY[d], pz = DX[d], cx = c.x * CELL + 2, cz = c.y * CELL + 2;
            // (u across the room, + to the right as you look in; v into it: -2 the line between the path and the room)
            rooms.push({ cell: c, k: key(c.x, c.y), s: s, d: d, px: px, pz: pz, cx: cx, cz: cz, P: (u, v) => [cx + px * u + DX[d] * v, cz + pz * u + DY[d] * v] });
        }
        // Walk-in rooms (data/rooms.js, by the scene whose doorway leads in): the room seen through the doorway is the
        // room you walk into, built from the same data (js/render/room.js furnish, below): its walls, floor and ceiling
        // in its own textures, its own kind of lamp, and on its walls what is there as it is now (api.walkin). Not the
        // kit's ribs, beams, skirting or cornice there: the room has its own.
        const walkDefs = (NMM.Room && NMM.Room.furnish && NMM.Rooms && NMM.Rooms[tid]) || {};
        for (const R of rooms) {
            R.walkin = walkDefs[R.s.id] || null;
            R.light = R.walkin ? ((R.walkin.look || {}).lamp === 'panel' ? 'panel' : 'lantern') : RM.light;
        }
        const walkinAt = new Map(rooms.filter(R => R.walkin).map(R => [R.k, R.walkin]));

        // --- lamps (placed first: everything is lit by them) ---------------------------------------------------
        const lampSpots = [];
        const route = lv.route || [];
        const lampOf = (cx, cy, x, z, kind, extra) => lampSpots.push(Object.assign({ x: x, z: z, kind: kind, cell: key(cx, cy) }, extra || {}));
        const wallGap = 0.2 + rough;    // a wall lamp stands this far out from its wall
        /**
         * A wall lamp's spot: the middle of the cell's longest wall face, away from `avoid` (a landmark, the exit), and
         * never on the wall a landmark stands against (a torch in the middle of the airlock).
         */
        function onWallOf(k, avoid) {
            let best = null, bestS = -1;
            for (const f of shapes.get(k).faces) {
                const len = Math.hypot(f[2] - f[0], f[3] - f[1]);
                if (len < 0.4 || overlookOf(k, f) || mountFaces.has(f)) continue;
                const mx = (f[0] + f[2]) / 2, mz = (f[1] + f[3]) / 2;
                const s = Math.min(len, 2.4) + avoid.reduce((a, p) => a + Math.min(3, Math.hypot(mx - p.x, mz - p.z)), 0);
                if (s > bestS) { bestS = s; best = f; }
            }
            if (!best) return null;
            const mx = (best[0] + best[2]) / 2, mz = (best[1] + best[3]) / 2;
            return { x: mx + best[4] * wallGap, z: mz + best[5] * wallGap, wall: { wx: mx, wz: mz, nx: best[4], nz: best[5] } };
        }
        for (const c of cells.values()) {
            if (!c.square || c.kind === 'niche') continue;
            const k = key(c.x, c.y), j = junctionAt.get(k);
            const cx = c.x * CELL + 2, cz = c.y * CELL + 2;
            if (lampKind === 'sconce') {
                const avoid = [];
                if (j && landmarkAt.has(j.id)) avoid.push(landmarkAt.get(j.id));
                if (c.kind === 'exit') avoid.push(exitWall);
                if (c.kind === 'start') avoid.push(startWall);
                const w = onWallOf(k, avoid);
                if (w) lampOf(c.x, c.y, w.x, w.z, 'square', { wall: w.wall });
                continue;
            }
            if (lampKind === 'panel') { lampOf(c.x, c.y, cx, cz, 'square', { along: 'x', size: 0.8 }); continue; }
            // In a square: the back corner across from the landmark (or the left one).
            const h = j ? j.heading : c.kind === 'exit' ? exD : c.kind === 'start' ? lv.start.heading : 0;
            const side = j && j.corner === 'left' ? (h + 1) % 4 : (h + 3) % 4;         // the other side
            const back = (h + 2) % 4, inset = c.c + 0.55, off = 2 - inset;
            lampOf(c.x, c.y, cx + (DX[back] + DX[side]) * off, cz + (DY[back] + DY[side]) * off, 'square');
        }
        // Along corridors indoors: a lamp about every third cell of the way (a lantern under the beams by alternate
        // walls, a light panel in the ceiling, a torch or candles on the wall). Outdoors a lamp post in a 2.4 m path
        // stood in your way; the squares are lit instead.
        const corridorLamps = FLOOR_LAMPS.indexOf(lampKind) < 0;
        let since = 0, flip = 0;
        const lampRuns = (lv.corridors || []).map(cr => cr.cells);
        if (!lampRuns.length && route.length > 2) lampRuns.push(route.slice(1, -1));
        // (the other maze behind the archway is lit as it is when you walk it)
        const shift = q => ({ x: q.x + beyond.dx, y: q.y + beyond.dy });
        if (beyond) for (const cr of beyond.level.corridors || []) lampRuns.push(cr.cells.map(shift));
        const lampCells = [];
        for (const run of lampRuns) { lampCells.push(null); for (const q of run) lampCells.push(q); }
        for (let i = 0; i < lampCells.length && corridorLamps; i++) {
            const c = lampCells[i] && cells.get(key(lampCells[i].x, lampCells[i].y));
            if (!c || c.square) { since = 0; continue; }
            if (++since < (kit.lampEvery || 3)) continue;
            const cx = c.x * CELL + 2, cz = c.y * CELL + 2;
            if (lampKind === 'panel') {
                lampOf(c.x, c.y, cx, cz, 'corridor', { along: c.open[1] || c.open[3] ? 'x' : 'z', size: 0 });
                since = 0;
                continue;
            }
            const closed = [0, 1, 2, 3].filter(s => !c.open[s]);
            if (!closed.length) continue;
            const s = closed[(flip++) % closed.length];
            if (lampKind === 'sconce') {
                const wx = cx + DX[s] * (2 - kit.depth), wz = cz + DY[s] * (2 - kit.depth);
                lampOf(c.x, c.y, wx - DX[s] * wallGap, wz - DY[s] * wallGap, 'corridor', { wall: { wx: wx, wz: wz, nx: -DX[s], nz: -DY[s] } });
            } else {
                const w = 2 - kit.depth - 0.22;
                lampOf(c.x, c.y, cx + DX[s] * w, cz + DY[s] * w, 'corridor');
            }
            since = 0;
        }
        // Indoors every dead end has its own lamp on a side wall, so whoever waits there is easy to see.
        const endsLit = (lv.ends || []).concat(beyond ? (beyond.level.ends || []).map(e => Object.assign(shift(e), { dir: e.dir })) : []);
        for (const e of corridorLamps ? endsLit : []) {
            const c = cells.get(key(e.x, e.y));
            if (!c) continue;
            const cx = c.x * CELL + 2, cz = c.y * CELL + 2;
            if (lampKind === 'panel') { lampOf(c.x, c.y, cx, cz, 'end', { along: e.dir % 2 ? 'x' : 'z', size: 0 }); continue; }
            const s = [(e.dir + 1) % 4, (e.dir + 3) % 4].find(q => !c.open[q]);
            if (s == null) continue;
            if (lampKind === 'sconce') {
                const wx = cx + DX[s] * (2 - kit.depth), wz = cz + DY[s] * (2 - kit.depth);
                lampOf(c.x, c.y, wx - DX[s] * wallGap, wz - DY[s] * wallGap, 'end', { wall: { wx: wx, wz: wz, nx: -DX[s], nz: -DY[s] } });
            } else {
                const w = 2 - kit.depth - 0.22;
                lampOf(c.x, c.y, cx + DX[s] * w, cz + DY[s] * w, 'end');
            }
        }
        const lampY = y0 + (LAMP_Y[lampKind] != null ? LAMP_Y[lampKind] : lampKind === 'panel' ? H - 0.3 : H - 0.95);
        for (const s of lampSpots) {
            const [cx, cy] = s.cell.split(',').map(Number);
            lamps.push(Object.assign({}, s, { y: lampY, cells: reachOf(cx, cy) }));
        }
        // Each room its own lamp: a light panel or a lantern in its ceiling, or a torch or candle on its side wall.
        for (const R of rooms) {
            let l;
            if (R.light === 'sconce') {
                const w = R.P(2 - R.cell.c, -0.45), at = R.P(2 - R.cell.c - wallGap, -0.45);
                l = { x: at[0], z: at[1], y: y0 + LAMP_Y.sconce, wall: { wx: w[0], wz: w[1], nx: -R.px, nz: -R.pz } };
            } else l = { x: R.cx, z: R.cz, y: y0 + roomH - (R.light === 'panel' ? 0.3 : 0.95), along: 'x', size: 0.7 };
            R.lamp = Object.assign(l, { kind: 'room', cell: R.k, room: true, cells: reachOf(R.cell.x, R.cell.y) });
            lamps.push(R.lamp);
        }
        for (const l of lamps) for (const ck of l.cells) {
            if (!localLamps.has(ck)) localLamps.set(ck, []);
            localLamps.get(ck).push(l);
        }

        const air = !contrast && kit.atmosphere, richness = api.density == null ? 1 : api.density;
        const placeOrigin = lv.campaign && lv.origin || { x: 0, y: 0 }, fieldSeed = placeHash(lv);
        const fieldX = CELL * placeOrigin.x + (fieldSeed & 1023), fieldZ = CELL * placeOrigin.y + ((fieldSeed >>> 10) & 1023);
        const skylight = air && hex(air.fill || '#a5cfff'), pool = air && hex(air.pool || '#fff1c0');
        const wash = new Map(), casters = new Map();
        if (air) for (const [ck, sh] of shapes) {
            const cell = cells.get(ck);
            for (const f of sh.faces) {
                const ov = overlookOf(ck, f);
                if (ov && OV.kind === 'window') wash.set(ck, f);
                if (!look.outdoor || !sunDir || ov || cell.scene === 'room') continue;
                const [x, z, X, Z, nx, nz] = f, cross = -(sunDir[0] * nx + sunDir[2] * nz);
                if (cross < .08 || sunDir[1] < .1) continue;
                const depth = H * cross / sunDir[1], a = nx ? z : x, b = nx ? Z : X;
                const cast = { x, z, nx, nz, depth, lo: Math.min(a, b), hi: Math.max(a, b), slope: (nx ? sunDir[2] : sunDir[0]) / cross };
                const ex = -sunDir[0] * H / sunDir[1], ez = -sunDir[2] * H / sunDir[1];
                for (let j = Math.floor((Math.min(z, Z) + Math.min(0, ez) - .35) / CELL); j <= (Math.max(z, Z) + Math.max(0, ez) + .35) / CELL; j++)
                    for (let i = Math.floor((Math.min(x, X) + Math.min(0, ex) - .35) / CELL); i <= (Math.max(x, X) + Math.max(0, ex) + .35) / CELL; i++) {
                        const q = key(i, j);
                        if (!cells.has(q)) continue;
                        if (!casters.has(q)) casters.set(q, []);
                        casters.get(q).push(cast);
                    }
            }
        }
        function patina(c, x, y, z, ck, ny, edge) {
            if (!air || walkinAt.has(ck) || cells.get(ck)?.scene === 'room') return c;
            const u = x + fieldX, v = z + fieldZ, s = air.scale || .52;
            const broad = noise(u * .27 + y * .16, v * .27 - y * .24);
            const mottling = noise(u * 1.53 + y * .41, v * 1.53 - y * 1.36);
            const lobe = noise(u * s + y * .32, v * s - y * .29);
            const shafts = sstep(.45, .8, lobe * .72 + mottling * .28);
            const roof = ny < -.7, flat = ny > .8;
            let shade = 0;
            if (flat && casters.has(ck)) {
                for (const a of casters.get(ck)) {
                    const d = (x - a.x) * a.nx + (z - a.z) * a.nz;
                    if (d < -.02 || d > a.depth + .48) continue;
                    const p = (a.nx ? z : x) + d * a.slope;
                    const blur = .24 + .07 * d;
                    const k = Math.min(a.depth - d + (hedge ? .58 : .12) * (mottling - .5), p - a.lo, a.hi - p);
                    shade = Math.max(shade, sstep(-blur, blur, k));
                }
            }
            const win = wash.get(ck);
            let beam = 0;
            if (win) {
                const [a, b, A, B, nx, nz] = win, inset = (x - a) * nx + (z - b) * nz;
                const across = (x - (A + a) * .5) * nz - (z - (B + b) * .5) * nx + inset * .3;
                const panes = OV.bars ? .68 : .48 + .52 * sstep(.02, .31, Math.abs(across));
                beam = (1 - sstep(.8, 1.87, Math.abs(across))) * panes * (1 - sstep(1.6, 3.3, inset)) * (roof ? .18 : 1);
            }
            const edgeStain = (1 - sstep(0, .78, edge)) * (.32 + .68 * mottling);
            const k = (.67 + .49 * broad + .24 * (mottling - .5)) * (1 - edgeStain * .52) * (roof ? .82 : 1);
            const tint = (air.strength || .3) * shafts * (.52 + .68 * broad) * (roof ? .38 : 1);
            const spill = (air.shade || .42) * shade;
            for (let i = 0; i < 3; i++) {
                const fill = skylight[i] * (look.outdoor ? .02 + .065 * shade + (air.bounce || 0) * (.54 + shafts) : .056 + .095 * (1 - broad));
                const keyLight = pool[i] * tint * (1 - .8 * shade) * (look.outdoor ? .92 : .52);
                c[i] = Math.min(1.65, k * (c[i] * (1 - spill) + keyLight + fill + skylight[i] * beam * .72));
            }
            if (air.minerals && !flat) {
                const facet = .5 + .5 * Math.cos(y * 5.5 + broad * 8.2 + (u - v) * .64 + mottling * 1.6);
                const glint = sstep(.59, .95, facet) * (.16 + .85 * shafts);
                for (let i = 0; i < 3; i++) c[i] = c[i] * (.69 + facet * .5) + pool[i] * glint * .53;
            }
            return c;
        }

        // --- floors (and the ceiling indoors) ------------------------------------------------------------------
        const ceil = kit.ceiling || null, ceilRough = ceil && ceil.rough || 0;
        const ceilB = (x, z) => ceilRough * (0.6 * noise(x * 0.5 + 5.3, z * 0.5 + 9.1) + 0.4 * noise(x * 1.4 + 1.7, z * 1.4 + 2.9));
        /** The lines a slab is cut along: its own edges, every rect edge of its cell, and a world grid. */
        function cuts(lo, hi, step, extra) {
            const v = [lo, hi];
            for (let g = Math.ceil(lo / step) * step; g < hi; g += step) v.push(g);
            for (const e of extra) if (e > lo && e < hi) v.push(e);
            v.sort((a, b) => a - b);
            return v.filter((a, i) => i === 0 || a - v[i - 1] > 0.02 || i === v.length - 1).filter((a, i, w) => i === w.length - 1 || w[i + 1] - a > 0.02);
        }
        function slab(rect, y, normalY, m, tile, ck, faces, aoNear, bumpy, rects) {
            const [x0, z0, x1, z1] = rect, step = bumpy ? 0.5 : air && normalY > 0 && richness > .8 ? .65 : .8;
            const xs = cuts(x0, x1, step, rects.flatMap(r => [r[0], r[2]])), zs = cuts(z0, z1, step, rects.flatMap(r => [r[1], r[3]]));
            const nx = xs.length - 1, nz = zs.length - 1;
            const base = [];
            for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
                const x = xs[i], z = zs[j];
                const dist = distToFaces(faces, x, z);
                const ao = aoNear[0] + (1 - aoNear[0]) * sstep(0, aoNear[1], dist);
                let yy = y, Nx = 0, Ny = normalY, Nz = 0;
                if (bumpy) {
                    // A rock roof hangs lower in places (never higher, so it always meets the walls).
                    const e = 0.06, gx = (ceilB(x + e, z) - ceilB(x - e, z)) / (2 * e), gz = (ceilB(x, z + e) - ceilB(x, z - e)) / (2 * e);
                    yy = y - ceilB(x, z);
                    const l = Math.hypot(gx, 1, gz);
                    Nx = -gx / l; Ny = -1 / l; Nz = -gz / l;
                }
                const c = litOr(x, yy, z, Nx, Ny, Nz, ck, ao);
                base.push(m.b.vert(x, yy, z, x / tile, (normalY > 0 ? -z : z) / tile, air ? patina(c, x, yy, z, ck, Ny, dist) : c));
            }
            for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
                const a = base[j * (nx + 1) + i], b = a + 1, c = a + nx + 1, d = c + 1;
                if (normalY > 0) { m.b.tri(a, c, b); m.b.tri(b, c, d); } else { m.b.tri(a, b, c); m.b.tri(b, d, c); }
            }
        }
        const floorM = mat(kit.floor.mat, PLAIN.floor), squareM = mat((kit.plaza || kit.floor).mat, PLAIN.floor);
        // Each corridor shows the floor its footsteps name (game: "over the crunchy shells"); squares are paved.
        // (and the other maze's, behind the archway, in this maze's frame)
        let surfaceAt = api.surfaces || null;
        if (surfaceAt && beyond && NMM.Decorator && NMM.Decorator.surfaceMap) {
            surfaceAt = new Map(surfaceAt);
            for (const [k, v] of NMM.Decorator.surfaceMap(beyond.level)) { const [x, y] = k.split(',').map(Number); if (!surfaceAt.has(key(x + beyond.dx, y + beyond.dy))) surfaceAt.set(key(x + beyond.dx, y + beyond.dy), v); }
        }
        function floorOf(k, c) {
            // (a walk-in room's own floor, tiled as inside)
            const wf = walkinAt.has(k) && (walkinAt.get(k).look || {}).floor;
            if (wf && !contrast && api.tex(wf)) return { m: mat(wf, PLAIN.floor), tile: 2 };
            // (a room's or a yard's own floor: sights[id].floor)
            const sg = c.scene && c.sight && th.sights && th.sights[c.sight.id];
            if (sg && sg.floor && !contrast && api.tex(tid + '/floor-' + sg.floor)) return { m: mat(tid + '/floor-' + sg.floor, PLAIN.floor), tile: kit.floor.surfaceTile || 2 };
            if (c.square) return { m: squareM, tile: (kit.plaza || kit.floor).tile || 2 };
            if (surfaceAt && kit.floor.surfaces !== false && !contrast) {
                const sid = surfaceAt.get(k), id = sid ? tid + '/floor-' + sid : null;
                if (id && api.tex(id)) return { m: mat(id, PLAIN.floor), tile: kit.floor.surfaceTile || 2 };
            }
            return { m: floorM, tile: kit.floor.tile || 2 };
        }
        const ceilM = ceil ? mat(ceil.mat, PLAIN.wall) : null;
        const berthM = mat((kit.berth && kit.berth.water) || (OUT && OUT.water && OUT.ground) || tid + '/floor-shallows', '#3f7f96');
        for (const [k, c] of cells) {
            const sh = shapes.get(k), fl = floorOf(k, c);
            for (const r of sh.rects) {
                // A berth has water for a floor: the harbour below (seen through), or its own pool.
                if (c.berth) { if (seaY == null) slab(r, berthY, 1, berthM, 2, k, sh.faces, [0.6, 1.0], false, sh.rects); }
                else slab(r, y0, 1, fl.m, fl.tile, k, sh.faces, [0.45, 1.1], false, sh.rects);
                if (ceilM && !walkinAt.has(k)) slab(r, y0 + H, -1, ceilM, ceil.tile || 2, k, sh.faces, [0.55, 0.9], ceilRough > 0, sh.rects);
            }
        }

        // --- walls --------------------------------------------------------------------------------------------
        // How each wall end meets the next wall: it carries straight on ('cont': relief flows across), turns a corner
        // the walkway wraps round ('convex': relief pinches in to meet it exactly; on rock and hedge the shading rounds
        // it), turns into a corner of the walkway ('concave': both walls lean out into it together, a rounded cove),
        // or meets several walls at once ('amb': pinched).
        // A tall wall beside a low one is where the block behind it ends, and its outside wall starts at that very point:
        // both are pinched there. (The tall wall's end went on bulging as if the low one carried it on: a slit beside it
        // showed the sky and other paths through the hedge.) Outside walls (not a face of any path) are pinched always.
        const ptKey = (x, z) => x.toFixed(3) + ',' + z.toFixed(3);
        const endsAt = new Map();
        for (const sh of shapes.values()) for (const f of sh.faces) for (const q of [[f[0], f[1]], [f[2], f[3]]]) { const k = ptKey(q[0], q[1]); if (!endsAt.has(k)) endsAt.set(k, []); endsAt.get(k).push([f[4], f[5], f]); }
        const isLow = new Map();         // each path wall -> it is a low one (a rail, or a piece that carries a rail on)
        /** The end of a wall with normal n at (x, z); (ox, oz) points along the wall out past this end. (f: the wall
         *  itself, for its surface; kerbs and posts, which go by the plan alone, leave it out.) */
        function endType(x, z, nx, nz, ox, oz, f) {
            if (f && !isLow.has(f)) return { type: 'amb' };
            const others = (endsAt.get(ptKey(x, z)) || []).slice();
            const me = others.findIndex(n => (f ? n[2] === f : n[0] === nx && n[1] === nz));
            if (me >= 0) others.splice(me, 1);
            if (others.length !== 1) return { type: 'amb' };
            const o = others[0];
            if (f && isLow.get(o[2]) !== isLow.get(f)) return { type: 'amb' };
            if (o[0] === nx && o[1] === nz) return { type: 'cont' };
            return { type: ox * o[0] + oz * o[1] > 0 ? 'convex' : 'concave', n: o };
        }
        const ragged = kit.wall.ragged != null ? kit.wall.ragged : (hedge ? 0.28 : 0);
        /** How far the wall surface stands out into the walkway here (before corners). */
        function relief(x, y, z) {
            // A clipped hedge is not a box: it bulges a little (not at its foot, where the kerb is).
            if (hedge) {
                const round = noise(x * .9 + z * .9, y * .9) - .5;
                const bud = air ? (noise((x + z + fieldX + fieldZ) * 1.71, y * 1.82) - .5) * .066 : 0;
                return (round * .16 + bud) * sstep(0, .5, y - y0);
            }
            // Rock: big lumps and small knobs, only ever out into the passage (so it always meets floor and roof).
            if (rough) {
                const base = rough * (0.62 * noise((x + z) * 0.55 + 3.7, (y - y0) * 0.6 + 1.3) + 0.38 * noise((x - z) * 1.6 + 17, (y - y0) * 1.6));
                if (!air || !air.minerals || !ceil) return base;
                const lip = sstep(Math.max(2.28, H - 1.3), H, y - y0);
                return base + lip * lip * (.22 + .61 * noise((x + fieldX) * .9, (z + fieldZ) * .9));
            }
            return 0;
        }
        function wallPart(f, ck, m, ya, yb, tile, top) {
            const [ax, az, bx, bz, nx, nz] = f, len = Math.hypot(bx - ax, bz - az);
            if (len < 1e-3 || yb - ya < 1e-3) return;
            const tx = (bx - ax) / len, tz = (bz - az) / len, shaped = hedge || rough > 0;
            const tu = Array.isArray(tile) ? tile[0] : tile, tv = Array.isArray(tile) ? tile[1] : tile;   // [across, up]
            const EA = endType(ax, az, nx, nz, -tx, -tz, f), EB = endType(bx, bz, nx, nz, tx, tz, f);
            // Pinched ends come to 0; the other end must keep its exact value (even on a piece shorter than the blend).
            const pin = e => e.type === 'convex' || e.type === 'amb';
            const RP = rough ? 0.5 : 0.35, rA = pin(EB) ? RP : Math.min(RP, len), rB = pin(EA) ? RP : Math.min(RP, len);
            const pinch = t => Math.max(0, Math.min(1, pin(EA) ? t * len / rA : 1, pin(EB) ? (1 - t) * len / rB : 1));
            const RC = Math.min(0.4, len);
            const wA = t => (EA.n ? 1 - sstep(0, RC, t * len) : 0), wB = t => (EB.n ? 1 - sstep(0, RC, (1 - t) * len) : 0);
            /** The surface's offset (x, z) at (t, y): its own relief; at a cove both walls lean out together. */
            function D(t, y) {
                const k = pinch(t), b = relief(ax + (bx - ax) * t, y, az + (bz - az) * t);
                let ox = nx * b, oz = nz * b;
                if (EA.type === 'concave') { const w = wA(t) * relief(ax, y, az); ox += EA.n[0] * w; oz += EA.n[1] * w; }
                if (EB.type === 'concave') { const w = wB(t) * relief(bx, y, bz); ox += EB.n[0] * w; oz += EB.n[1] * w; }
                return [ox * k, oz * k];
            }
            const side = tx * nz - tz * nx > 0 ? 1 : -1;
            const nu = Math.max(1, Math.ceil(len / (rough ? 0.3 : 0.55))), nv = Math.max(1, Math.ceil((yb - ya) / (rough ? 0.3 : 0.5)));
            const alongX = Math.abs(bx - ax) > Math.abs(bz - az);
            const rows = [];
            for (let j = 0; j <= nv; j++) {
                const row = [];
                for (let i = 0; i <= nu; i++) {
                    const t = i / nu, px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
                    let y = ya + (yb - ya) * j / nv, x = px, z = pz, Nx = nx, Ny = 0, Nz = nz;
                    if (shaped) {
                        // Shade the relief from the real surface (past the end the next wall carries on), and round
                        // the shading over corners.
                        const o = D(t, y), dt = 0.06 / len, u1 = D(t - dt, y), u2 = D(t + dt, y), v1 = D(t, y - 0.05), v2 = D(t, y + 0.05);
                        x += o[0]; z += o[1];
                        const Pu = [tx + (u2[0] - u1[0]) / 0.12, 0, tz + (u2[1] - u1[1]) / 0.12], Py = [(v2[0] - v1[0]) / 0.1, 1, (v2[1] - v1[1]) / 0.1];
                        Nx = side * (Pu[1] * Py[2] - Pu[2] * Py[1]); Ny = side * (Pu[2] * Py[0] - Pu[0] * Py[2]); Nz = side * (Pu[0] * Py[1] - Pu[1] * Py[0]);
                        const a = wA(t), c = wB(t);
                        if (EA.n) { Nx += EA.n[0] * a; Nz += EA.n[1] * a; }
                        if (EB.n) { Nx += EB.n[0] * c; Nz += EB.n[1] * c; }
                        const nl = Math.hypot(Nx, Ny, Nz); Nx /= nl; Ny /= nl; Nz /= nl;
                    }
                    if (top && j === nv && ragged) y += (noise(px * 1.7 + 11, pz * 1.7) - 0.4) * ragged;
                    const u = (alongX ? x : z) / tu, vv = (y - y0) / tv;
                    const quay = m === quayM;
                    const ao = quay ? 0.22 + 0.56 * sstep(seaY, y0 + 0.36, y)
                        : (0.42 + 0.58 * sstep(0, 1.0, y - y0)) * (ceil ? 0.7 + 0.3 * sstep(0, 0.7, y0 + H - y) : 1);
                    const color = litOr(x, y, z, quay ? -Nx : Nx, Ny, quay ? -Nz : Nz, ck, ao);
                    row.push(m.b.vert(x, y, z, u, vv, air ? patina(color, x, y, z, ck, 0, Math.min(y - y0, (ceil ? H + y0 - y : 1))) : color));
                }
                rows.push(row);
            }
            // Wind each quad counter-clockwise as seen from the walkway, so its front faces you.
            for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
                const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i], d = rows[j + 1][i + 1];
                if (side > 0) { m.b.tri(a, b, c); m.b.tri(b, d, c); } else { m.b.tri(a, c, b); m.b.tri(b, c, d); }
            }
        }
        const wallM = mat(kit.wall.mat, PLAIN.wall, 'wall'), wt = kit.wall.tile || 2, dado = kit.dado || null;
        // (in high contrast the panelling is black like the wall above it: in white it read as a white floor along every
        // hall; its rail and the skirting stay white lines)
        const dadoM = dado ? mat(dado.mat, contrast ? PLAIN.wall : PLAIN.trim, 'wall') : null;
        const roomWallM = RM.wall ? mat(RM.wall, PLAIN.wall, 'room') : null;
        // (a walk-in room's walls in its own texture, tiled as inside: js/render/room.js shell)
        const walkWallM = new Map();
        for (const [k, def] of walkinAt) { const w = (def.look || {}).wall; if (w) walkWallM.set(k, [mat(w, PLAIN.wall, 'room'), tid === 'space' ? 3.2 : 2.2]); }
        /** A room's own walls (a walk-in room's, or every room's: kit.room.wall): [material, tile], or null. */
        const ownWall = k => walkWallM.get(k) || (roomWallM && cells.get(k).scene === 'room' ? [roomWallM, RM.wallTile || wt] : null);
        const placedOverlooks = [];
        const seen = !!GR || (overlooks.size && OV.kind === 'rail') || exitStyle === 'open' || startOpen;
        // (the harbour's quay walls are quay stone, its sheds' walls the place's own; in high contrast black like every
        // wall: in white they filled the lower half of the view along every quay)
        const quayM = HB && HB.quay ? mat(HB.quay, contrast ? PLAIN.wall : PLAIN.trim, 'quay') : null;
        if (quayM) quayM.m.side = THREE.DoubleSide;
        if (seen) { wallM.m.side = THREE.DoubleSide; if (dadoM) dadoM.m.side = THREE.DoubleSide; }
        // Where the walls stand at a harbour's edge, seen from outside they go on down into the water (a wall standing
        // on nothing above the water looked like it floated).
        // (and with open ground round them, down into that ground: no gap of sky under a wall seen across a lawn)
        const wallFoot = seen && seaY != null ? seaY - 0.03 : GR && OUT && OUT.ground && OUT.y != null && OUT.y < 0 && OUT.y > -0.6 ? y0 + OUT.y - 0.02 : y0;
        /** A wall piece from `foot` up: below the path in a piece of its own, so above it every wall's rows (and
         *  relief) line up exactly with its neighbours' (a lowered wall's rows put cracks along the joins). */
        function wallFrom(f, ck, m, foot, yb, tile, top) {
            if (foot < y0 - 1e-3) wallPart(f, ck, m, foot, y0, tile, false);
            wallPart(f, ck, m, y0, yb, tile, top);
        }
        // Shelving (the library's stacks): books only along a run of shelves. A stub of wall between two corners (the
        // end of a stack, a square's shoulder) is wooden end panelling, a share of the bays (and any wall with a window
        // in it) are plain panelling, and a post of dark wood stands at each outside corner and wherever the books
        // stop, so no shelf of books runs round a corner (books on corners make no sense; bookshelves on the walls are
        // fine, but not everywhere). kit.wall.ends { mat, tile, below } / kit.wall.mix { mat, tile, share }; kit.posts; kit.cornice.
        const wallEnds = kit.wall.ends || null, wallMix = kit.wall.mix || null;
        const endsM = wallEnds ? mat(wallEnds.mat, PLAIN.wall, 'wall') : null, mixM = wallMix ? mat(wallMix.mat, PLAIN.wall, 'wall') : null;
        if (seen) { if (endsM) endsM.m.side = THREE.DoubleSide; if (mixM) mixM.m.side = THREE.DoubleSide; }
        const faceKind = new Map(), facesAtPt = new Map();
        for (const sh of shapes.values()) for (const f of sh.faces) for (const q of [[f[0], f[1]], [f[2], f[3]]]) { const pk = ptKey(q[0], q[1]); if (!facesAtPt.has(pk)) facesAtPt.set(pk, []); facesAtPt.get(pk).push(f); }
        for (const [k, sh] of shapes) for (const f of sh.faces) { const ov = overlookOf(k, f); isLow.set(f, ov ? OV.kind === 'rail' : railReturn(k, f)); }
        if (endsM || mixM) for (const [k, sh] of shapes) {
            if (ownWall(k)) continue;
            for (const f of sh.faces) {
                const [ax, az, bx, bz, nx, nz] = f, len = Math.hypot(bx - ax, bz - az);
                if (len < 1e-3) continue;
                const tx = (bx - ax) / len, tz = (bz - az) / len;
                const EA = endType(ax, az, nx, nz, -tx, -tz, f), EB = endType(bx, bz, nx, nz, tx, tz, f);
                const ov = overlookOf(k, f);
                if (endsM && len < (wallEnds.below || 1.0) && EA.type !== 'cont' && EB.type !== 'cont') faceKind.set(f, 'ends');
                else if (mixM && ov && OV.kind !== 'rail') faceKind.set(f, 'mix');
                else if (mixM && len >= 1.2 && EA.type !== 'convex' && EB.type !== 'convex' && hash2(Math.round((ax + bx) * 5), Math.round((az + bz) * 5) + 77) < (wallMix.share || 0.2)) faceKind.set(f, 'mix');
            }
        }
        const wallOf = f => { const fk = faceKind.get(f); return fk === 'ends' ? [endsM, wallEnds.tile || wt] : fk === 'mix' ? [mixM, wallMix.tile || wt] : [wallM, wt]; };
        for (const [k, sh] of shapes) for (const f of sh.faces) {
            if (HB && cells.get(k).berth) continue;     // (the harbour's berths: open water, no basin walls)
            const ov = overlookOf(k, f);
            const foot = cells.get(k).berth ? Math.min(wallFoot, berthY - 0.03) : wallFoot;
            const own = ownWall(k);
            if (own) { wallFrom(f, k, own[0], foot, y0 + H, own[1], false); continue; }
            const [WM, WT] = wallOf(f);
            if (ov) {
                placedOverlooks.push(Object.assign({ face: f, kind: OV.kind }, ov));
                if (OV.kind === 'rail') wallFrom(f, k, quayM || (dado ? dadoM : WM), foot, y0 + railPlinth(ov.h || OV.h), quayM ? (kit.trim && kit.trim.tile) || 1.2 : dado ? dado.tile || 1 : WT, false);
                else {
                    if (dado && dado.h <= OV.sill) { wallPart(f, k, dadoM, y0, y0 + dado.h, dado.tile || 1, false); wallPart(f, k, WM, y0 + dado.h, y0 + OV.sill, WT, false); }
                    else wallPart(f, k, dado ? dadoM : WM, y0, y0 + OV.sill, dado ? dado.tile || 1 : WT, false);
                    wallPart(f, k, WM, y0 + OV.top, y0 + H, WT, true);
                }
                continue;
            }
            if (railReturn(k, f)) { wallFrom(f, k, quayM || WM, foot, y0 + railPlinth(OV.h), WT, false); continue; }
            if (dado) { wallFrom(f, k, dadoM, foot, y0 + dado.h, dado.tile || 1, false); wallPart(f, k, WM, y0 + dado.h, y0 + H, WT, true); }
            else wallFrom(f, k, WM, foot, y0 + H, WT, true);
        }

        // --- boxes, cylinders, cones, spheres -------------------------------------------------------------------
        /** A lit box (all six sides), u/v by world position at `tile` metres. */
        function box(m, x0, ya, z0, x1, yb, z1, tile, ck, opts) {
            opts = opts || {};
            const T = tile || 1;
            const quads = [
                [[x0, ya, z1], [x1, ya, z1], [x1, yb, z1], [x0, yb, z1], [0, 0, 1], 'x'],
                [[x1, ya, z0], [x0, ya, z0], [x0, yb, z0], [x1, yb, z0], [0, 0, -1], 'x'],
                [[x1, ya, z1], [x1, ya, z0], [x1, yb, z0], [x1, yb, z1], [1, 0, 0], 'z'],
                [[x0, ya, z0], [x0, ya, z1], [x0, yb, z1], [x0, yb, z0], [-1, 0, 0], 'z'],
                [[x0, yb, z1], [x1, yb, z1], [x1, yb, z0], [x0, yb, z0], [0, 1, 0], 'top']
            ];
            if (opts.noTop) quads.pop();
            if (opts.bottom) quads.push([[x0, ya, z0], [x1, ya, z0], [x1, ya, z1], [x0, ya, z1], [0, -1, 0], 'top']);
            // opts.back [nx, nz]: the side lying flat against a wall, left out (never seen, and it fought with the wall
            // where a low wall is seen from behind)
            if (opts.back) for (let i = 0; i < 4; i++) if (quads[i][4][0] === opts.back[0] && quads[i][4][2] === opts.back[1]) { quads.splice(i, 1); break; }
            // opts.local: one whole texture per face (a crate side), not laid on by world position.
            const ox = opts.local ? x0 : 0, oz = opts.local ? z0 : 0;
            for (const q of quads) {
                const n = q[4], idx = q.slice(0, 4).map(p => {
                    const u = q[5] === 'x' ? (p[0] - ox) / T : q[5] === 'z' ? (p[2] - oz) / T : (p[0] - ox) / T;
                    const v = q[5] === 'top' ? (p[2] - oz) / T : (p[1] - ya) / T + (opts.v0 || 0);
                    const ao = q[5] === 'top' ? 1 : 0.6 + 0.4 * sstep(0, 0.6, p[1] - y0);
                    return m.b.vert(p[0], p[1], p[2], u, v, opts.flat ? LIT1 : litOr(p[0], p[1], p[2], n[0], n[1], n[2], ck, ao));
                });
                m.b.tri(idx[0], idx[1], idx[2]); m.b.tri(idx[0], idx[2], idx[3]);
            }
        }
        function cyl(m, cx, cz, r, ya, yb, segs, tileU, ck, capM) {
            const ring = [];
            for (let k = 0; k <= segs; k++) {
                const a = k / segs * Math.PI * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
                const nx = Math.cos(a), nz = Math.sin(a);
                const lo = m.b.vert(x, ya, z, k / segs * (tileU || 1), 0, litOr(x, ya, z, nx, 0, nz, ck, 0.6));
                const hi = m.b.vert(x, yb, z, k / segs * (tileU || 1), 1, litOr(x, yb, z, nx, 0, nz, ck, 1));
                ring.push([lo, hi]);
            }
            for (let k = 0; k < segs; k++) { const [a, b] = ring[k], [c, d] = ring[k + 1]; m.b.tri(a, b, c); m.b.tri(c, b, d); }
            if (capM) {
                const ctr = capM.b.vert(cx, yb, cz, 0.5, 0.5, litOr(cx, yb, cz, 0, 1, 0, ck, 1));
                const rim = [];
                for (let k = 0; k <= segs; k++) { const a = k / segs * Math.PI * 2; rim.push(capM.b.vert(cx + Math.cos(a) * r, yb, cz + Math.sin(a) * r, 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5, litOr(cx, yb, cz, 0, 1, 0, ck, 1))); }
                for (let k = 0; k < segs; k++) capM.b.tri(ctr, rim[k + 1], rim[k]);
            }
        }
        /**
         * A cone from a base circle (centre b, radius r) to a tip t, any direction, facing outward. `cols` [base, tip]
         * makes it glow in its own colours (a flame); otherwise it is lit. `both`: a shell seen from inside too (a dish,
         * a roof from under it, an engine bell), its inside drawn as well.
         */
        function cone(m, b, t, r, segs, ck, cols, both) {
            const ax = t[0] - b[0], ay = t[1] - b[1], az = t[2] - b[2], al = Math.hypot(ax, ay, az) || 1;
            const A = [ax / al, ay / al, az / al];
            const ref = Math.abs(A[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
            let U = [A[1] * ref[2] - A[2] * ref[1], A[2] * ref[0] - A[0] * ref[2], A[0] * ref[1] - A[1] * ref[0]];
            const ul = Math.hypot(U[0], U[1], U[2]); U = U.map(v => v / ul);
            const V = [A[1] * U[2] - A[2] * U[1], A[2] * U[0] - A[0] * U[2], A[0] * U[1] - A[1] * U[0]];
            const slope = r / al;
            const tipI = [], baseI = [];
            for (let k = 0; k <= segs; k++) {
                const a = k / segs * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
                const dx = U[0] * ca + V[0] * sa, dy = U[1] * ca + V[1] * sa, dz = U[2] * ca + V[2] * sa;
                const n = [dx + A[0] * slope, dy + A[1] * slope, dz + A[2] * slope], nl = Math.hypot(n[0], n[1], n[2]);
                const px = b[0] + dx * r, py = b[1] + dy * r, pz = b[2] + dz * r;
                baseI.push(m.b.vert(px, py, pz, k / segs, 0, cols ? cols[0] : litOr(px, py, pz, n[0] / nl, n[1] / nl, n[2] / nl, ck, 0.75)));
                tipI.push(m.b.vert(t[0], t[1], t[2], k / segs, 1, cols ? cols[1] : litOr(t[0], t[1], t[2], n[0] / nl, n[1] / nl, n[2] / nl, ck, 1)));
            }
            for (let k = 0; k < segs; k++) { m.b.tri(baseI[k], baseI[k + 1], tipI[k]); m.b.tri(baseI[k + 1], tipI[k + 1], tipI[k]); }
            if (!both) return;
            // (its inside: the same points, lit as facing in)
            const inB = [], inT = [];
            for (let k = 0; k <= segs; k++) {
                const a = k / segs * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
                const dx = U[0] * ca + V[0] * sa, dy = U[1] * ca + V[1] * sa, dz = U[2] * ca + V[2] * sa;
                const n = [-dx - A[0] * slope, -dy - A[1] * slope, -dz - A[2] * slope], nl = Math.hypot(n[0], n[1], n[2]);
                const px = b[0] + dx * r, py = b[1] + dy * r, pz = b[2] + dz * r;
                inB.push(m.b.vert(px, py, pz, k / segs, 0, cols ? cols[0] : litOr(px, py, pz, n[0] / nl, n[1] / nl, n[2] / nl, ck, 0.6)));
                inT.push(m.b.vert(t[0], t[1], t[2], k / segs, 1, cols ? cols[1] : litOr(t[0], t[1], t[2], n[0] / nl, n[1] / nl, n[2] / nl, ck, 0.8)));
            }
            for (let k = 0; k < segs; k++) { m.b.tri(inB[k], inT[k], inB[k + 1]); m.b.tri(inB[k + 1], inT[k], inT[k + 1]); }
        }
        /** A lumpy sphere (squashed by sy), lit; or glowing when `flat`. */
        function sphere(m, cx, cy, cz, r, ck, tile, sy, flat) {
            const seg = 10, rings = 7, idx = [], k2 = sy || 1;
            for (let j = 0; j <= rings; j++) {
                const row = [], ph = j / rings * Math.PI;
                for (let i = 0; i <= seg; i++) {
                    const th2 = i / seg * Math.PI * 2;
                    const bump = 1 + (noise((i % seg) * 0.9 + cx, j * 0.9 + cz) - 0.5) * 0.12 * Math.sin(ph);
                    const nx = Math.sin(ph) * Math.cos(th2), ny = Math.cos(ph), nz = Math.sin(ph) * Math.sin(th2);
                    const x = cx + nx * r * bump, y = cy + ny * r * bump * k2, z = cz + nz * r * bump;
                    row.push(m.b.vert(x, y, z, i / seg * (tile || 2), j / rings * (tile || 2) * 0.5, flat ? LIT1 : litOr(x, y, z, nx, ny, nz, ck, 0.75 + 0.25 * (0.5 + 0.5 * ny))));
                }
                idx.push(row);
            }
            for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
                const a = idx[j][i], b = idx[j][i + 1], c = idx[j + 1][i], d = idx[j + 1][i + 1];
                m.b.tri(a, b, c); m.b.tri(b, d, c);
            }
        }
        /** A strip along the foot (or any height) of a wall face, `d` deep, a little longer at both ends. */
        function strip(m, f, ya, yb, d, tile, ck, stops) {
            const [ax, az, bx, bz, nx, nz] = f, len = Math.hypot(bx - ax, bz - az);
            if (len < 0.05) return;
            const ux = (bx - ax) / len, uz = (bz - az) / len;
            // (stops: the ends where it stops square, a shed's kerb against a path's wall: see the kerbs below)
            const ea = stops && stops.has(ptKey(ax, az)) ? 0 : stripEnd(ax, az, nx, nz, -ux, -uz, d);
            const eb = stops && stops.has(ptKey(bx, bz)) ? 0 : stripEnd(bx, bz, nx, nz, ux, uz, d);
            const pax = ax - ux * ea, paz = az - uz * ea, pbx = bx + ux * eb, pbz = bz + uz * eb;
            const qx = nx * d, qz = nz * d;
            box(m, Math.min(pax, pbx, pax + qx, pbx + qx), ya, Math.min(paz, pbz, paz + qz, pbz + qz),
                Math.max(pax, pbx, pax + qx, pbx + qx), yb, Math.max(paz, pbz, paz + qz, pbz + qz), tile, ck, { back: [-nx, -nz] });
        }
        /**
         * How far a strip runs on past the end of its wall at (x, z) ((ox, oz) along the wall past it): each corner's
         * square is closed by one strip only, the one along x (on past an outside corner; short of an inside corner,
         * where the other runs into the corner), and a strip meets the next along a straight wall end to end. Two strips
         * in the same place fought over which was drawn, so their stripes shimmered as you moved. A free end (no
         * other wall there) closes round its end.
         */
        function stripEnd(x, z, nx, nz, ox, oz, d) {
            const E = endType(x, z, nx, nz, ox, oz), alongX = nz !== 0;
            if (E.type === 'cont') return 0;
            // (where the walls are seen from both sides, the one that runs into the corner stops 5 mm short of the other wall:
            // to it, its end lay in that wall's back, and the two showed through each other)
            if (E.type === 'concave') return alongX ? -d : seen ? -0.005 : 0;
            if (E.type === 'convex') return alongX ? d : 0;
            return (endsAt.get(ptKey(x, z)) || []).length <= 1 || alongX ? d : 0;
        }
        /** A rib up a wall face at position p along it. */
        function rib(m, f, p, w, rd, ya, yb, tile, ck) {
            const [ax, az, bx, bz, nx, nz] = f, alongX = Math.abs(bx - ax) > Math.abs(bz - az);
            if (alongX) box(m, p - w, ya, Math.min(az, az + nz * rd), p + w, yb, Math.max(az, az + nz * rd), tile, ck, { back: [-nx, -nz] });
            else box(m, Math.min(ax, ax + nx * rd), ya, p - w, Math.max(ax, ax + nx * rd), yb, p + w, tile, ck, { back: [-nx, -nz] });
            if (!contrast && kit.ribs.fillet && w >= .10 && rd >= .04 && richness > .55 && yb - ya > 1.5) {
                const gold = mat(null, kit.ribs.fillet, 'fillet');
                function band(M, a, b, low, high, projection) {
                    const e = rd - .01, d = rd + projection;
                    const i = (alongX ? az : ax) + (nx + nz) * e, j = i + (nx + nz) * (d - e);
                    const u = Math.min(i, j), v = Math.max(i, j);
                    if (alongX) box(M, p + a, low, u, p + b, high, v, tile, ck, { back: [-nx, -nz] });
                    else box(M, u, low, p + a, v, high, p + b, tile, ck, { back: [-nx, -nz] });
                }
                for (const sign of [1, -1]) {
                    const at = y => sign > 0 ? ya + y : yb - y;
                    const trim = (M, width, h, h2, front) => band(M, -width, width, Math.min(at(h), at(h2)), Math.max(at(h), at(h2)), front);
                    trim(m, w + .023, .035, .214, .035);
                    trim(gold, w + .026, .193, .241, .04);
                    trim(gold, w - .004, .271, .294, .017);
                }
                if (richness > .8) for (const x of [-w * .68, w * .68]) band(gold, x - .012, x + .012, ya + .31, yb - .31, .012);
            }
        }

        // Kerbs (outdoors) or skirting (indoors) along the foot of every wall, so outside corners close. (Not on rock.)
        // (built once the sheds' walls are known as well, below: a shed's kerb and a path's meet at their corners
        // without both filling the corner, where they fought over which was drawn)
        const kerbs = [];               // [face, foot, cell, a shed's]
        const hasWallTrim = k => !walkinAt.has(k) && !(HB && cells.get(k).berth);
        if (kit.trim && !rough) for (const [k, sh] of shapes) if (hasWallTrim(k)) for (const f of sh.faces) kerbs.push([f, y0 - 0.02, k, false]);
        // Panelling: a rail along its top.
        if (dado && dado.rail) {
            const rm = mat(dado.rail, PLAIN.trim);
            for (const [k, sh] of shapes) for (const f of sh.faces) if (!ownWall(k) && !(OV && OV.kind === 'rail' && overlookOf(k, f))) strip(rm, f, y0 + dado.h - 0.04, y0 + dado.h + 0.05, 0.05, 1, k);
        }
        // Ribs up the walls (ship's ribs, shelf uprights, station frames, mine props, pilasters).
        if (kit.ribs) {
            const rm = mat(kit.ribs.mat, PLAIN.trim), e = kit.ribs.every, w = kit.ribs.w / 2, rd = kit.ribs.d;
            for (const [k, sh] of shapes) {
                if (!hasWallTrim(k)) continue;
                for (const f of sh.faces) {
                    if (overlookOf(k, f) || faceKind.has(f)) continue;      // (not on panelling: kit.wall.ends / mix)
                    const [ax, az, bx, bz] = f, len = Math.hypot(bx - ax, bz - az);
                    const alongX = Math.abs(bx - ax) > Math.abs(bz - az);
                    const lo = alongX ? Math.min(ax, bx) : Math.min(az, bz), hi = alongX ? Math.max(ax, bx) : Math.max(az, bz);
                    if (kit.ribs.at === 'ends') {
                        // Pilasters framing each stretch of wall.
                        if (len < 1.5) continue;
                        for (const p of [lo + w + 0.04, hi - w - 0.04]) if (keepsClear(alongX ? p : ax, alongX ? az : p)) rib(rm, f, p, w, rd, y0, y0 + H, kit.ribs.tile || 1, k);
                        continue;
                    }
                    if (len < 0.9) continue;
                    for (let p = Math.ceil((lo + 0.35) / e) * e; p <= hi - 0.35; p += e) if (keepsClear(alongX ? p : ax, alongX ? az : p)) rib(rm, f, p, w, rd, y0, y0 + H, kit.ribs.tile || 1, k);
                }
            }
        }
        // Shelving's posts (kit.posts { mat, w }): a square post at each outside corner and where a run of books meets
        // panelling, from the floor to the top; and its cornice (kit.cornice { mat, h, d }) along the top of every
        // wall, so each stack reads as furniture standing there.
        if (kit.posts && !rough && !hedge) {
            const pm = mat(kit.posts.mat, PLAIN.trim), pw = (kit.posts.w || 0.18) / 2, done = new Set();
            for (const [k, sh] of shapes) for (const f of sh.faces) {
                if (ownWall(k)) continue;
                const [ax, az, bx, bz, nx, nz] = f, len = Math.hypot(bx - ax, bz - az);
                if (len < 1e-3) continue;
                const tx = (bx - ax) / len, tz = (bz - az) / len;
                for (const [px, pz, ox, oz] of [[ax, az, -tx, -tz], [bx, bz, tx, tz]]) {
                    const pk = ptKey(px, pz);
                    if (done.has(pk)) continue;
                    const E = endType(px, pz, nx, nz, ox, oz), fs = facesAtPt.get(pk) || [];
                    const turn = E.type === 'convex' || (E.type === 'cont' && fs.length === 2 && (faceKind.get(fs[0]) || '') !== (faceKind.get(fs[1]) || ''));
                    if (!turn || !keepsClear(px, pz)) continue;
                    done.add(pk);
                    box(pm, px - pw, y0 - 0.02, pz - pw, px + pw, y0 + H + 0.03, pz + pw, 1, k);
                }
            }
        }
        if (kit.cornice && !rough && !hedge) {
            const cm = mat(kit.cornice.mat, PLAIN.trim), ch = kit.cornice.h || 0.16, cd = kit.cornice.d || 0.07;
            for (const [k, sh] of shapes) for (const f of sh.faces) if (!ownWall(k)) strip(cm, f, y0 + H - ch, y0 + H + 0.02, cd, kit.cornice.tile || 1, k);
        }
        // Beams across the ceiling (or across the top of an open trench: mine props), every `every` metres.
        if (kit.beams) {
            const bm = mat(kit.beams.mat, PLAIN.trim), e = kit.beams.every, w = kit.beams.w / 2, bh = kit.beams.h;
            // (open to the sky a beam is a prop across the trench: it rests on a full-height wall at both ends. Not over
            // a low wall onto open ground, a yard or an opening, where it hung in the air; each square tries both ways)
            const rests = (k, sh, x, z) => sh.faces.some(f => !overlookOf(k, f) && (f[4] === 0
                ? Math.abs(f[1] - z) < 0.06 && x >= Math.min(f[0], f[2]) - 0.01 && x <= Math.max(f[0], f[2]) + 0.01
                : Math.abs(f[0] - x) < 0.06 && z >= Math.min(f[1], f[3]) - 0.01 && z <= Math.max(f[1], f[3]) + 0.01));
            const under = [];          // the beams under a ceiling: [across x, at, from, to, cell]
            for (const [k, sh] of shapes) {
                if (walkinAt.has(k)) continue;
                for (const r of sh.rects) {
                    const [x0, z0, x1, z1] = r, wide = x1 - x0 >= z1 - z0;
                    if (!ceil) {
                        // (a hair wider than the props up the walls they rest on: as wide, their sides were one, in stripes)
                        const wo = w + 0.01;
                        for (let p = Math.ceil((x0 + 0.3) / e) * e; p <= x1 - 0.3; p += e) if (rests(k, sh, p, z0) && rests(k, sh, p, z1)) box(bm, p - wo, y0 + H - bh, z0 - 0.02, p + wo, y0 + H, z1 + 0.02, kit.beams.tile || 1, k, { bottom: true });
                        for (let p = Math.ceil((z0 + 0.3) / e) * e; p <= z1 - 0.3; p += e) if (rests(k, sh, x0, p) && rests(k, sh, x1, p)) box(bm, x0 - 0.02, y0 + H - bh, p - wo, x1 + 0.02, y0 + H, p + wo, kit.beams.tile || 1, k, { bottom: true });
                        continue;
                    }
                    // Beams run across the short way, spaced along the long way. (A light panel in the ceiling is in the
                    // middle of its square: there the beams go either side of it, half a spacing on, not across it.)
                    const lo = wide ? x0 : z0, hi = wide ? x1 : z1, ph = lampKind === 'panel' ? e / 2 : 0;
                    for (let p = Math.ceil((lo + 0.3 - ph) / e) * e + ph; p <= hi - 0.3; p += e) under.push(wide ? [true, p, z0, z1, k] : [false, p, x0, x1, k]);
                }
            }
            // (each 2 cm on into the wall at its ends; where another runs on from it in line, in the next part of the floor or
            // the next cell, only to the edge: run on past it, the two lapped and their sides were one, in stripes)
            const at = (b, c) => (b[0] ? 1 : 0) + ',' + b[1].toFixed(3) + ',' + c.toFixed(3);
            const starts = new Set(under.map(b => at(b, b[2]))), ends = new Set(under.map(b => at(b, b[3])));
            for (const b of under) {
                const [wide, p, a0, a1, k] = b, ea = ends.has(at(b, a0)) ? 0 : 0.02, eb = starts.has(at(b, a1)) ? 0 : 0.02;
                if (wide) box(bm, p - w, y0 + H - bh, a0 - ea, p + w, y0 + H, a1 + eb, kit.beams.tile || 1, k, { bottom: true });
                else box(bm, a0 - ea, y0 + H - bh, p - w, a1 + eb, y0 + H, p + w, kit.beams.tile || 1, k, { bottom: true });
            }
        }
        // Battlements along the wall tops (outdoors): a coping band and merlons against the sky.
        if (kit.crenel) {
            const cr = kit.crenel, cm = mat(cr.mat || kit.wall.mat, PLAIN.wall), cw = cr.w || 0.6, gap = cr.gap || 0.45, chh = cr.h || 0.6, cd = cr.d || 0.5;
            for (const [k, sh] of shapes) for (const f of sh.faces) {
                if (overlookOf(k, f)) continue;
                const [ax, az, bx, bz, nx, nz] = f, len = Math.hypot(bx - ax, bz - az);
                strip(cm, f, y0 + H - 0.14, y0 + H + 0.02, 0.07, cr.tile || 1, k);
                if (len < cw) continue;
                const tx = (bx - ax) / len, tz = (bz - az) / len;
                const n = Math.max(1, Math.floor((len + gap) / (cw + gap))), s0 = (len - (n * cw + (n - 1) * gap)) / 2;
                for (let i = 0; i < n; i++) {
                    const a = s0 + i * (cw + gap), b = a + cw;
                    const p1x = ax + tx * a + nx * 0.05, p1z = az + tz * a + nz * 0.05, p2x = ax + tx * b - nx * cd, p2z = az + tz * b - nz * cd;
                    box(cm, Math.min(p1x, p2x), y0 + H, Math.min(p1z, p2z), Math.max(p1x, p2x), y0 + H + chh, Math.max(p1z, p2z), cr.tile || 1, k);
                }
            }
        }

        // --- lamps: each glows, and lights what it can see ------------------------------------------------------
        const ironM = mat(null, contrast ? '#ffffff' : '#2a2622');
        // Flame colours (linear): a deep orange foot, a warm yellow belly, an orange tip (deeper than it looks: the glow round it brightens it; cream flames read as white cones).
        const FLAME = contrast ? { foot: [1, 1, 1], mid: [1, 1, 1], tip: [1, 1, 1] } : { foot: [0.85, 0.07, 0.01], mid: [1.0, 0.3, 0.035], tip: [0.9, 0.13, 0.01] };
        const glassC = L.glow || (lampKind === 'panel' ? '#eef8ff' : '#ffc560');
        function flame(x, y, z, r, h) {
            const fm = glow('#ffffff');
            fm.m.vertexColors = !contrast;
            // a teardrop: narrow at the wick, full a quarter of the way up, drawn out to a tip, with a lick to one side
            const ym = y + h * 0.26;
            cone(fm, [x, ym, z], [x, y, z], r, 8, null, [FLAME.mid, FLAME.foot]);
            cone(fm, [x, ym, z], [x, y + h, z], r, 8, null, [FLAME.mid, FLAME.tip]);
            cone(fm, [x, ym, z], [x + r * 0.3, y + h * 0.72, z - r * 0.2], r * 0.7, 6, null, [FLAME.mid, FLAME.tip]);
        }
        /** Draws lamp l as a `kind` lamp (a lantern hangs from, a panel sits in, the ceiling at `top`). */
        function drawLamp(l, kind, top) {
            // (a lantern that swings, as in the ship's hold, hangs on its own pivot with its glow: js/render/life.js swayLamp)
            if (kind === 'lantern' && !contrast && api.swayLamp && api.swayLamp(l, top)) return;
            if (kind === 'lantern') {
                box(ironM, l.x - 0.02, l.y + 0.25, l.z - 0.02, l.x + 0.02, top, l.z + 0.02, 1, null);       // chain
                box(ironM, l.x - 0.17, l.y + 0.2, l.z - 0.17, l.x + 0.17, l.y + 0.27, l.z + 0.17, 1, null);   // cap
                box(ironM, l.x - 0.15, l.y - 0.24, l.z - 0.15, l.x + 0.15, l.y - 0.2, l.z + 0.15, 1, null);   // base
                box(glow(glassC), l.x - 0.105, l.y - 0.2, l.z - 0.105, l.x + 0.105, l.y + 0.2, l.z + 0.105, 1, null, { flat: true });
            } else if (kind === 'post') {
                cyl(ironM, l.x, l.z, 0.12, y0, y0 + 0.35, 8, 1, null);                                       // foot
                cyl(ironM, l.x, l.z, 0.05, y0 + 0.35, l.y - 0.22, 6, 1, null);                                // post
                box(ironM, l.x - 0.19, l.y + 0.22, l.z - 0.19, l.x + 0.19, l.y + 0.29, l.z + 0.19, 1, null);  // roof
                box(ironM, l.x - 0.14, l.y - 0.24, l.z - 0.14, l.x + 0.14, l.y - 0.2, l.z + 0.14, 1, null);   // base
                box(glow(glassC), l.x - 0.105, l.y - 0.2, l.z - 0.105, l.x + 0.105, l.y + 0.2, l.z + 0.105, 1, null, { flat: true });
            } else if (kind === 'torch') {
                // A tall wooden torch: a pole, an iron bowl, a flame.
                cyl(mat(kit.torchPole || null, contrast ? '#ffffff' : '#4a3020'), l.x, l.z, 0.055, y0, l.y - 0.2, 7, 1, null);
                cyl(ironM, l.x, l.z, 0.16, l.y - 0.22, l.y - 0.08, 10, 1, null, ironM);
                flame(l.x, l.y - 0.1, l.z, 0.12, 0.45);
            } else if (kind === 'sconce') {
                // On the wall: a bracket, a cup, a torch flame or a candle.
                const w = l.wall, by = l.y - 0.2;
                box(ironM, Math.min(w.wx, l.x) - 0.03, by - 0.03, Math.min(w.wz, l.z) - 0.03, Math.max(w.wx, l.x) + 0.03, by + 0.03, Math.max(w.wz, l.z) + 0.03, 1, null);
                box(ironM, w.wx - 0.07 + w.nx * 0.01, by - 0.2, w.wz - 0.07 + w.nz * 0.01, w.wx + 0.07 + w.nx * 0.02, by + 0.12, w.wz + 0.07 + w.nz * 0.02, 1, null);
                if (kit.flame === 'candle') {
                    cyl(ironM, l.x, l.z, 0.09, by, by + 0.08, 8, 1, null, ironM);
                    cyl(mat(null, contrast ? '#ffffff' : '#f2e6c8'), l.x, l.z, 0.035, by + 0.08, by + 0.26, 6, 1, null);
                    flame(l.x, by + 0.26, l.z, 0.04, 0.16);
                } else {
                    // a wooden torch standing in an iron ring
                    cyl(ironM, l.x, l.z, 0.065, by - 0.02, by + 0.03, 8, 1, null);
                    cone(mat(kit.torchPole || null, contrast ? '#ffffff' : '#4a3020'), [l.x, by + 0.16, l.z], [l.x, by - 0.34, l.z], 0.05, 7, null);
                    cyl(mat(null, contrast ? '#ffffff' : '#3a2a1a'), l.x, l.z, 0.06, by + 0.1, by + 0.2, 8, 1, null);
                    flame(l.x, by + 0.18, l.z, 0.09, 0.36);
                }
            } else if (kind === 'orb') {
                // A carved stone post holding a glowing stone.
                const sm = stoneM();
                cyl(sm, l.x, l.z, 0.24, y0, y0 + 0.14, 10, 1, null, sm);
                cyl(sm, l.x, l.z, 0.12, y0 + 0.14, l.y - 0.16, 8, 1, null, sm);
                cyl(sm, l.x, l.z, 0.2, l.y - 0.2, l.y - 0.12, 10, 1, null, sm);
                sphere(glow(glassC), l.x, l.y + 0.02, l.z, 0.16, null, 1, 1.15, true);
            } else if (kind === 'panel') {
                // A light panel in the ceiling, long way along the passage.
                const a = l.along === 'z' ? [0.3, 0.75] : [0.75, 0.3], s = l.size ? [l.size / 2, l.size / 2] : a;
                box(ironM, l.x - s[0] - 0.05, top - 0.05, l.z - s[1] - 0.05, l.x + s[0] + 0.05, top + 0.01, l.z + s[1] + 0.05, 1, null, { bottom: true });
                box(glow(glassC), l.x - s[0], top - 0.07, l.z - s[1], l.x + s[0], top - 0.04, l.z + s[1], 1, null, { flat: true, bottom: true });
            }
            if (!contrast && api.halo && kind !== 'panel') {
                const fire = kind === 'torch' || kind === 'sconce';
                api.halo(l.x, kind === 'sconce' ? l.y - 0.02 : l.y + (fire ? 0.08 : 0), l.z, fire ? 1.3 : 1.5, L.halo || (fire ? '#ff9a40' : '#ffb860'), fire);
            }
        }
        for (const l of lamps) if (!l.room) drawLamp(l, lampKind, y0 + H);

        function railPlinth(h) {
            if (contrast || !OV) return h;
            switch (OV.style) {
                case 'bollard': case 'bamboo': case 'guard': case 'cable': case 'inlay': case 'baluster': case 'picket':
                    return Math.min(h * 0.54, Math.max(0.18, (kit.trim ? kit.trim.h : 0) + 0.018, rough + 0.085));
                default: return h;
            }
        }
        function railReturn(k, f) {
            if (!GR || contrast || railPlinth(OV.h) >= OV.h || lowFaces.has(f) || cells.get(k).berth || ownWall(k)) return false;
            const [x, z, a, b] = f;
            const joins = (px, pz) => (facesAtPt.get(ptKey(px, pz)) || []).some(g => lowFaces.has(g));
            return Math.hypot(a - x, b - z) < 0.86 && joins(x, z) && joins(a, b);
        }
        const styledRails = OV && OV.kind === 'rail' && railPlinth(OV.h) < OV.h;
        let dressOuterWall = null;
        if (!contrast && (kit.wall.detail || (OV && OV.style))) {
            const density = api.density == null ? 1 : api.density;
            const rich = density > 0.8, medium = density > 0.55;
            const origin = lv.campaign && lv.origin ? lv.origin : { x: 0, y: 0 };
            const place = placeHash(lv);
            const batch = mat(null, '#ffffff', 'joinery').b, inks = new Map();
            function ink(name, fill = 0) {
                const id = name + ':' + fill;
                if (!inks.has(id)) {
                    const c = hex(name);
                    inks.set(id, { b: {
                        vert(x, y, z, u, v, light) {
                            return batch.vert(x, y, z, u, v, [c[0] * (light[0] + fill), c[1] * (light[1] + fill), c[2] * (light[2] + fill)]);
                        },
                        tri: (a, b, c) => batch.tri(a, b, c)
                    } });
                }
                return inks.get(id);
            }
            const brass = ink('#dda649', 0.08), iron = ink('#343342'), rope = ink('#e2bb80'), slate = ink('#30435a');
            const metal = ink('#a1b7c4'), cyan = ink('#65efff', 0.75), ash = ink('#e9dfc5');
            const stone = stoneM(), wood = kit.ribs ? mat(kit.ribs.mat, PLAIN.trim) : ink('#935232');
            function bay(f, ck) {
                const [x, z, bx, bz, nx, nz] = f, span = Math.hypot(bx - x, bz - z), tx = (bx - x) / span, tz = (bz - z) / span;
                const W = (u, y, v = 0) => [x + tx * u + nx * v, y0 + y, z + tz * u + nz * v];
                const B = (m, a, b, bottom, top, back, front) => {
                    const p = W(a, bottom, back), q = W(b, top, front);
                    box(m, Math.min(p[0], q[0]), p[1], Math.min(p[2], q[2]), Math.max(p[0], q[0]), q[1], Math.max(p[2], q[2]), 1, ck, { bottom: true });
                };
                const T = (m, a, b, r, r2 = r, n = 6) => tube(m, W(...a), W(...b), r, r2, n, ck);
                function plate(m, pts, shades, both = false) {
                    const v = pts.map(([u, y, d], i) => {
                        const p = W(u, y, d);
                        return m.b.vert(...p, u, y, litOr(...p, nx, 0, nz, ck, shades ? shades[i] : 1));
                    });
                    for (let i = 2; i < v.length; i++) {
                        m.b.tri(v[0], v[i - 1], v[i]);
                        if (both) m.b.tri(v[0], v[i], v[i - 1]);
                    }
                }
                return { W, B, T, plate, span, ck, nx, nz, x, z, tx, tz };
            }
            function diamond(A, m, u, y, d, w, h) {
                A.plate(m, [[u - w, y, d], [u, y - h, d], [u + w, y, d], [u, y + h, d]], [0.78, 0.55, 1, 1.35], true);
            }
            function cable(A, m, a, b, y, d, sag, r, n) {
                const braid = m === rope && rich;
                const N = Math.max(2, Math.round(n * density * (braid ? 2.2 : 1))), sides = medium ? 6 : 4, B = m.b;
                let prev;
                for (let i = 0; i <= N; i++) {
                    const t = i / N, u = a + (b - a) * t, h = y - 4 * sag * t * (1 - t), row = [];
                    for (let j = 0; j < sides; j++) {
                        const a = 2 * Math.PI * j / sides, dy = Math.cos(a), dv = Math.sin(a);
                        const p = A.W(u, h + r * dy, d + r * dv);
                        const twist = braid ? [0.58, 1.25, 1.1][(j + i) % 3] : 1;
                        row.push(B.vert(...p, t, j / sides, litOr(...p, A.nx * dv, dy, A.nz * dv, A.ck, twist)));
                    }
                    if (prev) for (let j = 0; j < sides; j++) {
                        const k = (j + 1) % sides;
                        B.tri(prev[j], prev[k], row[j]); B.tri(prev[k], row[k], row[j]);
                    }
                    prev = row;
                }
            }

            function variation(A) {
                return seeded(place ^ Math.imul(Math.round(A.x * 40) + origin.x * CELL * 40, 73856093) ^
                    Math.imul(Math.round(A.z * 40) + origin.y * CELL * 40, 19349663) ^ ((A.nx + 2 * A.nz) * 137));
            }

            if (styledRails) {
                const style = OV.style, posts = new Set(), starts = new Map(), stops = new Set();
                const timber = ink('#784931'), cane = ink('#d3b565'), jade = ink('#489b8f', 0.16);
                const dark = ink('#403850'), gold = ink('#f9b541'), porcelain = ink('#f9efdc');
                const segments = placedOverlooks.slice(), railFaces = new Set(segments.map(o => o.face));
                for (const [k, sh] of shapes) for (const f of sh.faces) if (railReturn(k, f)) {
                    segments.push({ face: f, x: cells.get(k).x, y: cells.get(k).y });
                    railFaces.add(f);
                }
                for (const part of segments) {
                    const [x0, z0, x1, z1, nx, nz] = part.face;
                    const o = (x1 - x0) * nz - (z1 - z0) * nx < 0 ? { ...part, face: [x1, z1, x0, z0, nx, nz] } : part;
                    const [x, z, xx, zz] = o.face, h = o.h || OV.h;
                    const id = (a, b) => ptKey(a, b) + '/' + nx + '/' + nz + '/' + h;
                    starts.set(id(x, z), { o, h, end: id(xx, zz) });
                    stops.add(id(xx, zz));
                }
                for (const [id, run] of starts) {
                    if (stops.has(id)) continue;
                    const { o, h } = run, [x, z, , , nx, nz] = o.face, base = railPlinth(h);
                    const cellsAlong = [];
                    let last = run, length = 0;
                    do {
                        const f = last.o.face;
                        length += Math.hypot(f[2] - f[0], f[3] - f[1]);
                        cellsAlong.push({ u: length, ck: key(last.o.x, last.o.y) });
                        if (!starts.has(last.end)) break;
                        last = starts.get(last.end);
                    } while (last !== run);
                    const end = last.o.face;
                    const line = bay([x, z, end[2], end[3], nx, nz], cellsAlong[0].ck);
                    const N = Math.max(1, Math.ceil(length / (style === 'bollard' ? 3.25 : 2.75)));
                    for (let i = 0; i < N; i++) {
                        const a = length * i / N, b = length * (i + 1) / N, L = b - a;
                        const p = line.W(a, 0), q = line.W(b, 0);
                        const ck = cellsAlong.find(c => c.u >= (a + b) / 2).ck;
                        const A = bay([p[0], p[2], q[0], q[2], nx, nz], ck), { B, T, W } = A;
                        const step = nx ? 0.009 : 0;
                        const cap = style === 'bollard' ? wood : style === 'guard' || style === 'cable' ? slate : stone;
                        const pad = Math.min(0.024, L * 0.12);
                        B(cap, pad, L - pad, base - 0.011 + step, base + 0.042 + step, -0.136, rough ? 0.204 : 0.114);
                        for (const u of [0, L]) {
                            const [px, , pz] = W(u, 0), pk = ptKey(px, pz);
                            if (posts.has(pk)) continue;
                            posts.add(pk);
                            const r = Math.min(0.103, L * 0.39), bottom = y0 + base + 0.02, top = y0 + h;
                            const upright = (m, radius, y1, y2, seg = 7) => cyl(m, px, pz, radius, y1, y2, seg, 1, ck, m);
                            const angle = (facesAtPt.get(pk) || []).some(f => !railFaces.has(f));
                            if (angle && GR && L > 0.18 && !hedge && !rough) {
                                upright(style === 'bollard' ? wood : style === 'guard' ? slate : stone, r, HB ? wallFoot : y0 - 0.01, y0 + H + 0.02, 6);
                            } else if (style === 'bollard' || style === 'bamboo') {
                                const bamboo = style === 'bamboo', w = r * (bamboo ? 0.77 : 1);
                                upright(bamboo ? cane : wood, w, HB && !bamboo ? wallFoot : bottom, top + 0.128);
                                upright(bamboo ? timber : iron, w * 1.14, top + 0.07, top + 0.118);
                                if (medium) upright(bamboo ? timber : rope, w * 1.11, top - 0.072, top + 0.044);
                                if (rich) {
                                    for (const h of [-0.053, 0.012]) upright(bamboo ? rope : ink('#a27d4b'), w * 1.145, top + h, top + h + 0.013);
                                    if (bamboo) upright(timber, w * 1.065, top - 0.348, top - 0.278);
                                }
                                if (rich && !bamboo) upright(iron, w * 1.09, bottom + 0.066, bottom + 0.119);
                            } else if (style === 'guard' || style === 'cable') {
                                upright(slate, r * 0.777, bottom, top + 0.052, 7);
                                upright(style === 'guard' ? gold : cyan, r * 0.85, top - 0.145, top - 0.081, 6);
                                if (medium) upright(metal, r * 0.965, bottom, bottom + 0.091, 7);
                            } else if (style === 'picket') {
                                upright(ash, r, bottom, top + 0.064, 4);
                                upright(porcelain, r * 1.16, top + 0.04, top + 0.088, 4);
                            } else {
                                upright(stone, r * 1.12, bottom, top + 0.108, 8);
                                upright(style === 'inlay' ? jade : stone, r * 1.25, top + 0.075, top + 0.143, 6);
                            }
                        }
                        if (hedge && rich && L > 1.5 && keepsClear((p[0] + q[0]) / 2, (p[2] + q[2]) / 2)) {
                            const rr = variation(A);
                            if (rr() < 0.55) foliage(A, rr, kit.wall.detail, true);
                        }
                        if (style === 'bollard') {
                            cable(A, rope, 0, L, h - 0.014, 0, L * 0.085, 0.044, 2 + L * 1.7);
                        } else if (style === 'bamboo') {
                            const y = h + step;
                            T(cane, [0, y], [L, y], 0.055);
                            if (medium) T(ink('#a28c45'), [0, y - 0.31], [L, y - 0.31], 0.031);
                            if (rich) for (let j = 0.265; j < L - 0.12; j += 0.46) {
                                T(ink('#8c6e34'), [j, y], [j + 0.03, y], 0.061, 0.056);
                                T(ink('#e3ce76'), [j - 0.025, y], [j, y], 0.055, 0.062);
                            }
                        } else if (style === 'guard' || style === 'cable') {
                            const y = h + step;
                            if (style === 'guard') T(gold, [0, y], [L, y], 0.046);
                            else cable(A, metal, 0, L, y, 0, L * 0.045, 0.031, 5);
                            if (medium) T(slate, [0, y - 0.275], [L, y - 0.275], 0.026);
                        } else if (style === 'picket') {
                            B(ash, pad, L - pad, h - 0.2 + step, h - 0.105 + step, -0.052, -0.013);
                            B(ash, pad, L - pad, base + 0.131 + step, base + 0.206 + step, -0.052, -0.013);
                            const count = Math.floor(L / (medium ? 0.227 : 0.31));
                            for (let j = 1; j < count; j++) {
                                const u = j * L / count, tip = h - 0.065 * Math.sin(j / count * Math.PI);
                                B(porcelain, u - 0.067, u + 0.067, base + 0.078, tip, -0.019, 0.024);
                                A.plate(porcelain, [[u - 0.067, tip, 0.024], [u + 0.067, tip, 0.024], [u, tip + 0.078, 0.017]], null, true);
                            }
                        } else {
                            const alien = style === 'inlay';
                            B(stone, pad, L - pad, h - 0.072 + step, h + 0.024 + step, -0.109, 0.109);
                            if (medium) B(alien ? cyan : stone, pad, L - pad, h - 0.103 + step, h - 0.07 + step, -0.08, 0.081);
                            const count = Math.floor(L / (medium ? 0.377 : 0.51));
                            for (let j = 1; j < count; j++) {
                                const u = j * L / count;
                                if (alien) {
                                    T(dark, [u - 0.13, base], [u + 0.13, h - 0.044], 0.061, 0.036, 4);
                                    if (medium) T(jade, [u + 0.13, base], [u - 0.13, h - 0.044], 0.046, 0.037, 4);
                                } else {
                                    T(stone, [u, base], [u, h - 0.27], 0.105, 0.044, 5);
                                    T(stone, [u, h - 0.27], [u, h - 0.048], 0.044, 0.09, 5);
                                    if (rich) T(stone, [u, base + 0.14], [u, base + 0.23], 0.114, 0.078, 5);
                                }
                            }
                        }
                    }
                }
            }

            if (OV && OV.kind === 'window' && OV.style) for (const o of placedOverlooks) {
                const A = bay(o.face, key(o.x, o.y)), { span: L, B, T } = A;
                const s = OV.sill, t = OV.top, kind = OV.style;
                const body = kind === 'bulkhead' ? slate : kind === 'cabin' ? wood : stone;
                const trim = kind === 'bulkhead' ? metal : kind === 'grille' ? iron : brass;
                const step = A.nx ? 0.009 : 0;
                B(body, 0.012, L - 0.012, s - 0.114 + step, s - 0.003 + step, -0.084, 0.142);
                B(trim, 0.025, L - 0.025, s - 0.067, s - 0.046, 0.138, 0.148 + step);
                B(body, 0.006, L - 0.006, t + 0.006 + step, Math.min(H - 0.045, t + 0.136 + step), -0.076, 0.111);
                for (const side of [-1, 1]) {
                    const u = side === -1 ? 0.08 : L - 0.08;
                    B(body, u - 0.064, u + 0.064, s - 0.032, t + 0.023, -0.039, 0.094 + step);
                    const v = u - side * 0.048;
                    B(trim, v - 0.012, v + 0.012, s + 0.014, t, 0.088, 0.11 + step);
                    if (kind === 'bulkhead') {
                        for (const [y, sign] of [[s, 1], [t, -1]]) {
                            T(slate, [u, y + sign * 0.32, 0.034], [u - side * 0.32, y, 0.034], 0.072, 0.072, 6);
                            if (medium) T(cyan, [u - side * 0.079, y + sign * 0.241, 0.101], [u - side * 0.241, y + sign * 0.079, 0.101], 0.013, 0.013, 4);
                        }
                    } else if (kind === 'tracery') {
                        const center = L * (side < 0 ? 0.25 : 0.75);
                        for (const sign of [-1, 1]) {
                            const begin = center + sign * (L / 4 - (sign === side ? 0.11 : 0.021));
                            const point = j => [begin + (center - begin) * j * j, t - 0.48 * (1 - j), -0.055];
                            for (let j = 0; j < 4; j++) T(body, point(j / 4), point((j + 1) / 4), 0.039, 0.039, 5);
                        }
                        diamond(A, brass, center, t - 0.064, 0.008, 0.061, 0.1);
                        if (medium) B(body, u - 0.072, u + 0.072, s - 0.26, s - 0.074, 0.011, 0.093);
                    } else {
                        for (const y of [s + 0.14, t - 0.14]) {
                            B(iron, u - 0.071, u + 0.071, y - 0.056, y + 0.056, 0.079, 0.121 + step);
                            diamond(A, kind === 'cabin' ? brass : metal, u, y, 0.128 + step, 0.025, 0.025);
                        }
                        if (medium) T(trim, [u, s - 0.258, 0], [u, s - 0.063, 0.115], 0.035);
                    }
                }
                if (kind === 'bulkhead') {
                    T(metal, [0.069, 1.004, 0.108], [L - 0.069, 1.004, 0.108], 0.035);
                    if (medium) B(cyan, 0.145, L - 0.145, t + 0.049, t + 0.075, 0.105, 0.125);
                } else if (kind === 'tracery') {
                    B(trim, L / 2 - 0.045, L / 2 + 0.045, t - 0.503, t - 0.435, -0.134, 0.05);
                    B(body, L / 2 - 0.109, L / 2 + 0.109, t - 0.049, t + 0.196, 0.04, 0.132);
                    diamond(A, brass, L / 2, t + 0.065, 0.138, 0.055, 0.089);
                } else if (kind === 'grille' && medium) {
                    for (const y of [s + 0.159, t - 0.104]) B(iron, 0.067, L - 0.067, y - 0.024, y + 0.024, -0.082, -0.011);
                }
            }

            function foliage(A, rr, kind, rail) {
                const { span: L, T, plate } = A;
                const wild = kind === 'fronds', rose = kind === 'rose';
                const palette = wild ? ['#b1cc49', '#549c3e', '#227840', '#6aaf35'] :
                    rose ? ['#538431', '#719434', '#98b63a', '#408049'] : ['#6c9d7e', '#4c7853', '#8db959', '#396350'];
                const leaf = (a, b, w, high) => {
                    const m = ink(palette[Math.floor(rr() * palette.length)], 0.065);
                    const du = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(du, dy) || 1;
                    const c = [a[0] + du * 0.47, a[1] + dy * 0.47 + (high ? 0.086 : 0), (a[2] + b[2]) / 2 + 0.037];
                    const edge = side => [c[0] - side * w * dy / len, c[1] + side * w * du / len, c[2] - w * 0.36];
                    plate(m, [edge(-1), a, c, b], [0.68, 0.41, 1.07, 0.91], true);
                    plate(m, [edge(1), b, c, a], [0.93, 1.1, 1.35, 0.57], true);
                };
                const bloom = (u, y, d, w) => {
                    const flower = ink(rose ? (rr() < 0.5 ? '#f25280' : '#fff2c1') : wild ? '#ff7738' : '#aca6e5', 0.18);
                    const point = t => [u + w * Math.cos(t), y + w * Math.sin(t), d + 0.013];
                    for (let i = 0; i < 5; i++) {
                        const t = 1.257 * i;
                        plate(flower, [[u, y, d], point(t - 0.46), point(t + 0.46)], [0.48, 1, 1.2]);
                    }
                    diamond(A, brass, u, y, d + 0.016, w * 0.34, w * 0.34);
                };
                const base = rail ? railPlinth(OV.h) : H - 0.145;
                const u = 0.4 + (L - 0.8) * rr();
                const n = rail ? 3 : Math.round((wild ? 9 : 6) * density);
                const scale = (rail ? 0.45 : wild ? 1 : 0.6) * (0.86 + rr() * 0.35);
                for (let i = 0; i < n; i++) {
                    const s = n === 1 ? 0 : i / (n - 1) * 2 - 1;
                    leaf([u, base - 0.095, -0.065], [u + s * scale * (0.6 + rr() * 0.26), base + scale * (0.55 + rr() * 0.4 - s * s * 0.66), 0.09 + rr() * 0.15], scale * (0.084 + rr() * 0.065), true);
                }
                if (rail) return;
                const curl = rr() < 0.5 ? 1 : -1, nVine = Math.round((wild ? 8 : 6) * density);
                const origin = 0.36 + rr() * (L - 0.72), offset = rr() * 2, drop = 0.78 + rr() * 1.29;
                const stem = t => [origin + curl * (0.072 + t * 0.04) * Math.sin(t * 8 + offset), H - t * drop, t ? 0.092 + rr() * 0.024 : -0.065];
                let p = stem(0);
                for (let i = 1; i <= nVine; i++) {
                    const q = stem(i / nVine), sign = i % 2 ? 1 : -1;
                    T(ink('#4e642b'), p, q, 0.019, 0.014, 4);
                    leaf(q, [q[0] + sign * (0.088 + rr() * 0.175), q[1] - 0.08 - rr() * 0.147, 0.146], 0.066 + 0.035 * rr(), false);
                    if (medium && rr() < (rose ? 0.55 : 0.18)) bloom(q[0], q[1], 0.143, 0.052 + rr() * 0.043);
                    p = q;
                }
            }

            function minerals(A, rr, kind) {
                const { T, plate, span } = A;
                const wet = kind === 'grotto', lunar = kind === 'geode';
                const u = 0.56 + rr() * (span - 1.12), y = 0.6 + rr() * (H - 1.46);
                const size = 0.32 + rr() * 0.24, d = rough + 0.025;
                const high = [u + 0.09, y + size * 0.36, d + 0.04], low = [u - 0.06, y - size * 0.25, d];
                const edge = [[-1, -0.3], [-0.62, -0.7], [0.81, -0.56], [1, 0.15], [0.7, 0.52], [-0.35, 0.93], [-0.9, 0.54]].map(([a, b]) => [u + size * a, y + size * b, 0]);
                const rock = kit.wall.mat === kit.stone ? stone : mat(kit.wall.mat, PLAIN.wall, 'outcrop');
                for (let i = 0; i < edge.length; i++) {
                    const bottom = i <= 2, light = bottom ? 0.54 : 0.82 + rr() * 0.7;
                    plate(rock, [edge[i], edge[(i + 1) % edge.length], bottom ? low : high], [0.4, 0.55, light], true);
                }
                plate(rock, [low, edge[3], high], [0.35, 0.53, 0.72], true);
                plate(rock, [high, edge[0], low], [1.22, 0.61, 0.74], true);
                if (wet || (!lunar && rr() < 0.15)) {
                    const count = 2 + Math.round(6 * density);
                    for (let i = 0; i < count; i++) {
                        const x = u + ((i + 0.3 + 0.4 * rr()) / count - 0.5) * size, h = Math.min(y - 0.12, 0.14 + rr() * size * 1.04);
                        const a = [x, y + 0.08, d - 0.045], b = [x + 0.046, y - h, d + 0.003];
                        const moss = ink(i % 2 ? '#99a945' : '#387759', 0.1);
                        T(moss, a, b, 0.033 + rr() * 0.027, 0.004, 4);
                        if (medium && rr() < 0.39) diamond(A, ink('#9ef0fb', 0.41), b[0], b[1], b[2], 0.012, 0.023);
                    }
                }
                const glow = lunar || wet ? ['#6dd7ed', '#8eabff', '#baeeff'] : ['#fcad48', '#ffcf55', '#fff399'];
                const n = Math.max(1, Math.round((wet ? 2 : 5) * density));
                for (let i = 0; i < n; i++) {
                    const off = (i - (n - 1) / 2) * 0.074;
                    const h = (wet ? 0.11 : 0.19) + rr() * size * (wet ? 0.23 : 0.68);
                    const col = ink(glow[Math.floor(rr() * glow.length)], wet ? 0.35 : 0.24);
                    const a = [u + off, y + 0.037, 0.054], b = [u + 0.038 + off * 1.55, y + h, d + 0.067];
                    T(col, a, b, 0.056, 0.038, 5);
                    T(ink(glow[2], 0.41), b, [b[0] + off * 0.19, b[1] + 0.068, b[2] + 0.016], 0.038, 0.001, 5);
                }
            }
            function fracture(A, rr, u, y) {
                const { plate, W } = A;
                const point = (s, h, w) => {
                    const p = W(s, h);
                    return [s + w, h, relief(...p) + 0.012];
                };
                let a = u, b = y, w = 0.017;
                for (let i = 0; i < 5; i++) {
                    const c = a + 0.23 * (rr() - 0.5), d = b - 0.05 - rr() * 0.098;
                    plate(ink('#342538'), [point(a, b, 0), point(c, d, 0), point(c, d, w * 0.86), point(a, b, w)]);
                    if (medium) plate(ash, [point(a, b, -0.007), point(c, d, -0.004), point(c, d, 0), point(a, b, 0)]);
                    a = c; b = d; w *= 0.86;
                }
            }

            function books(A, rr, a, b) {
                const { B, plate, W, nx, nz, ck } = A;
                const covers = mat(kit.wall.mat, PLAIN.wall, 'spines');
                const widths = [[19, 57], [62, 87], [91, 120], [124, 151], [151, 183], [213, 263], [266, 302], [305, 342],
                    [345, 383], [388, 421], [423, 451], [452, 484], [490, 507], [528, 571], [618, 649]];
                const run = (i, j, y, h, d) => {
                    const [left, right] = widths[Math.floor(rr() * widths.length)];
                    const v = (u, t) => {
                        const p = W(u ? j : i, y + h * t, d);
                        return covers.b.vert(...p, (u ? right : left) / 1024, 0.201 + t * 0.139,
                            litOr(...p, nx, 0, nz, ck, (t ? 1.32 : 0.93) * (u ? 1 : 0.83)));
                    };
                    const f = [v(0, 0), v(1, 0), v(1, 1), v(0, 1)];
                    covers.b.tri(f[0], f[1], f[2]); covers.b.tri(f[0], f[2], f[3]);
                    plate(ash, [[i, y + h, d], [j, y + h, d], [j, y + h, 0], [i, y + h, 0]], [1.22, 1.19, 0.47, 0.45]);
                    for (const u of [i, j]) plate(ink('#672819'), [[u, y, 0], [u, y, d], [u, y + h, d], [u, y + h, 0]], [0.45, 0.75, 0.94, 0.55], true);
                };
                const row = Math.floor(rr() * 3);
                for (const r of (rich ? [row, row + 1] : [row])) {
                    const y = [0.521, 1.02, 1.516, 2.053][r];
                    B(wood, a, b, y - 0.052, y, 0.006, 0.105);
                    if (medium) B(brass, a + 0.023, b - 0.023, y - 0.039, y - 0.026, 0.101, 0.112);
                    const n = Math.max(3, Math.round((b - a) * 8.4 * density));
                    let x = a + 0.015;
                    for (let j = 0; j < n; j++) {
                        const next = j + 1 === n ? b - 0.015 : a + (b - a) * (j + 1 + (rr() - 0.5) * 0.36) / n;
                        run(x, next - 0.005, y, 0.29 + rr() * 0.121, 0.044 + rr() * 0.054);
                        x = next;
                    }
                }
            }

            function timberwork(A, rr, a, b, dock) {
                const { B, T, plate } = A;
                const u = (a + b) / 2, level = 1.16 + rr() * 0.71, l = (b - a) / 2;
                const strap = ink('#4d4844', 0.055);
                if (!dock) {
                    const dir = rr() < 0.5 ? -1 : 1;
                    const sx = u + dir * (l - 0.054), sy = H - 0.91;
                    B(wood, a - 0.098, b + 0.098, H - 0.33, H - 0.17, -0.014, 0.112);
                    B(wood, sx - 0.072, sx + 0.072, sy - 0.166, sy + 0.151, -0.012, 0.115);
                    T(wood, [sx, sy, 0.049], [u - dir * 0.15, H - 0.241, 0.049], 0.104, 0.089, 5);
                    if (medium) {
                        B(strap, sx - 0.078, sx + 0.078, sy - 0.114, sy - 0.041, 0.098, 0.126);
                        for (const x of [sx - 0.04, sx + 0.04]) diamond(A, brass, x, sy - 0.078, 0.133, 0.017, 0.017);
                    }
                }
                if (rr() < (dock ? 0.57 : 0.33)) {
                    B(wood, u - 0.072, u + 0.072, level + 0.06, level + 0.38, -0.011, 0.043);
                    B(strap, u - 0.028, u + 0.028, level + 0.225, level + 0.272, 0.028, 0.153);
                    const n = medium ? 10 : 7;
                    for (let j = 0; j < (rich ? 3 : 2); j++) {
                        const color = j % 2 ? ink('#bd8c58') : rope;
                        const point = i => {
                            const t = 2 * Math.PI * i / n;
                            return [u + Math.sin(t) * (0.169 + j * 0.016), level - 0.019 * j + Math.cos(t) * (0.28 + j * 0.016), 0.065 + j * 0.034];
                        };
                        for (let i = 0; i < n; i++) T(color, point(i), point(i + 1), 0.023, 0.023, 4);
                    }
                    T(rope, [u + 0.16, level, 0.103], [u + 0.184, level - 0.5, 0.065], 0.019);
                    return;
                }
                const h = 0.178 + rr() * 0.07;
                B(wood, a, b, level - h, level, -0.009, 0.031);
                if (rich) B(wood, a + 0.035, b - 0.067, level - h - 0.137, level - h - 0.009, -0.017, 0.025);
                B(strap, a - 0.017, b + 0.02, level + 0.015, level + 0.088, -0.01, 0.042);
                const knot = ink('#5c2c14');
                const v = level - h * 0.56;
                for (const x of [a + 0.06, b - 0.06]) {
                    diamond(A, iron, x, v, 0.038, 0.021, 0.021);
                    diamond(A, brass, x, level + 0.05, 0.048, 0.021, 0.021);
                }
                plate(knot, [[u - l * 0.81, v + 0.021, 0.036], [u - 0.042, v + 0.007, 0.036], [u - 0.044, v + 0.021, 0.036]]);
                diamond(A, knot, u + 0.033, v + 0.014, 0.042, 0.053, 0.027);
            }
            function services(A, rr, a, b, freight) {
                const { B, T, plate } = A;
                const L = b - a, u = (a + b) * 0.5, orange = ink('#f79944');
                if (freight) {
                    const side = rr() < 0.5 ? -1 : 1;
                    for (const x of [u - 0.153, u + 0.153]) {
                        T(metal, [x, 0.58, 0.064], [x, H - 0.23, 0.064], 0.048);
                        for (const y of [0.62, 2.42, H - 0.28]) B(slate, x - 0.067, x + 0.067, y - 0.074, y + 0.074, -0.014, 0.121);
                    }
                    B(slate, u - 0.293, u + 0.293, 1.24, 1.53, 0.01, 0.119);
                    T(orange, [u - side * 0.17, 1.43, 0.108], [u + side * 0.25, 1.34, 0.145], 0.039);
                    if (rich) for (const x of [a + 0.085, b - 0.085]) {
                        B(slate, x - 0.071, x + 0.071, 2.33, 2.55, -0.019, 0.074);
                        B(metal, x - 0.037, x + 0.037, 2.37, 2.51, 0.059, 0.102);
                    }
                } else {
                    T(slate, [a, H - 0.36, 0.06], [b, H - 0.36, 0.06], 0.055);
                    if (medium) T(metal, [a, H - 0.239, 0.061], [b, H - 0.239, 0.061], 0.044);
                    const wire = rr() < 0.5;
                    for (const x of [a, b]) {
                        B(slate, x - 0.043, x + 0.043, H - 0.492, H - 0.17, -0.008, 0.137);
                        B(orange, x - 0.026, x + 0.026, H - 0.39, H - 0.337, 0.127, 0.144);
                        B(slate, x - 0.037, x + 0.037, 0.874, 1.016, 0.006, 0.119);
                    }
                    T(metal, [a, 0.946, 0.097], [b, 0.946, 0.097], 0.033);
                    B(slate, a, b, 0.691, 0.814, -0.01, 0.033);
                    if (medium) B(cyan, a + 0.062, a + L * 0.48, 0.752, 0.776, 0.028, 0.041);
                    if (wire) {
                        cable(A, ink('#414768'), a, b, H - 0.46, 0.066, L * 0.17, 0.021, 6);
                        if (rich) cable(A, orange, a, b, H - 0.446, 0.102, L * 0.124, 0.014, 6);
                    } else {
                        const w = Math.min(0.34, L * 0.367);
                        B(slate, u - w, u + w, 1.36, 1.802, -0.009, 0.029);
                        for (let j = 0; j < 4; j++) {
                            const y = 1.409 + j * 0.082;
                            plate(metal, [[u - w + 0.048, y, 0.059], [u + w - 0.048, y, 0.059],
                                [u + w - 0.048, y + 0.041, 0.027], [u - w + 0.048, y + 0.041, 0.027]], [0.52, 0.52, 1.35, 1.35]);
                        }
                        B(cyan, u - w + 0.043, u - w + 0.127, 1.745, 1.766, 0.025, 0.037);
                    }
                }
            }

            function stonework(A, rr, kind, a, b) {
                const { B, T, plate } = A;
                const u = (a + b) * 0.5, w = Math.min(0.38, (b - a) / 2.6);
                if (kind === 'relic') {
                    const inlay = ink('#8cdcd0', 0.24), rose = ink('#ff9ed7', 0.42);
                    const y = 1.6 + rr() * 0.6;
                    B(stone, u - w, u + w, y - 0.79, y + 0.78, -0.035, 0.062);
                    diamond(A, ink('#443252'), u, y, 0.068, w * 0.78, 0.44);
                    diamond(A, rr() < 0.65 ? cyan : rose, u, y, 0.077, w * 0.33, 0.252);
                    for (const side of [-1, 1]) {
                        const p = [u + side * w * 0.91, y, 0.063];
                        for (const sign of [-1, 1]) T(inlay, p, [u, y + sign * 0.53, 0.063], 0.017, 0.017, 4);
                    }
                } else if (kind === 'gilt') {
                    B(wood, a, b, H - 0.238, H - 0.137, -0.01, 0.075);
                    B(brass, a + 0.035, b - 0.035, H - 0.249, H - 0.214, 0.063, 0.09);
                    const center = H - 0.352;
                    for (const side of [-1, 1]) {
                        const x = u + side * 0.132;
                        T(brass, [u, center, 0.037], [x + side * 0.225, center + 0.142, 0.037], 0.024, 0.009);
                        diamond(A, brass, x, center + 0.025, 0.043, 0.048, 0.078);
                    }
                    diamond(A, brass, u, center, 0.055, 0.076, 0.132);
                    diamond(A, ink('#a5285e'), u, center, 0.06, 0.036, 0.068);
                } else if (kind === 'heraldry' && rr() < 0.52) {
                    const top = H - 0.34, h = 1.1 + 0.48 * rr();
                    const cloth = ink(['#9c2757', '#334885', '#663879'][Math.floor(rr() * 3)], 0.16);
                    T(brass, [u - w - 0.104, top, 0.068], [u + w + 0.104, top, 0.068], 0.022);
                    for (const side of [-1, 1]) {
                        const x = u + side * (w + 0.061);
                        B(iron, x - 0.025, x + 0.025, top - 0.057, top + 0.054, -0.012, 0.094);
                    }
                    const fold = (t, v) => [u + t * w, top - v, 0.074 + (0.021 + 0.024 * v) * Math.cos(t * 2 * Math.PI)];
                    for (let i = -4; i < 4; i++) {
                        const l = i / 4, r = l + 0.25, left = h - Math.abs(l) * 0.264, right = h - Math.abs(r) * 0.264;
                        const c = [1, 0.81, 0.47, 0.74][(i + 4) % 4], d = [0.81, 0.47, 0.74, 1][(i + 4) % 4];
                        plate(cloth, [fold(l, 0), fold(l, left), fold(r, right), fold(r, 0)], [c, c * 0.89, d, d]);
                        plate(brass, [fold(l, left), fold(l, left + 0.043), fold(r, right + 0.043), fold(r, right)]);
                    }
                    const y = top - h * 0.44;
                    diamond(A, brass, u, y, 0.119, w * 0.52, 0.071);
                    diamond(A, brass, u, y, 0.125, 0.069, 0.23);
                    diamond(A, ash, u, y, 0.131, 0.044, 0.068);
                } else {
                    fracture(A, rr, u, 1.25 + rr() * (H - 1.66));
                    if (kind === 'masonry') {
                        const y = H - 0.646;
                        const N = Math.ceil((b - a) / 0.61);
                        for (let i = 0; i < N; i++) {
                            const x = a + (b - a) * i / N;
                            B(stone, x, x + (b - a) / N - 0.016, y, y + 0.173, -0.014, 0.09 + 0.035 * rr());
                            if (medium && rr() < 0.51) for (let j = 0; j < 3; j++) {
                                const mx = x + 0.113 + 0.086 * j + 0.008 * rr();
                                T(ink(j % 2 ? '#677344' : '#8d983f', 0.038), [mx, y + 0.014, 0.088], [mx + 0.014, y - 0.084 - 0.269 * rr(), 0.069], 0.035, 0.002, 5);
                            }
                        }
                    }
                }
            }

            const kind = kit.wall.detail;
            function dress(A, outer) {
                const { span, W, x, z, tx, tz } = A, rr = variation(A);
                if (span < 1.55 || rr() > density * (outer ? 0.68 : 1)) return;
                if (kind === 'fronds' || kind === 'ivy' || kind === 'rose') {
                    foliage(A, rr, kind, false);
                    return;
                }
                if (kind === 'grotto' || kind === 'ore' || kind === 'geode') {
                    minerals(A, rr, kind);
                    return;
                }
                const ribs = kit.ribs;
                const gap = 0.162 + (ribs ? ribs.w / 2 : 0);
                const left = ribs && ribs.at === 'ends' ? ribs.w + 0.076 : 0.152;
                const intervals = [];
                let start = left;
                if (ribs && ribs.every) {
                    const e = ribs.every, first = Math.min(tx * x + tz * z, tx * x + tz * z + span);
                    for (let p = Math.ceil((first + 0.35) / e) * e; p <= first + span - 0.35; p += e) {
                        if (p - first - gap - start > 0.58) intervals.push([start, p - first - gap]);
                        start = p - first + gap;
                    }
                }
                if (span - left - start > 0.58) intervals.push([start, span - left]);
                if (!intervals.length) return;
                const pick = Math.floor(rr() * intervals.length);
                for (let i = 0; i < intervals.length; i++) {
                    if (i !== pick && !(kind === 'conduit' && rich)) continue;
                    const [a, b] = intervals[i];
                    if (kind === 'stacks') books(A, rr, a, b);
                    else if (kind === 'quay' || kind === 'timber') timberwork(A, rr, a, b, kind === 'quay');
                    else if (kind === 'freight' || kind === 'conduit') services(A, rr, a, b, kind === 'freight');
                    else stonework(A, rr, kind, a, b);
                }
            }
            if (kind) {
                for (const [k, sh] of shapes) {
                    const c = cells.get(k);
                    if (c.kind === 'niche' || c.kind === 'deadend' || c.kind === 'treasure' || ownWall(k)) continue;
                    for (const f of sh.faces) {
                        if (overlookOf(k, f) || mountFaces.has(f) || faceKind.has(f) || setFrames.some(s => s.face === f)) continue;
                        const A = bay(f, k), spot = A.W(A.span / 2, 0);
                        if (A.span < 1.55 || ![0.15, 0.5, 0.85].every(t => { const v = A.W(t * A.span, 0); return keepsClear(v[0], v[2]); })) continue;
                        if (lamps.some(l => l.wall && Math.hypot(l.wall.wx - spot[0], l.wall.wz - spot[2]) < A.span / 2 + 0.12)) continue;
                        dress(A, false);
                    }
                }
                if (!HB) dressOuterWall = (f, k) => {
                    if (builtCells.has(k)) return;
                    const [ax, az, bx, bz, nx, nz] = f;
                    dress(bay((bx - ax) * nz - (bz - az) * nx < 0 ? [bx, bz, ax, az, nx, nz] : f, k), true);
                };
            }
        }

        // --- overlooks: a coping along a low wall, a frame round a window; the ground out there ----------------------
        let outsideDrawn = null;        // the outside ground's material id, once drawn
        {
            const cm = stoneM(), fm = mat(kit.wood || (kit.trim && kit.trim.mat) || kit.stone || null, contrast ? '#ffffff' : '#5a4632');
            // The harbour: where a quay wall ends against a shed's wall, a tall post hides the join; where two quay walls
            // turn a corner, a short one (a bollard); where the quay wall runs straight on, none.
            const facesAt = new Map();
            // (a berth's own faces are not built at the harbour: where the quay wall ends at a berth's mouth, a bollard)
            if (GR) for (const [k, sh] of shapes) if (!cells.get(k).berth) for (const f of sh.faces) for (const q of [[f[0], f[1]], [f[2], f[3]]]) { const pk = ptKey(q[0], q[1]); if (!facesAt.has(pk)) facesAt.set(pk, []); facesAt.get(pk).push(f); }
            const postAt = (px, pz, f) => {
                const others = (facesAt.get(ptKey(px, pz)) || []).filter(g => g !== f);
                if (others.some(g => !lowFaces.has(g))) return 'tall';
                if (others.length === 1 && others[0][4] === f[4] && others[0][5] === f[5]) return null;
                return 'short';
            };
            const railPosts = new Map();        // a low wall's posts, one at each point: { xs, zs, pf, top, ck }
            for (const o of placedOverlooks) {
                const [ax, az, bx, bz, nx, nz] = o.face, ck = o.x + ',' + o.y;
                const out = 0.24 + rough;              // the wall's thickness out from its face
                if (o.kind === 'rail') {
                    if (styledRails) continue;
                    const oh = o.h || OV.h;
                    // (a post a little wider than the kerb is deep, and a little prouder than it of the wall: the end of a kerb
                    // round the corner, or on in line, then stops inside it, not flush with its side or its face)
                    const tx = (bx - ax) / Math.hypot(bx - ax, bz - az), tz = (bz - az) / Math.hypot(bx - ax, bz - az), pw = Math.max(0.2, (kit.trim && !rough ? kit.trim.d || 0 : 0) + 0.03), pin = Math.max(0.12, (kit.trim ? kit.trim.d || 0 : 0) + 0.015);
                    const pf = cells.get(ck) && cells.get(ck).berth ? Math.min(wallFoot, berthY - 0.03) : wallFoot;
                    // (round a berth the posts are short bollards: a tall post at each corner of a little basin was a fence)
                    const ptall = cells.get(ck) && cells.get(ck).berth ? y0 + oh + 0.25 : y0 + H + 0.08;
                    const kinds = [[ax, az], [bx, bz]].map(([px, pz]) => (o.byGround ? postAt(px, pz, o.face) : 'tall'));
                    // the coping: on into the post at each end that has one; where the wall runs straight on with no post,
                    // only to the end (run on past it, it lapped the next one's and their tops were one, in stripes)
                    const ea = kinds[0] ? 0.04 : 0, eb = kinds[1] ? 0.04 : 0;
                    const cx = [ax - tx * ea + nx * 0.04, bx + tx * eb + nx * 0.04, ax - tx * ea - nx * (out + 0.04), bx + tx * eb - nx * (out + 0.04)];
                    const cz = [az - tz * ea + nz * 0.04, bz + tz * eb + nz * 0.04, az - tz * ea - nz * (out + 0.04), bz + tz * eb - nz * (out + 0.04)];
                    // (along x a hair higher: where two walls' copings lap at a corner, level, their tops showed through each other)
                    box(cm, Math.min(...cx), y0 + oh, Math.min(...cz), Math.max(...cx), y0 + oh + 0.1 + (Math.abs(tx) > Math.abs(tz) ? 0.004 : 0), Math.max(...cz), 1, ck, { bottom: true });
                    [[ax, az], [bx, bz]].forEach(([px, pz], i) => {
                        const kind = kinds[i];
                        if (!kind) return;
                        const ptop = kind === 'tall' ? ptall : y0 + oh + 0.25;
                        const xs = [px - tx * pw + nx * pin, px + tx * pw + nx * pin, px - tx * pw - nx * out, px + tx * pw - nx * out];
                        const zs = [pz - tz * pw + nz * pin, pz + tz * pw + nz * pin, pz - tz * pw - nz * out, pz + tz * pw - nz * out];
                        // (one post where two walls meet, round both their ends: one each, the two were in the same place
                        // and their faces were one, in stripes)
                        const pk = ptKey(px, pz), q = railPosts.get(pk);
                        if (q) { q.xs.push(...xs); q.zs.push(...zs); q.pf = Math.min(q.pf, pf); q.top = Math.max(q.top, ptop); }
                        else railPosts.set(pk, { xs: xs, zs: zs, pf: pf, top: ptop, ck: ck });
                    });
                } else {
                    const fw = 0.1;
                    // sill and head (a little proud of the wall's face: flush with it, the wall they lap showed through)
                    const pr = 0.015, sx = [ax + nx * pr, bx + nx * pr, ax - nx * out], sz = [az + nz * pr, bz + nz * pr, az - nz * out];
                    box(fm, Math.min(...sx), y0 + OV.sill - 0.06, Math.min(...sz), Math.max(...sx), y0 + OV.sill + 0.04, Math.max(...sz), 1, ck, { bottom: true });
                    box(fm, Math.min(...sx), y0 + OV.top - 0.04, Math.min(...sz), Math.max(...sx), y0 + OV.top + 0.06, Math.max(...sz), 1, ck, { bottom: true });
                    // the jambs at both ends, and a mullion (or bars)
                    const tx = (bx - ax) / Math.hypot(bx - ax, bz - az), tz = (bz - az) / Math.hypot(bx - ax, bz - az);
                    const posts = OV.bars ? [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map(t => [t, 0.03]) : [[0, fw], [0.5, fw * 0.6], [1, fw]];
                    for (const [t, w] of posts) {
                        const px = ax + (bx - ax) * t - tx * (t === 1 ? w : t === 0 ? 0 : w / 2), pz = az + (bz - az) * t - tz * (t === 1 ? w : t === 0 ? 0 : w / 2);
                        const qx = px + tx * w, qz = pz + tz * w;
                        box(OV.bars ? mat(null, contrast ? '#ffffff' : '#2a2a2a') : fm, Math.min(px, qx, px - nx * out), y0 + OV.sill, Math.min(pz, qz, pz - nz * out), Math.max(px, qx, px - nx * out), y0 + OV.top, Math.max(pz, qz, pz - nz * out), 1, ck);
                    }
                }
            }
            // (two posts close enough to stand in each other, at two walls' ends a little apart: the lower a hair inside the
            // other, 5 mm in all round; as they were, their faces were one, in stripes)
            const PL = [...railPosts.values()].map(q => ({ q: q, b: [Math.min(...q.xs), Math.min(...q.zs), Math.max(...q.xs), Math.max(...q.zs)], e: 0 }));
            PL.forEach((A, i) => PL.forEach((B, j) => { if (i !== j && A.b[0] < B.b[2] && B.b[0] < A.b[2] && A.b[1] < B.b[3] && B.b[1] < A.b[3] && (A.q.top < B.q.top || (A.q.top === B.q.top && i > j))) A.e = 0.005; }));
            for (const { q, b, e } of PL) box(cm, b[0] + e, q.pf, b[1] + e, b[2] - e, q.top - e, b[3] - e, 1, q.ck, { bottom: false });
            const O = kit.outside || null;
            if (O && O.ground && (placedOverlooks.length || exitStyle === 'open' || startOpen || openOut || (look.outdoor && (startOpenBuilt || exitOpen)))) {
                outsideDrawn = O.ground;
                const gm = mat(O.ground, PLAIN.floor, 'outside'), W = lv.width * CELL, Hh = lv.height * CELL, M = 90, T = O.tile || 3, gy = y0 + (O.y == null ? -0.04 : O.y);
                // Seen through windows the grounds are in daylight (not the room's dim air): no fog, their own light.
                if (!look.outdoor) gm.m.fog = false;
                const k = O.k || 0.8, col = look.outdoor ? litOr(W / 2, gy, Hh / 2, 0, 1, 0, '-', 1) : (contrast ? LIT1 : [k, k, k]);
                const blend = !contrast && O.blend && api.tex(O.blend.mat) && O.blend;
                const horizon = air && !look.outdoor && air.horizon && hex(air.horizon);
                const mist = horizon && mat(null, '#ffffff', 'vistaMist');
                if (mist) {
                    mist.b.rgba = true;
                    Object.assign(mist.m, { fog: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
                }
                const film = blend && mat(blend.mat, PLAIN.floor, 'groundBlend');
                if (film) {
                    film.b.rgba = true;
                    Object.assign(film.m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, fog: gm.m.fog });
                }
                function patch(r, y, tile, c) {
                    const step = horizon ? 5 : richness > .8 ? 3 : 4;
                    const axis = (a, b, size) => {
                        const v = [a];
                        for (let t = Math.ceil(a / step) * step; t < b; t += step)
                            if (t > a && (t >= -12 && t <= size + 12 || t % 8 === 0)) v.push(t);
                        v.push(b);
                        return v;
                    };
                    const xs = axis(r[0], r[2], W), zs = axis(r[1], r[3], Hh), n = xs.length;
                    for (let j = 0; j < zs.length; j++) for (let i = 0; i < n; i++) {
                        const x = xs[i], z = zs[j], u = x + fieldX, v = z + fieldZ, q = blend && blend.scale || .23;
                        const a = noise(u * q, v * q), b = noise(u * .61 + 37, v * .61);
                        const near = cells.has(key(Math.floor(x / CELL), Math.floor(z / CELL)));
                        const k = (.65 + .44 * b + .23 * a) * (near ? .67 : 1) * (1 + 3 * (air && air.bounce || 0));
                        const water = O.water || O.waterTint;
                        const rgb = water ? [c[0] * k * .44, c[1] * k * .79, c[2] * k * 1.04]
                            : horizon ? [.12 * k, .16 * k, .34 * k] : [c[0] * k, c[1] * k, c[2] * k];
                        function vertex(B, h, U, V, color, opacity) {
                            const p = B.vert(x, y + h, z, U, V, color);
                            if (opacity != null) B.c.push(opacity);
                            if (i && j) { B.tri(p - n - 1, p - 1, p - n); B.tri(p - n, p - 1, p); }
                        }
                        vertex(gm.b, 0, u / tile, -v / tile, rgb);
                        if (film) {
                            const T = blend.tile || 4;
                            vertex(film.b, .001, (.8 * u + .6 * v) / T, (.6 * u - .8 * v) / T, rgb, (blend.amount || .72) * sstep(.22, .78, .74 * a + .26 * b));
                        }
                        if (mist) {
                            let d2 = Infinity;
                            for (const o of placedOverlooks) d2 = Math.min(d2, (x - o.x * CELL - 2) ** 2 + (z - o.y * CELL - 2) ** 2);
                            vertex(mist.b, .003, 0, 0, horizon, sstep(5, water ? 72 : 35, Math.sqrt(d2)) ** .8);
                        }
                    }
                }
                const quad = (m, r, y, tile, c) => {
                    if ((film || mist) && m === gm) { patch(r, y, tile, c); return; }
                    const q = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]].map(p => m.b.vert(p[0], y, p[1], p[0] / tile, -p[1] / tile, c));
                    m.b.tri(q[0], q[3], q[1]); m.b.tri(q[1], q[3], q[2]);
                };
                if (!island && O.y != null && O.y > 0.3) {
                    // Below ground (the dungeon: its grass level with its barred windows): the grass lies out past its
                    // walls only, in runs of squares along x, never over its passages (both mazes') or the stairs up
                    // out of it. Seen from under it, it is not there; but climbing the stairs, or coming down at the
                    // start, the view is above it, and it was laid over the floor like a lawn.
                    const skip = new Set(), mS = Math.ceil(M / CELL);
                    for (const [at, d] of [[lv.start, stD], [lv.exit, exD]]) for (let t = 1; t <= 3; t++) for (let s = -1; s <= 1; s++) skip.add(key(at.x + DX[d] * t - DY[d] * s, at.y + DY[d] * t + DX[d] * s));
                    for (let y = -mS; y < lv.height + mS; y++) {
                        let run = null;
                        for (let x = -mS; x <= lv.width + mS; x++) {
                            const on = x < lv.width + mS && !cells.has(key(x, y)) && !skip.has(key(x, y));
                            if (on && run === null) run = x;
                            else if (!on && run !== null) { quad(gm, [run * CELL, y * CELL, x * CELL, (y + 1) * CELL], gy, T, col); run = null; }
                        }
                    }
                } else if (!island) quad(gm, [-M, -M, W + M, Hh + M], gy, T, col);
                else {
                    // Jungle Island: the land in runs of cells along x, its shore all round, the sea out into the haze
                    const L = island.land, xy = k => k.split(',').map(Number), sea = island.seaY;
                    let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9;
                    for (const k of L) { const p = xy(k); bx0 = Math.min(bx0, p[0]); bx1 = Math.max(bx1, p[0]); bz0 = Math.min(bz0, p[1]); bz1 = Math.max(bz1, p[1]); }
                    // (the margin round the island's scenes where it meets the sea is the top of the beach: sand, not a
                    // square of jungle floor out on the sand)
                    const topM = island.cliffs ? null : mat(tid + '/floor-sand', PLAIN.floor, 'outside');
                    const topOfBeach = (x, y) => !!topM && !ground.has(key(x, y)) && !island.solid.has(key(x, y)) &&
                        [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].some(q => !L.has(key(x + q[0], y + q[1])));
                    for (let y = bz0; y <= bz1; y++) {
                        let run = null;
                        for (let x = bx0; x <= bx1 + 1; x++) {
                            const land = L.has(key(x, y)), sandy = land && topOfBeach(x, y), on = land && !sandy;
                            if (sandy) quad(topM, [x * CELL, y * CELL, (x + 1) * CELL, (y + 1) * CELL], gy, 3, col);
                            if (on && run === null) run = x;
                            else if (!on && run !== null) { quad(gm, [run * CELL, y * CELL, x * CELL, (y + 1) * CELL], gy, T, col); run = null; }
                        }
                    }
                    if (!island.cliffs) {
                        // the beach: sand down from the land's edge into the sea, over every cell of sea near the land
                        const sm = mat(tid + '/floor-sand', PLAIN.floor, 'outside'), shore = new Set(), N = 4;
                        for (const k of L) { const p = xy(k); for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) { const k2 = key(p[0] + dx, p[1] + dz); if (!L.has(k2)) shore.add(k2); } }
                        for (const k of shore) {
                            const p = xy(k), ids = [];
                            for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
                                const x = p[0] * CELL + i * CELL / N, z = p[1] * CELL + j * CELL / N;
                                ids.push(sm.b.vert(x, island.sandY(x, z), z, x / 3, -z / 3, col));
                            }
                            for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
                                const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, e = c + 1;
                                sm.b.tri(ids[a], ids[c], ids[b]); sm.b.tri(ids[b], ids[c], ids[e]);
                            }
                        }
                    } else {
                        // the cliffs: rock straight down from the land's edge to the sea, boulders here and there at their foot
                        const rm = mat('pirate/mat-searock', PLAIN.wall, 'outside');
                        for (const k of L) {
                            const p = xy(k), cx = p[0] * CELL + 2, cz = p[1] * CELL + 2;
                            for (let d = 0; d < 4; d++) {
                                if (L.has(key(p[0] + DX[d], p[1] + DY[d]))) continue;
                                const mx = cx + DX[d] * 2, mz = cz + DY[d] * 2, ax = mx - DY[d] * 2, az = mz + DX[d] * 2, bx = mx + DY[d] * 2, bz = mz - DX[d] * 2;
                                piece(rm, [[ax, gy, az], [bx, gy, bz], [bx, sea - 0.6, bz], [ax, sea - 0.6, az]], '-', 3, DX[d] ? 'z' : 'x', [cx, (gy + sea) / 2, cz]);
                                const R = seeded(Math.imul(p[0] + 1013, 73856093) ^ Math.imul(p[1] + 2027, 19349663) ^ (d * 977));
                                if (R() < 0.55) { const t = R() * 3.2 - 1.6; sphere(rm, mx - DY[d] * t + DX[d] * (0.5 + R() * 0.6), sea - 0.15, mz + DX[d] * t + DY[d] * (0.5 + R() * 0.6), 0.5 + R() * 0.6, '-', 1, 0.6); }
                            }
                        }
                    }
                    // the sea, the same all round (it lies under the land and shows round it), darker out from the shore
                    const wm = mat(tid + '/floor-shallows', PLAIN.floor, 'outside'), S = 12;
                    const nx = Math.ceil((W + 2 * M) / S), nz = Math.ceil((Hh + 2 * M) / S), ids = [];
                    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
                        const x = -M + i * S, z = -M + j * S, f = Math.max(0.72, 1 - Math.min(island.dist(x, z), 20) * 0.014);
                        ids.push(wm.b.vert(x, sea, z, x / 4, -z / 4, contrast ? col : [col[0] * f, col[1] * f, col[2] * f]));
                    }
                    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
                        const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, e = c + 1;
                        wm.b.tri(ids[a], ids[c], ids[b]); wm.b.tri(ids[b], ids[c], ids[e]);
                    }
                }
            }
        }

        /**
         * A flat piece (3+ points, convex), both sides drawn and lit: the outer side (up, or away from `ctr`) fully,
         * the inner side dimmer; u/v along `ua` (x or z) and up at `tile` metres.
         */
        function piece(m, P, ck, tile, ua, ctr) {
            const a = P[0], b = P[1], c = P[2];
            let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
            let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
            let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
            const nl = Math.hypot(nx, ny, nz) || 1;
            nx /= nl; ny /= nl; nz /= nl;
            const uv = p => (tile ? [(ua === 'z' ? p[2] : p[0]) / tile, (p[1] - y0) / tile] : [0, 0]);
            // (P's winding faces +n; flip: the outer side is -n)
            const flip = ctr ? nx * (a[0] - ctr[0]) + nz * (a[2] - ctr[1]) < 0 : ny < 0;
            const s = flip ? -1 : 1;
            const A = P.map(p => { const t = uv(p); return m.b.vert(p[0], p[1], p[2], t[0], t[1], litOr(p[0], p[1], p[2], nx * s, ny * s, nz * s, ck, 1)); });
            // (a material drawn double-sided shows the one set from both sides)
            const B = m.m.side === THREE.DoubleSide ? null : P.map(p => { const t = uv(p); return m.b.vert(p[0], p[1], p[2], t[0], t[1], litOr(p[0], p[1], p[2], -nx * s, -ny * s, -nz * s, ck, 0.8)); });
            for (let i = 1; i + 1 < P.length; i++) {
                if (!flip) { m.b.tri(A[0], A[i], A[i + 1]); if (B) m.b.tri(B[0], B[i + 1], B[i]); }
                else { m.b.tri(A[0], A[i + 1], A[i]); if (B) m.b.tri(B[0], B[i], B[i + 1]); }
            }
        }
        // --- the harbour's sheds: warehouses with roofs, standing in the water (the paths' walls are their fronts) ---
        // (elsewhere, kit.grounds: blocks of hedge, jungle, stacked containers or rock, flat on top: grounds.top, and
        // grounds.canopy bushes along a jungle's top)
        const sheds = [];               // { x, y, rect: [x0, z0, x1, z1], axis, walls } (tests: every shed is closed and roofed)
        const facades = [];             // the harbour: the sheds' outside walls { f, a, b, posts, corners, windows } (tests)
        if (GR) {
            const isShed = k => !!ground && ground.get(k) === MASS;
            const rects = new Map();
            for (const [k, v] of ground) {
                if (v !== MASS) continue;
                const [sx, sy] = k.split(',').map(Number);
                const r = [sx * CELL, sy * CELL, sx * CELL + CELL, sy * CELL + CELL];
                // (it reaches the wall of the path beside it, which stands that path's `c` into its own cell)
                for (let s = 0; s < 4; s++) {
                    const n = cells.get(key(sx + DX[s], sy + DY[s]));
                    if (!n) continue;
                    if (s === 0) r[1] -= n.c; else if (s === 1) r[2] += n.c; else if (s === 2) r[3] += n.c; else r[0] -= n.c;
                }
                rects.set(k, r);
            }
            const roofM = mat(null, contrast ? '#ffffff' : (GR.roof || '#7c4a38'));
            const ridgeM = mat(GR.ridge || null, contrast ? '#ffffff' : '#4a3020');
            const topM = HB ? null : mat(GR.top || kit.wall.mat, PLAIN.wall), canopyM = GR.canopy ? mat(GR.canopy.mat || kit.wall.mat, PLAIN.wall) : null;
            const tm = kit.trim ? mat(kit.trim.mat, PLAIN.trim) : null;
            const rbm = kit.ribs ? mat(kit.ribs.mat, PLAIN.trim) : null;
            const shutM = mat(null, contrast ? '#ffffff' : '#4a5a52'), darkM = mat(null, '#1e1812');
            // A stretch of shed wall that backs only onto the solid between a path's tall walls (the corner of a square
            // next to it) is never seen: left out, or its end would stand loose in there. Where a low quay wall is near,
            // that corner is open to the eye, and the wall stays.
            const lowNear = new Map();
            for (const [f, o] of lowFaces) { const kk = key(o.x, o.y); if (!lowNear.has(kk)) lowNear.set(kk, []); lowNear.get(kk).push(f); }
            const hiddenAt = (px, pz) => {
                const kk = key(Math.floor(px / CELL), Math.floor(pz / CELL));
                if (!cells.has(kk) || shapes.get(kk).rects.some(q => px > q[0] && px < q[2] && pz > q[1] && pz < q[3])) return false;
                return !(lowNear.get(kk) || []).some(f => distToFaces([f], px, pz) < 1.2);
            };
            for (const [k, r] of rects) {
                const [sx, sy] = k.split(',').map(Number);
                const walls = [];
                // Its outside walls: every side with no path along it, less what a shed next door covers (one beside it,
                // or one across a corner: two sheds that both reach into a path's wall overlap there, and a wall end
                // left inside the other shed is a loose end).
                for (let s = 0; s < 4; s++) {
                    if (cells.has(key(sx + DX[s], sy + DY[s]))) continue;
                    const alongX = s === 0 || s === 2, line = s === 0 ? r[1] : s === 1 ? r[2] : s === 2 ? r[3] : r[0];
                    const out = line + (s === 0 || s === 3 ? -0.01 : 0.01);      // just outside this wall
                    let spans = [[alongX ? r[0] : r[1], alongX ? r[2] : r[3]]];
                    for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
                        const nb = (ox || oy) && rects.get(key(sx + ox, sy + oy));
                        if (!nb || out <= (alongX ? nb[1] : nb[0]) || out >= (alongX ? nb[3] : nb[2])) continue;
                        const lo = alongX ? nb[0] : nb[1], hi = alongX ? nb[2] : nb[3];
                        spans = spans.flatMap(([a, b]) => [[a, Math.min(b, lo)], [Math.max(a, hi), b]]).filter(([a, b]) => b - a > 0.01);
                    }
                    // (cut at the cell lines, each piece kept unless it is hidden, the kept pieces joined up again)
                    spans = spans.flatMap(([a, b]) => {
                        const cuts = [a];
                        for (let p = Math.floor(a / CELL + 1) * CELL; p < b - 0.01; p += CELL) if (p > a + 0.01) cuts.push(p);
                        cuts.push(b);
                        const kept = [];
                        for (let i = 1; i < cuts.length; i++) {
                            const m = (cuts[i - 1] + cuts[i]) / 2;
                            if (hiddenAt(alongX ? m : out, alongX ? out : m)) continue;
                            if (kept.length && Math.abs(kept[kept.length - 1][1] - cuts[i - 1]) < 1e-9) kept[kept.length - 1][1] = cuts[i];
                            else kept.push([cuts[i - 1], cuts[i]]);
                        }
                        return kept;
                    });
                    for (const [a, b] of spans) {
                        // n: out of the shed (the side the wall is seen from)
                        const f = alongX ? [a, line, b, line, 0, s === 0 ? -1 : 1] : [line, a, line, b, s === 3 ? -1 : 1, 0];
                        wallFrom(f, k, wallM, wallFoot, y0 + H, wt, false);    // (rows matching the maze walls they meet)
                        if (dressOuterWall) dressOuterWall(f, k);
                        if (tm && !rough) kerbs.push([f, wallFoot, k, true]);
                        // (the harbour's posts and windows go up once every shed's walls are known: see facades below)
                        if (HB) facades.push({ f: f, k: k, a: a, b: b, alongX: alongX, line: line });
                        else if (rbm) for (let p = Math.ceil((a + 0.35) / kit.ribs.every) * kit.ribs.every; p <= b - 0.35; p += kit.ribs.every) rib(rbm, f, p, kit.ribs.w / 2, kit.ribs.d, wallFoot, y0 + H, kit.ribs.tile || 1, k);
                        walls.push(f);
                    }
                }
                // Where it reaches into a path's wall and the corner beyond that path is open water, its end there is
                // closed, from the end of the path's wall out to its own corner (else you see in past the path's wall).
                // (and where that corner is another path's, with a low wall there to look in over: a fork's square stands
                // 25 cm further out than the lane beside it, and that much of the block's side was open)
                for (let s = 0; s < 4; s++) {
                    const n = cells.get(key(sx + DX[s], sy + DY[s]));
                    if (!n) continue;
                    const alongX = s === 0 || s === 2, line = s === 0 ? r[1] : s === 1 ? r[2] : s === 2 ? r[3] : r[0];
                    for (const t of [(s + 1) % 4, (s + 3) % 4]) {
                        const dk = key(sx + DX[s] + DX[t], sy + DY[s] + DY[t]);
                        if (isShed(dk)) continue;
                        const wl = t === 0 ? n.y * CELL + n.c : t === 1 ? n.x * CELL + CELL - n.c : t === 2 ? n.y * CELL + CELL - n.c : n.x * CELL + n.c;
                        const edge = t === 0 ? r[1] : t === 1 ? r[2] : t === 2 ? r[3] : r[0];
                        const a = Math.min(wl, edge), b = Math.max(wl, edge);
                        if (b - a < 0.01) continue;
                        // (beside another path: only where one of its walls at this corner is low, only what neither path has a
                        // wall along already, and only where it shows; between tall walls it would stand out into the square)
                        let left = [[a, b]];
                        if (cells.has(dk)) {
                            const by = shapes.get(key(n.x, n.y)).faces.concat(shapes.get(dk).faces), at = alongX ? [edge, line] : [line, edge];
                            if (!by.some(w => isLow.get(w) && [0, 2].some(i => Math.abs(w[i] - at[0]) < 0.85 && Math.abs(w[i + 1] - at[1]) < 0.85))) continue;
                            const out = line + (s === 0 || s === 3 ? -0.01 : 0.01);
                            for (const w of by) {
                                if (alongX ? Math.abs(w[1] - line) > 0.01 || Math.abs(w[3] - line) > 0.01 : Math.abs(w[0] - line) > 0.01 || Math.abs(w[2] - line) > 0.01) continue;
                                const lo = alongX ? Math.min(w[0], w[2]) : Math.min(w[1], w[3]), hi = alongX ? Math.max(w[0], w[2]) : Math.max(w[1], w[3]);
                                left = left.flatMap(([u, v]) => [[u, Math.min(v, lo)], [Math.max(u, hi), v]]);
                            }
                            left = left.filter(([u, v]) => v - u > 0.01 && !hiddenAt(alongX ? (u + v) / 2 : out, alongX ? out : (u + v) / 2));
                        }
                        for (const [u, v] of left) {
                            const f = alongX ? [u, line, v, line, 0, s === 0 ? -1 : 1] : [line, u, line, v, s === 3 ? -1 : 1, 0];
                            wallFrom(f, cells.has(dk) ? dk : k, wallM, wallFoot, y0 + H, wt, false);    // (lit by the lamps of the path it faces)
                            // (beside another path its foot is left plain: the kerbs round it already reach over it)
                            if (dressOuterWall && !cells.has(dk)) dressOuterWall(f, k);
                            if (tm && !rough && !cells.has(dk)) kerbs.push([f, wallFoot, k, true]);
                            walls.push(f);
                        }
                    }
                }
                // A block (kit.grounds): flat on top, level with the walls, and (a jungle) bushes along it.
                if (!HB) {
                    const ty = y0 + H + 0.004;
                    // (a building at a way in or out stands in it: its top is the building's own)
                    if (builtCells.has(k)) { sheds.push({ x: sx, y: sy, rect: r, axis: null, walls: walls, top: ty + 0.01, built: true }); continue; }
                    const q = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]].map(c2 => topM.b.vert(c2[0], ty, c2[1], c2[0] / wt, -c2[1] / wt, litOr(c2[0], ty, c2[1], 0, 1, 0, null, 1)));
                    topM.b.tri(q[0], q[2], q[1]); topM.b.tri(q[0], q[3], q[2]);
                    if (canopyM) {
                        // (round bushes along the top, a little over its edges: the jungle's edge is never a ruler line)
                        const n = GR.canopy.n || 5;
                        for (let i = 0; i < n; i++) {
                            const hx = hash2(sx * 31 + i, sy * 17 + i * 7), hz = hash2(sx * 13 + i * 5, sy * 29 + i), hr = hash2(sx + i * 11, sy * 3 + i);
                            const bx = r[0] + 0.5 + hx * (r[2] - r[0] - 1), bz = r[1] + 0.5 + hz * (r[3] - r[1] - 1), br = (GR.canopy.r || 1.1) * (0.7 + 0.6 * hr);
                            sphere(canopyM, bx, y0 + H + br * 0.15, bz, br, k, wt, 0.55, false);
                        }
                    }
                    sheds.push({ x: sx, y: sy, rect: r, axis: null, walls: walls, top: ty + 0.01 });
                    continue;
                }
                // The roof: a gable along its run of sheds (or along the path it faces), over hanging every side a little.
                const runX = isShed(key(sx - 1, sy)) || isShed(key(sx + 1, sy)), runZ = isShed(key(sx, sy - 1)) || isShed(key(sx, sy + 1));
                const pathX = cells.has(key(sx, sy - 1)) || cells.has(key(sx, sy + 1)), pathZ = cells.has(key(sx - 1, sy)) || cells.has(key(sx + 1, sy));
                const axis = runX && !runZ ? 'x' : runZ && !runX ? 'z' : pathX && !pathZ ? 'x' : pathZ && !pathX ? 'z' : (r[2] - r[0] >= r[3] - r[1] ? 'x' : 'z');
                const A0 = axis === 'x' ? r[0] : r[1], A1 = axis === 'x' ? r[2] : r[3], C0 = axis === 'x' ? r[1] : r[0], C1 = axis === 'x' ? r[3] : r[2];
                const hw = (C1 - C0) / 2, cm2 = (C0 + C1) / 2, rise = Math.min(1.4, hw * 0.5), pitch = rise / hw, o = 0.32, og = 0.14;
                const eave = y0 + H - o * pitch, top = y0 + H + rise;
                const W3 = (a, y, c) => (axis === 'x' ? [a, y, c] : [c, y, a]);
                piece(roofM, [W3(A0 - og, eave, C0 - o), W3(A1 + og, eave, C0 - o), W3(A1 + og, top, cm2), W3(A0 - og, top, cm2)], k, 0);
                piece(roofM, [W3(A0 - og, eave, C1 + o), W3(A0 - og, top, cm2), W3(A1 + og, top, cm2), W3(A1 + og, eave, C1 + o)], k, 0);
                const mid = axis === 'x' ? [(A0 + A1) / 2, cm2] : [cm2, (A0 + A1) / 2];
                for (const a of [A0, A1]) piece(wallM, [W3(a, y0 + H, C0), W3(a, y0 + H, C1), W3(a, top, cm2)], k, wt, axis === 'x' ? 'z' : 'x', mid);
                { const p = W3(A0 - og, top - 0.07, cm2 - 0.1), q = W3(A1 + og, top + 0.07, cm2 + 0.1); box(ridgeM, Math.min(p[0], q[0]), top - 0.07, Math.min(p[2], q[2]), Math.max(p[0], q[0]), top + 0.07, Math.max(p[2], q[2]), 1, k, { bottom: true }); }
                sheds.push({ x: sx, y: sy, rect: r, axis: axis, walls: walls, top: top });
            }

            // The sheds seen across the water: a timber frame that is built, not ruled on (posts once blocked the
            // windows and looked unplanned: they stood every 2 m on a grid of their own, and a 4 m wall's one post fell
            // in the middle of its window). Now: a post at each end of a wall (one post on the joint where two sheds'
            // walls meet in line, a square post round an outside corner), posts between them evenly about
            // kit.ribs.every apart, and a shuttered window centred in every bay wide enough for one, clear of its posts.
            if (HB && facades.length) {
                const pw = rbm ? kit.ribs.w / 2 : 0.11, pd = rbm ? kit.ribs.d : 0.12, every = rbm ? kit.ribs.every : 2, ptile = rbm ? kit.ribs.tile || 1 : 1;
                const postM = rbm || ridgeM, near = (u, v) => Math.abs(u - v) < 1e-3;
                const facing = F => (F.alongX ? F.f[5] : F.f[4]);
                const sameLine = (F, G) => F.alongX === G.alongX && near(F.line, G.line) && facing(F) === facing(G);
                // An outside corner at F's end `at`: a wall the other way standing on the line `at`, ending at F's line,
                // each wall facing away from the other (both are seen from the same side of the corner).
                const cornerAt = (F, at) => {
                    const fSide = near(at, F.a) ? 1 : -1;               // F's own span runs that way along F from here
                    for (const G of facades) {
                        if (G.alongX === F.alongX || !near(G.line, at)) continue;
                        const gSide = near(G.a, F.line) ? 1 : near(G.b, F.line) ? -1 : 0;
                        if (gSide && facing(G) === -fSide && facing(F) === -gSide) return G;
                    }
                    return null;
                };
                for (const F of facades) {
                    // what stands at each end: 'joint' (a wall goes on in line), 'corner', else 'end'
                    F.atA = facades.some(G => G !== F && sameLine(F, G) && near(G.b, F.a)) ? 'joint' : cornerAt(F, F.a) ? 'corner' : 'end';
                    F.atB = facades.some(G => G !== F && sameLine(F, G) && near(G.a, F.b)) ? 'joint' : cornerAt(F, F.b) ? 'corner' : 'end';
                }
                for (const F of facades) {
                    const { f, k, a, b } = F, len = b - a;
                    const P = (u, y, d) => (F.alongX ? [u, y, F.line + f[5] * d] : [F.line + f[4] * d, y, u]);
                    const bx = (m, u0, u1, ya, yb, d0, d1, tile) => {
                        const p = P(u0, ya, d0), q = P(u1, yb, d1);
                        const back = styledRails && d0 === 0 ? { back: [-f[4], -f[5]] } : null;
                        box(m, Math.min(p[0], q[0]), ya, Math.min(p[2], q[2]), Math.max(p[0], q[0]), yb, Math.max(p[2], q[2]), tile, k, back);
                    };
                    // every post's centre along this wall, in order (the bays lie between them): a joint's post stands on
                    // the joint, a corner's and a plain end's just inside the wall's end
                    const ca = F.atA === 'joint' ? a : a + pw, cb = F.atB === 'joint' ? b : b - pw;
                    const short = len < 1.2;     // a stub of wall: only the joint and corner posts it shares
                    const all = [];
                    if (!short || F.atA !== 'end') all.push(ca);
                    if (!short) { const nb = Math.max(1, Math.round((cb - ca) / every)); for (let i = 1; i < nb; i++) all.push(ca + (cb - ca) * i / nb); }
                    if (!short || F.atB !== 'end') all.push(cb);
                    F.posts = all.slice(); F.corners = []; F.windows = [];
                    // What this wall builds: the posts between, a plain end's post, and the joint post at its far end (the
                    // wall before a joint builds that one). A corner's post is the square one below, never two in one place.
                    for (const p of all) {
                        const end = p === ca ? F.atA : p === cb ? F.atB : 'mid';
                        if (end === 'corner' || (p === ca && end === 'joint')) continue;
                        bx(postM, p - pw, p + pw, wallFoot, y0 + H, 0, pd, ptile);
                    }
                    // a square post round an outside corner (the along-x wall of the two builds it)
                    for (const [end, at] of [[F.atA, a], [F.atB, b]]) {
                        if (end !== 'corner' || !F.alongX) continue;
                        const G = cornerAt(F, at), out = facing(G), inn = at === a ? 1 : -1;
                        const x0 = at + inn * 2 * pw, x1 = at + out * pd, z0 = F.line - facing(F) * 2 * pw, z1 = F.line + facing(F) * pd;
                        box(postM, Math.min(x0, x1), wallFoot, Math.min(z0, z1), Math.max(x0, x1), y0 + H, Math.max(z0, z1), ptile, k);
                        F.corners.push([at, F.line]);
                    }
                    // a shuttered window centred in every bay wide enough for one (a shutter is half the opening, so it
                    // closes it), at least 0.18 m clear of the posts either side
                    if (short) continue;
                    const yb0 = y0 + 1.5, yb1 = y0 + 2.45, o = 0.04;
                    for (let i = 0; i + 1 < all.length; i++) {
                        const m = (all[i] + all[i + 1]) / 2, clear = all[i + 1] - all[i] - 2 * pw, ww = Math.min(0.42, (clear - 0.36) / 4);
                        if (ww < 0.28) continue;
                        const lampsOn = styledRails && hash2(Math.round(m * 4 + fieldX), Math.round(F.line * 4 + fieldZ)) < .52;
                        bx(lampsOn ? glow('#ffbd70') : darkM, m - ww, m + ww, yb0, yb1, 0, o, 1);
                        if (styledRails && richness > .6) {
                            const mid = (yb0 + yb1) * .5;
                            bx(ridgeM, m - .026, m + .026, yb0 + .005, yb1 - .005, .034, .094, 1);
                            bx(ridgeM, m - ww + .01, m + ww - .01, mid - .024, mid + .024, .037, .083, 1);
                            bx(ridgeM, m - ww - .05, m + ww + .05, yb1 - .017, yb1 + .09, .022, .123, 1);
                        }
                        for (const sg of [-1, 1]) bx(shutM, m + sg * ww, m + sg * 2 * ww, yb0 - 0.03, yb1 + 0.03, 0, o + 0.03, 1);   // shutters open
                        bx(ridgeM, m - ww - 0.06, m + ww + 0.06, yb0 - 0.07, yb0, 0, 0.1, 1);                                          // sill
                        const c = P(m, (yb0 + yb1) / 2, 0);
                        F.windows.push({ m: m, half: 2 * ww, x: c[0], y: c[1], z: c[2], nx: f[4], nz: f[5] });
                    }
                }
            }
        }

        // The kerbs, the sheds' with the paths': where a shed's wall turns a corner with a path's wall (or another
        // shed's), its end is known like the paths' walls' ends, and the corner is closed by one kerb. Where it ends
        // against a path's wall instead (part way along it, where two of its pieces meet in line, carrying one on in
        // line, or at an end that is no corner: each wall's end reads it the other way round), its kerb stops there and
        // the path's kerbs go on as they were: it had run on into the path's kerb, the two fighting over which was drawn.
        if (kerbs.length) {
            const tm = mat(kit.trim.mat, PLAIN.trim), paths = kerbs.filter(q => !q[3]).map(q => q[0]);
            const junctions = new Map(), onPath = new Set(paths);
            for (const [f] of kerbs) {
                const a = ptKey(f[0], f[1]), b = ptKey(f[2], f[3]);
                for (const pk of a === b ? [a] : [a, b]) {
                    if (!junctions.has(pk)) junctions.set(pk, []);
                    junctions.get(pk).push(f);
                }
            }
            const stops = new Map();                        // a shed's face -> the ends where its kerb stops
            for (const [f, , , shed] of kerbs) if (shed) for (const q of [[f[0], f[1]], [f[2], f[3]]]) {
                const pk = ptKey(q[0], q[1]), meet = junctions.get(pk).filter(g => g !== f);
                const across = g => g[4] * f[4] + g[5] * f[5] === 0;
                const partWay = paths.some(g => across(g) && (g[0] === g[2] ? Math.abs(q[0] - g[0]) < 1e-6 && q[1] > Math.min(g[1], g[3]) + 1e-6 && q[1] < Math.max(g[1], g[3]) - 1e-6
                    : Math.abs(q[1] - g[1]) < 1e-6 && q[0] > Math.min(g[0], g[2]) + 1e-6 && q[0] < Math.max(g[0], g[2]) - 1e-6));
                const ends = meet.filter(g => onPath.has(g) && across(g));
                const through = ends.length === 2 && ends[0][4] === ends[1][4] && ends[0][5] === ends[1][5];
                const inLine = meet.some(g => onPath.has(g) && g[4] === f[4] && g[5] === f[5]);
                let noCorner = false;
                if (meet.length === 1) {
                    const g = meet[0], out = h => { const l = Math.hypot(h[2] - h[0], h[3] - h[1]) || 1, s1 = ptKey(h[0], h[1]) === pk ? 1 : -1; return [s1 * (h[0] - h[2]) / l, s1 * (h[1] - h[3]) / l]; };
                    const of = out(f), og = out(g);
                    noCorner = (of[0] * g[4] + of[1] * g[5]) * (og[0] * f[4] + og[1] * f[5]) < 0;
                }
                if (partWay || through || inLine || noCorner) { if (!stops.has(f)) stops.set(f, new Set()); stops.get(f).add(pk); continue; }
                if (!endsAt.has(pk)) endsAt.set(pk, []);
                endsAt.get(pk).push([f[4], f[5]]);
            }
            for (const [f, ya, k] of kerbs) strip(tm, f, ya, y0 + kit.trim.h, kit.trim.d, kit.trim.tile || 1, k, stops.get(f));
        }

        // --- paintings in frames (the Portrait Hall) -------------------------------------------------------------
        // The portrait halls never show the same portrait over and over: the same characters, but in different poses
        // and clothes. kit.pictures.sets are
        // sheets of paintings (data/themes/castle.js; tools/art-jobs.cjs PORTRAITS): 39 of the castle's cast in different
        // poses, clothes and shapes. Every frame (the halls', the parlours', the secret panel's, the staircase's) takes
        // one that no frame in sight of it shows (pickPainting), seeded by the place (the same every visit; api.rnd is not
        // drawn on, so nothing else in the maze moves).
        const PAINTS = [];                 // { tex, shape, w, h, uv: [u0, v0, u1, v1] } every painting of the place
        if (kit.pictures) {
            const pic = kit.pictures;
            for (const s of pic.sets || [{ tex: pic.mat, grid: [2, 2], shape: 'bust', pad: 0 }]) {
                const cols = s.grid[0], rows = s.grid[1], pad = s.pad == null ? 0.02 : s.pad, sh = PAINT_SHAPES[s.shape] || PAINT_SHAPES.bust;
                for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
                    if (s.skip && s.skip.indexOf(r * cols + c) >= 0) continue;
                    // (row 0 is the sheet's top; v counts up from its bottom)
                    PAINTS.push({ tex: s.tex, shape: s.shape, w: sh.w, h: sh.h, id: s.tex + '#' + (r * cols + c), uv: [(c + pad) / cols, 1 - (r + 1 - pad) / rows, (c + 1 - pad) / cols, 1 - (r + pad) / rows] });
                }
            }
        }
        const paintings = [];              // { i, id, x, y, z, nx, nz, w, h, k } each painting hung (spots.paintings: tests, shot.cjs)
        const paintedBy = PAINTS.map(() => []);
        const paintRnd = seeded(placeHash(lv) ^ 0x2f6b1c3d);
        const seenFrom = new Map();
        /** The cells seen from cell k: straight along every open way up to 6 cells (the fog), and one cell into every
         *  opening on the way (a side passage, a square's corners, a room through its doorway). */
        function seesCells(k) {
            let out = seenFrom.get(k);
            if (out) return out;
            out = new Set([k]);
            const c0 = cells.get(k);
            const peek = c => { for (let d = 0; d < 4; d++) if (c.open[d]) out.add(key(c.x + DX[d], c.y + DY[d])); };
            if (c0) {
                peek(c0);
                for (let d = 0; d < 4; d++) {
                    let c = c0;
                    for (let n = 0; n < 6 && c.open[d]; n++) {
                        const nk = key(c.x + DX[d], c.y + DY[d]), nc = cells.get(nk);
                        if (!nc) break;
                        out.add(nk); peek(nc); c = nc;
                    }
                }
            }
            seenFrom.set(k, out);
            return out;
        }
        /** The painting for a frame at (x, z) in cell k among those that `fits`: never one a frame in sight of it shows
         *  (either way round), none within 12 m if it can help it, then by chance (a little toward the least near). */
        function pickPainting(x, z, k, fits) {
            const vis = seesCells(k);
            let best = -1, bestS = -Infinity;
            for (let i = 0; i < PAINTS.length; i++) {
                if (fits && !fits(PAINTS[i])) continue;
                let near = 60, seen = false;
                for (const p of paintedBy[i]) {
                    near = Math.min(near, Math.hypot(p.x - x, p.z - z));
                    if (vis.has(p.k) || seesCells(p.k).has(k)) seen = true;
                }
                const s = (seen ? -1000 : 0) + Math.min(near, 12) * 10 + Math.min(near, 40) * 0.05 + paintRnd() * 1.5;
                if (s > bestS) { bestS = s; best = i; }
            }
            return best;
        }
        /** Hang painting i: its canvas flat round (x, y, z) facing (nx, nz), hw x hh half sizes (cut from the middle of the
         *  painting where the frame is another shape), lit where it hangs; noted for pickPainting. */
        function hangPainting(i, x, y, z, nx, nz, hw, hh, k) {
            const P = PAINTS[i], m = mat(P.tex, '#4a3a2a');
            let [u0, v0, u1, v1] = P.uv;
            const want = hw / hh, has = P.w / P.h;
            if (want < has * 0.999) { const d = (u1 - u0) * (1 - want / has) / 2; u0 += d; u1 -= d; }
            else if (want > has * 1.001) { const d = (v1 - v0) * (1 - has / want) / 2; v0 += d; v1 -= d; }
            const rx = nz, rz = -nx;       // (the viewer's right, facing the wall)
            const C = (s, t) => { const px = x + rx * s * hw, py = y + t * hh, pz = z + rz * s * hw; return m.b.vert(px, py, pz, s < 0 ? u0 : u1, t < 0 ? v0 : v1, litOr(px, py, pz, nx, 0, nz, k, 1)); };
            const a = C(-1, -1), b = C(1, -1), c = C(1, 1), d = C(-1, 1);
            m.b.tri(a, b, c); m.b.tri(a, c, d);
            const rec = { i: i, id: P.id, x: x, y: y, z: z, nx: nx, nz: nz, w: 2 * hw, h: 2 * hh, k: k };
            paintings.push(rec); paintedBy[i].push(rec);
        }
        if (PAINTS.length) {
            const pic = kit.pictures, frame = mat(pic.frame || null, contrast ? '#ffffff' : (pic.frameColor || '#c8a040'));
            const wallLamps = lamps.filter(l => l.wall).map(l => l.wall);
            for (const [k, sh] of shapes) {
                const c = cells.get(k);
                if (c.kind === 'niche') continue;
                for (const f of sh.faces) {
                    if (overlookOf(k, f)) continue;
                    const [ax, az, bx, bz, nx, nz] = f, len = Math.hypot(bx - ax, bz - az);
                    if (len < 1.6) continue;
                    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
                    if (wallLamps.some(w => Math.hypot(w.wx - mx, w.wz - mz) < 1.1)) continue;
                    if (!keepsClear(mx, mz)) continue;
                    if (rnd() > (pic.chance || 0.6)) continue;
                    rnd();                 // (was the old sheet's quarter: still drawn, so the rest of the maze stays as it was)
                    const tx = (bx - ax) / len, tz = (bz - az) / len, o = 0.035, fw = 0.075, fd = 0.07;
                    // what fits this wall: a landscape wants a long one, clear of the lamps and of everything kept clear
                    const fits = p => {
                        const half = p.w / 2 + fw;
                        return len >= 2 * half + 0.65 && !wallLamps.some(w => Math.hypot(w.wx - mx, w.wz - mz) < half + 0.62) &&
                            keepsClear(mx - tx * half, mz - tz * half) && keepsClear(mx + tx * half, mz + tz * half);
                    };
                    const pi = pickPainting(mx, mz, k, fits);
                    if (pi < 0) continue;
                    // hung with its middle at 1.85 m, a tall one's foot 1.35 m up (clear of the panelling's rail)
                    const pw = PAINTS[pi].w / 2, ph = PAINTS[pi].h / 2, cy = y0 + Math.max(1.85, 1.35 + ph);
                    const P = (s, y) => [mx + tx * s + nx * o, y, mz + tz * s + nz * o];
                    hangPainting(pi, mx + nx * o, cy, mz + nz * o, nx, nz, pw, ph, k);
                    // the frame: four gilt bars standing a little proud of the wall
                    const bar = (s0, s1, ya, yb) => {
                        const p = P(s0, ya), q2 = P(s1, yb), ex = nx * (fd - o), ez = nz * (fd - o);
                        box(frame, Math.min(p[0] - nx * o, q2[0] + ex), ya, Math.min(p[2] - nz * o, q2[2] + ez), Math.max(p[0] - nx * o, q2[0] + ex), yb, Math.max(p[2] - nz * o, q2[2] + ez), 0.5, k);
                    };
                    bar(-pw - fw, pw + fw, cy - ph - fw, cy - ph);
                    bar(-pw - fw, pw + fw, cy + ph, cy + ph + fw);
                    bar(-pw - fw, -pw, cy - ph, cy + ph);
                    bar(pw, pw + fw, cy - ph, cy + ph);
                }
            }
        }

        // --- travel scenes and homes: round shapes, moving parts and the pictures' supports ------------------------
        // A picture is a single subject, one object (most of the world is built in three.js). Each repainted single-subject picture of a travel scene gets what it lost built here (SUPPORTS, by
        // sights[id].support: the stove's hearth and pipe, the satellite's work stand, the mining cart's rails, the
        // tree the tree house is built in), and the pictures that were whole scenes are built instead (BUILDS, below:
        // the lily pond and its turtle, the rocket on its pad). Nothing is frozen in mid motion: what moves in life
        // moves here, whole, round its real pivot (spots.movers; js/render/world.js turns them, gently in Calm).
        /** A smooth ball round c (squashed by sy), lit; at full light when `flat`. */
        function ball(m, c, r, sy, ck, flat, seg) {
            const n = seg || 14, rings = Math.max(5, Math.round(n * 0.6)), k2 = sy || 1, idx = [];
            for (let j = 0; j <= rings; j++) {
                const row = [], ph = j / rings * Math.PI;
                for (let i = 0; i <= n; i++) {
                    const t = i / n * Math.PI * 2, nx = Math.sin(ph) * Math.cos(t), ny = Math.cos(ph), nz = Math.sin(ph) * Math.sin(t);
                    const x = c[0] + nx * r, y = c[1] + ny * r * k2, z = c[2] + nz * r;
                    row.push(m.b.vert(x, y, z, i / n, j / rings, flat ? LIT1 : litOr(x, y, z, nx, ny, nz, ck, 0.8 + 0.2 * (0.5 + 0.5 * ny))));
                }
                idx.push(row);
            }
            for (let j = 0; j < rings; j++) for (let i = 0; i < n; i++) { const a = idx[j][i], b = idx[j][i + 1], cc = idx[j + 1][i], dd = idx[j + 1][i + 1]; m.b.tri(a, b, cc); m.b.tri(b, dd, cc); }
        }
        /** A ring (a torus R round and r thick) round c, square to `axis`. */
        function hoop(m, c, axis, R, r, segs, ck, flat) {
            const al = Math.hypot(axis[0], axis[1], axis[2]) || 1, A = [axis[0] / al, axis[1] / al, axis[2] / al], ref = Math.abs(A[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
            let U = [A[1] * ref[2] - A[2] * ref[1], A[2] * ref[0] - A[0] * ref[2], A[0] * ref[1] - A[1] * ref[0]];
            const ul = Math.hypot(U[0], U[1], U[2]); U = [U[0] / ul, U[1] / ul, U[2] / ul];
            const V = [A[1] * U[2] - A[2] * U[1], A[2] * U[0] - A[0] * U[2], A[0] * U[1] - A[1] * U[0]];
            const n = segs || 32, sides = 8, idx = [];
            for (let i = 0; i <= n; i++) {
                const t = i / n * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t), D = [U[0] * ct + V[0] * st, U[1] * ct + V[1] * st, U[2] * ct + V[2] * st], row = [];
                for (let j = 0; j <= sides; j++) {
                    const q = j / sides * Math.PI * 2, cq = Math.cos(q), sq = Math.sin(q), N = [D[0] * cq + A[0] * sq, D[1] * cq + A[1] * sq, D[2] * cq + A[2] * sq];
                    const x = c[0] + D[0] * R + N[0] * r, y = c[1] + D[1] * R + N[1] * r, z = c[2] + D[2] * R + N[2] * r;
                    row.push(m.b.vert(x, y, z, i / n * 6, j / sides, flat ? LIT1 : litOr(x, y, z, N[0], N[1], N[2], ck, 0.9)));
                }
                idx.push(row);
            }
            for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const a = idx[i][j], b = idx[i + 1][j], cc = idx[i][j + 1], dd = idx[i + 1][j + 1]; m.b.tri(a, b, cc); m.b.tri(b, dd, cc); }
        }
        /**
         * A flat outline ([[x, z], ...], all of it seen from its middle) at height y, facing up; u/v by position at
         * `tile` metres; `tint` [r, g, b] darkens its light (a pond's still water).
         */
        function flatAt(m, pts, y, tile, ck, tint) {
            let mx = 0, mz = 0;
            for (const p of pts) { mx += p[0]; mz += p[1]; }
            mx /= pts.length; mz /= pts.length;
            const T = tile || 1, col = (x, z) => { const c = litOr(x, y, z, 0, 1, 0, ck, 1); return tint ? [c[0] * tint[0], c[1] * tint[1], c[2] * tint[2]] : c; };
            const c0 = m.b.vert(mx, y, mz, mx / T, mz / T, col(mx, mz)), vs = pts.map(p => m.b.vert(p[0], y, p[1], p[0] / T, p[1] / T, col(p[0], p[1])));
            for (let i = 0; i < pts.length; i++) {
                const j = (i + 1) % pts.length, a = pts[i], b = pts[j];
                if ((a[1] - mz) * (b[0] - mx) - (a[0] - mx) * (b[1] - mz) > 0) m.b.tri(c0, vs[i], vs[j]); else m.b.tri(c0, vs[j], vs[i]);
            }
        }
        /** A flat leaf (a petal, a frond, a ribbon's end) from b to its tip t, w wide at its middle; both sides drawn. */
        function leaf(m, b, t, w, ck) {
            const dx = t[0] - b[0], dz = t[2] - b[2], hl = Math.hypot(dx, dz);
            const sx = hl > 1e-4 ? -dz / hl * w / 2 : w / 2, sz = hl > 1e-4 ? dx / hl * w / 2 : 0;
            const mid = [(b[0] + t[0]) / 2, (b[1] + t[1]) / 2 + 0.02, (b[2] + t[2]) / 2];
            const vs = [b, [mid[0] + sx, mid[1], mid[2] + sz], t, [mid[0] - sx, mid[1], mid[2] - sz]].map(p => m.b.vert(p[0], p[1], p[2], 0, 0, litOr(p[0], p[1], p[2], 0, 1, 0, ck, 1)));
            m.b.tri(vs[0], vs[1], vs[2]); m.b.tri(vs[0], vs[2], vs[3]); m.b.tri(vs[0], vs[2], vs[1]); m.b.tri(vs[0], vs[3], vs[2]);
        }
        const movers = [];
        /**
         * Something that moves whole: what draw(M) makes (M(src): its own copy of material src) in a group of its own
         * pivoting at p (world position); inside another mover's group (`on`) it turns with that one too (the gyro's
         * rings, each in the next). o: { kind: 'spin' (axis, speed radians a second) | 'swing' (axis, amp radians,
         * speed, off; axis2, amp2, speed2: a second sway) | 'bob' (amp metres, speed, off) }.
         */
        function moving(p, draw, o, on) {
            const own = new Map(), M = src => { if (!own.has(src)) own.set(src, { m: src.m, b: new VBatch() }); return own.get(src); };
            draw(M);
            const g = new THREE.Group(), q = on ? on.userData.at : [0, 0, 0];
            g.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
            g.userData.at = p.slice();
            for (const x of own.values()) { const mesh = x.b.mesh(THREE, x.m); if (mesh) { mesh.position.set(-p[0], -p[1], -p[2]); g.add(mesh); } }
            (on || root).add(g);
            movers.push(Object.assign({ obj: g, phase: 0 }, o));
            return g;
        }
        /**
         * Drawing in a travel scene's cell: a metres from its middle along s.dir (into the scene, away from the path),
         * l metres to the right as you look in. P(a, l) -> [x, z]; W(a, l, y) -> [x, y, z]; B a box between two
         * corners; C an upright cylinder; T a tube; K a cone; S a lumpy ball; O a smooth one; D a flat disc facing up;
         * G a flat outline ([[a, l], ...]) facing up; L a leaf. iw: the cell's half width inside its walls; ax, lx:
         * the directions a and l (axes for movers and rings).
         */
        function sightFrame(s) {
            const d = s.dir, ck = key(s.x, s.y), c = cells.get(ck), cx = s.x * CELL + 2, cz = s.y * CELL + 2, px = -DY[d], pz = DX[d];
            const F = { d: d, ck: ck, cx: cx, cz: cz, iw: 2 - (c ? c.c : kit.depth), ax: [DX[d], 0, DY[d]], lx: [px, 0, pz] };
            const P = F.P = (a, l) => [cx + DX[d] * a + px * l, cz + DY[d] * a + pz * l];
            const W = F.W = (a, l, y) => { const p = P(a, l); return [p[0], y, p[1]]; };
            F.along = (x, z) => (x - cx) * DX[d] + (z - cz) * DY[d];
            F.B = (m, a0, a1, l0, l1, ya, yb, o) => { const p = P(a0, l0), q = P(a1, l1); box(m, Math.min(p[0], q[0]), ya, Math.min(p[1], q[1]), Math.max(p[0], q[0]), yb, Math.max(p[1], q[1]), (o && o.tile) || 1, ck, o); };
            F.C = (m, a, l, r, ya, yb, cap, segs) => { const p = P(a, l); cyl(m, p[0], p[1], r, ya, yb, segs || 12, 1, ck, cap); };
            F.T = (m, a0, l0, ya, a1, l1, yb, rb, rt, cap, segs) => tube(m, W(a0, l0, ya), W(a1, l1, yb), rb, rt == null ? rb : rt, segs || 8, ck, cap);
            F.K = (m, a0, l0, ya, a1, l1, yb, r, segs, cols, both) => cone(m, W(a0, l0, ya), W(a1, l1, yb), r, segs || 8, ck, cols, both);
            F.S = (m, a, l, y, r, sy, flat) => { const p = P(a, l); sphere(m, p[0], y, p[1], r, ck, 1, sy, flat); };
            F.O = (m, a, l, y, r, sy, flat, seg) => ball(m, W(a, l, y), r, sy, ck, flat, seg);
            F.D = (m, a, l, y, r, tile, segs, tint) => { const n = segs || 20, pts = []; for (let k = 0; k < n; k++) { const t = k / n * Math.PI * 2; pts.push(P(a + Math.cos(t) * r, l + Math.sin(t) * r)); } flatAt(m, pts, y, tile, ck, tint); };
            F.G = (m, al, y, tile, tint) => flatAt(m, al.map(q => P(q[0], q[1])), y, tile, ck, tint);
            F.L = (m, b, t, w) => leaf(m, W(b[0], b[1], b[2]), W(t[0], t[1], t[2]), w, ck);
            F.rr = seeded(Math.imul(s.x + 13, 73856093) ^ Math.imul(s.y + 7, 19349663) ^ placeHash(lv));
            return F;
        }
        /**
         * What each repainted picture needs round it (sights[id].support), built where the kit stood it (sp: its spot
         * in spots.sights, which a support may move, raise or change: y; top: hung from there; seat { y, k }: held at k
         * of its height at y; lift: raised above the ground; range, shadow; copies: several of it, each moving).
         * In high contrast too, in black and white (hcMain).
         */
        const SUPPORTS = {
            /** The galley stove: on its tiled hearth, its stovepipe up through the deckhead; a coal scuttle beside it. */
            stove: function (s, sp) {
                const F = sightFrame(s), at = F.along(sp.x, sp.z), iron = plainM('#2a2622'), tile = plainM('#8a4434');
                F.B(iron, at - 0.42, at + 0.5, -1.0, 1.0, y0, y0 + 0.03);
                F.B(tile, at - 0.38, at + 0.46, -0.96, 0.96, y0 + 0.03, y0 + 0.06);
                const pa = at + 0.14;
                F.C(iron, pa, 0, 0.075, y0 + 0.8, y0 + H, null, 12);                              // the stovepipe
                F.C(iron, pa, 0, 0.09, y0 + 1.9, y0 + 1.94, iron, 12);                            // its damper's collar
                F.C(iron, pa, 0, 0.17, y0 + H - 0.05, y0 + H, iron, 14);                          // where it goes through
                F.C(iron, at + 0.15, 1.0, 0.15, y0 + 0.06, y0 + 0.36, null, 12);                  // a coal scuttle
                for (const [da, dl] of [[0.08, 0.98], [0.2, 1.06], [0.14, 0.92], [0.22, 0.97]]) F.S(plainM('#18181a'), at + da, dl, y0 + 0.36, 0.05, 0.8);
                sp.y = y0 + 0.06; sp.range = 0.3;
            },
            /** The old kitchen's iron range (a walk-in room, data/rooms.js; its picture is the range, oven door open, pot
             *  and kettle on top): on its dark stone hearth, its flue up through the ceiling from behind it (as the room
             *  shows it inside: js/render/room.js range). */
            range: function (s, sp) {
                const F = sightFrame(s), at = F.along(sp.x, sp.z), iron = plainM('#2a2622'), top = y0 + (sp.roomH || H);
                F.B(mat('castle/mat-dungeonstone', '#4a433d'), at - 0.45, at + 0.4, -0.95, 0.95, y0, y0 + 0.08, { tile: 0.6 });   // its hearth
                const pa = at + 0.18;
                F.C(iron, pa, 0, 0.085, y0 + 1.2, top, null, 12);                                // the flue
                F.C(iron, pa, 0, 0.17, top - 0.05, top, iron, 14);                                // where it goes through
                sp.y = y0 + 0.08; sp.range = 0.3;
            },
            /** The glowing crystals: their own rock bedded in the cave floor, small crystals pushing up round it. */
            rockbed: function (s, sp) {
                const F = sightFrame(s), at = F.along(sp.x, sp.z), rk = rockM();
                for (let k = 0; k < 7; k++) { const t = -2.3 + k * 4.6 / 6, r = 0.72 + F.rr() * 0.12, sz = 0.2 + F.rr() * 0.12; F.S(rk, at + Math.cos(t) * r, Math.sin(t) * r, y0 + sz * 0.15, sz, 0.55); }
                const cols = [kit.crystal || '#7fe8ff', '#c48aff'];
                for (const [t, r, h] of [[-1.6, 0.95, 0.45], [-0.9, 1.0, 0.3], [1.2, 0.92, 0.5], [2.0, 0.85, 0.35]]) {
                    const a = at + Math.cos(t) * r, l = Math.sin(t) * r;
                    F.K(glow(cols[t > 0 ? 1 : 0]), a, l, y0, a + Math.cos(t) * 0.08, l + Math.sin(t) * 0.08, y0 + h, 0.07, 6);
                }
                if (api.halo) { const p = F.P(at, 0); api.halo(p[0], y0 + 0.8, p[1], 1.8, kit.crystal || '#7fe8ff', false); }
            },
            /** The old anchor: standing on its crown, the crown buried in a bank of sand, stones and weed round it. */
            sandbank: function (s, sp) {
                const F = sightFrame(s), at = F.along(sp.x, sp.z), sand = mat(tid + '/floor-sand', '#d8c08a'), rk = rockM(), weed = plainM('#3f6a3a');
                F.S(sand, at, 0, y0 - 0.02, 0.8, 0.26);
                F.S(sand, at + 0.12, -0.62, y0 - 0.02, 0.5, 0.22);
                F.S(sand, at + 0.08, 0.66, y0 - 0.02, 0.46, 0.2);
                for (const [da, dl, r] of [[0.35, -0.95, 0.22], [0.5, 0.85, 0.18], [-0.45, 0.62, 0.12], [0.55, 0.1, 0.16]]) F.S(rk, at + da, dl, y0 + r * 0.3, r, 0.7);
                for (const [dl, h] of [[-0.45, 0.35], [0.4, 0.28], [0.1, 0.22]]) F.K(weed, at - 0.2, dl, y0 + 0.1, at - 0.25, dl + 0.05, y0 + 0.1 + h, 0.05, 5);
                sp.y = y0 - 0.24; sp.range = 0.25;
            },
            /**
             * The training spinner: three gyro rings turning round the astronaut in his seat, each on a pair of pins in
             * the next, the outer one on bearings on two A-frames on a round deck.
             */
            gyro: function (s, sp) {
                const F = sightFrame(s), ca = Math.min(F.along(sp.x, sp.z), F.iw - 1.62), R1 = 1.3, R2 = 1.15, R3 = 1.0, tr = 0.045, yc = y0 + 1.56, c = F.W(ca, 0, yc);
                const dark = plainM('#2a2c30'), steel = plainM('#c8ccd4');
                F.C(plainM('#5a6068'), ca, 0, 1.55, y0, y0 + 0.1, plainM('#7a8290'), 28);
                F.C(plainM('#f2c42a'), ca, 0, 1.56, y0 + 0.03, y0 + 0.07, null, 28);
                for (const sg of [-1, 1]) {
                    const l = sg * (R1 + 0.22);
                    F.T(dark, ca - 0.5, l, y0 + 0.1, ca, l, yc, 0.05, 0.04, null, 8);
                    F.T(dark, ca + 0.5, l, y0 + 0.1, ca, l, yc, 0.05, 0.04, null, 8);
                    F.T(dark, ca - 0.25, l, y0 + 0.83, ca + 0.25, l, y0 + 0.83, 0.03, 0.03, null, 6);
                    F.T(steel, ca, sg * (R1 + 0.02), yc, ca, sg * (R1 + 0.32), yc, 0.05, 0.05, steel, 10);    // the axle (out past its bearing)
                    F.T(dark, ca, sg * (R1 + 0.14), yc, ca, sg * (R1 + 0.3), yc, 0.09, 0.09, dark, 12);       // its bearing
                }
                const outer = moving(c, M => {
                    hoop(M(steel), c, F.ax, R1, tr, 40, F.ck);
                    for (const sg of [-1, 1]) tube(M(steel), F.W(ca, 0, yc + sg * (R2 - 0.02)), F.W(ca, 0, yc + sg * (R1 + 0.01)), 0.03, 0.03, 8, F.ck, M(steel));
                }, { kind: 'spin', axis: F.lx, speed: 0.42 });
                const middle = moving(c, M => {
                    hoop(M(plainM('#ff8a2a')), c, F.lx, R2, tr, 40, F.ck);
                    for (const sg of [-1, 1]) tube(M(steel), F.W(ca + sg * (R3 - 0.02), 0, yc), F.W(ca + sg * (R2 + 0.01), 0, yc), 0.03, 0.03, 8, F.ck, M(steel));
                }, { kind: 'spin', axis: [0, 1, 0], speed: 0.68 }, outer);
                moving(c, M => hoop(M(plainM('#3a8ae8')), c, [0, 1, 0], R3, tr, 40, F.ck), { kind: 'spin', axis: F.ax, speed: 0.95 }, middle);
                sp.x = c[0]; sp.z = c[2]; sp.seat = { y: yc, k: 0.5 }; sp.range = 0.3; sp.shadow = y0 + 0.1;
            },
            /** The new satellite on its work stand: a frame on castors, a column, a cradle holding it under its middle. */
            workstand: function (s, sp) {
                const F = sightFrame(s), at = F.along(sp.x, sp.z), yc = y0 + 0.95;
                const frame = plainM('#3a6ac8'), steel = plainM('#b8bec8'), dark = plainM('#26282c');
                for (const sg of [-1, 1]) {
                    F.B(frame, at - 0.46, at + 0.46, sg * 0.5 - 0.04, sg * 0.5 + 0.04, y0 + 0.1, y0 + 0.18);
                    F.B(frame, at + sg * 0.42 - 0.04, at + sg * 0.42 + 0.04, -0.46, 0.46, y0 + 0.1, y0 + 0.18);
                }
                F.B(frame, at - 0.04, at + 0.04, -0.46, 0.46, y0 + 0.1, y0 + 0.18);
                for (const da of [-0.42, 0.42]) for (const dl of [-0.5, 0.5]) {
                    F.C(dark, at + da, dl, 0.025, y0 + 0.06, y0 + 0.1, null, 8);
                    F.T(dark, at + da - 0.012, dl, y0 + 0.05, at + da + 0.012, dl, y0 + 0.05, 0.05, 0.05, dark, 10);   // a castor
                }
                F.C(steel, at + 0.05, 0, 0.07, y0 + 0.18, yc - 0.06, null, 12);                    // the column
                F.C(plainM('#f2c42a'), at + 0.05, 0, 0.085, y0 + 0.5, y0 + 0.56, null, 12);        // its clamp
                F.B(steel, at - 0.18, at + 0.28, -0.32, 0.32, yc - 0.06, yc);                      // the cradle
                for (const sg of [-1, 1]) F.B(steel, at - 0.18, at + 0.28, sg * 0.3 - 0.03, sg * 0.3 + 0.03, yc, yc + 0.16);
                sp.seat = { y: yc - 0.02, k: 0.17 }; sp.range = 0.2; sp.shadow = false;
            },
            /** The mining cart on its rails: sleepers, two rails, a buffer stop at each end. */
            rails: function (s, sp) {
                const F = sightFrame(s), at = F.along(sp.x, sp.z), L = Math.min(1.75, F.iw - 0.15), yr = y0 + 0.12;
                const sleeper = plainM('#5a4636'), rail = plainM('#8a8e96'), red = plainM('#c83a2a');
                for (let l = -L + 0.14; l <= L - 0.12; l += 0.42) F.B(sleeper, at - 0.5, at + 0.5, l - 0.08, l + 0.08, y0, y0 + 0.06);
                for (const da of [-0.3, 0.3]) {
                    F.B(rail, at + da - 0.035, at + da + 0.035, -L, L, y0 + 0.06, y0 + 0.08);
                    F.B(rail, at + da - 0.012, at + da + 0.012, -L, L, y0 + 0.08, yr - 0.025);
                    F.B(rail, at + da - 0.028, at + da + 0.028, -L, L, yr - 0.025, yr);
                }
                for (const sg of [-1, 1]) {
                    F.B(sleeper, at - 0.45, at + 0.45, sg * L - 0.09, sg * L + 0.09, y0, y0 + 0.5);
                    for (const da of [-0.3, 0.3]) F.T(red, at + da, sg * (L - 0.09), y0 + 0.36, at + da, sg * (L - 0.24), y0 + 0.36, 0.07, 0.07, red, 10);
                }
                sp.y = yr; sp.range = 0.12;
            },
            /** The crashed probe: in its own shallow crater, rocks thrown up round it, a piece broken off it. */
            rubble: function (s, sp) {
                const F = sightFrame(s), at = F.along(sp.x, sp.z), rk = rockM();
                F.D(plainM('#3a3430'), at, 0, y0 + 0.008, 1.2, 1, 24);
                for (let k = 0; k < 11; k++) { const t = -2.5 + k * 0.5, r = 1.2 + F.rr() * 0.15, sz = 0.14 + F.rr() * 0.14; F.S(rk, at + Math.cos(t) * r, Math.sin(t) * r, y0 + sz * 0.2, sz, 0.6); }
                F.B(plainM('#c8a040'), at - 0.6, at - 0.3, 0.8, 1.1, y0, y0 + 0.03);
                F.T(plainM('#9aa0a8'), at - 0.7, -0.85, y0 + 0.03, at - 0.38, -1.2, y0 + 0.08, 0.02, 0.02, null, 6);
                sp.y = y0 - 0.1; sp.range = 0.25;
            },
            /** Floating rocks: copies of the one rock, each bobbing at its own pace over a crater glowing below them. */
            crater: function (s, sp) {
                const F = sightFrame(s), g = sp.y != null ? sp.y : y0, ca = F.along(sp.x, sp.z) + 0.8, rk = rockM(), gl = glow('#5fd8ff');
                for (let k = 0; k < 16; k++) { const t = k / 16 * Math.PI * 2 + F.rr() * 0.2, r = 1.95 + F.rr() * 0.2, sz = 0.28 + F.rr() * 0.2; F.S(rk, ca + Math.cos(t) * r, Math.sin(t) * r, g + sz * 0.25, sz, 0.55); }
                F.D(plainM('#2a2630'), ca, 0, g + 0.012, 1.95, 2, 28);
                for (const [da, dl, h] of [[0.2, 0.1, 0.35], [-0.3, 0.5, 0.25], [0.5, -0.6, 0.3], [-0.6, -0.3, 0.22]]) F.K(gl, ca + da, dl, g, ca + da + 0.04, dl - 0.03, g + h, 0.08, 6);
                if (api.halo) { const p = F.P(ca, 0); api.halo(p[0], g + 0.5, p[1], 2.6, '#5fd8ff', false); }
                sp.copies = [[0, 0, 2.2, 1.0], [-0.85, 0.75, 1.45, 0.72], [0.75, -0.9, 2.95, 0.8], [0.55, 1.05, 1.25, 0.6], [-0.6, -1.0, 2.55, 0.66]].map((q, i) => {
                    const p = F.P(ca + q[0], q[1]);
                    return { x: p[0], z: p[1], y: g + q[2], h: q[3], move: { kind: 'hover', amp: 0.16 + 0.03 * i, speed: 0.55 + 0.08 * i, off: i * 1.3 } };
                });
            },
            /** The picnic: a gingham blanket on the lawn, plates and cups set out round the basket. */
            blanket: function (s, sp) {
                const F = sightFrame(s), at = F.along(sp.x, sp.z), ba = at + 0.05, wa = 1.3, wl = 1.7, nA = 6, nL = 8;
                const red = plainM('#d8403a'), white = plainM('#f4eee6'), pink = plainM('#e89a90');
                for (let i = 0; i < nA; i++) for (let j = 0; j < nL; j++) {
                    const m = i % 2 && j % 2 ? red : i % 2 || j % 2 ? pink : white;
                    F.B(m, ba - wa / 2 + i * wa / nA, ba - wa / 2 + (i + 1) * wa / nA, -wl / 2 + j * wl / nL, -wl / 2 + (j + 1) * wl / nL, y0, y0 + 0.012);
                }
                const plate = plainM('#ffffff'), bread = plainM('#e8c890'), cups = [plainM('#3a8ae8'), plainM('#f2c42a')];
                for (const sg of [-1, 1]) {
                    F.C(plate, at - 0.36, sg * 0.52, 0.12, y0 + 0.012, y0 + 0.022, plate, 16);
                    F.B(bread, at - 0.41, at - 0.31, sg * 0.52 - 0.06, sg * 0.52 + 0.06, y0 + 0.022, y0 + 0.06);
                    F.C(cups[sg > 0 ? 1 : 0], at - 0.12, sg * 0.66, 0.04, y0 + 0.012, y0 + 0.11, plainM('#f2f2f2'), 12);
                }
                sp.y = y0 + 0.012; sp.range = 0.3;
            },
            /** The tree house: the tree it is built in, a frame and braces under its platform, a ladder up, a rope swing. */
            tree: function (s, sp) {
                const F = sightFrame(s), g = sp.y != null ? sp.y : y0, at = F.along(sp.x, sp.z), ta = at + 0.6, yp = g + 2.6;
                const bark = plainM('#6a4a32'), wood = plainM('#9a7048'), leafM = mat(kit.leaf || null, '#4a8a3a'), rope = plainM('#c8a870');
                F.T(bark, ta, 0, g - 0.05, ta + 0.08, 0.06, g + 6.4, 0.4, 0.2, null, 14);                       // the trunk
                for (let k = 0; k < 5; k++) { const t = k / 5 * Math.PI * 2 + 0.4; F.K(bark, ta + Math.cos(t) * 0.25, Math.sin(t) * 0.25, g + 0.45, ta + Math.cos(t) * 0.75, Math.sin(t) * 0.75, g - 0.02, 0.16, 6); }
                F.B(wood, at - 0.06, ta + 0.25, -1.45, 1.45, yp - 0.16, yp);                                   // the platform's frame
                for (const sg of [-1, 1]) F.T(wood, ta - 0.05, sg * 0.22, g + 1.55, at + 0.05, sg * 1.25, yp - 0.15, 0.06, 0.06, null, 8);
                F.T(wood, ta, 0, g + 1.5, at + 0.02, 0, yp - 0.15, 0.06, 0.06, null, 8);
                for (const dl of [0.62, 1.02]) F.T(wood, at - 0.85, dl, g, at - 0.1, dl, yp, 0.03, 0.03, null, 6);    // a ladder up
                for (let i = 1; i < 8; i++) { const t = i / 8, a = at - 0.85 + 0.75 * t, y = g + (yp - g) * t; F.T(wood, a, 0.62, y, a, 1.02, y, 0.022, 0.022, null, 5); }
                // branches and leaves over and behind the cabin (none in front of it)
                for (const [dl, y, da, h] of [[-1.6, 5.6, 0.5, 0.9], [1.5, 5.8, 0.6, 0.85], [-0.6, 6.5, 0.4, 1.0], [0.7, 6.4, 0.55, 0.95], [0, 7.1, 0.6, 0.9], [-2.0, 4.9, 0.9, 0.7], [2.0, 5.0, 0.9, 0.7], [0, 5.6, 1.4, 1.0]]) {
                    F.T(bark, ta, 0, g + 5.2, ta + da * 0.5, dl * 0.8, g + y - 0.3, 0.1, 0.05, null, 6);
                    F.S(leafM, ta + da, dl, g + y, h, 0.75);
                }
                // a rope swing from a branch out to one side, swinging gently
                const bl = -1.9, pa = at + 0.19, py = g + 4.3;
                F.T(bark, ta - 0.05, -0.2, g + 4.1, at + 0.1, bl - 0.45, py + 0.08, 0.11, 0.06, null, 8);
                moving(F.W(pa, bl, py), M => {
                    for (const dl of [-0.18, 0.18]) tube(M(rope), F.W(pa, bl + dl, py), F.W(pa, bl + dl, g + 0.56), 0.016, 0.016, 5, F.ck);
                    const p0 = F.P(pa - 0.13, bl - 0.25), p1 = F.P(pa + 0.13, bl + 0.25);
                    box(M(wood), Math.min(p0[0], p1[0]), g + 0.5, Math.min(p0[1], p1[1]), Math.max(p0[0], p1[0]), g + 0.56, Math.max(p0[1], p1[1]), 1, F.ck);
                }, { kind: 'swing', axis: F.lx, amp: 0.12, speed: 1.6, off: 0.4 });
                sp.lift = yp - g; sp.range = 0.2;
            },
            /** Books flying round the library: copies of the one open book, each on its own slow loop. */
            flock: function (s, sp) {
                const F = sightFrame(s), at = F.along(sp.x, sp.z), top = y0 + Math.min(roomH - 0.5, 2.9);
                sp.copies = [[0.15, -0.45, 1.75, 0.5, 0.42, 0.2], [0.35, 0.5, 2.3, 0.44, 0.38, 0.25], [-0.2, 0.05, 2.05, 0.55, 0.3, 0.16], [0.5, -0.15, 1.5, 0.42, 0.35, 0.22], [-0.05, 0.6, 1.6, 0.46, 0.25, 0.14]].map((q, i) => {
                    const lim = F.iw - 0.92 - q[4], c = F.P(at - 0.3 + q[0], Math.max(-lim, Math.min(lim, q[1])));
                    return { x: c[0], z: c[1], y: Math.min(top - q[3], y0 + q[2]), h: q[3], range: 0.5, move: { kind: 'fly', cx: c[0], cz: c[1], ux: F.lx[0], uz: F.lx[2], vx: F.ax[0], vz: F.ax[2], ru: q[4], rv: q[5], speed: (i % 2 ? -1 : 1) * (0.32 + 0.05 * i), off: i * 1.9, amp: 0.07, bob: 1.1 + 0.15 * i, roll: 0.12 } };
                });
                sp.shadow = false;
            },
            /** Hung flat on the room's back wall from a brass hook (one cord, or two to its corners: sights[id].cords). */
            wall: function (s, sp, sg) {
                const F = sightFrame(s), wa = F.iw - rough - 0.035, top = y0 + Math.min(roomH - 0.5, 2.75), hy = top + 0.3, p = F.P(wa, 0);
                const brass = plainM('#c8a040'), cord = plainM('#6a5030');
                F.O(brass, wa + 0.012, 0, hy, 0.035, 1);
                for (const dl of sg.cords === 2 ? [-0.34, 0.34] : [0]) F.T(cord, wa + 0.012, 0, hy - 0.02, wa + 0.012, dl, top - 0.04, 0.007, 0.007, null, 4);
                sp.x = p[0]; sp.z = p[1]; sp.top = top; sp.range = 0; sp.shadow = false;
            },
            /** The reading nook: a standard lamp lit beside the armchair, a pile of books on the floor at its other side. */
            lamp: function (s, sp) {
                const F = sightFrame(s), at = F.along(sp.x, sp.z), brass = plainM('#b8903a'), la = at + 0.2, ll = -0.98;
                F.C(brass, la, ll, 0.16, y0, y0 + 0.03, brass, 16);
                F.C(brass, la, ll, 0.018, y0 + 0.03, y0 + 1.42, null, 8);
                tube(glow('#ffd9a0'), F.W(la, ll, y0 + 1.32), F.W(la, ll, y0 + 1.58), 0.25, 0.14, 16, F.ck, null);
                F.O(glow('#fff2d0'), la, ll, y0 + 1.38, 0.05, 1, true);
                if (api.halo) { const p = F.P(la, ll); api.halo(p[0], y0 + 1.45, p[1], 1.2, '#ffc070', false); }
                const bk = ['#7a2a2a', '#2a4a7a', '#3a6a3a', '#8a6a2a'];
                for (let i = 0; i < 4; i++) { const w = 0.3 - i * 0.03; F.B(plainM(bk[i]), at + 0.1 - w / 2 + (i % 2) * 0.02, at + 0.1 + w / 2, 0.75 + i * 0.01, 1.15 - i * 0.02, y0 + i * 0.06, y0 + (i + 1) * 0.06); }
            }
        };

        // --- travel scenes made in 3D (sights[id].build) and the fronts landmarks stand by (landmarks[id].set) -----
        // Never a cannon or a wind chime standing at random in a maze hallway: the cannon points out to sea. (Built
        // after the dead-end homes: woodM, plainM.)
        const BUILDS = {
            /**
             * An old cannon on its wooden carriage on the gun platform, pointing out to sea over the low parapet
             * (groundOf keeps the water open on three sides and beyond), a pyramid of cannonballs beside it.
             */
            cannon: function (s) {
                const d = s.dir, ck = key(s.x, s.y), cx = s.x * CELL + 2, cz = s.y * CELL + 2, px = -DY[d], pz = DX[d];
                const W = (a, l, y) => [cx + DX[d] * a + px * l, y, cz + DY[d] * a + pz * l];
                const B = (m, a0, a1, l0, l1, ya, yb) => { const p = W(a0, l0, 0), q = W(a1, l1, 0); box(m, Math.min(p[0], q[0]), ya, Math.min(p[2], q[2]), Math.max(p[0], q[0]), yb, Math.max(p[2], q[2]), 1, ck); };
                const T = (m, a0, l0, ya, a1, l1, yb, rb, rt, cap, segs) => tube(m, W(a0, l0, ya), W(a1, l1, yb), rb, rt == null ? rb : rt, segs || 12, ck, cap);
                const iron = mat(null, contrast ? '#ffffff' : '#3b3a38'), wood = woodM(), dark = plainM('#141210');
                // the carriage: two stepped cheeks on a bed, an axletree and two wheels at each end, a wedge under the breech
                const yA = 0.19, ax0 = -0.62, ax1 = 0.3;
                for (const sg of [-1, 1]) {
                    const l0 = sg * 0.2, l1 = sg * 0.29;
                    B(wood, -0.78, -0.3, l0, l1, y0 + yA, y0 + 0.6);
                    B(wood, -0.3, 0.05, l0, l1, y0 + yA, y0 + 0.76);
                    B(wood, 0.05, 0.46, l0, l1, y0 + yA, y0 + 0.9);
                    for (const [a, r] of [[ax0, 0.17], [ax1, 0.19]]) T(wood, a, sg * 0.36, y0 + r, a, sg * 0.45, y0 + r, r, r, wood, 14);
                    T(iron, 0.26, sg * 0.18, y0 + 0.97, 0.26, sg * 0.31, y0 + 0.97, 0.055, 0.055, iron, 8);     // trunnion
                }
                B(wood, -0.7, 0.42, -0.2, 0.2, y0 + yA, y0 + 0.31);
                for (const a of [ax0, ax1]) B(wood, a - 0.06, a + 0.06, -0.42, 0.42, y0 + 0.13, y0 + 0.26);
                B(wood, -0.68, -0.38, -0.12, 0.12, y0 + 0.31, y0 + 0.69);
                // the barrel: breech to muzzle, raised a little, its muzzle out over the parapet
                const el = Math.tan(4 * Math.PI / 180), yT = y0 + 0.97, aT = 0.26, Y = a => yT + (a - aT) * el;
                T(iron, -0.62, 0, Y(-0.62), 0.3, 0, Y(0.3), 0.2, 0.17, iron, 16);
                T(iron, 0.3, 0, Y(0.3), 1.66, 0, Y(1.66), 0.155, 0.125, null, 16);
                T(iron, 1.66, 0, Y(1.66), 1.78, 0, Y(1.78), 0.155, 0.15, dark, 16);                                // the muzzle's lip
                for (const [a, r] of [[-0.42, 0.215], [0.3, 0.185], [0.9, 0.15]]) T(iron, a - 0.035, 0, Y(a - 0.035), a + 0.035, 0, Y(a + 0.035), r, r, iron, 16);
                T(iron, -0.62, 0, Y(-0.62), -0.74, 0, Y(-0.74), 0.07, 0.05, null, 10);
                const kn = W(-0.8, 0, 0);
                sphere(iron, kn[0], Y(-0.8), kn[2], 0.075, ck, 1, 1);
                // cannonballs: a square pyramid on the platform beside the gun
                const r = 0.075;
                for (const [n, yy] of [[3, r], [2, r + r * Math.SQRT2], [1, r + 2 * r * Math.SQRT2]]) {
                    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
                        const p = W(-0.35 + (i - (n - 1) / 2) * 2 * r, -0.78 + (j - (n - 1) / 2) * 2 * r, 0);
                        sphere(iron, p[0], y0 + yy, p[2], r, ck, 1, 1);
                    }
                }
                // a rammer leant against the parapet
                T(wood, 0.6, 0.85, y0 + 0.02, 1.32, 0.98, y0 + 0.86, 0.025, 0.025, null, 6);
                T(plainM(contrast ? '#ffffff' : '#5a4a3a'), 1.3, 0.975, y0 + 0.83, 1.4, 0.99, y0 + 0.95, 0.06, 0.06, plainM('#3a2a1a'), 10);
            },
            /**
             * A wooden cargo crane at the quay's edge, at a crane's real size (its picture, squeezed into the quay's
             * alcove, was 39% of one; things keep their real relative sizes). A timber post on a braced cross sill, 6.4 m to its
             * cap; a winch beside its foot; a twin-timber jib reaching out over the open water (groundOf keeps the water
             * open on three sides and beyond), held up by stays from the post's top and a back stay to the quay; from
             * the pulley at the jib's end the hoist rope hangs a net of four barrels above the water, being swung aboard.
             * Frame: a out from the path across the quay, l along it, y up. Returns where the load hangs and how tall.
             */
            crane: function (s) {
                const d = s.dir, ck = key(s.x, s.y), cx = s.x * CELL + 2, cz = s.y * CELL + 2, px = -DY[d], pz = DX[d];
                const W = (a, l, y) => [cx + DX[d] * a + px * l, y, cz + DY[d] * a + pz * l];
                const B = (m, a0, a1, l0, l1, ya, yb) => { const p = W(a0, l0, 0), q = W(a1, l1, 0); box(m, Math.min(p[0], q[0]), ya, Math.min(p[2], q[2]), Math.max(p[0], q[0]), yb, Math.max(p[2], q[2]), 1, ck); };
                const T = (m, a0, l0, ya, a1, l1, yb, rb, rt, cap, segs) => tube(m, W(a0, l0, ya), W(a1, l1, yb), rb, rt == null ? rb : rt, segs || 8, ck, cap);
                const wood = woodM(), iron = ironM, rope = plainM(contrast ? '#ffffff' : '#c9b48a'), cask = plainM(contrast ? '#ffffff' : '#8b5a2b');
                const pa = -0.1, sill = y0 + 0.26, top = y0 + 6.2;       // the post's middle line (a); the sill's top; the post's
                // the cross sill on the quay, and a brace from each of its arms up to the post
                B(wood, -1.15, 1.0, -0.15, 0.15, y0, sill);
                B(wood, pa - 0.15, pa + 0.15, -1.05, 1.05, y0, sill);
                for (const [a, l] of [[-1.0, 0], [0.88, 0], [pa, -0.92], [pa, 0.92]]) {
                    const ta = l === 0 ? pa + Math.sign(a - pa) * 0.18 : pa, tl = l === 0 ? 0 : Math.sign(l) * 0.18;
                    T(wood, a, l, sill, ta, tl, y0 + 1.75, 0.07, 0.06, null, 6);
                }
                // the post, and its cap
                B(wood, pa - 0.18, pa + 0.18, -0.18, 0.18, sill, top);
                B(wood, pa - 0.24, pa + 0.24, -0.24, 0.24, top, top + 0.16);
                // the back stay, from the post's top down to a ring in the quay behind it
                T(rope, pa, 0, top - 0.1, -1.25, 0, y0 + 0.08, 0.022, 0.022, null, 5);
                const rg = W(-1.25, 0, 0);
                sphere(iron, rg[0], y0 + 0.06, rg[2], 0.07, ck, 1, 1);
                // the winch beside the post's foot: a drum on two cheeks, its rope wound on, a crank at each end
                const wl = 0.95, wy = y0 + 0.92, wa0 = -0.45, wa1 = 0.25;
                for (const a of [wa0 - 0.08, wa1 + 0.08]) {
                    B(wood, a - 0.05, a + 0.05, wl - 0.12, wl + 0.12, y0, wy + 0.2);
                    const e = a < pa ? a - 0.1 : a + 0.1;
                    T(iron, a, wl, wy, e, wl, wy, 0.03, 0.03, null, 6);                                // the axle's end
                    T(iron, e, wl, wy, e, wl, wy + 0.26, 0.022, 0.022, null, 6);                       // the crank's arm
                    T(wood, e, wl, wy + 0.26, e, wl + 0.16, wy + 0.26, 0.035, 0.035, wood, 6);         // and its handle
                }
                T(wood, wa0 - 0.03, wl, wy, wa1 + 0.03, wl, wy, 0.12, 0.12, wood, 12);
                T(rope, wa0 + 0.1, wl, wy, wa1 - 0.1, wl, wy, 0.15, 0.15, rope, 12);
                // the jib: two timbers from the post's seaward face out and up over the water, bars across them
                const j0 = [pa + 0.2, y0 + 1.35], j1 = [4.2, y0 + 5.55];
                const J = t => [j0[0] + (j1[0] - j0[0]) * t, j0[1] + (j1[1] - j0[1]) * t];
                for (const sg of [-1, 1]) T(wood, j0[0], sg * 0.14, j0[1], j1[0], sg * 0.12, j1[1], 0.09, 0.075, wood, 8);
                for (const t of [0.12, 0.45, 0.78]) { const p = J(t); T(wood, p[0], -0.16, p[1], p[0], 0.16, p[1], 0.045, 0.045, null, 6); }
                // the pulley at the jib's end: its wheel between two iron cheeks
                for (const sg of [-1, 1]) B(iron, j1[0] - 0.15, j1[0] + 0.15, sg * 0.06, sg * 0.085, j1[1] - 0.26, j1[1] + 0.06);
                T(wood, j1[0], -0.055, j1[1] - 0.1, j1[0], 0.055, j1[1] - 0.1, 0.13, 0.13, iron, 12);
                // the stays from the post's top hold the jib up
                for (const sg of [-1, 1]) T(rope, pa, sg * 0.12, top - 0.1, j1[0] - 0.05, sg * 0.1, j1[1] + 0.04, 0.022, 0.022, null, 5);
                // the hoist rope: off the winch's drum up to the pulley (under the jib, between its timbers), and down
                T(rope, (wa0 + wa1) / 2, wl - 0.1, wy + 0.14, j1[0] - 0.08, 0, j1[1] - 0.2, 0.022, 0.022, null, 5);
                const ha = j1[0] + 0.08, hookY = y0 + 2.8, hk = W(ha, 0, 0);
                T(rope, ha, 0, j1[1] - 0.2, ha, 0, hookY + 0.06, 0.022, 0.022, null, 5);
                sphere(iron, hk[0], hookY, hk[2], 0.07, ck, 1, 1);
                // the load: four barrels stood in a cargo net, slung from the hook
                const b0 = y0 + 1.0, b1 = b0 + 0.86, bm = (b0 + b1) / 2, R0 = 0.24, R1 = 0.28, nr = 0.62;
                for (const [da, dl] of [[-0.3, -0.3], [-0.3, 0.3], [0.3, -0.3], [0.3, 0.3]]) {
                    const a = ha + da;
                    T(cask, a, dl, b0, a, dl, bm, R0, R1, cask, 12);
                    T(cask, a, dl, bm, a, dl, b1, R1, R0, cask, 12);
                    for (const [y, r] of [[b0 + 0.08, R0 + 0.03], [bm, R1 + 0.012], [b1 - 0.08, R0 + 0.03]]) T(iron, a, dl, y - 0.025, a, dl, y + 0.025, r, r, null, 12);
                }
                // the net: slings from the hook to the bundle's corners, bands round it, and lines under it
                for (const [da, dl] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) T(rope, ha, 0, hookY - 0.04, ha + da * nr * 0.85, dl * nr * 0.85, b1 + 0.02, 0.018, 0.018, null, 4);
                const sq = [[-nr, -nr], [nr, -nr], [nr, nr], [-nr, nr]];
                for (const y of [b1 - 0.1, bm, b0 + 0.12]) for (let i = 0; i < 4; i++) { const p = sq[i], q = sq[(i + 1) % 4]; T(rope, ha + p[0], p[1], y, ha + q[0], q[1], y, 0.016, 0.016, null, 4); }
                for (const u of [-0.3, 0.3]) {
                    T(rope, ha - nr, u, b0 - 0.02, ha + nr, u, b0 - 0.02, 0.016, 0.016, null, 4);
                    T(rope, ha + u, -nr, b0 - 0.02, ha + u, nr, b0 - 0.02, 0.016, 0.016, null, 4);
                }
                return { load: [hk[0], hk[2]], height: top + 0.16 - y0 };
            },
            /**
             * A fishing boat moored alongside the quay at its berth (a large craft filling that space, never a small boat
             * in a little walled-in square of water): 8.4 m long, its hull right across the gap in the quay and open water all round it (no
             * basin walls: groundOf keeps the water open beside and beyond the berth); a wheelhouse, a mast with its
             * lantern, crates of fish and nets on deck, fenders against the quay, mooring lines to two bollards and a
             * gangplank. Frame: a out from the quay's edge (the berth's mouth), l along the quay, y up from the water.
             */
            boat: function (s) {
                const d = s.dir, ck = key(s.x, s.y), px = -DY[d], pz = DX[d];
                const ox = s.x * CELL + 2 - DX[d] * 2, oz = s.y * CELL + 2 - DY[d] * 2, wy = berthY;
                const W = (a, l, y) => [ox + DX[d] * a + px * l, wy + y, oz + DY[d] * a + pz * l];
                const C = (a, l) => { const p = W(a, l, 0); return [p[0], p[2]]; };
                const B = (m, a0, a1, l0, l1, ya, yb) => { const p = W(a0, l0, ya), q = W(a1, l1, yb); box(m, Math.min(p[0], q[0]), p[1], Math.min(p[2], q[2]), Math.max(p[0], q[0]), q[1], Math.max(p[2], q[2]), 1, ck); };
                const T = (m, a0, l0, ya, a1, l1, yb, r, cap, segs) => tube(m, W(a0, l0, ya), W(a1, l1, yb), r, r, segs || 8, ck, cap);
                const S = (m, a, l, y, r, sy) => { const p = W(a, l, y); sphere(m, p[0], p[1], p[2], r, ck, 1, sy || 1, true); };
                const hullM = plainM(contrast ? '#ffffff' : '#2f5f86'), band = plainM(contrast ? '#ffffff' : '#efe6cf');
                const bottom = plainM(contrast ? '#ffffff' : '#7c2b22'), deckM = plainM(contrast ? '#ffffff' : '#9a7652');
                const wood = woodM(), dark = plainM('#1c1712'), rope = plainM(contrast ? '#ffffff' : '#c9b48a');
                const L = 8.4, HB2 = 1.35, aC = 0.62 + HB2;     // length, half-beam; the hull's middle line (fenders inside it)
                // the hull's shape at t (0 stern .. 1 bow): half-beam at the rail and at the water, the rail's height, the keel's depth
                const hb = t => HB2 * (t < 0.45 ? 0.84 + 0.16 * Math.sin(t / 0.45 * Math.PI / 2) : Math.pow(Math.max(0, Math.cos((t - 0.45) / 0.55 * Math.PI / 2)), 0.75));
                const hw = t => (t >= 0.95 ? 0 : hb(Math.min(1, t / 0.95)) * 0.86);
                const sh = t => 1.35 + 0.7 * t * t + 0.15 * Math.pow(1 - t, 3);
                const kd = t => 0.7 * (1 - 0.55 * Math.pow(t, 3));
                const ring = t => { const g = hb(t), w = hw(t), h = sh(t), k = kd(t); return [[0, -k], [w * 0.55, -k * 0.55], [w * 0.9, -k * 0.15], [w, 0], [(w + g) / 2, h * 0.55], [g * 0.985, h * 0.84], [g, h]]; };
                const N = 16, lOf = t => -L / 2 + L * t;
                const area = P => { const u = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]], v = [P[3][0] - P[1][0], P[3][1] - P[1][1], P[3][2] - P[1][2]]; return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; };
                for (let i = 0; i < N; i++) {
                    const t0 = i / N, t1 = (i + 1) / N, r0 = ring(t0), r1 = ring(t1), l0 = lOf(t0), l1 = lOf(t1), mid = C(aC, (l0 + l1) / 2);
                    for (const sg of [-1, 1]) {
                        for (let j = 0; j + 1 < r0.length; j++) {
                            const P = [W(aC + sg * r0[j][0], l0, r0[j][1]), W(aC + sg * r1[j][0], l1, r1[j][1]), W(aC + sg * r1[j + 1][0], l1, r1[j + 1][1]), W(aC + sg * r0[j + 1][0], l0, r0[j + 1][1])];
                            if (area(P) < 1e-4) continue;           // (the stem pinches the bow's quads to lines)
                            piece(j < 3 ? bottom : j < 5 ? hullM : band, P, ck, 0, null, mid);
                        }
                        // the rail along the top of the side
                        T(wood, aC + sg * r0[6][0], l0, r0[6][1] + 0.03, aC + sg * r1[6][0], l1, r1[6][1] + 0.03, 0.055, null, 6);
                    }
                    // the deck, a bulwark's height below the rail
                    const dd0 = hb(t0) * 0.93, dd1 = hb(t1) * 0.93;
                    if (dd0 + dd1 > 0.05) piece(deckM, [W(aC - dd0, l0, sh(t0) - 0.5), W(aC + dd0, l0, sh(t0) - 0.5), W(aC + dd1, l1, sh(t1) - 0.5), W(aC - dd1, l1, sh(t1) - 0.5)], ck, 0, null, null);
                }
                // the transom across the stern, and the stem up the bow
                // (the transom in a fan from its middle: its sides curve in near the top, and fanned from a corner its
                // triangles there folded over each other)
                const rs = ring(0), tr = rs.slice().reverse().map(p => W(aC - p[0], lOf(0), p[1])).concat(rs.slice(1).map(p => W(aC + p[0], lOf(0), p[1])));
                piece(hullM, [W(aC, lOf(0), 0.4)].concat(tr, [tr[0]]), ck, 0, null, C(aC, 0));
                T(wood, aC, L / 2 * 0.93, -0.3, aC, L / 2 + 0.02, sh(1) + 0.08, 0.07, wood, 8);
                // the wheelhouse, aft of the middle: white walls, dark windows all round, a door at the back, a roof
                const dk = sh(0.27) - 0.5, wa0 = aC - 0.85, wa1 = aC + 0.85, wl0 = -2.5, wl1 = -0.8, top = dk + 2.05;
                B(band, wa0, wa1, wl0, wl1, dk, top);
                B(plainM(contrast ? '#ffffff' : '#7a3a2a'), wa0 - 0.1, wa1 + 0.1, wl0 - 0.12, wl1 + 0.12, top, top + 0.1);
                const glass = plainM(contrast ? '#000000' : '#26343e');
                for (const [l0, l1] of [[-2.25, -1.75], [-1.5, -1.05]]) for (const a of [wa0 - 0.02, wa1]) B(glass, a, a + 0.02, l0, l1, dk + 1.15, dk + 1.75);
                B(glass, wa0 + 0.2, wa0 + 0.75, wl1, wl1 + 0.02, dk + 1.15, dk + 1.75); B(glass, wa1 - 0.75, wa1 - 0.2, wl1, wl1 + 0.02, dk + 1.15, dk + 1.75);
                B(wood, aC - 0.35, aC + 0.35, wl0 - 0.02, wl0, dk, dk + 1.85);
                // the mast, forward of the wheelhouse: a crosstree, stays to the bow and stern, a pennant, and its lantern
                const ml = 0.9, mb = sh(0.6) - 0.5, mt = mb + 5.2;
                T(wood, aC, ml, mb, aC, ml, mt, 0.075, wood, 10);
                T(wood, aC - 0.75, ml, mt - 1.1, aC + 0.75, ml, mt - 1.1, 0.04, wood, 6);
                for (const [a, l, y] of [[aC, L / 2, sh(1)], [aC, -L / 2 + 0.2, sh(0) + 0.05], [aC - hb(0.5) * 0.95, 0.2, sh(0.5)], [aC + hb(0.5) * 0.95, 0.2, sh(0.5)]]) T(dark, aC, ml, mt - 0.15, a, l, y, 0.012, null, 4);
                piece(plainM(contrast ? '#ffffff' : '#c8322a'), [W(aC, ml, mt - 0.05), W(aC, ml - 0.9, mt - 0.2), W(aC, ml, mt - 0.42)], ck, 0, null, C(aC + 1, ml));
                B(ironM, aC - 0.11, aC + 0.11, ml + 0.08, ml + 0.3, mb + 2.75, mb + 2.79);
                S(glow(contrast ? '#ffff66' : '#ffd27a'), aC, ml + 0.19, mb + 2.62, 0.09, 1.3);
                B(ironM, aC - 0.1, aC + 0.1, ml + 0.09, ml + 0.29, mb + 2.47, mb + 2.5);
                // on deck: crates of silver fish forward, a heap of nets with orange floats aft
                const silver = plainM(contrast ? '#ffffff' : '#b9c6cc');
                for (const [a, l, h] of [[-0.42, 1.75, 0], [0.18, 1.75, 0], [-0.12, 2.35, 0], [0.4, 2.4, 0], [-0.1, 1.95, 0.36]]) {
                    const y = sh(0.5 + l / L) - 0.5 + h;
                    B(wood, aC + a - 0.25, aC + a + 0.25, l - 0.22, l + 0.22, y, y + 0.33);
                    B(silver, aC + a - 0.22, aC + a + 0.22, l - 0.19, l + 0.19, y + 0.33, y + 0.36);
                }
                const netM = plainM(contrast ? '#ffffff' : '#35503f'), floatM = plainM(contrast ? '#ffffff' : '#e8702a');
                for (const [a, l, r] of [[-0.3, -3.1, 0.42], [0.25, -3.25, 0.36], [0, -2.85, 0.3]]) S(netM, aC + a, l, sh(0.13) - 0.5 + r * 0.4, r, 0.5);
                for (const [a, l] of [[-0.45, -3.2], [0.1, -2.95], [0.45, -3.35], [-0.1, -3.45]]) S(floatM, aC + a, l, sh(0.13) - 0.5 + 0.3, 0.07);
                // fenders between the hull and the quay's edge; two bollards on the quay, mooring lines to bow and stern
                for (const l of [-0.85, 0.85]) T(plainM(contrast ? '#ffffff' : '#e4e0d4'), 0.47, l, 0.15, 0.47, l, 0.75, 0.12, plainM('#c8c4b8'), 10);
                const qy = y0 - wy;                             // the quay's top, above the water
                for (const [l, to] of [[-0.95, -3.7], [0.95, 3.5]]) {
                    const p = W(-0.28, l, 0);
                    cyl(ironM, p[0], p[2], 0.1, y0, y0 + 0.34, 10, 1, ck, ironM);
                    const ta = aC - hb((to + L / 2) / L) * 0.9, ty = sh((to + L / 2) / L) + 0.03;
                    const ma = (-0.28 + ta) / 2, ml2 = (l + to) / 2, my = (qy + 0.3 + ty) / 2 - 0.22;
                    T(rope, -0.28, l, qy + 0.3, ma, ml2, my, 0.02, null, 5);
                    T(rope, ma, ml2, my, ta, to, ty, 0.02, null, 5);
                }
                // the gangplank from the quay up over the rail: pale boards with cleats across them, a beam along each
                // edge, a rope rail each side on two posts
                const g0 = [-0.6, qy + 0.03], g1 = [aC - hb(0.5) + 0.35, sh(0.5) + 0.04];
                piece(deckM, [W(g0[0], -0.27, g0[1]), W(g0[0], 0.27, g0[1]), W(g1[0], 0.27, g1[1]), W(g1[0], -0.27, g1[1])], ck, 0, null, null);
                for (let i = 1; i < 6; i++) { const t = i / 6, a = g0[0] + (g1[0] - g0[0]) * t, y = g0[1] + (g1[1] - g0[1]) * t + 0.02; T(wood, a, -0.25, y, a, 0.25, y, 0.018, null, 4); }
                for (const l of [-0.27, 0.27]) {
                    T(wood, g0[0], l, g0[1] - 0.04, g1[0], l, g1[1] - 0.04, 0.045, wood, 6);
                    T(wood, g0[0] + 0.05, l, g0[1], g0[0] + 0.05, l, g0[1] + 0.85, 0.025, null, 5);
                    T(wood, g1[0] - 0.05, l, g1[1], g1[0] - 0.05, l, g1[1] + 0.8, 0.025, null, 5);
                    T(rope, g0[0] + 0.05, l, g0[1] + 0.85, g1[0] - 0.05, l, g1[1] + 0.8, 0.012, null, 4);
                }
                // (what the hull covers, a out from the quay and l along it: the tests keep it on open water)
                return { hull: [[0.62, -L / 2], [aC + HB2, L / 2]].map(p => C(p[0], p[1])) };
            },
            /**
             * A lily pond in its yard (built in three.js, not a turtle picture with its own background): still water in a ring of mossy stones, lily pads with pink flowers on it,
             * reeds and ferns along its back, a log lying out into it and a little turtle sunning itself on the log.
             */
            lilies: function (s, sp) {
                const F = sightFrame(s), rr = F.rr, R = Math.min(1.15, F.iw - 0.45), a0 = Math.min(F.along(sp.x, sp.z) + 0.15, F.iw - R - 0.3), yw = y0 + 0.035;
                const C = c => plainM(contrast ? '#ffffff' : c), stones = [plainM('#77806a'), plainM('#8a8a78'), plainM('#6a7458')];
                F.D(plainM('#4a3a28'), a0, 0, y0 + 0.012, R + 0.2, 1, 28);                                          // mud round it
                F.D(mat(tid + '/floor-shallows', '#3f7f96'), a0, 0, yw, R, 1.4, 28, [0.6, 0.78, 0.64]);               // the water
                for (let k = 0; k < 18; k++) { const t = k / 18 * Math.PI * 2 + rr() * 0.15, r = R + 0.06 + rr() * 0.05, sz = 0.12 + rr() * 0.09; F.S(stones[k % 3], a0 + Math.cos(t) * r, Math.sin(t) * r, y0 + sz * 0.22, sz, 0.55); }
                // the log, from the bank on the left out into the water, half sunk at its far end
                const lb = [a0 + 0.5, -R - 0.3, y0 + 0.13], le = [a0 - 0.05, 0.3, yw + 0.02], bark = plainM('#5a4028'), cut = plainM('#b08a5a');
                F.T(bark, lb[0], lb[1], lb[2], le[0], le[1], le[2], 0.14, 0.12, cut, 12);
                F.T(bark, a0 + 0.3, -0.6, y0 + 0.16, a0 + 0.45, -0.45, y0 + 0.34, 0.035, 0.02, cut, 6);              // a broken-off branch
                const onLog = (a, l, r) => { const da = le[0] - lb[0], dl = le[1] - lb[1], t = Math.max(0, Math.min(1, ((a - lb[0]) * da + (l - lb[1]) * dl) / (da * da + dl * dl))); return Math.hypot(a - lb[0] - da * t, l - lb[1] - dl * t) < r + 0.17; };
                // lily pads (each with its notch), pink flowers on some
                const pads = [], padM = [C('#3f8a34'), C('#4f9a3a'), C('#2f7a2e')], petal = C('#f27ab0'), petal2 = C('#ffc0dc'), heart = C('#ffd84a');
                for (let k = 0; k < 60 && pads.length < 13; k++) {
                    const t = rr() * Math.PI * 2, r = Math.sqrt(rr()) * (R - 0.18), pa = a0 + Math.cos(t) * r, pl = Math.sin(t) * r, pr = 0.1 + rr() * 0.08;
                    if (pads.some(q => Math.hypot(q[0] - pa, q[1] - pl) < q[2] + pr + 0.03) || onLog(pa, pl, pr)) continue;
                    pads.push([pa, pl, pr]);
                    const n0 = rr() * Math.PI * 2, out = [[pa, pl]];
                    for (let i = 0; i <= 14; i++) { const q = n0 + 0.3 + i / 14 * (Math.PI * 2 - 0.6); out.push([pa + Math.cos(q) * pr, pl + Math.sin(q) * pr]); }
                    F.G(padM[pads.length % 3], out, yw + 0.008 + (pads.length % 3) * 0.002, 1);
                    if (pads.length % 3 === 1) {
                        const fy = yw + 0.015;
                        for (let i = 0; i < 7; i++) { const q = i / 7 * Math.PI * 2; F.L(petal, [pa, pl, fy], [pa + Math.cos(q) * 0.1, pl + Math.sin(q) * 0.1, fy + 0.07], 0.06); }
                        for (let i = 0; i < 5; i++) { const q = i / 5 * Math.PI * 2 + 0.3; F.L(petal2, [pa, pl, fy + 0.01], [pa + Math.cos(q) * 0.05, pl + Math.sin(q) * 0.05, fy + 0.11], 0.045); }
                        F.O(heart, pa, pl, fy + 0.04, 0.025, 1);
                    }
                }
                // the turtle, sunning itself on the log, looking down it to the water
                const tt = 0.32, ta = lb[0] + (le[0] - lb[0]) * tt, tl = lb[1] + (le[1] - lb[1]) * tt, ty = lb[2] + (le[2] - lb[2]) * tt + 0.125;
                const hl = Math.hypot(le[0] - lb[0], le[1] - lb[1]), ha = (le[0] - lb[0]) / hl, hd = (le[1] - lb[1]) / hl, sa = -hd, sd = ha;
                const shell = C('#5a6a2a'), scute = C('#7a8a3a'), rim = C('#c8b46a'), skin = C('#8a9a4a');
                F.O(rim, ta, tl, ty + 0.035, 0.2, 0.2);
                F.O(shell, ta, tl, ty + 0.05, 0.185, 0.55);
                for (const k of [-0.07, 0, 0.07]) F.O(scute, ta + ha * k, tl + hd * k, ty + 0.145 - Math.abs(k) * 0.25, 0.045, 0.35);
                F.T(skin, ta + ha * 0.15, tl + hd * 0.15, ty + 0.05, ta + ha * 0.24, tl + hd * 0.24, ty + 0.09, 0.035, 0.03, null, 6);    // its neck
                F.O(skin, ta + ha * 0.27, tl + hd * 0.27, ty + 0.1, 0.05, 0.85);                                                        // its head
                for (const sg of [-1, 1]) F.O(plainM('#141414'), ta + ha * 0.3 + sa * sg * 0.032, tl + hd * 0.3 + sd * sg * 0.032, ty + 0.115, 0.01, 1);
                for (const [f, sg] of [[0.1, -1], [0.1, 1], [-0.1, -1], [-0.1, 1]]) F.O(skin, ta + ha * f + sa * sg * 0.11, tl + hd * f + sd * sg * 0.11, ty - 0.03, 0.05, 0.45);
                F.K(skin, ta - ha * 0.17, tl - hd * 0.17, ty + 0.04, ta - ha * 0.25, tl - hd * 0.25, ty + 0.02, 0.025, 5);              // its tail
                // reeds and bulrushes along its back, ferns at its back corners
                const reed = C('#5a8a3a'), rush = C('#5a3a20'), fern = C('#3f7a32');
                for (let i = 0; i < 10; i++) {
                    const q = -1.2 + i * 0.27 + rr() * 0.1, a = a0 + Math.cos(q) * (R + 0.12), l = Math.sin(q) * (R + 0.12), h = 0.65 + rr() * 0.5, lean = (rr() - 0.5) * 0.12;
                    F.K(reed, a, l, y0, a + lean, l + lean, y0 + h, 0.022, 5);
                    if (i % 3 === 0) F.T(rush, a + lean * 0.75, l + lean * 0.75, y0 + h * 0.72, a + lean * 0.88, l + lean * 0.88, y0 + h * 0.86, 0.03, 0.03, rush, 6);
                }
                for (const sg of [-1, 1]) {
                    const fa = a0 + R * 0.55, fl = sg * (R + 0.05);
                    for (let i = 0; i < 7; i++) { const q = i / 7 * Math.PI * 2, len = 0.35 + rr() * 0.1; F.L(fern, [fa, fl, y0 + 0.04], [fa + Math.cos(q) * len, fl + Math.sin(q) * len, y0 + 0.3 + rr() * 0.12], 0.15); }
                }
                return {};
            },
            /**
             * A rock pool at the back of its grotto (its picture was a whole scene): sea water in a raised rocky basin
             * with low rocks round its front to see in over, boulders piled behind it against the cave wall and a big
             * orange starfish clinging to one, turned to you; a starfish in the water, sea anemones, a little crab on a
             * rock, weed at the back.
             */
            starfish: function (s, sp) {
                const F = sightFrame(s), rr = F.rr, R = 0.62, a0 = Math.max(-0.3, Math.min(F.along(sp.x, sp.z) - 0.15, F.iw - rough - R - 0.9)), yw = y0 + 0.34, rk = rockM();
                const C = c => plainM(contrast ? '#ffffff' : c), orange = C('#f07a2a'), orange2 = C('#ffa050');
                F.C(rk, a0, 0, R + 0.04, y0, yw - 0.004, null, 24);
                F.D(mat(tid + '/floor-shallows', '#3f7f96'), a0, 0, yw, R + 0.02, 1.2, 24);
                for (let k = 0; k < 16; k++) { const t = k / 16 * Math.PI * 2 + rr() * 0.12, sz = 0.12 + 0.12 * Math.max(0, Math.cos(t)) + rr() * 0.05; F.S(rk, a0 + Math.cos(t) * (R + 0.07), Math.sin(t) * (R + 0.07), yw - 0.05 + sz * 0.3, sz, 0.8); }
                const ba = a0 + R + 0.45;
                for (const [dl, r] of [[-0.62, 0.36], [0.05, 0.42], [0.68, 0.34]]) F.S(rk, ba, dl, y0 + r * 0.85, r, 0.95);
                const star = (a, l, y, r1, r2, rot, m) => { const pts = []; for (let k = 0; k < 10; k++) { const t = rot + k * Math.PI / 5, r = k % 2 ? r2 : r1; pts.push([a + Math.cos(t) * r, l + Math.sin(t) * r]); } F.G(m, pts, y, 1); };
                /** A starfish standing up on a rock's face, turned to you (leaning back by `lean` as it rises); both sides. */
                const vstar = (a, l, y, r1, r2, lean, m) => {
                    const c = F.W(a, l, y), col = litOr(c[0], c[1], c[2], -F.ax[0], 0.4, -F.ax[2], F.ck, 1), pts = [];
                    for (let k = 0; k < 10; k++) { const t = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? r2 : r1, dy = Math.sin(t) * r; pts.push(F.W(a + dy * lean, l + Math.cos(t) * r, y + dy)); }
                    const vc = m.b.vert(c[0], c[1], c[2], 0, 0, col), vs = pts.map(p => m.b.vert(p[0], p[1], p[2], 0, 0, col));
                    for (let k = 0; k < 10; k++) { const j = (k + 1) % 10; m.b.tri(vc, vs[k], vs[j]); m.b.tri(vc, vs[j], vs[k]); }
                };
                vstar(ba - 0.31, 0.05, y0 + 0.64, 0.16, 0.065, 0.75, orange); vstar(ba - 0.325, 0.05, y0 + 0.64, 0.1, 0.04, 0.75, orange2);
                // a flat rock at the front of the basin on each side: a starfish on one, a crab on the other
                const fl = [a0 - R * 0.7, -R * 0.74], fr = [a0 - R * 0.6, R * 0.82];
                F.O(rk, fl[0], fl[1], y0 + 0.2, 0.26, 0.42);
                star(fl[0], fl[1], y0 + 0.315, 0.12, 0.05, 0.3, orange); star(fl[0], fl[1], y0 + 0.322, 0.075, 0.032, 0.3, orange2);
                star(a0 + 0.2, -0.12, yw + 0.006, 0.1, 0.04, 1.1, orange); star(a0 + 0.2, -0.12, yw + 0.012, 0.062, 0.026, 1.1, orange2);
                F.O(rk, fr[0], fr[1], y0 + 0.18, 0.24, 0.45);
                const cy = y0 + 0.18 + 0.24 * 0.45, crab = C('#d8432a');
                F.O(crab, fr[0], fr[1], cy + 0.04, 0.085, 0.5);
                for (const sg of [-1, 1]) {
                    for (let k = 0; k < 3; k++) F.T(crab, fr[0] - 0.03 + k * 0.04, fr[1] + sg * 0.07, cy + 0.04, fr[0] - 0.05 + k * 0.06, fr[1] + sg * 0.15, cy + 0.003, 0.012, 0.008, null, 4);
                    F.T(crab, fr[0] - 0.06, fr[1] + sg * 0.05, cy + 0.05, fr[0] - 0.12, fr[1] + sg * 0.08, cy + 0.06, 0.016, 0.016, null, 5);
                    F.O(crab, fr[0] - 0.14, fr[1] + sg * 0.085, cy + 0.065, 0.035, 0.75);                      // a claw
                    F.T(crab, fr[0] - 0.06, fr[1] + sg * 0.03, cy + 0.07, fr[0] - 0.07, fr[1] + sg * 0.035, cy + 0.11, 0.007, 0.007, null, 4);
                    F.O(plainM('#141414'), fr[0] - 0.07, fr[1] + sg * 0.035, cy + 0.115, 0.014, 1);             // an eye on its stalk
                }
                // sea anemones in the water, weed at the back
                for (const [da, dl, c] of [[0.1, 0.35, '#e85a9a'], [-0.25, 0.05, '#8ad84a'], [0.35, -0.4, '#b05ae8']]) {
                    const a = a0 + da, m = C(c);
                    F.C(m, a, dl, 0.045, yw - 0.04, yw + 0.04, m, 10);
                    for (let k = 0; k < 9; k++) { const q = k / 9 * Math.PI * 2; F.K(m, a + Math.cos(q) * 0.03, dl + Math.sin(q) * 0.03, yw + 0.035, a + Math.cos(q) * 0.09, dl + Math.sin(q) * 0.09, yw + 0.1, 0.012, 4); }
                }
                const weed = C('#3f7a4a');
                for (const [dl, h] of [[-0.45, 0.4], [-0.2, 0.3], [0.5, 0.36]]) F.L(weed, [a0 + R - 0.1, dl, yw], [a0 + R - 0.05, dl + 0.05, yw + h], 0.07);
                return {};
            },
            /**
             * Glow worms under a rocky overhang at the back of their grotto (its picture was a whole scene): a ledge of
             * rock on two rough pillars, and under it dozens of fine threads hung with glowing beads, like stars.
             */
            glowworms: function (s, sp) {
                const F = sightFrame(s), rr = F.rr, rk = rockM(), a1 = F.iw - rough - 0.05, a0 = Math.max(0.45, F.along(sp.x, sp.z) - 0.55), yo = y0 + Math.min(2.45, H - 0.9);
                for (const sg of [-1, 1]) { F.K(rk, a0 + 0.45, sg * 1.2, y0, a0 + 0.5, sg * 1.12, yo + 0.1, 0.4, 9); F.S(rk, a0 + 0.42, sg * 1.25, y0 + 0.15, 0.42, 0.55); }
                for (let i = 0; i < 9; i++) { const l = -1.3 + i * 0.325; F.S(rk, a0 + 0.3 + rr() * 0.25, l, yo + 0.12, 0.5 + rr() * 0.15, 0.4); F.S(rk, a1 - 0.3, l, yo + 0.25, 0.45, 0.6); }
                const line = glow('#9ff8e8'), beads = [glow('#6fffd8'), glow('#4fd8ff')], n = contrast ? 12 : 64;
                for (let k = 0; k < n; k++) {
                    const a = a0 + 0.05 + rr() * (a1 - a0 - 0.2), l = -1.1 + rr() * 2.2, top = yo - 0.01 - rr() * 0.06, len = 0.15 + rr() * 0.55, p = F.P(a, l), nb = 2 + Math.floor(len / 0.1);
                    box(line, p[0] - 0.003, top - len, p[1] - 0.003, p[0] + 0.003, top, p[1] + 0.003, 1, F.ck, { flat: true });
                    for (let j = 1; j <= nb; j++) { const y = top - len * j / nb, r = j === nb ? 0.014 : 0.008; box(beads[k % 2], p[0] - r, y - r, p[1] - r, p[0] + r, y + r, p[1] + r, 1, F.ck, { flat: true }); }
                }
                if (api.halo && !contrast) { const p = F.P((a0 + a1) / 2, 0); api.halo(p[0], yo - 0.45, p[1], 2.4, '#4fe8c8', false); }
                return {};
            },
            /**
             * The rocket on its launch pad, out on the open ground at a rocket's real size (its picture stood on
             * nothing): a concrete pad with a flame trench, the rocket standing on its fins, two service towers with an
             * arm each reaching to it, a red light on each.
             */
            rocket: function (s, sp) {
                const F = sightFrame(s), g = sp.y != null ? sp.y : y0, at = F.along(sp.x, sp.z), hw = 2.4, base = g + 0.35, r = 0.75;
                const white = plainM(contrast ? '#ffffff' : '#f2f2f0'), red = plainM(contrast ? '#ffffff' : '#d83a2a'), dark = plainM('#2a2c30'), steel = plainM('#8a929c');
                F.B(mat(tid + '/floor-concrete', '#a8a8a8'), at - hw, at + hw, -hw, hw, g, base, { tile: 3 });
                F.B(dark, at - 0.5, at + 0.5, -hw + 0.05, hw - 0.05, base, base + 0.006);                            // the flame trench's grating
                const yb = base + 1.25, yt = yb + 7.1;
                F.C(white, at, 0, r, yb, yt, null, 24);
                for (const [y, m] of [[yb + 0.25, red], [yt - 1.6, red], [yb + 3.4, dark]]) F.C(m, at, 0, r + 0.012, y, y + 0.3, null, 24);
                F.K(red, at, 0, yt, at, 0, yt + 2.7, r, 24);                                                          // the nose cone
                F.C(dark, at, 0, r * 0.62, yb - 0.15, yb, dark, 20);
                for (const [da, dl] of [[0.32, 0], [-0.16, 0.28], [-0.16, -0.28]]) F.K(dark, at + da, dl, yb - 0.95, at + da, dl, yb - 0.1, 0.3, 14, null, true);   // its engines
                F.O(glow('#9fd8ff'), at - r + 0.02, 0, yb + 5.2, 0.2, 1, true, 16);                                   // a lit porthole
                hoop(dark, F.W(at - r + 0.04, 0, yb + 5.2), F.ax, 0.21, 0.035, 20, F.ck);
                for (let k = 0; k < 4; k++) {
                    const t = Math.PI / 4 + k * Math.PI / 2, ca = Math.cos(t), cl = Math.sin(t);
                    piece(red, [[r - 0.02, yb + 2.2], [r - 0.02, yb - 0.1], [r + 0.95, base], [r + 0.95, base + 0.55]].map(q => F.W(at + ca * q[0], cl * q[0], q[1])), F.ck, 0, null, null);
                }
                for (const sg of [-1, 1]) {
                    const tl = sg * 1.95, ta = at + 0.25, w = 0.32, TH = g + 12.4;
                    for (const [da, dl] of [[-w, -w], [-w, w], [w, -w], [w, w]]) F.T(steel, ta + da, tl + dl, base, ta + da, tl + dl, TH, 0.045, 0.045, null, 6);
                    for (let y = base + 1.2; y < TH; y += 1.2) {
                        F.B(steel, ta - w - 0.03, ta + w + 0.03, tl - w - 0.03, tl - w + 0.03, y - 0.03, y + 0.03);
                        F.B(steel, ta - w - 0.03, ta + w + 0.03, tl + w - 0.03, tl + w + 0.03, y - 0.03, y + 0.03);
                        F.B(steel, ta - w - 0.03, ta - w + 0.03, tl - w, tl + w, y - 0.03, y + 0.03);
                        F.B(steel, ta + w - 0.03, ta + w + 0.03, tl - w, tl + w, y - 0.03, y + 0.03);
                        F.T(steel, ta - w, tl - w, y - 1.2, ta - w, tl + w, y, 0.022, 0.022, null, 5);
                        F.T(steel, ta - w, tl + sg * w, y - 1.2, ta + w, tl + sg * w, y, 0.022, 0.022, null, 5);
                    }
                    for (const y of [base + 3.6, yt - 0.9]) F.B(steel, ta - 0.48, ta + 0.48, tl - 0.48, tl + 0.48, y, y + 0.06);
                    F.B(steel, at - 0.12, at + 0.12, sg > 0 ? r - 0.05 : tl + w, sg > 0 ? tl - w : -r + 0.05, yt - 0.9, yt - 0.76);   // its arm
                    F.O(glow('#ff4a3a'), ta, tl, TH + 0.12, 0.1, 1, true);
                }
                const fp = F.P(at, 0);
                sp.fxAt = { x: fp[0], z: fp[1], y: base, h: 0.5 };
                return {};
            },
            /**
             * The floating orb over its plinth out in the ruins (its picture stood on nothing): a stepped plinth of the
             * old carved stone, and over it a great golden orb bobbing slowly, two rings wheeling round it.
             */
            orb: function (s, sp) {
                const F = sightFrame(s), g = sp.y != null ? sp.y : y0, at = F.along(sp.x, sp.z) + 0.3, st = mat(tid + '/mat-alienstone', '#7a6a9a');
                for (const [w, ya, yb] of [[0.9, 0, 0.3], [0.68, 0.3, 0.58], [0.38, 0.58, 1.55], [0.52, 1.55, 1.7]]) F.B(st, at - w, at + w, -w, w, g + ya, g + yb, { tile: 1.6 });
                F.B(glow('#5fffe0'), at - 0.395, at + 0.395, -0.395, 0.395, g + 1.05, g + 1.09);
                const c = F.W(at, 0, g + 2.55), gold = plainM(contrast ? '#ffffff' : '#e8b830');
                const t1 = [F.ax[0] * 0.55, 0.83, F.ax[2] * 0.55], t2 = [F.lx[0] * 0.75, 0.66, F.lx[2] * 0.75];
                const orb = moving(c, M => ball(M(gold), c, 0.5, 1, F.ck, false, 22), { kind: 'bob', amp: 0.07, speed: 0.9 });
                moving(c, M => hoop(M(glow('#7fffe8')), c, t1, 0.82, 0.024, 48, F.ck), { kind: 'spin', axis: [0, 1, 0], speed: 0.5 }, orb);
                moving(c, M => hoop(M(plainM(contrast ? '#ffffff' : '#c8a040')), c, t2, 0.95, 0.03, 48, F.ck), { kind: 'spin', axis: [0, 1, 0], speed: -0.36 }, orb);
                if (api.halo && !contrast) api.halo(c[0], c[1], c[2], 2.2, '#ffd86a', false);
                // little glowing flowers round its foot
                const fl = [glow('#ff8ae0'), glow('#8affe0')], lf = plainM('#3f8a5a');
                for (let k = 0; k < 6; k++) {
                    const q = k / 6 * Math.PI * 2 + 0.3, a = at + Math.cos(q) * 1.15, l = Math.sin(q) * 1.15;
                    for (let i = 0; i < 4; i++) { const u = i / 4 * Math.PI * 2; F.L(lf, [a, l, g + 0.02], [a + Math.cos(u) * 0.18, l + Math.sin(u) * 0.18, g + 0.12], 0.08); }
                    F.T(lf, a, l, g, a, l, g + 0.16, 0.008, 0.008, null, 4);
                    F.O(fl[k % 2], a, l, g + 0.18, 0.05, 1, true);
                }
                return {};
            },
            /**
             * Welcome balloons at a garden gate (never a gate standing alone in the middle of the yard): the
             * gate stands in the hedge at the end of its alcove between two brick posts, the way on through the hedge
             * behind it. Where the alcove ends in a low garden wall instead (no way through it: more than half of them)
             * the two posts stand against the wall with no gate, the garden decked out for a welcome. Streamers swag
             * from post to post and a bunch of balloons tied to each post sways on its strings.
             */
            balloons: function (s, sp) {
                const F = sightFrame(s), back = F.iw, pa = back - rough * 1.3 - trimD - 0.2, gw = Math.min(0.85, back - rough * 1.7 - trimD - 0.24);
                const brick = mat(tid + '/mat-bricks', '#a85a3a'), cap = plainM('#d8d4c8'), paint = plainM(contrast ? '#ffffff' : '#f2efe6'), iron = plainM('#2a2622');
                const low = placedOverlooks.some(o => o.x === s.x && o.y === s.y && o.s === s.dir);
                if (!low) F.B(plainM('#14261a'), back - rough - 0.04, back + 0.02, -gw + 0.17, gw - 0.17, y0, y0 + 1.9);
                for (const sg of [-1, 1]) {
                    F.B(brick, pa - 0.17, pa + 0.17, sg * gw - 0.17, sg * gw + 0.17, y0, y0 + 1.75, { tile: 0.9 });
                    F.B(cap, pa - 0.2, pa + 0.2, sg * gw - 0.2, sg * gw + 0.2, y0 + 1.75, y0 + 1.82);
                    F.O(cap, pa, sg * gw, y0 + 1.92, 0.1, 1);
                    if (low) continue;
                    // a leaf of the gate: white palings rising to the middle, shut, on two hinges
                    const l0 = sg * (gw - 0.18), l1 = sg * 0.015, lo = Math.min(l0, l1), hi = Math.max(l0, l1);
                    for (const y of [0.18, 0.82]) F.B(paint, pa - 0.03, pa + 0.03, lo, hi, y0 + y, y0 + y + 0.08);
                    for (let i = 0; i < 6; i++) {
                        const t = (i + 0.5) / 6, l = l0 + (l1 - l0) * t, ph = y0 + 1.0 + 0.16 * Math.sin(t * Math.PI / 2);
                        F.B(paint, pa - 0.02, pa + 0.02, l - 0.034, l + 0.034, y0 + 0.08, ph);
                        F.K(paint, pa, l, ph, pa, l, ph + 0.07, 0.04, 4);
                    }
                    for (const y of [0.2, 0.84]) F.B(iron, pa - 0.04, pa + 0.04, l0 - 0.05, l0 + 0.05, y0 + y, y0 + y + 0.05);
                }
                if (!low) F.B(iron, pa - 0.045, pa + 0.045, -0.05, 0.05, y0 + 0.62, y0 + 0.68);                       // the latch
                const ribbons = [plainM('#e85aa8'), plainM('#3a8ae8')];
                for (const [k, ra, sag] of [[0, pa - 0.2, 0.32], [1, pa - 0.24, 0.24]]) {
                    let prev = null;
                    for (let i = 0; i <= 10; i++) { const t = i / 10, l = -gw + 2 * gw * t, y = y0 + 1.68 - Math.sin(t * Math.PI) * sag; if (prev) F.T(ribbons[k], ra, prev[0], prev[1], ra, l, y, 0.014, 0.014, null, 4); prev = [l, y]; }
                }
                for (const sg of [-1, 1]) for (const [k, dl] of [[0, -0.05], [1, 0.05]]) F.L(ribbons[k], [pa - 0.2, sg * gw + dl, y0 + 1.66], [pa - 0.24, sg * gw + dl * 2, y0 + 1.1], 0.05);
                // a bunch of balloons tied to each post, swaying on their strings
                const cols = ['#e8344a', '#f2c42a', '#3a8ae8', '#4ac84a', '#e85aa8', '#9a5ae8'].map(c => plainM(contrast ? '#ffffff' : c)), str = plainM('#e8e8e8');
                for (const sg of [-1, 1]) {
                    const tie = F.W(pa - 0.12, sg * (gw - 0.08), y0 + 1.7);
                    moving(tie, M => {
                        [[0.05, -0.05, 0.85], [-0.12, 0.2, 1.06], [0.14, 0.2, 0.8], [-0.04, -0.22, 1.14]].forEach((q, i) => {
                            const r = 0.2, sy = 1.18, m = cols[(i + (sg > 0 ? 3 : 0)) % 6], b = F.W(pa - 0.12 + q[0], sg * (gw - 0.08 + q[1]), y0 + 1.7 + q[2]), knot = [b[0], b[1] - r * sy - 0.035, b[2]];
                            ball(M(m), b, r, sy, F.ck, false, 14);
                            cone(M(m), knot, [b[0], b[1] - r * sy + 0.02, b[2]], 0.03, 6, F.ck);
                            tube(M(str), tie, knot, 0.005, 0.005, 4, F.ck);
                        });
                    }, { kind: 'swing', axis: F.ax, amp: 0.1, speed: 0.9, off: sg, axis2: F.lx, amp2: 0.07, speed2: 0.65 });
                }
                return {};
            },
            /**
             * The stables at the back of their yard (its picture was a whole scene): an open-fronted timber stable under
             * a sloping roof, straw on its floor, hay bales stacked in one stall and a manger of hay on legs in the other,
             * a saddle on its front rail, a lantern on a hook, a bucket and a pitchfork.
             */
            stables: function (s, sp) {
                const F = sightFrame(s), iw = F.iw, ab = iw - 0.12, af = Math.max(-0.3, ab - 1.7), hw = Math.min(1.75, iw - 0.12), ua = DX[s.dir] !== 0 ? 'x' : 'z';
                const wood = mat(tid + '/mat-darkwood', '#5a3a22'), straw = mat(tid + '/floor-straw', '#c8a860'), hay = plainM(contrast ? '#ffffff' : '#d8b860'), twine = plainM('#7a5a2a');
                const iron = plainM('#2a2622'), yf = y0 + 2.35, yb = y0 + 2.95, k = (yb - yf) / (ab - af);
                F.B(wood, ab - 0.075, ab + 0.005, -hw - 0.005, hw + 0.005, y0, yb, { tile: 1.2 });                      // its back wall (its back 5 mm off the side of a low wall's post that can stand by it: in one plane, the two showed through each other)
                for (const sg of [-1, 1]) piece(wood, [F.W(af, sg * hw, y0), F.W(ab, sg * hw, y0), F.W(ab, sg * hw, yb), F.W(af, sg * hw, yf)], F.ck, 1.2, ua, null);
                // (its posts up under the lintel; they, the lintel and the back wall a few millimetres out past the side walls:
                // flush with them, their faces were one, in stripes)
                for (const l of [-hw + 0.07, 0, hw - 0.07]) F.B(wood, af, af + 0.14, l - 0.07 - (l < 0 ? 0.005 : 0), l + 0.07 + (l > 0 ? 0.005 : 0), y0, yf - 0.18);   // its posts
                F.B(wood, af - 0.02, af + 0.16, -hw - 0.005, hw + 0.005, yf - 0.18, yf);                               // the lintel
                piece(wood, [F.W(af - 0.4, -hw - 0.15, yf - 0.4 * k), F.W(af - 0.4, hw + 0.15, yf - 0.4 * k), F.W(ab + 0.12, hw + 0.15, yb + 0.12 * k), F.W(ab + 0.12, -hw - 0.15, yb + 0.12 * k)], F.ck, 1.2, ua === 'x' ? 'z' : 'x', null);
                F.B(wood, af - 0.44, af - 0.36, -hw - 0.15, hw + 0.15, yf - 0.4 * k - 0.12, yf - 0.4 * k + 0.01);      // the roof's fascia
                F.B(straw, af + 0.14, ab - 0.08, -hw + 0.02, hw - 0.02, y0, y0 + 0.02, { tile: 1.5 });
                F.B(wood, ab - 1.25, ab - 0.08, -0.04, 0.04, y0, y0 + 1.3);                                            // the stalls' divider
                const bale = (a0, a1, l0, l1, ya) => { F.B(hay, a0, a1, l0, l1, ya, ya + 0.38); for (const t of [0.3, 0.7]) { const l = l0 + (l1 - l0) * t; F.B(twine, a0 - 0.006, a1 + 0.006, l - 0.012, l + 0.012, ya - 0.004, ya + 0.386); } };
                bale(ab - 0.6, ab - 0.14, -hw + 0.1, -hw + 1.0, y0 + 0.02);
                bale(ab - 1.12, ab - 0.66, -hw + 0.1, -hw + 1.0, y0 + 0.02);
                bale(ab - 0.86, ab - 0.4, -hw + 0.16, -hw + 1.06, y0 + 0.4);
                // a manger on legs against the back wall, hay heaped in it, a rack of slats over it
                const m0 = 0.35, m1 = hw - 0.25;
                F.B(wood, ab - 0.5, ab - 0.08, m0, m1, y0 + 0.5, y0 + 0.56);                                          // its bottom
                F.B(wood, ab - 0.5, ab - 0.44, m0, m1, y0 + 0.56, y0 + 0.92);                                         // its front board
                for (const l of [m0, m1 - 0.06]) F.B(wood, ab - 0.5, ab - 0.08, l, l + 0.06, y0 + 0.56, y0 + 0.92);   // its ends
                for (const l of [m0 + 0.06, m1 - 0.06]) F.B(wood, ab - 0.5, ab - 0.42, l - 0.04, l + 0.04, y0, y0 + 0.5);   // its legs
                for (let l = m0 + 0.2; l <= m1 - 0.19; l += 0.24) F.S(hay, ab - 0.27, l, y0 + 0.86, 0.2, 0.7);
                for (let l = m0 + 0.06; l < m1 - 0.03; l += 0.1) F.T(wood, ab - 0.44, l, y0 + 0.92, ab - 0.1, l, y0 + 1.5, 0.022, 0.022, null, 4);
                F.B(wood, ab - 0.47, ab - 0.41, m0, m1, y0 + 1.46, y0 + 1.52);                                        // the rack's top rail
                // the saddle on the front rail, on its red blanket, the stirrups hanging
                const rl = -hw / 2, ra = af + 0.07, red = plainM(contrast ? '#ffffff' : '#a8202a'), leather = plainM('#7a4a2a'), strap = plainM('#4a2a18');
                F.B(wood, af + 0.02, af + 0.12, -hw + 0.14, -0.07, y0 + 0.98, y0 + 1.06);
                F.B(red, af - 0.02, af + 0.16, rl - 0.32, rl + 0.32, y0 + 1.06, y0 + 1.075);
                for (const a of [af - 0.035, af + 0.16]) F.B(red, a, a + 0.015, rl - 0.32, rl + 0.32, y0 + 0.66, y0 + 1.075);
                F.O(leather, ra, rl, y0 + 1.1, 0.26, 0.3);
                F.O(leather, ra, rl - 0.22, y0 + 1.17, 0.09, 0.9);
                F.O(leather, ra, rl + 0.2, y0 + 1.16, 0.12, 0.6);
                for (const a of [af - 0.055, af + 0.19]) F.B(leather, a, a + 0.02, rl - 0.2, rl + 0.12, y0 + 0.7, y0 + 1.08);
                for (const sg of [-1, 1]) { const a = sg < 0 ? af - 0.07 : af + 0.22; F.B(strap, a - 0.005, a + 0.005, rl - 0.04, rl - 0.01, y0 + 0.5, y0 + 0.75); hoop(iron, F.W(a, rl - 0.025, y0 + 0.45), F.ax, 0.06, 0.012, 12, F.ck); }
                // a lantern hung on a hook on the middle post
                F.T(iron, af, 0, y0 + 2.05, af - 0.14, 0, y0 + 2.05, 0.012, 0.012, null, 4);
                F.C(iron, af - 0.14, 0, 0.07, y0 + 1.68, y0 + 1.71, iron, 8);
                F.C(glow('#ffd27a'), af - 0.14, 0, 0.055, y0 + 1.71, y0 + 1.86, null, 8);
                F.K(iron, af - 0.14, 0, y0 + 1.86, af - 0.14, 0, y0 + 1.95, 0.075, 8);
                hoop(iron, F.W(af - 0.14, 0, y0 + 2.0), F.ax, 0.04, 0.008, 10, F.ck);
                if (api.halo && !contrast) { const p = F.P(af - 0.14, 0); api.halo(p[0], y0 + 1.78, p[1], 1.1, '#ffb860', true); }
                // a bucket by the right post, a pitchfork leant on the wall
                F.C(woodM(), af + 0.45, hw - 0.4, 0.15, y0 + 0.02, y0 + 0.32, null, 12);
                for (const y of [0.08, 0.26]) F.C(iron, af + 0.45, hw - 0.4, 0.155, y0 + y, y0 + y + 0.02, null, 12);
                F.T(woodM(), af + 0.55, hw - 0.1, y0 + 0.03, af + 0.8, hw - 0.06, y0 + 1.6, 0.017, 0.017, null, 5);
                for (const dl of [-0.05, 0, 0.05]) F.K(iron, af + 0.8, hw - 0.06 + dl, y0 + 1.58, af + 0.83, hw - 0.06 + dl, y0 + 1.86, 0.01, 4);
                return {};
            }
        };
        /**
         * A front built in the wall a landmark stands by (`set`), at the harbour: u along the wall from the landmark's
         * corner, v out from it.
         */
        const SETS = {
            /** The shell shop: a blue door, a window with shells on its shelf, a striped awning over both. */
            shop: function (S) {
                const wood = woodM(), dark = plainM('#2a2018');
                // (the jambs up to the head and the window rails between its jambs, not through them: in one plane, their faces
                // showed through each other)
                S.B(wood, 1.42, 1.54, 0, 0.1, y0, y0 + 2.1); S.B(wood, 2.46, 2.58, 0, 0.1, y0, y0 + 2.1); S.B(wood, 1.42, 2.58, 0, 0.1, y0 + 2.1, y0 + 2.22);
                S.B(plainM(contrast ? '#ffffff' : '#2f7f9a'), 1.54, 2.46, 0, 0.05, y0, y0 + 2.1);
                for (let i = 1; i < 4; i++) S.B(dark, 1.54 + i * 0.23 - 0.01, 1.54 + i * 0.23 + 0.01, 0.05, 0.06, y0 + 0.05, y0 + 2.05);
                S.S(plainM(contrast ? '#ffffff' : '#c8a040'), 2.33, 0.09, y0 + 1.0, 0.04);
                // the window: a frame, pale glass, a shelf of shells
                S.B(plainM(contrast ? '#000000' : '#9cc4cc'), 2.75, 3.32, 0, 0.02, y0 + 0.95, y0 + 1.85);
                for (const [u0, u1, ya, yb] of [[2.69, 2.75, 0.89, 1.91], [3.32, 3.38, 0.89, 1.91], [2.75, 3.32, 0.89, 0.95], [2.75, 3.32, 1.85, 1.91], [3.02, 3.05, 0.95, 1.85]]) S.B(wood, u0, u1, 0, 0.07, y0 + ya, y0 + yb);
                S.B(wood, 2.66, 3.41, 0, 0.16, y0 + 0.85, y0 + 0.9);
                [['#f0b8b0', 2.85], ['#fff0d8', 3.0], ['#f2c070', 3.18]].forEach(([c, u]) => S.S(plainM(contrast ? '#ffffff' : c), u, 0.1, y0 + 0.95, 0.055));
                // the awning: red and cream stripes sloping out over the door and the window, on two iron arms
                const ya = y0 + 2.52, yb = y0 + 2.2, vo = 0.82, n = 7, u0 = 1.34, u1 = 3.46, w = (u1 - u0) / n;
                for (let i = 0; i < n; i++) {
                    const m = plainM(contrast ? '#ffffff' : (i % 2 ? '#f2e6c8' : '#c8322a'));
                    const a = u0 + i * w, b = a + w;
                    piece(m, [S.W(a, 0.02, ya), S.W(b, 0.02, ya), S.W(b, vo, yb), S.W(a, vo, yb)], S.ck, 0);
                    piece(m, [S.W(a, vo, yb), S.W(b, vo, yb), S.W(b, vo, yb - 0.16), S.W(a, vo, yb - 0.16)], S.ck, 0, null, S.behind);
                }
                for (const u of [u0 + 0.05, u1 - 0.05]) S.T(ironM, u, 0.02, y0 + 2.02, u, vo - 0.04, yb + 0.02, 0.015);
            },
            /** The tavern: a heavy door under a lantern, a warm lit window, a sign with a tankard on an iron arm. */
            tavern: function (S) {
                const wood = woodM(), dark = plainM('#1e140c');
                // (as the shop: the jambs up to the head, the window rails and cross bar between the uprights)
                S.B(wood, 1.48, 1.6, 0, 0.1, y0, y0 + 2.14); S.B(wood, 2.58, 2.7, 0, 0.1, y0, y0 + 2.14); S.B(wood, 1.48, 2.7, 0, 0.1, y0 + 2.14, y0 + 2.26);
                S.B(plainM(contrast ? '#ffffff' : '#5a3420'), 1.6, 2.58, 0, 0.05, y0, y0 + 2.14);
                for (const y of [0.35, 1.0, 1.7]) S.B(ironM, 1.62, 2.4, 0.05, 0.07, y0 + y, y0 + y + 0.07);
                S.S(ironM, 2.45, 0.1, y0 + 1.05, 0.045);
                // a lantern on a bracket over the door
                S.B(ironM, 2.1, 2.14, 0, 0.34, y0 + 2.48, y0 + 2.52);
                S.B(ironM, 2.06, 2.18, 0.26, 0.4, y0 + 2.34, y0 + 2.4);
                S.S(glow(contrast ? '#ffff66' : '#ffd27a'), 2.12, 0.33, y0 + 2.25, 0.08, 1.3, true);
                // a warm window
                // (lamplight inside: bright enough to read as glass, not a shut brown shutter)
                S.B(glow(contrast ? '#ffff66' : '#ffcf6e'), 2.9, 3.36, 0, 0.02, y0 + 1.0, y0 + 1.8);
                for (const [u0, u1, ya, yb] of [[2.84, 2.9, 0.94, 1.86], [3.36, 3.42, 0.94, 1.86], [2.9, 3.36, 0.94, 1.0], [2.9, 3.36, 1.8, 1.86], [3.11, 3.15, 1.0, 1.8], [2.9, 3.11, 1.38, 1.42], [3.15, 3.36, 1.38, 1.42]]) S.B(wood, u0, u1, 0, 0.06, y0 + ya, y0 + yb);
                // the sign: an iron arm out from the wall, a board hung from it, a golden tankard painted on both sides
                S.B(ironM, 3.0, 3.04, 0, 0.95, y0 + 2.9, y0 + 2.95);
                for (const v of [0.35, 0.85]) S.B(ironM, 3.01, 3.03, v - 0.01, v + 0.01, y0 + 2.72, y0 + 2.9);
                S.B(wood, 2.99, 3.05, 0.25, 0.95, y0 + 2.2, y0 + 2.72);
                for (const uu of [2.97, 3.05]) { S.B(plainM(contrast ? '#000000' : '#e8b830'), uu, uu + 0.02, 0.48, 0.7, y0 + 2.3, y0 + 2.58); S.B(plainM(contrast ? '#000000' : '#f4f0e0'), uu, uu + 0.02, 0.47, 0.71, y0 + 2.58, y0 + 2.64); S.B(plainM(contrast ? '#000000' : '#e8b830'), uu, uu + 0.02, 0.7, 0.78, y0 + 2.36, y0 + 2.5); }
            }
        };

        // --- where the cut-outs stand (world.js puts them there) -------------------------------------------------
        const taken = [];               // spots (metres) already used by lamps, props and the cut-outs
        lamps.forEach(l => taken.push([l.x, l.z, FLOOR_LAMPS.indexOf(lampKind) >= 0 ? 0.8 : 0.5]));
        const spots = { landmarks: {}, ends: [], sights: [], exit: null, gate: null };
        spots.paintings = paintings;       // (every painting hung, filled in as the build goes: pickPainting)
        spots.seesCells = seesCells;
        // (what moves of the landmarks, and the flag on the tower top, { tick(t, dt, calm) }: js/render/world.js ticks
        // them; beside spots.movers, which are the travel scenes' own)
        const lmParts = [];
        spots.lmParts = lmParts;
        // Landmarks (squeaking bats hang from the ceiling, bees fly round their hive, never on or in the ground): each
        // stands, hangs or lies as that
        // thing would there (data/themes/*.js landmarks[id].mount, js/maze/decorator.js mountOf), on or under what holds
        // it up there (landmarks[id].stand, decorator.js standOf: LM_PLACE below places it, LM_BUILDS further down builds
        // it). 'ground' (and no mount) on the floor in the square's front corner; 'air' floating; 'raised' up on a
        // table; 'tree' on its own trunk (`perch`) or a tree's branch or bough (its stand); 'ceiling' hung from a joist
        // or a ledge of the rock roof; 'flat' set in the floor; 'wall', 'shelf', 'hearth' against a wall at their real
        // size (lmPlans); 'far' out on the open ground beyond the corner at its real size (below, once everything else
        // has its place); `build`: made here in 3D with no picture (a hammock, a leak's bucket, a waterfall, a radar
        // dish). Nothing stands on a plinth. world.js stands each picture as spots.landmarks[id] says (h: its height; top:
        // hung from there; face, range: how far it turns to you; swing, rock, vane, pendulum, fan, smoke, notes: how it
        // moves; copies: more of them about it; fxAt: where its water, steam or fire comes from; fx: its effect here when
        // not its own); a `built` one has no picture.
        const lmBuilds = [], farLms = [];
        const cornerH = Math.min(H - 0.5, look.outdoor ? 2.6 : 2.2);       // (in the corner: under the wall tops)
        const roofAt = (x, z) => y0 + H - (ceilRough ? ceilB(x, z) : 0);
        const joistH = kit.beams ? Math.max(0.12, kit.beams.h - 0.04) : 0;
        // (the spot, in metres from the square's middle along the way in and toward its corner; the furthest into that
        // corner a stand's foot goes, clear of the walls' rock and hedges)
        const lmOff = 2 - kit.square - 0.72, lmPocket = 2 - kit.square - 2 * rough - (hedge ? 0.15 : 0) - 0.1;
        /** A landmark picture's height: its real size, under maxH and no wider than maxW (as world.js fits it). */
        const fitLm = (id, maxH, maxW) => { let hh = Math.min(realH(id), maxH); const w = hh * artAspect(id); if (w > maxW) hh *= maxW / w; return hh; };
        /** Hung by its loop from a hook at hookY over (x, z) (the loop's top is a little under its picture's top). */
        const hangAt = (B, x, z, hookY, hh, range) => {
            Object.assign(B.sp, { x: x, z: z, top: hookY + 0.03 * hh, h: hh, maxH: hh, maxW: hh * artAspect(B.id) + 0.02, face: B.face, range: range, shadow: look.outdoor ? y0 : false, bob: 0 });
            if (B.lm.swing) B.sp.swing = B.lm.swing;
            B.hang = [x, hookY, z];
        };
        /** Standing (or perched: `grip`, how far up its picture its feet are) on something whose top is at y. */
        const standOn = (B, x, z, y, hh, range, grip) => {
            Object.assign(B.sp, { x: x, z: z, y: y - (grip || 0) * hh, h: hh, maxH: hh, maxW: hh * artAspect(B.id) + 0.02, face: B.face, range: range, shadow: false, bob: 0.008 });
            B.hold = [x, y, z];
        };
        /** Out over the open water beside the corner (the harbour; local metres), or null. */
        const seaward = B => {
            if (!HB || !ground) return null;
            const j = B.j, isSea = (dx, dy) => { const k = key(j.x + dx, j.y + dy); return !cells.has(k) && ground.get(k) === OPEN; };
            if (isSea(DX[B.hd] + DX[B.sd], DY[B.hd] + DY[B.sd])) return [2.45, 2.45];
            if (isSea(DX[B.hd], DY[B.hd])) return [2.5, lmOff];
            if (isSea(DX[B.sd], DY[B.sd])) return [lmOff, 2.5];
            return null;
        };
        /** A tree deep in the corner, a limb from it crossing in front of you under (or over) the spot at height y. */
        const treeAt = (B, y) => {
            const T = B.at(lmPocket - 0.2, lmPocket - 0.2);
            B.tree = { T: T, y: y, A: B.at(lmOff + 0.3, lmOff - 0.3), C: B.at(lmOff - 0.32, lmOff + 0.32) };
            taken.push([T[0], T[1], 0.45]);
        };
        const coopHalf = 0.25;
        const LM_PLACE = {
            // --- what pictures stand on or hang from (stands) ---
            /** A post in the corner, its arm out over the spot, the thing hung from the arm's end. */
            post: B => {
                const hh = fitLm(B.id, 1.6, 1.1), S = B.at(lmOff, lmOff), p = B.at(lmPocket - 0.1, lmPocket - 0.1);
                const armY = y0 + Math.min(H - 0.2, Math.max(2.05, hh + 1.05));
                hangAt(B, S[0], S[1], armY - 0.06, hh, 0.45);
                Object.assign(B, { post: p, armY: armY });
                taken.push([p[0], p[1], 0.3]);
            },
            /** Gulls on a cast-iron mooring bollard at the quay's edge. */
            bitt: B => {
                const S = B.at(lmOff, lmOff), top = y0 + 0.55;
                standOn(B, S[0], S[1], top, fitLm(B.id, 0.9, 1.1), 0.35, 0.02);
                B.bitt = top;
            },
            /** Hens about their hen house in the corner (on the floor, its straw under them). */
            coop: B => {
                const cm = Math.min(lmPocket, 2 - kit.square - (kit.trim ? kit.trim.d || 0 : 0)) - coopHalf - 0.03;
                const off = cm - coopHalf - 0.25, S = B.at(off, off), c = B.at(cm, cm);
                const width = 2 * (Math.SQRT2 * (cm - off - coopHalf - 0.01) - 0.04);
                standOn(B, S[0], S[1], y0 + 0.016, fitLm(B.id, 0.6, width), 0.45, 0);
                B.sp.shadow = y0;
                B.coop = c;
                taken.push([c[0], c[1], 0.5], [S[0], S[1], 0.36]);
            },
            /** A bird perched on a tree's low limb (`grip`: how far up its picture its feet are). */
            branch: B => {
                const hh = fitLm(B.id, 1.2, 0.9), grip = B.lm.grip || 0, S = B.at(lmOff, lmOff);
                const y = y0 + Math.min(1.85, cornerH - (1 - grip) * hh + 0.1);
                treeAt(B, y);
                standOn(B, S[0], S[1], y + 0.04, hh, 0.4, grip);
            },
            /** Hanging by an arm from a tree's high bough (the monkeys), swinging. */
            bough: B => {
                const S = B.at(lmOff, lmOff), y = y0 + Math.min(H - 0.15, 3.15), hh = fitLm(B.id, y - y0 - 1.75, 0.9);
                treeAt(B, y);
                hangAt(B, S[0], S[1], y - 0.05, hh, 0.4);
            },
            /** A straw hive hung by its rope from a tree's branch, its top at the branch, its bees about it. */
            skep: B => {
                const S = B.at(lmOff, lmOff), y = y0 + Math.min(H - 0.3, 2.55), hh = fitLm(B.id, 0.75, 0.8);
                treeAt(B, y);
                hangAt(B, S[0], S[1], y - 0.04, hh, 0.4);
                B.bees = [S[0], y - 0.04 - hh * 0.45, S[1]];
            },
            /** A bird on a wooden T-perch on its weighted foot. */
            perch: B => {
                const hh = fitLm(B.id, 1.0, 0.9), grip = B.lm.grip || 0, S = B.at(lmOff, lmOff);
                const y = y0 + Math.max(1.0, Math.min(1.45, cornerH - (1 - grip) * hh));
                standOn(B, S[0], S[1], y + 0.03, hh, 0.4, grip);
                B.perchY = y;
            },
            /** Frogs at a little pond: one on a lily pad, two more on its rim stones. */
            pond: B => {
                const hh = fitLm(B.id, 0.4, 0.5), S = B.at(lmOff, lmOff), r = Math.min(0.46, lmPocket - lmOff), pad = B.at(lmOff - 0.06, lmOff - 0.06);
                standOn(B, pad[0], pad[1], y0 + 0.035, hh, 0.5, 0);
                B.pond = { c: S, r: r, pad: pad };
                // (rim stones either side, a little behind the pad, a frog on each)
                B.sp.copies = [];
                for (const [t, k, flip] of [[1, 0.9, true], [-1, 0.82, false]]) {
                    const cu = -0.17 * r, cv = 0.98 * r * t, q = B.at(lmOff + (cu + cv) / Math.SQRT2, lmOff + (cu - cv) / Math.SQRT2);
                    B.sp.copies.push({ x: q[0], z: q[1], y: y0 + 0.07, h: hh * k, flip: flip });
                }
                taken.push([S[0], S[1], r + 0.2]);
            },
            /** On a barrel's head. */
            barrel: B => {
                const S = B.at(lmOff, lmOff), top = y0 + 0.86;
                standOn(B, S[0], S[1], top, fitLm(B.id, Math.min(0.55, cornerH - 0.86), 0.66), 0.35, 0);
                B.barrel = top;
            },
            /** Crouched on a stone pillar. */
            pillar: B => {
                const S = B.at(lmOff, lmOff), top = y0 + 1.12;
                standOn(B, S[0], S[1], top, fitLm(B.id, Math.min(1.0, cornerH - 1.12), 1.0), 0.35, 0.02);
                B.pillar = top;
            },
            /** On a marble pedestal (the raven's bust). */
            pedestal: B => {
                const S = B.at(lmOff, lmOff), top = y0 + 0.95;
                standOn(B, S[0], S[1], top, fitLm(B.id, Math.min(1.15, cornerH - 0.95), 0.7), 0.35, 0.01);
                B.pedestal = top;
            },
            /** Sitting on a giant alien mushroom's cap. */
            mushroom: B => {
                const S = B.at(lmOff, lmOff), top = y0 + 0.62;
                standOn(B, S[0], S[1], top, fitLm(B.id, 0.55, 1.0), 0.35, 0.04);
                B.mush = top;
            },
            /** On a big pumpkin in the grass. */
            pumpkin: B => {
                const S = B.at(lmOff, lmOff), top = y0 + 0.5;
                standOn(B, S[0], S[1], top - 0.03, fitLm(B.id, 0.2, 0.5), 0.35, 0.05);
                B.pumpkin = top;
            },
            /** A satellite on a test stand, its thrusters puffing under it. */
            rig: B => {
                const S = B.at(lmOff, lmOff), top = y0 + 0.78;
                standOn(B, S[0], S[1], top, fitLm(B.id, Math.min(1.25, cornerH - 0.78), 1.5), 0.3, 0.03);
                B.rig = top;
                B.sp.fxAt = { x: S[0], z: S[1], y: top, h: 0.12 };
            },
            /** The space hamster in its wheel on the table, running (the wheel turns). */
            wheel: B => {
                const S = B.at(lmOff, lmOff), ty = y0 + 0.77, R = 0.21, cy = ty + 0.06 + R;
                standOn(B, S[0], S[1], cy - R + 0.03, fitLm(B.id, 0.17, 0.3), 0, 0);
                B.wheel = { c: [S[0], cy, S[1]], R: R };
            },
            /** The ice crystal standing in its own meltwater (its painted frozen puddle under the ground), dripping. */
            melt: B => {
                const S = B.at(lmOff, lmOff), hh = fitLm(B.id, cornerH, 1.5), d = B.at(lmOff - 0.07, lmOff - 0.07);
                standOn(B, S[0], S[1], y0 - 0.12 * hh, hh, 0.3, 0);
                B.sp.fxAt = { x: d[0], z: d[1], y: y0 + 0.01, h: 0.36 * hh / 0.85 };
                B.melt = { c: S, r: 0.62 };
            },
            /** On the floor under an iron hood and its flue (the cauldron's fire is vented). */
            hood: B => {
                const S = B.at(lmOff, lmOff), hh = fitLm(B.id, Math.min(1.5, cornerH), 1.5);
                standOn(B, S[0], S[1], y0, hh, 0.3, 0);
                B.sp.shadow = y0; B.sp.bob = 0.012;
                B.hoodY = y0 + Math.max(hh + 0.5, 2.12);
                taken.push([S[0], S[1], 0.9]);
            },
            /** A weathervane on its tall pole, turning with the wind (vane). */
            pole: B => {
                const S = B.at(lmOff, lmOff), hh = fitLm(B.id, 1.7, 1.6), top = y0 + Math.max(1.2, Math.min(H, 3.0) + 0.15 - hh);
                standOn(B, S[0], S[1], top, hh, 0.6, 0);
                B.sp.bob = 0; B.sp.vane = B.lm.vane || 0.5;
                B.poleTop = top;
            },
            /** A bell hung in a timber frame of two posts and a beam under a little roof, square to you (its posts' stone
             * feet clear of the corner's walls and hedges, out of the ways through). */
            frame: B => {
                const s = 0.45, m = Math.min(lmOff + 0.12, lmPocket - 0.15 - s), c = B.at(m, m), hh = fitLm(B.id, 2.6, 0.95), beamY = y0 + Math.min(H - 0.05, 3.05);
                hangAt(B, c[0], c[1], beamY - 0.1, hh, 0);
                B.frame = { a: B.at(m + s, m - s), b: B.at(m - s, m + s), y: beamY };
                for (const p of [B.frame.a, B.frame.b]) taken.push([p[0], p[1], 0.3]);
                taken.push([c[0], c[1], 0.75]);
            },
            /** Hung from an iron bracket out from its wall (from a post in front of a hedge), or the corner's nearest wall. */
            bracket: B => {
                const hh = fitLm(B.id, 1.4, 1.0), c = cells.get(B.ck), cw = 2 - c.c;
                let base, tip, y;
                if (B.P && B.P.at) {
                    const P = B.P;
                    y = Math.min(y0 + H - 0.25, P.foot + hh + 0.15);
                    base = P.at(P.u, hedge ? 0.16 : 0, y); tip = P.at(P.u, 0.5, y);
                } else {
                    const loc = !c.open[B.hd] ? [[cw, lmOff], [cw - 0.48, lmOff]] : !c.open[B.sd] ? [[lmOff, cw], [lmOff, cw - 0.48]] : [[cw, cw], [cw - 0.36, cw - 0.36]];
                    y = y0 + Math.min(H - 0.3, 2.55);
                    const b = B.at(loc[0][0], loc[0][1]), t = B.at(loc[1][0], loc[1][1]);
                    base = [b[0], y, b[1]]; tip = [t[0], y, t[1]];
                }
                B.bracket = { base: [base[0], base[2]], tip: [tip[0], tip[2]], y: y, post: hedge && !!(B.P && B.P.at) };
                if (B.lm.build) B.hang = [tip[0], y - 0.05, tip[2]];
                else hangAt(B, tip[0], tip[2], y - 0.05, hh, 0.4);
            },
            /** Plunder: the ship's clock stood among heaps of gold (it is no ship's clock in a cave otherwise). */
            hoard: B => { B.hoard = true; },
            /** Its chain running from the winch's drum up over a pulley on the wall and through it to the gate. */
            winch: B => { B.sp.range = 0; B.sp.bob = 0; B.winch = true; },
            /** A gargoyle spout high on the wall, an open rain barrel under its mouth catching its stream. */
            spout: B => {
                const P = B.P;
                if (!P || !P.at) return;
                B.sp.range = 0; B.sp.bob = 0; B.sp.shadow = false;
                const R = [-DY[P.ws], DX[P.ws]], O = [-DX[P.ws], -DY[P.ws]];
                const mx = B.sp.x + R[0] * 0.1 * P.pw, mz = B.sp.z + R[1] * 0.1 * P.pw, my = P.foot + 0.16 * P.ph;
                const bx = mx + O[0] * 0.16, bz = mz + O[1] * 0.16;
                B.spout = { x: bx, z: bz, mouth: [mx, my, mz] };
                B.sp.fxAt = { x: bx, z: bz, y: y0 + 0.74, h: (my - y0 - 0.74) / 0.55 };
                taken.push([bx, bz, 0.45]);
            },
            // --- made in 3D (builds) ---
            /** A stalactite dripping into a little rock pool. */
            drips: B => {
                const S = B.at(lmOff, lmOff), tip = y0 + Math.max(2.2, Math.min(2.6, H - 1.0));
                B.tip = tip;
                B.sp.fxAt = { x: S[0], z: S[1], y: y0 + 0.03, h: (tip - y0 - 0.03) / 0.85 };
            },
            /** A pool in a ring of rocks (glowing water, bubbling goo). */
            pool: B => {
                const S = B.at(lmOff, lmOff);
                B.pool = { c: S, r: 0.5 };
                B.sp.fxAt = { x: S[0], z: S[1], y: y0 + 0.02, h: 0.5 };
                taken.push([S[0], S[1], 0.65]);
            },
            /** Waves breaking on a breakwater out in the water; a life ring on its post on the quay. */
            waves: B => {
                const W = seaward(B) || [lmPocket - 0.35, lmPocket - 0.35], R = B.at(W[0], W[1]), p = B.at(lmPocket - 0.12, lmPocket - 0.12);
                B.waves = { rocks: R, post: p, out: !!seaward(B) };
                const base = seaY != null && B.waves.out ? seaY : y0;
                B.sp.fxAt = { x: R[0], z: R[1], y: base, h: (y0 + 0.85 - base) / 0.65 };
                taken.push([p[0], p[1], 0.35]);
            },
            /** A timber hoist at the quay's edge, its jib out over the water, a crate swinging from its hook. */
            hoist: B => {
                const W = seaward(B) || [lmOff + 0.1, lmOff + 0.1], pk = lmPocket;
                B.hoist = { legs: [B.at(pk, pk - 0.55), B.at(pk - 0.55, pk)], apex: B.at(pk - 0.12, pk - 0.12), tip: B.at(W[0], W[1]), y: y0 + Math.min(H - 0.3, 3.0) };
                taken.push([B.hoist.apex[0], B.hoist.apex[1], 0.7]);
            },
            /** A spring out of the rock at its wall (or deep in its corner): falling water over a lip into a pool. */
            waterfall: B => {
                const F = wallFrame(B), top = y0 + Math.min(H - 0.4, 2.6), q = [F.q[0] + F.O[0] * 0.56, F.q[1] + F.O[1] * 0.56];
                B.fall = { top: top, F: F };
                B.sp.fxAt = { x: q[0], z: q[1], y: y0 + 0.04, h: (top - 0.05 - y0) / 0.55 };
                taken.push([q[0], q[1], 0.8]);
            },
            /** Water seeping from a crack down a stone pillar at its wall into a bucket (the dungeon's drips). */
            seep: B => {
                const F = wallFrame(B), pc = F.wall ? 0.06 : 0, at = (o, r) => [F.q[0] + F.O[0] * o + F.R[0] * r, F.q[1] + F.O[1] * o + F.R[1] * r];
                const bk = at(pc + 0.56, 0.05), dr = at(pc + 0.36, 0.02), crack = y0 + 1.55;
                B.seep = { bucket: bk, crack: crack, F: F, pc: pc };
                B.sp.fxAt = { x: dr[0], z: dr[1], y: y0 + 0.3, h: (crack - 0.2 - y0 - 0.3) / 0.85 };
                taken.push([bk[0], bk[1], 0.35]);
            },
            /** A radar dish turning on its lattice tower, a red light blinking on top. */
            radar: B => { const S = B.at(lmOff + 0.08, lmOff + 0.08); B.radar = S; taken.push([S[0], S[1], 0.8]); },
            /** A launch countdown tower: lights stepping up its striped face, a big red button in its box. */
            countdown: B => { const S = B.at(lmOff + 0.08, lmOff + 0.08); B.count = S; taken.push([S[0], S[1], 0.75]); },
            /** Two metal posts with a shimmering force field between them, square to you (their feet clear of the walls). */
            forcefield: B => {
                const s = 0.5, m = Math.min(lmOff + 0.1, lmPocket - 0.17 - s), a = B.at(m + s, m - s), b = B.at(m - s, m + s);
                B.field = { a: a, b: b };
                for (const p of [a, b]) taken.push([p[0], p[1], 0.3]);
            }
        };
        for (const j of lv.forks || []) {
            if (!j.landmark) continue;
            const s = landmarkAt.get(j.id), ck = key(j.x, j.y), P = lmPlans.get(j.id), m = P ? P.m : null, lm = th.landmarks[j.landmark];
            const hd = j.heading, sd = j.corner === 'left' ? (hd + 3) % 4 : (hd + 1) % 4, mx = j.x * CELL + 2, mz = j.y * CELL + 2;
            const st = NMM.Decorator.standOf ? NMM.Decorator.standOf(th, lv.area, j.landmark) : null;
            const sp = { x: s.x, z: s.z, y: y0, mount: m || 'ground', maxH: cornerH, maxW: 1.5 };
            if (st) sp.stand = st;
            spots.landmarks[j.id] = sp;
            taken.push([s.x, s.z, 0.8]);
            // (B.at(a, b): a metres from the square's middle along the way in, b toward the corner's side)
            const B = { P: P, sp: sp, j: j, ck: ck, lm: lm, id: j.landmark, hd: hd, sd: sd, st: st,
                face: Math.atan2(-DX[hd] - DX[sd], -DY[hd] - DY[sd]), at: (a, b) => [mx + DX[hd] * a + DX[sd] * b, mz + DY[hd] * a + DY[sd] * b] };
            // (its effect here when not its own: in the space station the fountain's water rises in floating globes)
            if (lm.fxIn && lm.fxIn[lv.area]) sp.fx = lm.fxIn[lv.area];
            for (const k of ['pendulum', 'fan', 'smoke', 'notes', 'rock']) if (lm[k]) sp[k] = lm[k];
            const bk = lm.build || (m === 'flat' ? 'trapdoor' : null);
            if (bk && m !== 'far') {
                // made in 3D: no picture (at its wall when it has one)
                sp.built = bk;
                if (P && P.at) { const p = P.at(P.u, P.v, 0); Object.assign(sp, { x: p[0], z: p[2], face: P.face, wall: P.ws }); }
                // (the leak drips from the joist above into the bucket's water)
                if (bk === 'leak') sp.fxAt = { x: s.x, z: s.z, y: y0 + 0.3, h: (H - (kit.beams ? joistH : 0) - 0.3) / 0.85 };
                if (st && LM_PLACE[st]) LM_PLACE[st](B);
                if (LM_PLACE[bk]) LM_PLACE[bk](B);
                lmBuilds.push(Object.assign(B, { kind: bk }));
                if (st) lmBuilds.push(Object.assign({}, B, { kind: st }));
                continue;
            }
            if (m === 'air') {
                // (a jellyfish, humming ghosts floating half a metre up, bobbing gently; their shadow on the floor)
                Object.assign(sp, { y: y0 + 0.5, float: 0.12, shadow: y0, maxH: Math.min(H - 1.0, cornerH) });
            } else if (m === 'raised') {
                // (a space hamster's wheel, a music box: up on a table, at their size)
                Object.assign(sp, { y: y0 + 0.77, shadow: y0 + 0.77, maxH: 0.6, maxW: 0.65 });
                lmBuilds.push(Object.assign({}, B, { kind: 'table' }));
            } else if (m === 'tree' && lm.perch) {
                // (a toucan, the alien birds: on their branch at the top of their own trunk)
                Object.assign(sp, { y: y0 + lm.perch - 0.04, shadow: y0, maxH: Math.min(H - 0.3 - lm.perch, cornerH) });
                lmBuilds.push(Object.assign({}, B, { kind: 'trunk' }));
            } else if (m === 'ceiling') {
                // hung from a joist across the square (a beamed ceiling) or a knob of the rock roof, above your head,
                // turned toward the way in
                const top = ceilRough ? roofAt(s.x, s.z) - 0.12 : kit.beams ? y0 + H - joistH + 0.03 : y0 + H - 0.08;
                Object.assign(sp, { top: top, face: Math.atan2(-DX[hd], -DY[hd]), range: 0.45, shadow: false, bob: 0, maxH: Math.max(0.5, Math.min(top - y0 - 1.95, cornerH)) });
                B.hang = [s.x, top, s.z];
                lmBuilds.push(Object.assign({}, B, { kind: 'anchor' }));
            } else if (P && P.at) {
                // against its wall (lmPlans): flat on it (a vent, the airlock, a fireplace on its chimney breast, a stable
                // door or a shed's front), or standing at it and turning a little to you (a clock)
                const p = P.at(P.u, P.v, 0), flat = !!(lm.flat || lm.breast || lm.stable || lm.front);
                Object.assign(sp, { x: p[0], z: p[2], y: P.foot, h: P.ph, maxH: P.ph, maxW: P.pw + 0.02, face: P.face, wall: P.ws,
                    range: flat ? 0 : m === 'shelf' ? 0.35 : m === 'hearth' ? 0.25 : 0.3, bob: flat || m === 'hearth' ? 0 : 0.012 });
                if (m === 'shelf' || m === 'hearth') sp.shadow = P.foot;
                else if (flat || P.foot > y0 + 0.05) sp.shadow = false;
                if (lm.fx) {
                    // (its water, steam or fire comes from just in front of it, not from inside the wall: the fire low in
                    // the grate, the stew pot's steam from the pot)
                    const out = lm.fx === 'drips' || lm.fx === 'stream' ? 0.06 : 0.25, q = P.at(P.u, P.v + out, 0);
                    sp.fxAt = { x: q[0], z: q[2], y: P.foot, h: lm.fx === 'fire' ? P.ph * 0.3 / 0.55 : lm.fx === 'steam' ? P.ph * 0.8 : P.ph };
                }
                const mid = P.at(P.u, m === 'hearth' ? 0.42 : 0.3, 0);
                if (m === 'hearth' || lm.breast || lm.stable || lm.front) taken.push([mid[0], mid[2], m === 'hearth' ? 0.9 : 0.6]);
                lmBuilds.push(Object.assign({}, B, { kind: m === 'hearth' ? 'hearth' : m === 'shelf' ? 'shelf' : lm.breast ? 'breast' : lm.stable || lm.front ? 'stable' : 'wall' }));
            } else if (m === 'far') { farLms.push(B); continue; }
            // ('ground', and 'tree' with no perch: on the floor in the corner, or on or under its stand)
            if (st && LM_PLACE[st]) { LM_PLACE[st](B); lmBuilds.push(Object.assign({}, B, { kind: st })); }
        }
        for (const e of lv.ends || []) {
            const x = e.x * CELL + 2 + DX[e.dir] * 0.9, z = e.y * CELL + 2 + DY[e.dir] * 0.9;
            spots.ends.push({ end: e, x: x, z: z });
            taken.push([x, z, 0.7]);
        }
        const builds = [];              // travel scenes made in 3D (sights[id].build), built with the homes below
        // (where a travel scene stands: at the back of its room; in the middle of its yard; out on the open ground at
        // its real size, the taller the further out, so it is seen whole from the lookout; in its alcove)
        const sceneAt = (st, id) => {
            const hS = NMM.Sizes && NMM.Sizes.of ? NMM.Sizes.of(tid, 'sight-' + id) : 3;
            return st === 'room' ? 1.15 : st === 'yard' ? 0.25 : st === 'view' ? 4 + Math.max(0, Math.min(3.5, (hS - 3) * 0.45)) : 0.45;
        };
        // (the open ground a view keeps round it: the rocket's pad and towers, a crater, a tree's branches)
        const viewR = sg => (sg && sg.build === 'rocket' ? 3.8 : sg && (sg.support === 'crater' || sg.support === 'tree') ? 3.4 : 3);
        for (const s of lv.sights || []) {
            const nc = cells.get(key(s.x, s.y)), sg = th.sights && th.sights[s.id];
            // (a boat is built only at the harbour's open berths: elsewhere it is the picture in its pool)
            if (sg && sg.build && BUILDS[sg.build] && !walkinAt.has(key(s.x, s.y)) && (!sg.water || (HB && nc && nc.berth))) {
                // (the cannon on its gun platform, the boat at its berth: no picture stood up, the real thing; one in a
                // room, a yard or a view where its picture would have stood: the rock pool at the back of its grotto)
                const st = !(nc && nc.berth) && nc && nc.scene, at = st ? sceneAt(st, s.id) : 0;
                const x = s.x * CELL + 2 + DX[s.dir] * at, z = s.y * CELL + 2 + DY[s.dir] * at;
                const bp = { sight: s, x: x, z: z, face: Math.atan2(-DX[s.dir], -DY[s.dir]), built: sg.build };
                if (nc && nc.berth) { bp.berth = true; bp.y = berthY; }
                if (st) { bp.setting = st; if (st === 'room') bp.roomH = roomH; if (st === 'view') bp.y = groundY; }
                spots.sights.push(bp);
                taken.push([x, z, st === 'view' ? viewR(sg) : 1.3]);
                builds.push({ s: s, build: sg.build });
                if (!(nc && nc.berth)) continue;
            }
            if (nc && nc.berth && sg && sg.build && spots.sights.some(q => q.sight === s)) {
                // (the quay's edge across the berth's mouth, from the water up to the path)
                const back = (s.dir + 2) % 4, ex = s.x * CELL + 2 + DX[back] * 2, ez = s.y * CELL + 2 + DY[back] * 2;
                // (the quay in front of the boat kept clear: the gangplank lands there, and the boat is seen across it)
                taken.push([s.x * CELL + 2 + DX[back] * 4, s.y * CELL + 2 + DY[back] * 4, 1.2]);
                const hw = 2 - kit.depth + 0.02, px = Math.abs(DY[back]), pz = Math.abs(DX[back]), th2 = 0.16;
                const qx = px * hw + Math.abs(DX[back]) * th2, qz = pz * hw + Math.abs(DY[back]) * th2;
                box(stoneM(), ex - DX[back] * th2 - qx, berthY - 0.05, ez - DY[back] * th2 - qz, ex - DX[back] * th2 + qx, y0 + 0.02, ez - DY[back] * th2 + qz, 1, key(s.x, s.y));
                continue;
            }
            if (nc && nc.berth) {
                // A boat afloat in its berth (the middle of the basin, on the water), and the quay's edge across its
                // mouth, from the water up to the path.
                const x = s.x * CELL + 2, z = s.y * CELL + 2;
                spots.sights.push({ sight: s, x: x, z: z, face: Math.atan2(-DX[s.dir], -DY[s.dir]), y: berthY - 0.05, berth: true });
                taken.push([x, z, 1.4]);
                const back = (s.dir + 2) % 4, ex = s.x * CELL + 2 + DX[back] * 2, ez = s.y * CELL + 2 + DY[back] * 2;
                const hw = 2 - kit.depth + 0.02, px = Math.abs(DY[back]), pz = Math.abs(DX[back]), th2 = 0.16;
                const qx = px * hw + Math.abs(DX[back]) * th2, qz = pz * hw + Math.abs(DY[back]) * th2;
                const cx = ex - DX[back] * th2, cz = ez - DY[back] * th2;
                box(stoneM(), cx - qx, berthY - 0.05, cz - qz, cx + qx, y0 + 0.02, cz + qz, 1, key(s.x, s.y));
                continue;
            }
            // (at the back of its room; in the middle of its yard; a view out on the open ground at its real size, the
            // taller the further out, so it is seen whole from the lookout)
            const st = nc && nc.scene, at = sceneAt(st, s.id);
            const x = s.x * CELL + 2 + DX[s.dir] * at, z = s.y * CELL + 2 + DY[s.dir] * at;
            const sp = { sight: s, x: x, z: z, face: Math.atan2(-DX[s.dir], -DY[s.dir]) };
            if (walkinAt.has(key(s.x, s.y))) sp.built = 'walkin';     // (a walk-in room: its own things, furnishIn)
            if (st) { sp.setting = st; if (st === 'room') sp.roomH = roomH; if (st === 'view') sp.y = groundY; }
            spots.sights.push(sp);
            taken.push([x, z, st === 'view' ? viewR(sg) : 1.2]);
        }
        const openings = [];            // where the maze opens onto the world (tests skip the walls' cut ends there)
        /**
         * Where the maze opens onto the world at (fx, fz), the edge of cell ck, looking out along d: gateposts where
         * the walls end, a way on (a jetty, a pad: B.jetty, B.len) and the ground all round (B.ground, unless the
         * outside ground already lies there). Returns the ground's level.
         */
        function openEnd(fx, fz, d, ck, B) {
            const sm = stoneM(), px = -DY[d], pz = DX[d];
            const hw = 2 - kit.depth, len = B.len || 6, gy = y0 + (B.y == null ? -0.06 : B.y);
            openings.push([fx, fz]);
            for (const sgn of [-1, 1]) {
                const cx = fx + px * sgn * (hw + 0.28), cz = fz + pz * sgn * (hw + 0.28);
                box(sm, cx - 0.34, Math.min(gy, wallFoot), cz - 0.34, cx + 0.34, y0 + H + 0.25, cz + 0.34, 1, ck);
                box(sm, cx - 0.42, y0 + H + 0.25, cz - 0.42, cx + 0.42, y0 + H + 0.37, cz + 0.42, 1, ck, { bottom: true });
            }
            const jw = hw + 0.1, ex2 = fx + DX[d] * len, ez2 = fz + DY[d] * len;
            const rect = [Math.min(fx - Math.abs(px) * jw, ex2 + Math.abs(px) * jw), Math.min(fz - Math.abs(pz) * jw, ez2 + Math.abs(pz) * jw),
                Math.max(fx + Math.abs(px) * jw, ex2 - Math.abs(px) * jw), Math.max(fz + Math.abs(pz) * jw, ez2 - Math.abs(pz) * jw)];
            const jm = mat(B.jetty || (kit.plaza || kit.floor).mat, PLAIN.floor);
            slab(rect, y0, 1, jm, B.jettyTile || 2, null, [], [1, 1], false, []);
            if (gy < y0 - 0.1) {
                const bm = mat(B.side || kit.stone || null, PLAIN.trim), foot = Math.min(gy, wallFoot);
                box(bm, rect[0], foot, rect[1], rect[2], y0, rect[3], 1, null, { noTop: true });
                // mooring posts along the jetty
                for (let t = 1.2; t < len - 0.3; t += 2.4) for (const sgn of [-1, 1]) {
                    const bx2 = fx + DX[d] * t + px * sgn * (jw - 0.12), bz2 = fz + DY[d] * t + pz * sgn * (jw - 0.12);
                    cyl(bm, bx2, bz2, 0.13, foot, y0 + 0.75, 10, 1, null, bm);
                }
            }
            if (B.ground && outsideDrawn !== B.ground) {
                // One big quad, evenly lit (no lamp reaches it).
                const gm = mat(B.ground, PLAIN.floor), W = lv.width * CELL, Hh = lv.height * CELL, M = 90, T = B.groundTile || 3;
                const col = litOr(W / 2, gy, Hh / 2, 0, 1, 0, '-', 1);
                const q = [[-M, -M], [W + M, -M], [W + M, Hh + M], [-M, Hh + M]].map(c => gm.b.vert(c[0], gy, c[1], c[0] / T, -c[1] / T, col));
                gm.b.tri(q[0], q[3], q[1]); gm.b.tri(q[1], q[3], q[2]);
                outsideDrawn = B.ground;
            }
            return gy;
        }
        /**
         * An open archway on the line between two squares that open onto each other (the place's other maze through
         * it: cellsOf `join`), at (fx, fz), d from this maze's square through it: stone piers either side of a 1.8 m
         * opening with a round top, a stone head over it and the wall carried on above that, framed on both faces.
         * Nothing fills it: the other maze's first square is seen through it.
         */
        function throughArch(fx, fz, d, ck, gild) {
            const sm = gild ? goldM() : stoneM(), px = -DY[d], pz = DX[d];   // u along the wall, v through it (+ beyond)
            // (the piers a centimetre prouder of the wall than the kerb along it: level with its face, the two showed through each other)
            const hw = 2 - kit.depth, sq = kit.square, half = sq + Math.max(0.14, (kit.trim ? kit.trim.d || 0 : 0) + 0.01), ow = 0.9;
            const ah = Math.min(H - 0.55, 2.9), spring = ah - ow, head = y0 + Math.min(H, ah + 0.42);
            const P = (u, v, y) => [fx + px * u + DX[d] * v, y, fz + pz * u + DY[d] * v];
            const Bx = (m, u0, u1, v0, v1, ya, yb) => { const p = P(u0, v0, 0), q = P(u1, v1, 0); box(m, Math.min(p[0], q[0]), ya, Math.min(p[2], q[2]), Math.max(p[0], q[0]), yb, Math.max(p[2], q[2]), 1, ck); };
            // the piers, from the passage's sides in to the opening
            for (const sg of [-1, 1]) Bx(sm, Math.min(sg * ow, sg * (hw + 0.14)), Math.max(sg * ow, sg * (hw + 0.14)), -half, half, y0, y0 + spring);
            // the round top: a stone face each side between the curve and the head, and its underside
            const n = 10, arc = a => [ow * Math.cos(a), y0 + spring + ow * Math.sin(a)];
            for (let i = 0; i < n; i++) {
                const a0 = Math.PI * i / n, a1 = Math.PI * (i + 1) / n, p0 = arc(a0), p1 = arc(a1);
                for (const v of [-half, half]) piece(sm, [P(p0[0], v, p0[1]), P(p1[0], v, p1[1]), P(p1[0], v, y0 + ah + 0.001), P(p0[0], v, y0 + ah + 0.001)], ck, 0, null, [fx - DX[d] * v * 4, fz - DY[d] * v * 4]);
                piece(sm, [P(p0[0], -half, p0[1]), P(p1[0], -half, p1[1]), P(p1[0], half, p1[1]), P(p0[0], half, p0[1])], ck, 0, null, null);
            }
            // the shoulders beside the round top, up to the head (the piers' width, so the curve springs from them)
            for (const sg of [-1, 1]) Bx(sm, Math.min(sg * ow, sg * (hw + 0.14)), Math.max(sg * ow, sg * (hw + 0.14)), -half, half, y0 + spring, y0 + ah);
            // the head across the top, and the wall carried on above it to the walls' height
            Bx(sm, -(hw + 0.24), hw + 0.24, -half - 0.02, half + 0.02, y0 + ah, head);
            if (y0 + H - head > 0.05) Bx(wallM, -hw, hw, -sq, sq, head, y0 + H);
            if (gild) {
                // on both faces: a bright gold bead round the opening (up each pier and over the round top), a big red
                // jewel set in the keystone and a blue one at each shoulder
                const r = ow + 0.06, n2 = 16;
                // a plinth at each pier's foot, a moulding where the curve springs, a band under the head
                for (const sg of [-1, 1]) {
                    const a = sg * (ow - 0.03), b = sg * (hw + 0.17);
                    Bx(sm, Math.min(a, b), Math.max(a, b), -half - 0.06, half + 0.06, y0, y0 + 0.3);
                    Bx(goldBeadM(), Math.min(a, b), Math.max(a, b), -half - 0.05, half + 0.05, y0 + spring - 0.12, y0 + spring);
                }
                Bx(goldBeadM(), -(hw + 0.26), hw + 0.26, -half - 0.05, half + 0.05, y0 + ah, y0 + ah + 0.08);
                for (const sv of [-1, 1]) {
                    const v = sv * (half + 0.035);
                    for (const sg of [-1, 1]) tube(goldBeadM(), P(sg * r, v, y0 + 0.02), P(sg * r, v, y0 + spring), 0.045, 0.045, 8, ck);
                    for (let i = 0; i < n2; i++) {
                        const a0 = Math.PI * i / n2, a1 = Math.PI * (i + 1) / n2;
                        tube(goldBeadM(), P(r * Math.cos(a0), v, y0 + spring + r * Math.sin(a0)), P(r * Math.cos(a1), v, y0 + spring + r * Math.sin(a1)), 0.045, 0.045, 8, ck);
                    }
                    jewels(P, v + sv * 0.03, 0, y0 + spring + r + 0.17, ow + 0.4, y0 + spring + 0.2, ck);
                }
            }
            return { x: fx, z: fz, face: Math.atan2(-DX[d], -DY[d]), w: ow * 2, h: ah, dir: d, through: true };
        }
        /** The golden archway's gold (data/campaigns.js `gild`), its bright bead and its jewels: the keystone's big red
         *  one at (u, y) on the face at v, a little blue one at each shoulder (+-su, sy). Lit by the cave's own light;
         *  the jewels catch it (unlit, their own colour; white in high contrast). */
        function goldM() { return mat(null, '#d9a23a'); }
        function goldBeadM() { return mat(null, '#ffe27a'); }
        function jewels(P, v, u, y, su, sy, ck) {
            const k = P(u, v, y);
            sphere(glow('#ff3b5c'), k[0], k[1], k[2], 0.11, ck, 1, 1.25, true);
            for (const sg of [-1, 1]) { const q = P(u + sg * su, v, sy); sphere(glow('#59d8ff'), q[0], q[1], q[2], 0.065, ck, 1, 1, true); }
        }
        /** An archway set into the wall at (fx, fz), facing back into cell ck (d: from the cell out to the wall). */
        function archway(fx, fz, d, ck, gild) {
            const sm = gild ? goldM() : stoneM(), px = -DY[d], pz = DX[d];   // along the wall
            const aw = 2.5, ah = Math.min(H - 0.35, 2.9), pd = 0.42 + rough, pw = 0.42;
            for (const sgn of [-1, 1]) {
                const cx = fx + px * sgn * (aw / 2 + pw / 2) - DX[d] * pd / 2, cz = fz + pz * sgn * (aw / 2 + pw / 2) - DY[d] * pd / 2;
                const hx = Math.abs(px) * pw / 2 + Math.abs(DX[d]) * pd / 2, hz = Math.abs(pz) * pw / 2 + Math.abs(DY[d]) * pd / 2;
                box(sm, cx - hx, y0, cz - hz, cx + hx, y0 + ah, cz + hz, 1, ck);
            }
            const lx = fx - DX[d] * pd / 2, lz = fz - DY[d] * pd / 2;
            const hx = Math.abs(px) * (aw / 2 + pw) + Math.abs(DX[d]) * pd / 2, hz = Math.abs(pz) * (aw / 2 + pw) + Math.abs(DY[d]) * pd / 2;
            box(sm, lx - hx, y0 + ah, lz - hz, lx + hx, y0 + ah + 0.42, lz + hz, 1, ck, { bottom: true });
            {
                const back = 0.03 + rough, bx2 = fx - DX[d] * back, bz2 = fz - DY[d] * back, hw = aw / 2 + 0.02;
                const qx = Math.abs(px) * hw + Math.abs(DX[d]) * 0.03, qz = Math.abs(pz) * hw + Math.abs(DY[d]) * 0.03;
                box(sm, bx2 - qx, y0, bz2 - qz, bx2 + qx, y0 + ah, bz2 + qz, 1.2, ck);
            }
            if (gild) {
                // its bead round the opening on the face toward you, and its jewels on the lintel
                const P = (u, v, y) => [fx + px * u - DX[d] * v, y, fz + pz * u - DY[d] * v], v = pd + 0.035, r = aw / 2 + 0.06;
                for (const sg of [-1, 1]) tube(goldBeadM(), P(sg * r, v, y0 + 0.02), P(sg * r, v, y0 + ah + 0.04), 0.045, 0.045, 8, ck);
                tube(goldBeadM(), P(-r, v, y0 + ah + 0.04), P(r, v, y0 + ah + 0.04), 0.045, 0.045, 8, ck);
                jewels(P, v + 0.03, 0, y0 + ah + 0.21, aw / 2 + 0.21, y0 + ah + 0.21, ck);
            }
            return { x: fx - DX[d] * (0.12 + rough), z: fz - DY[d] * (0.12 + rough), face: Math.atan2(-DX[d], -DY[d]), w: aw - 0.1, h: ah - 0.05, dir: d };
        }
        // --- the way in and the way out --------------------------------------------------------------------------
        // Built as the story says (END_KINDS, endsOf; never a plain brick wall, so the little logical things are
        // accounted for): the ladder up to the deck hatch, the landing beach with the ship at anchor, the steps up the cliff, the
        // cave mouth onto the sea, the airlock, the landing pad, your own front door ... Each in a frame at the wall line
        // (fx, fz) looking out along d: u along the wall (+ to the right as you look out), v out beyond it (- back into
        // the square), y up. What gives light there (the daylight at the head of the steps, a torch) lights what is
        // built there (endLights). world.js adds the soft light panels (spots.glows), the daylight falling in through
        // a hatch (spots.shafts) and the cut-outs that belong there (spots.pics: the ship at anchor, the escape pod).
        spots.glows = []; spots.shafts = []; spots.pics = [];
        const endTaken = startKind || exitKind ? takenRound(lv, th, kit) : new Set();
        const EM = (c, id) => mat(id || null, contrast ? '#ffffff' : c, 'end');          // things: a ladder, a door, a boat
        const EG = (c, id) => mat(id || null, contrast ? PLAIN.floor : c, 'end');        // what you walk on, water
        const EW = (c, id) => mat(id || null, contrast ? PLAIN.wall : c, 'end');         // walls, rock, a building's sides
        const stoneTex = kit.stone || (kit.trim && kit.trim.mat) || null;                  // the place's own dressed stone
        /** Far off and in daylight, through a cave mouth: no fog, lit as painted. */
        const VM = (c, id) => { const m = mat(id || null, contrast ? PLAIN.floor : c, 'view'); m.m.fog = false; return m; };
        const endHW = 2 - kit.depth;
        function endFrame(fx, fz, d, ck, at) {
            const px = -DY[d], pz = DX[d];
            const P = (u, v) => [fx + px * u + DX[d] * v, fz + pz * u + DY[d] * v];
            const W = (u, v, y) => { const p = P(u, v); return [p[0], y, p[1]]; };
            const vec = (du, dv, dy) => [px * du + DX[d] * dv, dy || 0, pz * du + DY[d] * dv];
            const ua = along => ((along === 'v') === (px !== 0) ? 'z' : 'x');
            const F = { fx: fx, fz: fz, d: d, ck: ck, at: at, P: P, W: W, vec: vec, face: Math.atan2(-DX[d], -DY[d]) };
            F.B = (m, u0, u1, v0, v1, ya, yb, o) => { const a = P(u0, v0), b = P(u1, v1); box(m, Math.min(a[0], b[0]), ya, Math.min(a[1], b[1]), Math.max(a[0], b[0]), yb, Math.max(a[1], b[1]), (o && o.tile) || 1, ck, o); };
            F.C = (m, u, v, r, ya, yb, cap, segs) => { const p = P(u, v); cyl(m, p[0], p[1], r, ya, yb, segs || 10, 1, ck, cap); };
            F.T = (m, u0, v0, ya, u1, v1, yb, rb, rt, cap, segs) => tube(m, W(u0, v0, ya), W(u1, v1, yb), rb, rt == null ? rb : rt, segs || 8, ck, cap);
            F.K = (m, u0, v0, ya, u1, v1, yb, r, segs, both) => cone(m, W(u0, v0, ya), W(u1, v1, yb), r, segs || 8, ck, null, both);
            F.S = (m, u, v, y, r, sy, flat) => { const p = P(u, v); sphere(m, p[0], y, p[1], r, ck, 1, sy, flat); };
            /** A flat piece through corners [u, v, y] (both sides drawn); its texture along u (or 'v'). */
            F.Q = (m, pts, tile, along) => piece(m, pts.map(q => W(q[0], q[1], q[2])), ck, tile || 1, ua(along), null);
            /** A box turned by a (radians, from u toward v) about its middle (u, v, y); half sizes hu, hy, hv. */
            F.O = (m, u, v, y, a, hu, hy, hv) => { const c = Math.cos(a), s = Math.sin(a); obox(m, W(u, v, y), vec(c * hu, s * hu), [0, hy, 0], vec(-s * hv, c * hv), ck); };
            /** Ground over u0..u1, v0..v1 in a grid (`step` m), at y or y(u, v), lit from above (`k` darker). */
            F.G = (m, u0, u1, v0, v1, y, tile, step, k) => {
                const T = tile || 2, nu = Math.max(1, Math.ceil(Math.abs(u1 - u0) / (step || 1))), nv = Math.max(1, Math.ceil(Math.abs(v1 - v0) / (step || 1))), ids = [];
                for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
                    const u = u0 + (u1 - u0) * i / nu, v = v0 + (v1 - v0) * j / nv, p = P(u, v), yy = typeof y === 'function' ? y(u, v) : y;
                    ids.push(m.b.vert(p[0], yy, p[1], p[0] / T, -p[1] / T, litOr(p[0], yy, p[1], 0, 1, 0, ck, k == null ? 1 : k)));
                }
                // (the frame is the world's x, z mirrored: wound the other way round to face up)
                const up = (u1 - u0) * (v1 - v0) > 0;
                for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
                    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, e = c + 1;
                    if (up) { m.b.tri(ids[a], ids[b], ids[c]); m.b.tri(ids[b], ids[e], ids[c]); } else { m.b.tri(ids[a], ids[c], ids[b]); m.b.tri(ids[b], ids[c], ids[e]); }
                }
            };
            /** A flat polygon on the ground ([u, v] round its first point, which is its middle). */
            F.F = (m, pts, y) => F.Q(m, pts.map(q => [q[0], q[1], y]), 2);
            /** A ceiling over u0..u1, v0..v1 at y, facing down, in a grid (`step` m) lit at every point (one big face lit
             *  only at its far corners came out black). */
            F.R = (m, u0, u1, v0, v1, y, tile, step) => {
                const T = tile || 2, s = step || 0.6, nu = Math.max(1, Math.ceil(Math.abs(u1 - u0) / s)), nv = Math.max(1, Math.ceil(Math.abs(v1 - v0) / s)), ids = [];
                for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
                    const u = u0 + (u1 - u0) * i / nu, v = v0 + (v1 - v0) * j / nv, p = P(u, v);
                    ids.push(m.b.vert(p[0], y, p[1], p[0] / T, p[1] / T, litOr(p[0], y, p[1], 0, -1, 0, ck, 1)));
                }
                // (wound the other way round from F.G's: facing down)
                const up = (u1 - u0) * (v1 - v0) > 0;
                for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
                    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, e = c + 1;
                    if (up) { m.b.tri(ids[a], ids[c], ids[b]); m.b.tri(ids[b], ids[c], ids[e]); } else { m.b.tri(ids[a], ids[b], ids[c]); m.b.tri(ids[b], ids[e], ids[c]); }
                }
            };
            /** An upright face across u0..u1 at v, facing back into the square (away: facing on out, along +v), from ya to
             *  yb, in a grid (`step` m) lit at every point: the light falling on it shows as pools, not one flat shade. */
            F.V = (m, u0, u1, v, ya, yb, tile, step, away) => {
                const T = tile || 2, s = step || 0.5, nu = Math.max(1, Math.ceil((u1 - u0) / s)), ny = Math.max(1, Math.ceil((yb - ya) / s)), ids = [];
                const sg = away ? 1 : -1, nx = sg * DX[d], nz = sg * DY[d], alongX = px !== 0;
                for (let j = 0; j <= ny; j++) for (let i = 0; i <= nu; i++) {
                    const u = u0 + (u1 - u0) * i / nu, y = ya + (yb - ya) * j / ny, p = P(u, v);
                    ids.push(m.b.vert(p[0], y, p[1], (alongX ? p[0] : p[1]) / T, (y - ya) / T, litOr(p[0], y, p[1], nx, 0, nz, ck, 0.6 + 0.4 * sstep(0, 0.6, y - y0))));
                }
                for (let j = 0; j < ny; j++) for (let i = 0; i < nu; i++) {
                    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, e = c + 1;
                    if (away) { m.b.tri(ids[a], ids[c], ids[b]); m.b.tri(ids[b], ids[c], ids[e]); } else { m.b.tri(ids[a], ids[b], ids[c]); m.b.tri(ids[b], ids[e], ids[c]); }
                }
            };
            /** The cell t rows out and u across from this end's square, and whether nothing stands there. */
            F.cell = (t, u) => key(at.x + DX[d] * t - DY[d] * u, at.y + DY[d] * t + DX[d] * u);
            F.free = (t, u) => { const k = F.cell(t, u); return !cells.has(k) && !endTaken.has(k) && !(ground && ground.get(k) === MASS); };
            F.light = (u, v, y, col, k, r) => { const p = P(u, v); endLights.push({ x: p[0], y: y, z: p[1], r: r || 5, k: k || 1, col: hex(col), ck: ck }); };
            /** In shadow (first: it is baked into what is built after it): inside u0..u1, ya..yb, from v = from (as lit)
             *  out to v = to and on beyond, the light falls to `dark` of itself. */
            F.shade = (u0, u1, ya, yb, from, to, dark) => {
                endShades.push({ ck: ck, k: (x, y, z) => {
                    const dx = x - fx, dz = z - fz, u = dx * px + dz * pz, v = dx * DX[d] + dz * DY[d];
                    if (u < u0 || u > u1 || y < ya || y > yb || v <= from) return 1;
                    return 1 - (1 - dark) * sstep(from, to, v);
                } });
            };
            /** A soft light panel (world.js): upright facing back into the square; o.round, o.flat (facing down). */
            F.glow = (u, v, yb, yt, w, color, k, o) => { const p = P(u, v); spots.glows.push(Object.assign({ x: p[0], y: (yb + yt) / 2, z: p[1], w: w, h: yt - yb, face: F.face, color: color, k: k || 1 }, o || {})); };
            F.taken = (u, v, r) => { const p = P(u, v); taken.push([p[0], p[1], r]); };
            F.area = (u0, u1, v0, v1) => { const a = P(u0, v0), b = P(u1, v1); endAreas.push([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]); };
            F.spot = (u, v, w, h, kind, o) => { const p = P(u, v); return Object.assign({ x: p[0], z: p[1], face: F.face, w: w, h: h, dir: d, built: kind }, o || {}); };
            F.pic = (keys, u, v, y, maxH, maxW, o) => { const p = P(u, v); spots.pics.push(Object.assign({ keys: keys, x: p[0], z: p[1], y: y, maxH: maxH, maxW: maxW, face: F.face }, o || {})); };
            return F;
        }
        /** A torch on a wall at (u, v), leaning out along (du, dv) (out of the wall): its bracket, flame and light. */
        function endTorch(F, u, v, y, du, dv, k) {
            const a = du ? 0.07 : 0.03, b = dv ? 0.07 : 0.03;
            F.B(ironM, u - (du ? (du > 0 ? 0 : a) : 0.07), u + (du ? (du > 0 ? a : 0) : 0.07), v - (dv ? (dv > 0 ? 0 : b) : 0.07), v + (dv ? (dv > 0 ? b : 0) : 0.07), y - 0.32, y - 0.12);
            F.T(EM('#5a3a22'), u + du * 0.02, v + dv * 0.02, y - 0.26, u + du * 0.17, v + dv * 0.17, y, 0.028, 0.04, null, 6);
            const p = F.P(u + du * 0.19, v + dv * 0.19);
            flame(p[0], y + 0.01, p[1], 0.065, 0.25);
            if (!contrast && api.halo) api.halo(p[0], y + 0.12, p[1], 1.1, '#ff9a40', true);
            F.light(u + du * 0.45, v + dv * 0.45, y, '#ffa050', k || 2.2, 5.5);
        }
        /** A palm: its trunk bending away along a (radians, from u toward v), fronds drooping round its top. */
        function endPalm(F, u, v, base, h, a) {
            const bark = EM('#7c6248'), leaf = EM('#3c7d32'), leaf2 = EM('#4f9440');
            let pu = u, pv = v, py = base;
            for (let i = 1; i <= 5; i++) {
                const t = i / 5, bend = t * t * h * 0.26, nu = u + Math.cos(a) * bend, nv = v + Math.sin(a) * bend, ny = base + h * t;
                F.T(bark, pu, pv, py, nu, nv, ny, 0.17 - 0.018 * i, 0.155 - 0.018 * i, null, 7);
                pu = nu; pv = nv; py = ny;
            }
            for (let k = 0; k < 8; k++) {
                const b = a + k / 8 * Math.PI * 2 + 0.2, L2 = 1.5 + (k % 3) * 0.25, cb = Math.cos(b), sb = Math.sin(b);
                const mid = [pu + cb * L2 * 0.5, pv + sb * L2 * 0.5, py + 0.18], tip = [pu + cb * L2, pv + sb * L2, py - 0.55];
                const sw = [-sb * 0.24, cb * 0.24];
                const lm = k % 2 ? leaf : leaf2;
                F.Q(lm, [[pu, pv, py], [mid[0] + sw[0], mid[1] + sw[1], mid[2]], [mid[0] - sw[0], mid[1] - sw[1], mid[2]]]);
                F.Q(lm, [[mid[0] + sw[0], mid[1] + sw[1], mid[2]], [tip[0], tip[1], tip[2]], [mid[0] - sw[0], mid[1] - sw[1], mid[2]]]);
            }
            F.S(EM('#6a5030'), pu, pv, py - 0.08, 0.16, 0.8);
        }
        /** A rowing boat at (u, v) on y, its bow pointing along a: a striped hull, two seats, its oars shipped. */
        function endBoat(F, u, v, y, a, tilt) {
            const Lb = 2.7, ca = Math.cos(a), sa = Math.sin(a);
            const at = (s, w, h) => [u + ca * (s - 0.5) * Lb - sa * w, v + sa * (s - 0.5) * Lb + ca * w, y + h + (tilt || 0) * (s - 0.5)];
            const hb = s => (s < 0.62 ? 0.64 * Math.pow(Math.sin(Math.PI / 2 * s / 0.62), 0.75) : 0.64 - (s - 0.62) * 0.38);
            const keel = s => 0.04 + 0.12 * Math.abs(s - 0.55);
            const red = EM('#b4432c'), white = EM('#e6dfcf'), wood = EM('#8a6440'), blue = EM('#2f5f8a');
            // the hull: five strakes from the gunwale down to the keel, both sides, bow (s = 0) to the transom (s = 1)
            const rows = [[1, 0.56], [0.92, 0.42], [0.74, 0.26], [0.42, 0.12], [0, 0]];
            const pt = (s, r, side) => { const q = rows[r]; return at(s, side * hb(s) * q[0], r === 4 ? keel(s) : Math.max(keel(s), q[1])); };
            const N = 8;
            for (let i = 0; i < N; i++) {
                const s0 = i / N, s1 = (i + 1) / N;
                for (let r = 0; r < 4; r++) for (const side of [-1, 1]) {
                    const m = r === 0 ? red : r === 1 ? blue : white;
                    // (from the corner toward the stern: from the bow's, at the stem both sides drew the same sliver, in stripes)
                    F.Q(m, [pt(s1, r, side), pt(s1, r + 1, side), pt(s0, r + 1, side), pt(s0, r, side)]);
                }
            }
            // the transom across the stern
            F.Q(white, [pt(1, 0, -1), pt(1, 0, 1), pt(1, 2, 1), pt(1, 3, 0), pt(1, 2, -1)]);
            // the seats, and the oars shipped along them
            for (const s of [0.42, 0.72]) { const p = at(s, 0, 0.36); F.O(wood, p[0], p[1], p[2], a + Math.PI / 2, hb(s) * 0.92, 0.025, 0.11); }
            for (const sd of [-1, 1]) {
                const b = at(0.2, sd * 0.3, 0.42), t = at(0.98, sd * 0.24, 0.46);
                F.T(wood, b[0], b[1], b[2], t[0], t[1], t[2], 0.025, 0.025, null, 5);
                const bl = at(1.02, sd * 0.24, 0.47);
                F.O(wood, bl[0], bl[1], bl[2], a, 0.22, 0.012, 0.07);
            }
        }
        /** A little shuttle side-on along u (its nose to +u) on its legs at (u, v), ground at `base`. */
        function endShuttle(F, u, v, base) {
            const hull = EM('#e9edf3', null), dark = EM('#3a404a'), red = EM('#c8402e'), glass = glow(contrast ? '#ffffff' : '#7cc4ff');
            const y = base + 1.0, r = 0.46;
            F.T(hull, u - 1.5, v, y, u + 1.15, v, y, r, r, hull, 14);
            F.K(hull, u + 1.15, v, y, u + 2.05, v, y, r, 14);
            F.T(red, u + 0.4, v, y, u + 0.7, v, y, r + 0.012, r + 0.012, null, 14);
            F.S(glass, u + 1.2, v, y + 0.2, 0.3, 0.6, true);
            // delta wings (each side) and the tail fin
            for (const s of [-1, 1]) F.Q(hull, [[u - 1.35, v + s * 0.35, y - 0.18], [u + 0.55, v + s * 0.35, y - 0.18], [u - 1.35, v + s * 1.65, y - 0.3]]);
            F.Q(hull, [[u - 1.45, v, y + 0.35], [u - 0.75, v, y + 0.35], [u - 1.5, v, y + 1.25]]);
            // (its red tip painted on each side, a few millimetres off the fin: in its plane, the two showed through each other)
            for (const s of [-1, 1]) F.Q(red, [[u - 1.48, v + s * 0.005, y + 0.95], [u - 1.3, v + s * 0.005, y + 0.95], [u - 1.5, v + s * 0.005, y + 1.22]]);
            // the engine, and its legs to the pad
            F.T(dark, u - 1.5, v, y, u - 1.85, v, y, 0.34, 0.42, null, 12);
            for (const [lu, lv] of [[-1.0, 0.5], [-1.0, -0.5], [0.85, 0]]) F.T(dark, u + lu * 0.8, v + lv * 0.6, y - 0.3, u + lu, v + lv, base + 0.02, 0.04, 0.04, null, 6);
            for (const [lu, lv] of [[-1.0, 0.5], [-1.0, -0.5], [0.85, 0]]) F.C(dark, u + lu, v + lv, 0.12, base, base + 0.04, null, 10);
            // the door on the side facing the square, lit inside, and its ramp down
            F.Q(glow(contrast ? '#ffffff' : '#ffd9a0'), [[u - 0.35, v - r - 0.01, y - 0.35], [u + 0.25, v - r - 0.01, y - 0.35], [u + 0.25, v - r - 0.01, y + 0.3], [u - 0.35, v - r - 0.01, y + 0.3]]);
            F.Q(dark, [[u - 0.35, v - r, y - 0.38], [u + 0.25, v - r, y - 0.38], [u + 0.25, v - r - 1.2, base + 0.03], [u - 0.35, v - r - 1.2, base + 0.03]]);
        }
        /** A doorway's leaf of planks with iron straps, hinged at (u, v), w wide, h tall, turned a from lying along +u. */
        function endLeaf(F, m, strap, u, v, y, w, h, a, thick) {
            const c = Math.cos(a), s = Math.sin(a), t2 = (thick || 0.08) / 2;
            F.O(m, u + c * w / 2, v + s * w / 2, y + h / 2, a, w / 2, h / 2, t2);
            F.taken(u + c * w / 2, v + s * w / 2, w / 2 + 0.15);
            if (strap) for (const yy of [0.35, h / 2, h - 0.35]) F.O(strap, u + c * w * 0.45, v + s * w * 0.45, y + yy, a, w * 0.43, 0.035, t2 + 0.012);
        }
        /**
         * The way on past the end of a passage, a stair or a doorway (you never walk into a brick wall to enter a new
         * maze: you go through a door, or a clear way forward; the flat panel of light that ended them read as a
         * wall): a passage across the end, open to both
         * sides (side 0) or turning one way (side +1 right, -1 left as you look out), so the way plainly goes on round
         * the corner. Its light is along it, round the corners where the lamp itself is out of sight: it falls on the
         * far wall and the floor. Its far wall is the place's own (o.dress dresses it: a banner, a window, a screen).
         * Its arms run to the cell's sides (o.reach: no further), and on into the cell beside where nothing stands
         * there; their ends stay out of sight from the square.
         *   o: { v: where the passage meets it, w: its width, hw: the passage's half width, y: its floor, h: its height
         *        (to the roof's underside), wall, floor, roof: materials, side, col: its light, k, wtile, ftile, th,
         *        reach, dress(v1, top) }
         * Returns { arm: [left reach, right reach], v0, v1: its near side and far wall, mid: its middle line, y,
         * side: the way the walk out turns, dark }.
         *
         * In shadow unless o.lit (going through doors never leads straight into a brick wall: where you go through
         * somewhere, a dark shadow shows you cannot see into the next place from there): past its mouth the light
         * falls away to near black (F.shade), with no lamp along it, no light at its arms' ends and nothing dressing its
         * far wall, so through the way in or out you see only dark; the walk out goes into it and the view fades to
         * black (world.js wayLight 'dark').
         */
        function endOnward(F, o) {
            const th2 = o.th || 0.3, v0 = o.v, v1 = o.v + o.w, y = o.y, top = y + o.h, wt = { tile: o.wtile || 2 };
            const cap = o.reach || CELL + 1.9, room = s => Math.min(cap, F.free(1, s) ? CELL + 1.9 : 2 - th2 - 0.03);
            // (room one side and none the other: it turns that way)
            const side = o.side != null ? o.side : room(1) > room(-1) + 1 ? 1 : room(-1) > room(1) + 1 ? -1 : 0;
            // (arms too short to be a way on beside a wide way to it: the opening into it narrows, its shoulders built)
            const pw = Math.max(o.pw || 0, o.hw), most = Math.max(side >= 0 ? room(1) : 0, side <= 0 ? room(-1) : 0);
            const hw = o.narrow === false || most - o.hw >= 0.9 ? o.hw : Math.max(0.55, Math.min(o.hw, most - 1.0));
            const reach = s => (side && s !== side ? hw : room(s));
            const aL = reach(-1), aR = reach(1), dark = !o.lit;
            // (in shadow: from its mouth's edge to near black half a metre or so in, all of it, roof to floor; near black
            // as shown, the light being linear: 0.006 shows as about 7%)
            if (dark) F.shade(-aL - th2 - 0.05, aR + th2 + 0.05, y - 0.25, top + 0.4, v0 - th2 - 0.15, v0 + Math.min(0.7, o.w * 0.5), 0.006);
            // its light, just round each corner: on the far wall and the floor, the lamp itself not seen (first: light is
            // baked into what is built after it)
            if (!dark) for (const s of [-1, 1]) { const a = s > 0 ? aR : aL; if (a > hw + 0.01) F.light(s * Math.min(a - 0.3, hw + 0.5), (v0 + v1) / 2, y + Math.min(o.h - 0.35, 2.1), o.col || '#ffc070', o.k || 1.8, 4.5); }
            F.G(o.floor, -aL, aR, v0, v1, y, o.ftile || 2, 0.6);
            // the far wall and the roof, their faces lit point by point (the light from along the arms shows on them)
            // (its walls up under the roof, not through it, and each between the next: where two were built in the same
            // place their faces were one, in stripes)
            const wTop = o.roof !== false ? top + 0.004 : top + 0.3;
            F.V(o.wall, -aL - th2, aR + th2, v1, y - 0.1, top + 0.3, o.wtile || 2, 0.45);
            F.B(o.wall, -aL, aR, v1 + 0.004, v1 + th2, y - 0.1, wTop, wt);
            if (o.roof !== false) {
                F.R(o.roof || o.wall, -aL - th2, aR + th2, v0 - th2, v1 + th2, top, o.wtile || 2, 0.6);
                F.B(o.roof || o.wall, -aL - th2, aR + th2, v0 - th2, v1 + th2, top + 0.004, top + 0.3, wt);
            }
            for (const s of [-1, 1]) {
                const a = s > 0 ? aR : aL;
                // (closed this side: the passage's own side runs on to the far wall, a shoulder out to the way to it; from
                // where the way to it ends its walls, v0 - th2, so no slit of sky shows between them)
                if (a <= hw + 0.01) {
                    F.B(o.wall, s > 0 ? hw : -hw - th2, s > 0 ? hw + th2 : -hw, v0 - th2, v1 + th2, y - 0.1, wTop, wt);
                    if (pw > hw + 0.01) F.B(o.wall, s > 0 ? hw + th2 : -pw - th2, s > 0 ? pw + th2 : -hw - th2, v0 - th2, v0 - 0.01, y - 0.1, wTop, wt);
                    continue;
                }
                // the arm's near side (behind the passage's own side: seen walking along the arm) and its end
                const n0 = s > 0 ? hw : -a - th2, n1 = s > 0 ? a + th2 : -hw;
                F.V(o.wall, n0, n1, v0, y - 0.1, top + 0.3, o.wtile || 2, 0.5, true);
                F.B(o.wall, s > 0 ? hw : -a, s > 0 ? a : -hw, v0 - th2, v0 - 0.004, y - 0.1, wTop, wt);
                F.B(o.wall, s > 0 ? a : -a - th2, s > 0 ? a + th2 : -a, v0 - th2, v1 + th2, y - 0.1, wTop, wt);
                // a short arm (no room in the cell beside) ends in the light of the way on: walking out turns into it and
                // goes into its light (out of sight from the square, round the corner)
                if (a < CELL && !dark) { const p = F.P(s * (a - 0.02), (v0 + v1) / 2), ud = F.vec(1, 0); spots.glows.push({ x: p[0], y: y + Math.min(o.h, 2.6) / 2, z: p[1], w: v1 - v0 - 0.04, h: Math.min(o.h, 2.6), face: Math.atan2(-s * ud[0], -s * ud[2]), color: o.col || '#ffc070', k: 0.8 }); }
            }
            if (o.area !== false) F.area(-aL - th2, aR + th2, v0 - th2, v1 + th2);
            const way = side || (aR >= aL ? 1 : -1);
            if (o.dress && !dark) o.dress(v1, top, way);
            return { arm: [aL, aR], v0: v0, v1: v1, mid: (v0 + v1) / 2, y: y, hw: hw, side: way, dark: dark };
        }
        /** A banner hung flat on a wall facing back into the square at (u, v): its rod, the cloth to a point, a band. */
        function endBanner(F, u, v, yTop, w, h, cloth, band) {
            F.B(ironM, u - w / 2 - 0.06, u + w / 2 + 0.06, v - 0.06, v - 0.02, yTop - 0.04, yTop);
            F.Q(cloth, [[u - w / 2, v - 0.03, yTop - 0.04], [u + w / 2, v - 0.03, yTop - 0.04], [u + w / 2, v - 0.03, yTop - h + 0.25], [u, v - 0.03, yTop - h], [u - w / 2, v - 0.03, yTop - h + 0.25]]);
            if (band) F.B(band, u - w / 2, u + w / 2, v - 0.045, v - 0.035, yTop - 0.42, yTop - 0.3);
        }
        /** A tall arched window in a wall facing back into the square at (u, v): night sky in it, its stone frame and
         *  leading, moonlight falling in. */
        function endWindow(F, u, v, y, w, h, sky, frame) {
            const n = 8, r = w / 2, spring = y + h - r;
            const pts = [[u - r, v - 0.02, y], [u + r, v - 0.02, y]];
            for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; pts.push([u + r * Math.cos(a), v - 0.02, spring + r * Math.sin(a)]); }
            // (a fan from the sill's middle: the glass in one piece)
            const mid = [u, v - 0.02, y + 0.01], ring = [[u + r, v - 0.02, y]].concat(pts.slice(2)).concat([[u - r, v - 0.02, y]]);
            for (let i = 0; i < ring.length - 1; i++) F.Q(sky, [mid, ring[i], ring[i + 1]]);
            for (const s of [-1, 1]) F.B(frame, u + s * r - (s > 0 ? 0 : 0.1), u + s * r + (s > 0 ? 0.1 : 0), v - 0.08, v, y - 0.1, spring);
            F.B(frame, u - r - 0.14, u + r + 0.14, v - 0.12, v, y - 0.14, y);
            F.B(ironM, u - 0.02, u + 0.02, v - 0.04, v - 0.02, y, spring + r - 0.02);
            for (let k = 1; k <= 3; k++) F.B(ironM, u - r, u + r, v - 0.04, v - 0.02, y + k * (spring - y) / 4 - 0.015, y + k * (spring - y) / 4 + 0.015);
        }
        /** A ring of boxes standing in the wall's plane (an airlock's rim): centre (u, yc), radius r, n pieces. */
        function endRing(F, m, u, v, yc, r, wr, depth, n) {
            for (let i = 0; i < n; i++) {
                const t = (i + 0.5) / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), half = Math.PI * r / n + 0.01;
                const o = F.W(u + c * r, v, yc + s * r), tg = F.vec(-s * half, 0, c * half), rd = F.vec(c * wr / 2, 0, s * wr / 2), dp = F.vec(0, depth / 2, 0);
                obox(m, o, tg, rd, dp, F.ck);
            }
        }
        /** The view out in daylight, far off and lit as painted (no fog): the sea from v0 out at seaY (unless o.sea is
         *  false), the sky (o.sky: a sky picture, the place's own jungle sky by default) standing beyond it. */
        function endView(F, o) {
            const FAR = 60, seaY = o.seaY != null ? o.seaY : y0 - 0.42;
            if (o.sea !== false) {
                const seaV = VM('#5fb4c8', tid + '/floor-shallows');
                const corners = [[-FAR, o.v0], [FAR, o.v0], [FAR, FAR], [-FAR, FAR]].map(q => F.W(q[0], q[1], seaY));
                const ids = corners.map(p => seaV.b.vert(p[0], p[1], p[2], p[0] / 4, -p[2] / 4, contrast ? LIT1 : [1.05, 1.05, 1.05]));
                seaV.b.tri(ids[0], ids[1], ids[2]); seaV.b.tri(ids[0], ids[2], ids[3]); seaV.b.tri(ids[0], ids[2], ids[1]); seaV.b.tri(ids[0], ids[3], ids[2]);
            }
            const sky = o.sky || tid + '/sky-jungle';
            if (!contrast && api.tex(sky)) {
                const skyV = VM('#9fd0ff', sky), D = FAR, tl = F.W(-D * 1.6, D, y0 - 7), tr2 = F.W(D * 1.6, D, y0 - 7), br = F.W(D * 1.6, D, y0 + 62), bl = F.W(-D * 1.6, D, y0 + 62);
                const ids = [[tl, 0.002, 0], [tr2, 0.998, 0], [br, 0.998, 0.746], [bl, 0.002, 0.746]].map(q => skyV.b.vert(q[0][0], q[0][1], q[0][2], q[1], q[2], [1, 1, 1]));
                skyV.b.tri(ids[0], ids[1], ids[2]); skyV.b.tri(ids[0], ids[2], ids[3]); skyV.b.tri(ids[0], ids[2], ids[1]); skyV.b.tri(ids[0], ids[3], ids[2]);
            }
        }
        const BUILD = {
            /** The hold: a ladder up the wall to the open hatch in the deck above, the sky through it, daylight falling in. */
            hatch: (F, isExit) => {
                const wood = EM('#7a5232', kit.beams ? kit.beams.mat : null), top = y0 + H;
                for (const s of [-1, 1]) F.B(wood, s * 0.3 - 0.04, s * 0.3 + 0.04, -0.27, -0.16, y0, top);
                for (let y = y0 + 0.28; y < top - 0.12; y += 0.3) F.T(wood, -0.27, -0.21, y, 0.27, -0.21, y, 0.024, 0.024, null, 6);
                const hu = 0.62, v0 = -1.3;
                F.B(wood, -hu - 0.16, hu + 0.16, v0 - 0.16, v0, top - 0.2, top);
                // (its sides from the front one back, not through it: their ends and its were one, in stripes)
                for (const s of [-1, 1]) F.B(wood, s > 0 ? hu : -hu - 0.16, s > 0 ? hu + 0.16 : -hu, v0, 0, top - 0.2, top);
                const c = F.P(0, v0 / 2);
                spots.glows.push({ x: c[0], y: top - 0.012, z: c[1], w: 2 * hu, h: -v0, face: F.face, color: '#d6ecff', k: isExit ? 1 : 0.9, flat: true });
                spots.shafts.push({ x: c[0], z: c[1], y0: y0, y1: top - 0.02, w: 2 * hu, h: -v0, face: F.face, color: '#fff4dc', k: isExit ? 1 : 0.8 });
                F.light(0, v0 / 2, top - 0.5, '#e8f2ff', isExit ? 2.2 : 1.8, 5);
                // (a coil of rope by the ladder's foot)
                for (let i = 0; i < 3; i++) { const p = F.W(-0.75, -0.45, y0 + 0.05 + i * 0.07); tube(EM('#b89a62'), [p[0] - 0.01, p[1], p[2]], [p[0] + 0.01, p[1] + 0.06, p[2]], 0.26 - i * 0.03, 0.24 - i * 0.03, 14, F.ck); }
                return F.spot(0, -0.26, 1.24, H - 0.05, 'hatch');
            },
            /** The landing beach on Jungle Island, where you waded ashore: sand from the way in down to the island's shore (its
             *  beach runs on round the island: kit.island), the rowing boat pulled up, palms leaning out to sea, rocks at
             *  the water's edge, and the Sea Sprite at anchor out in the bay. */
            beach: (F) => {
                const I = island, gy = groundY, sea = I ? I.seaY : y0 - 0.45;
                const sandM = EG('#d8c38c', tid + '/floor-sand'), rock = EW('#7a7466', 'pirate/mat-searock');
                const cellAt = (u, v) => { const p = F.P(u, v); return key(Math.floor(p[0] / CELL), Math.floor(p[1] / CELL)); };
                const landAt = (u, v) => !I || I.land.has(cellAt(u, v));
                const sandAt = (u, v) => { const p = F.P(u, v); return I ? I.sandY(p[0], p[1]) : gy; };
                // the sand from the way in to the shore, over the open ground behind it
                F.G(sandM, -5.6, 5.6, 0, CELL, (u, v) => y0 - 0.006 - v / CELL * 0.01, 3, 1);
                F.area(-6, 6, 0, CELL);
                // (where the water's edge is along a line straight out at u: the first v past the shore with the sand at the sea)
                const edgeAt = (u, from) => { for (let v = from; v < from + 14; v += 0.25) if (!landAt(u, v) && sandAt(u, v) <= sea + 0.02) return v; return null; };
                // the boat you rowed ashore in, pulled up on the sand, its bow up the beach (where the water comes
                // nearest, just to one side of the way in)
                let boat = null;
                {
                    let bu = 1.7, ve = null;
                    for (const u of [1.7, -1.7, 2.6, -2.6, 3.4, -3.4]) { const e = edgeAt(u, 2); if (e != null && (ve == null || e < ve - 0.3)) { bu = u; ve = e; } }
                    if (ve != null) {
                        const bv = Math.max(CELL + 0.9, ve - 1.4), yb = sandAt(bu, bv);
                        endBoat(F, bu, bv, yb - 0.06, Math.PI / 2 + 0.35, Math.max(-0.4, sandAt(bu, bv + 1.3) - sandAt(bu, bv - 1.3)));
                        F.taken(bu, bv, 1.5);
                        boat = [bu, bv];
                    }
                }
                // (the way back out walks down the sand toward it: endPath)
                F.boat = boat; F.groundAt = sandAt;
                // (clear of the boat: its middle and its bow up the beach)
                const byBoat =(u, v, r) => !!boat && (Math.hypot(u - boat[0], v - boat[1]) < r + 1.1 || Math.hypot(u - boat[0] + 0.5, v - boat[1] + 1.5) < r + 0.5);
                // palms on the land along the top of the beach, leaning out to sea
                for (const [pu, pv, ph, pa] of [[-4.4, 2.7, 5.2, 1.85], [4.7, 3.1, 4.6, 1.3], [-8.7, 2.6, 5.6, 1.62], [8.9, 3.0, 5.0, 1.45], [2.7, 3.0, 4.3, 1.4], [-2.8, 3.0, 4.4, 1.7]]) {
                    if (!landAt(pu, pv) || landAt(pu, pv + 2) || byBoat(pu, pv, 0.5)) continue;
                    endPalm(F, pu, pv, Math.abs(pu) < 5.6 ? y0 - 0.01 : gy, ph, pa);
                    F.taken(pu, pv, 0.7);
                }
                // rocks at the water's edge
                for (const [ru, rr] of [[-2.5, 0.42], [-1.8, 0.26], [3.3, 0.5], [-6.2, 0.36]]) {
                    const v = edgeAt(ru, 2);
                    if (v != null && !byBoat(ru, v + 0.1, rr)) F.S(rock, ru, v + 0.1, sea - 0.06, rr, 0.55);
                }
                // the Sea Sprite at anchor out in the bay: open water all round her, side-on to the beach
                if (I) {
                    const eye = F.P(0, -2);
                    let at = null;
                    // (nearest straight back first, so she is in view when you turn round: then further round)
                    for (const ang of [0, -0.3, 0.3, -0.55, 0.55, -0.8, 0.8, -1.05, 1.05, -1.3, 1.3]) {
                        for (const dd of [22, 26, 30, 18, 34, 38]) {
                            const cu = Math.sin(ang) * dd, cv = Math.cos(ang) * dd, lu = Math.cos(ang), lv = -Math.sin(ang);
                            let clear = true;
                            for (const t of [-6, -3, 0, 3, 6]) for (const w of [-2.4, 0, 2.4]) {
                                const p = F.P(cu + lu * t + Math.sin(ang) * w, cv + lv * t + Math.cos(ang) * w);
                                if (I.dist(p[0], p[1]) < 3) clear = false;
                            }
                            // (seen from the way in across open water: no part of the island between)
                            for (let t = 0.1; t < 0.9 && clear; t += 0.04) {
                                const p = F.P(cu * t, CELL + (cv - CELL) * t);
                                if (I.land.has(key(Math.floor(p[0] / CELL), Math.floor(p[1] / CELL)))) clear = false;
                            }
                            if (clear) { at = [cu, cv]; break; }
                        }
                        if (at) break;
                    }
                    if (at) { const p = F.P(at[0], at[1]); F.pic(['seasprite', 'exit-docks'], at[0], at[1], sea, 8.5, 12, { sink: 0.1, shadow: false, face: Math.atan2(eye[0] - p[0], eye[1] - p[1]), range: 0.05 }); }
                }
                return F.spot(0, 0.5, 2.4, 2.8, 'beach', { open: true });
            },
            /** Stone steps up (the cliff steps into the caves, or the castle stairs: a runner, torches) to a landing and the
             *  way on across it, lit along it (a clear way forward, never a brick wall). In the caves, with open
             *  ground beyond their head, they come out under the sky over the sea. */
            steps: (F, isExit) => {
                const cave = rough > 0.1;
                const wallM2 = EW('#6a6a66', kit.wall.mat), stepM = EG('#8a8478', cave ? tid + '/floor-rock' : stoneTex), roofM = EW('#4a4a48', ceil ? ceil.mat : kit.wall.mat);
                const hw = endHW, lo = y0 - 0.25, sky = cave && F.free(2, 0) && F.free(2, -1) && F.free(2, 1);
                const n = sky ? 11 : 8, len = sky ? 3.74 : 2.5, rise = sky ? 2.2 : 1.6, top = y0 + rise, th2 = sky ? 0.4 : 0.25;
                const day = '#fff0d0', col = cave ? day : isExit ? '#ffd08a' : '#ffc070';
                F.stair = { len: len, rise: rise };
                // what gives light first (it is baked into what is built after it): the torch up the wall, and the way on
                // across the head of the stairs, lit along it (in the open: the daylight over the head of the steps)
                if (!cave) endTorch(F, -hw, len * 0.45, y0 + 1.95 + rise * 0.45, 1, 0, 2.0);
                if (sky) { F.light(0, len - 0.2, top + 1.6, day, 2.6, 6.5); F.light(0, len * 0.4, y0 + 2.4, day, 1.0, 4); }
                else F.turn = endOnward(F, {
                    v: len, w: 1.2, hw: hw, pw: hw, y: top, h: 2.7, th: th2, wall: wallM2, floor: stepM, col: col, k: cave ? 2.4 : 1.9, wtile: 2,
                    dress: cave ? null : (v1) => endBanner(F, 0, v1, top + 2.45, 0.6, 1.75, EM('#8e2228'), EM('#c9a03a'))
                });
                // the walls up the stairs (in the open: on past their head), the steps, the roof up to the way on's (in the
                // open: ending in a lip, the sky past it), the lintel where it meets the square's roof
                const L = sky ? 2.3 : len - th2, R1 = sky ? y0 + H + 1.2 : top + 2.7, hi = R1 + 0.5;
                const roof = v => y0 + H + (R1 - y0 - H) * Math.max(0, Math.min(1, v / L));
                const wEnd = sky ? len + 3.2 : len - th2;
                for (const s of [-1, 1]) {
                    F.B(wallM2, s > 0 ? hw : -hw - th2, s > 0 ? hw + th2 : -hw, 0, wEnd, lo, sky ? top + 3.2 : hi, { tile: 2 });
                    if (!sky) F.B(stepM, s > 0 ? hw : -hw - th2, s > 0 ? hw + th2 : -hw, wEnd, len, lo, top, { tile: 1 });
                }
                for (let i = 0; i < n; i++) F.B(stepM, -hw, hw, i * len / n, len, lo, y0 + rise * (i + 1) / n, { tile: 1 });
                F.Q(roofM, [[-hw - th2, 0, roof(0)], [hw + th2, 0, roof(0)], [hw + th2, L, roof(L)], [-hw - th2, L, roof(L)]], 2.2);
                F.B(roofM, -hw - th2, hw + th2, -0.05, 0.3, y0 + H - ceilRough - 0.16, roof(0.3) + 0.1, { tile: 2 });
                if (sky) {
                    // the lip of the rock roof; the head of the steps a rock shelf out over the sea, the cliff under it; the
                    // view: the sea below, the sky over it
                    F.B(roofM, -hw - th2, hw + th2, L - 0.4, L, roof(L) - 0.3, top + 3.2, { tile: 2, bottom: true });
                    F.B(stepM, -hw - th2, hw + th2, len, len + 2.2, y0 - 1.4, top, { tile: 1.5 });          // (from where the top step stops: lapping it, their tops showed through each other)
                    endView(F, { v0: len + 2.0, seaY: y0 - 0.42 });
                }
                if (!cave) {
                    // a red runner up the middle of the stairs, gold at its edges
                    const red = EG('#8e2228'), gold = EM('#c9a03a');
                    for (let i = 0; i < n; i++) {
                        const v0 = i * len / n, yy = y0 + rise * (i + 1) / n;
                        F.B(red, -0.55, 0.55, v0 - 0.012, v0 + len / n, yy - rise / n, yy + 0.012);
                        for (const s of [-1, 1]) F.B(gold, s * 0.55 - 0.03, s * 0.55 + 0.03, v0 - 0.016, v0 + len / n, yy - rise / n, yy + 0.016);     // (4 mm proud of the red: 2 mm, they showed through)
                    }
                } else {
                    // a rope rail up the rock, and the rock rough at the foot of the walls
                    F.T(EM('#b89a62'), hw - 0.1, 0.1, y0 + 0.95, hw - 0.1, len - 0.1, top + 0.95, 0.03, 0.03, null, 6);
                    for (const v of [0.4, len - 0.3]) F.B(ironM, hw - 0.04, hw, v - 0.03, v + 0.03, y0 + rise * v / len + 0.85, y0 + rise * v / len + 1.0);
                    for (const [ru, rv] of [[-hw + 0.15, 0.6], [-hw + 0.2, len * 0.6], [hw - 0.18, len * 0.4]]) F.S(EW('#5a6a70', kit.wall.mat), ru, rv, y0 + rise * rv / len + 0.05, 0.24, 0.6);
                }
                return F.spot(0, 0.3, 2 * hw, H, 'steps', { open: true });
            },
            /** Out through the ivy: a short rock passage, ivy hung across it, and past it the cove's daylight: with open
             *  ground beyond, the rock opening out on the sand, the sea and the sky; else the passage turning toward it. */
            ivy: (F) => {
                const rockW = EW('#6a5a3a', kit.wall.mat), floorR = EG('#7a6a58', tid + '/floor-rock'), hw = endHW, th2 = 0.4, day = '#fff0c8';
                const roofY = y0 + H - 0.2, open = F.free(1, -1) && F.free(1, 1) && F.free(2, -1) && F.free(2, 0) && F.free(2, 1);
                let ivyV = 1.7, ivyTop = roofY;
                if (open) {
                    // the rock opening out like a cave mouth: the walls flaring, the roof lifting, sand down to the sea, the sky
                    // over it, in daylight (first: light is baked into what is built after it)
                    F.light(0, 2.4, y0 + 2.2, day, 2.6, 7);
                    const len = 3.4, out = 2.8, roof1 = roofY + 1.4, sandM = EG('#cdb88a', tid + '/floor-sand');
                    const sandY = v => y0 - 0.02 - Math.max(0, v - 1.2) * 0.09;
                    for (const s of [-1, 1]) {
                        F.Q(rockW, [[s * hw, 0, y0 - 1], [s * out, len, y0 - 1], [s * out, len, roof1 + 0.3], [s * hw, 0, roofY + 0.3]], 2.2, 'v');
                        F.B(rockW, s > 0 ? out : -out - 1.2, s > 0 ? out + 1.2 : -out, len - 0.4, len + 0.3, y0 - 1, roof1 + 1.5, { tile: 2.2 });
                    }
                    F.Q(rockW, [[-hw - 0.2, 0, roofY], [hw + 0.2, 0, roofY], [out + 0.2, len, roof1], [-out - 0.2, len, roof1]], 2.2);
                    F.B(rockW, -out, out, len - 0.4, len + 0.3, roof1 - 0.3, roof1 + 1.5, { tile: 2.2 });      // (between the two sides, not through them)
                    F.G(floorR, -hw, hw, 0, 1.2, y0, 2, 0.8);
                    F.G(sandM, -6, 6, 1.2, len + 4.5, (u, v) => sandY(v), 2, 1);
                    for (const [ru, rv, rr] of [[-1.6, 1.9, 0.4], [1.8, 2.6, 0.5]]) F.S(rockW, ru, rv, sandY(rv), rr, 0.7);
                    endView(F, { v0: len + 1.0, seaY: y0 - 0.42 });
                    ivyV = 0.45; ivyTop = roofY + 0.15;
                    F.ivyOpen = true;
                } else {
                    // the passage on past the ivy, turning toward the daylight, lit from round the corner
                    F.turn = endOnward(F, { v: 2.3, w: 1.3, hw: hw, pw: hw, y: y0, h: H - 0.2, th: th2, wall: rockW, floor: floorR, col: day, k: 2.4, wtile: 2 });
                    for (const s of [-1, 1]) F.B(rockW, s > 0 ? hw : -hw - th2, s > 0 ? hw + th2 : -hw, 0, 2.3 - th2, y0 - 0.2, roofY + 0.4, { tile: 2 });
                    F.B(rockW, -hw - th2, hw + th2, -0.05, 2.3 - th2, roofY, roofY + 0.4, { tile: 2, bottom: true });
                    F.G(floorR, -hw, hw, 0, 2.3, y0, 2, 0.8);
                }
                F.B(rockW, -hw - th2, hw + th2, -0.05, 0.3, y0 + H - ceilRough - 0.16, roofY + 0.05, { tile: 2 });
                // the ivy: strands down from the rock across the way, parted in the middle
                const ivy = [EM('#3e7a2e'), EM('#5a9a3a'), EM('#2f6424')];
                for (let i = 0; i < 17; i++) {
                    const u = -hw + 0.1 + i * (2 * hw - 0.2) / 16, mid = Math.abs(u) < 0.45, bot = y0 + (mid ? 1.5 + Math.abs(u) : 0.35 + ((i * 7) % 5) * 0.12);
                    for (let y = ivyTop - 0.05, k = 0; y > bot; y -= 0.16, k++) {
                        const sw = ((i + k) % 2 ? 0.07 : -0.07), v = ivyV + ((i * 3 + k) % 4) * 0.03;
                        F.Q(ivy[(i + k) % 3], [[u + sw, v, y], [u + sw + 0.11, v - 0.02, y - 0.06], [u + sw, v, y - 0.17], [u + sw - 0.11, v + 0.02, y - 0.06]]);
                    }
                }
                return F.spot(0, 0.3, 2 * hw, H, 'ivy', { open: true });
            },
            /** Mission control's own door: a white front on the container stack, its glass doors slid open, lit windows, a
             *  dish on the roof; through the doors its lobby, and the control room's hall across the end, lit along it, its
             *  big screen and consoles on the far wall. */
            building: (F) => {
                const wall = EW('#e4e8ee', 'space/mat-panels'), dark = EM('#3a4048'), sq = stCell ? stCell.c : kit.square;
                const dh = 2.4, dw = 0.75, top = y0 + H, f0 = -sq - 0.1, lw = 0.95, v0 = 1.3, hallH = 2.8, th2 = 0.25, kw = 1.97, kd = CELL - 0.05, wl = 2 - 0.01;
                const floorM = EG('#9aa4b0', 'space/floor-mat'), cool = '#dcecff';
                F.front = f0;
                // what gives light first (it is baked into what is built after it): the porch, the lobby, and the hall
                F.light(0, f0 - 0.9, y0 + 2.2, '#e8f4ff', 1.4, 4.5);
                F.light(0, 0.6, y0 + 2.3, cool, 1.1, 3.5);
                F.turn = endOnward(F, {
                    v: v0, w: 1.5, hw: lw, pw: lw, y: y0, h: hallH, th: th2, wall: wall, floor: floorM, col: cool, k: 1.8, wtile: 3, reach: kw - th2,
                    dress: (v1) => {
                        // the big screen: the rocket's way round the planet, and the consoles under it
                        F.B(dark, -1.3, 1.3, v1 - 0.05, v1, y0 + 1.05, y0 + 2.55);
                        F.B(glow(contrast ? '#ffffff' : '#2f6fb8'), -1.2, 1.2, v1 - 0.07, v1 - 0.05, y0 + 1.13, y0 + 2.47);
                        for (let i = 0; i < 9; i++) { const t = i / 8, u = -1.0 + 2.0 * t, yy = y0 + 1.35 + Math.sin(t * Math.PI) * 0.8; F.B(glow(contrast ? '#ffffff' : '#bfe6ff'), u - 0.05, u + 0.05, v1 - 0.08, v1 - 0.07, yy - 0.02, yy + 0.02); }
                        F.S(glow(contrast ? '#ffffff' : '#6fd08a'), 0.75, v1 - 0.08, y0 + 1.75, 0.16, 1, true);
                        for (const cu of [-0.95, 0, 0.95]) {
                            F.B(dark, cu - 0.4, cu + 0.4, v1 - 0.42, v1 - 0.1, y0, y0 + 0.78);
                            F.B(glow(contrast ? '#ffffff' : '#7cf0c0'), cu - 0.32, cu + 0.32, v1 - 0.38, v1 - 0.16, y0 + 0.78, y0 + 0.795);
                        }
                    }
                });
                // the front: round the door, its glass doors slid open, the canopy, the sign, the windows upstairs
                F.B(wall, -wl, -dw, f0, 0, y0, top, { tile: 3 });
                F.B(wall, dw, wl, f0, 0, y0, top, { tile: 3 });
                F.B(wall, -dw, dw, f0, 0, y0 + dh, top, { tile: 3 });
                for (const s of [-1, 1]) F.B(EM('#a9d6ee'), s > 0 ? dw - 0.02 : -dw - 0.72, s > 0 ? dw + 0.72 : -dw + 0.02, f0 - 0.07, f0 - 0.02, y0 + 0.02, y0 + dh - 0.04);
                F.B(dark, -dw - 0.06, dw + 0.06, f0 - 0.04, f0, y0 + dh, y0 + dh + 0.08);
                F.B(dark, -1.15, 1.15, f0 - 0.95, f0, y0 + dh + 0.25, y0 + dh + 0.37, { bottom: true });
                F.B(dark, -0.95, 0.95, f0 - 0.06, f0, y0 + dh + 0.5, y0 + 3.3);     // (up to the windows' frames, not into them)
                F.B(glow(contrast ? '#ffffff' : '#5fb0ff'), -0.85, 0.85, f0 - 0.08, f0 - 0.06, y0 + dh + 0.66, y0 + dh + 0.78);
                for (const wu of [-1.15, 0, 1.15]) {
                    F.B(dark, wu - 0.42, wu + 0.42, f0 - 0.04, f0, y0 + 3.3, y0 + 4.35);
                    F.B(glow(contrast ? '#ffffff' : '#cfe8ff'), wu - 0.36, wu + 0.36, f0 - 0.06, f0 - 0.04, y0 + 3.36, y0 + 4.29);
                }
                // the lobby (the building solid beside it), its floor and ceiling; the building over it, over the hall and
                // behind it, its foot under the floors, its dark cap
                const back = F.turn.v1 + th2;
                for (const s of [-1, 1]) F.B(wall, s > 0 ? lw : -kw, s > 0 ? kw : -lw, 0, v0 - th2, wallFoot, top, { tile: 3 });
                F.G(floorM, -lw, lw, 0, v0, y0, 2, 0.6);
                F.R(wall, -lw, lw, 0, v0 - th2, y0 + hallH, 3, 0.6);
                F.B(wall, -lw, lw, 0, v0 - th2, y0 + hallH + 0.004, top, { tile: 3 });
                F.B(wall, -kw, kw, v0 - th2, back, y0 + hallH + 0.3, top, { tile: 3 });
                F.B(wall, -kw, kw, back, kd, wallFoot, top, { tile: 3 });
                if (wallFoot < y0 - 0.04) F.B(wall, -kw, kw, 0, back, wallFoot, y0 - 0.03, { tile: 3 });
                F.B(dark, -2.02, 2.02, -0.02, CELL - 0.03, top, top + 0.12, { tile: 1 });
                // the dish and the mast on the roof
                const mast = EM('#9aa4b2', 'space/mat-metal'), m0 = 1.2 - sq;
                F.T(mast, -0.9, m0, top, -0.9, m0, top + 1.1, 0.05, 0.05, null, 6);
                F.K(EM('#e8ecf0'), -0.9, m0 - 0.15, top + 1.35, -0.9, m0 + 0.35, top + 0.95, 0.75, 16, true);
                F.T(mast, -0.9, m0 - 0.15, top + 1.35, -0.9, m0 - 0.58, top + 1.62, 0.02, 0.02, null, 5);
                F.T(mast, 1.1, m0 + 0.4, top, 1.1, m0 + 0.4, top + 2.2, 0.035, 0.02, null, 6);
                F.S(glow(contrast ? '#ffffff' : '#ff5040'), 1.1, m0 + 0.4, top + 2.25, 0.07, 1, true);
                F.area(-2, 2, 0, CELL);
                return F.spot(0, f0 - 0.12, 2 * dw, dh, 'building', { open: true });
            },
            /** A round airlock hatch in the wall: its rim, its lights, the round door swung open (the way in) or slid away;
             *  through it the docking tube, and the corridor across its end, lit along it, space through the window in its
             *  far wall and a lit arrow the way it goes to the shuttle. */
            airlock: (F, isExit) => {
                const rim = EM('#c9ced6', 'space/mat-metal'), dark = EM('#3a404a'), panelM = EW('#d8dde4', 'space/mat-panels');
                const cell = isExit ? exCell : stCell, sq = cell ? cell.c : kit.square, f0 = -sq, yc = y0 + 1.35, R = 0.99, cw = 0.9, v0 = 1.2, th2 = 0.25, tubeH = 2.6;
                const floorM = EG('#8a92a0', 'space/floor-grating'), cool = isExit ? '#e0f0ff' : '#cfe0ff';
                F.front = f0;
                // what gives light first (it is baked into what is built after it): before the hatch, in the tube, and the
                // corridor across its end
                F.light(0, f0 - 0.6, yc, '#dcecff', isExit ? 2.0 : 1.5, 4.5);
                F.light(0, 0.5, y0 + 2.2, cool, 1.3, 3.5);
                F.turn = endOnward(F, {
                    v: v0, w: 1.5, hw: cw, pw: cw, y: y0, h: tubeH, th: th2, wall: panelM, floor: floorM, col: cool, k: 1.7, wtile: 3,
                    dress: (v1, top, way) => {
                        // the window: space, in a metal frame (far off, lit as it is)
                        const W2 = VM('#1a2440', 'space/sky-asteroids'), x0 = -0.95, x1 = 0.95, ya = y0 + 0.95, yb = y0 + 2.05;
                        const q = [[x0, ya, 0.30, 0.30], [x1, ya, 0.62, 0.30], [x1, yb, 0.62, 0.58], [x0, yb, 0.30, 0.58]].map(c => { const p = F.W(c[0], v1 - 0.03, c[1]); return W2.b.vert(p[0], p[1], p[2], c[2], c[3], contrast ? LIT1 : [1, 1, 1]); });
                        W2.b.tri(q[0], q[1], q[2]); W2.b.tri(q[0], q[2], q[3]); W2.b.tri(q[0], q[2], q[1]); W2.b.tri(q[0], q[3], q[2]);
                        for (const s of [-1, 1]) F.B(rim, s > 0 ? x1 : x0 - 0.08, s > 0 ? x1 + 0.08 : x0, v1 - 0.08, v1, ya - 0.08, yb + 0.08);
                        for (const yy of [ya - 0.08, yb]) F.B(rim, x0 - 0.08, x1 + 0.08, v1 - 0.08, v1, yy, yy + 0.08);
                        // a lit arrow on the wall the way the corridor goes, to the shuttle
                        const au = way * 1.35;
                        F.Q(glow(contrast ? '#ffffff' : '#ffb347'), [[au - way * 0.12, v1 - 0.02, y0 + 1.75], [au + way * 0.14, v1 - 0.02, y0 + 1.6], [au - way * 0.12, v1 - 0.02, y0 + 1.45]]);
                    }
                });
                // the wall across the opening round the hatch: pieces from its round edge out to the square's sides, its
                // floor and its ceiling, on its face and its back, and the hatch's round sides between them
                // (its face a few millimetres proud of the maze's own wall either side of the opening: in one plane with
                // it, the two showed through each other in stripes)
                const wl = 2 - 0.01, yt = y0 + H, nr = 24, fp = f0 - 0.006;
                const rayTo = t => { const c = Math.cos(t), s = Math.sin(t); let k = Math.abs(c) > 1e-6 ? wl / Math.abs(c) : 1e9; if (s > 1e-6) k = Math.min(k, (yt - yc) / s); if (s < -1e-6) k = Math.min(k, (yc - y0) / -s); return [c * k, yc + s * k]; };
                const sideOf = p => (Math.abs(p[0] - wl) < 1e-4 ? 0 : Math.abs(p[1] - yt) < 1e-4 ? 1 : Math.abs(p[0] + wl) < 1e-4 ? 2 : 3);
                const corner = [[wl, yt], [-wl, yt], [-wl, y0], [wl, y0]];
                for (let i = 0; i < nr; i++) {
                    const t0 = i / nr * Math.PI * 2, t1 = (i + 1) / nr * Math.PI * 2;
                    const c0 = [R * Math.cos(t0), yc + R * Math.sin(t0)], c1 = [R * Math.cos(t1), yc + R * Math.sin(t1)];
                    const r0 = rayTo(t0), r1 = rayTo(t1), s0 = sideOf(r0), s1 = sideOf(r1);
                    const ring = [c0, c1, r1];
                    if (s0 !== s1) ring.push(corner[s0]);
                    ring.push(r0);
                    for (const v of [fp, -0.004]) F.Q(panelM, ring.map(p => [p[0], v, p[1]]), 3);
                    F.Q(rim, [[c0[0], fp, c0[1]], [c1[0], fp, c1[1]], [c1[0], -0.004, c1[1]], [c0[0], -0.004, c0[1]]], 1);
                }
                endRing(F, rim, 0, f0 - 0.12, yc, 1.17, 0.3, 0.24, 28);
                endRing(F, dark, 0, f0 - 0.03, yc, 0.99, 0.06, 0.06, 28);
                for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8 * Math.PI * 2; F.S(glow(contrast ? '#ffffff' : '#ffb347'), Math.cos(t) * 1.17, f0 - 0.25, yc + Math.sin(t) * 1.17, 0.045, 1, true); }
                // (hazard stripes on the floor in front of it)
                for (let i = 0; i < 6; i++) F.B(EG(i % 2 ? '#2a2a2a' : '#e8b830'), -1.2 + i * 0.4, -0.8 + i * 0.4, f0 - 0.55, f0 - 0.2, y0, y0 + 0.008);
                if (!isExit) {
                    // the round door, swung open into the square on its hinge at the rim's right
                    const ph = 100 * Math.PI / 180, hu = 1.02, hv = f0 - 0.24, r = 0.93;
                    const cu = hu - r * Math.cos(ph), cv = hv - r * Math.sin(ph), ax = [-Math.sin(ph), Math.cos(ph)];
                    F.T(rim, cu - ax[0] * 0.06, cv - ax[1] * 0.06, yc, cu + ax[0] * 0.06, cv + ax[1] * 0.06, yc, r, r, rim, 24);
                    F.T(dark, cu - ax[0] * 0.07, cv - ax[1] * 0.07, yc, cu + ax[0] * 0.07, cv + ax[1] * 0.07, yc, 0.32, 0.32, dark, 16);
                    F.T(dark, hu, hv, yc - 0.5, hu, hv, yc + 0.5, 0.06, 0.06, dark, 8);
                    F.taken(cu, cv, 1.0);
                }
                // the docking tube: its sides, floor and ceiling, lights along its floor
                for (const s of [-1, 1]) F.B(panelM, s > 0 ? cw : -cw - th2, s > 0 ? cw + th2 : -cw, -0.004, v0 - th2, y0 - 0.1, y0 + tubeH + 0.3, { tile: 3 });
                F.G(floorM, -cw, cw, 0, v0, y0, 2, 0.5);           // (from where the square's floor stops)
                F.R(EW('#c8ccd2', 'space/ceil-station'), -cw, cw, -0.004, v0 - th2, y0 + tubeH, 2, 0.5);
                F.B(panelM, -cw - th2, cw + th2, -0.004, v0 - th2, y0 + tubeH + 0.004, y0 + tubeH + 0.3, { tile: 3 });
                for (const s of [-1, 1]) F.B(glow(contrast ? '#ffffff' : '#9fd8ff'), s * (cw - 0.06) - 0.02, s * (cw - 0.06) + 0.02, 0.05, v0 - 0.05, y0, y0 + 0.02);
                F.area(-2, 2, 0, CELL);
                return F.spot(0, f0 - 0.3, 1.9, 2.4, 'airlock', { open: true });
            },
            /** The landing pad out on the dust beyond the way in, the shuttle you came in standing on it. */
            pad: (F) => {
                const metal = EM('#8a92a0', 'space/mat-metal'), gy = groundY, rock = EW('#6a6478', kit.rock || kit.wall.mat);
                F.C(metal, 0, 2.05, 1.85, gy - 0.05, gy + 0.12, metal, 28);
                for (let i = 0; i < 24; i++) {
                    const a0 = i / 24 * Math.PI * 2, a1 = (i + 1) / 24 * Math.PI * 2;
                    F.T(glow(contrast ? '#ffffff' : '#f2c84a'), Math.cos(a0) * 1.45, 2.05 + Math.sin(a0) * 1.45, gy + 0.13, Math.cos(a1) * 1.45, 2.05 + Math.sin(a1) * 1.45, gy + 0.13, 0.035, 0.035, null, 4);
                }
                for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; F.S(glow(contrast ? '#ffffff' : i % 2 ? '#ff6a50' : '#fff2c8'), Math.cos(a) * 1.78, 2.05 + Math.sin(a) * 1.78, gy + 0.15, 0.05, 1, true); }
                endShuttle(F, 0.1, 2.2, gy + 0.12);
                for (const s of [-1, 1]) F.S(rock, s * 1.62, 0.2, gy + 0.05, 0.5, 0.75);
                F.area(-2, 2, 0, 4);
                F.light(0, 0.8, gy + 2.2, '#dfe8ff', 1.2, 5);
                return F.spot(0, 0.5, 2.4, 2.8, 'pad', { open: true });
            },
            /** Where the escape pod came down: the furrow it ploughed, the scorched ground, the pod, a little smoke. */
            pod: (F) => {
                // (the scorch and the furrow are the ground itself, burnt and turned over: its own texture, dark)
                const gtex = (OUT && OUT.ground) || null, gy = groundY, scorch = EG('#3e2c3c', gtex), furrow = EG('#5e4656', gtex), rock = EW('#6a5a7a', kit.rock || kit.stone);
                const cu = 0.6, cv = 4.6, ring = [[cu, cv]];
                for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI * 2, r = 1.7 + 0.25 * Math.sin(a * 3 + 1); ring.push([cu + Math.cos(a) * r, cv + Math.sin(a) * r * 1.2]); }
                F.F(scorch, ring, gy + 0.012);
                F.F(furrow, [[cu + 0.1, cv + 3.0], [cu - 0.55, cv + 0.6], [cu + 0.75, cv + 0.6], [cu + 0.75, cv + 6.5], [cu - 0.45, cv + 6.5], [cu - 0.55, cv + 0.6]], gy + 0.016);
                for (const [ru, rv, rr] of [[-0.9, 3.2, 0.22], [1.9, 3.6, 0.3], [-0.4, 6.2, 0.18], [1.6, 6.8, 0.26], [cu - 0.8, cv + 7.2, 0.35], [cu + 0.9, cv + 7.6, 0.3]]) F.S(rock, ru, rv, gy, rr, 0.55);
                F.pic(['exit-asteroids'], cu, cv, gy, 2.6, 2.8, { fx: 'puffs', range: 0.25 });
                F.area(-2, 2.8, 0, cv + 8);
                return F.spot(0, 0.5, 2.4, 2.8, 'pod', { open: true });
            },
            /** Out through a garden gate onto the park: brick gateposts, a gravel path, a bench and a lamp, the rocket on
             *  the lawn and the portal you came home through. */
            park: (F) => {
                const gy = groundY, brick = EM('#a5543c', 'space/mat-bricks'), capM = EM('#d8d2c4', 'space/mat-panels'), iron = EM('#2e3a34'), wood = EM('#8a6440');
                const hw = endHW;
                for (const s of [-1, 1]) {
                    F.B(brick, s > 0 ? hw - 0.12 : -hw - 0.42, s > 0 ? hw + 0.42 : -hw + 0.12, -0.27, 0.27, wallFoot, y0 + 1.75);
                    F.B(capM, s > 0 ? hw - 0.17 : -hw - 0.47, s > 0 ? hw + 0.47 : -hw + 0.17, -0.32, 0.32, y0 + 1.75, y0 + 1.87);
                    F.S(capM, s * (hw + 0.15), 0, y0 + 2.0, 0.13, 1);
                    // the gate's leaf swung back on to the park
                    const a = s > 0 ? Math.PI - 1.75 : 1.75, w = hw - 0.13, hu = s * (hw - 0.13);
                    const c = Math.cos(a), sn = Math.sin(a);
                    for (const yy of [0.3, 1.1]) F.O(iron, hu + c * w / 2, 0.3 + sn * w / 2, y0 + yy, a, w / 2, 0.03, 0.025);
                    for (let k = 0; k <= 6; k++) { const t = k / 6 * w; F.O(iron, hu + c * t, 0.3 + sn * t, y0 + 0.65, a, 0.018, 0.55, 0.018); }
                }
                F.G(EG('#b8ab90', 'space/floor-gravel'), -0.85, 0.85, 0, 7.5, gy + 0.008, 1.5, 1);
                // a bench beside the path, a lamp post across it
                F.B(wood, -2.15, -1.75, 1.4, 2.9, y0 + 0.42, y0 + 0.48);
                F.B(wood, -2.25, -2.17, 1.4, 2.9, y0 + 0.55, y0 + 0.95);
                // (the back's irons a centimetre out behind its board: flush with it, their faces were one, in stripes)
                for (const bv of [1.55, 2.75]) { F.B(iron, -2.2, -1.78, bv - 0.03, bv + 0.03, gy, y0 + 0.42); F.B(iron, -2.26, -2.18, bv - 0.03, bv + 0.03, y0 + 0.42, y0 + 0.94); }     // (and a centimetre under its top)
                F.T(iron, 1.5, 1.1, gy, 1.5, 1.1, y0 + 2.6, 0.05, 0.04, null, 8);
                F.B(iron, 1.38, 1.62, 0.98, 1.22, y0 + 2.6, y0 + 2.64);
                F.S(glow(contrast ? '#ffffff' : '#ffe2a8'), 1.5, 1.1, y0 + 2.48, 0.11, 1.2, true);
                if (!contrast && api.halo) { const p = F.P(1.5, 1.1); api.halo(p[0], y0 + 2.48, p[1], 1.1, '#ffd08a', false); }
                F.light(1.5, 1.1, y0 + 2.4, '#ffd08a', 1.6, 5);
                // flowers along the path
                for (let i = 0; i < 9; i++) { const fv = 0.9 + i * 0.75, fs = i % 2 ? 1 : -1; F.S(glow(contrast ? '#ffffff' : ['#e85a7a', '#f2c84a', '#e8e0f0'][i % 3]), fs * 1.02, fv, gy + 0.12, 0.08, 0.8, false); F.S(EM('#3f7a34'), fs * 1.02, fv, gy + 0.05, 0.12, 0.5); }
                // a tree, where there is room
                if (F.free(1, -1) && F.free(2, -1)) {
                    F.T(EM('#6a4a2e'), -3.4, 5.6, gy, -3.35, 5.6, gy + 2.2, 0.16, 0.11, null, 8);
                    for (const [tu, tv, ty, tr] of [[-3.4, 5.6, 3.0, 1.1], [-3.0, 5.2, 2.6, 0.8], [-3.8, 6.0, 2.7, 0.85]]) F.S(EM('#4a8a3a'), tu, tv, gy + ty, tr, 0.85);
                }
                F.pic(['exit-launch'], 1.9, 6.6, gy, 7, 4.2, { range: 0.2 });
                if (F.free(2, -1)) F.pic(['exit-ruins'], -2.4, 7.4, gy, 3.6, 3.6, { range: 0.2 });
                F.area(-hw - 0.5, hw + 0.5, 0, 8);
                return F.spot(0, 0.5, 2.4, 2.8, 'park', { open: true });
            },
            /** The castle gates from inside: a tall stone gatehouse front, its arch, the gates open, the portcullis up,
             *  torches; through the arch the vaulted gate passage into the gatehouse, and the passage across it, lit along
             *  it (the way you came in, round the corner from the outer gate). Its block stands round it, built. */
            gatehouse: (F) => {
                const stone = EW('#8a8a84', stoneTex), sq = stCell ? stCell.c : kit.square, top = y0 + 5.6, aw = 0.9, spring = y0 + 2.35, crown = spring + aw;
                const oak = EM('#6a4a2e', 'castle/mat-darkwood'), strapM = EM('#2a2622'), flags = EG('#8a8478', 'castle/floor-flagstones');
                const f0 = -sq - 0.3, vv = 1.7, vb = vv - 0.3, th2 = 0.3, kw = 1.97, kd = CELL - 0.05, hallH = crown - y0 + 0.15, wl = 2 - 0.01;
                F.front = f0;
                // what gives light first (it is baked into what is built after it): the torches either side, a lantern in
                // the vault, and the passage across the gatehouse at its end
                for (const s of [-1, 1]) endTorch(F, s * 1.35, f0, y0 + 2.1, 0, -1, 1.6);
                F.light(0, 0.7, spring + 0.3, '#ffc070', 1.0, 3.5);
                F.turn = endOnward(F, {
                    v: vv, w: 1.8, hw: aw, y: y0, h: hallH, wall: stone, floor: flags, col: '#ffb868', k: 2.0, wtile: 1.5, th: th2, reach: kw - th2, side: 0, narrow: false,
                    dress: (v1) => { for (const s of [-1, 1]) endBanner(F, s * 0.75, v1, y0 + 3.1, 0.5, 1.6, EM('#2a4a8a'), EM('#c9a03a')); }
                });
                // the front round the arch
                F.B(stone, -wl, -aw, f0, 0, y0, top, { tile: 1.5 });
                F.B(stone, aw, wl, f0, 0, y0, top, { tile: 1.5 });
                F.B(stone, -aw, aw, f0, 0, crown, top, { tile: 1.5 });
                // the vault through the gatehouse: the arch's round top on the front and where it meets the passage across,
                // its underside the length of it; the gatehouse solid beside it and over it; the floor
                const n = 10, arc = a => [aw * Math.cos(a), spring + aw * Math.sin(a)];
                for (let i = 0; i < n; i++) {
                    const a0 = Math.PI * i / n, a1 = Math.PI * (i + 1) / n, p0 = arc(a0), p1 = arc(a1);
                    // (a few millimetres proud of the front: it laps the stone over the arch)
                    F.Q(stone, [[p0[0], f0 - 0.003, p0[1]], [p1[0], f0 - 0.003, p1[1]], [p1[0], f0 - 0.003, crown + 0.002], [p0[0], f0 - 0.003, crown + 0.002]], 1.5);
                    F.Q(stone, [[p0[0], vb, p0[1]], [p1[0], vb, p1[1]], [p1[0], vb, y0 + hallH + 0.3], [p0[0], vb, y0 + hallH + 0.3]], 1.5);
                    F.Q(stone, [[p0[0], f0, p0[1]], [p1[0], f0, p1[1]], [p1[0], vb, p1[1]], [p0[0], vb, p0[1]]], 1.5);
                }
                for (const s of [-1, 1]) F.B(stone, s > 0 ? aw : -kw, s > 0 ? kw : -aw, 0, vb, wallFoot, top, { tile: 1.5 });
                F.B(stone, -aw, aw, 0, vb - 0.004, crown, top, { tile: 1.5 });         // (behind the arch's face onto the passage)
                F.G(flags, -aw, aw, 0, vv, y0, 2, 0.6);
                // the portcullis drawn up into the arch: its teeth
                for (let i = 0; i < 5; i++) { const u = -0.48 + i * 0.24; F.K(strapM, u, f0 + 0.15, spring + aw * 0.75, u, f0 + 0.15, spring + aw * 0.75 - 0.24, 0.03, 5); F.B(strapM, u - 0.02, u + 0.02, f0 + 0.13, f0 + 0.17, spring + aw * 0.75, spring + Math.sqrt(Math.max(0, aw * aw - u * u)) - 0.01); }
                // the gates, open back into the square
                for (const s of [-1, 1]) endLeaf(F, oak, strapM, s * aw, f0, y0, aw, 2.35, s > 0 ? -Math.PI / 2 - 0.12 : -Math.PI / 2 + 0.12);
                // merlons along the top, arrow slits
                for (let i = 0; i < 5; i++) { const u = -wl + 0.2 + i * (2 * wl - 0.4) / 4; F.B(stone, u - 0.25, u + 0.25, f0, 0.02, top, top + 0.55, { tile: 1.5 }); }
                for (const s of [-1, 1]) F.B(EM('#1a1a1e'), s * 1.3 - 0.06, s * 1.3 + 0.06, f0 - 0.01, f0 + 0.01, y0 + 3.8, y0 + 4.7);
                // the gatehouse round the passage: over it, behind it, its foot under the floors; battlements
                const back = F.turn.v1 + th2;
                F.B(stone, -kw, kw, vb, back, y0 + hallH + 0.3, top, { tile: 1.5 });
                F.B(stone, -kw, kw, back, kd, wallFoot, top, { tile: 1.5 });
                if (wallFoot < y0 - 0.04) F.B(stone, -kw, kw, 0, back, wallFoot, y0 - 0.03, { tile: 1.5 });
                for (let i = 0; i < 5; i++) { const u = -1.75 + i * 0.875; F.B(stone, u - 0.22, u + 0.22, CELL - 0.5, CELL - 0.05, top, top + 0.55, { tile: 1.5 }); }
                for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const v = 0.6 + i * 1.0; F.B(stone, s > 0 ? 1.55 : -2, s > 0 ? 2 : -1.55, v - 0.22, v + 0.22, top, top + 0.55, { tile: 1.5 }); }
                F.area(-2, 2, 0, CELL);
                return F.spot(0, f0 - 0.05, 2 * aw, crown - y0, 'gatehouse', { open: true });
            },
            /** Great double doors swung open in a stone doorway, a vestibule beyond and through its arch the hall across
             *  the end, open both ways, a tall window onto the night in its far wall: the castle's door from the
             *  courtyard (outdoors the keep rises over it: battlements, a lit window, banners), or the way in from it. */
            greatdoor: (F, isExit) => {
                // (the castle's own stone, also where the place's trim is wood: the library)
                const stone = EW('#8a8a84', 'castle/mat-stone'), oak = EM('#6e4a2c', 'castle/mat-darkwood'), strapM = EM('#2a2622');
                const hw = endHW, dh = 2.75, vv = 1.5, aw = 1.0, hallH = 3.3, th2 = 0.3, sq = (isExit ? exCell : stCell) ? (isExit ? exCell : stCell).c : kit.square;
                const outside = look.outdoor, keepTop = y0 + 7.2, kw = 1.97, kd = CELL - 0.05, hallW = outside ? 2.0 : 2.1;
                const flags = EG('#8a8478', 'castle/floor-flagstones');
                // (its lights first: light is baked into what is built after it) the vestibule's, and moonlight in at the
                // hall's window
                F.light(0, vv * 0.45, y0 + 2.3, '#ffc070', 0.7, 3.5);
                F.light(0, vv + hallW - 0.8, y0 + 2.0, '#a8b8ff', 0.5, 3.0);
                // the wall over the doorway (the square's own wall carried across), and the vestibule's sides, roof, floor
                F.B(outside ? stone : EW('#6a6a66', kit.wall.mat), -hw, hw, -sq, 0.02, y0 + dh, y0 + H, { tile: outside ? 1.5 : kit.wall.tile || 2 });
                for (const s of [-1, 1]) F.B(stone, s > 0 ? hw : -hw - th2, s > 0 ? hw + th2 : -hw, 0, vv - th2, y0 - 0.1, y0 + dh + 0.5, { tile: 1.5 });
                F.B(stone, -hw, hw, 0, vv - th2, y0 + dh, y0 + dh + 0.5, { tile: 1.5, bottom: true });     // (between the sides, not through them)
                F.G(flags, -hw, hw, 0, vv, y0, 2, 0.8);
                // a stone frame round the doorway on the square's side
                // (its sides up to the head, not through it; their outer edges 5 mm short of the head's, clear of the side of a low
                // wall's post that can stand beside it)
                // (and prouder than the kerb along the wall: as deep as it, their faces were one)
                const fd = Math.max(0.08, (kit.trim ? kit.trim.d || 0 : 0) + 0.015);
                for (const s of [-1, 1]) F.B(stone, s > 0 ? hw - 0.12 : -hw - 0.095, s > 0 ? hw + 0.095 : -hw + 0.12, -sq - fd, -sq + 0.02, y0, y0 + dh, { tile: 1.5 });
                F.B(stone, -hw - 0.1, hw + 0.1, -sq - fd, -sq + 0.02, y0 + dh, y0 + dh + 0.24, { tile: 1.5, bottom: true });
                // the doors, swung in against the vestibule's sides
                for (const s of [-1, 1]) endLeaf(F, oak, strapM, s * (hw - 0.04), 0.06, y0, hw - 0.06, dh - 0.05, s > 0 ? Math.PI / 2 + 0.06 : Math.PI / 2 - 0.06, 0.1);
                // through the vestibule's arch, the hall across the end: open both ways, lit from along it; in its far
                // wall a tall window onto the night, a banner either side
                const sky = glow(contrast ? '#ffffff' : '#3e5290'), red = EM('#9a2a2a'), gold = EM('#c9a03a');
                F.turn = endOnward(F, {
                    v: vv, w: hallW, hw: aw, y: y0, h: hallH, wall: stone, floor: flags, col: '#ffb868', k: 2.0, wtile: 1.5, th: th2, side: 0, narrow: false,
                    reach: outside ? kw - th2 : null,
                    dress: (v1) => {
                        endWindow(F, 0, v1, y0 + 1.05, 0.9, 1.95, sky, stone);
                        for (const s of [-1, 1]) endBanner(F, s * 1.2, v1, y0 + 3.0, 0.5, 1.6, red, gold);
                    }
                });
                // the arch into the hall: the stone over it (its sides are the hall's own near walls: endOnward; built here
                // as well, the two were one, in stripes)
                F.B(stone, -aw, aw, vv - th2, vv, y0 + dh, y0 + hallH + 0.3, { tile: 1.5, bottom: true });
                if (outside) {
                    // the keep round it: beside the vestibule from the ground up, solid over the vestibule and the hall and
                    // behind it, its foot under the floors (the ground lies lower outside); battlements, a lit window, two
                    // banners, a lantern
                    const back = F.turn.v1 + th2;
                    for (const s of [-1, 1]) F.B(stone, s > 0 ? hw + th2 : -kw, s > 0 ? kw : -hw - th2, 0, vv - th2, wallFoot, keepTop, { tile: 1.5 });
                    F.B(stone, -hw - th2, hw + th2, 0, vv - th2, y0 + dh + 0.5, keepTop, { tile: 1.5 });     // (between the sides beside it, not through them)
                    F.B(stone, -kw, kw, vv - th2, back, y0 + hallH + 0.3, keepTop, { tile: 1.5 });
                    F.B(stone, -kw, kw, back, kd, wallFoot, keepTop, { tile: 1.5 });
                    F.B(stone, -kw, kw, 0, back, wallFoot, y0 - 0.03, { tile: 1.5 });
                    for (let i = 0; i < 4; i++) { const u = -kw + 0.3 + i * (2 * kw - 0.6) / 3; F.B(stone, u - 0.3, u + 0.3, 0, 0.6, keepTop, keepTop + 0.6, { tile: 1.5 }); }
                    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const v = 1.2 + i * 1.2; F.B(stone, s > 0 ? kw - 0.5 : -kw, s > 0 ? kw : -kw + 0.5, v - 0.3, v + 0.3, keepTop, keepTop + 0.6, { tile: 1.5 }); }
                    F.B(EM('#2a2622'), -0.42, 0.42, -0.06, -0.02, y0 + 4.6, y0 + 5.8);
                    F.B(glow(contrast ? '#ffffff' : '#ffcf7a'), -0.34, 0.34, -0.07, -0.05, y0 + 4.68, y0 + 5.72);
                    for (const s of [-1, 1]) {
                        F.Q(EM('#9a2a2a'), [[s * 1.45 - 0.32, -0.05, y0 + 6.2], [s * 1.45 + 0.32, -0.05, y0 + 6.2], [s * 1.45 + 0.32, -0.05, y0 + 4.0], [s * 1.45, -0.05, y0 + 3.7], [s * 1.45 - 0.32, -0.05, y0 + 4.0]]);
                        F.B(EM('#c9a03a'), s * 1.45 - 0.36, s * 1.45 + 0.36, -0.1, -0.03, y0 + 6.18, y0 + 6.26);
                    }
                    F.B(ironM, -0.04, 0.04, -0.4, -0.02, y0 + dh + 0.55, y0 + dh + 0.6);
                    F.S(glow(contrast ? '#ffffff' : '#ffd08a'), 0, -0.38, y0 + dh + 0.42, 0.1, 1.3, true);
                    if (!contrast && api.halo) { const p = F.P(0, -0.38); api.halo(p[0], y0 + dh + 0.42, p[1], 1.2, '#ffb860', false); }
                    F.area(-kw, kw, 0, CELL);
                }
                return F.spot(0, 0.3, 2 * hw, dh, 'greatdoor', { open: true });
            },
            /** The secret bookcase swung open on a narrow stone passage, a torch in it, and the passage across its end, lit
             *  along it (turning where there is room). */
            bookcase: (F) => {
                const shelf = EW('#6a4a30', 'castle/mat-bookshelf'), stoneW = EW('#7a7a74', 'castle/mat-stone'), hw = endHW, sq = exCell ? exCell.c : kit.square;
                const ow = 0.65, dh = 2.45, v0 = 2.3, th2 = 0.3, flags = EG('#7a746a', 'castle/floor-flagstones');
                // what gives light first (it is baked into what is built after it): the torch in the passage, and the way
                // on across its end
                endTorch(F, ow, 1.45, y0 + 1.85, -1, 0, 1.8);
                F.turn = endOnward(F, { v: v0, w: 1.25, hw: ow, y: y0, h: dh, th: th2, wall: stoneW, floor: flags, col: '#ffc070', k: 1.8, wtile: 1.5, narrow: false });
                // (its sides to the wall's cut ends, not on into the wall, and 5 mm proud of its face: lapping it, or with the
                // ends of the strips round the cut ends in its face, their faces were one, in stripes)
                for (const s of [-1, 1]) F.B(shelf, s > 0 ? ow : -hw, s > 0 ? hw : -ow, -sq - 0.005, 0.45, y0, y0 + H, { tile: 2.6 });
                F.B(shelf, -ow, ow, -sq - 0.005, 0.45, y0 + dh, y0 + H, { tile: 2.6 });
                for (const s of [-1, 1]) F.B(stoneW, s > 0 ? ow : -ow - th2, s > 0 ? ow + th2 : -ow, 0.45, v0 - th2, y0 - 0.1, y0 + dh + 0.3, { tile: 1.5 });
                F.B(stoneW, -ow - th2, ow + th2, 0.45, v0 - th2, y0 + dh, y0 + dh + 0.3, { tile: 1.5, bottom: true });
                F.G(flags, -ow, ow, 0, v0, y0, 2, 0.6);            // (from where the square's floor stops)
                // the bookcase door, swung in on its hinge back against the passage's side
                const a = 1.42, c = Math.cos(a), s2 = Math.sin(a);
                F.O(shelf, -ow + c * 0.64, 0.5 + s2 * 0.64, y0 + dh / 2, a, 0.64, dh / 2 - 0.02, 0.14);
                return F.spot(0, 0.3, 2 * ow, dh, 'bookcase', { open: true });
            },
            /** A panel of the wall swung open on the secret passage (a portrait on it), a candle in the passage, and the
             *  passage across its end (turning left where it can), lit along it. */
            panel: (F) => {
                const sq = stCell ? stCell.c : kit.square, hw = endHW, ow = 0.65, dh = 2.45, v0 = 2.2, th2 = 0.3;
                const lowM = EW('#6a4a30', (kit.dado && kit.dado.mat) || kit.wall.mat), upM = EW('#7a3a3a', kit.wall.mat), stoneW = EW('#6a6a64', 'castle/mat-stone');
                const dadoH = kit.dado ? kit.dado.h : 1.1, flags = EG('#6a645a', 'castle/floor-flagstones');
                // what gives light first (it is baked into what is built after it): the candle, and the way on
                F.light(0.1, 1.55, y0 + 1.5, '#ffb060', 1.4, 4);
                F.turn = endOnward(F, { v: v0, w: 1.25, hw: ow, y: y0, h: dh, th: th2, wall: stoneW, floor: flags, col: '#ffb060', k: 1.6, wtile: 1.5, narrow: false, side: F.free(1, -1) || !F.free(1, 1) ? -1 : 1 });
                for (const s of [-1, 1]) {
                    // (to the wall's cut ends, not on into the wall: lapping it, their faces were one, in stripes)
                    F.B(lowM, s > 0 ? ow : -hw, s > 0 ? hw : -ow, -sq, 0.35, y0, y0 + dadoH, { tile: 1.1 });
                    F.B(upM, s > 0 ? ow : -hw, s > 0 ? hw : -ow, -sq, 0.35, y0 + dadoH, y0 + H, { tile: 1.5 });
                }
                F.B(upM, -ow, ow, -sq, 0.35, y0 + dh, y0 + H, { tile: 1.5 });
                for (const s of [-1, 1]) F.B(stoneW, s > 0 ? ow : -ow - th2, s > 0 ? ow + th2 : -ow, 0.35, v0 - th2, y0 - 0.1, y0 + dh + 0.3, { tile: 1.5 });
                F.B(stoneW, -ow - th2, ow + th2, 0.35, v0 - th2, y0 + dh, y0 + dh + 0.3, { tile: 1.5, bottom: true });
                F.G(flags, -ow, ow, 0, v0, y0, 2, 0.6);            // (from where the square's floor stops)
                // the panel, swung in on its hinge at the passage's right side: the gallery's wall on it (wainscot below,
                // damask above), its portrait in a gold frame on the face that was the gallery's
                const a = Math.PI - 1.15, c = Math.cos(a), s2 = Math.sin(a), hu = ow - 0.02, hv = -sq + 0.05, pw = 2 * ow - 0.04, t2 = 0.05;
                const along = (t, n2) => [hu + c * t - s2 * n2, hv + s2 * t + c * n2];
                const mid = along(pw / 2, 0);
                F.O(lowM, mid[0], mid[1], y0 + dadoH / 2, a, pw / 2, dadoH / 2, t2);
                F.O(upM, mid[0], mid[1], y0 + (dadoH + dh) / 2 - 0.01, a, pw / 2, (dh - dadoH) / 2 - 0.01, t2);
                const pa = along(pw / 2, t2 + 0.015), gold = EM('#c9a03a');
                F.O(gold, pa[0], pa[1], y0 + 1.62, a, 0.42, 0.52, 0.015);
                // (its painting one of the hall's, whole, that no frame in sight shows: pickPainting)
                const pf = along(pw / 2, t2 + 0.034), pn = F.vec(-s2, c), pc = F.W(pf[0], pf[1], y0 + 1.62);
                const pi = !contrast && PAINTS.length ? pickPainting(pc[0], pc[2], F.ck, p => p.shape !== 'wide') : -1;
                if (pi >= 0) hangPainting(pi, pc[0], pc[1], pc[2], pn[0], pn[2], 0.34, 0.44, F.ck);
                else { const pb = along(pw / 2, t2 + 0.032); F.O(EM('#5a3a2a', 'castle/mat-portraits'), pb[0], pb[1], y0 + 1.62, a, 0.34, 0.44, 0.006); }
                F.taken(mid[0], mid[1], 0.75);
                // a candle on a ledge in the passage
                F.B(stoneW, ow - 0.18, ow, 1.4, 1.7, y0 + 1.1, y0 + 1.16);
                F.C(EM('#efe6d0'), ow - 0.09, 1.55, 0.035, y0 + 1.16, y0 + 1.34, null, 8);
                { const p = F.P(ow - 0.09, 1.55); flame(p[0], y0 + 1.35, p[1], 0.03, 0.1); if (!contrast && api.halo) api.halo(p[0], y0 + 1.42, p[1], 0.7, '#ffb860', true); }
                return F.spot(0, 0.3, 2 * ow, dh, 'panel', { open: true });
            },
            /** The grand staircase down: marble steps, a red runner with gold edges, gold balustrades, a portrait over the
             *  way into the hall at their foot, and the hall running across, lit along it. */
            grand: (F) => {
                const hw = endHW, n = 7, len = 2.6, drop = 1.75, tr = len / n, rr = drop / n, bot = y0 - drop - 0.3, th2 = 0.25, yb = y0 - drop, hallH = 2.75;
                const marble = EG('#d8d4cc', 'castle/mat-marble'), red = EG('#8e2228'), gold = EM('#d4a83a'), side = EW('#7a3a3a', kit.wall.mat);
                // what gives light first (it is baked into what is built after it): over the stairs, and the hall at their
                // foot
                F.light(0, len * 0.45, y0 + 0.9, '#c8d4ff', 1.1, 4.5);
                F.turn = endOnward(F, { v: len, w: 1.15, hw: hw, pw: hw, y: yb, h: hallH, th: th2, wall: side, floor: EG('#d8d4cc', 'castle/floor-marble'), col: '#ffc890', k: 2.0, wtile: 1.5 });
                // the stairs' sides down to the hall, the wall over the hall's opening, the ceiling
                const vb = len - th2, over = yb + hallH + 0.3;
                for (const s of [-1, 1]) {
                    F.B(side, s > 0 ? hw : -hw - 0.35, s > 0 ? hw + 0.35 : -hw, 0, vb, bot, y0 + H + 0.1, { tile: 1.5 });
                    F.B(side, s > 0 ? hw : -hw - 0.35, s > 0 ? hw + 0.35 : -hw, vb, len, bot, yb - 0.1, { tile: 1.5 });
                }
                F.B(side, -hw - 0.35, hw + 0.35, vb, len, over, y0 + H + 0.1, { tile: 1.5 });       // (on the hall's roof, not lapping it: their faces were one, in stripes)
                F.B(EW('#4a3030', ceil ? ceil.mat : kit.wall.mat), -hw - 0.35, hw + 0.35, 0, len, y0 + H, y0 + H + 0.1, { tile: 3, bottom: true });
                for (let i = 0; i < n; i++) {
                    const v0 = i * tr, ty = y0 - rr * (i + 1);
                    F.B(marble, -hw, hw, v0, v0 + tr, bot, ty, { tile: 1 });
                    F.B(red, -0.62, 0.62, v0 - 0.01, v0 + tr + 0.004, ty - 0.003, ty + 0.012);        // (its back over the riser below, not in the step's)
                    // (the riser's top 3 mm under the step above, the gold edges 4 mm proud of the red: level with the floor at
                    // the top, 2 mm apart, they showed through each other)
                    F.B(red, -0.62, 0.62, v0 - 0.012, v0 + 0.004, ty, ty + rr - 0.003);
                    for (const s of [-1, 1]) F.B(gold, s * 0.62 - 0.025, s * 0.62 + 0.025, v0 - 0.016, v0 + tr, ty, ty + 0.016);
                    for (const s of [-1, 1]) F.C(gold, s * (hw - 0.12), v0 + tr / 2, 0.025, ty, ty + 0.88, null, 6);
                }
                for (const s of [-1, 1]) {
                    F.T(gold, s * (hw - 0.12), 0.1, y0 + 0.95, s * (hw - 0.12), vb - 0.05, y0 - drop * (vb - 0.05) / len + 0.9, 0.04, 0.04, null, 6);
                    F.B(gold, s * (hw - 0.12) - 0.09, s * (hw - 0.12) + 0.09, 0.02, 0.2, y0, y0 + 1.05);
                    F.S(gold, s * (hw - 0.12), 0.11, y0 + 1.15, 0.1, 1);
                }
                // a portrait over the way into the hall, facing up the stairs, in a gold frame
                F.B(gold, -0.5, 0.5, vb - 0.04, vb, y0 + 1.55, y0 + 2.85);
                // (one of the hall's paintings, whole, that no frame in sight shows: pickPainting)
                const sp = F.W(0, vb - 0.045, y0 + 2.2), sn = F.vec(0, -1);
                const si = !contrast && PAINTS.length ? pickPainting(sp[0], sp[2], F.ck, p => p.shape === 'tall' || p.shape === 'bust') : -1;
                if (si >= 0) hangPainting(si, sp[0], sp[1], sp[2], sn[0], sn[2], 0.42, 0.57, F.ck);
                else F.B(EM('#5a3a2a', 'castle/mat-portraits'), -0.42, 0.42, vb - 0.05, vb - 0.04, y0 + 1.63, y0 + 2.77);
                return F.spot(0, 0.3, 2 * hw, H, 'grand', { open: true });
            },
            /** The tower door: a round turret on the tower's edge, its door open, stairs down inside, a cone roof; at the
             *  stairs' foot a doorway in the turret's far side, a passage on from it down a few steps and the passage across
             *  its end, lit along it (all of it below the tower's top). */
            turret: (F) => {
                const stone = EW('#7a7a80', stoneTex || kit.wall.mat), slate = EM('#3e4458'), oak = EM('#6a4a2e', 'castle/mat-darkwood'), strapM = EM('#2a2622');
                const R0 = 2.05, cv = 2.05, base = y0 + (OUT && OUT.y != null && OUT.y < 0 ? OUT.y : -0.2) - 0.2, wallTop = y0 + H + 1.1, ow = 0.7, dh = 2.3;
                const n = 28, fl = y0 - 2.6, door = cv + R0, dw = 0.55, dtop = fl + 2.05, pv = 4.4, pr = 0.7, tv = 5.85, pth = 0.3;
                const flags = EG('#7a7a74', 'castle/floor-flagstones');
                F.tur = { fl: fl, foot: 3.45, door: door };
                // what gives light first (it is baked into what is built after it): the torch over the doorway at the
                // stairs' foot, the passage on from it, and the passage across its end
                endTorch(F, 0, cv + R0 * Math.cos(Math.PI / n) - 0.01, y0 + 0.3, 0, -1, 1.6);
                F.light(0, 4.9, fl + 1.3, '#ffb860', 1.2, 3.5);
                F.turn = endOnward(F, { v: tv, w: 1.1, hw: dw, y: fl - pr, h: 2.3, th: 0.25, wall: stone, floor: flags, col: '#ffb860', k: 1.8, wtile: 1.6, reach: 1.6, side: 0, narrow: false, area: false });
                for (let i = 0; i < n; i++) {
                    const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, am = (a0 + a1) / 2;
                    const p0 = [Math.cos(a0) * R0, cv + Math.sin(a0) * R0], p1 = [Math.cos(a1) * R0, cv + Math.sin(a1) * R0];
                    const front = Math.sin(am) < -0.5 && Math.abs((p0[0] + p1[0]) / 2) < ow + 0.1;
                    const back = Math.sin(am) > 0.5 && Math.abs((p0[0] + p1[0]) / 2) < dw + 0.05;
                    const q = (ya, yb) => F.Q(stone, [[p0[0], p0[1], ya], [p1[0], p1[1], ya], [p1[0], p1[1], yb], [p0[0], p0[1], yb]], 1.6);
                    if (front) { q(base, y0); q(y0 + dh, wallTop); } else if (back) { q(base, fl); q(dtop, wallTop); } else q(base, wallTop);
                }
                // the doorway's sides, out from the turret to the square's wall ends
                for (const s of [-1, 1]) F.B(stone, s > 0 ? ow : -endHW - 0.25, s > 0 ? endHW + 0.25 : -ow, -0.02, cv - Math.sqrt(R0 * R0 - (endHW + 0.25) * (endHW + 0.25)) + 0.15, base, wallTop, { tile: 1.6 });
                F.B(stone, -ow, ow, -0.02, 0.5, y0 + dh, wallTop, { tile: 1.6, bottom: true });
                // the cone roof and its finial
                F.K(slate, 0, cv, wallTop - 0.05, 0, cv, wallTop + 3.0, R0 + 0.35, 28, true);
                F.S(EM('#c9a03a'), 0, cv, wallTop + 3.05, 0.12, 1);
                // inside: the turret's floor below the door, the landing in the doorway, the steps down to the floor, the
                // ceiling under the cone
                const inner = (r, y) => { const pts = [[0, cv]]; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; pts.push([Math.cos(a) * r, cv + Math.sin(a) * r]); } F.F(stone, pts, y); };
                inner(R0 - 0.02, fl - 0.004);        // (a hair under the passage's floor where they meet)
                F.B(stone, -ow, ow, 0, 0.6, fl, y0, { tile: 1 });          // (from where the square's floor stops)
                const nS = 9, sl = 2.7;
                for (let i = 0; i < nS; i++) F.B(stone, -0.75, 0.75, 0.6 + i * sl / nS, 0.6 + (i + 1) * sl / nS, fl, y0 - (y0 - fl) * (i + 1) / (nS + 1), { tile: 1 });
                inner(R0 - 0.02, wallTop - 0.35);
                // through the doorway at the stairs' foot: the passage on, down a few steps to the passage across
                for (const s of [-1, 1]) F.B(stone, s > 0 ? dw : -dw - pth, s > 0 ? dw + pth : -dw, door - 0.05, tv - 0.25, fl - pr - 0.2, dtop + 0.3, { tile: 1.6 });
                F.G(flags, -dw, dw, door - 0.04, pv, fl, 2, 0.5);
                for (let k = 0; k < 4; k++) F.B(stone, -dw, dw, pv + k * 0.3, k === 3 ? tv : pv + (k + 1) * 0.3, fl - pr - 0.3, fl - pr * (k + 1) / 4, { tile: 1 });
                F.R(stone, -dw, dw, door - 0.05, tv - 0.25, dtop, 1.6, 0.5);
                F.B(stone, -dw - pth, dw + pth, door - 0.05, tv - 0.25, dtop + 0.004, dtop + 0.3, { tile: 1.6 });
                F.B(stone, -dw - pth, dw + pth, tv - 0.25, tv, fl - pr + 2.3 + 0.3, dtop + 0.3, { tile: 1.6, bottom: true });     // (on the way on's roof, not lapping it)
                // the door, open toward the square on its left hinge
                endLeaf(F, oak, strapM, -ow, -0.03, y0, 2 * ow - 0.04, dh - 0.03, -Math.PI / 2 - 0.08, 0.08);
                F.area(-R0 - 0.4, R0 + 0.4, 0, cv + R0 + 0.4);
                return F.spot(0, 0.3, 2 * ow, dh, 'turret', { open: true });
            },
            /** Steps up to the very top of the tower: walled, a platform with battlements, the flag, lanterns. */
            climb: (F) => {
                const stone = EW('#7a7a80', stoneTex || kit.wall.mat), stepM = EG('#8a8a8a', 'castle/floor-flagstones');
                const hw = endHW, n = 11, len = 3.74, rise = 2.2, top = y0 + rise, base = y0 + (OUT && OUT.y != null && OUT.y < 0 ? OUT.y : -0.2) - 0.2;
                for (let i = 0; i < n; i++) {
                    const v0 = i * len / n, v1 = (i + 1) * len / n, ty = y0 + rise * (i + 1) / n;
                    F.B(stepM, -hw, hw, v0, v1, base, ty, { tile: 1 });
                    for (const s of [-1, 1]) F.B(stone, s > 0 ? hw : -hw - 0.3, s > 0 ? hw + 0.3 : -hw, v0, v1 + 0.01, base, ty + 0.95, { tile: 1.6 });
                }
                const P2 = F.free(2, 0) ? 3.4 : 1.0, pw = P2 > 2 ? 1.9 : hw + 0.3, v1 = len + P2;
                F.B(stepM, -pw, pw, len, v1, base, top, { tile: 1 });
                // battlements round the platform
                const mer = (u0, u1, va, vb) => { F.B(stone, u0, u1, va, vb, base, top + 0.75, { tile: 1.6 }); };
                for (const s of [-1, 1]) mer(s > 0 ? pw - 0.3 : -pw, s > 0 ? pw : -pw + 0.3, len, v1);
                mer(-pw, pw, v1 - 0.3, v1);
                for (let i = 0; i < 5; i++) { const u = -pw + 0.25 + i * (2 * pw - 0.5) / 4; F.B(stone, u - 0.2, u + 0.2, v1 - 0.3, v1, top + 0.75, top + 1.2, { tile: 1.6 }); }
                for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const v = len + 0.3 + i * (P2 - 0.6) / 2; if (P2 > 1.5) F.B(stone, s > 0 ? pw - 0.3 : -pw, s > 0 ? pw : -pw + 0.3, v - 0.2, v + 0.2, top + 0.75, top + 1.2, { tile: 1.6 }); }
                // the flag on its pole, and lanterns at the top of the steps (the flag sways round its pole in the wind,
                // whole, with a little flutter; slower and less in Calm: lmParts, js/render/world.js ticks it)
                const fv = len + P2 / 2, poleTop = top + 4.2;
                F.T(EM('#3a3430'), 0, fv, top, 0, fv, poleTop, 0.05, 0.04, null, 8);
                F.S(EM('#c9a03a'), 0, fv, poleTop + 0.05, 0.09, 1);
                const fp = F.P(0, fv), Fl = part(fp[0], poleTop, fp[1]);
                F.Q(Fl.m(EM('#a8282a')), [[0.04, fv, poleTop - 0.05], [1.35, fv + 0.1, poleTop - 0.2], [1.3, fv + 0.05, poleTop - 0.95], [0.04, fv, poleTop - 0.85]]);
                F.Q(Fl.m(EM('#e8c040')), [[0.45, fv + 0.03, poleTop - 0.3], [0.9, fv + 0.07, poleTop - 0.38], [0.88, fv + 0.06, poleTop - 0.7], [0.45, fv + 0.03, poleTop - 0.62]]);
                const flag = Fl.done();
                lmParts.push({ tick: (t, dt, calm) => { flag.rotation.y = calm ? 0.1 * Math.sin(t * 0.3) : 0.26 * Math.sin(t * 0.55) + 0.06 * Math.sin(t * 3.1 + 0.6 * Math.sin(t * 1.3)); } });
                for (const s of [-1, 1]) {
                    const lu = s * (hw + 0.15), lv = len - 0.2, ly = top + 1.15;
                    F.B(ironM, lu - 0.12, lu + 0.12, lv - 0.12, lv + 0.12, ly - 0.235, ly - 0.195);        // (5 mm over the wall it stands on)
                    F.S(glow(contrast ? '#ffffff' : '#ffd08a'), lu, lv, ly, 0.1, 1.3, true);
                    if (!contrast && api.halo) { const p = F.P(lu, lv); api.halo(p[0], ly, p[1], 1.2, '#ffb860', true); }
                    F.light(lu * 0.6, lv, ly, '#ffb060', 1.8, 5.5);
                }
                F.area(-pw, pw, 0, v1);
                return F.spot(0, 0.3, 2 * hw, H, 'climb', { open: true });
            },
            /** Your own front door: the house (cream walls, a tiled roof, a chimney), the door open on the hall, windows
             *  with flower boxes, a porch lamp, a mat, flower pots; inside, the hall to the passage across the house (a
             *  picture on its far wall, a little table of flowers under it), lit along it. */
            house: (F) => {
                const cream = EW('#efe4cc'), white = EM('#f6f4ee'), roofM = EM('#b04a38'), brick = EM('#a5543c', 'space/mat-bricks');
                const sq = exCell ? exCell.c : kit.square, hw = endHW, gy = wallFoot, eave = y0 + 5.0, ridge = y0 + 6.7, kw = 1.95, kd = CELL - 0.1;
                // (the hedge stands either side of the way in: the door shows between its ends, the upstairs windows over it)
                const dw = 0.55, dh = 2.2, ww = 0.42, wc = 1.0, wy0 = y0 + 3.35, wy1 = y0 + 4.45;
                const eh = 0.6, ev = 2.1, boards = EG('#9a7a58', 'space/floor-boards'), wood = EM('#7a5232');
                // what gives light first (it is baked into what is built after it): the hall inside the door, and across its
                // end the passage through the house
                F.light(0, 1.0, y0 + 2.1, '#ffd08a', 1.5, 4.5);
                F.turn = endOnward(F, {
                    v: ev, w: 1.25, hw: eh, y: y0, h: 2.6, th: 0.15, wall: cream, floor: boards, col: '#ffd08a', k: 1.8, wtile: 3, reach: kw - 0.45, side: 0, narrow: false,
                    dress: (v1) => {
                        F.B(EM('#6a4a2e'), -0.48, 0.48, v1 - 0.04, v1, y0 + 1.35, y0 + 2.05);
                        F.B(EM('#7aa0c8', 'space/sky-home'), -0.4, 0.4, v1 - 0.05, v1 - 0.04, y0 + 1.43, y0 + 1.97);
                        F.B(wood, -0.38, 0.38, v1 - 0.34, v1 - 0.02, y0 + 0.74, y0 + 0.79);
                        for (const [lu, lv] of [[-0.33, v1 - 0.3], [0.33, v1 - 0.3], [-0.33, v1 - 0.06], [0.33, v1 - 0.06]]) F.B(wood, lu - 0.02, lu + 0.02, lv - 0.02, lv + 0.02, y0, y0 + 0.74);
                        F.C(EM('#4a7ab0'), 0.15, v1 - 0.18, 0.06, y0 + 0.79, y0 + 0.97, null, 8);
                        for (let k = 0; k < 3; k++) F.S(glow(contrast ? '#ffffff' : ['#e85a7a', '#f2c84a', '#ffffff'][k]), 0.15 + (k - 1) * 0.05, v1 - 0.18, y0 + 1.02 + (k % 2) * 0.04, 0.05, 0.8, false);
                    }
                });
                // the front: round the door below, round the two upstairs windows, and over them
                F.B(cream, -kw, -dw, 0, 0.3, gy, wy0, { tile: 3 });
                F.B(cream, dw, kw, 0, 0.3, gy, wy0, { tile: 3 });
                F.B(cream, -dw, dw, 0, 0.3, y0 + dh, wy0, { tile: 3, bottom: true });       // (its underside over the doorway)
                F.B(cream, -kw, -wc - ww, 0, 0.3, wy0, wy1, { tile: 3 });
                F.B(cream, -wc + ww, wc - ww, 0, 0.3, wy0, wy1, { tile: 3 });
                F.B(cream, wc + ww, kw, 0, 0.3, wy0, wy1, { tile: 3 });
                F.B(cream, -kw, kw, 0, 0.3, wy1, eave, { tile: 3 });
                for (const s of [-1, 1]) {
                    const u0 = s * wc - ww, u1 = s * wc + ww;
                    F.B(glow(contrast ? '#ffffff' : '#ffd890'), u0, u1, 0.2, 0.24, wy0, wy1);
                    F.B(white, u0 - 0.06, u1 + 0.06, -0.06, 0.02, wy0 - 0.06, wy0);
                    F.B(white, u0 - 0.06, u1 + 0.06, -0.06, 0.02, wy1, wy1 + 0.06);
                    F.B(white, s * wc - 0.03, s * wc + 0.03, -0.035, 0.02, wy0, wy1);          // (a little prouder than the bar across it)
                    F.B(white, u0 - 0.02, u1 + 0.02, -0.03, 0.02, (wy0 + wy1) / 2 - 0.025, (wy0 + wy1) / 2 + 0.025);
                    F.B(EM('#8a5a3a'), u0 - 0.02, u1 + 0.02, -0.28, 0.0, wy0 - 0.24, wy0 - 0.07);
                    for (let k = 0; k < 4; k++) F.S(glow(contrast ? '#ffffff' : ['#e85a7a', '#f2c84a', '#ffffff', '#c86ad8'][k]), u0 + 0.12 + k * (u1 - u0 - 0.24) / 3, -0.14, wy0 - 0.03, 0.09, 0.8, false);
                }
                for (const s of [-1, 1]) F.B(cream, s > 0 ? kw - 0.3 : -kw, s > 0 ? kw : -kw + 0.3, 0.3, kd, gy, eave, { tile: 3 });
                F.B(cream, -kw + 0.3, kw - 0.3, kd - 0.3, kd, gy, eave, { tile: 3 });          // (between its sides, not through them)
                // the door frame, the threshold, the door open into the hall, the mat, the pots, the porch lamp
                // (the jambs up to the head and a centimetre into the doorway, the head on them in front of the wall: lapping
                // the wall and each other in its plane, their faces and its were one, in stripes)
                for (const s of [-1, 1]) F.B(white, s > 0 ? dw - 0.01 : -dw - 0.1, s > 0 ? dw + 0.1 : -dw + 0.01, -0.05, 0.02, y0, y0 + dh);
                F.B(white, -dw - 0.1, dw + 0.1, -0.05, 0, y0 + dh, y0 + dh + 0.12, { bottom: true });
                F.B(EM('#8a6a4a'), -dw, dw, -0.02, 0.31, y0 - 0.06, y0 + 0.01);
                endLeaf(F, EM('#2f8a8a'), null, dw - 0.02, 0.32, y0 + 0.01, 2 * dw - 0.06, dh - 0.03, Math.PI / 2 + 0.25, 0.06);
                F.B(EM('#7a5a3a'), -0.5, 0.5, -sq, -0.02, y0, y0 + 0.02);
                for (const s of [-1, 1]) { F.C(EM('#b8603a'), s * 0.85, -0.16, 0.13, y0, y0 + 0.3, null, 10); for (let k = 0; k < 3; k++) F.S(glow(contrast ? '#ffffff' : ['#e85a7a', '#f2c84a', '#ffffff'][k]), s * 0.85 + (k - 1) * 0.07, -0.16, y0 + 0.38 + (k % 2) * 0.05, 0.07, 0.8, false); }
                F.B(ironM, 0.75, 0.81, -0.06, 0.0, y0 + 2.05, y0 + 2.4);
                F.S(glow(contrast ? '#ffffff' : '#ffe2a8'), 0.78, -0.12, y0 + 2.2, 0.08, 1.4, true);
                if (!contrast && api.halo) { const p = F.P(0.78, -0.12); api.halo(p[0], y0 + 2.2, p[1], 0.9, '#ffd08a', false); }
                // the hall inside the door: its sides (the house solid beside it), its floor, a rug, its ceiling; the house
                // closed over the rooms downstairs
                for (const s of [-1, 1]) F.B(cream, s > 0 ? eh : -kw + 0.3, s > 0 ? kw - 0.3 : -eh, 0.3, ev - 0.15, y0, y0 + 2.75, { tile: 3 });
                F.G(boards, -eh, eh, 0.3, ev, y0, 1.5, 0.6);
                F.B(EG('#b85a4a'), -0.4, 0.4, 0.5, 1.85, y0, y0 + 0.012);
                F.R(cream, -eh, eh, 0.3, ev - 0.15, y0 + 2.6, 3, 0.6);
                F.B(cream, -kw + 0.3, kw - 0.3, 0.3, kd - 0.3, y0 + 2.75, y0 + 2.8, { tile: 3 });
                // the roof: two slopes and their gable ends, over the eaves; the chimney
                const ov = 0.3, rv0 = -ov, rv1 = kd + ov, rm = kd / 2, ru = kw + ov;
                F.Q(roofM, [[-ru, rv0, eave - 0.05], [ru, rv0, eave - 0.05], [ru, rm, ridge], [-ru, rm, ridge]], 1);
                F.Q(roofM, [[-ru, rm, ridge], [ru, rm, ridge], [ru, rv1, eave - 0.05], [-ru, rv1, eave - 0.05]], 1);
                for (const s of [-1, 1]) F.Q(cream, [[s * kw, 0, eave], [s * kw, kd, eave], [s * kw, rm, ridge - 0.05]], 3, 'v');
                F.B(brick, 1.0, 1.45, rm + 0.5, rm + 0.95, eave + 0.6, ridge + 0.9, { tile: 1 });
                F.area(-kw, kw, 0, kd);
                return F.spot(0, 0.3, 2 * dw, dh, 'house', { open: true });
            },
            /** The old stone gate at the top of the island's cliffs: a landing out to the cliff's edge, a low wall round it, the
             *  sea far below (the island's shore is cliffs all round: kit.island), and steps down the cliff's face to a
             *  rock shelf at the water. The gate is its picture. */
            cliff: (F) => {
                const I = island, gy = groundY, sea = I ? I.seaY : y0 - 4.6;
                const stone = EG('#9a968a', kit.stone || 'pirate/mat-mossystone'), rock = EW('#6f6a5a', 'pirate/mat-searock');
                const landAt = (u, v) => { const p = F.P(u, v); return !I || I.land.has(key(Math.floor(p[0] / CELL), Math.floor(p[1] / CELL))); };
                // the landing: flagstones out to the cliff's edge
                // (its edge a little proud of the cliff's face: in its plane, the two showed through each other)
                F.B(stone, -2.6, 2.6, 0, CELL + 0.015, gy - 0.4, y0, { tile: 1.5 });
                // the steps go down along the cliff's face where it runs straight on beside the landing (else straight down it)
                const side = landAt(4.4, CELL - 1) && !landAt(4.4, CELL + 1) ? 1 : landAt(-4.4, CELL - 1) && !landAt(-4.4, CELL + 1) ? -1 : 0;
                const rise = 0.3, n = Math.max(4, Math.round((y0 - sea - 0.25) / rise));
                // the low wall round the landing, open where the steps go down
                const g0 = side > 0 ? 1.25 : side < 0 ? -2.35 : -0.55, g1 = side > 0 ? 2.35 : side < 0 ? -1.25 : 0.55;
                F.cliffSide = side;
                F.B(stone, -2.6, g0, CELL - 0.3, CELL - 0.04, y0, y0 + 0.7, { tile: 1.2 });
                F.B(stone, g1, 2.6, CELL - 0.3, CELL - 0.04, y0, y0 + 0.7, { tile: 1.2 });
                for (const s2 of [-1, 1]) F.B(stone, s2 > 0 ? 2.35 : -2.6, s2 > 0 ? 2.6 : -2.35, 0.6, CELL - 0.3, y0, y0 + 0.7, { tile: 1.2 });
                if (side) {
                    // along the face on a ledge of rock, down to a shelf at the water
                    const run = 0.3;
                    for (let i = 0; i < n; i++) {
                        const ua = side > 0 ? g0 + i * run : g1 - (i + 1) * run, ub = ua + run, ty = y0 - rise * (i + 1);
                        F.B(stone, ua, ub, CELL, CELL + 1.1, ty - 0.12, ty, { tile: 1 });
                        F.B(rock, ua, ub, CELL, CELL + 1.25, sea - 0.4, ty - 0.12, { tile: 3 });
                    }
                    const uf = side > 0 ? g0 + n * run : g1 - n * run;
                    F.B(rock, side > 0 ? uf : uf - 1.8, side > 0 ? uf + 1.8 : uf, CELL, CELL + 2.3, sea - 0.4, sea + 0.22, { tile: 3 });
                } else {
                    // straight down the face, steep, on a spur of rock, to a shelf at the water
                    const run = 0.2;
                    for (let i = 0; i < n; i++) {
                        const va = CELL + i * run, ty = y0 - rise * (i + 1);
                        F.B(stone, -0.55, 0.55, va, va + run + 0.01, ty - 0.12, ty, { tile: 1 });
                        F.B(rock, -0.8, 0.8, va, va + run + 0.01, sea - 0.4, ty - 0.12, { tile: 3 });
                    }
                    F.B(rock, -1.4, 1.4, CELL + n * run, CELL + n * run + 1.6, sea - 0.4, sea + 0.22, { tile: 3 });
                }
                F.area(-2.6, 2.6, 0, CELL);
                return F.spot(0, 0.45, 3.6, 4.4, 'cliff', { open: true, pic: true });
            },
            /** The cave mouth: the rock opening out, sand down to the sea, the rowing boat drawn up; the sea and the sky
             *  beyond in daylight. */
            mouth: (F) => {
                const rockW = EW('#4a5a60', kit.wall.mat), sandM = EG('#cdb88a', tid + '/floor-sand'), hw = endHW, len = 3.4, out = 2.8, roof0 = y0 + H, roof1 = y0 + H + 1.4;
                                const sandY = v => y0 - 0.02 - Math.max(0, v - 0.4) * 0.09;
                // the walls flaring out, the roof lifting, the lintel where it meets the cave's roof
                for (const s of [-1, 1]) {
                    F.Q(rockW, [[s * hw, 0, y0 - 1], [s * out, len, y0 - 1], [s * out, len, roof1 + 0.3], [s * hw, 0, roof0 + 0.3]], 2.2, 'v');
                    F.B(rockW, s > 0 ? out : -out - 1.2, s > 0 ? out + 1.2 : -out, len - 0.4, len + 0.3, y0 - 1, roof1 + 1.5, { tile: 2.2 });
                }
                F.Q(rockW, [[-hw - 0.2, 0, roof0], [hw + 0.2, 0, roof0], [out + 0.2, len, roof1], [-out - 0.2, len, roof1]], 2.2);
                F.B(rockW, -out, out, len - 0.4, len + 0.3, roof1 - 0.3, roof1 + 1.5, { tile: 2.2 });      // (between the two sides, not through them)
                F.B(rockW, -hw - 0.3, hw + 0.3, -0.05, 0.3, y0 + H - ceilRough - 0.16, roof0 + 0.25, { tile: 2.2 });
                for (const [ru, rv, rr] of [[-1.5, 1.4, 0.45], [1.7, 2.3, 0.55], [-2.3, 3.0, 0.5]]) F.S(rockW, ru, rv, sandY(rv), rr, 0.7);
                F.G(sandM, -7, 7, 0, len + 4.5, (u, v) => sandY(v), 2, 1);
                // the view: the sea out to the sky, in daylight, and the sky over it
                endView(F, { v0: len + 1.0, seaY: y0 - 0.42 });
                endBoat(F, 0.9, len + 1.6, sandY(len + 1.6) - 0.05, Math.PI / 2 - 0.25, -0.18);
                F.light(0, len - 0.6, y0 + 2.0, '#fff0d8', 2.6, 7);
                return F.spot(0, 0.3, 2 * hw, H, 'mouth', { open: true });
            },
            /** Out between the walls onto the open ground, where there is no room for what the story asks (the landing
             *  beach, the pod's furrow, the park): the path's own floor running on out onto the ground, rocks where the
             *  walls end. */
            trail: (F) => {
                const gy = groundY, hw = endHW, rock = EW('#7a7466', kit.rock || kit.stone || kit.wall.mat);
                F.G(EG('#8a8070', kit.floor.mat), -0.8, 0.8, -0.02, CELL - 0.4, (u, v) => y0 + (gy - y0) * Math.min(1, Math.max(0, v) / 1.2) + 0.008, kit.floor.tile || 2, 0.8);
                for (const s of [-1, 1]) { F.S(rock, s * (hw + 0.1), 0.3, gy + 0.04, 0.32, 0.6); F.S(rock, s * (hw - 0.05), 1.3, gy, 0.2, 0.55); }
                F.area(-hw - 0.4, hw + 0.4, 0, CELL);
                return F.spot(0, 0.5, 2.4, 2.8, 'trail', { open: true });
            },
            /** A door, shut, where there is no room behind the wall for a way on: in its frame against the wall, light under
             *  it, a torch (in space a lit panel) beside it: a castle's oak, a ship's planks, a sliding panel. */
            shut: (F) => {
                const space = tid === 'space', hd = 0.62, dh = 2.25;
                const frame = space ? EM('#9aa4b2', 'space/mat-metal') : EM('#6a6a64', stoneTex || kit.wall.mat);
                const leaf = space ? EM('#c9ced6', 'space/mat-panels') : EM('#6a4a2e', tid === 'pirate' ? 'pirate/mat-planks' : 'castle/mat-darkwood');
                if (!space) endTorch(F, 1.05, -0.02, y0 + 1.9, 0, -1, 1.4);
                else F.light(0, -0.6, y0 + 2.2, '#dcecff', 1.2, 4);
                for (const s of [-1, 1]) F.B(frame, s > 0 ? hd : -hd - 0.14, s > 0 ? hd + 0.14 : -hd, -0.12, 0.02, y0, y0 + dh + 0.14);
                F.B(frame, -hd - 0.14, hd + 0.14, -0.12, 0.02, y0 + dh, y0 + dh + 0.16);
                F.B(leaf, -hd, hd, -0.07, 0.01, y0 + 0.02, y0 + dh);
                // the light under it
                F.B(glow(contrast ? '#ffffff' : space ? '#cfe8ff' : '#ffcf7a'), -hd + 0.02, hd - 0.02, -0.075, -0.07, y0, y0 + 0.025);
                if (space) {
                    F.B(EM('#3a404a'), 0.86, 1.06, -0.05, 0, y0 + 1.1, y0 + 1.42);
                    F.B(glow(contrast ? '#ffffff' : '#7cf0c0'), 0.89, 1.03, -0.06, -0.05, y0 + 1.16, y0 + 1.36);
                    F.B(EM('#e8b830'), -hd, hd, -0.08, -0.07, y0 + 1.0, y0 + 1.08);
                } else {
                    for (const yy of [0.4, dh / 2, dh - 0.4]) F.B(ironM, -hd + 0.04, hd - 0.04, -0.09, -0.07, y0 + yy - 0.04, y0 + yy + 0.04);
                    F.T(ironM, -0.3, -0.1, y0 + 1.08, -0.3, -0.16, y0 + 1.08, 0.07, 0.07, null, 10);
                }
                return F.spot(0, -0.2, 2 * hd, dh, 'shut');
            }
        };
        // The sides of a built opening (an open kind: the square's wall opened 2.4 m wide, its cut ends running back
        // to the cell's edge): a jamb of the wall's own stuff each side, from just behind the wall's face (its relief
        // stays in front) back to the cell's edge, so the opening is cut through a wall and not between two thin
        // sheets. The park's gateposts, the bookcase and the panel frame their own, and the fronts built right across
        // their openings (mission control's, the airlock's wall round its hatch, the gatehouse's).
        const SELF_FRAMED = { park: true, bookcase: true, panel: true, building: true, airlock: true, gatehouse: true };
        const endJambs = (F, kind, c) => {
            if (SELF_FRAMED[kind] || !(c > 0.05)) return;
            const jm = mat(kit.wall.mat, PLAIN.wall, 'end'), hw = endHW, v0 = -c + Math.min(c - 0.03, Math.max(0.03, rough + 0.02));
            // (their faces to the opening 5 mm back from the wall's own cut ends: in one plane, the two showed through each other)
            // (their other ends go into the block beside, as far as they stand back from the wall's face and a little more:
            // 1 cm short of it was a slit of sky, seen over a low wall)
            const on = 2 + v0 + 0.02;
            for (const s of [-1, 1]) F.B(jm, s > 0 ? hw + 0.005 : -on, s > 0 ? on : -hw - 0.005, v0, -0.005, wallFoot, y0 + H, { tile: kit.wall.tile || 2 });
        };
        // Where your feet go walking out through a way in or out, and back in through it (world.js walkOut / walkIn;
        // Turn Around at a start takes you back the way you came, for example back across the beach to the ship;
        // transitions, not cuts): [u, v, y] in the end's frame, from just
        // in front of it out to where the view fades. Up the ladder through the hatch, down the sand toward the boat,
        // up the steps into the daylight, through the doors into the lit hall, out along the way on toward the ship.
        // Each path's fade (metres before its end): where the view starts to go to light, so a doorway's light or a
        // door never fills the screen as a flat panel; the walk goes on under the fade.
        const fd = (pts, m) => { pts.fade = m; return pts; };
        // (round the corner at the end of a way on, the light comes once the view has come round into it, about half a metre
        // before the end of the walk along it: a short one ends in its light, and the light never comes while the wall across
        // the end of the way to it still fills the view)
        // (into a passage in shadow, T.dark: the view goes to black as it reaches the dark, T.into metres from the end)
        const fdOn = (F, pts, m) => fd(pts, F && F.turn && F.turn.dark && F.turn.into != null ? F.turn.into : F && F.turn && F.turn.along != null ? Math.min(m, 0.6 + F.turn.along) : m);
        // (on through the way on at its end, endOnward: curving round the corner into the passage across, the way it
        // turns, and along it, no further than its end: the view comes round as it goes, so no wall ever fills it. Into
        // one in shadow straight on into the dark, to its middle: turning there only showed the lit side of its mouth)
        const onward = (F, k) => {
            const T = F && F.turn;
            if (!T) return [];
            if (T.dark) { T.into = T.mid - (T.v0 - 0.35); return [[0, T.v0 - 0.35, T.y], [0, T.mid, T.y]]; }
            const s = T.side, far = Math.min(T.arm[s > 0 ? 1 : 0] - 0.45, 0.9 + (k || 1.8));
            T.along = Math.max(0, far - Math.min(0.85, far - 0.05));
            return [[0, T.v0 - 0.35, T.y], [s * 0.3, T.v0 + 0.3, T.y], [s * Math.min(0.85, far - 0.05), T.mid, T.y], [s * far, T.mid, T.y]];
        };
        const endPath = (kind, F, at) => {
            const g = groundY, near = [0, -0.6, y0];
            switch (kind) {
                // (up the ladder until your eyes are just under the open hatch, in its daylight: nothing is built above
                // the deck, so the light takes over there)
                case 'hatch': return fd([[0, -0.95, y0], [0, -0.62, y0], [0, -0.64, y0 + H - 1.62 - 0.25]], 0.9);
                case 'beach': {
                    const b = F && F.boat, gAt = (F && F.groundAt) || (() => y0);
                    if (!b) return fd([near, [0, 1.2, y0], [0, 3.4, gAt(0, 3.4)]], 0.5);
                    const tu = b[0] * 0.5, tv = Math.max(1.8, b[1] - 2.7);
                    return fd([near, [0, 1.0, gAt(0, 1.0)], [tu, tv, gAt(tu, tv)]], 0.5);
                }
                // (up the stairs and round into the way on at their head; in the caves' open air, up into the daylight)
                case 'steps': {
                    if (F && F.turn) return fdOn(F, [near, [0, 0.05, y0]].concat(onward(F)), 1.4);
                    const S = (F && F.stair) || { len: 3.74, rise: 2.2 }, v = S.len - 0.45;
                    return fd([near, [0, 0.05, y0], [0, v, y0 + S.rise * v / S.len + 0.05], [0, S.len + 0.9, y0 + S.rise]], 1.6);
                }
                case 'climb': { const len = 3.74, rise = 2.2; return fd([near, [0, 0.05, y0], [0, len, y0 + rise], [0, len + 0.6, y0 + rise]], 0.6); }
                case 'grand': return F && F.turn ? fdOn(F, [near, [0, 0.1, y0]].concat(onward(F)), 1.4) : fd([near, [0, 0.1, y0], [0, 2.2, y0 - 1.5]], 1.5);
                // (down the turret's stairs, through the doorway at their foot, down its few steps and round the corner)
                case 'turret': {
                    const T = F && F.tur;
                    if (!T || !F.turn) return fd([near, [0, 0.55, y0], [0, 2.7, y0 - 1.45]], 1.3);
                    return fdOn(F, [near, [0, 0.55, y0], [0, T.foot, T.fl], [0, T.door + 0.35, T.fl]].concat(onward(F)), 1.5);
                }
                case 'ivy': return F && F.turn ? fdOn(F, [near, [0, 0.4, y0]].concat(onward(F)), 1.4) : fd([near, [0, 1.4, y0], [0.2, 3.4, y0 - 0.2]], 0.8);
                // (in at the door, through the hall or the tube beyond and round the corner at its end)
                case 'building': { const f0 = F && F.front != null ? F.front : -0.35; return fdOn(F, [[0, f0 - 0.6, y0], [0, 0.5, y0]].concat(onward(F)), 1.4); }
                case 'airlock': { const f0 = F && F.front != null ? F.front : -0.25; return fdOn(F, [[0, f0 - 0.7, y0], [0, 0.3, y0]].concat(onward(F)), 1.4); }
                case 'gatehouse': { const f0 = F && F.front != null ? F.front : -0.55; return fdOn(F, [[0, f0 - 0.6, y0], [0, 0.4, y0]].concat(onward(F)), 1.4); }
                case 'greatdoor': return fdOn(F, [near, [0, 0.4, y0]].concat(onward(F)), 1.4);
                case 'bookcase': return fdOn(F, [near, [0, 0.5, y0]].concat(onward(F)), 1.3);
                case 'panel': return fdOn(F, [near, [-0.12, 0.4, y0], [-0.22, 1.3, y0]].concat(onward(F)), 1.3);
                case 'house': return fdOn(F, [near, [0, 0.6, y0]].concat(onward(F)), 1.2);
                // (out onto the open ground; up to the door, shut)
                case 'trail': return fd([near, [0, 1.2, y0], [0.4, 3.4, groundY]], 0.6);
                case 'shut': return fd([[0, -1.3, y0], [0, -0.4, y0]], 0.7);
                // (across the landing to the gap in its low wall and on down the first of the steps down the cliff's face, along
                // the face where they run along it: the way on is the steps, never the low wall ahead)
                case 'cliff': {
                    const s = F && F.cliffSide;
                    if (s) return fd([near, [0, 1.4, y0], [s * 1.6, 3.2, y0], [s * 1.75, 3.95, y0], [s * 2.0, 4.5, y0 - 0.65], [s * 3.4, 4.6, y0 - 2.1]], 1.1);
                    if (s === 0) return fd([near, [0, 2.3, y0], [0, 3.85, y0], [0, 4.7, y0 - 0.8]], 0.8);
                    return fd([near, [0, 2.3, y0]], 0.6);
                }
                case 'mouth': return fd([near, [0, 2.6, y0], [0.5, 4.0, y0 - 0.25]], 0.6);
                case 'pad': return fd([near, [0.05, 0.4, g]], 0.9);
                case 'pod': return fd([near, [0, 1.0, y0], [0.3, 2.6, g]], 0.8);
                case 'park': return fd([near, [0, 1.3, y0], [0.5, 4.0, g]], 0.6);
                // (the jetty you came in by; an archway on into the place's next part; the way on out through the
                // gateposts toward what waits there; something against the far wall that is its own gateway)
                case 'open': return fd([near, [0, 2.6, y0]], 0.6);
                case 'arch': return fd([near, [0, 0.5, y0], [0, 2.6, y0]], 0.6);
                case 'gate': return fd([near, [0, 0.8, y0], [0, Math.max(1.6, (at || 5) - 2.3), g]], 0.6);
                case 'none': return fd([[0, -1.45, y0]], 0.3);
                // (the ancient portal, built in world.js: up to its swirl, into its light)
                case 'portal': return fd([[0, -0.75, y0]], 1.1);
                default: return fd([near, [0, 1.8, y0]], 0.6);
            }
        };
        const pathOut = (F, pts) => { const out = pts.map(q => { const p = F.P(q[0], q[1]); return { x: p[0], y: q[2], z: p[1] }; }); out.fade = pts.fade; return out; };
        if (startOpen) {
            // The landing jetty: you came in off the water (the start's back opens onto the harbour).
            openEnd(startWall.x, startWall.z, stD, key(lv.start.x, lv.start.y), kit.startBeyond || kit.beyond || {});
            spots.start = { x: startWall.x, z: startWall.z, face: Math.atan2(-DX[stD], -DY[stD]), w: 2.4, h: 2.8, dir: stD, open: true };
        } else if (startKind) {
            if (startOpenBuilt) openings.push([startWall.x, startWall.z]);
            const F = endFrame(startWall.x, startWall.z, stD, key(lv.start.x, lv.start.y), lv.start);
            spots.start = asMain(() => BUILD[startKind](F, false));
            spots.start.path = pathOut(F, endPath(startKind, F));
            if (F.turn && F.turn.dark) spots.start.dark = true;        // (its way on in shadow: endOnward)
            if (startOpenBuilt) endJambs(F, startKind, stCell ? stCell.c : kit.square);
        } else spots.start = (stJoin ? throughArch : archway)(startWall.x, startWall.z, stD, key(lv.start.x, lv.start.y), !!(lv.startInfo && lv.startInfo.gild));
        if (spots.start && !spots.start.path) spots.start.path = pathOut(endFrame(startWall.x, startWall.z, stD, key(lv.start.x, lv.start.y), lv.start), endPath(startOpen ? 'open' : 'arch', null));
        taken.push([startWall.x, startWall.z, 1.6]);
        {
            const d = exD, fx = exitWall.x, fz = exitWall.z, sm = stoneM(), ck = key(lv.exit.x, lv.exit.y);
            const px = -DY[d], pz = DX[d];                         // along the wall
            const face = Math.atan2(-DX[d], -DY[d]);
            if (exitStyle === 'arch') {
                // In an archway in the far wall of the last square (the way on into the place's next part: lit, empty).
                spots.exit = (exJoin ? throughArch : archway)(fx, fz, d, ck, !!(lv.exitInfo && lv.exitInfo.gild));
                if (lv.exitInfo && lv.exitInfo.arch) spots.exit.doorway = true;
            } else if (exitStyle === 'none') {
                // Against the far wall: it is its own gateway.
                spots.exit = { x: fx - DX[d] * (0.15 + rough), z: fz - DY[d] * (0.15 + rough), face: face, w: 3.0, h: Math.min(H - 0.3, 3.3) };
            } else if (exitStyle === 'built') {
                // Built as the story says (BUILD): the ladder up to the deck, the cave mouth, your own front door ...
                if (exitOpen) openings.push([fx, fz]);
                const F = endFrame(fx, fz, d, ck, lv.exit);
                spots.exit = asMain(() => BUILD[exitKind](F, true));
                spots.exit.path = pathOut(F, endPath(exitKind, F));
                if (F.turn && F.turn.dark) spots.exit.dark = true;     // (its way on in shadow: endOnward)
                if (exitOpen) endJambs(F, exitKind, exCell ? exCell.c : kit.square);
            } else {
                // Open: gateposts where the walls end, a way on (a jetty, a pad) and the ground all round; the exit
                // waits out there (a ship at the quay, a rocket on its pad, an escape pod on the rock).
                const B = kit.beyond || {};
                const gy = openEnd(fx, fz, d, ck, B);
                const at = B.at || 5;
                spots.exit = { x: fx + DX[d] * at, z: fz + DY[d] * at, face: face, w: 12, h: 10, y: gy < y0 - 0.1 ? gy : y0, open: true, dir: d };
                spots.exit.path = pathOut(endFrame(fx, fz, d, ck, lv.exit), endPath('gate', null, at));
            }
            if (spots.exit && !spots.exit.path) spots.exit.path = pathOut(endFrame(fx, fz, d, ck, lv.exit), endPath(exitStyle === 'none' ? (kit.portal ? 'portal' : 'none') : 'arch', null));
            // Where iron bars go when the way out is shut (world.js setWayOutShut: an errand not done yet): across its
            // opening, in front of what waits in it. In an archway between its piers (the open one onto the place's next
            // part: on the line between the squares, round-topped like it); in front of an exit against the far wall,
            // from side wall to side wall (a ladder, an airlock too); between the gateposts of an open way out; across a
            // built opening at the end of the square (swinging open at the cliff top, else sinking or lifting away).
            const sq = exCell ? exCell.c : kit.square;
            if (exitStyle === 'arch') spots.gate = spots.exit.through ? { x: fx, z: fz, w: spots.exit.w, h: spots.exit.h, arch: spots.exit.w / 2 } : { x: fx - DX[d] * (0.34 + rough), z: fz - DY[d] * (0.34 + rough), w: 2.5, h: Math.min(H - 0.35, 2.9) };
            else if (exitStyle === 'none' || (exitStyle === 'built' && !exitOpen)) spots.gate = { x: fx - DX[d] * (0.5 + rough), z: fz - DY[d] * (0.5 + rough), w: 2 * (2 - sq) - 2 * rough - 0.04, h: (ceil ? H - ceilRough : Math.min(H, 3.4)) - (exitKind === 'hatch' ? 0.24 : 0.04), frame: true };
            else if (exitStyle === 'built') spots.gate = { x: fx - DX[d] * 0.06, z: fz - DY[d] * 0.06, w: 2 * (2 - kit.depth - 0.06), h: Math.min(H - ceilRough, 2.8), swing: exitKind === 'cliff' };
            else spots.gate = { x: fx, z: fz, w: 2 * (2 - kit.depth - 0.06), h: Math.min(H, 2.8) };
            Object.assign(spots.gate, { face: face, dir: d, y: y0 });
            if (exitStyle === 'arch' && lv.exitInfo && lv.exitInfo.gild) spots.gate.gild = true;      // (gold gates in the golden archway)
            taken.push([fx, fz, 1.6]);
        }

        // --- props: real 3D, few, purposeful -------------------------------------------------------------------
        const free = (x, z, r) => taken.every(t => Math.hypot(t[0] - x, t[1] - z) > r + t[2]);
        // Far out on the open ground (mountIn 'far'): beyond the square's corner at its real size, the rocket engine on
        // its test stand, the ice cream van on the lawn (in the corner at 1.4 m they were toys). Only where groundOf left
        // the ground there open and nothing else stands on it; else on the ground in the corner, fitted like the rest.
        for (const B of farLms) {
            const j = B.j, sp = B.sp, h = j.heading, side = j.corner === 'left' ? (h + 3) % 4 : (h + 1) % 4;
            const gx = j.x + DX[h] + DX[side], gz = j.y + DY[h] + DY[side], gk = key(gx, gz), x = gx * CELL + 2, z = gz * CELL + 2;
            if (!ground || cells.has(gk) || ground.get(gk) !== OPEN || !free(x, z, 1.4) || inEndArea(x, z, 1.4)) { sp.mount = 'ground'; continue; }
            Object.assign(sp, { x: x, z: z, y: groundY, far: true, maxH: 8, maxW: 3.6, face: Math.atan2(j.x * CELL + 2 - x, j.y * CELL + 2 - z), range: 0.4, bob: 0 });
            taken.push([x, z, 2.0]);
            lmBuilds.push(Object.assign(B, { kind: 'far' }));
        }
        // The line the walker actually walks (it cuts the corners of the squares it turns in): props keep off it.
        // (every corridor is walked now: you can go anywhere, so props keep off every line through the maze)
        const walks = [];
        if (NMM.Walker && NMM.Walker.smoothPath) {
            for (const cr of lv.corridors || []) {
                const line = [cr.a].concat(cr.cells, [cr.b]);
                if (line.length > 1) walks.push(NMM.Walker.smoothPath(line).map(p => [p.x * CELL, p.y * CELL]));
            }
            if (!walks.length && route.length > 1) walks.push(NMM.Walker.smoothPath(route).map(p => [p.x * CELL, p.y * CELL]));
        }
        function walkDist(x, z) {
            let best = 9;
            for (const walk of walks) for (let i = 1; i < walk.length; i++) {
                const [ax, az] = walk[i - 1], [bx, bz] = walk[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
                const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
                best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
            }
            return best;
        }
        const RADIUS = { bush: 0.9, crates: 0.6, barrels: 0.34, topiary: 0.45, planter: 0.45, table: 0.7, boulder: 0.65, stalagmite: 0.45, crystals: 0.4, goldheap: 0.65, pillar: 0.45, cones: 0.55, pedestal: 0.4 };
        const clearOfWalk = (kind, x, z) => walkDist(x, z) >= (RADIUS[kind] || 0.6) + 0.2;
        const props = kit.props || [];
        const finishPieces = [];
        const placedProps = [];         // { kind, x, z, r }: what stands where (tests check the walk stays clear)
        const rockM = () => mat(kit.rock || kit.stone || kit.wall.mat, PLAIN.wall);
        const pick = a => a[Math.floor(rnd() * a.length)];
        const yPath = y0, rndBuild = rnd;
        /**
         * Builds one prop at (x, z) (`along`: the wall it stands against, in a corridor); returns its radius.
         * (`base`: the ground it stands on when that is not the path's; `R`: its own random numbers)
         */
        function prop(kind, x, z, ck, along, base, R) {
            const y0 = base == null ? yPath : base, rnd = R || rndBuild;
            if (kind === 'crates') {
                const cm = mat(kit.crate || null, '#8a6a40');
                const a = 0.42 + rnd() * 0.1;
                box(cm, x - a, y0, z - a, x + a, y0 + 2 * a, z + a, 2 * a, ck, { local: true });
                if (rnd() < 0.6) {
                    const b = a * 0.8, ox = (rnd() - 0.5) * 0.2, oz = (rnd() - 0.5) * 0.2;
                    box(cm, x - b + ox, y0 + 2 * a, z - b + oz, x + b + ox, y0 + 2 * a + 2 * b, z + b + oz, 2 * b, ck, { local: true });
                    if (kit.finish && !contrast && base == null) finishPieces.push({ ck, x: x + ox, z: z + oz, y: 2 * a, w: b, d: b, h: 2 * b });
                }
                return a * 1.15;
            }
            if (kind === 'barrels') {
                const bm2 = mat(kit.barrel || null, '#7a5232'), top = mat(kit.barrelTop ? null : (kit.beams ? kit.beams.mat : null), kit.barrelTop || '#5a3a22');
                cyl(bm2, x, z, 0.32, y0, y0 + 0.95, 12, 1, ck, top);
                // In a corridor, now and then a second one beside it along the wall.
                if (along && rnd() < 0.5) { const sg = rnd() < 0.5 ? -1 : 1, ox = x + along[0] * sg * 0.64, oz = z + along[1] * sg * 0.64; if (free(ox, oz, 0.3)) cyl(bm2, ox, oz, 0.3, y0, y0 + 0.88, 12, 1, ck, top); }
                return 0.34;
            }
            if (kind === 'topiary' || kind === 'planter') {
                const pot = mat(kit.trim ? kit.trim.mat : (kit.stone || null), '#8a8478'), leaf = mat(kit.leaf || kit.wall.mat, '#335533');
                if (kind === 'planter') box(pot, x - 0.36, y0, z - 0.36, x + 0.36, y0 + 0.5, z + 0.36, 0.8, ck);
                else cyl(pot, x, z, 0.3, y0, y0 + 0.55, 10, 1, ck, mat(kit.floor.mat, '#5a4a3a'));
                sphere(leaf, x, y0 + 0.55 + 0.42, z, 0.42, ck, 1);
                return 0.45;
            }
            if (kind === 'table') {
                // A reading table with piles of books.
                const wm = mat(kit.wood || (kit.trim && kit.trim.mat) || null, '#4a3020'), tw = 0.55, td = 0.38, ty = y0 + 0.74;
                box(wm, x - tw, ty - 0.05, z - td, x + tw, ty, z + td, 1, ck, { bottom: true });
                for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(wm, x + sx * (tw - 0.06) - 0.03, y0, z + sz * (td - 0.06) - 0.03, x + sx * (tw - 0.06) + 0.03, ty - 0.05, z + sz * (td - 0.06) + 0.03, 1, ck);
                const COLS = ['#7a2a22', '#2a4a6a', '#2f5a34', '#8a6a2a', '#5a2a5a', '#a0522d', '#c8b48a'];
                for (const sx of rnd() < 0.5 ? [-0.25, 0.22] : [0.05]) {
                    let y = ty;
                    const n = 2 + Math.floor(rnd() * 4);
                    for (let i = 0; i < n; i++) {
                        const bw = 0.13 + rnd() * 0.05, bd = 0.1 + rnd() * 0.04, bh = 0.035 + rnd() * 0.035, ox = (rnd() - 0.5) * 0.05;
                        box(mat(null, pick(COLS)), x + sx + ox - bw, y, z - bd, x + sx + ox + bw, y + bh, z + bd, 1, ck);
                        if (kit.finish && !contrast && base == null) finishPieces.push({ ck, x: x + sx + ox, z, y: y - y0, w: bw, d: bd, h: bh, book: true });
                        y += bh;
                    }
                }
                return 0.7;
            }
            if (kind === 'boulder') {
                const r = 0.4 + rnd() * 0.2;
                sphere(rockM(), x, y0 + r * 0.5, z, r, ck, 1.5, 0.7);
                return r + 0.05;
            }
            if (kind === 'stalagmite') {
                const rm = rockM(), h = 0.8 + rnd() * 0.7;
                cone(rm, [x, y0, z], [x + 0.05, y0 + h, z - 0.04], 0.26, 9, ck);
                cone(rm, [x + 0.28, y0, z + 0.12], [x + 0.3, y0 + h * 0.45, z + 0.14], 0.15, 8, ck);
                return 0.45;
            }
            if (kind === 'crystals') {
                const gm = glow(kit.crystal || '#7fe8ff');
                const n = 3 + Math.floor(rnd() * 3);
                for (let i = 0; i < n; i++) {
                    const a = rnd() * Math.PI * 2, lean = 0.15 + rnd() * 0.35, h = 0.35 + rnd() * 0.55;
                    const bx2 = x + Math.cos(a) * 0.12, bz2 = z + Math.sin(a) * 0.12;
                    cone(gm, [bx2, y0, bz2], [bx2 + Math.cos(a) * lean * h, y0 + h, bz2 + Math.sin(a) * lean * h], 0.06 + rnd() * 0.05, 5, ck, [LIT1, LIT1]);
                }
                sphere(rockM(), x, y0, z, 0.24, ck, 1, 0.5);
                if (!contrast && api.halo) api.halo(x, y0 + 0.4, z, 1.1, kit.crystal || '#7fe8ff', false);
                return 0.4;
            }
            if (kind === 'goldheap') {
                const r = 0.5 + rnd() * 0.15;
                sphere(mat(tid + '/floor-coins', '#d8a830'), x, y0 - 0.05, z, r, ck, 0.8, 0.5);
                return r;
            }
            if (kind === 'pillar') {
                // A broken column on its base.
                const sm = stoneM(), h = 0.7 + rnd() * 1.0;
                box(sm, x - 0.38, y0, z - 0.38, x + 0.38, y0 + 0.18, z + 0.38, 1, ck);
                cyl(sm, x, z, 0.27, y0 + 0.18, y0 + 0.18 + h, 12, 1, ck, sm);
                return 0.45;
            }
            if (kind === 'cones') {
                const om = mat(null, contrast ? '#ffffff' : '#ff7a1a');
                // (the others spread out toward the middle of its square or passage: toward its corner's walls, they stood
                // half in the kerb)
                const sx = Math.sign(Math.floor(x / CELL) * CELL + 2 - x) || 1, sz = Math.sign(Math.floor(z / CELL) * CELL + 2 - z) || 1;
                for (const [ox0, oz0] of [[0, 0], [0.42, 0.15], [-0.2, 0.4]].slice(0, 2 + Math.floor(rnd() * 2))) {
                    const ox = ox0 * sx, oz = oz0 * sz;
                    box(mat(null, '#2a2a2a'), x + ox - 0.2, y0, z + oz - 0.2, x + ox + 0.2, y0 + 0.04, z + oz + 0.2, 1, ck);
                    cone(om, [x + ox, y0 + 0.04, z + oz], [x + ox, y0 + 0.7, z + oz], 0.16, 10, ck);
                }
                return 0.55;
            }
            if (kind === 'pedestal') {
                const sm = stoneM();
                box(sm, x - 0.26, y0, z - 0.26, x + 0.26, y0 + 1.0, z + 0.26, 1, ck);
                box(sm, x - 0.31, y0 + 1.0, z - 0.31, x + 0.31, y0 + 1.06, z + 0.31, 1, ck);
                // a round-bellied vase with a slim neck and a lip
                const vm = mat(null, contrast ? '#ffffff' : (kit.vase || '#2f5aa8'));
                cyl(vm, x, z, 0.09, y0 + 1.06, y0 + 1.1, 10, 1, ck);
                sphere(vm, x, y0 + 1.24, z, 0.17, ck, 1, 0.85);
                cyl(vm, x, z, 0.055, y0 + 1.36, y0 + 1.56, 8, 1, ck);
                cyl(vm, x, z, 0.09, y0 + 1.56, y0 + 1.6, 10, 1, ck, vm);
                return 0.4;
            }
            if (kind === 'bush') {
                // A round shrub of two or three clumps, in the place's own leaves (a garden hedge's, the jungle's).
                const lm = mat(kit.leaf || (GR && GR.canopy && GR.canopy.mat) || kit.wall.mat, '#3f6a3a');
                const r = 0.45 + rnd() * 0.25, n = 1 + Math.floor(rnd() * 2);
                sphere(lm, x, y0 + r * 0.62, z, r, ck, 1, 0.85);
                for (let i = 0; i < n; i++) {
                    const a = rnd() * Math.PI * 2, rr = r * (0.55 + rnd() * 0.2);
                    sphere(lm, x + Math.cos(a) * r * 0.62, y0 + rr * 0.55, z + Math.sin(a) * r * 0.62, rr, ck, 1, 0.85);
                }
                return r * 1.25;
            }
            return 0;
        }
        // --- dead-end homes ------------------------------------------------------------------------------------
        // Never a random goat or sailor in the middle of a hall: each has a reason and a proper place to be down those
        // paths. Every dead-end character is at home at its dead
        // end (data/themes/*.js gags[id].home): the cook in the kitchen doorway, the goat in its pen, the bat in its
        // roost. Built against the end wall, raised or on the wall (from where the walk stops the floor just in front
        // of the end wall is hardly seen); the character stands in it (spots.ends: x, z, and y or top).
        const homes = [];               // { set, name, end, parts: [[x0, z0, x1, z1, ya, yb]] } (tests: in the end, off the walk)
        const plainM = c => mat(null, c);
        // (only a wooden texture of the place's: its pilasters may be marble)
        const woodM = () => mat(kit.wood || [kit.beams, kit.ribs, kit.trim].map(o => o && o.mat).find(m => m && /wood|beam|plank|deck/.test(m)) || null, '#7a5434');
        const trimD = kit.trim ? (kit.trim.d || 0) : 0;
        /** A tube from b to t (radii rb at b, rt at t), lit; capped at both ends with capM when given. */
        function tube(m, b, t, rb, rt, segs, ck, capM) {
            const ax = t[0] - b[0], ay = t[1] - b[1], az = t[2] - b[2], al = Math.hypot(ax, ay, az) || 1;
            const A = [ax / al, ay / al, az / al], ref = Math.abs(A[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
            let U = [A[1] * ref[2] - A[2] * ref[1], A[2] * ref[0] - A[0] * ref[2], A[0] * ref[1] - A[1] * ref[0]];
            const ul = Math.hypot(U[0], U[1], U[2]); U = U.map(v => v / ul);
            const V = [A[1] * U[2] - A[2] * U[1], A[2] * U[0] - A[0] * U[2], A[0] * U[1] - A[1] * U[0]];
            const dir = k => { const a = k / segs * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [U[0] * c + V[0] * s, U[1] * c + V[1] * s, U[2] * c + V[2] * s]; };
            const lo = [], hi = [];
            for (let k = 0; k <= segs; k++) {
                const n = dir(k), p = [b[0] + n[0] * rb, b[1] + n[1] * rb, b[2] + n[2] * rb], q = [t[0] + n[0] * rt, t[1] + n[1] * rt, t[2] + n[2] * rt];
                lo.push(m.b.vert(p[0], p[1], p[2], k / segs, 0, litOr(p[0], p[1], p[2], n[0], n[1], n[2], ck, 0.8)));
                hi.push(m.b.vert(q[0], q[1], q[2], k / segs, al, litOr(q[0], q[1], q[2], n[0], n[1], n[2], ck, 1)));
            }
            for (let k = 0; k < segs; k++) { m.b.tri(lo[k], lo[k + 1], hi[k]); m.b.tri(lo[k + 1], hi[k + 1], hi[k]); }
            if (capM) for (const [c, r, s] of [[b, rb, -1], [t, rt, 1]]) {
                const col = litOr(c[0], c[1], c[2], A[0] * s, A[1] * s, A[2] * s, ck, 1), ctr = capM.b.vert(c[0], c[1], c[2], 0.5, 0.5, col), rim = [];
                for (let k = 0; k <= segs; k++) { const n = dir(k); rim.push(capM.b.vert(c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r, 0.5 + n[0] * 0.5, 0.5 + n[2] * 0.5, col)); }
                for (let k = 0; k < segs; k++) { capM.b.tri(ctr, rim[k], rim[k + 1]); capM.b.tri(ctr, rim[k + 1], rim[k]); }
            }
        }
        /** An arch's outline (half-width r, straight sides hs tall) round l, standing on y. */
        const archPts = (l, y, r, hs) => { const pts = [[l - r, y], [l + r, y]]; for (let k = 0; k <= 10; k++) { const t = k / 10 * Math.PI; pts.push([l + Math.cos(t) * r, y + hs + Math.sin(t) * r]); } return pts; };
        /** Building at dead end e: a = metres from the cell's middle toward the end wall, l = metres to the right. */
        function frameOf(e) {
            const d = e.dir, ck = key(e.x, e.y), c = cells.get(ck);
            const cx = e.x * CELL + 2, cz = e.y * CELL + 2, px = -DY[d], pz = DX[d];
            const back = 2 - (c ? c.c : kit.depth);
            // back: the end wall's line; wall: its face (in front of any rock); foot: the front of its kerb; side, sfoot:
            // the same for the side walls (rock leans out twice as far into the corners, where both walls bulge)
            const F = { d: d, ck: ck, back: back, wall: back - rough, foot: back - rough * 1.3 - trimD, side: back - rough * 1.7, sfoot: back - rough * 1.7 - trimD, parts: [] };
            const P = F.P = (a, l) => [cx + DX[d] * a + px * l, cz + DY[d] * a + pz * l];
            const W = (a, l, y) => { const p = P(a, l); return [p[0], y, p[1]]; };
            const note = (ps, ya, yb, r) => { const xs = ps.map(p => p[0]), zs = ps.map(p => p[1]); r = r || 0; F.parts.push([Math.min(...xs) - r, Math.min(...zs) - r, Math.max(...xs) + r, Math.max(...zs) + r, ya, yb]); };
            F.B = (m, a0, a1, l0, l1, ya, yb, o) => { const p = P(a0, l0), q = P(a1, l1); box(m, Math.min(p[0], q[0]), ya, Math.min(p[1], q[1]), Math.max(p[0], q[0]), yb, Math.max(p[1], q[1]), 1, ck, o); note([p, q], ya, yb); };
            F.C = (m, a, l, r, ya, yb, cap, segs) => { const p = P(a, l); cyl(m, p[0], p[1], r, ya, yb, segs || 12, 1, ck, cap); note([p], ya, yb, r); };
            F.S = (m, a, l, y, r, sy, flat) => { const p = P(a, l); sphere(m, p[0], y, p[1], r, ck, 1, sy, flat); note([p], y - r * (sy || 1), y + r * (sy || 1), r); };
            F.T = (m, a0, l0, ya, a1, l1, yb, rb, rt, cap, segs) => { const b = W(a0, l0, ya), t = W(a1, l1, yb), r2 = rt == null ? rb : rt; tube(m, b, t, rb, r2, segs || 8, ck, cap); note([[b[0], b[2]], [t[0], t[2]]], Math.min(ya, yb) - Math.max(rb, r2), Math.max(ya, yb) + Math.max(rb, r2), Math.max(rb, r2)); };
            F.K = (m, a0, l0, ya, a1, l1, yb, r) => { const b = W(a0, l0, ya), t = W(a1, l1, yb); cone(m, b, t, r, 8, ck); note([[b[0], b[2]], [t[0], t[2]]], Math.min(ya, yb), Math.max(ya, yb), r); };
            /** A flat leaf from (a0, l0, ya) to its tip, w wide at the middle (both sides drawn). */
            F.L = (m, a0, l0, ya, a1, l1, yb, w) => {
                const b = W(a0, l0, ya), t = W(a1, l1, yb), dx = t[0] - b[0], dz = t[2] - b[2], hl = Math.hypot(dx, dz) || 1;
                const sx = -dz / hl * w / 2, sz = dx / hl * w / 2, mid = [(b[0] + t[0]) / 2, (b[1] + t[1]) / 2 + 0.05, (b[2] + t[2]) / 2];
                const vs = [b, [mid[0] + sx, mid[1], mid[2] + sz], t, [mid[0] - sx, mid[1], mid[2] - sz]].map(p => m.b.vert(p[0], p[1], p[2], 0, 0, litOr(p[0], p[1], p[2], 0, 1, 0, ck, 1)));
                m.b.tri(vs[0], vs[1], vs[2]); m.b.tri(vs[0], vs[2], vs[3]); m.b.tri(vs[0], vs[2], vs[1]); m.b.tri(vs[0], vs[3], vs[2]);
                note([[b[0], b[2]], [t[0], t[2]]], Math.min(ya, yb), Math.max(ya, yb), w / 2);
            };
            /** A flat shape (outline [[l, y], ...], convex) cut out between a0 and a1 (both sides of every face drawn). */
            F.Q = (m, pts, a0, a1, flat) => {
                const col = (w, n) => (flat ? LIT1 : litOr(w[0], w[1], w[2], n[0], n[1], n[2], ck, 1));
                const poly = (ws, n, uv) => { const v = ws.map((w, i) => m.b.vert(w[0], w[1], w[2], uv[i][0], uv[i][1], col(w, n))); for (let i = 1; i + 1 < v.length; i++) { m.b.tri(v[0], v[i], v[i + 1]); m.b.tri(v[0], v[i + 1], v[i]); } };
                for (const [a, s] of [[a0, -1], [a1, 1]]) poly(pts.map(p => W(a, p[0], p[1])), [DX[d] * s, 0, DY[d] * s], pts.map(p => [p[0], p[1] - y0]));
                for (let i = 0; i < pts.length; i++) {
                    const p = pts[i], q = pts[(i + 1) % pts.length], dl = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dl, dy) || 1;
                    poly([W(a0, p[0], p[1]), W(a1, p[0], p[1]), W(a1, q[0], q[1]), W(a0, q[0], q[1])], [px * dy / len, -dl / len, pz * dy / len], [[0, 0], [a1 - a0, 0], [a1 - a0, len], [0, len]]);
                }
                note(pts.map(p => P(a0, p[0])).concat(pts.map(p => P(a1, p[0]))), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[1])));
            };
            return F;
        }
        const silkM = () => glow(contrast ? '#ffffff' : '#dfe3ea');
        /** A cobweb in the corner where the end wall meets the side wall on side sgn, hanging from height y. */
        function cobweb(F, sgn, y, s) {
            const ca = F.wall - 0.01, cl = sgn * (F.side - 0.01), ends = [];
            for (let k = 0; k <= 4; k++) {
                const t = k / 4, a = ca - s * t, l = cl - sgn * s * (1 - t), yy = y - s * (0.35 + 0.5 * Math.sin(t * Math.PI));
                ends.push([a, l, yy]);
                F.T(silkM(), ca, cl, y, a, l, yy, 0.006, 0.006, null, 4);
            }
            for (const f of [0.45, 0.8]) for (let k = 0; k < 4; k++) {
                const p = ends[k], q = ends[k + 1], P0 = [ca + (p[0] - ca) * f, cl + (p[1] - cl) * f, y + (p[2] - y) * f], Q0 = [ca + (q[0] - ca) * f, cl + (q[1] - cl) * f, y + (q[2] - y) * f];
                F.T(silkM(), P0[0], P0[1], P0[2], Q0[0], Q0[1], Q0[2], 0.005, 0.005, null, 4);
            }
        }
        /** Something beside a doorway (whose face is at f): at the front corner on side sgn (-1 left, 1 right). */
        function extra(F, w, sgn, f) {
            const a = f - 0.55, l = sgn * (F.sfoot - 0.32), p = F.P(a, l);
            if (w === 'barrels' || w === 'crates' || w === 'planter') { const r = prop(w, p[0], p[1], F.ck); F.parts.push([p[0] - r, p[1] - r, p[0] + r, p[1] + r, y0, y0 + 1.4]); return; }
            if (w === 'sacks') {
                // sacks of flour, each tied at the neck
                const sm = plainM(contrast ? '#ffffff' : '#b8986a'), cord = plainM('#5a4024');
                for (const [da, dl, r] of [[0.08, 0.02, 0.25], [-0.24, -sgn * 0.12, 0.21]]) {
                    const y = y0 + r * 1.1;
                    F.S(sm, a + da, l + dl, y, r, 1.1);
                    F.T(cord, a + da, l + dl, y + r * 0.95, a + da, l + dl, y + r * 1.15, r * 0.3, r * 0.3, cord, 10);
                    F.K(sm, a + da, l + dl, y + r * 1.15, a + da, l + dl, y + r * 1.5, r * 0.4);
                }
                return;
            }
            if (w === 'broom') {
                // leant against the wall beside the door
                const bl = sgn * (F.sfoot - 0.12), ba = F.foot - 0.36;
                F.T(woodM(), ba, bl, y0 + 0.3, F.wall - 0.03, bl - sgn * 0.06, y0 + 1.6, 0.025);
                F.T(plainM(contrast ? '#ffffff' : '#c8a050'), ba - 0.02, bl, y0, ba, bl, y0 + 0.32, 0.14, 0.05, plainM('#a8843a'), 10);
                return;
            }
            if (w === 'cones') {
                // the wet floor: two cones and a mop bucket
                for (const [da, dl] of [[0, 0], [-0.32, -sgn * 0.3]]) {
                    F.B(plainM('#2a2a2a'), a + da - 0.19, a + da + 0.19, l + dl - 0.19, l + dl + 0.19, y0, y0 + 0.04);
                    F.K(plainM(contrast ? '#ffffff' : '#ff7a1a'), a + da, l + dl, y0 + 0.04, a + da, l + dl, y0 + 0.72, 0.16);
                    F.T(plainM('#f2f2f2'), a + da, l + dl, y0 + 0.36, a + da, l + dl, y0 + 0.45, 0.095, 0.08, null, 10);
                }
                F.C(plainM(contrast ? '#ffffff' : '#3a7ad0'), a, -sgn * (F.sfoot - 0.3), 0.18, y0, y0 + 0.32, plainM(contrast ? '#ffffff' : '#9fd8ff'), 12);   // a mop bucket
            }
        }
        const HOMES = {
            /** A doorway in the end wall: the room behind is theirs (a kitchen, a store room, a cabin, a cupboard). */
            door: function (F, h) {
                const D = Object.assign({ color: '#8a5f38' }, kit.door || {}), metal = !!D.metal;
                const dw = 1.2, dh = Math.min(2.3, H - 0.75), j = 0.14, L = -dw / 2, R = dw / 2;
                let f = F.foot;
                if (hedge || rough > 0.1) {
                    // A hedge or a rock face: the room is a little building of its own, its front across the end.
                    const fh = Math.min(H - 0.2, dh + 0.65);
                    F.B(stoneM(), f - 0.2, F.back + 0.3, -F.side - 0.2, F.side + 0.2, y0, y0 + fh);
                    F.B(woodM(), f - 0.42, f - 0.14, -F.side - 0.2, F.side + 0.2, y0 + fh, y0 + fh + 0.12);
                    f -= 0.2;
                }
                const top = y0 + dh, fr = metal ? plainM('#5d6775') : woodM(), dm = mat(D.mat || null, D.color), dark = plainM(metal ? '#2c333d' : '#2e2014');
                // (the jambs up to the head, not through it: their faces and its were one, in stripes)
                F.B(fr, f - 0.12, F.back + 0.02, L - j, L, y0, top);
                F.B(fr, f - 0.12, F.back + 0.02, R, R + j, y0, top);
                F.B(fr, f - 0.12, F.back + 0.02, L - j, R + j, top, top + j);
                F.B(dm, f - 0.05, F.back + 0.02, L, R, y0, top);
                if (metal) {
                    F.B(dark, f - 0.065, f - 0.05, -0.015, 0.015, y0 + 0.03, top - 0.03);                 // where its halves part
                    F.B(glow(contrast ? '#ffffff' : '#7fd8ff'), f - 0.14, f - 0.12, L - j, R + j, top + 0.03, top + 0.08, { flat: true });
                    F.B(glow(contrast ? '#ffffff' : '#6aff9a'), f - 0.04, f, R + j + 0.08, R + j + 0.24, y0 + 1.05, y0 + 1.3, { flat: true });   // its button
                } else {
                    for (let i = 1; i < 4; i++) { const l = L + i * dw / 4; F.B(dark, f - 0.06, f - 0.05, l - 0.012, l + 0.012, y0 + 0.03, top - 0.03); }
                    for (const y of [y0 + 0.3, top - 0.45]) { F.B(dm, f - 0.09, f - 0.05, L + 0.05, R - 0.05, y, y + 0.12); F.B(dark, f - 0.1, f - 0.09, L + 0.03, L + 0.42, y + 0.025, y + 0.095); }
                    F.S(plainM(contrast ? '#ffffff' : '#c8a040'), f - 0.12, R - 0.17, y0 + 1.0, 0.05);
                    // a lantern over the doorway
                    F.B(dark, f - 0.36, f - 0.12, -0.025, 0.025, top + j + 0.18, top + j + 0.22);
                    F.B(dark, f - 0.345, f - 0.325, -0.01, 0.01, top + j + 0.06, top + j + 0.18);
                    F.S(glow(contrast ? '#ffff66' : '#ffd27a'), f - 0.335, 0, top + j - 0.02, 0.09, 1.25, true);
                }
                [].concat(h.with || []).forEach((w, i) => extra(F, w, i % 2 ? 1 : -1, f));
                return { a: f - 0.16, l: 0 };
            },
            /** A pen: a fence across the end, hay and a trough behind it (or a raised bed of lettuces). */
            pen: function (F, h) {
                const greens = h.feed === 'greens', wm = woodM(), sw = F.sfoot, fa = F.foot - 0.75, fh = greens ? 0.55 : 0.92;
                for (const l of [-sw + 0.05, -0.42, 0.42, sw - 0.05]) F.B(wm, fa - 0.05, fa + 0.05, l - 0.05, l + 0.05, y0, y0 + fh + 0.06);
                const end = air ? sw - 0.012 : sw;
                for (const y of greens ? [0.22, 0.46] : [0.4, 0.82]) F.B(wm, fa - 0.03, fa + 0.03, -end, end, y0 + y - 0.05, y0 + y + 0.05);
                if (greens) {
                    F.B(wm, F.foot - 0.45, F.foot - 0.02, -sw + 0.02, sw - 0.02, y0, y0 + 0.38);
                    F.B(plainM('#4a3424'), F.foot - 0.43, F.foot - 0.04, -sw + 0.04, sw - 0.04, y0 + 0.38, y0 + 0.4);
                    for (let l = -sw + 0.2; l <= sw - 0.15; l += 0.3) F.S(plainM(contrast ? '#ffffff' : '#68b84e'), F.foot - 0.24, l, y0 + 0.47, 0.14, 0.75);
                } else {
                    const hay = plainM(contrast ? '#ffffff' : '#d8b860'), tie = plainM('#7a5a2a');
                    F.B(hay, F.foot - 0.4, F.foot - 0.02, -sw + 0.05, -sw + 0.8, y0, y0 + 0.44);
                    F.B(hay, F.foot - 0.36, F.foot - 0.04, -sw + 0.12, -sw + 0.66, y0 + 0.44, y0 + 0.8);
                    for (const t of [0.28, 0.62]) F.B(tie, F.foot - 0.41, F.foot - 0.01, -sw + 0.05 + 0.75 * t - 0.015, -sw + 0.05 + 0.75 * t + 0.015, y0, y0 + 0.45);
                    F.B(wm, F.foot - 0.38, F.foot - 0.04, sw - 0.8, sw - 0.06, y0 + 0.25, y0 + 0.55);       // a trough on legs
                    for (const l of [sw - 0.74, sw - 0.12]) F.B(wm, F.foot - 0.25, F.foot - 0.17, l - 0.04, l + 0.04, y0, y0 + 0.25);
                    F.S(hay, F.foot - 0.21, sw - 0.43, y0 + 0.55, 0.3, 0.35);
                }
                return { a: F.foot - 0.42, l: 0.08 };
            },
            /** Crab pots stacked by the wall, a net hung up to dry. */
            pots: function (F) {
                const sw = F.sfoot, wm = woodM(), net = plainM('#3b3328'), rope = plainM(contrast ? '#ffffff' : '#b89a62');
                const pot = (a, l, y) => {
                    const w = 0.28, dd = 0.22, hh = 0.42;
                    F.B(net, a - dd + 0.03, a + dd - 0.03, l - w + 0.03, l + w - 0.03, y + 0.03, y + hh - 0.03);
                    for (const sa of [-1, 1]) for (const sl of [-1, 1]) F.B(wm, a + sa * dd - 0.025, a + sa * dd + 0.025, l + sl * w - 0.025, l + sl * w + 0.025, y, y + hh);
                    for (const yy of [y, y + hh * 0.5 - 0.02, y + hh - 0.04]) {
                        F.B(wm, a - dd - 0.015, a - dd + 0.015, l - w, l + w, yy, yy + 0.04);
                        F.B(wm, a + dd - 0.015, a + dd + 0.015, l - w, l + w, yy, yy + 0.04);
                        F.B(wm, a - dd, a + dd, l - w - 0.015, l - w + 0.015, yy, yy + 0.04);
                        F.B(wm, a - dd, a + dd, l + w - 0.015, l + w + 0.015, yy, yy + 0.04);
                    }
                };
                const a = F.foot - 0.26;
                pot(a, -sw + 0.32, y0); pot(a, -sw + 0.34, y0 + 0.42); pot(a, sw - 0.32, y0);
                F.C(rope, a, sw - 0.32, 0.2, y0 + 0.42, y0 + 0.52, plainM('#8a7046'), 14);
                F.S(plainM(contrast ? '#ffffff' : '#d8402a'), a, -sw + 0.34, y0 + 0.97, 0.13, 1);
                // the net on the wall above them, a float or two in it
                const na = F.wall - 0.03, n0 = -0.95, n1 = 0.35, ny0 = y0 + 1.05, ny1 = y0 + 2.0;
                for (let i = 0; i <= 8; i++) { const l = n0 + (n1 - n0) * i / 8; F.B(rope, na - 0.01, na, l - 0.008, l + 0.008, ny0 + Math.sin(i / 8 * Math.PI) * -0.08, ny1); }
                for (let i = 0; i <= 6; i++) { const y = ny0 + (ny1 - ny0) * i / 6; F.B(rope, na - 0.01, na, n0, n1, y - 0.008, y + 0.008); }
                for (const [l, y] of [[-0.6, 1.5], [0.05, 1.75]]) F.S(plainM(contrast ? '#ffffff' : '#e8c040'), na - 0.07, l, y0 + y, 0.08, 1);
                return { a: F.foot - 0.18, l: 0.15 };
            },
            /** A mooring post to stand on, a basket of fish beside it. */
            perch: function (F) {
                const a = F.foot - 0.22, l = 0.2, top = y0 + 0.72;
                F.C(woodM(), a, l, 0.2, y0, top, plainM('#8a6a46'), 14);
                F.C(plainM(contrast ? '#ffffff' : '#b89a62'), a, l, 0.215, y0 + 0.45, y0 + 0.53, null, 14);
                const ba = F.foot - 0.3, bl = -0.68;
                F.C(plainM(contrast ? '#ffffff' : '#a8844e'), ba, bl, 0.24, y0, y0 + 0.34, plainM('#6a5030'), 12);
                for (const [da, dl] of [[0, 0], [0.08, 0.1], [-0.07, 0.09], [0.05, -0.1]]) F.S(plainM('#b8c4cc'), ba + da, bl + dl, y0 + 0.38, 0.1, 0.35);
                return { a: a, l: l, y: top, shadow: false };
            },
            /** A little arched hole at the foot of the end wall. */
            hole: function (F) {
                const l0 = -0.42, r = 0.25, hs = 0.12, f = F.foot - 0.02;
                F.Q(plainM('#3a2a1c'), archPts(l0, y0, r + 0.06, hs), f, F.wall + 0.01);
                F.Q(glow('#0b0907'), archPts(l0, y0, r, hs), f - 0.012, f - 0.002, true);
                return { a: F.foot - 0.18, l: 0.2 };
            },
            /** A banana plant (and a smaller one), a bunch of bananas under its leaves. */
            tree: function (F) {
                const leaf = plainM(contrast ? '#ffffff' : '#4f8f3a'), stem = plainM('#7a7a40'), lim = F.side - 0.08;
                const cl = v => Math.max(-lim, Math.min(lim, v));
                const plant = (a, l, hgt, s) => {
                    F.T(stem, a, l, y0, a, l, y0 + hgt, 0.13 * s, 0.08 * s, plainM('#5a6a30'), 10);
                    for (let i = 0; i < 7; i++) {
                        const t = i / 7 * Math.PI * 2 + 0.3, len = (0.95 + 0.05 * (i % 4)) * s;
                        F.L(leaf, a, l, y0 + hgt, Math.min(F.wall - 0.08, a + Math.cos(t) * len * 0.8), cl(l + Math.sin(t) * len), y0 + hgt - 0.28 * s, 0.32 * s);
                    }
                    return y0 + hgt;
                };
                const ta = F.foot - 0.3, tl = -0.72, top = plant(ta, tl, 2.0, 1);
                for (let i = 0; i < 8; i++) F.S(plainM(contrast ? '#ffffff' : '#f2d040'), ta - 0.12 + (i % 2) * 0.06, tl + 0.12 + (i % 3) * 0.05, top - 0.3 - i * 0.045, 0.065, 1.6);
                // ferns in the other corner
                const fa = F.foot - 0.12, fl = F.sfoot - 0.2;
                for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2; F.L(leaf, fa, fl, y0 + 0.02, Math.min(F.wall - 0.05, fa + Math.cos(t) * 0.3), cl(fl + Math.sin(t) * 0.45), y0 + 0.6, 0.18); }
                return { a: F.foot - 0.32, l: 0.3 };
            },
            /** A fallen log across the end, ferns at its ends, mushrooms on it: whoever lives here curls up on top. */
            log: function (F) {
                const sw = F.sfoot, a = F.foot - 0.3, r = 0.27, cy = y0 + r * 0.85;
                F.T(plainM(contrast ? '#ffffff' : '#5e4430'), a, -sw + 0.02, cy, a + 0.04, sw - 0.4, cy, r, r * 0.9, plainM('#b08a5a'), 12);
                const fern = plainM(contrast ? '#ffffff' : '#3f7f36'), lim = F.side - 0.08;
                for (const [fa, fl] of [[F.foot - 0.15, sw - 0.2], [F.foot - 0.1, -sw + 0.25]]) for (let i = 0; i < 6; i++) {
                    const t = i / 6 * Math.PI * 2;
                    F.L(fern, fa, fl, y0 + 0.02, Math.min(F.wall - 0.05, fa + Math.cos(t) * 0.42), Math.max(-lim, Math.min(lim, fl + Math.sin(t) * 0.5)), y0 + 0.55, 0.18);
                }
                for (const [ml, mh] of [[-0.55, 0.12], [0.45, 0.09]]) { F.T(plainM('#e8dcc0'), a - 0.08, ml, cy + r * 0.8, a - 0.08, ml, cy + r * 0.8 + mh, 0.025); F.S(plainM(contrast ? '#ffffff' : '#c84a30'), a - 0.08, ml, cy + r * 0.8 + mh, 0.07, 0.5); }
                return { a: a, l: -0.05, y: cy + r - 0.04, shadow: false };
            },
            /**
             * A pool: a rock pool of sea water (h.water: whoever lives there sits up in it, the water's surface along
             * the bottom of its picture); a stone basin of its goo (h.fill); else rocks, weed and shells round it.
             */
            pool: function (F, h) {
                const sw = F.sfoot, a = F.foot - 0.45, rk = rockM();
                if (h.water) {
                    const r = Math.min(0.78, sw - 0.2), ys = y0 + 0.19, ring = [];
                    F.C(rk, a, 0, r - 0.02, y0, ys - 0.005, null, 24);
                    for (let k = 0; k < 24; k++) { const t = k / 24 * Math.PI * 2; ring.push(F.P(a + Math.cos(t) * (r - 0.01), Math.sin(t) * (r - 0.01))); }
                    flatAt(mat(tid + '/floor-shallows', '#3f7f96'), ring, ys, 1.2, F.ck);
                    for (let k = 0; k < 16; k++) { const t = k / 16 * Math.PI * 2; F.S(rk, a + Math.cos(t) * r, Math.sin(t) * r, y0 + 0.12, 0.15 + (k % 3) * 0.03, 1.0); }
                    const kelp = plainM(contrast ? '#ffffff' : '#3f7a4a');
                    for (const [dl, hh] of [[-sw + 0.2, 0.9], [sw - 0.22, 0.75]]) F.K(kelp, F.foot - 0.12, dl, y0 + 0.15, F.foot - 0.1, dl + 0.05, y0 + hh, 0.06);
                    for (const [da, dl, c] of [[-r - 0.12, -0.45, '#f0c8c0'], [-r - 0.1, 0.5, '#fff0d8']]) F.S(plainM(contrast ? '#ffffff' : c), a + da, dl, y0 + 0.05, 0.06, 0.6);
                    return { a: a, l: 0, y: ys - 0.03, shadow: false };
                }
                if (h.fill) {
                    const g = plainM(contrast ? '#ffffff' : h.fill), r = Math.min(0.62, sw - 0.15);
                    for (let k = 0; k < 14; k++) { const t = k / 14 * Math.PI * 2; F.S(rk, a + Math.cos(t) * r, Math.sin(t) * r, y0 + 0.14, 0.17, 1.1); }
                    F.C(g, a, 0, r - 0.04, y0, y0 + 0.24, g, 20);
                    for (const [da, dl, rr] of [[-0.25, -0.3, 0.07], [0.15, 0.38, 0.06], [-0.08, 0.22, 0.05], [0.25, -0.4, 0.06]]) F.S(g, a + da, dl, y0 + 0.25, rr, 0.7);
                    return { a: a, l: 0, y: y0 + 0.1, shadow: false };
                }
                for (const [da, dl, r] of [[0.1, -sw + 0.3, 0.34], [-0.25, -sw + 0.2, 0.24], [0.12, sw - 0.3, 0.32], [-0.22, sw - 0.18, 0.22], [0.42, -0.05, 0.3]]) F.S(rk, a + da, dl, y0 + r * 0.5, r, 0.8);
                const kelp = plainM(contrast ? '#ffffff' : '#3f7a4a');
                for (const [dl, hh] of [[-sw + 0.25, 1.1], [-sw + 0.45, 0.8], [sw - 0.28, 0.95]]) F.K(kelp, F.foot - 0.12, dl, y0 + 0.2, F.foot - 0.1, dl + 0.06, y0 + hh, 0.07);
                for (const [dl, c] of [[-0.75, '#f0c8c0'], [0.7, '#fff0d8']]) F.S(plainM(contrast ? '#ffffff' : c), a - 0.15, dl, y0 + 0.07, 0.07, 0.6);
                return { a: a, l: 0 };
            },
            /** A round tub of soapy water (bubbles rise from it). */
            tub: function (F) {
                const a = F.foot - 0.45, r = 0.55, rim = plainM(contrast ? '#ffffff' : '#e8eef4');
                F.C(rim, a, 0, r, y0 + 0.1, y0 + 0.5, null, 20);
                F.T(rim, a, 0, y0 + 0.5, a, 0, y0 + 0.55, r + 0.04, r + 0.04, rim, 20);
                F.C(plainM(contrast ? '#ffffff' : '#bfe6ff'), a, 0, r - 0.02, y0 + 0.47, y0 + 0.49, plainM(contrast ? '#ffffff' : '#d8f2ff'), 20);
                for (const [da, dl, rr] of [[-0.22, -0.2, 0.09], [-0.15, 0.24, 0.08], [0.08, -0.3, 0.07], [0.2, 0.22, 0.08], [-0.28, 0.02, 0.06]]) F.S(plainM('#ffffff'), a + da, dl, y0 + 0.5, rr, 0.7);   // foam
                for (const [da, dl] of [[-0.3, -0.3], [-0.3, 0.3], [0.3, -0.3], [0.3, 0.3]]) F.S(plainM(contrast ? '#ffffff' : '#c8a040'), a + da, dl, y0 + 0.07, 0.08, 1);
                return { a: a, l: 0, y: y0 + 0.3, fx: 'bubbles', shadow: false };
            },
            /** A gravestone with a mound before it, flowers and a lantern. */
            tomb: function (F) {
                // (a pale stone, so it shows against any wall)
                const sm = plainM(contrast ? '#ffffff' : '#9a978c'), l0 = -0.5, a0 = F.foot - 0.34, a1 = F.foot - 0.16;
                F.B(sm, a0 - 0.08, a1 + 0.08, l0 - 0.42, l0 + 0.42, y0, y0 + 0.14);
                F.Q(sm, archPts(l0, y0 + 0.14, 0.33, 0.62), a0, a1);
                const ink = plainM('#2e2e2e');
                F.B(ink, a0 - 0.012, a0, l0 - 0.025, l0 + 0.025, y0 + 0.45, y0 + 0.95);
                F.B(ink, a0 - 0.012, a0, l0 - 0.15, l0 + 0.15, y0 + 0.75, y0 + 0.8);
                F.S(plainM('#5a4632'), F.foot - 0.78, l0, y0, 0.5, 0.35);
                for (const [da, dl, c] of [[-0.05, -0.15, '#e85a8a'], [0.08, 0.12, '#f2d040'], [-0.15, 0.05, '#ffffff']]) F.S(plainM(contrast ? '#ffffff' : c), F.foot - 0.78 + da, l0 + dl, y0 + 0.17, 0.06, 1);
                F.C(plainM('#2e2a26'), a0 - 0.1, l0 - 0.45, 0.08, y0, y0 + 0.25, plainM('#2e2a26'), 8);
                F.S(glow(contrast ? '#ffff66' : '#ffd27a'), a0 - 0.1, l0 - 0.45, y0 + 0.3, 0.06, 1.3, true);
                return { a: F.foot - 0.5, l: 0.42, y: y0 + 0.55, shadow: y0 };
            },
            /** A tall old wardrobe, its doors not quite shut. */
            wardrobe: function (F) {
                const wm = woodM(), a0 = F.foot - 0.6, a1 = F.foot - 0.02, l0 = -F.sfoot + 0.05, l1 = 0.15, hh = Math.min(2.3, H - 0.6);
                F.B(wm, a0, a1, l0, l1, y0 + 0.12, y0 + hh);
                F.B(wm, a0 - 0.05, a1, l0 - 0.03, l1 + 0.03, y0 + hh, y0 + hh + 0.12);
                for (const l of [l0 + 0.08, l1 - 0.08]) F.B(wm, a0 + 0.05, a0 + 0.12, l - 0.05, l + 0.05, y0, y0 + 0.12);     // feet
                const mid = (l0 + l1) / 2, dark = plainM('#1a120a');
                F.B(dark, a0 - 0.01, a0, mid - 0.02, mid + 0.02, y0 + 0.2, y0 + hh - 0.08);       // the gap between its doors
                for (const l of [l0 + 0.06, mid + 0.04]) for (const [y, y2] of [[0.25, 1.15], [1.3, hh - 0.12]]) F.B(wm, a0 - 0.03, a0, l, l + (mid - l0) - 0.1, y0 + y, y0 + y2);   // panels
                for (const l of [mid - 0.09, mid + 0.09]) F.S(plainM(contrast ? '#ffffff' : '#c8a040'), a0 - 0.04, l, y0 + 1.2, 0.035);
                return { a: F.foot - 0.75, l: 0.42, y: y0 + 0.2, shadow: y0 };
            },
            /** Heaps of gold, a jewelled cup on one and a crown on the other (h.puff: its little dragon hiccups smoke). */
            hoard: function (F, h) {
                const gm = mat('pirate/floor-coins', '#d8a830'), g2 = plainM(contrast ? '#ffffff' : '#e8b830'), sw = F.sfoot;
                const la = -sw + 0.45, ra = sw - 0.42;
                F.S(gm, F.foot - 0.3, la, y0, 0.55, 0.75);
                F.S(gm, F.foot - 0.25, ra, y0, 0.48, 0.7);
                F.S(gm, F.foot - 0.1, 0, y0, 0.42, 0.55);
                F.C(g2, F.foot - 0.3, la, 0.05, y0 + 0.38, y0 + 0.5, null, 8);
                F.T(g2, F.foot - 0.3, la, y0 + 0.5, F.foot - 0.3, la, y0 + 0.72, 0.06, 0.13, g2, 10);
                F.S(glow(contrast ? '#ffffff' : '#e8344a'), F.foot - 0.43, la, y0 + 0.63, 0.035, 1, true);
                F.T(g2, F.foot - 0.25, ra, y0 + 0.3, F.foot - 0.25, ra, y0 + 0.44, 0.16, 0.17, null, 12);
                for (let k = 0; k < 5; k++) { const t = k / 5 * Math.PI * 2, x = F.foot - 0.25 + Math.cos(t) * 0.15, l = ra + Math.sin(t) * 0.15; F.K(g2, x, l, y0 + 0.44, x, l, y0 + 0.56, 0.035); }
                return { a: F.foot - 0.55, l: 0, puff: !!(h && h.puff) };
            },
            /**
             * A roost: hung by its feet from the tip of a long stalactite (h.hang 'ceiling'), or from the arm of an old
             * iron candle bracket on the end wall, its candle long burnt down (bats keep away from a flame).
             */
            roost: function (F, h) {
                if (h.hang === 'ceiling') {
                    const rk = rockM(), a = F.foot - 0.3, tip = y0 + Math.min(2.55, H - 0.6);
                    F.K(rk, a, 0.05, y0 + H + 0.1, a + 0.02, 0.05, tip - 0.03, 0.3);
                    for (const [dl, len] of [[-0.6, 0.7], [0.55, 0.5], [-0.25, 0.35]]) F.K(rk, a + 0.15, dl, y0 + H + 0.1, a + 0.16, dl, y0 + H - len, 0.15);
                    return { a: a, l: 0.05, top: tip };
                }
                const iron = plainM(contrast ? '#ffffff' : '#2a2622'), wax = plainM(contrast ? '#ffffff' : '#efe4c8'), hb = y0 + Math.min(2.7, H - 0.4), l = 0.1, wa = F.wall;
                F.B(iron, wa - 0.025, wa + 0.01, l - 0.07, l + 0.07, hb - 0.16, hb + 0.1);                     // its plate on the wall
                F.T(iron, wa - 0.02, l, hb, wa - 0.5, l, hb, 0.016, 0.016, iron, 6);                           // its arm
                F.T(iron, wa - 0.02, l, hb - 0.3, wa - 0.3, l, hb - 0.012, 0.011, 0.011, null, 6);              // its brace
                F.C(iron, wa - 0.52, l, 0.065, hb - 0.012, hb + 0.018, iron, 12);                               // the drip pan
                F.C(iron, wa - 0.52, l, 0.032, hb + 0.018, hb + 0.06, iron, 10);                                // the cup
                F.C(wax, wa - 0.52, l, 0.024, hb + 0.06, hb + 0.12, wax, 10);                                   // the stub of candle
                cobweb(F, 1, y0 + Math.min(3.0, H - 0.1), 0.5);
                return { a: wa - 0.24, l: l, top: hb - 0.014 };
            },
            /** A web across the end (the picture has it), threads out to the walls, cobwebs in the corners. */
            web: function (F) {
                const wa = F.wall - 0.06, l0 = -0.25, top = y0 + Math.min(2.65, H - 0.4);
                for (const [l, y, tl, ty] of [[-0.85, top - 0.25, -F.side, top + 0.15], [0.35, top - 0.25, F.side, top + 0.25], [-0.8, top - 1.2, -F.side, top - 1.5], [0.3, top - 1.25, F.side, top - 1.7]]) F.T(silkM(), wa, l, y, F.wall, tl, ty, 0.006, 0.006, null, 4);
                cobweb(F, -1, y0 + Math.min(3.0, H - 0.1), 0.45);
                cobweb(F, 1, y0 + Math.min(3.0, H - 0.1), 0.6);
                return { a: wa, l: l0, top: top };
            },
            /** Hung on the end wall from a brass hook on two cords, a velvet rope on brass posts in front of it. */
            gallery: function (F) {
                const brass = plainM(contrast ? '#ffffff' : '#c8a040'), red = plainM(contrast ? '#ffffff' : '#a8202a'), ra = F.foot - 0.95;
                for (const sgn of [-1, 1]) {
                    const l = sgn * 0.75;
                    F.C(brass, ra, l, 0.14, y0, y0 + 0.04, brass, 12);
                    F.T(brass, ra, l, y0 + 0.04, ra, l, y0 + 0.92, 0.035, 0.03);
                    F.S(brass, ra, l, y0 + 0.96, 0.06, 1);
                }
                let prev = null;
                for (let i = 0; i <= 6; i++) { const t = i / 6, l = -0.75 + 1.5 * t, y = y0 + 0.9 - Math.sin(t * Math.PI) * 0.16; if (prev) F.T(red, ra, prev[0], prev[1], ra, l, y, 0.03); prev = [l, y]; }
                const top = y0 + Math.min(2.55, H - 0.6), wa = F.wall - 0.03, hy = top + 0.28, cord = plainM(contrast ? '#ffffff' : '#7a5a2a');
                F.S(brass, wa + 0.012, 0, hy, 0.035, 1);
                for (const sgn of [-1, 1]) F.T(cord, wa + 0.012, 0, hy - 0.02, wa + 0.012, sgn * 0.32, top - 0.04, 0.007, 0.007, null, 4);
                return { a: wa, l: 0, top: top, hop: 0.03 };
            },
            /** A stone plinth to sit on. */
            plinth: function (F) {
                const sm = stoneM(), a = F.foot - 0.45, w = 0.5, hh = 0.85;
                F.B(sm, a - 0.48, a + 0.42, -w - 0.08, w + 0.08, y0, y0 + 0.14);
                F.B(sm, a - 0.4, a + 0.34, -w, w, y0 + 0.14, y0 + hh - 0.12);
                F.B(sm, a - 0.46, a + 0.4, -w - 0.06, w + 0.06, y0 + hh - 0.12, y0 + hh);
                return { a: a, l: 0, y: y0 + hh };
            },
            /** A little stage: curtains, a backdrop with stars (or a dance floor that lights up, a mirror ball). */
            stage: function (F, h) {
                const sw = F.sfoot, sa = F.foot - 0.7, top = y0 + 0.35, red = plainM(contrast ? '#ffffff' : '#a8202a');
                F.B(woodM(), sa, F.foot, -sw, sw, y0, top);
                F.B(red, sa - 0.03, sa, -sw, sw, y0 + 0.04, top - 0.03);
                if (h.disco) {
                    const C = ['#ff4fa0', '#4fd8ff', '#ffd84a', '#7aff6a', '#b07aff'];
                    for (let i = 0; i < 5; i++) for (let k = 0; k < 2; k++) F.B(glow(contrast ? '#ffffff' : C[(i + k * 2) % 5]), sa + 0.05 + k * 0.32, sa + 0.33 + k * 0.32, -sw + 0.05 + i * (2 * sw - 0.1) / 5, -sw + (i + 1) * (2 * sw - 0.1) / 5, top, top + 0.012, { flat: true });
                }
                const vy = y0 + Math.min(2.75, H - 0.45), wa = F.wall;
                F.B(plainM(contrast ? '#000000' : (h.disco ? '#1a1430' : '#2a2050')), wa - 0.05, wa, -sw + 0.3, sw - 0.3, top, vy);
                for (const [l, y] of [[-0.5, 1.4], [0.1, 1.9], [0.55, 1.2], [-0.15, 1.05], [0.4, 2.2], [-0.6, 2.15]]) F.B(glow(contrast ? '#ffffff' : '#ffe88a'), wa - 0.06, wa - 0.05, l - 0.04, l + 0.04, y0 + y - 0.04, y0 + y + 0.04, { flat: true });
                for (const sgn of [-1, 1]) for (let i = 0; i < 5; i++) {
                    const l = sgn * (sw - 0.05 - i * 0.09), da = i % 2 ? 0.07 : 0;
                    F.B(red, wa - 0.3 + da, wa - 0.12 + da, Math.min(l, l - sgn * 0.1), Math.max(l, l - sgn * 0.1), top, vy);
                }
                F.B(red, wa - 0.36, wa - 0.02, -sw, sw, vy - 0.32, vy);
                F.B(plainM(contrast ? '#ffffff' : '#e8b830'), wa - 0.37, wa - 0.35, -sw, sw, vy - 0.36, vy - 0.32);
                if (h.disco) F.S(plainM('#c8ccd4'), wa - 0.7, 0, vy - 0.5, 0.16, 1);
                return { a: F.foot - 0.36, l: 0, y: top };
            },
            /** A desk with books and a green lamp; whoever works here stands behind it. */
            desk: function (F) {
                const wm = woodM(), da = F.foot - 0.78, dd = 0.42, w = 0.78, ty = y0 + 0.78;
                F.B(wm, da - dd / 2, da + dd / 2, -w, w, ty - 0.06, ty);
                F.B(wm, da - dd / 2 + 0.03, da - dd / 2 + 0.07, -w + 0.12, w - 0.12, y0 + 0.05, ty - 0.06);      // (between its legs: out to their sides, their faces were one)
                for (const sl of [-1, 1]) F.B(wm, da - dd / 2 + 0.03, da + dd / 2 - 0.03, sl * (w - 0.08) - 0.04, sl * (w - 0.08) + 0.04, y0, ty - 0.06);
                const COLS = ['#7a2a22', '#2a4a6a', '#2f5a34', '#8a6a2a', '#5a2a5a'];
                let y = ty;
                for (let i = 0; i < 4; i++) { const bh = 0.05 + (i % 2) * 0.02; F.B(plainM(contrast ? '#ffffff' : COLS[i]), da - 0.12 + (i % 2) * 0.02, da + 0.1, -0.62, -0.32 - (i % 3) * 0.03, y, y + bh); y += bh; }
                F.B(plainM('#f0e6cc'), da - 0.14, da + 0.08, -0.15, 0.15, ty, ty + 0.03);                        // an open book
                F.C(plainM(contrast ? '#ffffff' : '#c8a040'), da + 0.05, 0.52, 0.08, ty, ty + 0.03, null, 10);
                F.T(plainM(contrast ? '#ffffff' : '#c8a040'), da + 0.05, 0.52, ty + 0.03, da + 0.05, 0.52, ty + 0.36, 0.015);
                F.T(plainM(contrast ? '#ffffff' : '#2f7a4a'), da + 0.02, 0.52, ty + 0.42, da + 0.02, 0.52, ty + 0.3, 0.03, 0.15, null, 12);
                F.S(glow(contrast ? '#ffff66' : '#fff0c0'), da + 0.02, 0.52, ty + 0.3, 0.05, 1, true);
                return { a: F.foot - 0.32, l: 0 };
            },
            /** A charging post with a cable, a pad to stand on. */
            charger: function (F) {
                const sm = plainM(contrast ? '#ffffff' : '#c8ccd4'), dark = plainM('#2c333d'), l0 = -0.64, a = F.foot - 0.22;
                F.B(sm, a - 0.2, F.foot + 0.02, l0 - 0.28, l0 + 0.28, y0, y0 + 1.45);
                F.B(dark, a - 0.205, a - 0.2, l0 - 0.2, l0 + 0.2, y0 + 0.85, y0 + 1.3);
                for (const [y, w] of [[0.95, 0.32], [1.08, 0.22], [1.21, 0.12]]) F.B(glow(contrast ? '#ffff66' : '#6aff9a'), a - 0.21, a - 0.205, l0 - 0.16, l0 - 0.16 + w, y0 + y, y0 + y + 0.07, { flat: true });
                F.S(glow(contrast ? '#ffff66' : '#ffd84a'), a - 0.05, l0, y0 + 1.5, 0.07, 1, true);
                F.T(dark, a - 0.2, l0 + 0.2, y0 + 0.5, F.foot - 0.5, 0.0, y0 + 0.62, 0.025);
                F.B(plainM(contrast ? '#ffffff' : '#ffd84a'), F.foot - 0.75, F.foot - 0.05, -0.4, 0.75, y0, y0 + 0.012);     // (under the shadow, 2 cm up)
                return { a: F.foot - 0.42, l: 0.24 };
            },
            /** A map board on two posts (paths and places, no words): whoever is lost stands by it. */
            kiosk: function (F) {
                const pm = plainM(contrast ? '#ffffff' : '#5d6775'), l0 = -0.5, a = F.foot - 0.3;
                for (const dl of [-0.48, 0.48]) F.B(pm, a - 0.04, a + 0.04, l0 + dl - 0.04, l0 + dl + 0.04, y0, y0 + 1.85);
                F.B(pm, a - 0.06, a + 0.03, l0 - 0.55, l0 + 0.55, y0 + 0.95, y0 + 1.8);         // (the posts a centimetre proud of its back: flush, the two backs showed through each other)
                const fa = a - 0.07;
                F.B(glow(contrast ? '#000000' : '#d8eef0'), fa, a - 0.06, l0 - 0.48, l0 + 0.48, y0 + 1.0, y0 + 1.75, { flat: true });
                const ink = glow(contrast ? '#ffffff' : '#4a8ad8');
                for (const [la, lb, y] of [[-0.4, 0.3, 1.2], [-0.1, 0.4, 1.5], [-0.42, 0.0, 1.62]]) F.B(ink, fa - 0.004, fa, l0 + la, l0 + lb, y0 + y - 0.015, y0 + y + 0.015, { flat: true });
                for (const [l, ya, yb] of [[-0.1, 1.2, 1.62], [0.3, 1.2, 1.5]]) F.B(ink, fa - 0.004, fa, l0 + l - 0.015, l0 + l + 0.015, y0 + ya, y0 + yb, { flat: true });
                F.S(glow(contrast ? '#ffffff' : '#e8344a'), fa - 0.02, l0 + 0.3, y0 + 1.5, 0.035, 1, true);
                return { a: F.foot - 0.45, l: 0.42 };
            },
            /** A timbered mine shaft into the rock, rocks by it, a lamp hung in it. */
            shaft: function (F) {
                const wm = woodM(), l0 = -0.3, w = 0.62, hh = Math.min(2.1, H - 0.8), f = F.foot - 0.02;
                F.Q(glow('#0c0a08'), [[l0 - w, y0], [l0 + w, y0], [l0 + w, y0 + hh], [l0 - w, y0 + hh]], f - 0.01, f, true);
                for (const sl of [-1, 1]) F.B(wm, f - 0.16, F.back + 0.02, l0 + sl * w - 0.09, l0 + sl * w + 0.09, y0, y0 + hh + 0.2);
                F.B(wm, f - 0.2, F.back + 0.02, l0 - w - 0.2, l0 + w + 0.2, y0 + hh, y0 + hh + 0.2);
                F.T(plainM('#2e2a26'), f - 0.3, l0, y0 + hh, f - 0.3, l0, y0 + hh - 0.25, 0.01);
                F.S(glow(contrast ? '#ffff66' : '#ffd27a'), f - 0.3, l0, y0 + hh - 0.32, 0.08, 1.3, true);
                const rk = rockM();
                F.S(rk, F.foot - 0.25, F.sfoot - 0.28, y0 + 0.15, 0.3, 0.8);
                F.S(rk, F.foot - 0.55, F.sfoot - 0.2, y0 + 0.1, 0.18, 0.8);
                return { a: F.foot - 0.4, l: 0.45 };
            },
            /** A projector pad on the floor, its console beside it. */
            pad: function (F) {
                const a = F.foot - 0.45, mm = plainM(contrast ? '#ffffff' : '#7a8696'), hg = glow(contrast ? '#ffff66' : '#7fe8ff');
                F.C(mm, a, 0, 0.62, y0, y0 + 0.12, mm, 24);
                F.T(hg, a, 0, y0 + 0.118, a, 0, y0 + 0.135, 0.5, 0.5, hg, 24);     // (its foot just inside the pad)
                const l0 = -F.sfoot + 0.3;
                F.B(plainM('#5d6775'), F.foot - 0.35, F.foot - 0.05, l0 - 0.22, l0 + 0.22, y0, y0 + 0.95);
                F.B(hg, F.foot - 0.36, F.foot - 0.35, l0 - 0.16, l0 + 0.16, y0 + 0.6, y0 + 0.85, { flat: true });
                return { a: a, l: 0, y: y0 + 0.13, shadow: false };
            },
            /** A shelf with a few things left on it and the rest knocked off onto the floor. */
            shelf: function (F) {
                const sm = hedge ? woodM() : plainM(contrast ? '#ffffff' : '#c8ccd4'), a0 = F.foot - 0.34, a1 = F.foot - 0.02, l0 = 0.0, l1 = F.sfoot - 0.05;
                for (const l of [l0, l1 - 0.05]) F.B(sm, a0, a1, l, l + 0.05, y0, y0 + 1.9);
                // (the shelves between the uprights, not through them)
                for (const y of [0.05, 0.65, 1.25, 1.85]) F.B(sm, a0, a1, l0 + 0.05, l1 - 0.05, y0 + y, y0 + y + 0.04);
                const C = ['#e85a5a', '#4a8ad8', '#f2d040', '#7ac85a'];
                F.B(plainM(contrast ? '#ffffff' : C[0]), a0 + 0.06, a1 - 0.06, l0 + 0.15, l0 + 0.35, y0 + 1.29, y0 + 1.5);
                F.C(plainM(contrast ? '#ffffff' : C[1]), (a0 + a1) / 2, l1 - 0.3, 0.07, y0 + 1.89, y0 + 2.04, plainM('#ffffff'), 10);
                F.C(plainM('#a05a3a'), (a0 + a1) / 2, l0 + 0.5, 0.1, y0 + 0.69, y0 + 0.86, plainM('#4a3424'), 10);
                F.S(plainM(contrast ? '#ffffff' : '#4f8f3a'), (a0 + a1) / 2, l0 + 0.5, y0 + 0.95, 0.12, 1);
                // knocked off: a box on its side, a cup, a spilt plant
                F.B(plainM(contrast ? '#ffffff' : C[2]), a0 - 0.35, a0 - 0.12, l0 + 0.2, l0 + 0.42, y0, y0 + 0.16);
                F.T(plainM(contrast ? '#ffffff' : C[3]), a0 - 0.3, l1 - 0.4, y0 + 0.07, a0 - 0.18, l1 - 0.25, y0 + 0.07, 0.07, 0.07, plainM('#ffffff'), 10);
                F.S(plainM('#4a3424'), a0 - 0.2, l1 - 0.12, y0 + 0.02, 0.16, 0.3);
                return { a: F.foot - 0.55, l: -0.45, y: y0 + 0.55, shadow: y0 };
            }
        };
        for (const s of spots.ends) {
            const e = s.end, h = e.kind === 'deadend' ? homeOf(e.gag) : null;
            if (!h || !HOMES[h.set]) continue;
            const F = frameOf(e), at = asMain(() => HOMES[h.set](F, h)) || {};
            const p = F.P(at.a == null ? 0.9 : at.a, at.l || 0);
            s.x = p[0]; s.z = p[1];
            if (at.y != null) s.y = at.y;
            if (at.top != null) s.top = at.top;
            if (at.fx) s.fx = at.fx;
            if (at.puff) s.puff = true;         // (the little dragon's hiccups: a puff of smoke now and then, world.js)
            // hung on the end wall (a web, a bat's bracket, the talking portrait): flat against it, never turned into it
            if (h.set === 'web' || h.set === 'gallery' || (h.set === 'roost' && h.hang !== 'ceiling')) s.face = Math.atan2(-DX[e.dir], -DY[e.dir]);
            if (at.top != null) s.hopH = at.hop != null ? at.hop : 0.1;
            if (at.shadow !== undefined) s.shadow = at.shadow; else if (at.top != null) s.shadow = false;
            s.home = h.name; s.set = h.set;
            const c = F.P(0.6, 0);
            taken.push([c[0], c[1], 1.1]);
            homes.push({ set: h.set, name: h.name, end: e, spot: { x: s.x, z: s.z }, parts: F.parts });
        }

        // Travel scenes made in 3D, and at the harbour the fronts landmarks stand by: in the square's wall beside the
        // landmark's corner (a shed's wall: groundOf put one there), from just past the landmark along it.
        for (const b of builds) {
            const sp = spots.sights.find(q => q.sight === b.s), r = asMain(() => BUILDS[b.build](b.s, sp));
            if (r && r.hull && sp) sp.hull = r.hull;
            if (r && r.load && sp) { sp.load = r.load; sp.height = r.height; }
        }
        // What each repainted single-subject picture needs round it (SUPPORTS: the hearth and stovepipe, the work
        // stand, the rails, the tree). In high contrast too (there the picture shows, not its name), in white.
        for (const sp of spots.sights) {
            const sg = th.sights && th.sights[sp.sight.id];
            if (!sp.built && sg && sg.support && SUPPORTS[sg.support]) asMain(() => SUPPORTS[sg.support](sp.sight, sp, sg));
        }
        spots.movers = movers;          // (what moves whole: js/render/world.js turns them every frame)
        const sets = [];                // { set, fork, face } (tests: built in a shed's wall)
        for (const S of setFrames) {
            if (!SETS[S.set]) continue;
            S.B = (m, u0, u1, v0, v1, ya, yb) => { const p = S.W(u0, v0, 0), q = S.W(u1, v1, 0); box(m, Math.min(p[0], q[0]), ya, Math.min(p[2], q[2]), Math.max(p[0], q[0]), yb, Math.max(p[2], q[2]), 1, S.ck); };
            S.S = (m, u, v, y, r, sy, flat) => { const p = S.W(u, v, 0); sphere(m, p[0], y, p[2], r, S.ck, 1, sy, flat); };
            S.T = (m, u0, v0, ya, u1, v1, yb, rb, rt) => tube(m, S.W(u0, v0, ya), S.W(u1, v1, yb), rb, rt == null ? rb : rt, 8, S.ck);
            SETS[S.set](S);
            for (const u of [1.7, 2.4, 3.1]) { const p = S.W(u, 0.45, 0); taken.push([p[0], p[2], 0.6]); }
            const mid = S.W(2.4, 0, 0);
            sets.push({ set: S.set, fork: S.fork, face: S.face, cell: S.ck, mid: [mid[0], mid[2]] });
        }

        // --- what landmarks stand on, hang from or are built of (spots.landmarks, above) ----------------------------
        // Every object makes sense where it is: squeaking bats hang from the ceiling, not sit on the ground, and the stew
        // pot in the ship's hold is in a ventilated galley hearth, not a fire hazard. Each is built where it is (B: { kind, P, sp, j, ck, lm, id, hd, sd, st,
        // face, at; and what LM_PLACE worked out: hang, hold, tree, post ... }).
        const mounts = [];               // { fork, landmark, mount, kind, stand, hang, hold, parts } (tests)
        /** A box turned any way: centre o, half-axes ex, ey, ez (each [x, y, z]). */
        function obox(m, o, ex, ey, ez, ck) {
            const C = (a, b, c) => [o[0] + ex[0] * a + ey[0] * b + ez[0] * c, o[1] + ex[1] * a + ey[1] * b + ez[1] * c, o[2] + ex[2] * a + ey[2] * b + ez[2] * c];
            const ua = Math.abs(ex[0]) >= Math.abs(ex[2]) ? 'x' : 'z';
            piece(m, [C(1, -1, -1), C(1, 1, -1), C(1, 1, 1), C(1, -1, 1)], ck, 1, ua, [o[0], o[2]]);
            piece(m, [C(-1, -1, -1), C(-1, 1, -1), C(-1, 1, 1), C(-1, -1, 1)], ck, 1, ua, [o[0], o[2]]);
            piece(m, [C(-1, 1, -1), C(1, 1, -1), C(1, 1, 1), C(-1, 1, 1)], ck, 1, ua, [o[0], o[2]]);
            piece(m, [C(-1, -1, -1), C(1, -1, -1), C(1, -1, 1), C(-1, -1, 1)], ck, 1, ua, [o[0], o[2]]);
            piece(m, [C(-1, -1, 1), C(1, -1, 1), C(1, 1, 1), C(-1, 1, 1)], ck, 1, ua, [o[0], o[2]]);
            piece(m, [C(-1, -1, -1), C(1, -1, -1), C(1, 1, -1), C(-1, 1, -1)], ck, 1, ua, [o[0], o[2]]);
        }
        /** A joist across the fork's square through (x, z), square to the way in, under the ceiling; returns its foot. */
        function joistAt(B, x, z) {
            const c = cells.get(B.ck), X0 = B.j.x * CELL, Z0 = B.j.y * CELL, w = kit.beams.w / 2, yb = y0 + H - joistH, bm = mat(kit.beams.mat, PLAIN.trim);
            if (DX[B.j.heading] === 0) box(bm, X0 + c.c - 0.02, yb, z - w, X0 + CELL - c.c + 0.02, y0 + H, z + w, kit.beams.tile || 1, B.ck, { bottom: true });
            else box(bm, x - w, yb, Z0 + c.c - 0.02, x + w, y0 + H, Z0 + CELL - c.c + 0.02, kit.beams.tile || 1, B.ck, { bottom: true });
            return yb;
        }
        /** A ledge of the rock roof over (x, z), running along `sd` (`len` metres), for something to hang from. */
        function rockLedge(B, x, z, sd, len) {
            const rk = rockM();
            for (const t of [-len / 2, 0, len / 2]) {
                const qx = x + DX[sd] * t * 0.8, qz = z + DY[sd] * t * 0.8, qy = roofAt(qx, qz);
                sphere(rk, qx, qy + 0.04, qz, t ? 0.28 : 0.36, B.ck, 1.5, 0.5);
            }
        }
        /**
         * A part that moves (a hamster's wheel, a radar dish, a crate on its rope): drawn like the rest, through its own
         * copies of the materials (Pt.m(mat)), its meshes on a pivot at (px, py, pz); Pt.done() puts it in the scene, or
         * in another part's group `on` (a chime's shell swinging on its cord as the whole of the chimes sways).
         */
        function part(px, py, pz, on) {
            const g = new THREE.Group(), own = new Map();
            g.position.set(px, py, pz);
            g.userData.at = [px, py, pz];
            return {
                group: g,
                m: M => { let q = own.get(M); if (!q) own.set(M, (q = { m: M.m, b: new VBatch() })); return q; },
                done: () => {
                    for (const q of own.values()) { const mesh = q.b.mesh(THREE, q.m); if (mesh) { mesh.geometry.translate(-px, -py, -pz); g.add(mesh); } }
                    if (on) { const a = on.userData.at; g.position.set(px - a[0], py - a[1], pz - a[2]); on.add(g); } else root.add(g);
                    return g;
                }
            };
        }
        /** A flat disc at height y (water, a lily pad, straw), its texture by world position every `tile` metres. */
        function disc(m, x, z, y, r, ck, tile, segs, bright) {
            const n = segs || 18, T = tile || 1, col = (px, pz) => (bright && !contrast ? [bright, bright, bright] : litOr(px, y, pz, 0, 1, 0, ck, 1));
            const ctr = m.b.vert(x, y, z, x / T, z / T, col(x, z)), rim = [];
            for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; rim.push(m.b.vert(px, y, pz, px / T, pz / T, col(px, pz))); }
            for (let i = 0; i < n; i++) m.b.tri(ctr, rim[i + 1], rim[i]);
        }
        /** A material drawn from both sides (inside a hood, a bowl). */
        const bothM = c => { const M = mat(null, c, 'both'); M.m.side = THREE.DoubleSide; return M; };
        /** A wooden barrel (open: water in it a little below its rim). */
        function barrelAt(x, z, ck, h, r, open) {
            const wood = mat(kit.barrel || null, contrast ? '#ffffff' : '#7a5232');
            tube(wood, [x, y0, z], [x, y0 + h / 2, z], r * 0.88, r, 14, ck);
            tube(wood, [x, y0 + h / 2, z], [x, y0 + h, z], r, r * 0.88, 14, ck);
            for (const f of [0.1, 0.5, 0.9]) { const rr = (f === 0.5 ? r : r * 0.9) + 0.008; tube(ironM, [x, y0 + h * f - 0.022, z], [x, y0 + h * f + 0.022, z], rr, rr, 14, ck); }
            if (open) {
                tube(wood, [x, y0 + h, z], [x, y0 + h - 0.08, z], r * 0.88 - 0.005, r * 0.86, 14, ck);       // (its inside, down to the water)
                disc(mat(contrast ? null : tid + '/floor-puddles', contrast ? '#2a2a2a' : '#3f6f86'), x, z, y0 + h - 0.08, r * 0.86, ck, 0.8, 14);
            } else disc(kit.barrelTop ? mat(kit.barrelTop, '#8a6a40') : wood, x, z, y0 + h, r * 0.88, ck, 0.5, 14);
        }
        /** A wooden bucket with water in it, the floor wet round it (`wet`: its colour; a leak's, a seep's). */
        function bucketAt(x, z, ck, wet) {
            const wood = mat(kit.barrel || null, contrast ? '#ffffff' : '#7a5232'), water = plainM(contrast ? '#ffffff' : '#3f6f86'), pts = [];
            for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, r = 0.5 + 0.08 * Math.sin(i * 2.3); pts.push([x + Math.cos(a) * r + 0.06, y0 + 0.006, z + Math.sin(a) * r * 0.85]); }
            // (in a fan from its middle: its edge goes in and out, and fanned from a point on it the triangles folded over)
            piece(plainM(contrast ? '#2a2a2a' : wet || '#3a2a1c'), [[x + 0.06, y0 + 0.006, z]].concat(pts, [pts[0]]), ck, 0, null, null);
            tube(wood, [x, y0, z], [x, y0 + 0.38, z], 0.2, 0.24, 14, ck);
            tube(wood, [x, y0 + 0.38, z], [x, y0 + 0.3, z], 0.235, 0.226, 14, ck);          // (its inside, down to the water)
            for (const y of [0.06, 0.3]) tube(ironM, [x, y0 + y, z], [x, y0 + y + 0.035, z], 0.21 + y * 0.105, 0.21 + (y + 0.035) * 0.105, 14, ck);
            cyl(water, x, z, 0.228, y0 + 0.295, y0 + 0.3, 14, 1, ck, water);
        }
        /** A little pool in a ring of rocks (`bright`: its water glows). */
        function poolAt(x, z, r, ck, texId, col, bright) {
            disc(plainM(contrast ? '#000000' : '#1e2420'), x, z, y0 + 0.008, r + 0.1, ck, 1, 22);
            disc(mat(contrast ? null : texId, contrast ? '#2a2a2a' : col), x, z, y0 + 0.018, r, ck, 1.2, 22, bright);
            const rk = rockM();
            for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.3; sphere(rk, x + Math.cos(a) * (r + 0.05), y0 + 0.02, z + Math.sin(a) * (r + 0.05), 0.08 + ((i * 7) % 3) * 0.025, ck, 1, 0.6); }
        }
        /** An iron chain from a to b, its links turned alternately (each about `l` long). */
        function chainRun(a, b, ck, l) {
            const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]) || 1, n = Math.max(1, Math.round(L / (l || 0.1)));
            const A = d.map(v => v / L), ref = Math.abs(A[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
            let U = [A[1] * ref[2] - A[2] * ref[1], A[2] * ref[0] - A[0] * ref[2], A[0] * ref[1] - A[1] * ref[0]];
            const ul = Math.hypot(U[0], U[1], U[2]); U = U.map(v => v / ul);
            const V = [A[1] * U[2] - A[2] * U[1], A[2] * U[0] - A[0] * U[2], A[0] * U[1] - A[1] * U[0]];
            const k = (v, s) => v.map(c => c * s), step = L / n, hl = step * 0.62, hw = 0.026, th = 0.008;
            for (let i = 0; i < n; i++) {
                const t = (i + 0.5) * step, o = [a[0] + A[0] * t, a[1] + A[1] * t, a[2] + A[2] * t], S = i % 2 ? U : V, N = i % 2 ? V : U;
                for (const s of [-1, 1]) {
                    obox(ironM, [o[0] + S[0] * hw * s, o[1] + S[1] * hw * s, o[2] + S[2] * hw * s], k(A, hl), k(S, th), k(N, th), ck);
                    obox(ironM, [o[0] + A[0] * hl * s, o[1] + A[1] * hl * s, o[2] + A[2] * hl * s], k(S, hw), k(A, th), k(N, th), ck);
                }
            }
        }
        /** A light that blinks (its own material): the radar's warning light. */
        function blinker(x, y, z, r, color, period) {
            const M = new THREE.MeshBasicMaterial({ color: contrast ? '#ffffff' : color }), mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), M);
            mesh.position.set(x, y, z);
            root.add(mesh);
            const on = new THREE.Color(contrast ? '#ffffff' : color), off = on.clone().multiplyScalar(0.22);
            lmParts.push({ tick: t => M.color.copy((t % period) < period * 0.35 ? on : off) });
            return mesh;
        }
        /** Falling water: a sheet of the place's water from a to b (metres) at top down to bot, running (its own texture). */
        function flowSheet(a, b, top, bot, texId) {
            const t0 = !contrast && texId ? api.tex(texId) : null, t = t0 ? t0.clone() : null;
            if (t) { t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.5, Math.max(1, (top - bot) / 0.7)); }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute([a[0], bot, a[1], b[0], bot, b[1], b[0], top, b[1], a[0], top, a[1]], 3));
            g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
            g.setIndex([0, 1, 2, 0, 2, 3]);
            const M = new THREE.MeshBasicMaterial(t ? { map: t, color: '#dff6ff', transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false } : { color: contrast ? '#ffffff' : '#9fd8ff', side: THREE.DoubleSide });
            const mesh = new THREE.Mesh(g, M);
            root.add(mesh);
            if (t) lmParts.push({ tick: (tt, dt, calm) => { t.offset.y = tt * (calm ? 0.45 : 1.1); } });
            return mesh;
        }
        /**
         * Where a thing built at its wall stands: q (on the wall's face, metres), O out from the wall, R along it; or, its
         * wall low after all, the same deep in its corner facing the square's middle.
         */
        function wallFrame(B) {
            const P = B.P;
            if (P && P.at) { const q = P.at(P.u, rough, 0); return { q: [q[0], q[2]], O: [-DX[P.ws], -DY[P.ws]], R: [-DY[P.ws], DX[P.ws]], wall: true }; }
            const q = B.at(lmPocket - 0.2, lmPocket - 0.2), o = [-(DX[B.hd] + DX[B.sd]) / Math.SQRT2, -(DY[B.hd] + DY[B.sd]) / Math.SQRT2];
            return { q: q, O: o, R: [-o[1], o[0]], wall: false };
        }
        /** A tree deep in a corner (B.tree: its trunk T, a limb at y from A across to C under the spot), its crown above. */
        function treeFor(B) {
            const t = B.tree, ck = B.ck, L = kit.land || {};
            const bark = plainM(contrast ? '#ffffff' : L.bark || (tid === 'space' ? '#6b5a7a' : '#6a4a2e'));
            const leafT = L.crown || L.bush || (hedge ? kit.wall.mat : null), leaf = mat(contrast ? null : leafT, contrast ? '#ffffff' : L.leaf || '#3c7a32');
            // (outdoors its crown is well over the wall tops; indoors it stays under the ceiling)
            const [tx, tz] = t.T, y = t.y, top = look.outdoor ? y0 + Math.max(y - y0 + 0.75, H + 0.7) : Math.max(y + 0.35, y0 + H - 0.6), [ax, az] = t.A, [cx, cz] = t.C;
            tube(bark, [tx, y0 - 0.05, tz], [tx, y0 + 0.32, tz], 0.27, 0.16, 10, ck);
            tube(bark, [tx, y0 + 0.32, tz], [tx + 0.03, top, tz - 0.02], 0.16, 0.09, 10, ck, bark);
            // (its roots spread toward the square, never into the walls behind it)
            const inA = Math.atan2((az + cz) / 2 - tz, (ax + cx) / 2 - tx);
            for (const [a, l] of [[inA, 0.38], [inA - 0.75, 0.32], [inA + 0.75, 0.34]]) tube(bark, [tx, y0 + 0.08, tz], [tx + Math.cos(a) * l, y0 - 0.02, tz + Math.sin(a) * l], 0.09, 0.03, 6, ck);
            // the limb: up out of the trunk to the spot's side, then across in front of you (the bird sits on it, or
            // the hive and the monkeys hang from it)
            tube(bark, [tx, y - 0.4, tz], [ax, y - 0.02, az], 0.085, 0.06, 8, ck);
            sphere(bark, ax, y - 0.02, az, 0.064, ck, 1, 1);
            const ex = cx + (cx - ax) * 0.18, ez = cz + (cz - az) * 0.18;
            tube(bark, [ax, y - 0.02, az], [ex, y + 0.05, ez], 0.06, 0.03, 8, ck, bark);
            for (const [f, dy] of [[0.82, 0.16], [1.0, -0.1]]) {
                const px = ax + (ex - ax) * f, pz = az + (ez - az) * f;
                tube(bark, [px, y + 0.02, pz], [px + (cx - ax) * 0.15, y + dy + 0.06, pz + (cz - az) * 0.15], 0.022, 0.012, 5, ck);
            }
            // leaves at the limb's end, and the crown, high over the trunk above the walls
            for (const [f, dy, r] of [[1.08, 0.12, 0.2], [1.2, -0.04, 0.16], [0.98, 0.28, 0.15]]) sphere(leaf, ax + (ex - ax) * f, y + dy, az + (ez - az) * f, r, ck, 1.5, 0.8);
            const out = [tx - (ax + cx) / 2, tz - (az + cz) / 2], ol = Math.hypot(out[0], out[1]) || 1, ox = out[0] / ol, oz = out[1] / ol;
            for (const [dx, dy, dz, r] of [[0, 0, 0, 0.7], [0.45, -0.18, 0.2, 0.5], [-0.3, -0.1, 0.45, 0.52], [0.25, 0.32, -0.25, 0.48], [-0.35, -0.25, -0.3, 0.45]]) {
                sphere(leaf, tx + ox * 0.15 + dx, top + dy, tz + oz * 0.15 + dz, r, ck, 1.5, 0.82);
            }
            for (const [dx, dz] of [[ox * -0.2 - oz * 0.35, oz * -0.2 + ox * 0.35], [ox * -0.2 + oz * 0.35, oz * -0.2 - ox * 0.35]]) tube(bark, [tx, top - 0.55, tz], [tx + dx, top - 0.1, tz + dz], 0.05, 0.025, 6, ck);
            return [[tx, tz, 0.27]];
        }
        /** Bees flying round their hive (small, each its own part). */
        function beesAbout(B) {
            if (contrast) return;
            // (they fly a little out in front of it, never further than the corner's room toward its walls)
            const by = B.bees[1], mid = B.at(lmOff - 0.12, lmOff - 0.12), bx = mid[0], bz = mid[1], room = Math.max(0.25, lmPocket - lmOff + 0.07);
            const body = plainM('#f0c030'), dark = plainM('#2a2218'), wing = plainM('#eef4fa');
            for (let i = 0; i < 7; i++) {
                const Pt = part(bx, by, bz);
                sphere(Pt.m(body), bx, by, bz, 0.024, B.ck, 1, 0.75);
                sphere(Pt.m(dark), bx + 0.018, by, bz, 0.016, B.ck, 1, 0.8);
                for (const s of [-1, 1]) piece(Pt.m(wing), [[bx - 0.01, by + 0.012, bz], [bx + 0.012, by + 0.012, bz], [bx + 0.006, by + 0.03, bz + s * 0.03], [bx - 0.016, by + 0.03, bz + s * 0.026]], B.ck, 0, null, null);
                const g = Pt.done(), ph = i * 0.9, rr = Math.min(room, 0.3 + (i % 3) * 0.08), w = 1.3 + (i % 4) * 0.32, dir = i % 2 ? 1 : -1;
                lmParts.push({ tick: (t, dt, calm) => {
                    const a = dir * t * w * (calm ? 0.35 : 1) + ph;
                    g.position.set(bx + Math.cos(a) * rr, by + Math.sin(a * 1.7 + i) * 0.2, bz + Math.sin(a) * rr * 0.85);
                    g.rotation.y = -a - dir * Math.PI / 2;
                } });
            }
        }
        const LM_BUILDS = {
            /** A little table: metal in space (the hamster's wheel on it), else wooden (the music box on it). */
            table: B => {
                const wood = tid !== 'space', x = B.sp.x, z = B.sp.z, ty = y0 + 0.77;
                const top = wood ? woodM() : plainM(contrast ? '#ffffff' : '#9aa4b2'), leg = wood ? woodM() : plainM(contrast ? '#ffffff' : '#4a5260');
                box(top, x - 0.34, ty - 0.05, z - 0.34, x + 0.34, ty, z + 0.34, 1, B.ck, { bottom: true });
                for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(leg, x + sx * 0.28 - 0.025, y0, z + sz * 0.28 - 0.025, x + sx * 0.28 + 0.025, ty - 0.05, z + sz * 0.28 + 0.025, 1, B.ck);
                box(leg, x - 0.3, y0 + 0.2, z - 0.3, x + 0.3, y0 + 0.23, z + 0.3, 1, B.ck);
                return [[x, z, 0.34]];
            },
            /** A trunk for a bird to sit on top of (its branch is in its picture): roots, a stub or two, moss. */
            trunk: B => {
                const bark = plainM(contrast ? '#ffffff' : tid === 'space' ? '#6b5a7a' : '#6a4a2e'), x = B.sp.x, z = B.sp.z, top = y0 + B.lm.perch;
                tube(bark, [x, y0, z], [x + 0.02, top, z - 0.015], 0.15, 0.1, 10, B.ck, bark);
                tube(bark, [x, y0, z], [x, y0 + 0.22, z], 0.25, 0.15, 10, B.ck);
                for (const [a, f, l] of [[0.7, 0.5, 0.32], [3.6, 0.74, 0.26]]) {
                    const ty = y0 + B.lm.perch * f;
                    tube(bark, [x, ty, z], [x + Math.cos(a) * l, ty + l * 0.55, z + Math.sin(a) * l], 0.05, 0.022, 6, B.ck);
                }
                sphere(plainM(contrast ? '#ffffff' : tid === 'space' ? '#8a6aa8' : '#4f7a2e'), x + 0.02, top - 0.01, z - 0.015, 0.12, B.ck, 1, 0.45);
            },
            /** What a hung picture hangs from: a joist across the square, a ledge of the rock roof, or an iron hook. */
            anchor: B => {
                const x = B.sp.x, z = B.sp.z;
                if (ceilRough) return rockLedge(B, x, z, B.sd, 1.2);
                if (kit.beams) return joistAt(B, x, z);
                box(ironM, x - 0.2, y0 + H - 0.05, z - 0.06, x + 0.2, y0 + H, z + 0.06, 1, B.ck, { bottom: true });
            },
            /** A stalactite from the roof over the landmark's pool, dripping into it, and two small ones by it. */
            stalactite: B => {
                const rk = rockM(), x = B.sp.x, z = B.sp.z, y = roofAt(x, z), sd = B.sd;
                cone(rk, [x, y + 0.05, z], [x + 0.02, B.tip, z + 0.01], 0.3, 9, B.ck);
                for (const [t, len] of [[-0.5, 0.35], [0.45, 0.22]]) {
                    const qx = x + DX[sd] * t, qz = z + DY[sd] * t, qy = roofAt(qx, qz);
                    cone(rk, [qx, qy + 0.05, qz], [qx, qy - len, qz], 0.11, 7, B.ck);
                }
            },
            /** A leak: a wooden bucket on wet planks, catching drips from the joist above (the drips are world.js fx). */
            leak: B => {
                const x = B.sp.x, z = B.sp.z;
                if (kit.beams) joistAt(B, x, z);
                bucketAt(x, z, B.ck);
                return [[x, z, 0.24]];
            },
            /**
             * A sailor's hammock: striped canvas slung from hooks in the deck beams, along the wall ahead (or beside the
             * corner), well clear of every way through the square.
             */
            hammock: B => {
                const c = cells.get(B.ck), wl = 2 - c.c, h = B.j.heading, sd = B.sd, ck = B.ck;
                const Q = (a, s) => [B.j.x * CELL + 2 + DX[h] * a + DX[sd] * s, B.j.y * CELL + 2 + DY[h] * a + DY[sd] * s];
                const ends = !c.open[h] ? [[wl - 0.55, -0.45], [wl - 0.55, wl - 0.25]] : !c.open[sd] ? [[-0.42, wl - 0.55], [wl - 0.25, wl - 0.55]] : [[0.66, 0.66], [wl - 0.2, wl - 0.2]];
                const E1 = Q(ends[0][0], ends[0][1]), E2 = Q(ends[1][0], ends[1][1]);
                const len = Math.hypot(E2[0] - E1[0], E2[1] - E1[1]), tx = (E2[0] - E1[0]) / len, tz = (E2[1] - E1[1]) / len, nx = -tz, nz = tx;
                const yEnd = y0 + 1.32, sag = 0.34, N = 10, bands = 6;
                // (all of it but the hooks swings, gently, about the line between its hooks; still in Calm)
                const Pt = part((E1[0] + E2[0]) / 2, y0 + H - 0.02, (E1[1] + E2[1]) / 2);
                const red = Pt.m(plainM(contrast ? '#ffffff' : '#c8322a')), cream = Pt.m(plainM(contrast ? '#ffffff' : '#f2e6c8')), rope = Pt.m(plainM(contrast ? '#ffffff' : '#b89a6a')), ring = Pt.m(ironM);
                // the canvas: gathered at its ends, wide and sagging in the middle, its edges a little higher
                const pt = (t, w) => {
                    const k = Math.sin(Math.PI * t), half = 0.08 + 0.3 * Math.sqrt(k), along = 0.16 + (len - 0.32) * t;
                    return [E1[0] + tx * along + nx * half * w, yEnd - 0.05 - sag * k + 0.1 * k * w * w, E1[1] + tz * along + nz * half * w];
                };
                for (let i = 0; i < N; i++) for (let b = 0; b < bands; b++) {
                    const t0 = i / N, t1 = (i + 1) / N, w0 = -1 + 2 * b / bands, w1 = -1 + 2 * (b + 1) / bands;
                    piece(b % 2 ? cream : red, [pt(t0, w0), pt(t1, w0), pt(t1, w1), pt(t0, w1)], ck, 0, null, null);
                }
                // each end: cords gathered to a ring, and a rope up to an iron hook under the deck above
                for (const [E, t, sgn] of [[E1, 0, -1], [E2, 1, 1]]) {
                    const rg = [E[0], yEnd + 0.05, E[1]], hook = [E[0] + tx * sgn * 0.22, y0 + H - 0.02, E[1] + tz * sgn * 0.22];
                    for (const w of [-1, -0.35, 0.35, 1]) tube(rope, pt(t, w), rg, 0.008, 0.008, 4, ck);
                    sphere(ring, rg[0], rg[1], rg[2], 0.035, ck, 1, 1);
                    tube(rope, rg, hook, 0.016, 0.016, 5, ck);
                    sphere(ironM, hook[0], hook[1], hook[2], 0.04, ck, 1, 1);
                }
                const g = Pt.done(), axis = new THREE.Vector3(tx, 0, tz);
                lmParts.push({ tick: (t, dt, calm) => g.quaternion.setFromAxisAngle(axis, calm ? 0 : 0.06 * Math.sin(t * 1.9)) });
                return [];
            },
            /**
             * Wind chimes hung on a cord from a ledge of the rock roof, or from the hook of an iron bracket out from a
             * wall or of a post's arm (LM_PLACE.bracket, post): sea shells on a driftwood bar (the docks, the caves),
             * glass stars on an iron ring (the castle: landmarks[id].chime 'stars'), silver tubes under a round wooden
             * top with a striker among them (the garden: 'tubes'). The whole of them sways from the hook, and each
             * shell, star or tube swings a little on its own cord, slowly (about 0.5 to 0.8 a second), each in its own
             * time. In Calm the whole holds still and each swings less and more slowly.
             */
            chimes: B => {
                const ck = B.ck, K = B.bracket, kind = B.lm.chime || 'shells';
                let x = B.sp.x, z = B.sp.z, hookY, barY, dir = [DX[B.sd], DY[B.sd]];
                if (B.hang) {
                    x = B.hang[0]; hookY = B.hang[1]; z = B.hang[2]; barY = hookY - (kind === 'shells' ? 0.3 : 0.2);
                    // (its bar square to the bracket's or the post's arm)
                    const arm = K ? [K.tip[0] - K.base[0], K.tip[1] - K.base[1]] : B.post ? [x - B.post[0], z - B.post[1]] : null;
                    if (arm) { const L = Math.hypot(arm[0], arm[1]) || 1; dir = [-arm[1] / L, arm[0] / L]; }
                } else {
                    rockLedge(B, x, z, B.sd, 0.6);
                    hookY = roofAt(x, z) - 0.12; barY = y0 + Math.min(2.45, H - 0.9);
                }
                const Pt = part(x, hookY, z), cord = plainM(contrast ? '#ffffff' : kind === 'shells' ? '#d8ccb0' : '#cfc8b8');
                const pieces = [];          // (each hanging thing: [x, z, cord length, what])
                if (kind === 'shells') {
                    const drift = Pt.m(plainM(contrast ? '#ffffff' : '#a8957a')), bx = dir[0] * 0.48, bz = dir[1] * 0.48;
                    tube(drift, [x - bx, barY - 0.02, z - bz], [x + bx, barY + 0.03, z + bz], 0.035, 0.03, 7, ck, drift);
                    for (const sg of [-1, 1]) tube(Pt.m(cord), [x + bx * sg * 0.9, barY, z + bz * sg * 0.9], [x, hookY, z], 0.006, 0.006, 4, ck);
                    for (let i = 0; i < 6; i++) { const t = -0.42 + i * 0.168; pieces.push([x + dir[0] * t, z + dir[1] * t, 0.3 + ((i * 37) % 5) * 0.045, i]); }
                } else if (kind === 'stars') {
                    // (a little iron ring on three cords, five stars round it)
                    const R = 0.17, ring = Pt.m(ironM);
                    for (let i = 0; i < 16; i++) { const a0 = i / 16 * Math.PI * 2, a1 = (i + 1) / 16 * Math.PI * 2; tube(ring, [x + Math.cos(a0) * R, barY, z + Math.sin(a0) * R], [x + Math.cos(a1) * R, barY, z + Math.sin(a1) * R], 0.012, 0.012, 5, ck); }
                    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; tube(Pt.m(cord), [x + Math.cos(a) * R, barY, z + Math.sin(a) * R], [x, hookY, z], 0.005, 0.005, 4, ck); }
                    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.2; pieces.push([x + Math.cos(a) * R, z + Math.sin(a) * R, 0.2 + ((i * 3) % 4) * 0.07, i]); }
                } else {
                    // (a round wooden top on its loop, six tubes round its rim, a striker on its cord in the middle)
                    const R = 0.14, top = Pt.m(woodM());
                    cyl(top, x, z, R + 0.03, barY - 0.035, barY, 16, 1, ck, top);
                    tube(Pt.m(cord), [x, barY, z], [x, hookY, z], 0.006, 0.006, 4, ck);
                    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; pieces.push([x + Math.cos(a) * R, z + Math.sin(a) * R, 0.06, i]); }
                    pieces.push([x, z, 0.3, 'striker']);
                }
                const g = Pt.done(), SH = ['#f2e6d8', '#e8b8a0', '#d8e8f0', '#f0c8d0', '#e8dcc0', '#c8dce0'];
                pieces.forEach(([px, pz, len, what], n) => {
                    const top = barY - (kind === 'tubes' ? 0.035 : 0), Q = part(px, top, pz, g), ey = top - len;
                    tube(Q.m(cord), [px, top, pz], [px, ey, pz], 0.005, 0.005, 4, ck);
                    if (kind === 'shells') {
                        sphere(Q.m(plainM(contrast ? '#ffffff' : SH[what])), px, ey - 0.045, pz, 0.055, ck, 1, 1.3);
                        sphere(Q.m(plainM(contrast ? '#ffffff' : SH[(what + 3) % 6])), px, top - len * 0.5, pz, 0.034, ck, 1, 1);
                    } else if (kind === 'stars') {
                        // (a flat glass star, square to you)
                        const gl = Q.m(plainM(contrast ? '#ffffff' : '#bfe0ff')), c = [px, ey - 0.06, pz], at = (a, r) => [c[0] + dir[0] * Math.sin(a) * r, c[1] + Math.cos(a) * r, c[2] + dir[1] * Math.sin(a) * r];
                        for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; piece(gl, [c, at(a - Math.PI / 5, 0.026), at(a, 0.065), at(a + Math.PI / 5, 0.026)], ck, 0, null, null); }
                    } else if (what === 'striker') {
                        const wd = Q.m(woodM());
                        cyl(wd, px, pz, 0.05, ey - 0.02, ey, 12, 1, ck, wd);
                        obox(wd, [px, ey - 0.2, pz], [dir[0] * 0.07, 0, dir[1] * 0.07], [0, 0.1, 0], [-dir[1] * 0.006, 0, dir[0] * 0.006], ck);
                        tube(Q.m(cord), [px, ey - 0.02, pz], [px, ey - 0.1, pz], 0.005, 0.005, 4, ck);
                    } else {
                        const tl = 0.3 + ((what * 5) % 6) * 0.05;
                        tube(Q.m(plainM(contrast ? '#ffffff' : '#c8ccd4')), [px, ey, pz], [px, ey - tl, pz], 0.014, 0.014, 8, ck, Q.m(plainM(contrast ? '#ffffff' : '#8a909a')));
                    }
                    const q = Q.done(), w = (0.5 + 0.3 * ((n * 0.37) % 1)) * Math.PI * 2, ph = n * 1.7 + 0.4, amp = 0.06 + (n % 3) * 0.012;
                    lmParts.push({ tick: (t, dt, calm) => { const k = calm ? 0.3 : 1, ww = w * (calm ? 0.6 : 1); q.rotation.set(Math.sin(t * ww + ph) * amp * k, 0, Math.sin(t * ww * 0.83 + ph * 1.3) * amp * k); } });
                });
                lmParts.push({ tick: (t, dt, calm) => g.rotation.set(calm ? 0 : Math.sin(t * 1.1) * 0.05, 0, calm ? 0 : Math.sin(t * 0.83 + 1) * 0.05) });
                return [];
            },
            /** A trapdoor set in the floor: the dark hole and its stone kerb, a ladder's top, the lid standing open. */
            trapdoor: B => {
                const x = B.sp.x, z = B.sp.z, h = B.j.heading, sd = B.sd, ck = B.ck, hw = 0.45;
                const A = [DX[h], 0, DY[h]], S = [DX[sd], 0, DY[sd]];
                const at = (a, s, y) => [x + A[0] * a + S[0] * s, y, z + A[2] * a + S[2] * s];
                piece(plainM(contrast ? '#000000' : '#060504'), [at(-hw, -hw, y0 + 0.008), at(hw, -hw, y0 + 0.008), at(hw, hw, y0 + 0.008), at(-hw, hw, y0 + 0.008)], ck, 0, null, null);
                const sm = stoneM(), wood = woodM();
                for (const [a0, a1, s0, s1] of [[-hw - 0.1, hw + 0.1, -hw - 0.1, -hw], [-hw - 0.1, hw + 0.1, hw, hw + 0.1], [-hw - 0.1, -hw, -hw, hw], [hw, hw + 0.1, -hw, hw]]) {
                    const p = at(a0, s0, 0), q = at(a1, s1, 0);
                    box(sm, Math.min(p[0], q[0]), y0 - 0.01, Math.min(p[2], q[2]), Math.max(p[0], q[0]), y0 + 0.03, Math.max(p[2], q[2]), 1, ck);
                }
                // a ladder going down, its top just showing at the near edge
                for (const s of [-0.2, 0.2]) { const p = at(-hw + 0.06, s, 0); box(wood, p[0] - 0.025, y0 - 0.3, p[2] - 0.025, p[0] + 0.025, y0 + 0.28, p[2] + 0.025, 1, ck); }
                { const p = at(-hw + 0.06, -0.2, 0), q = at(-hw + 0.06, 0.2, 0); box(wood, Math.min(p[0], q[0]) - 0.02, y0 + 0.16, Math.min(p[2], q[2]) - 0.02, Math.max(p[0], q[0]) + 0.02, y0 + 0.2, Math.max(p[2], q[2]) + 0.02, 1, ck); }
                // the lid, hinged on its far side and standing open toward you
                const a = 75 * Math.PI / 180, L = 2 * hw, Lv = [-A[0] * Math.cos(a), Math.sin(a), -A[2] * Math.cos(a)], Nv = [A[0] * Math.sin(a), Math.cos(a), A[2] * Math.sin(a)];
                const hg = at(hw, 0, y0 + 0.03), P3 = (l, n) => [hg[0] + Lv[0] * l + Nv[0] * n, hg[1] + Lv[1] * l + Nv[1] * n, hg[2] + Lv[2] * l + Nv[2] * n];
                const half = (v, k) => [v[0] * k, v[1] * k, v[2] * k];
                obox(wood, P3(L / 2, 0.03), half(S, hw), half(Lv, L / 2), half(Nv, 0.03), ck);
                // two iron straps and the ring, on the side you see
                for (const l of [0.2, L - 0.2]) obox(ironM, P3(l, -0.012), half(S, hw - 0.02), half(Lv, 0.035), half(Nv, 0.012), ck);
                const rc = P3(L * 0.42, -0.03);
                for (let i = 0; i < 10; i++) {
                    const a0 = i / 10 * Math.PI * 2, a1 = (i + 1) / 10 * Math.PI * 2, r = 0.075;
                    const p0 = [rc[0] + S[0] * Math.cos(a0) * r + Lv[0] * Math.sin(a0) * r, rc[1] + Lv[1] * Math.sin(a0) * r, rc[2] + S[2] * Math.cos(a0) * r + Lv[2] * Math.sin(a0) * r];
                    const p1 = [rc[0] + S[0] * Math.cos(a1) * r + Lv[0] * Math.sin(a1) * r, rc[1] + Lv[1] * Math.sin(a1) * r, rc[2] + S[2] * Math.cos(a1) * r + Lv[2] * Math.sin(a1) * r];
                    tube(ironM, p0, p1, 0.012, 0.012, 5, ck);
                }
            },
            /**
             * The galley hearth (the bubbling stew pot's fire is only safe in a well ventilated kitchen): a brick hearth against the wall, its sooty back and brick cheeks, an iron hood
             * over it and the flue up through the deck. The stew pot stands on the hearth stone, over its fire.
             */
            hearth: B => {
                const P = B.P, ck = B.ck, u = P.u, hw = 0.8, top = hearthTop;
                const brick = mat(contrast ? null : 'space/mat-bricks', contrast ? '#ffffff' : '#8a4a32'), soot = plainM(contrast ? '#000000' : '#2a1e18'), iron = plainM(contrast ? '#ffffff' : '#3e3832');
                const Bx = (m, u0, u1, v0, v1, ya, yb, o) => { const p = P.at(u0, v0, 0), q = P.at(u1, v1, 0); box(m, Math.min(p[0], q[0]), ya, Math.min(p[2], q[2]), Math.max(p[0], q[0]), yb, Math.max(p[2], q[2]), 1, ck, o); };
                Bx(brick, u - hw, u + hw, -0.02, 0.8, y0, top);
                Bx(soot, u - hw + 0.14, u + hw - 0.14, -0.02, 0.05, top, y0 + 1.45);
                Bx(brick, u - hw, u - hw + 0.14, -0.02, 0.72, top, y0 + 1.45);
                Bx(brick, u + hw - 0.14, u + hw, -0.02, 0.72, top, y0 + 1.45);
                Bx(brick, u - hw, u + hw, -0.02, 0.74, y0 + 1.45, y0 + 1.62, { bottom: true });
                const y1 = y0 + 1.62, y2 = y0 + 2.32, A = (uu, v, y) => P.at(uu, v, y);
                piece(iron, [A(u - hw, 0.74, y1), A(u + hw, 0.74, y1), A(u + 0.24, 0.42, y2), A(u - 0.24, 0.42, y2)], ck, 1, 'x', null);
                for (const sg of [-1, 1]) piece(iron, [A(u + sg * hw, -0.01, y1), A(u + sg * hw, 0.74, y1), A(u + sg * 0.24, 0.42, y2), A(u + sg * 0.24, -0.01, y2)], ck, 1, 'x', null);
                piece(iron, [A(u - 0.24, -0.01, y2), A(u + 0.24, -0.01, y2), A(u + 0.24, 0.42, y2), A(u - 0.24, 0.42, y2)], ck, 1, 'x', null);
                const fl = P.at(u, 0.2, 0);
                tube(iron, [fl[0], y2 - 0.02, fl[2]], [fl[0], y0 + H + 0.05, fl[2]], 0.15, 0.14, 12, ck);
                cyl(iron, fl[0], fl[2], 0.23, y0 + H - 0.06, y0 + H - 0.005, 14, 1, ck, null);
                const g = P.at(u, 0.4, 0);
                if (!contrast && api.halo) api.halo(g[0], y0 + 0.5, g[2], 1.3, '#ff9a40', true);
            },
            /** A shelf on two brackets for the owl to perch on (a library's bookcase wall). */
            shelf: B => {
                const P = B.P, ck = B.ck, u = P.u, wm = woodM(), y = y0 + 1.9;
                const Bx = (u0, u1, v0, v1, ya, yb) => { const p = P.at(u0, v0, 0), q = P.at(u1, v1, 0); box(wm, Math.min(p[0], q[0]), ya, Math.min(p[2], q[2]), Math.max(p[0], q[0]), yb, Math.max(p[2], q[2]), 1, ck, { bottom: true }); };
                Bx(u - 0.475, u + 0.475, -0.02, 0.34, y, y + 0.05);
                for (const du of [-0.32, 0.32]) { Bx(u + du - 0.025, u + du + 0.025, -0.02, 0.06, y - 0.32, y); Bx(u + du - 0.025, u + du + 0.025, 0.06, 0.26, y - 0.08, y); Bx(u + du - 0.025, u + du + 0.025, 0.06, 0.16, y - 0.2, y - 0.08); }
            },
            /** A chimney breast: stone from floor to ceiling, built out from the wall, the fireplace in its face. */
            breast: B => {
                const P = B.P, ck = B.ck, u = P.u, sm = mat(contrast ? null : (tid === 'castle' ? 'castle/mat-stone' : kit.stone || null), contrast ? '#ffffff' : '#7a746c'), hw = P.W / 2;
                const Bx = (u0, u1, v0, v1, ya, yb) => { const p = P.at(u0, v0, 0), q = P.at(u1, v1, 0); box(sm, Math.min(p[0], q[0]), ya, Math.min(p[2], q[2]), Math.max(p[0], q[0]), yb, Math.max(p[2], q[2]), 1.2, ck); };
                Bx(u - hw, u + hw, -0.02, 0.35, y0, y0 + H);
                Bx(u - P.pw / 2 - 0.08, u + P.pw / 2 + 0.08, 0.35, 0.62, y0, y0 + 0.05);           // the hearth stone
                const g = P.at(u, 0.6, 0);
                if (!contrast && api.halo) api.halo(g[0], y0 + P.ph * 0.25, g[2], 1.4, '#ffa040', true);
            },
            /** A stable's timber front, the horse's half-door (the picture) in it, a little roof over it (or a garden shed's, the cuckoo clock hung on it: `front`). */
            stable: B => {
                const P = B.P, ck = B.ck, u = P.u, hw = P.W / 2, dw = mat(contrast ? null : (tid === 'castle' ? 'castle/mat-darkwood' : null), contrast ? '#ffffff' : '#5a3a24');
                const roofM = plainM(contrast ? '#ffffff' : '#6a4630'), d = proud - 0.02, top = y0 + Math.min(H - 0.12, 3.0);
                const Bx = (m, u0, u1, v0, v1, ya, yb) => { const p = P.at(u0, v0, 0), q = P.at(u1, v1, 0); box(m, Math.min(p[0], q[0]), ya, Math.min(p[2], q[2]), Math.max(p[0], q[0]), yb, Math.max(p[2], q[2]), 1, ck); };
                Bx(dw, u - hw, u + hw, -0.02, d, y0, top);
                for (const sg of [-1, 1]) Bx(dw, u + sg * hw - 0.08, u + sg * hw + 0.08, -0.02, d + 0.06, y0, top);
                const A = (uu, v, y) => P.at(uu, v, y), r0 = u - hw - 0.12, r1 = u + hw + 0.12;
                piece(roofM, [A(r0, -0.02, top + 0.16), A(r1, -0.02, top + 0.16), A(r1, d + 0.55, top - 0.14), A(r0, d + 0.55, top - 0.14)], ck, 1, 'x', null);
                piece(roofM, [A(r0, -0.02, top + 0.1), A(r1, -0.02, top + 0.1), A(r1, d + 0.55, top - 0.2), A(r0, d + 0.55, top - 0.2)], ck, 1, 'x', null);
                piece(roofM, [A(r0, d + 0.55, top - 0.2), A(r1, d + 0.55, top - 0.2), A(r1, d + 0.55, top - 0.14), A(r0, d + 0.55, top - 0.14)], ck, 1, 'x', null);
            },
            // --- stands (data/themes/*.js landmarks[id].stand; placed by LM_PLACE) ---
            /** A timber post, its arm out over the spot, an iron hook at the arm's end (the picture hangs from it). */
            post: B => {
                const wd = woodM(), [px, pz] = B.post, [hx, hy, hz] = B.hang, ay = B.armY, ck = B.ck;
                const dx = hx - px, dz = hz - pz, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
                box(wd, px - 0.13, y0, pz - 0.13, px + 0.13, y0 + 0.07, pz + 0.13, 1, ck);
                tube(wd, [px, y0, pz], [px, ay + 0.12, pz], 0.075, 0.065, 8, ck, wd);
                obox(wd, [px + ux * (L + 0.04) / 2, ay + 0.035, pz + uz * (L + 0.04) / 2], [ux * (L + 0.2) / 2, 0, uz * (L + 0.2) / 2], [0, 0.045, 0], [-uz * 0.042, 0, ux * 0.042], ck);
                tube(wd, [px + ux * 0.05, ay - 0.46, pz + uz * 0.05], [px + ux * L * 0.5, ay - 0.01, pz + uz * L * 0.5], 0.028, 0.028, 6, ck);
                tube(ironM, [hx, ay - 0.01, hz], [hx, hy, hz], 0.012, 0.012, 5, ck);
                sphere(ironM, hx, hy, hz, 0.022, ck, 1, 1);
                return [[px, pz, 0.13]];
            },
            /** A cast-iron mooring bollard bolted to the quay, a rope round its neck. */
            bitt: B => {
                const [x, , z] = B.hold, ck = B.ck, top = B.bitt, ir = plainM(contrast ? '#ffffff' : '#2e3236'), rope = plainM(contrast ? '#ffffff' : '#b89a6a');
                cyl(ir, x, z, 0.27, y0, y0 + 0.05, 16, 1, ck, ir);
                for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; sphere(ir, x + Math.cos(a) * 0.22, y0 + 0.05, z + Math.sin(a) * 0.22, 0.024, ck, 1, 0.6); }
                tube(ir, [x, y0 + 0.05, z], [x, top - 0.11, z], 0.17, 0.13, 14, ck);
                tube(ir, [x, top - 0.11, z], [x, top - 0.08, z], 0.13, 0.22, 14, ck);
                cyl(ir, x, z, 0.22, top - 0.08, top, 16, 1, ck, ir);
                for (let i = 0; i < 10; i++) {
                    const a0 = i / 10 * Math.PI * 2, a1 = (i + 1) / 10 * Math.PI * 2, y = top - 0.17;
                    tube(rope, [x + Math.cos(a0) * 0.155, y, z + Math.sin(a0) * 0.155], [x + Math.cos(a1) * 0.155, y, z + Math.sin(a1) * 0.155], 0.028, 0.028, 5, ck);
                }
                return [[x, z, 0.27]];
            },
            /**
             * A little wooden hen house on legs, its door and ramp toward you, straw under the hens. Its pitched roof sits
             * on it: a gable at the front over the door and one at the back, two roof boards resting on the walls'
             * tops and the gables' edges (overhanging every side a little) and a ridge board over where they meet. Nothing
             * of the house comes through the roof (it once clipped: it was one flat sheet tipped corner to corner, the
             * box's corner up through it).
             */
            coop: B => {
                const [cx, cz] = B.coop, ck = B.ck, wd = woodM(), hd = B.hd, sd = B.sd, hw = coopHalf, ht = 0.6;
                const C = (a, b) => [cx + DX[hd] * a + DX[sd] * b, cz + DY[hd] * a + DY[sd] * b];
                const W3 = (a, b, y) => { const p = C(a, b); return [p[0], y, p[1]]; };
                const V = (a, b, y) => [DX[hd] * a + DX[sd] * b, y, DY[hd] * a + DY[sd] * b];
                const Bx = (m, a0, a1, b0, b1, ya, yb) => { const p = C(a0, b0), q = C(a1, b1); box(m, Math.min(p[0], q[0]), ya, Math.min(p[1], q[1]), Math.max(p[0], q[0]), yb, Math.max(p[1], q[1]), 0.6, ck); };
                const eave = y0 + ht, rise = 0.24, ridge = eave + rise, t = 0.04;
                Bx(wd, -hw, hw, -hw, hw, y0 + 0.16, eave);
                for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) Bx(wd, a * (hw - 0.02) - 0.03, a * (hw - 0.02) + 0.03, b * (hw - 0.02) - 0.03, b * (hw - 0.02) + 0.03, y0, y0 + 0.16);
                // the gables, front and back, up from the walls' tops to the ridge
                const ub = DX[sd] !== 0 ? 'x' : 'z';
                for (const a of [-hw, hw]) piece(wd, [W3(a, -hw, eave), W3(a, hw, eave), W3(a, 0, ridge)], ck, 0.6, ub, [cx, cz]);
                // the roof boards: each one's underside from the ridge down over a wall's top, out past it
                const rf = plainM(contrast ? '#ffffff' : '#7a4a30'), run = hw, sl = Math.hypot(run, rise), L = sl + 0.1, ra = hw + 0.07;
                for (const s of [-1, 1]) {
                    const db = s * run / sl, dy = -rise / sl, nb = s * rise / sl, ny = run / sl;
                    const o = W3(0, db * L / 2 + nb * t / 2, ridge + dy * L / 2 + ny * t / 2);
                    obox(rf, o, V(ra, 0, 0), V(0, db * L / 2, dy * L / 2), V(0, nb * t / 2, ny * t / 2), ck);
                }
                // the ridge board over the join
                obox(wd, W3(0, 0, ridge + t * run / sl + 0.012), V(ra + 0.02, 0, 0), V(0, 0.035, 0), V(0, 0, 0.03), ck);
                // its door hole and a ramp up to it
                const dk = plainM(contrast ? '#000000' : '#1a120c'), d0 = C(-hw - 0.005, -0.11), d1 = C(-hw - 0.005, 0.11);
                piece(dk, [[d0[0], y0 + 0.2, d0[1]], [d1[0], y0 + 0.2, d1[1]], [d1[0], y0 + 0.46, d1[1]], [d0[0], y0 + 0.46, d0[1]]], ck, 0, null, null);
                const r0 = C(-hw - 0.42, -0.08), r1 = C(-hw - 0.42, 0.08), r2 = C(-hw, 0.08), r3 = C(-hw, -0.08);
                piece(wd, [[r0[0], y0 + 0.01, r0[1]], [r1[0], y0 + 0.01, r1[1]], [r2[0], y0 + 0.19, r2[1]], [r3[0], y0 + 0.19, r3[1]]], ck, 1, 'x', null);
                if (contrast) disc(plainM('#2a2a2a'), B.hold[0], B.hold[2], y0 + 0.006, 0.34, ck, 1, 14);
                return [[cx, cz, Math.SQRT2 * (hw + 0.01)], [...C(-hw - 0.105, 0), 0.135], [...C(-hw - 0.315, 0), 0.135]];
            },
            /** A tree with a low limb to perch on. */
            branch: B => treeFor(B),
            /** A tree with a high bough to hang from. */
            bough: B => treeFor(B),
            /** A tree, the hive's rope tied round its limb, the bees flying about the hive. */
            skep: B => {
                const r = treeFor(B), [hx, hy, hz] = B.hang;
                tube(plainM(contrast ? '#ffffff' : '#b89a6a'), [hx, B.tree.y + 0.04, hz], [hx, hy, hz], 0.012, 0.012, 5, B.ck);
                beesAbout(B);
                return r;
            },
            /** A wooden T-perch on its round weighted foot, a seed cup on its bar. */
            perch: B => {
                const [x, , z] = B.hold, y = B.perchY, ck = B.ck, wd = woodM(), v = [Math.cos(B.face), -Math.sin(B.face)];
                cyl(wd, x, z, 0.24, y0, y0 + 0.06, 14, 1, ck, wd);
                tube(wd, [x, y0 + 0.06, z], [x, y, z], 0.035, 0.03, 8, ck);
                tube(wd, [x - v[0] * 0.33, y, z - v[1] * 0.33], [x + v[0] * 0.33, y, z + v[1] * 0.33], 0.03, 0.03, 8, ck, wd);
                const cx = x + v[0] * 0.27, cz = z + v[1] * 0.27;
                tube(plainM(contrast ? '#ffffff' : '#c8c0b0'), [cx, y + 0.02, cz], [cx, y + 0.08, cz], 0.035, 0.045, 8, ck, plainM(contrast ? '#ffffff' : '#8a6a3a'));
                return [[x, z, 0.24]];
            },
            /** A little pond: its water, rim stones (two big ones the other frogs sit on), lily pads and reeds. */
            pond: B => {
                const { c, r, pad } = B.pond, ck = B.ck, [x, z] = c, sm = stoneM();
                const water = mat(contrast ? null : (tid === 'castle' ? 'castle/floor-moat' : 'pirate/floor-shallows'), contrast ? '#2a2a2a' : '#3a6a5a');
                disc(plainM(contrast ? '#000000' : '#2a2a1e'), x, z, y0 + 0.008, r + 0.08, ck, 1, 22);
                disc(water, x, z, y0 + 0.016, r, ck, 1.4, 22);
                for (let i = 0; i < 13; i++) { const a = i / 13 * Math.PI * 2 + 0.2; sphere(sm, x + Math.cos(a) * (r + 0.04), y0 + 0.015, z + Math.sin(a) * (r + 0.04), 0.06 + ((i * 5) % 3) * 0.018, ck, 1, 0.5); }
                for (const cp of B.sp.copies || []) sphere(sm, cp.x, y0 + 0.02, cp.z, 0.12, ck, 1, 0.5);
                const lily = plainM(contrast ? '#ffffff' : '#4f8a3a'), lily2 = plainM(contrast ? '#ffffff' : '#5f9a44');
                disc(lily, pad[0], pad[1], y0 + 0.026, 0.16, ck, 1, 12);
                for (const [a, d, s] of [[1.2, 0.6, 0.1], [3.9, 0.55, 0.09]]) disc(lily2, x + Math.cos(a) * r * d, z + Math.sin(a) * r * d, y0 + 0.024, s, ck, 1, 10);
                // reeds at its back, toward the corner
                const reed = plainM(contrast ? '#ffffff' : '#5a7a34'), back = [x + (x - pad[0]) * 5, z + (z - pad[1]) * 5];
                for (let i = 0; i < 9; i++) {
                    const a = Math.atan2(back[1] - z, back[0] - x) + (i - 4) * 0.2, d = r * (0.72 + (i % 3) * 0.1), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, hgt = 0.45 + ((i * 7) % 5) * 0.08;
                    tube(reed, [px, y0, pz], [px + Math.cos(a) * 0.05, y0 + hgt, pz + Math.sin(a) * 0.05], 0.012, 0.004, 4, ck);
                    if (i % 3 === 1) tube(plainM(contrast ? '#ffffff' : '#6a4a2a'), [px + Math.cos(a) * 0.04, y0 + hgt - 0.16, pz + Math.sin(a) * 0.04], [px + Math.cos(a) * 0.045, y0 + hgt - 0.04, pz + Math.sin(a) * 0.045], 0.02, 0.02, 6, ck);
                }
                return [];
            },
            /** A barrel (the music box, the mice on its head). */
            barrel: B => { const [x, , z] = B.hold; barrelAt(x, z, B.ck, B.barrel - y0, 0.3, false); return [[x, z, 0.3]]; },
            /** A square stone pillar, its foot and capital wider. */
            pillar: B => {
                const [x, , z] = B.hold, top = B.pillar, ck = B.ck, sm = stoneM();
                box(sm, x - 0.3, y0, z - 0.3, x + 0.3, y0 + 0.12, z + 0.3, 1, ck);
                box(sm, x - 0.22, y0 + 0.12, z - 0.22, x + 0.22, top - 0.12, z + 0.22, 1, ck);
                box(sm, x - 0.31, top - 0.12, z - 0.31, x + 0.31, top, z + 0.31, 1, ck);
                return [[x, z, 0.31]];
            },
            /** A round marble pedestal. */
            pedestal: B => {
                const [x, , z] = B.hold, top = B.pedestal, ck = B.ck, mb = mat(contrast ? null : (tid === 'castle' ? 'castle/mat-marble' : null), contrast ? '#ffffff' : '#e4e0d8');
                cyl(mb, x, z, 0.3, y0, y0 + 0.1, 16, 1, ck, mb);
                tube(mb, [x, y0 + 0.1, z], [x, y0 + 0.2, z], 0.24, 0.17, 16, ck);
                tube(mb, [x, y0 + 0.2, z], [x, top - 0.12, z], 0.15, 0.13, 16, ck);
                tube(mb, [x, top - 0.12, z], [x, top - 0.06, z], 0.15, 0.25, 16, ck);
                cyl(mb, x, z, 0.27, top - 0.06, top, 16, 1, ck, mb);
                return [[x, z, 0.3]];
            },
            /** A giant alien mushroom, glowing spots on its cap. */
            mushroom: B => {
                const [x, , z] = B.hold, top = B.mush, ck = B.ck;
                const stem = plainM(contrast ? '#ffffff' : '#e8dcc8'), cap = plainM(contrast ? '#ffffff' : '#b04ac8'), gill = plainM(contrast ? '#ffffff' : '#6a3a78');
                tube(stem, [x, y0, z], [x, top - 0.2, z], 0.13, 0.09, 10, ck);
                disc(gill, x, z, top - 0.2, 0.5, ck, 1, 18);
                sphere(cap, x, top - 0.2, z, 0.52, ck, 1, 0.38);
                if (!contrast) for (let i = 0; i < 7; i++) { const a = i * 2.4, d = 0.18 + (i % 3) * 0.1; sphere(glow(kit.crystal || '#ff8ae0'), x + Math.cos(a) * d, top - 0.2 + 0.19 * Math.sqrt(Math.max(0, 1 - (d / 0.52) * (d / 0.52))) * 1.02, z + Math.sin(a) * d, 0.04, ck, 1, 0.5, true); }
                return [[x, z, 0.13]];
            },
            /** A big pumpkin, its stem and a leaf. */
            pumpkin: B => {
                const [x, , z] = B.hold, top = B.pumpkin, ck = B.ck, or = plainM(contrast ? '#ffffff' : '#e07a22'), cy = y0 + (top - y0) * 0.48;
                for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; sphere(or, x + Math.cos(a) * 0.13, cy, z + Math.sin(a) * 0.13, 0.2, ck, 1, (top - y0) * 0.5 / 0.2); }
                sphere(or, x, cy, z, 0.24, ck, 1, (top - y0) * 0.52 / 0.24);
                tube(plainM(contrast ? '#ffffff' : '#5a6a2a'), [x, top - 0.04, z], [x + 0.04, top + 0.06, z], 0.025, 0.018, 6, ck);
                return [[x, z, 0.34]];
            },
            /** A test stand of steel legs and braces, a plate on top. */
            rig: B => {
                const [x, , z] = B.hold, top = B.rig, ck = B.ck, met = plainM(contrast ? '#ffffff' : '#9aa4b2'), dk = plainM(contrast ? '#ffffff' : '#4a5260');
                box(met, x - 0.42, top - 0.05, z - 0.42, x + 0.42, top, z + 0.42, 1, ck, { bottom: true });
                const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
                for (const [sx, sz] of C) box(dk, x + sx * 0.36 - 0.03, y0, z + sz * 0.36 - 0.03, x + sx * 0.36 + 0.03, top - 0.05, z + sz * 0.36 + 0.03, 1, ck);
                for (let i = 0; i < 4; i++) { const [ax, az] = C[i], [bx, bz] = C[(i + 1) % 4]; tube(dk, [x + ax * 0.36, y0 + 0.1, z + az * 0.36], [x + bx * 0.36, top - 0.1, z + bz * 0.36], 0.015, 0.015, 5, ck); }
                for (const [sx, sz] of C) box(dk, x + sx * 0.36 - 0.07, y0, z + sz * 0.36 - 0.07, x + sx * 0.36 + 0.07, y0 + 0.03, z + sz * 0.36 + 0.07, 1, ck);
                return C.map(([sx, sz]) => [x + sx * 0.36, z + sz * 0.36, 0.07]);
            },
            /** The hamster's wheel (it turns), on its upright and foot on the table. */
            wheel: B => {
                const { c, R } = B.wheel, ck = B.ck, [x, y, z] = c, f = B.face, ax = [Math.sin(f), Math.cos(f)], rt = [Math.cos(f), -Math.sin(f)];
                const met = plainM(contrast ? '#ffffff' : '#c8d0dc'), dk = plainM(contrast ? '#ffffff' : '#5a6270'), w = 0.05, ty = y0 + 0.77;
                const bk = [x - ax[0] * 0.11, z - ax[1] * 0.11];
                box(dk, bk[0] - 0.06, ty, bk[1] - 0.06, bk[0] + 0.06, ty + 0.02, bk[1] + 0.06, 1, ck);
                tube(dk, [bk[0], ty, bk[1]], [bk[0], y, bk[1]], 0.012, 0.012, 6, ck);
                tube(dk, [bk[0], y, bk[1]], [x - ax[0] * w, y, z - ax[1] * w], 0.014, 0.014, 6, ck);
                const Pt = part(x, y, z), mm = Pt.m(met), N = 22;
                const pt = (i, s) => { const a = i / N * Math.PI * 2; return [x + rt[0] * Math.cos(a) * R + ax[0] * s, y + Math.sin(a) * R, z + rt[1] * Math.cos(a) * R + ax[1] * s]; };
                for (let i = 0; i < N; i++) {
                    for (const s of [-w, w]) tube(mm, pt(i, s), pt(i + 1, s), 0.007, 0.007, 4, ck);
                    tube(mm, pt(i, -w), pt(i, w), 0.005, 0.005, 4, ck);
                }
                for (let i = 0; i < 6; i++) tube(mm, [x - ax[0] * w, y, z - ax[1] * w], pt(i * N / 6, -w), 0.005, 0.005, 4, ck);
                const g = Pt.done(), axis = new THREE.Vector3(ax[0], 0, ax[1]);
                lmParts.push({ tick: (t, dt, calm) => g.quaternion.setFromAxisAngle(axis, t * (calm ? 1.2 : 3.4)) });
                return [];
            },
            /** Meltwater pooled round the ice crystal's foot. */
            melt: B => {
                const { c, r } = B.melt, ck = B.ck;
                disc(plainM(contrast ? '#000000' : '#3a3a48'), c[0], c[1], y0 + 0.008, r + 0.12, ck, 1, 22);
                disc(mat(contrast ? null : tid + '/floor-puddles', contrast ? '#2a2a2a' : '#6a8aa8'), c[0], c[1], y0 + 0.016, r, ck, 1.2, 22);
                return [];
            },
            /** The cauldron's hearth stones, an iron hood over it hung on chains, its flue up through the roof. */
            hood: B => {
                const [x, , z] = B.hold, ck = B.ck, hy = B.hoodY, iron = bothM(contrast ? '#ffffff' : '#34302c'), sm = stoneM();
                cyl(sm, x, z, 0.74, y0, y0 + 0.05, 18, 2, ck, sm);
                tube(iron, [x, hy - 0.07, z], [x, hy, z], 0.78, 0.76, 18, ck);
                tube(iron, [x, hy, z], [x, hy + 0.42, z], 0.76, 0.19, 18, ck);
                tube(iron, [x, hy + 0.42, z], [x, y0 + H + 0.1, z], 0.17, 0.16, 12, ck);
                for (const a of [0.6, 2.7, 4.8]) chainRun([x + Math.cos(a) * 0.66, hy + 0.06, z + Math.sin(a) * 0.66], [x + Math.cos(a) * 0.5, y0 + H - 0.02, z + Math.sin(a) * 0.5], ck, 0.1);
                if (!contrast && api.halo) api.halo(x, y0 + 0.45, z, 1.3, '#ffa050', true);
                return [[x, z, 0.74]];
            },
            /** The weathervane's iron pole in its stone footing. */
            pole: B => {
                const [x, , z] = B.hold, top = B.poleTop, ck = B.ck, sm = stoneM();
                box(sm, x - 0.22, y0, z - 0.22, x + 0.22, y0 + 0.28, z + 0.22, 1, ck);
                tube(ironM, [x, y0 + 0.28, z], [x, top, z], 0.045, 0.035, 8, ck, ironM);
                tube(ironM, [x, top - 0.04, z], [x, top, z], 0.07, 0.07, 8, ck, ironM);
                return [[x, z, 0.22]];
            },
            /** A bell frame: two timber posts, the beam across with its braces, a little gabled roof; the hook. */
            frame: B => {
                const { a, b, y } = B.frame, ck = B.ck, wd = woodM(), [hx, hy, hz] = B.hang;
                const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
                for (const [px, pz] of [a, b]) { box(wd, px - 0.09, y0, pz - 0.09, px + 0.09, y + 0.09, pz + 0.09, 1, ck); box(stoneM(), px - 0.15, y0, pz - 0.15, px + 0.15, y0 + 0.12, pz + 0.15, 1, ck); }
                obox(wd, [mx, y, mz], [ux * (L / 2 + 0.14), 0, uz * (L / 2 + 0.14)], [0, 0.09, 0], [-uz * 0.09, 0, ux * 0.09], ck);
                for (const [px, pz, s] of [[a[0], a[1], 1], [b[0], b[1], -1]]) tube(wd, [px + ux * s * 0.06, y - 0.42, pz + uz * s * 0.06], [px + ux * s * 0.34, y - 0.08, pz + uz * s * 0.34], 0.035, 0.035, 6, ck);
                const rf = plainM(contrast ? '#ffffff' : (tid === 'castle' ? '#5a4a44' : '#6a4630')), nx = -uz, nz = ux, ry = y + 0.1, rl = L / 2 + 0.2;
                const R = (s, n, yy) => [mx + ux * s + nx * n, yy, mz + uz * s + nz * n];
                for (const sg of [-1, 1]) piece(rf, [R(-rl, 0, ry + 0.3), R(rl, 0, ry + 0.3), R(rl, sg * 0.44, ry - 0.02), R(-rl, sg * 0.44, ry - 0.02)], ck, 1, 'x', null);
                tube(ironM, [hx, y - 0.09, hz], [hx, hy, hz], 0.016, 0.016, 5, ck);
                sphere(ironM, hx, hy, hz, 0.03, ck, 1, 1);
                return [[a[0], a[1], 0.15], [b[0], b[1], 0.15]];
            },
            /** An iron bracket out from the wall (a post and arm in front of a hedge), a hook at its end. */
            bracket: B => {
                const K = B.bracket, ck = B.ck, [bx, bz] = K.base, [tx, tz] = K.tip, y = K.y, hy = B.hang[1];
                const dx = tx - bx, dz = tz - bz, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
                if (K.post) {
                    const wd = woodM();
                    tube(wd, [bx, y0, bz], [bx, y + 0.12, bz], 0.065, 0.055, 8, ck, wd);
                    obox(wd, [bx + ux * L / 2, y + 0.03, bz + uz * L / 2], [ux * (L / 2 + 0.07), 0, uz * (L / 2 + 0.07)], [0, 0.04, 0], [-uz * 0.035, 0, ux * 0.035], ck);
                    tube(wd, [bx + ux * 0.04, y - 0.4, bz + uz * 0.04], [bx + ux * L * 0.55, y, bz + uz * L * 0.55], 0.025, 0.025, 6, ck);
                } else {
                    obox(ironM, [bx + ux * 0.015, y - 0.13, bz + uz * 0.015], [ux * 0.015, 0, uz * 0.015], [0, 0.2, 0], [-uz * 0.06, 0, ux * 0.06], ck);
                    tube(ironM, [bx, y, bz], [tx + ux * 0.05, y, tz + uz * 0.05], 0.018, 0.018, 6, ck, ironM);
                    tube(ironM, [bx, y - 0.3, bz], [bx + ux * L * 0.62, y, bz + uz * L * 0.62], 0.012, 0.012, 6, ck);
                    for (let i = 0; i < 6; i++) { const a0 = i / 6 * Math.PI, a1 = (i + 1) / 6 * Math.PI, r = 0.07, c = [tx + ux * 0.05, y + 0.07, tz + uz * 0.05]; tube(ironM, [c[0] - ux * Math.cos(a0) * r, c[1] + Math.sin(a0) * r, c[2] - uz * Math.cos(a0) * r], [c[0] - ux * Math.cos(a1) * r, c[1] + Math.sin(a1) * r, c[2] - uz * Math.cos(a1) * r], 0.008, 0.008, 4, ck); }
                }
                tube(ironM, [tx, y, tz], [tx, hy, tz], 0.01, 0.01, 4, ck);
                return K.post ? [[bx, bz, 0.07]] : [];
            },
            /** Plunder heaped round the ship's clock: gold coins in heaps and scattered. */
            hoard: B => {
                const P = B.P, ck = B.ck;
                if (!P || !P.at) return [];
                const gold = plainM(contrast ? '#ffffff' : '#e2b234'), dark = plainM(contrast ? '#ffffff' : '#b8861c');
                for (const [du, dv, r] of [[P.pw / 2 + 0.26, rough + 0.32, 0.3], [-P.pw / 2 - 0.2, rough + 0.28, 0.22], [P.pw / 2 + 0.05, rough + 0.62, 0.15]]) {
                    const p = P.at(Math.min(P.wl - 0.25, P.u + du), dv, 0);
                    sphere(gold, p[0], y0 - r * 0.3, p[2], r, ck, 1, 0.62);
                    for (let i = 0; i < 7; i++) { const a = i * 2.3 + du, d = r + 0.05 + (i % 3) * 0.05; cyl(i % 2 ? dark : gold, p[0] + Math.cos(a) * d, p[2] + Math.sin(a) * d, 0.035, y0, y0 + 0.01, 8, 1, ck, i % 2 ? dark : gold); }
                }
                return [];
            },
            /** The winch's chain from its drum up over an iron pulley on the wall, and in through the wall to the gate. */
            winch: B => {
                const sp = B.sp, ck = B.ck, f = sp.face, rt = [Math.cos(f), -Math.sin(f)], O = [Math.sin(f), Math.cos(f)], w = sp.h * artAspect(B.id);
                const d = [sp.x + rt[0] * 0.22 * w, sp.y + 0.62 * sp.h, sp.z + rt[1] * 0.22 * w];
                const back = B.P && B.P.at ? Math.max(0.05, (B.P.v || 0.3) - rough - 0.1) : 0.35, py = y0 + H - (kit.beams ? 0.55 : 0.45);
                const pc = [d[0] - O[0] * back, py, d[2] - O[1] * back];
                // the pulley: a wheel in a fork bolted to the wall
                const ax = rt, rw = 0.12;
                for (let i = 0; i < 12; i++) { const a0 = i / 12 * Math.PI * 2, a1 = (i + 1) / 12 * Math.PI * 2; tube(ironM, [pc[0] + O[0] * Math.cos(a0) * rw, pc[1] + Math.sin(a0) * rw, pc[2] + O[1] * Math.cos(a0) * rw], [pc[0] + O[0] * Math.cos(a1) * rw, pc[1] + Math.sin(a1) * rw, pc[2] + O[1] * Math.cos(a1) * rw], 0.02, 0.02, 5, ck); }
                tube(ironM, [pc[0] - ax[0] * 0.05, pc[1], pc[2] - ax[1] * 0.05], [pc[0] + ax[0] * 0.05, pc[1], pc[2] + ax[1] * 0.05], 0.025, 0.025, 6, ck, ironM);
                tube(ironM, [pc[0], pc[1], pc[2]], [pc[0] - O[0] * (back + 0.05), pc[1] + 0.2, pc[2] - O[1] * (back + 0.05)], 0.022, 0.022, 6, ck);
                // the chain: up from the drum to the wheel's front, then over it and into the wall through an iron collar
                chainRun([d[0], d[1] + 0.06, d[2]], [pc[0] + O[0] * rw, pc[1], pc[2] + O[1] * rw], ck, 0.1);
                const wallAt = [pc[0] - O[0] * (back + 0.02), pc[1] + rw, pc[2] - O[1] * (back + 0.02)];
                chainRun([pc[0], pc[1] + rw, pc[2]], wallAt, ck, 0.1);
                for (let i = 0; i < 10; i++) { const a0 = i / 10 * Math.PI * 2, a1 = (i + 1) / 10 * Math.PI * 2, r = 0.08; tube(ironM, [wallAt[0] + rt[0] * Math.cos(a0) * r, wallAt[1] + Math.sin(a0) * r, wallAt[2] + rt[1] * Math.cos(a0) * r], [wallAt[0] + rt[0] * Math.cos(a1) * r, wallAt[1] + Math.sin(a1) * r, wallAt[2] + rt[1] * Math.cos(a1) * r], 0.025, 0.025, 5, ck); }
                return [];
            },
            /** An open rain barrel under the spout's mouth, catching its water. */
            spout: B => { if (!B.spout) return []; barrelAt(B.spout.x, B.spout.z, B.ck, 0.8, 0.3, true); return [[B.spout.x, B.spout.z, 0.3]]; },
            // --- made in 3D (landmarks[id].build) ---
            /** A stalactite dripping into a little rock pool. */
            drips: B => {
                LM_BUILDS.stalactite(B);
                poolAt(B.sp.x, B.sp.z, 0.36, B.ck, tid + '/floor-shallows', '#3f6f86', null);
                return [];
            },
            /** A pool in its rocks: glowing water (the bubbling pool), glowing goo. */
            pool: B => {
                const { c, r } = B.pool, goo = tid === 'space';
                poolAt(c[0], c[1], r, B.ck, goo ? 'space/floor-goo' : 'pirate/floor-shallows', goo ? '#7fd83a' : '#3fb8d8', 1.35);
                if (!contrast && api.halo) api.halo(c[0], y0 + 0.3, c[1], 1.4, goo ? '#9aff5a' : '#5fd8ff', false);
                return [];
            },
            /** A breakwater of big rocks out in the water (the waves break on it); a life ring on its post on the quay. */
            waves: B => {
                const W = B.waves, ck = B.ck, [rx, rz] = W.rocks, base = W.out && seaY != null ? seaY : y0;
                const rk = mat(contrast ? null : (tid === 'pirate' ? 'pirate/mat-searock' : kit.stone || null), contrast ? '#ffffff' : '#8a8a80');
                for (const [dx, dz, r, sy] of [[0, 0, 0.62, 0.95], [0.55, -0.32, 0.45, 0.85], [-0.5, 0.38, 0.5, 0.8], [0.25, 0.6, 0.38, 0.75], [-0.35, -0.55, 0.42, 0.75], [0.7, 0.3, 0.3, 0.7]]) sphere(rk, rx + dx, base + r * 0.45 * sy + 0.08, rz + dz, r, ck, 1.2, sy);
                const [px, pz] = W.post, wd = woodM(), o = [Math.sin(B.face), Math.cos(B.face)], rt = [Math.cos(B.face), -Math.sin(B.face)];
                tube(wd, [px, y0, pz], [px, y0 + 1.55, pz], 0.07, 0.06, 8, ck, wd);
                const c = [px + o[0] * 0.1, y0 + 1.08, pz + o[1] * 0.1], RR = 0.2, red = plainM(contrast ? '#ffffff' : '#d83a2a'), wht = plainM(contrast ? '#ffffff' : '#f2eee6');
                for (let i = 0; i < 16; i++) {
                    const a0 = i / 16 * Math.PI * 2, a1 = (i + 1) / 16 * Math.PI * 2;
                    tube(Math.floor(i / 2) % 2 ? wht : red, [c[0] + rt[0] * Math.cos(a0) * RR, c[1] + Math.sin(a0) * RR, c[2] + rt[1] * Math.cos(a0) * RR], [c[0] + rt[0] * Math.cos(a1) * RR, c[1] + Math.sin(a1) * RR, c[2] + rt[1] * Math.cos(a1) * RR], 0.05, 0.05, 6, ck);
                }
                tube(ironM, [px + o[0] * 0.05, y0 + 1.3, pz + o[1] * 0.05], [px + o[0] * 0.1, y0 + 1.27, pz + o[1] * 0.1], 0.012, 0.012, 4, ck);
                return [[px, pz, 0.1]];
            },
            /** A timber hoist: two legs at the quay's edge, its jib out over the water, a crate swinging on its rope. */
            hoist: B => {
                const K = B.hoist, ck = B.ck, wd = woodM(), y = K.y, [apx, apz] = K.apex, [tx, tz] = K.tip, [l0, l1] = K.legs;
                for (const [lx, lz] of K.legs) { tube(wd, [lx, y0, lz], [apx, y, apz], 0.08, 0.07, 8, ck, wd); box(ironM, lx - 0.1, y0, lz - 0.1, lx + 0.1, y0 + 0.04, lz + 0.1, 1, ck); }
                const lerp = (p, t) => [p[0] + (apx - p[0]) * t, y0 + (y - y0) * t, p[1] + (apz - p[1]) * t], b0 = lerp(l0, 0.32), b1 = lerp(l1, 0.32);
                tube(wd, b0, b1, 0.05, 0.05, 6, ck, wd);
                // the winch drum on the brace, its crank
                const dm = [(b0[0] + b1[0]) / 2, b0[1] + 0.12, (b0[2] + b1[2]) / 2], ux = (b1[0] - b0[0]), uz = (b1[2] - b0[2]), ul = Math.hypot(ux, uz) || 1;
                tube(wd, [dm[0] - ux / ul * 0.2, dm[1], dm[2] - uz / ul * 0.2], [dm[0] + ux / ul * 0.2, dm[1], dm[2] + uz / ul * 0.2], 0.1, 0.1, 10, ck, wd);
                const rope = plainM(contrast ? '#ffffff' : '#b89a6a');
                tube(wd, [apx, y - 0.04, apz], [tx, y + 0.04, tz], 0.075, 0.06, 8, ck, wd);
                tube(rope, [apx, y + 0.05, apz], [(apx + tx) / 2, y + 0.42, (apz + tz) / 2], 0.012, 0.012, 4, ck);
                tube(rope, [(apx + tx) / 2, y + 0.42, (apz + tz) / 2], [tx, y + 0.06, tz], 0.012, 0.012, 4, ck);
                tube(wd, [(apx + tx) / 2, y - 0.02, (apz + tz) / 2], [(apx + tx) / 2, y + 0.42, (apz + tz) / 2], 0.03, 0.025, 6, ck);
                sphere(wd, tx, y - 0.13, tz, 0.09, ck, 1, 1.3);
                tube(rope, [tx, y - 0.1, tz], dm, 0.014, 0.014, 4, ck);
                const ropeL = 1.15, cs = 0.27, Pt = part(tx, y - 0.2, tz), cm = mat(kit.crate || null, '#8a6a40');
                const top = y - 0.2 - ropeL - 0.18;
                tube(Pt.m(rope), [tx, y - 0.2, tz], [tx, y - 0.2 - ropeL, tz], 0.015, 0.015, 5, ck);
                for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) tube(Pt.m(rope), [tx, y - 0.2 - ropeL, tz], [tx + sx * cs * 0.85, top, tz + sz * cs * 0.85], 0.009, 0.009, 4, ck);
                box(Pt.m(cm), tx - cs, top - 2 * cs, tz - cs, tx + cs, top, tz + cs, 2 * cs, ck, { local: true, bottom: true });
                const g = Pt.done();
                lmParts.push({ tick: (t, dt, calm) => { const k = calm ? 0.25 : 1; g.rotation.set(Math.sin(t * 1.25) * 0.05 * k, Math.sin(t * 0.4) * 0.15 * k, Math.sin(t * 1.25 + 1.2) * 0.06 * k); } });
                return [[l0[0], l0[1], 0.1], [l1[0], l1[1], 0.1]];
            },
            /** A spring out of the rock at its wall: rocks heaped to a lip, water pouring from it into a pool, ferns. */
            waterfall: B => {
                const F = B.fall ? B.fall.F : wallFrame(B), ck = B.ck, top = B.fall ? B.fall.top : y0 + Math.min(H - 0.4, 2.4), rk = rockM(), sw = F.wall ? 1 : 0.6;
                const at = (o, r, y) => [F.q[0] + F.O[0] * o + F.R[0] * r * sw, y, F.q[1] + F.O[1] * o + F.R[1] * r * sw];
                const hi = top - y0;
                for (const [o, r, y, s] of [[0.1, -0.62, 0.45, 0.55], [0.12, 0.62, 0.5, 0.55], [0.0, -0.3, 0.95, 0.55], [0.02, 0.35, 1.0, 0.55], [-0.04, -0.5, hi * 0.72, 0.48], [-0.04, 0.5, hi * 0.75, 0.48], [-0.08, 0, hi - 0.3, 0.48], [0.05, -0.85, 0.2, 0.36], [0.05, 0.88, 0.25, 0.36]]) {
                    const p = at(o, r, y0 + y); sphere(rk, p[0], p[1], p[2], s, ck, 1.4, 0.95);
                }
                // the lip the water pours over
                const lip = at(0.36, 0, top - 0.06);
                obox(rk, lip, [F.O[0] * 0.2, 0, F.O[1] * 0.2], [0, 0.07, 0], [F.R[0] * 0.24, 0, F.R[1] * 0.24], ck);
                // its pool
                const pc = at(0.78, 0, 0);
                poolAt(pc[0], pc[2], 0.46, ck, tid + '/floor-shallows', '#3a7a8a', null);
                // the water falling: a moving sheet from the lip into the pool
                // (just in front of the lip's face: in its plane, the water and the rock showed through each other)
                const a = at(0.575, -0.17, 0), b = at(0.575, 0.17, 0);
                flowSheet([a[0], a[2]], [b[0], b[2]], top - 0.02, y0 + 0.03, tid + '/floor-shallows');
                // ferns
                const fern = plainM(contrast ? '#ffffff' : '#4a8a36');
                for (const [o, r, y, l] of [[0.35, -0.75, 0.6, 0.4], [0.35, 0.78, 0.7, 0.42], [0.25, -0.55, hi * 0.8, 0.32], [0.28, 0.6, hi * 0.82, 0.3]]) {
                    const p = at(o, r, y0 + y);
                    for (let i = 0; i < 5; i++) { const ang = i / 5 * Math.PI * 2; tube(fern, p, [p[0] + Math.cos(ang) * l, p[1] + l * 0.35, p[2] + Math.sin(ang) * l], 0.035, 0.008, 4, ck); }
                }
                return [];
            },
            /** A stone pillar against the wall, water seeping from a crack down its face into a bucket. */
            seep: B => {
                const F = B.seep ? B.seep.F : wallFrame(B), pc = B.seep ? B.seep.pc : 0, ck = B.ck, sm = stoneM(), at = (o, r, y) => [F.q[0] + F.O[0] * o + F.R[0] * r, y, F.q[1] + F.O[1] * o + F.R[1] * r];
                const c = at(pc, 0, 0);
                cyl(sm, c[0], c[2], 0.4, y0, y0 + 0.16, 14, 2, ck, sm);
                tube(sm, [c[0], y0 + 0.16, c[2]], [c[0], y0 + H - 0.22, c[2]], 0.32, 0.31, 14, ck);
                cyl(sm, c[0], c[2], 0.4, y0 + H - 0.22, y0 + H, 14, 2, ck, null);
                // the crack, wet and dark below it, moss
                const crackY = B.seep ? B.seep.crack : y0 + 1.55, dk = plainM(contrast ? '#000000' : '#1e1c1a'), wet = plainM(contrast ? '#2a2a2a' : '#3a3c3a'), moss = plainM(contrast ? '#ffffff' : '#4f6a34');
                const fp = (r, y, d) => at(pc + Math.sqrt(Math.max(0, 0.098 - r * r)) + (d || 0.006), r, y);
                for (let i = 0; i < 5; i++) { const y1 = crackY + 0.45 - i * 0.11, y2 = y1 - 0.11, r1 = -0.05 + (i % 2) * 0.07, r2 = -0.05 + ((i + 1) % 2) * 0.07; piece(dk, [fp(r1 - 0.015, y1), fp(r1 + 0.015, y1), fp(r2 + 0.015, y2), fp(r2 - 0.015, y2)], ck, 0, null, null); }
                piece(wet, [fp(-0.09, crackY - 0.02, 0.003), fp(0.09, crackY - 0.02, 0.003), fp(0.12, y0 + 0.2, 0.003), fp(-0.12, y0 + 0.2, 0.003)], ck, 0, null, null);
                for (const [r, y, s] of [[-0.2, 0.55, 0.09], [0.18, 0.35, 0.1], [-0.08, 0.25, 0.08], [0.24, 0.9, 0.07]]) { const p = fp(r, y0 + y, -0.02); sphere(moss, p[0], p[1], p[2], s, ck, 1, 0.55); }
                // the bucket under it
                if (B.seep) { const [bx, bz] = B.seep.bucket; bucketAt(bx, bz, ck, '#2c2e2c'); return [[c[0], c[2], 0.4], [bx, bz, 0.24]]; }
                return [[c[0], c[2], 0.4]];
            },
            /**
             * A radar dish on a lattice tower, turning; a red light blinking on a short rod at the platform's corner
             * toward you. The tower lifts the dish's lowest edge over the walls' highest tops, so it turns clear of them
             * all the way round (it once clipped through the walls as it turned: it stood 2.2 m high among 5 m
             * container stacks and 3.4 m rock). The
             * light stands under the dish's sweep (its old rod, up beside the dish, was cut through every turn).
             */
            radar: B => {
                const [x, z] = B.radar, ck = B.ck, met = plainM(contrast ? '#ffffff' : '#d4d8de'), dk = plainM(contrast ? '#ffffff' : '#6a7280');
                // the dish: R0 across its rim, tipped up by tilt, its middle `hub` over the platform, `cup` deep; tipped,
                // its rim dips to `low` over the platform. Outdoors the platform goes up until that clears the walls'
                // highest tops (their ragged rock or hedge tops too) by 0.15 m; never lower than 2.2 m.
                const tilt = 0.6, R0 = 0.72, hub = 0.78, cup = 0.22, low = hub - R0 * Math.cos(tilt) + cup * Math.sin(tilt);
                const ragged = kit.wall.ragged != null ? kit.wall.ragged : (hedge ? 0.28 : 0);
                const th = y0 + Math.max(2.2, look.outdoor ? H + 0.6 * ragged + 0.15 - low : 0);
                const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], at = (sx, sz, y) => { const k = 0.42 - (y - y0) / (th - y0) * 0.28; return [x + sx * k, y, z + sz * k]; };
                for (const [sx, sz] of C) tube(dk, at(sx, sz, y0), at(sx, sz, th), 0.035, 0.03, 6, ck);
                // its bracing: a bay about every 0.7 m up (three on the 2.2 m tower)
                const bays = Math.max(3, Math.round((th - y0 - 0.1) / 0.7)), bayY = b => y0 + 0.1 + (th - y0 - 0.1) * b / bays;
                for (let i = 0; i < 4; i++) for (let b = 0; b < bays; b++) {
                    const ya = bayY(b), yb = bayY(b + 1), [ax, az] = C[i], [bx, bz] = C[(i + 1) % 4];
                    tube(dk, at(ax, az, ya), at(bx, bz, yb), 0.012, 0.012, 4, ck);
                    tube(dk, at(ax, az, yb), at(bx, bz, yb), 0.014, 0.014, 4, ck);
                }
                box(dk, x - 0.22, th, z - 0.22, x + 0.22, th + 0.07, z + 0.22, 1, ck, { bottom: true });
                // the head: its mast, the dish tipped up to the sky, the feed out in front of it (all turning)
                const Pt = part(x, th, z), mm = Pt.m(met), dm = Pt.m(dk);
                tube(dm, [x, th + 0.07, z], [x, th + 0.5, z], 0.06, 0.05, 8, ck, dm);
                const A = [Math.cos(tilt), Math.sin(tilt), 0], U = [-Math.sin(tilt), Math.cos(tilt), 0], V = [0, 0, 1], cc = [x + 0.05, th + hub, z];
                const pt = (r, a) => { const d = cup * (r / R0) * (r / R0); return [cc[0] + A[0] * d + (U[0] * Math.cos(a) + V[0] * Math.sin(a)) * r, cc[1] + A[1] * d + (U[1] * Math.cos(a) + V[1] * Math.sin(a)) * r, cc[2] + A[2] * d + (U[2] * Math.cos(a) + V[2] * Math.sin(a)) * r]; };
                for (let i = 0; i < 4; i++) for (let k = 0; k < 18; k++) {
                    const r0 = i / 4 * R0, r1 = (i + 1) / 4 * R0, a0 = k / 18 * Math.PI * 2, a1 = (k + 1) / 18 * Math.PI * 2;
                    piece(mm, [pt(r0, a0), pt(r1, a0), pt(r1, a1), pt(r0, a1)], ck, 0, null, null);
                }
                const feed = [cc[0] + A[0] * 0.62, cc[1] + A[1] * 0.62, cc[2]];
                tube(dm, [x, th + 0.5, z], [cc[0] - A[0] * 0.05, cc[1] - A[1] * 0.05, cc[2]], 0.05, 0.05, 6, ck);
                for (const a of [0, 2.1, 4.2]) tube(dm, pt(R0 * 0.95, a), feed, 0.01, 0.01, 4, ck);
                sphere(dm, feed[0], feed[1], feed[2], 0.05, ck, 1, 1);
                const g = Pt.done();
                lmParts.push({ tick: (t, dt, calm) => { g.rotation.y = t * (calm ? 0.18 : 0.5); } });
                // the light, on the platform's corner toward the square's middle: under the dish's sweep
                const inX = -(DX[B.hd] + DX[B.sd]) / Math.SQRT2, inZ = -(DY[B.hd] + DY[B.sd]) / Math.SQRT2;
                const lx = x + inX * 0.3, lz = z + inZ * 0.3;
                tube(dk, [lx, th + 0.07, lz], [lx, th + 0.2, lz], 0.015, 0.015, 5, ck);
                blinker(lx, th + 0.25, lz, 0.05, '#ff2a1a', 1.6);
                // (for the tests: what the turning head sweeps, as [distance from its axis, height] of points on the dish
                // and its feed; its lowest point; the light's rod)
                const sweep = [];
                const push = p => sweep.push([Math.hypot(p[0] - x, p[2] - z), p[1]]);
                for (let i = 0; i <= 12; i++) for (let k = 0; k < 36; k++) push(pt(i / 12 * R0, k / 36 * Math.PI * 2));
                for (let s = 0; s <= 8; s++) for (const a of [0, 2.1, 4.2]) { const p = pt(R0 * 0.95, a); push([p[0] + (feed[0] - p[0]) * s / 8, p[1] + (feed[1] - p[1]) * s / 8, p[2] + (feed[2] - p[2]) * s / 8]); }
                B.dish = { x: x, z: z, low: th + low, sweep: sweep, rod: [Math.hypot(lx - x, lz - z), th + 0.07, th + 0.3] };
                return C.map(([sx, sz]) => [x + sx * 0.42, z + sz * 0.42, 0.04]);
            },
            /** A launch countdown tower: a striped column of lights stepping up its face, a big red button in its box. */
            countdown: B => {
                const [x, z] = B.count, ck = B.ck, f = B.face, o = [Math.sin(f), Math.cos(f)], rt = [Math.cos(f), -Math.sin(f)], top = y0 + Math.min(H - 0.3, 2.9);
                const dk = plainM(contrast ? '#ffffff' : '#4a5260'), met = plainM(contrast ? '#ffffff' : '#c0c6ce'), yel = plainM(contrast ? '#ffffff' : '#f0c020'), blk = plainM(contrast ? '#000000' : '#1e1e22');
                const P3 = (r, y, d) => [x + rt[0] * r + o[0] * d, y, z + rt[1] * r + o[1] * d];
                for (const [r, d] of [[-0.3, -0.25], [0.3, -0.25], [0.3, 0.2], [-0.3, 0.2]]) tube(dk, P3(r, y0, d), P3(r * 0.7, top, d * 0.7), 0.04, 0.035, 6, ck);
                // the panel of lights facing you
                const pan = P3(0, (y0 + 0.5 + top) / 2, 0.16);
                obox(met, pan, [rt[0] * 0.2, 0, rt[1] * 0.2], [0, (top - y0 - 0.5) / 2, 0], [o[0] * 0.03, 0, o[1] * 0.03], ck);
                const n = 8, cols = ['#3aff5a', '#3aff5a', '#3aff5a', '#c8ff3a', '#ffe03a', '#ffb03a', '#ff7a3a', '#ff3a2a'], lights = [];
                for (let i = 0; i < n; i++) {
                    const y = y0 + 0.62 + i * (top - y0 - 0.85) / (n - 1), M = new THREE.MeshBasicMaterial({ color: contrast ? '#ffffff' : cols[i] });
                    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.03), M), p = P3(0, y, 0.2);
                    mesh.position.set(p[0], p[1], p[2]); mesh.rotation.y = f;
                    root.add(mesh); lights.push({ M: M, on: new THREE.Color(contrast ? '#ffffff' : cols[i]), off: new THREE.Color(contrast ? '#2a2a2a' : cols[i]).multiplyScalar(contrast ? 1 : 0.18) });
                }
                lmParts.push({ tick: t => { const s = Math.floor(t / 0.55) % (n + 3); lights.forEach((L, i) => L.M.color.copy(i < s ? L.on : L.off)); } });
                // hazard stripes up its sides, a beacon on top
                for (let i = 0; i < 6; i++) { const ya = y0 + 0.3 + i * 0.38; for (const s of [-1, 1]) obox(i % 2 ? yel : blk, P3(s * 0.24, ya + 0.17, 0.17), [rt[0] * 0.035, 0, rt[1] * 0.035], [0, 0.17, 0], [o[0] * 0.03, 0, o[1] * 0.03], ck); }
                cyl(met, x, z, 0.16, top, top + 0.05, 12, 1, ck, met);
                blinker(x, top + 0.14, z, 0.08, '#ff3a1a', 1.1);
                // the button box in front: striped, its big red button on top
                const bx = P3(0.28, y0, 0.34);
                box(yel, bx[0] - 0.17, y0, bx[2] - 0.17, bx[0] + 0.17, y0 + 0.82, bx[2] + 0.17, 0.5, ck);
                for (let i = 0; i < 3; i++) box(blk, bx[0] - 0.175, y0 + 0.08 + i * 0.24, bx[2] - 0.175, bx[0] + 0.175, y0 + 0.16 + i * 0.24, bx[2] + 0.175, 1, ck);
                sphere(plainM(contrast ? '#ffffff' : '#e02a1e'), bx[0], y0 + 0.84, bx[2], 0.13, ck, 1, 0.5);
                return [[x, z, 0.35], [bx[0], bx[2], 0.24]];
            },
            /** Two metal posts, glowing caps, a shimmering field between them (it ripples; bright bands rise through it). */
            forcefield: B => {
                const { a, b } = B.field, ck = B.ck, met = plainM(contrast ? '#ffffff' : '#b8c0cc'), dk = plainM(contrast ? '#ffffff' : '#4a5260'), ft = y0 + 2.0;
                for (const [px, pz] of [a, b]) {
                    cyl(dk, px, pz, 0.17, y0, y0 + 0.12, 14, 1, ck, dk);
                    tube(met, [px, y0 + 0.12, pz], [px, ft + 0.12, pz], 0.09, 0.085, 12, ck, met);
                    for (const y of [0.5, 1.1, 1.7]) tube(glow(contrast ? '#ffffff' : '#7fd8ff'), [px, y0 + y, pz], [px, y0 + y + 0.08, pz], 0.095, 0.095, 12, ck);
                    sphere(glow(contrast ? '#ffffff' : '#bff0ff'), px, ft + 0.24, pz, 0.12, ck, 1, 1, true);
                }
                if (contrast) return [[a[0], a[1], 0.17], [b[0], b[1], 0.17]];
                const g = new THREE.BufferGeometry(), y1 = y0 + 0.15;
                g.setAttribute('position', new THREE.Float32BufferAttribute([a[0], y1, a[1], b[0], y1, b[1], b[0], ft, b[1], a[0], ft, a[1]], 3));
                g.setIndex([0, 1, 2, 0, 2, 3]);
                const M = new THREE.MeshBasicMaterial({ color: '#4fb8ff', transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
                root.add(new THREE.Mesh(g, M));
                const bands = [];
                for (let i = 0; i < 3; i++) {
                    const bg = new THREE.BufferGeometry();
                    bg.setAttribute('position', new THREE.Float32BufferAttribute([a[0], 0, a[1], b[0], 0, b[1], b[0], 0.09, b[1], a[0], 0.09, a[1]], 3));
                    bg.setIndex([0, 1, 2, 0, 2, 3]);
                    const bm = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: '#bff4ff', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
                    root.add(bm); bands.push(bm);
                }
                lmParts.push({ tick: (t, dt, calm) => {
                    const k = calm ? 0.35 : 1;
                    M.opacity = 0.3 + Math.sin(t * 7 * k) * 0.06 * k + Math.sin(t * 13.3 * k) * 0.03 * k;
                    bands.forEach((bm, i) => { const f = ((t * 0.45 * k + i / 3) % 1); bm.position.y = y1 + f * (ft - y1 - 0.09); bm.material.opacity = 0.45 * Math.sin(f * Math.PI); });
                } });
                return [[a[0], a[1], 0.17], [b[0], b[1], 0.17]];
            },
            wall: () => {},
            far: () => {}
        };
        for (const B of lmBuilds) {
            const r = LM_BUILDS[B.kind] ? asMain(() => LM_BUILDS[B.kind](B)) : null;
            // (for the tests: what it stands on or hangs from, and the feet of what was built for it, [x, z, r])
            mounts.push({ fork: B.j, landmark: B.j.landmark, mount: B.sp.mount, kind: B.kind, stand: B.st || null, hang: B.hang || null, hold: B.hold || null, parts: Array.isArray(r) ? r : [], dish: B.dish || null });
        }

        // Each square gets a prop in a free corner; long corridors now and then one against a wall.
        for (const c of cells.values()) {
            if (!props.length) break;
            if (c.beyond) continue;         // (the other maze behind the archway is built bare)
            const k = key(c.x, c.y);
            if (c.square && c.kind !== 'niche') {
                const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(q => [c.x * CELL + 2 + q[0] * (2 - c.c - 0.6), c.y * CELL + 2 + q[1] * (2 - c.c - 0.6)]);
                const kind = pick(props);
                const spot = corners.find(p => free(p[0], p[1], 0.9) && clearOfWalk(kind, p[0], p[1]) && api.clear(p[0], p[1]));
                if (spot) { const r = prop(kind, spot[0], spot[1], k); taken.push([spot[0], spot[1], 0.7]); placedProps.push({ kind: kind, x: spot[0], z: spot[1], r: r }); }
            } else if (c.kind === 'path' && rnd() < (kit.propChance == null ? 0.18 : kit.propChance)) {
                const closed = [0, 1, 2, 3].filter(s => !c.open[s]);
                if (!closed.length) continue;
                const s = closed[Math.floor(rnd() * closed.length)], w = 2 - kit.depth - 0.4 - rough;
                const x = c.x * CELL + 2 + DX[s] * w, z = c.y * CELL + 2 + DY[s] * w;
                const kind = pick(props);
                // (never in front of a painting: a vase on its pedestal hid half a portrait)
                const hidesArt = paintings.some(p => Math.hypot(p.x - x, p.z - z) < p.w / 2 + 0.55);
                if (free(x, z, 0.8) && clearOfWalk(kind, x, z) && !hidesArt) { const r = prop(kind, x, z, k, [Math.abs(DY[s]), Math.abs(DX[s])]); taken.push([x, z, 0.6]); placedProps.push({ kind: kind, x: x, z: z, r: r }); }
            }
        }
        let shadeFoot = null;
        if (air) {
            const mark = mat(null, '#120f24', 'contacts'), B = mark.b, count = richness > .8 ? 9 : 6;
            Object.assign(mark.m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
            B.rgba = true;
            function poolAt(x, z, r, y, wide = 1) {
                const point = (u, v, a) => { const i = B.vert(u, y + .002, v, 0, 0, LIT1); B.c.push(a); return i; };
                const mid = point(x, z, .79);
                for (let i = 0; i < count; i++) {
                    const t = i * Math.PI * 2 / count, u = Math.cos(t) * r * wide, v = Math.sin(t) * r;
                    point(x + u * .85, z + v * .85, .52);
                    point(x + u * 1.58 - (sunDir ? sunDir[0] * .26 : 0), z + v * 1.58 - (sunDir ? sunDir[2] * .26 : 0), 0);
                    const a = mid + 1 + i * 2, b = mid + 1 + (i + 1) % count * 2;
                    B.tri(mid, b, a); B.tri(a, b, a + 1); B.tri(a + 1, b, b + 1);
                }
            }
            for (const p of placedProps) poolAt(p.x, p.z, p.r, y0);
            if (FLOOR_LAMPS.includes(lampKind)) for (const l of lamps) if (!l.room) poolAt(l.x, l.z, .34, y0);
            shadeFoot = poolAt;
        }
        if (!contrast && kit.finish && api.density !== 0) {
            const { edge, inlay, vault, accent = '#cdac72' } = kit.finish;
            const amount = api.density == null ? 1 : api.density, fine = amount > 0.6;
            const B = mat(kit.finish.grain || 'castle/mat-marble', '#ffffff', 'finish').b, colours = new Map(), tau = Math.PI * 2;
            const org = lv.campaign && lv.origin ? lv.origin : { x: 0, y: 0 }, ph = placeHash(lv);
            const cellSeed = c => ph ^ Math.imul(c.x + org.x + 53, 73856093) ^ Math.imul(c.y + org.y - 23, 19349663);
            const at = (r, a, h, shade = 1) => [Math.cos(a) * r, Math.sin(a) * r, h, shade];

            function brush(ck, x, z, dx = 1, dz = 0, down = false, base = 0) {
                const y = y0 + (down ? H : base), up = down ? -1 : 1;
                const light = lit(x - dz * 0.32, y, z + dx * 0.32, 0, down ? -0.55 : 1, 0, ck, 1);
                function face(col, pts, gain = 1, side = false) {
                    if (!colours.has(col)) colours.set(col, hex(col));
                    const rgb = colours.get(col), a = pts[0], b = pts[1], c = pts[2];
                    const flip = !side && up * ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > 0;
                    const start = B.p.length / 3;
                    for (const [u, v, h, shade = 1] of pts) {
                        const s = gain * shade * (0.84 + 0.18 * noise(u * 5 + 9.4, v * 7 + h * 2));
                        B.vert(x + dx * u - dz * v, y + up * h, z + dx * v + dz * u, (u + h * 0.65) * 0.86, (v - h) * 0.86,
                            [rgb[0] * light[0] * s, rgb[1] * light[1] * s, rgb[2] * light[2] * s]);
                    }
                    for (let i = 2; i < pts.length; i++) {
                        if (flip) B.tri(start, start + i, start + i - 1);
                        else B.tri(start, start + i - 1, start + i);
                    }
                }
                function rect(col, x0, z0, x1, z1, h, gain) {
                    face(col, [[x0, z0, h], [x1, z0, h], [x1, z1, h], [x0, z1, h]], gain);
                }
                function ring(col, r, w, h, n, phase = 0, gap = 0) {
                    for (let i = 0; i < n; i++) {
                        const a = phase + tau * i / n, b = a + tau / n - gap;
                        face(col, [at(r, a, h), at(r, b, h), at(r - w, b, h, 0.64), at(r - w, a, h, 0.64)], i % 2 ? 0.91 : 1);
                    }
                }
                function coil(x, z, size, h) {
                    const n = fine ? 28 : 18;
                    for (let i = 0; i < n; i++) {
                        const point = (j, s) => {
                            const a = 2 * tau * j / n, r = size * (0.25 + j / n * 0.75 - 0.24 * s);
                            return [x + r * Math.cos(a), z + r * Math.sin(a), h, s ? 0.55 : 1.2];
                        };
                        face('#e1b772', [point(i, 0), point(i + 1, 0), point(i + 1, 1), point(i, 1)], i % 2 ? 1 : 0.8);
                    }
                }
                return { face, rect, ring, coil };
            }

            function weather(P, rr, lo, hi, surface) {
                const { face, rect, coil } = P, d = Math.max(rough, trimD) + 0.025;
                const cloth = surface === 'rug' || surface === 'carpet', masonry = surface === 'flagstones' || surface === 'marble';
                const select = A => A[Math.floor(rr() * A.length)];
                if (edge === 'paint' || edge === 'seam' || (edge === 'bind' && (cloth || masonry))) {
                    const steel = edge === 'seam', paint = edge === 'paint';
                    const trim = cloth ? '#611e29' : steel ? '#243449' : '#493434';
                    if (!paint) rect(trim, lo, d, hi, d + 0.19, 0.007);
                    rect(paint ? '#fff0c1' : accent, lo, d + 0.14, hi, d + 0.17, 0.012);
                    const n = Math.max(1, Math.round((hi - lo) / (paint ? 1.1 : 0.72)));
                    for (let i = 0; i < n; i++) {
                        const a = lo + (hi - lo) * i / n, b = a + (hi - lo) / n, mid = (a + b) / 2;
                        if (steel || paint) {
                            rect(steel ? '#8dabc0' : accent, a + 0.018, d, b - (steel ? 0.018 : 0.18), d + 0.11, 0.012, 0.75 + 0.25 * rr());
                            if (fine && steel && i % 2 === 0) {
                                rect('#243a49', a + 0.07, d + 0.025, a + 0.19, d + 0.078, 0.017);
                                rect('#a0ebf8', a + 0.09, d + 0.039, a + 0.17, d + 0.063, 0.022);
                            } else if (fine && paint) {
                                face('#937658', [[mid, d, 0.017], [mid + 0.17, d, 0.017], [mid + 0.11, d + rr() * 0.08, 0.017]]);
                            }
                        } else if (fine) {
                            face(accent, [[mid - 0.11, d + 0.07, 0.012], [mid, d + 0.012, 0.012],
                                [mid + 0.11, d + 0.07, 0.012], [mid, d + 0.128, 0.012]]);
                        }
                    }
                    return;
                }
                if (rr() > 0.86 * amount) return;
                const u = lo + 0.24 + rr() * (hi - lo - 0.48), v = d + 0.12;
                if (edge === 'leaf' || edge === 'petals' || edge === 'fronds' || edge === 'bloom') {
                    const palette = edge === 'leaf' ? ['#b06136', '#b9aa42', '#a65038', '#8d9c41'] :
                        edge === 'bloom' ? ['#97e6d6', '#8846ac', '#e692c6', '#62bdb4'] :
                        edge === 'petals' ? ['#ffdde0', '#f6cc80', '#d88177', '#93af46'] :
                        ['#9eb84c', '#478451', '#ae7737', '#e1b342'];
                    const count = Math.ceil((5 + rr() * 3) * amount);
                    for (let i = 0; i < count; i++) {
                        const x = u - 0.37 + i * 0.74 / count, z = d + 0.035 + rr() * 0.17;
                        const a = rr() * Math.PI, l = (0.65 + rr() * 0.6) * (edge === 'fronds' ? 0.26 : edge === 'petals' ? 0.11 : 0.18);
                        const du = l * Math.cos(a), dv = l * Math.sin(a), col = select(palette);
                        const stem = [x, z, 0.008, 0.46], tip = [x + du, z + dv, 0.012 + rr() * 0.016, 1.15];
                        for (const s of [-1, 1]) face(col, [stem, [x + du * 0.44 + dv * 0.24 * s, z + dv * 0.44 - du * 0.24 * s, 0.007, 0.72], tip], s === 1 ? 1.2 : 0.8);
                    }
                } else if (edge === 'tar' || edge === 'rope' || edge === 'bind' || surface === 'floorboards' || cloth) {
                    if (edge === 'bind' || cloth) {
                        rect('#492725', lo, d + 0.02, hi, d + 0.06, 0.008);
                        rect(accent, lo, d + 0.07, hi, d + 0.09, 0.008, 0.72);
                    }
                    for (let i = 0; i < (fine ? 5 : 2); i++) {
                        const x = u - 0.25 + rr() * 0.5, z = v + 0.045 * i;
                        face(i % 2 ? '#d7ad82' : '#674333', [[x - 0.27, z, 0.008], [x + 0.16, z + 0.006, 0.008], [x, z + 0.024, 0.008]], 0.6);
                    }
                    if (fine && (edge === 'tar' || edge === 'rope') && rr() < 0.36) coil(u, v + 0.07, 0.18, 0.019);
                } else {
                    if ((edge === 'crack' && surface !== 'straw') || (surface === 'rock' && rr() < 0.5)) {
                        let x = u, z = d;
                        for (let i = 0; i < 4; i++) {
                            const b = x + 0.29 * (rr() - 0.5), t = z + 0.08 + rr() * 0.1, w = 0.008 * (4 - i);
                            face('#302c29', [[x, z, 0.008], [x + w, z, 0.008], [b + w * 0.65, t, 0.008], [b, t, 0.008]]);
                            if (i === 1) face('#38302a', [[b, t, 0.008], [b + 0.18, t + 0.015, 0.008], [b + 0.14, t + 0.03, 0.008]]);
                            x = b; z = t;
                        }
                    }
                    const n = Math.ceil((1 + rr() * 3.5) * amount);
                    for (let i = 0; i < n; i++) {
                        const x = u - 0.48 + i * 0.96 / n, z = v + rr() * 0.21, r = 0.025 + rr() * 0.072;
                        const col = edge === 'ore' && i % 2 ? accent : select(['#9e927e', '#58606a', '#756960', '#b4a9a1']);
                        const peak = [x - r * 0.15, z + r * 0.16, 0.015 + r * 0.14, 1.55];
                        const base = [[x - r, z, 0.008], [x + r * 0.44, z - r * 0.69, 0.008], [x + r, z + r * 0.56, 0.008], [x - r * 0.38, z + r * 0.8, 0.008]];
                        for (let j = 0; j < 4; j++) face(col, [base[j], base[(j + 1) % 4], peak], [0.78, 0.52, 0.42, 0.95][j]);
                    }
                }
            }

            function cove(P, rr, lo, hi) {
                const { face, rect } = P;
                if (vault === 'drip') {
                    if (rr() > 0.56 * amount) return;
                    const x = lo + 0.3 + rr() * (hi - lo - 0.6);
                    for (let i = 0; i < (fine ? 5 : 2); i++) {
                        const u = x + 0.16 * i, v = rough + 0.1 + rr() * 0.24, w = 0.07 + rr() * 0.09;
                        const p = [u + rr() * 0.055, v, Math.min(ceilRough + 0.07 + rr() * 0.24, H - 2.53), 1.75];
                        const rim = [[u - w, v, 0], [u, v + w, 0], [u + w, v, 0], [u, v - w, 0]];
                        for (let j = 0; j < 4; j++) face(j === 0 ? accent : '#7b776a', [rim[j], rim[(j + 1) % 4], p], j === 0 ? 0.85 : 0.43);
                    }
                    return;
                }
                const vent = vault === 'duct', stone = vault === 'vault', ornate = vault === 'gilt';
                const tint = vent ? '#607792' : stone ? '#8b7d68' : ornate ? '#e9c295' : '#825030';
                const profile = vent ? [[0, 0.26], [0.12, 0.175], [0.36, 0.175], [0.47, 0.085], [0.485, 0]] :
                    stone ? [[0, 0.61], [0.14, 0.37], [0.29, 0.2], [0.49, 0.08], [0.74, 0]] :
                    [[0, 0.28], [0.13, 0.23], [0.16, 0.175], [0.3, 0.085], [0.32, 0.045], [0.39, 0]];
                if (lo > -2) lo -= 0.62;
                if (hi < 2) hi += 0.62;
                const n = Math.max(1, Math.round((hi - lo) / (stone ? 1.1 : vent ? 2.1 : 5)));
                for (let i = 0; i < n; i++) {
                    const step = (hi - lo) / n, l = lo + step * i, r = l + step;
                    const gain = 0.74 + 0.24 * rr(), gap = n > 1 ? 0.004 : 0;
                    for (let j = 1; j < profile.length; j++) {
                        const [a, h] = profile[j - 1], [b, t] = profile[j];
                        const col = !stone && j === 2 && (ornate || vault === 'coffer') ? accent : tint;
                        const lf = i === 0 && lo > -2, rt = i === n - 1 && hi < 2;
                        const L = v => l + (lf ? Math.min(v, step - 0.05) : gap), Rg = v => r - (rt ? Math.min(v, step - 0.05) : gap);
                        face(col, [[L(a), a, h, 0.55], [Rg(a), a, h, 0.61], [Rg(b), b, t], [L(b), b, t]], gain * (j % 2 ? 0.69 : 1.17));
                    }
                    if (vent) {
                        const l = lo + step * i + (i === 0 && lo > -2 ? 0.34 : 0);
                        const r = lo + step * (i + 1) - (i === n - 1 && hi < 2 ? 0.34 : 0);
                        rect('#16202d', l + 0.04, 0.145, r - 0.04, 0.33, 0.182);
                        rect('#81dfe9', l + 0.09, 0.255, r - 0.1, 0.31, 0.19, 1.6);
                        if (fine) for (let j = 0; j < 3; j++) rect('#a0aebc', l + 0.09 + j * 0.065, 0.16, l + 0.13 + j * 0.065, 0.235, 0.19);
                    }
                }
            }

            function centre(P, rr, threshold) {
                const { face, rect, ring } = P, roll = rr(), variation = Math.floor(roll * 4);
                const dark = ['#223740', '#5e3130', '#473247', '#344339'][variation];
                const cream = ['#e6c590', '#d3a478', '#d8b77e', '#dfc7a1'][variation];
                const phase = variation * tau / 16, n = fine ? 24 : 12;
                function diamond(u, v, w, d, col, h) {
                    face(col, [[u - w, v, h, 0.67], [u, v - d, h], [u + w, v, h, 1.1], [u, v + d, h]]);
                }
                if (threshold) {
                    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
                        diamond(sx * 1.235, sz * 1.235, 0.135, 0.135, dark, 0.014);
                        if (fine) diamond(sx * 1.235, sz * 1.235, 0.079, 0.079, accent, 0.024);
                    }
                    return;
                }
                if (inlay === 'rug' || inlay === 'hatch') {
                    const textile = inlay === 'rug', w = textile ? 1.14 : 0.86, h = textile ? 1.24 : 0.71;
                    const dye = textile ? ['#883044', '#25505c', '#763455', '#8a2928'][variation] : '#543224';
                    if (textile) rect(dye, -w, -h, w, h, 0.007);
                    for (const s of [-1, 1]) {
                        const trim = textile ? '#3c2429' : '#493426';
                        rect(trim, s * w, -h, s * (w - 0.14), h, 0.011);
                        rect(trim, -w + 0.14, s * h, w - 0.14, s * (h - 0.14), 0.011);
                        rect(accent, s * (w - 0.02), -h + 0.02, s * (w - 0.045), h - 0.02, 0.015);
                        rect(accent, -w + 0.045, s * (h - 0.02), w - 0.045, s * (h - 0.045), 0.015);
                        if (textile && fine) {
                            for (let i = -6; i <= 6; i++) {
                                diamond(s * (w - 0.092), i * 0.17, 0.033, 0.062, cream, 0.015);
                                diamond(i * 0.157, s * (h - 0.092), 0.057, 0.033, cream, 0.015);
                            }
                            for (let i = -16; i <= 16; i++) rect(cream, i * 0.067 - 0.014, s * h, i * 0.067 + 0.014, s * (h + 0.05 + rr() * 0.04), 0.011, 0.74);
                        } else if (!textile) {
                            rect('#342d2b', s * 0.47, -h + 0.06, s * 0.58, h - 0.06, 0.015);
                            for (const z of [-0.53, -0.27, 0.27, 0.53]) diamond(s * 0.525, z, 0.03, 0.035, cream, 0.019);
                        }
                    }
                    if (!textile) {
                        for (let i = -2; i <= 2; i++) rect('#3e2a21', -w + 0.14, i * 0.21, w - 0.14, i * 0.21 + 0.012, 0.007);
                        ring('#b68c51', 0.22, 0.039, 0.018, 12);
                        return;
                    }
                    diamond(0, 0, 0.94, 1.05, accent, 0.011);
                    diamond(0, 0, 0.89, 1.0, dark, 0.015);
                    if (fine) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
                        diamond(sx * 0.75, sz * 0.83, 0.15, 0.19, cream, 0.012);
                        diamond(sx * 0.75, sz * 0.83, 0.08, 0.11, dark, 0.016);
                    }
                } else if (inlay === 'pad' || inlay === 'hub') {
                    const station = inlay === 'hub';
                    if (station) ring('#25394e', 1.07, 0.39, 0.007, 8, tau / 16);
                    ring(station ? '#839ab2' : '#e5dac1', 1.04, 0.077, 0.012, 8, tau / 16, 0.051);
                    ring(accent, 0.835, 0.08, 0.012, fine ? 16 : 8, tau / 16, 0.077);
                    if (fine && station) for (const s of [-1, 1]) for (let i = -variation; i <= variation; i++)
                        rect('#557790', i * 0.11 - 0.032, s * 1.045, i * 0.11 + 0.032, s * 1.18, 0.007);
                    return;
                } else if (inlay === 'drain') {
                    const r = 0.41 + 0.04 * variation;
                    face('#251f1e', Array.from({ length: 12 }, (_, i) => at(r, tau * i / 12, 0.008)));
                    ring('#78624a', r + 0.14, 0.16, 0.013, 12, 0, 0.013);
                    for (let i = -3; i <= 3; i++) {
                        const x = r * i * 0.253, h = Math.sqrt(r * r - x * x);
                        rect('#706154', x - 0.026, -h, x + 0.026, h, 0.017);
                        if (fine) rect('#b19677', x - 0.024, -h, x - 0.012, h, 0.021);
                    }
                    for (const s of [-1, 1]) rect('#60513f', -r, s * 0.17, r, s * 0.22, 0.024);
                    return;
                } else if (inlay === 'tide') {
                    const steps = fine ? 36 : 18;
                    for (let i = 0; i < steps; i++) {
                        const p = (i, k) => at((0.09 + 0.76 * (i / steps) ** 1.6) * k, phase + 2 * tau * i / steps, 0.004, k);
                        face(i % 3 ? '#af9872' : cream, [p(i, 0.49), p(i + 0.91, 0.49), p(i + 0.91, 1), p(i, 1)]);
                    }
                    return;
                } else if (inlay === 'rose') {
                    ring(dark, 0.86, 0.185, 0.007, n);
                    ring(accent, 0.83, 0.04, 0.011, n);
                    if (fine) ring(cream, 0.753, 0.042, 0.011, n, 0, 0.103);
                    face(dark, Array.from({ length: n }, (_, i) => at(0.675, i * tau / n, 0.007, 1.3)));
                    for (let i = 0; i < 8; i++) {
                        const a = phase + i * tau / 8, r = i % 2 ? 0.41 : 0.65;
                        for (const s of [-1, 1]) face(accent, [at(0.05, a, 0.014), at(0.21, a + s * 0.37, 0.014, 0.54), at(r, a, 0.014)], s === 1 ? 1.05 : 0.64);
                    }
                    ring(cream, 0.137, 0.032, 0.019, 12);
                    diamond(0, 0, 0.081, 0.081, dark, 0.019);
                    return;
                } else if (inlay === 'mosaic') {
                    const sides = edge === 'bloom' ? 6 : 8;
                    for (let j = 0; j < (fine ? 3 : 2); j++) {
                        const r = 0.88 - 0.248 * j, step = tau / sides;
                        for (let i = 0; i < sides; i++) {
                            if (rr() < 0.15) continue;
                            const a = phase + step * (i + (j % 2) * 0.5) + 0.022, b = a + step - 0.055;
                            const tile = j === 1 ? accent : dark;
                            face(tile, [at(r, a, 0.004), at(r, b, 0.004), at(r - 0.168, b, 0.004, 0.47), at(r - 0.168, a, 0.004, 0.56)], 0.54 + rr() * 0.53);
                            if (j === 0 && fine) face(accent, [at(r - 0.09, a + 0.112, 0.014), at(r - 0.09, b - 0.112, 0.014), at(r - 0.131, (a + b) * 0.5, 0.014)], 0.75);
                        }
                    }
                    return;
                } else if (inlay === 'garden') {
                    ring(dark, 0.87, 0.09, 0.007, n, phase, 0.047);
                    ring(cream, 0.743, 0.035, 0.007, n, phase);
                    const count = 6 + variation;
                    for (let i = 0; i < count; i++) {
                        const a = phase + i * tau / count, end = at(0.69, a, 0.014);
                        const tint = i % 2 ? '#8d7352' : '#74764e';
                        for (const s of [-1, 1]) {
                            const inner = at(0.16, a, 0.014, 0.54);
                            face(tint, [inner, at(0.38, a + 0.31 * s, 0.014), at(0.59, a + 0.22 * s, 0.014), end], s > 0 ? 1.13 : 0.79);
                            if (fine) face(cream, [at(0.16, a, 0.02), at(0.47, a + 0.084 * s, 0.02), at(0.634, a, 0.02)]);
                        }
                    }
                    face(accent, Array.from({ length: 10 }, (_, i) => at(0.157, i * tau / 10, 0.012)));
                    return;
                } else return;
                for (let i = 0; i < 4; i++) {
                    const a = i * tau / 4;
                    for (const s of [-1, 1]) face(cream, [at(0.14, a, 0.019), at(0.36, a + s * 0.34, 0.019, 0.71), at(0.74, a, 0.019)], s > 0 ? 1 : 0.69);
                    const c = a + tau / 8;
                    face(accent, [at(0.19, c, 0.019), at(0.32, c + 0.25, 0.019), at(0.457, c, 0.019), at(0.32, c - 0.25, 0.019)]);
                }
                diamond(0, 0, 0.118, 0.118, cream, 0.019);
            }

            function fitting(ck, x, z, w, d, base, h, kind) {
                const book = kind === 'book', table = kind === 'table', metal = edge === 'paint' || edge === 'seam';
                const rim = metal ? '#445a73' : '#573526';
                for (let i = 0; i < 4; i++) {
                    const { face } = brush(ck, x, z, DX[i], DY[i], false, base);
                    const a = i % 2 ? w : d, b = i % 2 ? d : w;
                    function plate(col, u0, u1, v, y1, y2) {
                        face(col, [[u0, v, y1, 0.49], [u1, v, y1, 0.61], [u1, v, y2], [u0, v, y2, 0.89]], 0.87, true);
                    }
                    if (book) {
                        if (i !== 1) plate('#e8cfa1', -a + 0.008, a - 0.008, b + 0.004, 0.007, h - 0.007);
                        else for (const s of [-1, 1]) plate(accent, s * 0.55 * a - 0.009, s * 0.55 * a + 0.009, b + 0.004, 0.003, h - 0.003);
                    } else if (table) {
                        plate('#633620', -a, a, b, -0.13, 0);
                        plate(accent, -a, a, b + 0.006, -0.036, -0.021);
                    } else {
                        for (const s of [-1, 1]) {
                            const u = s * a * 0.74;
                            plate(rim, u - 0.034, u + 0.034, b + 0.007, 0.01, h - 0.01);
                            plate(metal ? '#abbcc6' : '#ae8357', u - 0.016, u + 0.016, b + 0.012, h - 0.108, h - 0.076);
                        }
                        plate(rim, -a, a, b + 0.011, 0.035, 0.092);
                        if (fine) plate(rim, -a, a, b + 0.016, h - 0.065, h - 0.025);
                    }
                }
            }
            function polish(pr, ck, rr) {
                const { kind, x, z, r } = pr;
                const { face, ring, coil, rect } = brush(ck, x, z);
                function band(r0, r1, bottom, top, col, count = 12, phase = 0) {
                    for (let i = 0; i < count; i++) {
                        const a = phase + i * tau / count, b = a + tau / count;
                        face(col, [at(r0, a, bottom, 0.5), at(r1, a, top), at(r1, b, top), at(r0, b, bottom, 0.5)],
                            0.81 + 0.31 * Math.cos(a + 0.84), true);
                    }
                }
                if (kind === 'barrels') {
                    const metal = edge === 'paint' || edge === 'seam', iron = metal ? '#727e85' : '#3f3935';
                    band(0.329, 0.332, 0.851, 0.958, iron);
                    band(0.33, 0.325, 0.015, 0.084, iron);
                    ring(iron, 0.332, 0.04, 0.958, 12);
                    if (!metal) {
                        for (let i = -2; i <= 2; i++) {
                            const d = i * 0.107, w = Math.sqrt(0.295 ** 2 - d * d);
                            rect('#2c1d17', -w, d - 0.006, w, d + 0.006, 0.954);
                        }
                        if (fine && (edge === 'rope' || edge === 'tar')) coil(0, 0, 0.245, 0.963);
                    } else ring(accent, 0.094, 0.029, 0.955, 8);
                } else if (kind === 'crates') fitting(ck, x, z, r / 1.15, r / 1.15, 0, 2 * r / 1.15, 'crate');
                else if (kind === 'table') fitting(ck, x, z, 0.55, 0.38, 0.69, 0.05, 'table');
                else if (kind === 'pedestal') {
                    const dye = ['#4579a0', '#487f76', '#94565e', '#77659e'][Math.floor(rr() * 4)];
                    band(0.113, 0.156, 1.067, 1.125, accent);
                    band(0.156, 0.2, 1.125, 1.225, dye);
                    band(0.2, 0.199, 1.225, 1.25, accent);
                    band(0.199, 0.17, 1.25, 1.34, dye);
                    band(0.17, 0.077, 1.34, 1.418, dye);
                    band(0.077, 0.07, 1.418, 1.495, dye);
                    band(0.07, 0.103, 1.495, 1.556, accent);
                    band(0.103, 0.103, 1.556, 1.607, dye);
                    ring(accent, 0.103, 0.024, 1.607, 12);
                    face('#271b25', Array.from({ length: 12 }, (_, i) => at(0.08, i * tau / 12, 1.603)));
                } else if (kind === 'topiary' || kind === 'planter') {
                    const round = kind === 'topiary';
                    if (round) {
                        band(0.31, 0.344, 0.421, 0.493, '#8d5540', 10);
                        band(0.344, 0.312, 0.493, 0.561, '#d7bb89', 10);
                    } else band(0.518, 0.52, 0.367, 0.464, accent, 4, tau / 8);
                    const n = Math.floor(19 * amount), phase = rr() * tau;
                    for (let i = 0; i < n; i++) {
                        const a = phase + i * tau / n, h = 0.89 + rr() * 0.23;
                        const tip = at(0.438, a, h + rr() * 0.14 + 0.025);
                        const tint = i % 2 ? '#82a954' : '#608541';
                        face(tint, [at(0.31, a, h - 0.15, 0.35), tip, at(0.427, a + 0.13, h)], 1.2, true);
                        face(tint, [at(0.31, a, h - 0.15, 0.31), at(0.427, a - 0.13, h), tip], 0.74, true);
                        if (i % 7 === 0) {
                            const p = at(0.431, a, h);
                            for (let j = 0; j < 5; j++) {
                                const b = j * tau / 5, c = b + tau / 5;
                                const bud = (t, r) => at(0.456, a + Math.cos(t) * r, h + 0.42 * Math.sin(t) * r);
                                face('#eeb880', [p, bud(c, 0.06), bud(b + tau / 10, 0.13), bud(b, 0.06)], 1.16, true);
                            }
                        }
                    }
                } else if (kind === 'pillar') {
                    band(0.282, 0.292, 0.245, 0.313, accent);
                    band(0.292, 0.27, 0.313, 0.341, '#584a3e');
                }
            }
            for (const m of lmBuilds) if (m.kind === 'coop') {
                const { face } = brush(m.ck, m.hold[0], m.hold[2]), rr = seeded(cellSeed(m.j) ^ 0x5a77);
                for (let i = 0; i < 75 * amount; i++) {
                    const a = rr() * tau, r = rr() ** 0.65 * 0.31, x = r * Math.cos(a), z = r * Math.sin(a);
                    const d = rr() * tau, dx = Math.cos(d), dz = Math.sin(d), l = 0.032 + rr() * 0.073;
                    const h = 0.009 + rr() * 0.012;
                    face(i % 3 ? '#eac371' : '#aa722e', [[x - dx * l, z - dz * l, h], [x + dz * 0.012, z - dx * 0.012, h + 0.005, 1.3],
                        [x + dx * l, z + dz * l, h - 0.003], [x - dz * 0.012, z + dx * 0.012, h, 0.65]]);
                }
            }
            const eligible = c => c && !c.beyond && (c.kind === 'path' || c.square && c.kind !== 'niche');
            for (const [k, c] of cells) {
                if (!(c.kind === 'path' || c.square && c.kind !== 'niche')) continue;
                const x = c.x * CELL + 2, z = c.y * CELL + 2, seed = cellSeed(c), w = 2 - c.c;
                if (inlay && c.square) centre(brush(k, x, z), seeded(seed ^ 0x6465aa), c.kind !== 'junction' || c.join != null);
                for (let s = 0; s < 4; s++) {
                    if (c.open[s]) continue;
                    const dx = -DY[s], dz = DX[s], ax = x + DX[s] * w, az = z + DY[s] * w;
                    const lo = !c.square && c.open[(s + 3) % 4] ? -2 : -w + 0.62;
                    const hi = !c.square && c.open[(s + 1) % 4] ? 2 : w - 0.62;
                    if (hi - lo < 0.62) continue;
                    const rr = seeded(seed ^ Math.imul(s + 41, 83492791));
                    if (vault && ceil && (fine || rr() < amount)) cove(brush(k, ax, az, dx, dz, true), rr, lo, hi);
                    if (edge && !c.square) weather(brush(k, ax, az, dx, dz), rr, lo, hi, surfaceAt && surfaceAt.get(k));
                }
            }
            if (fine) {
                for (const p of placedProps) {
                    const k = key(Math.floor(p.x / CELL), Math.floor(p.z / CELL)), c = cells.get(k);
                    if (eligible(c)) polish(p, k, seeded(cellSeed(c) ^ 0x74ef84));
                }
                for (const p of finishPieces) if (eligible(cells.get(p.ck))) fitting(p.ck, p.x, p.z, p.w, p.d, p.y, p.h, p.book ? 'book' : 'crate');
            }
        }

        // --- the open ground (kit.grounds): what stands out there ---------------------------------------------------
        // Reasonable spots to see outward from. A clearing seen over a low wall is never a
        // bare floor: now and then one of the place's own things stands in it (grounds.dress: a bush, a boulder, a broken
        // column, a stack of crates), well inside its cell, never against a wall. Chosen by the place's own cell numbers,
        // so both mazes of a campaign place put the same things in the cells they share.
        const dressed = [];             // { kind, x, z, r, cell } (tests: on open ground, inside its cell)
        if (GR && !HB && ground && GR.dress && GR.dress.length) {
            const org = lv.campaign && lv.origin ? lv.origin : { x: 0, y: 0 }, ph = placeHash(lv);
            const yG = groundY;
            // (never in a yard's or a view's open ground: what you look out at there is the scene)
            const sceneOpen = new Set();
            const keepOf = (ss, dx, dy) => {
                for (const s of ss || []) {
                    const st = sceneSetting(th, kit, s.id), keep = st && st !== 'room' && NMM.Decorator.KEEP[st];
                    if (!keep) continue;
                    const px = -DY[s.dir], py = DX[s.dir];
                    sceneOpen.add(key(s.x + dx, s.y + dy));
                    for (const [t, u] of keep) sceneOpen.add(key(s.x + dx + DX[s.dir] * t + px * u, s.y + dy + DY[s.dir] * t + py * u));
                }
            };
            keepOf(lv.sights, 0, 0);
            if (beyond) keepOf(beyond.level.sights, beyond.dx, beyond.dy);
            for (const [k, v] of ground) {
                if (v !== OPEN || sceneOpen.has(k)) continue;
                const [gx, gy] = k.split(',').map(Number);
                const R = seeded(Math.imul(gx + org.x + 1013, 73856093) ^ Math.imul(gy + org.y + 2027, 19349663) ^ ph);
                if (R() >= (GR.dressChance == null ? 0.5 : GR.dressChance)) continue;
                const kind = GR.dress[Math.floor(R() * GR.dress.length)];
                const x = gx * CELL + 1.2 + R() * 1.6, z = gy * CELL + 1.2 + R() * 1.6;
                if (!free(x, z, 0.8) || inEndArea(x, z, 0.8)) continue;
                const r = prop(kind, x, z, null, null, yG, R);
                taken.push([x, z, r]);
                dressed.push({ kind: kind, x: x, z: z, r: r, cell: k });
            }
        }
        // --- the land round the maze (js/render/land.js: look.kit.land): trees, rocks, ruins out to the haze -----------
        const vista = !contrast && OUT && OUT.scene && placedOverlooks.length;
        if (vista && !kit.land) kit.land = { scene: OUT.scene };
        const land = (outsideDrawn && look.outdoor || vista) && NMM.Land && NMM.Land.build ? NMM.Land.build({
            THREE: THREE, root: root, level: lv, theme: th, look: look, kit: kit, contrast: contrast, density: api.density, tex: api.tex,
            light: (x, y, z, nx, ny, nz, ao) => {
                const c = litOr(x, y, z, nx, ny, nz, '-', ao);
                if (air && air.bounce) for (let i = 0; i < 3; i++) c[i] += skylight[i] * air.bounce * (.84 + .36 * ny);
                return c;
            }, pathY: y0, cells: cells, ground: ground,
            OPEN: OPEN, MASS: MASS, island: island, beyond: beyond, spots: spots, free: free, inEndArea: inEndArea, overlooks: placedOverlooks
        }) : null;
        if (shadeFoot && OUT && OUT.ground && land) {
            for (const p of dressed) shadeFoot(p.x, p.z, p.r, groundY);
            for (const p of land.placed) {
                if (p.len || p.zone === 'far' || p.zone === 'shore' || p.r < .32 || p.kind === 'wash') continue;
                const r = Math.min(2.7, p.r);
                if (p.zone === 'sea' || OUT.water || OUT.waterTint) shadeFoot(p.x, p.z, r * .72, p.y, 1.4);
                else shadeFoot(p.x, p.z, r * .96, p.y, 1.1);
            }
        }
        if (air && richness > .55 && wash.size) {
            const daylight = mat(null, air.fill || '#c4e5ff', 'daylight');
            const B = daylight.b;
            B.rgba = true;
            Object.assign(daylight.m, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
            daylight.m.forceSinglePass = true;
            for (const f of wash.values()) {
                const [x, z, X, Z, nx, nz] = f;
                const h = OV.top - .084, len = Math.hypot(X - x, Z - z);
                const ray = (u, v, k) => {
                    const gap = v * .95;
                    const dx = (u - .5) * len * (1 + v * .14) + v * .4;
                    const p = B.vert((x + X) / 2 + nz * dx + nx * gap, y0 + h - v * (h - .08), (z + Z) / 2 - nx * dx + nz * gap, u, v, LIT1);
                    B.c.push(k);
                    return p;
                };
                for (const [l, r] of [[.04, .48], [.52, .96]]) {
                    const w = r - l;
                    for (let j = 0; j <= 2; j++) for (let i = 0; i < 5; i++) {
                        const p = ray(l + w * i / 4, j * .5, [.105, .042, 0][j] * [0, .61, 1, .76, 0][i]);
                        if (j && i) { B.tri(p - 6, p - 1, p); B.tri(p - 6, p, p - 5); }
                    }
                }
            }
        }
        // --- the rooms: a doorway in the path's wall, a roof outdoors, their lamp, their furniture --------------------
        // Furniture stands along the side walls (|u| from about 1.3 out), in the half of the room seen through the doorway,
        // never in front of the scene at the back; only flat things (a rug, a mat) lie in the middle.
        const metalRoom = !!(kit.door && kit.door.metal);
        const COL = c => mat(null, contrast ? '#ffffff' : c);
        const frameM = metalRoom ? COL('#8f9aa6') : woodM();
        const roomCeilM = look.outdoor ? mat(RM.ceil || null, contrast ? '#000000' : '#d6d2ca') : null;
        const roomTopM = look.outdoor ? mat((GR && GR.top) || kit.wall.mat, PLAIN.wall) : null;
        const placedRooms = [];         // { kind, cell, sight, parts: [[u0, u1, v0, v1, ya, yb]], light, door, lamp, walkin } (tests)
        // The walk-in rooms' furnishings (js/render/room.js furnish), as the rooms are now (api.walkin(s, def): { visit,
        // item }; without it, as they are before anything is taken): refurnish builds them again when that changes.
        const walkins = [];
        const itemArt = id => { const it = NMM.Errands && NMM.Errands.item ? NMM.Errands.item(tid, id) : null; return it && it.art ? it.art.replace(tid + '/', '') : null; };
        function furnishIn(wk) {
            const R = wk.R, now = (api.walkin && api.walkin(R.s, R.walkin)) || {};
            const f = NMM.Room.furnish({ tid: tid, def: R.walkin, look: look, contrast: contrast, calm: !!api.calm, item: now.item || itemArt, visit: now.visit || null, w: 2 * wk.iw, d: 2 * wk.iw, h: roomH });
            wk.group = f ? f.group : null;
            wk.parts = [];
            if (!f) return;
            // (the room's frame, x across and z toward the doorway, turned to face the path)
            f.group.position.set(R.cx, y0, R.cz);
            f.group.rotation.y = Math.atan2(-DX[R.d], -DY[R.d]);
            root.add(f.group);
            wk.parts = f.parts.map(p => [p[0], p[1], -p[3], -p[2], y0 + p[4], y0 + p[5]]);
        }
        const BOOKS = ['#7a2a22', '#2a4a6a', '#2f5a34', '#8a6a2a', '#5a2a5a', '#a0522d', '#c8b48a', '#3a3a5a'];
        const pickOf = (rr, a) => a[Math.floor(rr() * a.length)];
        const ROOMS = (function () {
            const wood = () => woodM(), metal = () => COL('#9aa3ad'), dark = () => COL('#26282c');
            /** A shelf unit against side sg's wall from v0 to v1, filled: books, jars, bottles (glowing), boxes, folded. */
            function shelves(F, sg, v0, v1, fill, tall) {
                const { B, Cy, rr, iw } = F, U = a => sg * a;
                const fm = metalRoom ? metal() : wood();
                const hgt = tall ? Math.min(roomH - 0.3, 2.7) : 1.95, d0 = iw - 0.42, kt = kit.trim ? y0 + (kit.trim.h || 0) : null;
                B(fm, U(iw - 0.03), U(iw), v0, v1, y0, y0 + hgt);                                         // its back
                B(fm, U(d0), U(iw - 0.03), v0, v0 + 0.04, y0, y0 + hgt);                                  // its ends
                B(fm, U(d0), U(iw - 0.03), v1 - 0.04, v1, y0, y0 + hgt);
                const n = tall ? 5 : 4, gap = (hgt - 0.1) / n;
                for (let i = 0; i <= n; i++) {
                    const by = y0 + 0.06 + i * gap;
                    B(fm, U(d0), U(iw - 0.03), v0 + 0.04, v1 - 0.04, by - 0.03, by);                     // a board
                    if (i === n) break;
                    let v = v0 + 0.07;
                    while (v < v1 - 0.1) {
                        if (fill === 'books') {
                            const bw = 0.035 + rr() * 0.04, bh = Math.min(gap - 0.06, 0.2 + rr() * 0.12), bd = 0.2 + rr() * 0.08;
                            if (v + bw > v1 - 0.06) break;
                            if (rr() < 0.06) { v += 0.08; continue; }                                    // a gap
                            // (a book within a few millimetres as tall as the kerb along the wall behind: a little taller, clear of it)
                            const bt = kt != null && Math.abs(by + bh - kt) < 0.004 ? by + bh + 0.008 : by + bh;
                            B(COL(pickOf(rr, BOOKS)), U(iw - 0.04 - bd), U(iw - 0.04), v, v + bw, by, bt);
                            v += bw + 0.004;
                        } else if (fill === 'jars' || fill === 'bottles') {
                            const jar = fill === 'jars', r = jar ? 0.05 + rr() * 0.03 : 0.035 + rr() * 0.015, h = jar ? 0.1 + rr() * 0.1 : 0.14 + rr() * 0.08;
                            if (v + 2 * r > v1 - 0.06) break;
                            const c = jar ? pickOf(rr, ['#c8a070', '#8a5a3a', '#d8d0b8', '#6a8a6a', '#b0603a']) : pickOf(rr, ['#ff5fd0', '#5fffb0', '#5fc8ff', '#ffd25f', '#b07fff']);
                            const m = jar ? COL(c) : glow(c);
                            Cy(m, sg * (iw - 0.2), v + r, r, by, by + h, m, 8);
                            if (!jar) Cy(COL('#7a5232'), sg * (iw - 0.2), v + r, r * 0.45, by + h, by + h + 0.05, null, 6);    // a cork
                            v += 2 * r + 0.06 + rr() * 0.06;
                        } else if (fill === 'boxes') {
                            const bw = 0.16 + rr() * 0.16, bh = Math.min(gap - 0.08, 0.1 + rr() * 0.12);
                            if (v + bw > v1 - 0.06) break;
                            B(COL(pickOf(rr, ['#c84a2a', '#2a6ac8', '#e8b82a', '#5a5a5a', '#3a8a5a'])), U(iw - 0.36), U(iw - 0.06), v, v + bw, by, by + bh);
                            v += bw + 0.05 + rr() * 0.08;
                        } else {    // folded blankets in piles
                            const bw = 0.3 + rr() * 0.08, nn = 2 + Math.floor(rr() * 2);
                            if (v + bw > v1 - 0.06) break;
                            for (let j = 0; j < nn; j++) B(COL(pickOf(rr, ['#c8b090', '#5a7aa8', '#a85a5a', '#e8e0c8', '#6a8a5a'])), U(iw - 0.38), U(iw - 0.06), v, v + bw, by + j * 0.065, by + j * 0.065 + 0.06);
                            v += bw + 0.08;
                        }
                    }
                }
            }
            /** A desk of screens and buttons along side sg's wall (mission control, a ship's bridge). */
            function consoleDesk(F, sg, v0, v1) {
                const { B, rr, iw } = F, U = a => sg * a, mm = metal(), dk = dark();
                B(mm, U(iw - 0.55), U(iw), v0, v1, y0, y0 + 0.72);                                         // the desk
                B(dk, U(iw - 0.6), U(iw), v0, v1, y0 + 0.72, y0 + 0.76);                                   // its top
                B(mm, U(iw - 0.22), U(iw), v0, v1, y0 + 0.76, y0 + 0.86);                                  // the riser
                const n = Math.max(2, Math.round((v1 - v0) / 0.62)), sw = (v1 - v0) / n;
                for (let i = 0; i < n; i++) {
                    const vc = v0 + sw * (i + 0.5), hw = sw * 0.42;
                    B(dk, U(iw - 0.2), U(iw - 0.12), vc - hw - 0.03, vc + hw + 0.03, y0 + 0.86, y0 + 1.32);  // a screen
                    B(glow(pickOf(rr, ['#6fd0ff', '#7fffb0', '#9fb8ff', '#ffd27f'])), U(iw - 0.215), U(iw - 0.2), vc - hw, vc + hw, y0 + 0.9, y0 + 1.28, { flat: true });
                }
                for (let i = 0; i < 6; i++) {    // buttons
                    const v = v0 + 0.1 + rr() * (v1 - v0 - 0.2), u = iw - 0.3 - rr() * 0.22;
                    B(glow(pickOf(rr, ['#ff5a4a', '#5aff7a', '#ffd25a'])), U(u - 0.025), U(u + 0.025), v - 0.025, v + 0.025, y0 + 0.76, y0 + 0.785, { flat: true });
                }
            }
            /** A workbench with a toolbox and a vice, and a pegboard of tools over it. */
            function workbench(F, sg, v0, v1) {
                const { B, rr, iw } = F, U = a => sg * a, wm = metalRoom ? metal() : wood(), dk = dark();
                B(wm, U(iw - 0.6), U(iw), v0, v1, y0 + 0.84, y0 + 0.9);                                    // the top
                for (const v of [v0 + 0.05, v1 - 0.09]) for (const u of [iw - 0.55, iw - 0.09]) B(wm, U(u), U(u + 0.04), v, v + 0.04, y0, y0 + 0.84);
                B(wm, U(iw - 0.55), U(iw - 0.05), v0 + 0.05, v1 - 0.05, y0 + 0.18, y0 + 0.21);              // a shelf under it
                B(COL('#c84a2a'), U(iw - 0.45), U(iw - 0.2), v0 + 0.15, v0 + 0.5, y0 + 0.9, y0 + 1.08);     // a toolbox
                B(COL('#4a5058'), U(iw - 0.5), U(iw - 0.36), v1 - 0.45, v1 - 0.3, y0 + 0.9, y0 + 1.02);     // a vice
                B(COL('#d8c8a0'), U(iw - 0.03), U(iw), v0 + 0.05, v1 - 0.05, y0 + 1.15, y0 + 1.95);         // a pegboard
                for (let i = 0; i < 6; i++) {    // tools hung on it
                    const v = v0 + 0.2 + i * (v1 - v0 - 0.4) / 5, hh = 0.2 + rr() * 0.2;
                    B(dk, U(iw - 0.05), U(iw - 0.03), v - 0.02, v + 0.02, y0 + 1.75 - hh, y0 + 1.75);
                    B(dk, U(iw - 0.05), U(iw - 0.03), v - 0.06, v + 0.06, y0 + 1.71 - hh, y0 + 1.75 - hh);
                }
            }
            /** A sea chest with iron bands. */
            function chest(F, sg, v0) {
                const { B, iw } = F, U = a => sg * a, wm = wood(), im = COL('#2a2622');
                B(wm, U(iw - 0.5), U(iw - 0.04), v0, v0 + 0.85, y0, y0 + 0.5);
                B(wm, U(iw - 0.52), U(iw - 0.02), v0 - 0.02, v0 + 0.87, y0 + 0.5, y0 + 0.56);           // its lid
                for (const v of [v0 + 0.15, v0 + 0.66]) B(im, U(iw - 0.53), U(iw - 0.03), v, v + 0.05, y0 + 0.02, y0 + 0.57);
            }
            /** A row of n tall metal lockers. */
            function lockers(F, sg, v0, n) {
                const { B, iw } = F, U = a => sg * a, mm = metal(), dk = dark();
                for (let i = 0; i < n; i++) {
                    const a = v0 + i * 0.47;
                    B(mm, U(iw - 0.45), U(iw), a, a + 0.45, y0, y0 + 1.9);
                    B(dk, U(iw - 0.455), U(iw - 0.45), a + 0.33, a + 0.37, y0 + 0.9, y0 + 1.1);               // a handle
                    for (const y of [1.55, 1.6, 1.65]) B(dk, U(iw - 0.455), U(iw - 0.45), a + 0.1, a + 0.3, y0 + y, y0 + y + 0.015);   // vents
                }
            }
            /** A rug on the floor (flat: it lies in front of the scene). */
            function rug(F) {
                const { B, rr } = F, c = pickOf(rr, [['#7a2a2a', '#c8a050'], ['#2a3a6a', '#c8b080'], ['#3a5a3a', '#d8c090']]);
                B(COL(c[1]), -1.05, 1.05, -1.35, 0.75, y0, y0 + 0.008);
                B(COL(c[0]), -0.95, 0.95, -1.25, 0.65, y0, y0 + 0.012);
            }
            /** Two paintings in gold frames on side sg's wall: the place's own paintings where it has them (the Portrait
             *  Hall's parlours: pickPainting), else plain skies over plain lands. */
            function frames(F, sg) {
                const { B, rr, iw, R } = F, U = a => sg * a, gold = COL('#c8a040');
                for (const vc of [-0.35, 0.75]) {
                    const p = pickOf(rr, [['#8ab4d8', '#5a7a3a'], ['#e0a878', '#4a5a7a'], ['#e8d8a0', '#7a5a3a'], ['#a8c8d8', '#6a7a4a']]);
                    B(gold, U(iw - 0.05), U(iw), vc - 0.34, vc + 0.34, y0 + 1.2, y0 + 2.05);
                    const at = R.P(U(iw - 0.056), vc);
                    const pi = !contrast && PAINTS.length ? pickPainting(at[0], at[1], R.k, q => q.shape === 'bust' || q.shape === 'tall') : -1;
                    if (pi >= 0) { hangPainting(pi, at[0], y0 + 1.625, at[1], -sg * R.px, -sg * R.pz, 0.27, 0.355, R.k); continue; }
                    B(COL(p[0]), U(iw - 0.06), U(iw - 0.05), vc - 0.27, vc + 0.27, y0 + 1.6, y0 + 1.98);
                    B(COL(p[1]), U(iw - 0.06), U(iw - 0.05), vc - 0.27, vc + 0.27, y0 + 1.27, y0 + 1.6);
                }
            }
            /** A tall candlestand with three lit candles. */
            function candelabra(F, u, v) {
                const { B, Cy, R } = F, gm = COL('#c8a040'), wax = COL('#f2e6c8');
                Cy(gm, u, v, 0.16, y0, y0 + 0.05, gm);
                Cy(gm, u, v, 0.03, y0 + 0.05, y0 + 1.25);
                B(gm, u - 0.03, u + 0.03, v - 0.22, v + 0.22, y0 + 1.25, y0 + 1.29);
                for (const dv of [-0.2, 0, 0.2]) {
                    Cy(wax, u, v + dv, 0.025, y0 + 1.29, y0 + 1.45);
                    const p = R.P(u, v + dv);
                    flame(p[0], y0 + 1.45, p[1], 0.035, 0.12);
                }
                const p = R.P(u, v);
                if (!contrast && api.halo) api.halo(p[0], y0 + 1.5, p[1], 0.9, '#ffb860', true);
            }
            /** A gym: a mat on the floor, a rack of weights, a bench. */
            function gym(F) {
                const { B, Cy, iw } = F, sg = F.side, U = a => sg * a, mm = metal(), dk = dark();
                B(COL('#2a6ac8'), -1.0, 0.25, -1.2, 0.7, y0, y0 + 0.04);                                  // a floor mat
                B(mm, U(iw - 0.4), U(iw), -0.5, 0.9, y0, y0 + 0.08);                                       // a weights rack
                B(mm, U(iw - 0.4), U(iw), -0.5, 0.9, y0 + 0.5, y0 + 0.54);
                for (const v of [-0.47, 0.87]) B(mm, U(iw - 0.4), U(iw), v - 0.03, v + 0.03, y0, y0 + 0.54);
                for (let i = 0; i < 4; i++) {    // dumbbells
                    const v = -0.3 + i * 0.35;
                    B(dk, U(iw - 0.3), U(iw - 0.1), v - 0.02, v + 0.02, y0 + 0.6, y0 + 0.64);
                    for (const du of [iw - 0.3, iw - 0.1]) Cy(dk, sg * du, v, 0.06, y0 + 0.54, y0 + 0.7, dk, 8);
                }
                B(COL('#c83a3a'), U(-iw + 0.05), U(-iw + 0.45), -0.4, 0.9, y0 + 0.38, y0 + 0.46);          // a bench
                for (const v of [-0.3, 0.8]) B(mm, U(-iw + 0.2), U(-iw + 0.3), v - 0.03, v + 0.03, y0, y0 + 0.38);
            }
            /** A long planter of greens under a grow light. */
            function planters(F, sg) {
                const { B, Sp, rr, iw } = F, U = a => sg * a, pm = metalRoom ? COL('#e8ecf0') : wood(), soil = COL('#4a3426');
                const leaf = mat(kit.leaf || null, '#4a8a3a');
                B(pm, U(iw - 0.45), U(iw - 0.02), -0.7, 1.0, y0, y0 + 0.5);
                B(soil, U(iw - 0.42), U(iw - 0.05), -0.67, 0.97, y0 + 0.5, y0 + 0.52);
                for (let v = -0.52; v < 0.95; v += 0.28) Sp(leaf, sg * (iw - 0.24), v, y0 + 0.62, 0.14 + rr() * 0.05, 0.8);
                B(COL('#8a9098'), U(iw - 0.03), U(iw), -0.7, 1.0, y0 + 1.38, y0 + 1.52);                   // the grow light's bracket
                B(glow('#ff8ae8'), U(iw - 0.32), U(iw - 0.03), -0.65, 0.95, y0 + 1.4, y0 + 1.45, { flat: true });
            }
            /** A rocky side of a grotto: stalagmites, a rock, crystals where the place has them. */
            function grotto(F, sg) {
                const { R, rr, iw } = F, rm = rockM();
                for (let i = 0; i < 3; i++) {
                    const u = sg * (iw - 0.25 - rr() * 0.2), v = -0.6 + i * 0.6 + rr() * 0.2, h = 0.5 + rr() * 0.8, r = 0.18 + rr() * 0.08, p = R.P(u, v);
                    cone(rm, [p[0], y0, p[1]], [p[0], y0 + h, p[1]], r, 8, R.k);
                    F.parts.push([u - r, u + r, v - r, v + r, y0, y0 + h]);
                }
                F.Sp(rm, sg * (iw - 0.35), 0.95, y0 + 0.05, 0.3, 0.7);
                if (kit.crystal) F.Pr('crystals', sg * (iw - 0.42), -0.25);
            }
            /** A treasure vault's side: heaps of coins and a broken column. */
            function vault(F, sg) {
                const { Sp, Pr, iw } = F, coins = mat(tid + '/floor-coins', '#d8a830');
                Sp(coins, sg * (iw - 0.46), 0.7, y0 - 0.12, 0.45, 0.5);
                Sp(coins, sg * (iw - 0.35), -0.3, y0 - 0.1, 0.35, 0.5);
                Pr('pillar', sg * (iw - 0.46), 0.2);
            }
            /** A cell: a bucket, a chain on the wall, a stool. */
            function cellRoom(F, sg) {
                const { B, Cy, iw } = F, U = a => sg * a, wm = wood(), im = COL('#2a2622');
                Cy(wm, sg * (iw - 0.3), -0.2, 0.17, y0, y0 + 0.3, null, 10);                               // a bucket
                Cy(im, sg * (iw - 0.3), -0.2, 0.175, y0 + 0.24, y0 + 0.27, null, 10);
                for (let i = 0; i < 8; i++) B(im, U(iw - 0.05), U(iw - 0.01), 0.53, 0.57, y0 + 1.0 + i * 0.1, y0 + 1.07 + i * 0.1);   // a chain
                B(im, U(iw - 0.08), U(iw), 0.47, 0.63, y0 + 1.8, y0 + 1.86);                                // its ring
                B(wm, U(-iw + 0.15), U(-iw + 0.55), 0.1, 0.5, y0 + 0.42, y0 + 0.47);                       // a stool
                for (const [du, dv] of [[0.2, 0.15], [0.5, 0.15], [0.35, 0.45]]) B(wm, U(-iw + du - 0.02), U(-iw + du + 0.02), dv - 0.02, dv + 0.02, y0, y0 + 0.42);
            }
            /** A store: crates and a barrel, or sacks and a barrel. */
            function store(F, sg, alt) {
                const { B, Cy, Sp, rr, iw } = F, U = a => sg * a;
                const cm = mat(kit.crate || null, '#8a6a40'), bm = mat(kit.barrel || null, '#7a5232'), tp = COL(kit.barrelTop || '#5a3a22'), sk = COL('#b89a68');
                if (!alt) {
                    B(cm, U(iw - 0.78), U(iw - 0.02), 0.12, 0.88, y0, y0 + 0.76, { local: true, tile: 0.76 });
                    if (rr() < 0.7) B(cm, U(iw - 0.66), U(iw - 0.08), 0.22, 0.8, y0 + 0.76, y0 + 1.34, { local: true, tile: 0.58 });
                    Cy(bm, sg * (iw - 0.36), -0.4, 0.32, y0, y0 + 0.95, tp, 12);
                } else {
                    Sp(sk, sg * (iw - 0.34), 0.5, y0 + 0.22, 0.32, 0.75);
                    Sp(sk, sg * (iw - 0.3), 0.0, y0 + 0.2, 0.28, 0.75);
                    Sp(sk, sg * (iw - 0.34), 0.28, y0 + 0.62, 0.26, 0.75);
                    Cy(bm, sg * (iw - 0.36), -0.55, 0.32, y0, y0 + 0.95, tp, 12);
                }
            }
            /** A ship's galley side: a worktable with a bowl and a loaf, pots hung over it. */
            function galley(F, sg) {
                const { B, Sp, Cy, rr, iw } = F, U = a => sg * a, wm = wood(), im = COL('#2a2622');
                B(wm, U(iw - 0.6), U(iw), -0.6, 0.9, y0 + 0.82, y0 + 0.88);
                for (const v of [-0.55, 0.81]) for (const u of [iw - 0.55, iw - 0.09]) B(wm, U(u), U(u + 0.04), v, v + 0.04, y0, y0 + 0.82);
                Sp(COL('#d8c8a8'), sg * (iw - 0.3), 0.5, y0 + 0.93, 0.13, 0.45);                          // a mixing bowl
                Sp(COL('#c8904a'), sg * (iw - 0.32), -0.15, y0 + 0.95, 0.12, 0.6);                          // a loaf
                B(COL('#a07848'), U(iw - 0.5), U(iw - 0.2), -0.5, -0.32, y0 + 0.88, y0 + 0.9);             // a board
                for (let i = 0; i < 3; i++) Cy(COL(['#c8a070', '#8a5a3a', '#d8d0b8'][i]), sg * (iw - 0.12), 0.1 + i * 0.16, 0.05, y0 + 0.88, y0 + 1.0 + rr() * 0.06, null, 8);
                B(im, U(iw - 0.3), U(iw - 0.26), -0.6, 0.9, y0 + 2.0, y0 + 2.04);                           // a rail
                for (let i = 0; i < 3; i++) {
                    const v = -0.3 + i * 0.45;
                    B(im, U(iw - 0.29), U(iw - 0.27), v - 0.01, v + 0.01, y0 + 1.75, y0 + 2.0);
                    Cy(COL('#a8603a'), sg * (iw - 0.28), v, 0.11, y0 + 1.6, y0 + 1.75, null, 10);           // a copper pot
                }
            }
            return {
                control: F => { consoleDesk(F, 1, -0.7, 1.0); consoleDesk(F, -1, -0.7, 1.0); },
                workshop: F => { workbench(F, F.side, -0.6, 1.0); shelves(F, -F.side, -0.6, 1.0, 'boxes'); },
                store: F => { store(F, F.side, false); store(F, -F.side, true); },
                bunks: F => { if (metalRoom) lockers(F, F.side, -0.6, 3); else chest(F, F.side, -0.35); shelves(F, -F.side, -0.6, 1.0, 'folded'); },
                galley: F => { shelves(F, F.side, -0.6, 1.0, 'jars'); galley(F, -F.side); },
                // (the castle's old kitchen, a walk-in room: its range is the scene, the picture on its hearth: SUPPORTS range)
                kitchen: F => { shelves(F, F.side, -0.6, 1.0, 'jars'); galley(F, -F.side); },
                study: F => { shelves(F, 1, -0.6, 1.0, 'books'); shelves(F, -1, -0.6, 1.0, 'books'); rug(F); },
                library: F => { shelves(F, 1, -0.9, 1.6, 'books', true); shelves(F, -1, -0.9, 1.6, 'books', true); rug(F); },
                potions: F => { shelves(F, F.side, -0.6, 1.0, 'bottles'); shelves(F, -F.side, -0.6, 1.0, 'jars'); },
                parlour: F => { rug(F); frames(F, 1); frames(F, -1); F.Pr('pedestal', F.side * (F.iw - 0.41), -0.55); },
                hall: F => { frames(F, 1); frames(F, -1); candelabra(F, 1.55, 0.1); candelabra(F, -1.55, 0.1); },
                gym: F => gym(F),
                garden: F => { planters(F, 1); planters(F, -1); },
                grotto: F => { grotto(F, 1); grotto(F, -1); },
                vault: F => { vault(F, 1); vault(F, -1); },
                cell: F => cellRoom(F, F.side)
            };
        })();
        for (const R of rooms) {
            const k = R.k, host = cells.get(key(R.s.hx, R.s.hy)), hc = host ? host.c : kit.depth, rc = R.cell.c, w2 = 2 - kit.depth;
            const iw = 2 - rc;                 // the room's half width inside (its walls at u, v = +-iw)
            const rr = seeded(Math.imul(R.cell.x + 7, 92837111) ^ Math.imul(R.cell.y + 3, 689287499) ^ placeHash(lv));
            const parts = [];
            /** A box in the room's frame (u0..u1 across, v0..v1 in, ya..yb up); `furn`: one of its furnishings. */
            const W = (m, u0, u1, v0, v1, ya, yb, tile, opts, furn) => {
                const a = R.P(u0, v0), b = R.P(u1, v1);
                box(m, Math.min(a[0], b[0]), ya, Math.min(a[1], b[1]), Math.max(a[0], b[0]), yb, Math.max(a[1], b[1]), tile || 1, k, opts);
                if (furn) parts.push([Math.min(u0, u1), Math.max(u0, u1), Math.min(v0, v1), Math.max(v0, v1), ya, yb]);
            };
            const F = {
                R: R, rr: rr, iw: iw, parts: parts, side: rr() < 0.5 ? 1 : -1,
                B: (m, u0, u1, v0, v1, ya, yb, opts) => W(m, u0, u1, v0, v1, ya, yb, (opts && opts.tile) || 1, opts, true),
                Cy: (m, u, v, r, ya, yb, cap, segs) => { const p = R.P(u, v); cyl(m, p[0], p[1], r, ya, yb, segs || 10, 1, k, cap); parts.push([u - r, u + r, v - r, v + r, ya, yb]); },
                Sp: (m, u, v, y, r, sy) => { const p = R.P(u, v); sphere(m, p[0], y, p[1], r, k, 1, sy || 1); parts.push([u - r, u + r, v - r, v + r, y - r * (sy || 1), y + r * (sy || 1)]); },
                // (a prop's own footprint where that is less than the room it keeps round it: a column's base, a pedestal's top)
                Pr: (kind, u, v) => { const p = R.P(u, v), r0 = prop(kind, p[0], p[1], k, null, null, rr), r = { pillar: 0.38, pedestal: 0.31 }[kind] || r0; parts.push([u - r, u + r, v - r, v + r, y0, y0 + 1.9]); }
            };
            if (RM.door !== 'cave') {
                // The wall over the doorway (the path's own wall carrying on over it), a door frame round it on the path's
                // side, and a threshold.
                // (5 mm proud of the path's walls: in their plane, the ends of the strips along them showed through it)
                W(wallM, -w2, w2, -2 - hc - 0.005, -2 + rc, y0 + doorH, y0 + H, wt, { bottom: true }, false);
                // (the frame prouder than the path's kerb and panelling rail it stands over: as deep as them, their faces
                // and its were one, in stripes)
                const f0 = -2 - hc - Math.max(0.05, trimD + 0.015, dado && dado.rail ? 0.065 : 0), f1 = -2 - hc;
                // (the jambs up to the head, not through it)
                W(frameM, -w2 - 0.13, -w2, f0, f1, y0, y0 + doorH, 1, null, false);
                W(frameM, w2, w2 + 0.13, f0, f1, y0, y0 + doorH, 1, null, false);
                W(frameM, -w2 - 0.13, w2 + 0.13, f0, f1, y0 + doorH - 0.003, y0 + doorH + 0.13, 1, { bottom: true }, false);     // (its underside 3 mm under the wall's)
                W(frameM, -w2, w2, -2 - hc, -2 + rc, y0, y0 + 0.025, 1, null, false);
            }
            if (look.outdoor || R.walkin) {
                // a roof (it is a building): its ceiling inside, and closed over the top at the walls' height (a walk-in
                // room's ceiling in its own texture, tiled as inside, indoors too)
                const sh = shapes.get(k), wc = R.walkin && (R.walkin.look || {}).ceil;
                const cm = wc ? mat(wc, PLAIN.wall, 'room') : look.outdoor ? roomCeilM : ceilM;
                if (cm) slab(sh.rects[0], y0 + roomH, -1, cm, wc ? 3 : look.outdoor ? 2 : ceil.tile || 2, k, sh.faces, [0.55, 0.9], false, sh.rects);
            }
            if (look.outdoor) {
                slab([R.cell.x * CELL, R.cell.y * CELL, R.cell.x * CELL + CELL, R.cell.y * CELL + CELL], y0 + H + 0.004, 1, roomTopM, kit.wall.tile || 2, k, [], [1, 1], false, []);
            }
            drawLamp(R.lamp, R.light, y0 + roomH);
            const kind = (th.sights[R.s.id] || {}).room || null;
            if (R.walkin) {
                const wk = { R: R, iw: iw, group: null, parts: [] };
                walkins.push(wk);
                furnishIn(wk);
                for (const p of wk.parts) parts.push(p);
            } else if (kind && ROOMS[kind]) ROOMS[kind](F);
            placedRooms.push({ kind: kind, cell: k, sight: R.s.id, parts: parts, light: R.light, door: RM.door, lamp: R.lamp, doorH: RM.door !== 'cave' ? doorH : null, roomH: roomH, walkin: !!R.walkin });
        }

        // Rock roofs: stalactites, well above head height.
        if (ceil && ceil.stalactites) {
            const rm = rockM();
            for (const [k, sh] of shapes) {
                const n = Math.floor(rnd() * 3);
                if (walkinAt.has(k)) continue;
                for (let i = 0; i < n; i++) {
                    const r = sh.rects[0], x = r[0] + 0.4 + rnd() * Math.max(0, r[2] - r[0] - 0.8), z = r[1] + 0.4 + rnd() * Math.max(0, r[3] - r[1] - 0.8);
                    const top = y0 + H + 0.05, len = Math.min(0.3 + rnd() * 0.5, H - ceilRough - 2.35);
                    if (len > 0.15) cone(rm, [x, top, z], [x + 0.03, top - ceilRough - len, z], 0.13 + rnd() * 0.08, 8, k);
                }
            }
        }

        // Simple High Contrast past a built way in or out (endOnward's passage in shadow): every part the dark has
        // darkened past half (hcLit's mark) is drawn black, its white trims, glass and glows too, so through the way
        // you see only black and walk into it, as in the full look. The doorway and its door keep their look.
        const hcDark = contrast && endShades.length ? { m: new THREE.MeshBasicMaterial({ color: '#000000' }), b: new VBatch() } : null;
        if (hcDark) for (const m of Object.values(mats).concat(Object.values(glows))) {
            const B = m.b, keep = [], sh = v => (B.c[v * 3] < 0 ? -B.c[v * 3] : 1);
            for (let t = 0; t < B.i.length; t += 3) {
                const tri = [B.i[t], B.i[t + 1], B.i[t + 2]];
                if (sh(tri[0]) + sh(tri[1]) + sh(tri[2]) >= 1.5) { keep.push(tri[0], tri[1], tri[2]); continue; }
                const n = tri.map(v => hcDark.b.vert(B.p[v * 3], B.p[v * 3 + 1], B.p[v * 3 + 2], B.u[v * 2], B.u[v * 2 + 1], LIT1));
                hcDark.b.tri(n[0], n[1], n[2]);
            }
            B.i = keep;
        }
        const details = [];
        function partition(mesh) {
            const source = mesh.geometry, idx = source.index.array, xyz = source.attributes.position.array;
            const bins = new Map(), span = look.outdoor ? 24 : 18;
            for (let j = 0; j < idx.length; j += 3) {
                const a = idx[j] * 3;
                const id = Math.floor(xyz[a] / span) + 65536 * Math.floor(xyz[a + 2] / span);
                let bin = bins.get(id);
                if (!bin) { bin = { indices: [], box: new THREE.Box3() }; bins.set(id, bin); }
                const { min, max } = bin.box;
                for (let i = j; i < j + 3; i++) {
                    bin.indices.push(idx[i]);
                    const t = idx[i] * 3, x = xyz[t], y = xyz[t + 1], z = xyz[t + 2];
                    min.x = Math.min(min.x, x); min.y = Math.min(min.y, y); min.z = Math.min(min.z, z);
                    max.x = Math.max(max.x, x); max.y = Math.max(max.y, y); max.z = Math.max(max.z, z);
                }
            }
            for (const bin of bins.values()) {
                const g = new THREE.BufferGeometry();
                for (const attr of Object.keys(source.attributes)) g.setAttribute(attr, source.attributes[attr]);
                g.setIndex(bin.indices);
                g.boundingBox = bin.box;
                g.boundingSphere = bin.box.getBoundingSphere(new THREE.Sphere());
                const section = new THREE.Mesh(g, mesh.material);
                section.renderOrder = mesh.renderOrder;
                root.add(section);
                details.push(section);
            }
        }
        for (const m of Object.values(mats)) {
            const mesh = m.b.mesh(THREE, m.m);
            if (mesh) {
                if (m.b.rgba) mesh.renderOrder = m.m.map ? -3 : -2;
                if (api.cullDecor && !contrast && ['joinery', 'finish', 'contacts', 'fillet'].includes(m.group) && m.b.i.length > 36000) {
                    partition(mesh);
                    continue;
                }
                root.add(mesh); m.mesh = mesh;
            }
        }
        for (const m of Object.values(glows)) { const mesh = m.b.mesh(THREE, m.m); if (mesh) root.add(mesh); }
        if (hcDark) { const mesh = hcDark.b.mesh(THREE, hcDark.m); if (mesh) root.add(mesh); }

        return {
            cullDecor: (eye, far) => {
                for (const m of details) {
                    const b = m.geometry.boundingSphere;
                    m.visible = b.center.distanceToSquared(eye) <= (far + b.radius) ** 2;
                }
            },
            /** The light where a cut-out stands (it is tinted by it). */
            light: function (x, y, z) {
                const ck = key(Math.floor(x / CELL), Math.floor(z / CELL));
                const v = lit(x, y, z, 0, 0, 0, cells.has(ck) ? ck : null, 1);
                return v.map(c => Math.min(1, c * 1.1 + 0.32));
            },
            height: H, depth: kit.depth, rough: rough, cells: cells, taken: taken, lamps: lamps, spots: spots, props: placedProps,
            proud: proud,   // how far the walls' relief, kerb or rail stand out (world.js keeps turning cut-outs that far off)
            ground: ground, sheds: sheds, facades: facades, sets: sets, lowFaces: lowFaces, dressed: dressed, rooms: placedRooms,
            exitStyle: exitStyle, openings: openings, overlooks: placedOverlooks, homes: homes, endWalls: endWalls, mounts: mounts,
            land: land,     // what js/render/land.js stood round the maze (tests)
            roofAt: roofAt, // the underside of the roof at (x, z) (js/render/life.js hangs its bats there)
            /** The wall meshes (tests check they have no cracks). */
            walls: [wallM.mesh, dadoM && dadoM.mesh].filter(Boolean),
            /** The walk-in rooms' furnishings built again, as the rooms are now (js/main.js: a thing taken, someone helped). */
            refurnish: function () { for (const wk of walkins) { if (wk.group) NMM.Room.unfurnish(wk.group); furnishIn(wk); } },
            /** Each frame: what moves in the walk-in rooms (the sea past a porthole, the stars, a blinking light). */
            tick: function (dt) { for (const wk of walkins) if (wk.group) NMM.Room.tick(wk.group, dt); }
        };
    }

    /** The direction the way runs into the exit cell. */
    function exitDir(lv) {
        if (lv.exitDir != null) return lv.exitDir;
        const ex = lv.exit, b = lv.route[lv.route.length - 2];
        return [0, 1, 2, 3].find(k => b.x + DX[k] === ex.x && b.y + DY[k] === ex.y) || 0;
    }

    return { build: build, shapeOf: shapeOf, cellsOf: cellsOf, beyondOf: beyondOf, exitDir: exitDir, landmarkSpot: landmarkSpot, groundOf: groundOf, behindOf: behindOf, OPEN_HOMES: OPEN_HOMES, CELL: CELL };
})();
