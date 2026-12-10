/**
 * NARBE A Maze In Stories - seeded maze generator.
 *
 * A branch usually leads to a meaningful stretch of exploration: a loop back to another path, several turns before a
 * dead end, a reward; one-square inlets are rare. The hardest maze needs up to twenty deliberate choices for a perfect
 * escape.
 *
 * How a maze is made:
 *   1. The way through: a seeded self-avoiding walk from the start, `run` cells between forks (bends on the way are
 *      walked by themselves, never a choice), ending at the way out. At each fork it turns, and reserves one or two
 *      side ways (the first cell of each).
 *   2. Each side way grows into something worth walking: a long dead end with bends, a deep branch (its own fork, two
 *      dead ends), a loop (a passage found by search that joins another corridor, making a new fork there), the
 *      treasure path, or now and then a short recess.
 *   3. The result is measured, not assumed: every stop and every way out of it is searched for the fewest choices
 *      from the start to the way out (leaving the start is free; corridors and bends count nothing; Turn around counts
 *      one). That best way is the maze's `route` (the tour, Follow the Trail, the map), and a maze is only kept when
 *      its fewest choices hit the target (never above 20).
 * Corridors never touch side-on (a solid block always separates them), so every opening in a wall is a real choice
 * and travel scenes always have a free alcove beside them.
 *
 * A place can hold two mazes that join (area()): the second starts just through the archway the first ends at, and is
 * grown around the first (in one coordinate frame, so the map of the place can show both).
 *
 * The result is plain JSON-safe data. Coordinates: x grows east, y grows south. Directions: 0 north, 1 east, 2 south,
 * 3 west. Turns are relative to the heading you arrive with: left, straight, right (back: turn around).
 *
 * Headless: runs in Node for the tests.
 */

window.NMM = window.NMM || {};

NMM.Generator = (function () {
    'use strict';

    const U = NMM.Util;

    /** Bump when a change would alter mazes built from existing seeds (the adventures' mazes). */
    const VERSION = 3;
    /** The cap on the fewest choices that solve a maze. */
    const MAX_DECISIONS = 20;

    const DX = [0, 1, 0, -1];
    const DY = [-1, 0, 1, 0];
    const TURNS = ['left', 'straight', 'right'];
    const TURN_OFFSET = { left: 3, straight: 0, right: 1, back: 2 };

    /**
     * How a place's paths run (each area names one: `layout` in data/themes). run: corridor cells between forks;
     * bend: chance per cell that a corridor bends by itself; threeWay: chance a fork offers three ways on; branch:
     * dead-end lengths and bendiness; deep: chance a side way forks again; loopK: how many loops (x the size's loops);
     * spin: bends always turn the same way (a tower's spiral).
     */
    const STYLES = {
        lanes:   { run: [5, 7], bend: 0.14, threeWay: 0.4,  branch: [3, 6], branchBend: 0.25, deep: 0.3,  loopK: 1 },
        piers:   { run: [5, 8], bend: 0.04, threeWay: 0.35, branch: [3, 7], branchBend: 0.06, deep: 0.2,  loopK: 0.7 },
        aisles:  { run: [4, 6], bend: 0,    threeWay: 0.55, branch: [3, 5], branchBend: 0.12, deep: 0.25, loopK: 1.6 },
        winding: { run: [5, 7], bend: 0.3,  threeWay: 0.35, branch: [3, 7], branchBend: 0.4,  deep: 0.45, loopK: 0.8 },
        halls:   { run: [5, 8], bend: 0.06, threeWay: 0.45, branch: [3, 5], branchBend: 0.12, deep: 0.35, loopK: 1 },
        rings:   { run: [4, 6], bend: 0.1,  threeWay: 0.4,  branch: [3, 6], branchBend: 0.15, deep: 0.15, loopK: 1.8 },
        spiral:  { run: [4, 6], bend: 0.22, threeWay: 0.35, branch: [3, 5], branchBend: 0.25, deep: 0.3,  loopK: 0.8, spin: 1 }
    };

    /**
     * Sizes by difficulty (data/campaigns.js gives each stage one): the fewest choices that solve it (long mazes are
     * fine; easy routes first, up to 20 at the very end), loops, the treasure path.
     */
    const SHAPES = {
        easy:   { decisions: 5,  loops: 0, treasure: 1 },
        medium: { decisions: 9,  loops: 1, treasure: 1 },
        hard:   { decisions: 14, loops: 2, treasure: 1 }
    };

    const key = (x, y) => x + ',' + y;
    const turnDir = (heading, turn) => (heading + TURN_OFFSET[turn]) % 4;
    function relTurn(heading, dir) {
        const d = (dir - heading + 4) % 4;
        return d === 0 ? 'straight' : d === 1 ? 'right' : d === 3 ? 'left' : 'back';
    }

    // --- one build attempt ---------------------------------------------------------------------------------

    /**
     * Open water (or open ground) beside and beyond cell c, looking along dir: the cells kept empty so a ship's quay
     * or a landing jetty really opens onto the harbour (where there are ships there is a big opening onto open
     * water). Beside the cell and the one before it two cells each side, then out ahead a fan
     * widening to three cells each side, WATER_DEPTH cells deep.
     */
    const WATER_DEPTH = 4;
    function waterOf(c, dir) {
        const out = [], px = -DY[dir], py = DX[dir];
        for (let t = -1; t <= WATER_DEPTH; t++) {
            const w = t <= 0 ? 2 : Math.min(3, 1 + t);
            for (let u = -w; u <= w; u++) {
                if (t <= 0 && u === 0) continue;
                out.push(key(c.x + DX[dir] * t + px * u, c.y + DY[dir] * t + py * u));
            }
        }
        return out;
    }

    /**
     * Grow one maze. ctx: { blocked: Set of keys another maze already uses, start: { x, y, heading }, through: the
     * way out must have room for the next maze beyond it, openStart / openExit: open water behind the start / beyond
     * the way out (waterOf), reserved: water another maze of the place keeps clear }. Returns null when the walk boxed
     * itself in.
     */
    function tryBuild(r, shape, style, ctx) {
        const grid = new Map();
        const blocked = ctx.blocked || null;
        const occupied = k => grid.has(k) || (blocked !== null && blocked.has(k));
        // Water: nothing is carved there, but a corridor may run along its edge (a quay).
        const reserved = new Set(ctx.reserved || []), water = new Set();    // (water: this maze's own)
        const ends = new Map();            // a dead end's key -> 'deadend' | 'treasure'

        function add(x, y) {
            const c = { x: x, y: y, open: [false, false, false, false] };
            grid.set(key(x, y), c);
            return c;
        }
        /** A cell may be carved only if it is empty and touches nothing but `fromK` (and `alsoK`, a loop's join). */
        function free(x, y, fromK, alsoK) {
            if (occupied(key(x, y)) || reserved.has(key(x, y))) return false;
            for (let d = 0; d < 4; d++) {
                const nk = key(x + DX[d], y + DY[d]);
                if (nk === fromK || nk === alsoK) continue;
                if (occupied(nk)) return false;
            }
            return true;
        }
        function link(a, b, d) { a.open[d] = true; b.open[(d + 2) % 4] = true; }
        function carve(from, dir) {
            const x = from.x + DX[dir], y = from.y + DY[dir];
            if (!free(x, y, key(from.x, from.y))) return null;
            const c = add(x, y);
            link(from, c, dir);
            return c;
        }
        /** Room for a straight run of n cells from c in dir (nothing carved). */
        function room(c, dir, n) {
            let px = c.x, py = c.y;
            for (let i = 0; i < n; i++) {
                const x = px + DX[dir], y = py + DY[dir];
                if (!free(x, y, key(px, py))) return false;
                px = x; py = y;
            }
            return true;
        }
        const spinTurn = () => (style.spin ? 'right' : r.chance(0.5) ? 'left' : 'right');

        // 1. The way through.
        const J = shape.junctions;
        const treasureAt = new Set();
        const picks = r.shuffle(Array.from({ length: J }, (_, i) => i));
        for (let i = 0; i < Math.min(shape.treasure || 0, J); i++) treasureAt.add(picks[i]);
        const s0 = ctx.start || { x: 0, y: 0, heading: 0 };
        const start = add(s0.x, s0.y);
        /** Keep open water clear beyond cell c along dir (false when the maze is already in the way). */
        const keepWater = (c, dir) => {
            const w = waterOf(c, dir);
            if (w.some(occupied)) return false;
            w.forEach(k => { reserved.add(k); water.add(k); });
            return true;
        };
        if (ctx.openStart && !keepWater(start, (s0.heading + 2) % 4)) return null;
        let heading = s0.heading, cur = start;
        const forks = [];                   // { cell, heading, sides: [{ dir, stub, treasure }] }
        let exit = null;
        for (let j = 0; j <= J; j++) {
            const runLen = r.int(style.run[0], style.run[1]);
            let sinceBend = 99;
            for (let k = 0; k < runLen; k++) {
                let dir = heading;
                sinceBend++;
                if (k >= 2 && k <= runLen - 3 && sinceBend >= 3 && r.chance(style.bend)) { dir = turnDir(heading, spinTurn()); sinceBend = 0; }
                let next = carve(cur, dir);
                if (!next && dir !== heading) { next = carve(cur, heading); dir = heading; }
                if (!next) return null;
                heading = dir; cur = next;
            }
            if (j === J) {
                exit = carve(cur, heading);
                if (!exit) return null;
                // The next maze of this place starts just through the way out: there must be room for it.
                if (ctx.through && !room(exit, heading, 3)) return null;
                if (ctx.openExit && !keepWater(exit, heading)) return null;
                break;
            }
            const jc = carve(cur, heading);
            if (!jc) return null;

            // The way on: never the same answer three forks running (tried last); a maze given its turns takes its turn.
            let order = style.spin && r.chance(0.55) ? ['right'].concat(r.shuffle(['straight', 'left'])) : r.shuffle(TURNS);
            const n = forks.length;
            if (n >= 2 && forks[n - 1].turn === forks[n - 2].turn) order = order.filter(t => t !== forks[n - 1].turn).concat([forks[n - 1].turn]);
            const forced = shape.turns && shape.turns[j];
            if (forced) order = [forced].concat(order.filter(t => t !== forced));
            let correct = null;
            for (const t of order) { if (room(jc, turnDir(heading, t), style.run[0] + 1)) { correct = t; break; } }
            if (!correct || (forced && correct !== forced)) return null;

            // Side ways: reserve the first cell of each, so the fork stays a fork whatever grows later.
            const want = treasureAt.has(j) ? 2 : (r.chance(style.threeWay) ? 2 : 1);
            const sides = [];
            for (const t of order.filter(x => x !== correct)) {
                if (sides.length >= want) break;
                const dir = turnDir(heading, t);
                if (!room(jc, dir, 2)) continue;
                sides.push({ dir: dir, stub: carve(jc, dir) });
            }
            if (!sides.length) return null;
            if (treasureAt.has(j)) sides[sides.length - 1].treasure = true;
            forks.push({ cell: jc, heading: heading, turn: correct, sides: sides });
            heading = turnDir(heading, correct);
            cur = jc;
        }

        // 2. Grow every side way.
        /** Walk on from cell c (arrived heading dir) up to n more cells, bending now and then; returns the last cell. */
        function walkOn(c, dir, n, bendP) {
            let sinceBend = 99;
            for (let i = 0; i < n; i++) {
                sinceBend++;
                let want = dir;
                if (i >= 1 && i < n - 1 && sinceBend >= 2 && r.chance(bendP)) { want = turnDir(dir, r.chance(0.5) ? 'left' : 'right'); sinceBend = 0; }
                const tries = [want, dir, turnDir(dir, 'left'), turnDir(dir, 'right')].filter((d, k, a) => a.indexOf(d) === k);
                let next = null;
                for (const d of tries) { next = carve(c, d); if (next) { dir = d; break; } }
                if (!next) break;
                c = next;
            }
            return { cell: c, dir: dir };
        }
        /** Join a loop from a side way's first cell to another corridor (a bounded search through solid ground). */
        function loopFrom(stub, forkK) {
            const sk = key(stub.x, stub.y);
            // Where it may join: the middle of a straight corridor, away from every fork, from the side.
            const goals = new Map();         // approach cell key -> the corridor cell it joins
            const forkNear = new Set();
            for (const c of grid.values()) {
                const w = c.open.filter(Boolean).length;
                if (w >= 3 || key(c.x, c.y) === forkK) for (let d = 0; d < 4; d++) for (let s = 1; s <= 2; s++) forkNear.add(key(c.x + DX[d] * s, c.y + DY[d] * s));
            }
            for (const c of grid.values()) {
                const k = key(c.x, c.y);
                if (c === start || c === exit || ends.has(k) || forkNear.has(k)) continue;
                const w = c.open.filter(Boolean).length;
                if (w !== 2 || !((c.open[0] && c.open[2]) || (c.open[1] && c.open[3]))) continue;
                for (let d = 0; d < 4; d++) {
                    if (c.open[d]) continue;
                    const ax = c.x + DX[d], ay = c.y + DY[d];
                    if (free(ax, ay, k)) goals.set(key(ax, ay), c);
                }
            }
            if (!goals.size) return false;
            // Breadth-first out to 16 cells; any approach 4+ cells away will do (a short hop is no loop).
            const prev = new Map([[sk, null]]), dist = new Map([[sk, 0]]);
            let front = [stub];
            const found = [];
            for (let depth = 1; depth <= 16 && front.length; depth++) {
                const next = [];
                for (const c of front) {
                    const ck = key(c.x, c.y);
                    for (let d = 0; d < 4; d++) {
                        const x = c.x + DX[d], y = c.y + DY[d], k = key(x, y);
                        if (dist.has(k)) continue;
                        const join = goals.get(k);
                        if (!free(x, y, ck, join ? key(join.x, join.y) : null)) continue;
                        dist.set(k, depth); prev.set(k, ck);
                        const p = { x: x, y: y };
                        if (join && depth >= 4) found.push(k);
                        next.push(p);
                    }
                }
                front = next;
            }
            if (!found.length) return false;
            const goal = r.pick(found);
            const path = [];
            for (let k = goal; k !== sk; k = prev.get(k)) path.push(k);
            path.reverse();
            let c = stub;
            for (const k of path) {
                const [x, y] = k.split(',').map(Number);
                const d = [0, 1, 2, 3].find(q => c.x + DX[q] === x && c.y + DY[q] === y);
                const join = k === goal ? goals.get(k) : null;
                if (!free(x, y, key(c.x, c.y), join ? key(join.x, join.y) : null)) return false;
                const n = add(x, y);
                link(c, n, d);
                c = n;
            }
            const join = goals.get(goal);
            link(c, join, [0, 1, 2, 3].find(q => c.x + DX[q] === join.x && c.y + DY[q] === join.y));
            return true;
        }

        let loopsLeft = Math.round((shape.loops || 0) * (style.loopK == null ? 1 : style.loopK));
        const B = shape.branch || style.branch;
        const deepK = shape.deep == null ? style.deep : shape.deep;
        const order = r.shuffle(forks.map((f, i) => i));
        for (const fi of order) {
            const f = forks[fi], fk = key(f.cell.x, f.cell.y);
            for (const s of f.sides) {
                const sk = key(s.stub.x, s.stub.y);
                if (s.treasure) {
                    const e = walkOn(s.stub, s.dir, r.int(2, 5), style.branchBend);
                    ends.set(key(e.cell.x, e.cell.y), 'treasure');
                    continue;
                }
                if (loopsLeft > 0 && !shape.turns && r.chance(0.75) && loopFrom(s.stub, fk)) { loopsLeft--; continue; }
                if (!shape.turns && r.chance(0.06)) { ends.set(sk, 'deadend'); continue; }      // a short recess, now and then
                if (!shape.turns && r.chance(deepK)) {
                    // A deep branch: a corridor, then its own fork with two dead ends.
                    const e = walkOn(s.stub, s.dir, r.int(1, 3), style.branchBend);
                    const subs = r.shuffle(['left', 'right', 'straight']).map(t => turnDir(e.dir, t)).filter(d => room(e.cell, d, 2)).slice(0, 2);
                    if (subs.length === 2) {
                        let made = 0;
                        for (const d of subs) {
                            const first = carve(e.cell, d);         // (the first one may have taken the second's room)
                            if (!first) continue;
                            const end = walkOn(first, d, r.int(B[0] - 1, B[1] - 1), style.branchBend);
                            ends.set(key(end.cell.x, end.cell.y), 'deadend');
                            made++;
                        }
                        if (!made) ends.set(key(e.cell.x, e.cell.y), 'deadend');
                        continue;
                    }
                    const more = walkOn(e.cell, e.dir, r.int(1, 3), style.branchBend);
                    ends.set(key(more.cell.x, more.cell.y), 'deadend');
                    continue;
                }
                const e = walkOn(s.stub, s.dir, r.int(B[0] - 1, B[1] - 1), style.branchBend);
                ends.set(key(e.cell.x, e.cell.y), 'deadend');
            }
        }
        // (a side way that grew into a loop is no longer a dead end)
        for (const k of Array.from(ends.keys())) { const c = grid.get(k); if (c.open.filter(Boolean).length !== 1) ends.delete(k); }

        return { grid: grid, start: start, exit: exit, exitDir: heading, ends: ends, startHeading: s0.heading,
            reserved: reserved, water: water, openStart: !!ctx.openStart, openExit: !!ctx.openExit };
    }

    // --- reading a maze: stops, legs, the fewest choices --------------------------------------------------

    /**
     * The maze as stops and legs. A stop is any cell where you can choose (a fork), a dead end, the start or the
     * exit; a leg is the corridor from a stop out through one side to the next stop (bends walked by themselves).
     * cost: for every stop, the fewest choices from there to the exit (and, to settle ties, the fewest cells).
     */
    function analyse(cells, startK, exitK) {
        const at = (c, d) => cells.get(key(c.x + DX[d], c.y + DY[d]));
        const ways = c => [0, 1, 2, 3].filter(d => c.open[d] && at(c, d));
        const isStop = c => { const k = key(c.x, c.y); return k === startK || k === exitK || ways(c).length !== 2; };
        function leg(c, d) {
            const path = [c];
            let cur = c, dir = d;
            for (let guard = 0; guard < 100000; guard++) {
                const n = at(cur, dir);
                path.push(n);
                if (isStop(n)) return { cells: path, end: n, heading: dir };
                dir = ways(n).find(w => w !== (dir + 2) % 4);
                cur = n;
            }
            throw new Error('NARBE A Maze In Stories: a passage with no end');
        }
        // Fewest choices to the exit from every stop: each stop you leave is one choice; cells settle ties.
        const W = 100000;
        const cost = new Map([[exitK, 0]]);
        const stops = [];
        for (const c of cells.values()) if (isStop(c)) stops.push(c);
        const legsOf = new Map();
        for (const s of stops) legsOf.set(key(s.x, s.y), ways(s).map(d => Object.assign({ dir: d }, leg(s, d))));
        // Dijkstra on the stop graph (small: a list scan is plenty).
        const done = new Set();
        for (;;) {
            let bk = null, bv = Infinity;
            for (const [k, v] of cost) if (!done.has(k) && v < bv) { bk = k; bv = v; }
            if (bk === null) break;
            done.add(bk);
            for (const l of legsOf.get(bk)) {
                // the walk back along this leg reaches stop `l.end` and from there choosing the reverse way costs one
                const ek = key(l.end.x, l.end.y), v = bv + W + (l.cells.length - 1);
                if (!cost.has(ek) || v < cost.get(ek)) cost.set(ek, v);
            }
        }
        /** The best way out of stop c: the one whose leg leads on with the fewest choices. */
        function best(c) {
            const k = key(c.x, c.y);
            if (k === exitK) return null;
            let b = null, bv = Infinity;
            for (const l of legsOf.get(k)) {
                const v = W + (l.cells.length - 1) + (cost.has(key(l.end.x, l.end.y)) ? cost.get(key(l.end.x, l.end.y)) : Infinity);
                if (v < bv) { bv = v; b = l; }
            }
            return b;
        }
        const startCost = cost.get(startK);
        // Leaving the start is free (it is walked by itself), so the fewest choices are the stops passed on the way.
        const optimal = startCost == null ? Infinity : Math.floor(startCost / W) - 1;
        return { at: at, ways: ways, isStop: isStop, leg: leg, legsOf: legsOf, cost: cost, best: best, optimal: optimal, W: W };
    }

    /** From grid to the plain level: shift to (0, 0), then the route, forks, ends, corridors and their kinds. */
    function finish(b, meta, origin) {
        const ox = origin ? origin.x : Infinity, oy = origin ? origin.y : Infinity;
        let minX = ox, minY = oy, maxX = -Infinity, maxY = -Infinity;
        if (!origin) for (const c of b.grid.values()) { minX = Math.min(minX, c.x); minY = Math.min(minY, c.y); }
        for (const c of b.grid.values()) { maxX = Math.max(maxX, c.x); maxY = Math.max(maxY, c.y); }
        const sx = p => ({ x: p.x - minX, y: p.y - minY });
        const cells = new Map();
        for (const c of b.grid.values()) { const s = sx(c); cells.set(key(s.x, s.y), { x: s.x, y: s.y, kind: 'path', open: c.open.slice() }); }
        const start = sx(b.start), exit = sx(b.exit);
        const startK = key(start.x, start.y), exitK = key(exit.x, exit.y);
        const A = analyse(cells, startK, exitK);

        // Kinds: forks, bends, ends.
        const endKinds = new Map();
        for (const [k, v] of b.ends) { const [x, y] = k.split(',').map(Number); endKinds.set(key(x - minX, y - minY), v); }
        for (const c of cells.values()) {
            const k = key(c.x, c.y), w = A.ways(c);
            if (k === startK) c.kind = 'start';
            else if (k === exitK) c.kind = 'exit';
            else if (w.length >= 3) c.kind = 'junction';
            else if (w.length === 1) c.kind = endKinds.get(k) === 'treasure' ? 'treasure' : 'deadend';
            else c.kind = (w[0] + 2) % 4 === w[1] ? 'path' : 'bend';
        }

        // The route: the best way from the start, stop by stop.
        const route = [start];
        const junctions = [], segments = [];
        let here = cells.get(startK), segCells = [];
        const onRoute = new Map();
        for (let guard = 0; guard < 10000; guard++) {
            const l = here === cells.get(startK) ? Object.assign({ dir: A.ways(here)[0] }, A.leg(here, A.ways(here)[0])) : A.best(here);
            if (!l) break;
            for (let i = 1; i < l.cells.length; i++) route.push({ x: l.cells[i].x, y: l.cells[i].y });
            segCells = l.cells.slice(1, -1).map(c => ({ x: c.x, y: c.y }));
            segments.push({ from: junctions.length - 1, to: null, cells: segCells });
            const ek = key(l.end.x, l.end.y);
            if (ek === exitK) { segments[segments.length - 1].to = 'exit'; break; }
            segments[segments.length - 1].to = junctions.length;
            onRoute.set(ek, junctions.length);
            junctions.push({ index: junctions.length, x: l.end.x, y: l.end.y, routeIndex: route.length - 1, heading: l.heading });
            here = l.end;
        }
        // Each route fork's ways (as you arrive along the route): the way on, and where every other way goes.
        const reachesExit = (forkK, d) => {
            // does this way lead to the exit without coming back through the fork?
            const f = cells.get(forkK), first = A.leg(f, d);
            const seen = new Set([forkK]);
            let front = [first.end];
            while (front.length) {
                const next = [];
                for (const s of front) {
                    const sk = key(s.x, s.y);
                    if (seen.has(sk)) continue;
                    seen.add(sk);
                    if (sk === exitK) return true;
                    for (const l of A.legsOf.get(sk)) next.push(l.end);
                }
                front = next;
            }
            return false;
        };
        const hasTreasure = (forkK, d) => {
            const f = cells.get(forkK), seen = new Set([forkK]);
            let front = [A.leg(f, d).end];
            while (front.length) {
                const next = [];
                for (const s of front) {
                    const sk = key(s.x, s.y);
                    if (seen.has(sk)) continue;
                    seen.add(sk);
                    if (cells.get(sk).kind === 'treasure') return true;
                    for (const l of A.legsOf.get(sk)) next.push(l.end);
                }
                front = next;
            }
            return false;
        };
        for (const j of junctions) {
            const jk = key(j.x, j.y), c = cells.get(jk), bestL = A.best(c);
            j.exits = A.ways(c).filter(d => d !== (j.heading + 2) % 4).map(d => {
                const kind = d === bestL.dir ? 'route' : reachesExit(jk, d) ? 'loop' : hasTreasure(jk, d) ? 'treasure' : 'deadend';
                return { turn: relTurn(j.heading, d), dir: d, kind: kind };
            }).sort((a, b2) => TURNS.indexOf(a.turn) - TURNS.indexOf(b2.turn));
        }

        // Every fork (on the route or not), with the way you first come to it from the start.
        const firstHeading = new Map([[startK, b.startHeading]]);
        {
            let front = [cells.get(startK)];
            const seen = new Set([startK]);
            while (front.length) {
                const next = [];
                for (const s of front) for (const l of A.legsOf.get(key(s.x, s.y))) {
                    const ek = key(l.end.x, l.end.y);
                    if (seen.has(ek)) continue;
                    seen.add(ek);
                    firstHeading.set(ek, l.heading);
                    next.push(l.end);
                }
                front = next;
            }
        }
        const forks = [];
        for (const c of cells.values()) {
            if (c.kind !== 'junction') continue;
            const k = key(c.x, c.y), ri = onRoute.has(k) ? onRoute.get(k) : -1;
            forks.push({ id: k, x: c.x, y: c.y, route: ri, heading: ri >= 0 ? junctions[ri].heading : (firstHeading.get(k) || 0) });
        }
        forks.sort((a, b2) => (a.route < 0) - (b2.route < 0) || a.route - b2.route || a.y - b2.y || a.x - b2.x);

        // Dead ends (not the start): the way you face as you reach them.
        const ends = [];
        for (const c of cells.values()) {
            if (c.kind !== 'deadend' && c.kind !== 'treasure') continue;
            const w = A.ways(c)[0];
            ends.push({ x: c.x, y: c.y, dir: (w + 2) % 4, kind: c.kind });
        }
        ends.sort((a, b2) => a.y - b2.y || a.x - b2.x);

        // Every corridor between two stops, once (the route's are marked with their segment).
        const corridors = [], seenLeg = new Set();
        const segOf = new Map();
        segments.forEach((s, i) => s.cells.forEach(c => segOf.set(key(c.x, c.y), i)));
        for (const [sk, legs] of A.legsOf) for (const l of legs) {
            const ek = key(l.end.x, l.end.y), id = [sk + '>' + l.dir, ek + '>' + ((l.heading + 2) % 4)].sort().join('|');
            if (seenLeg.has(id)) continue;
            seenLeg.add(id);
            const inner = l.cells.slice(1, -1).map(c => ({ x: c.x, y: c.y }));
            const seg = inner.length ? segOf.get(key(inner[0].x, inner[0].y)) : undefined;
            corridors.push({ a: { x: l.cells[0].x, y: l.cells[0].y }, b: { x: l.end.x, y: l.end.y }, cells: inner, segment: seg == null ? -1 : seg });
        }
        corridors.sort((a, b2) => (a.segment < 0) - (b2.segment < 0) || a.segment - b2.segment || a.a.y - b2.a.y || a.a.x - b2.a.x || a.b.y - b2.b.y || a.b.x - b2.b.x);

        const list = Array.from(cells.values()).sort((a, b2) => a.y - b2.y || a.x - b2.x);
        const loops = list.reduce((n, c) => n + c.open.filter(Boolean).length, 0) / 2 - (list.length - 1);
        // Open water kept clear behind the start / beyond the way out (waterOf), in this maze's frame.
        const water = [];
        for (const k of b.water || []) { const [x, y] = k.split(',').map(Number); water.push({ x: x - minX, y: y - minY }); }
        return Object.assign({}, meta, {
            startOpen: !!b.openStart,
            exitOpen: !!b.openExit,
            water: water,
            width: maxX - minX + 1,
            height: maxY - minY + 1,
            origin: { x: minX, y: minY },
            cells: list,
            start: { x: start.x, y: start.y, heading: b.startHeading },
            exit: { x: exit.x, y: exit.y },
            exitDir: b.exitDir,
            route: route,
            junctions: junctions,
            segments: segments,
            forks: forks,
            ends: ends,
            corridors: corridors,
            loops: loops,
            optimal: A.optimal
        });
    }

    /** Short recesses: dead ends whose corridor from the fork is a single cell. */
    function nubs(level) {
        const cells = index(level);
        return level.ends.filter(e => {
            const n = cells.get(key(e.x - DX[e.dir], e.y - DY[e.dir]));
            return n && n.kind === 'junction';
        }).length;
    }

    function shapeFor(opts) {
        const difficulty = SHAPES[opts.difficulty] ? opts.difficulty : 'easy';
        const shape = Object.assign({}, SHAPES[difficulty], opts.shape || {});
        if (Array.isArray(shape.turns) && shape.turns.length) { shape.decisions = shape.turns.length; shape.loops = 0; }
        shape.decisions = Math.max(1, Math.min(MAX_DECISIONS, shape.decisions | 0));
        return { difficulty: difficulty, shape: shape };
    }
    /** Is a built maze what was asked for: the fewest choices on target (never above 20), its loops, few short recesses. */
    function good(level, shape, style, anyLoops) {
        if (!(level.optimal <= MAX_DECISIONS)) return false;
        if (shape.turns) return level.optimal === shape.decisions && level.junctions.length === shape.decisions &&
            level.junctions.every((j, i) => j.exits.find(e => e.kind === 'route').turn === shape.turns[i]);
        if (level.optimal > shape.decisions || level.optimal < shape.decisions - (shape.decisions >= 8 ? 1 : 0)) return false;
        // Medium promises a loop and Hard more (as many as the place's style asks for, at least one).
        const k = style && style.loopK != null ? style.loopK : 1;
        if (shape.loops && !anyLoops && level.loops < Math.min(shape.loops, Math.max(1, Math.round(shape.loops * k)))) return false;
        return nubs(level) <= Math.max(1, Math.floor(level.ends.length * 0.15));
    }

    /**
     * Build a maze. opts: { seed, difficulty: 'easy'|'medium'|'hard', shape: { decisions, loops, treasure, turns },
     * style: a STYLES name, open: { start, exit } open water behind the start / beyond the way out (a ship waits
     * there) }. The same opts always give the same maze.
     */
    function generate(opts) {
        opts = opts || {};
        const f = shapeFor(opts), shape = f.shape;
        const ctx = { openStart: !!(opts.open && opts.open.start), openExit: !!(opts.open && opts.open.exit) };
        const style = STYLES[opts.style] || STYLES.lanes;
        const seed = opts.seed == null ? 'maze' : String(opts.seed);
        const r = U.rng(U.hash('nmm-maze', VERSION, seed, f.difficulty, opts.style || '', JSON.stringify(opts.shape || {})));
        // Never fail to build: a maze that cannot get its loops in the place's style is let off them, and a maze given
        // its turns (shape.turns) that cannot fit the style (five lefts in a row between straight aisles would run into
        // itself) is built with winding paths instead, so every seed and every turn list of 2-8 plays.
        const tries = [[opts.style || 'lanes', style, false]];
        if (shape.loops) tries.push([opts.style || 'lanes', style, true]);
        if (style !== STYLES.winding) tries.push(['winding', STYLES.winding, true]);
        let J = shape.decisions, attempts = 0;
        for (const [name, st, anyLoops] of tries) {
            for (let a = 0; a < 600; a++) {
                attempts++;
                const b = tryBuild(r, Object.assign({}, shape, { junctions: Math.max(1, J) }), st, ctx);
                if (!b) continue;
                const lv = finish(b, { version: VERSION, seed: seed, difficulty: f.difficulty, style: name, shape: shape, attempts: attempts });
                if (good(lv, shape, st, anyLoops)) return lv;
                // steer the next try toward the target (loops can save or add a choice)
                if (!shape.turns && attempts % 3 === 0) J = Math.max(1, Math.min(MAX_DECISIONS, J + Math.sign(shape.decisions - lv.optimal)));
            }
        }
        throw new Error('NARBE A Maze In Stories: could not build a maze for seed ' + seed);
    }

    /**
     * One place holding two mazes that join: the second starts just through the archway where the first ends, in the
     * same coordinate frame. opts: { seed, style, parts: [shape, shape], open: { start, exit } (open water behind the
     * first maze's start / beyond the second's way out) }. Returns { parts: [level, level], width, height } with each
     * level's own (0, 0) and its `origin` in the place's frame.
     */
    function area(opts) {
        const style = STYLES[opts.style] || STYLES.lanes;
        const open = opts.open || {};
        const seed = String(opts.seed);
        const r = U.rng(U.hash('nmm-area', VERSION, seed, opts.style || '', JSON.stringify(opts.parts)));
        const shapes = opts.parts.map(p => shapeFor({ difficulty: p.difficulty || 'medium', shape: p }).shape);
        for (let outer = 0; outer < 200; outer++) {
            // The first maze (it must leave room through its way out).
            let first = null, J1 = shapes[0].decisions;
            for (let a = 0; a < 300 && !first; a++) {
                const b = tryBuild(r, Object.assign({}, shapes[0], { junctions: J1 }), style, { through: true, openStart: !!open.start });
                if (!b) continue;
                const lv = finish(b, {});
                if (good(lv, shapes[0], style)) first = b;
                else if (a % 3 === 2) J1 = Math.max(1, Math.min(MAX_DECISIONS, J1 + Math.sign(shapes[0].decisions - lv.optimal)));
            }
            if (!first) continue;
            const blocked = new Set(first.grid.keys());
            const s2 = { x: first.exit.x + DX[first.exitDir], y: first.exit.y + DY[first.exitDir], heading: first.exitDir };
            let second = null, J2 = shapes[1].decisions;
            for (let a = 0; a < 300 && !second; a++) {
                const b = tryBuild(r, Object.assign({}, shapes[1], { junctions: J2 }), style, { blocked: blocked, start: s2, reserved: first.reserved, openExit: !!open.exit });
                if (!b) continue;
                const lv = finish(b, {});
                if (good(lv, shapes[1], style)) second = b;
                else if (a % 3 === 2) J2 = Math.max(1, Math.min(MAX_DECISIONS, J2 + Math.sign(shapes[1].decisions - lv.optimal)));
            }
            if (!second) continue;
            // One frame for the place: (0, 0) at its top-left.
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            for (const g of [first.grid, second.grid]) for (const c of g.values()) { minX = Math.min(minX, c.x); minY = Math.min(minY, c.y); maxX = Math.max(maxX, c.x); maxY = Math.max(maxY, c.y); }
            const parts = [first, second].map((b, i) => {
                let mx = Infinity, my = Infinity;
                for (const c of b.grid.values()) { mx = Math.min(mx, c.x); my = Math.min(my, c.y); }
                const lv = finish(b, { version: VERSION, seed: seed + '#' + (i + 1), difficulty: opts.parts[i].difficulty || 'medium', style: opts.style || 'lanes', shape: shapes[i], part: i + 1, attempts: outer + 1 }, { x: mx, y: my });
                lv.origin = { x: mx - minX, y: my - minY };
                return lv;
            });
            return { parts: parts, width: maxX - minX + 1, height: maxY - minY + 1 };
        }
        throw new Error('NARBE A Maze In Stories: could not build the place for seed ' + seed);
    }

    /** Which ends of a maze in this area open onto the world (look.kit.start / look.kit.exit 'open'): opts.open. */
    function openOf(area) {
        const k = (area && area.look && area.look.kit) || {};
        return { start: k.start === 'open', exit: k.exit === 'open' };
    }

    /** A Map from "x,y" to the maze's cell objects (for renderers and the walker). */
    function index(maze) {
        const m = new Map();
        for (const c of maze.cells) m.set(key(c.x, c.y), c);
        return m;
    }

    return {
        VERSION: VERSION, MAX_DECISIONS: MAX_DECISIONS, SHAPES: SHAPES, STYLES: STYLES, DX: DX, DY: DY, TURNS: TURNS,
        generate: generate, area: area, openOf: openOf, waterOf: waterOf, analyse: analyse, nubs: nubs, index: index, key: key, turnDir: turnDir, relTurn: relTurn
    };
})();
