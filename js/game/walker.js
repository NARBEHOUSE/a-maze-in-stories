/**
 * NARBE A Maze In Stories - walking the maze.
 *
 * You move through the real maze (turning around never teleports the player; walking back keeps the player's real
 * place and heading). Corridors and bends
 * are walked by themselves; the walk STOPS wherever there is a choice: at every fork, at every dead end, at the start
 * if you walk back to it, and at the way out. At a fork the choices are its real openings as seen from the way you
 * arrived (left, straight, right) and Turn around (back the way you came); at a dead end, Turn around only; at the way
 * out, Go On (finish()) to the next place or Turn around to keep exploring this one. Nothing is ever timed and nothing is corrected for you: a
 * wrong way is walked to its end, and back. The walk to the way out is counted the first time you get there (route:
 * that is what is scored); exploring on from it costs nothing.
 *
 * Positions are in cell units (cell centres at +0.5). yaw 0 faces north (-y), PI/2 east: forward = (sin yaw, -cos yaw).
 * heading: the committed way (0 north, 1 east, 2 south, 3 west): the way you last walked. Left and right are always
 * relative to it; looking round never changes it.
 *
 * Events (w.on(fn), fn(type, data)):
 *   cell      entered a new cell { x, y }
 *   pause     stopped at the centre of a cell beside a room (pauseAt), waiting for release() { x, y }
 *   step      a footstep (every STEP cells walked)
 *   junction  stopped at a fork, waiting for a choice { junction (the fork: level.forks), cell, again }
 *   chosen    a choice was made { junction, turn, dir, kind, correct }
 *   deadend   stopped at a dead end, waiting for Turn around { cell, kind: 'gag' | 'treasure' | 'start', end, again }
 *   treasure  found the treasure (once; then it waits there like a dead end) { cell, end }
 *   wayout    stopped at the exit, waiting for Go On (finish()) or Turn around (keep exploring) { cell, again, open }
 *   exit      Go On at the exit: the walk is over
 *   back      Go Back at the way in (goBack()): off to the previous maze
 * A way's kind: 'route' (the way with the fewest choices on to the exit), 'treasure' (to the treasure, still to find),
 * 'deadend' (only dead ends that way) or 'other' (it can reach the exit, but with more choices: a loop, or back). Each
 * choice also says whether it is the way Guided's trail goes (`guide`) and whether an errand stop still to do lies
 * that way (`goal`).
 *
 * Errands: the stops still to do here
 * (opts.goals: a dead end, or the path cell beside a stall you walk past) and the order they get done in (goalDone());
 * the fewest choices are counted from the start through the stops done, in that order, to the way out (a stop you skip
 * is not counted). A way out can stay shut (opts.canLeave() false): it waits, offering only Turn around, and the walk
 * there is not counted until it opens. The journey (forgot something? walk back through to the previous maze for
 * it): opts.from 'exit' starts you at the way out, facing in; at the way in, goBack()
 * leaves for the previous maze.
 *
 * The cells walked (Explore's map pieces together from them, showing only where you have been: js/render/overhead.js):
 * `walked` is every cell you have walked into, in the order
 * first walked, after the ones it was given (opts.walked: where you had been in this maze before). Carrying on a saved
 * walk (restore) counts the way to its stop as walked, since the walk is put there. packCells / unpackCells keep such
 * a list small for saving (one bit a cell).
 *
 * Headless: runs in Node for the tests.
 */

window.NMM = window.NMM || {};

NMM.Walker = (function () {
    'use strict';

    const TAU = Math.PI * 2;
    const STEP = 0.19;                 // ~0.75 m strides in 4 m cells
    const CHAMFER = 0.28;              // bends are walked as a smooth corner, not a pivot
    const STOP_SHORT = 0.3;            // stop this far before a character, the treasure, the exit
    const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
    const TURN_OF = ['straight', 'right', 'back', 'left'];      // by (dir - heading) mod 4
    const ORDER = ['left', 'straight', 'right', 'back'];        // the order the choices are offered in

    const key = (x, y) => x + ',' + y;
    const dirYaw = d => d * Math.PI / 2;
    const norm = a => ((a % TAU) + TAU) % TAU;
    function angleDiff(a, b) { let d = norm(b) - norm(a); if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
    const centre = c => ({ x: c.x + 0.5, y: c.y + 0.5 });
    const turnOf = (heading, dir) => TURN_OF[(dir - heading + 4) % 4];

    /** Cell centres -> walking points, with each bend cut into a smooth corner. */
    function smoothPath(cells) {
        const pts = cells.map(centre);
        const out = [];
        for (let i = 0; i < pts.length; i++) {
            const p = pts[i], a = pts[i - 1], b = pts[i + 1];
            if (a && b) {
                const din = { x: Math.sign(p.x - a.x), y: Math.sign(p.y - a.y) };
                const dout = { x: Math.sign(b.x - p.x), y: Math.sign(b.y - p.y) };
                if (din.x !== dout.x || din.y !== dout.y) {
                    out.push({ x: p.x - din.x * CHAMFER, y: p.y - din.y * CHAMFER });
                    out.push({ x: p.x + dout.x * CHAMFER, y: p.y + dout.y * CHAMFER });
                    continue;
                }
            }
            out.push({ x: p.x, y: p.y });
        }
        return out;
    }

    /** Pull the last point back toward the one before (so we stop just short of a character). */
    function stopShort(pts, from) {
        const last = pts[pts.length - 1], prev = pts.length > 1 ? pts[pts.length - 2] : from;
        const dx = last.x - prev.x, dy = last.y - prev.y, d = Math.hypot(dx, dy) || 1;
        pts[pts.length - 1] = { x: last.x - dx / d * STOP_SHORT, y: last.y - dy / d * STOP_SHORT };
        return pts;
    }

    /**
     * The maze as a walkable map (NMM.Generator.analyse): its cells, which of them are stops, the dead ends and the
     * forks, the fewest choices from every stop to the exit, and leg(): the walk from a stop out through one side to
     * the next stop.
     */
    function mapOf(level) {
        const cells = new Map();
        for (const c of level.cells) cells.set(key(c.x, c.y), c);
        const exitK = key(level.exit.x, level.exit.y), startK = key(level.start.x, level.start.y);
        const A = NMM.Generator.analyse(cells, startK, exitK);
        const ends = new Map((level.ends || []).map(e => [key(e.x, e.y), e]));
        const forks = new Map((level.forks || []).map(f => [key(f.x, f.y), f]));
        /** Where a way leads, without coming back through `c`: can it reach the exit, does it hold the treasure. */
        const regions = new Map();
        function region(c, d) {
            const id = key(c.x, c.y) + '>' + d;
            if (regions.has(id)) return regions.get(id);
            const ck = key(c.x, c.y), seen = new Set([ck]);
            const out = { exit: false, treasure: false, stops: seen };
            let front = [A.leg(c, d).end];
            while (front.length) {
                const next = [];
                for (const s of front) {
                    const sk = key(s.x, s.y);
                    if (seen.has(sk)) continue;
                    seen.add(sk);
                    if (sk === exitK) out.exit = true;
                    const e = ends.get(sk);
                    if (e && e.kind === 'treasure') out.treasure = sk;
                    for (const l of A.legsOf.get(sk)) next.push(l.end);
                }
                front = next;
            }
            regions.set(id, out);
            return out;
        }
        /** Legs from stop to stop by the fewest legs. */
        function legsBetween(fromK, toK) {
            const dist = new Map([[fromK, 0]]);
            let front = [fromK];
            while (front.length && !dist.has(toK)) {
                const next = [];
                for (const k of front) for (const l of A.legsOf.get(k)) {
                    const ek = key(l.end.x, l.end.y);
                    if (!dist.has(ek)) { dist.set(ek, dist.get(k) + 1); next.push(ek); }
                }
                front = next;
            }
            return dist.has(toK) ? dist.get(toK) : Infinity;
        }
        return {
            cells: cells, ends: ends, forks: forks, exitK: exitK, startK: startK, A: A,
            at: A.at, ways: A.ways, isStop: A.isStop, leg: A.leg, region: region, legsBetween: legsBetween
        };
    }

    /**
     * An errand stop at cell (x, y): a stop itself (a dead end: { k, ks: [k] }), or a cell of a corridor, passed by
     * walking the leg it is on either way ({ k, ks: [one end, the other], corridor: true }). null off the maze.
     */
    function goalAt(M, x, y) {
        const k = key(x, y), c = M.cells.get(k);
        if (!c) return null;
        if (M.isStop(c)) return { x: x, y: y, k: k, ks: [k], corridor: false };
        const ends = M.ways(c).map(d => { const l = M.leg(c, d); return key(l.end.x, l.end.y); });
        return ends.length === 2 ? { x: x, y: y, k: k, ks: ends, corridor: true } : null;
    }

    /**
     * The fewest choices from the start, through these errand stops in this order, to the way out. Every stop you
     * leave is one choice (leaving the start is not); a stall's cell is passed by walking its leg, either way.
     */
    function fewestThrough(M, gs) {
        const legs = (a, b) => (a === b ? 0 : M.legsBetween(a, b));
        let states = new Map([[M.startK, 0]]);               // the stop you are at -> legs walked so far
        for (const g of gs) {
            const next = new Map();
            const put = (k, v) => { if (!next.has(k) || next.get(k) > v) next.set(k, v); };
            for (const [s, v] of states) {
                if (!g.corridor) put(g.ks[0], v + legs(s, g.ks[0]));
                else { put(g.ks[1], v + legs(s, g.ks[0]) + 1); put(g.ks[0], v + legs(s, g.ks[1]) + 1); }
            }
            states = next;
        }
        let best = Infinity;
        for (const [s, v] of states) best = Math.min(best, v + legs(s, M.exitK));
        return Math.max(M.A.optimal, best - 1);
    }

    /**
     * The fewest choices that get you from the start to the exit (twenty choices in a twenty-choice maze is a perfect
     * run). Every stop you leave counts one choice (walking off from the start does not); corridors and
     * bends count nothing. Searched over every stop and every way out of it, so a shorter way round cannot hide.
     */
    function optimalDecisions(level) { return mapOf(level).A.optimal; }

    /** The fewest choices for a run that also fetches the treasure (its detour is never held against you). */
    function optimalWithTreasure(level) {
        const M = mapOf(level), t = (level.ends || []).find(e => e.kind === 'treasure');
        if (!t) return M.A.optimal;
        const tk = key(t.x, t.y);
        return (M.legsBetween(M.startK, tk) - 1) + Math.floor(M.A.cost.get(tk) / M.A.W);
    }

    function create(level, opts) {
        opts = opts || {};
        const M = mapOf(level);
        const listeners = [];
        let speed = opts.speed || 0.45;               // cells per second
        const turnRate = opts.turnRate || 2.4;        // radians per second
        const EASE = 0.5, SLOWEST = 0.35;             // cells to speed up and slow down over; the slowest share of the pace
        // Walking back (the journey): you come into the previous maze at its way out, facing in.
        const fromExit = opts.from === 'exit';
        const firstK = fromExit ? M.exitK : M.startK;
        const pos = centre(fromExit ? level.exit : level.start);
        let heading = fromExit ? M.ways(M.cells.get(M.exitK))[0] : level.start.heading;
        let yaw = dirYaw(heading);
        let here = M.cells.get(firstK);               // the stop you are at, or last left
        let ahead = null;                             // while walking: where this walk stops { cell, heading }
        let leg = null;                               // while walking: the leg this walk is on (its cells, stop to stop)
        let state = 'ready';
        let queue = [];
        let mistakes = 0, decisions = 0, treasureTaken = false;
        let visited = new Set([firstK]);
        // Every cell walked into, in the order first walked, after those walked before (opts.walked).
        const walked = new Set((opts.walked || []).map(String).filter(k => M.cells.has(k)));
        walked.add(firstK);
        let stepAcc = 0;
        let cellKey = key(Math.floor(pos.x), Math.floor(pos.y));
        const optimal = M.A.optimal;
        let target = null;
        // Errand stops: the ones still to do here, the ones done (in the order they were done: what the fewest choices
        // are counted through), and where Guided's trail and the hints lead next (setGuide; null: the way out).
        const goalOf = p => goalAt(M, p.x, p.y);
        const goals = (opts.goals || []).map(goalOf).filter(Boolean);
        let done = [];
        let guide = null;
        /** The way out is open (a shut one waits for what it needs; main says what). */
        const canLeave = () => !opts.canLeave || !!opts.canLeave();
        // The walk to the way out, counted the first time you get there ({ decisions, mistakes, target }). (Nothing is
        // scored any more: the tests still read it.)
        let route = null;

        function emit(type, data) { for (const fn of listeners) { try { fn(type, data || {}); } catch (e) { console.warn('[NMM] walker listener', e); } } }

        /** What a way out of cell c leads to: 'route' (nearer the exit), 'treasure' (still to find), 'deadend' (a
         *  character's dead end) or 'other' (further from the exit, e.g. back toward the start). */
        function kindOf(c, d) {
            const b = M.A.best(c);
            if (b && b.dir === d) return 'route';
            const g = M.region(c, d);
            if (g.treasure && !treasureTaken && !g.exit) return 'treasure';
            if (!g.exit) return 'deadend';
            return 'other';
        }
        /** An errand stop still to do lies that way (not back through `c`). */
        function goalThatWay(c, d) {
            if (!goals.length) return false;
            const g = M.region(c, d), ck = key(c.x, c.y);
            return goals.some(x => done.indexOf(x) < 0 && x.ks.some(k => k !== ck && g.stops.has(k)));
        }
        /**
         * The way from stop c that Guided's trail takes: toward the stop set by setGuide (by the fewest stops; a way
         * whose leg passes a stall's cell first; ties go the way out's way), else on to the way out. null when there.
         */
        function guideDir(c) {
            const b = M.A.best(c);
            if (!guide) return b ? b.dir : null;
            if (!guide.corridor && guide.k === key(c.x, c.y)) return null;
            let best = null, bd = Infinity;
            for (const d of M.ways(c)) {
                const l = M.leg(c, d), ek = key(l.end.x, l.end.y);
                const dist = l.cells.some(x => x.x === guide.x && x.y === guide.y) ? 0
                    : Math.min.apply(null, guide.ks.map(k => (k === ek ? 0 : M.legsBetween(ek, k)) + 1));
                if (dist < bd || (dist === bd && b && b.dir === d)) { bd = dist; best = d; }
            }
            return best;
        }
        /** The choices at a stop: its real openings as seen facing `h`, in the order Left, Straight, Right, Turn around. */
        function optionsAt(c, h) {
            const gd = guideDir(c);
            return M.ways(c).map(d => ({ turn: turnOf(h, d), dir: d, kind: kindOf(c, d), guide: d === gd, goal: goalThatWay(c, d) }))
                .sort((a, b) => ORDER.indexOf(a.turn) - ORDER.indexOf(b.turn));
        }
        /** The fewest for this run: through the errand stops done, in order; or with the treasure's detour when it was
         *  fetched. */
        function currentTarget() {
            if (done.length) return fewestThrough(M, done);
            if (!treasureTaken) return optimal;
            if (target === null) target = optimalWithTreasure(level);
            return target;
        }
        /** At a stop: a fork, a dead end, or the way out (where Turn Around keeps exploring). */
        const waiting = () => state === 'junction' || state === 'deadend' || state === 'wayout';
        function options() { return waiting() ? optionsAt(here, heading) : []; }

        function legPoints(l) {
            const pts = smoothPath(l.cells).slice(1);                 // (the first point is where the leg starts)
            if (stopsShort(l.end)) stopShort(pts, centre(l.cells[l.cells.length - 2]));
            return pts;
        }
        /** The walk stops a little before the middle of this stop: a character, the treasure or the way out is there. */
        function stopsShort(c) { return key(c.x, c.y) === M.exitK || M.ways(c).length === 1; }
        function walkLeg(l, faceFirst) {
            queue = (faceFirst != null ? [{ face: faceFirst }] : []).concat([{ move: legPoints(l) }, { face: dirYaw(l.heading) }, { arrive: l }]);
            ahead = { cell: l.end, heading: l.heading };
            leg = l;
        }

        /**
         * Commit to a way. `look`: how far the view was turned from the way you face (radians, + right) as you chose;
         * the turn starts from where the view is looking, so nothing jumps.
         */
        function choose(turn, look) {
            if (!waiting()) return null;
            const o = options().find(x => x.turn === turn);
            if (!o) return null;
            const correct = o.kind === 'route' || o.kind === 'treasure' || o.guide || o.goal;
            decisions++;
            if (!correct) mistakes++;
            if (look) yaw = norm(yaw + look);
            walkLeg(M.leg(here, o.dir), dirYaw(o.dir));
            // Leave the stop BEFORE telling anyone: listeners rebuild the screen from `state` (while it still said
            // 'junction' the fork's choices stayed up and scannable all the way to the next fork).
            state = 'walking';
            emit('chosen', { junction: M.forks.get(key(here.x, here.y)) || null, turn: o.turn, dir: o.dir, kind: o.kind, correct: correct });
            return o;
        }

        /**
         * Where you are, to save an attempt: the stop you stand at, or the one this walk is going to (already chosen).
         * Stopped at a walk-in room's doorway (pauseAt), or in the room: door { x, y, from (the stop the walk left),
         * heading (faced there), dir (the way it went) }, so it carries on at that doorway.
         */
        function snapshot() {
            const at = ahead ? { cell: ahead.cell, heading: ahead.heading } : { cell: here, heading: heading };
            const w = queue[0] && queue[0].wait && leg ? queue[0].wait : null, dir = w ? firstDir(leg) : -1;
            return {
                x: at.cell.x, y: at.cell.y, heading: at.heading, started: state !== 'ready',
                decisions: decisions, mistakes: mistakes, treasureTaken: treasureTaken, visited: Array.from(visited),
                route: route ? { decisions: route.decisions, mistakes: route.mistakes, target: route.target } : null,
                goals: done.map(g => g.k),
                door: w && dir >= 0 ? { x: w.x, y: w.y, from: { x: here.x, y: here.y }, heading: heading, dir: dir } : null
            };
        }
        /** The way a leg sets off from its first cell (0-3), or -1. */
        function firstDir(l) {
            const a = l.cells[0], b = l.cells[1];
            return b ? [0, 1, 2, 3].find(d => a.x + DX[d] === b.x && a.y + DY[d] === b.y) : -1;
        }
        /** Carry on at a walk-in room's doorway (snapshot door): on the way from its stop, stood at the doorway, facing
         *  on along the walk, about to stop there ('pause'). false when that walk is not in this maze. */
        function restoreDoor(dr) {
            const from = dr && dr.from && M.cells.get(key(dr.from.x, dr.from.y));
            if (!from || !M.isStop(from) || M.ways(from).indexOf(dr.dir) < 0) return false;
            here = from; heading = dr.heading | 0; queue = [];
            const l = M.leg(from, dr.dir);
            walkLeg(l);
            if (!pauseAt(dr.x, dr.y)) { queue = []; ahead = null; leg = null; return false; }
            queue = queue.slice(queue.findIndex(a => a.wait));
            // (the way to the doorway counts as walked)
            for (const c of l.cells) { walked.add(key(c.x, c.y)); if (c.x === dr.x && c.y === dr.y) break; }
            pos.x = dr.x + 0.5; pos.y = dr.y + 0.5;
            const nx = queue[1] && queue[1].move && queue[1].move[0];
            yaw = nx ? Math.atan2(nx.x - pos.x, -(nx.y - pos.y)) : dirYaw(dr.dir);
            cellKey = key(dr.x, dr.y);
            state = 'walking';
            return true;
        }
        /** Carry on a saved attempt: stand at its stop, facing its way, with its choices counted; that stop is announced. */
        function restore(snap) {
            const c = snap && M.cells.get(key(snap.x, snap.y));
            if (!c || !M.isStop(c)) return false;
            decisions = snap.decisions | 0; mistakes = snap.mistakes | 0; treasureTaken = !!snap.treasureTaken;
            const r = snap.route;
            route = r ? { decisions: r.decisions | 0, mistakes: r.mistakes | 0, target: r.target | 0 } : null;
            visited = new Set(snap.visited || [firstK]);
            done = (snap.goals || []).map(k => { const p = String(k).split(',').map(Number); return goals.find(g => g.k === k) || goalOf({ x: p[0], y: p[1] }); }).filter(Boolean);
            // (at a walk-in room's doorway, or in the room: back at that doorway)
            if (snap.started && snap.door && restoreDoor(snap.door)) return true;
            here = c; heading = snap.heading | 0; ahead = null; leg = null; queue = [];
            pos.x = c.x + 0.5; pos.y = c.y + 0.5; yaw = dirYaw(heading);
            cellKey = key(c.x, c.y);
            walked.add(cellKey);
            if (!snap.started) { state = 'ready'; return true; }
            // The walk is put at the stop it was going to: the way there (back along the way it faces from, to where
            // it had walked) counts as walked, so the map never shows you cut off from where you have been.
            const behind = (heading + 2) % 4;
            if (M.ways(c).indexOf(behind) >= 0) {
                const back = M.leg(c, behind).cells;
                for (let i = 1; i < back.length; i++) { const k = key(back[i].x, back[i].y); if (walked.has(k)) break; walked.add(k); }
            }
            // Stood where the walk stops, short of whoever is there: in the middle of the cell they filled the screen.
            if (stopsShort(c)) { pos.x -= DX[heading] * STOP_SHORT; pos.y -= DY[heading] * STOP_SHORT; }
            visited.delete(cellKey);
            arrive({ end: c, heading: heading });
            return true;
        }

        /** Go On, at the way out: the walk is over. It is not a choice of way, so it counts nothing. A shut way out
         *  waits for what it needs. */
        function finish() {
            if (state !== 'wayout' || !canLeave()) return false;
            state = 'exit';
            emit('exit', {});
            return true;
        }
        /** Go Back, at the way in (the journey): off to the previous maze. Not a choice of way either. */
        function goBack() {
            if (state !== 'deadend' || key(here.x, here.y) !== M.startK) return false;
            state = 'back';
            emit('back', {});
            return true;
        }
        /** An errand stop was done here (main decides: it had what was needed). Counted in the order done. */
        function goalDone(x, y) {
            const k = key(x, y);
            if (done.some(g => g.k === k)) return false;
            const g = goals.find(o => o.k === k) || goalOf({ x: x, y: y });
            if (!g) return false;
            done.push(g);
            return true;
        }

        /**
         * Stop for a moment at the centre of cell (x, y) on this walk, beside a room with something in it to pick up
         * (you walk up, turn fully to look into the room, see the thing on the floor and then pick it up): the walk slows into the centre as into any stop, emits 'pause' { x, y }
         * there and waits (state 'paused') until release(), then speeds up on its way again. false when this walk does
         * not pass through that centre (or ends there).
         */
        function pauseAt(x, y) {
            const i = queue.findIndex(a => a.move);
            if (i < 0 || queue.some(a => a.wait)) return false;
            const a = queue[i], cx = x + 0.5, cy = y + 0.5;
            const j = a.move.findIndex(p => Math.abs(p.x - cx) < 1e-6 && Math.abs(p.y - cy) < 1e-6);
            if (j < 0 || j === a.move.length - 1) return false;
            queue.splice(i, 1, { move: a.move.slice(0, j + 1), went: a.went }, { wait: { x: x, y: y } }, { move: a.move.slice(j + 1) });
            return true;
        }
        /** On from a pauseAt(): true when it was waiting there. */
        function release() {
            if (!queue.length || !queue[0].wait) return false;
            queue.shift();
            state = 'walking';
            return true;
        }

        /** Start walking (from 'ready'). */
        function resume() {
            if (state !== 'ready') return false;
            const d = M.ways(here).indexOf(heading) >= 0 ? heading : M.ways(here)[0];
            walkLeg(M.leg(here, d), d === heading ? null : dirYaw(d));
            state = 'walking';
            return true;
        }

        function arrive(l) {
            here = l.end; heading = l.heading; ahead = null; leg = null;
            const k = key(here.x, here.y), again = visited.has(k);
            visited.add(k);
            // The way out waits too: Go On finishes, Turn around keeps exploring (a chest left behind can still be fetched).
            // The walk here is counted now, once: the choices made exploring on are free.
            if (k === M.exitK) {
                const open = canLeave();
                if (!route && open) route = { decisions: decisions, mistakes: mistakes, target: currentTarget() };
                state = 'wayout'; queue = []; emit('wayout', { cell: here, again: again, open: open }); return;
            }
            const end = M.ends.get(k);
            if (end && end.kind === 'treasure' && !treasureTaken) {
                treasureTaken = true;
                state = 'deadend';
                emit('treasure', { cell: here, end: end });
                return;
            }
            if (M.ways(here).length === 1) {
                state = 'deadend';
                const kind = end ? (end.kind === 'treasure' ? 'treasure' : 'gag') : 'start';
                emit('deadend', { cell: here, kind: kind, end: end || null, again: again });
                return;
            }
            state = 'junction';
            emit('junction', { junction: M.forks.get(k) || { index: -1, x: here.x, y: here.y, landmark: null }, cell: here, again: again });
        }

        /**
         * How fast this part of a walk goes, as a share of the walk's pace: speeding up from the stop it left and
         * slowing into the next over about half a cell each, never below a third of the pace (every walk eases in and
         * out, with its footsteps slowing to match: the footsteps follow the distance walked). `a` is the walk's move (its points left, a.went walked so far); d is
         * how far its next point still is.
         */
        function easeOf(a, d) {
            let rem = d;
            for (let i = 1; i < a.move.length; i++) rem += Math.hypot(a.move[i].x - a.move[i - 1].x, a.move[i].y - a.move[i - 1].y);
            const s = q => { const x = Math.max(0, Math.min(1, q / EASE)); return x * x * (3 - 2 * x); };
            return SLOWEST + (1 - SLOWEST) * Math.min(s(a.went || 0), s(rem));
        }
        function lookAheadYaw(points, dist) {
            let px = pos.x, py = pos.y, left = dist;
            for (const p of points) {
                const dx = p.x - px, dy = p.y - py, d = Math.hypot(dx, dy);
                if (d >= left) { const t = left / d; return Math.atan2((px + dx * t) - pos.x, -((py + dy * t) - pos.y)); }
                left -= d; px = p.x; py = p.y;
            }
            if (Math.hypot(px - pos.x, py - pos.y) < 1e-6) return yaw;
            return Math.atan2(px - pos.x, -(py - pos.y));
        }

        function moved(d) {
            stepAcc += d;
            while (stepAcc >= STEP) { stepAcc -= STEP; emit('step', { x: pos.x, y: pos.y }); }
            const cx = Math.floor(pos.x), cy = Math.floor(pos.y), k = key(cx, cy);
            if (k !== cellKey) {
                cellKey = k;
                if (M.cells.has(k)) walked.add(k);
                emit('cell', { x: cx, y: cy });
            }
        }

        function update(dt) {
            let budget = Math.max(0, Math.min(dt, 0.25));
            let guard = 0;
            while (budget > 1e-9 && queue.length && guard++ < 64) {
                const a = queue[0];
                if (a.arrive) { queue.shift(); arrive(a.arrive); return; }
                // (stopped beside a room: pauseAt; release() walks on)
                if (a.wait) { if (state !== 'paused') { state = 'paused'; emit('pause', a.wait); } return; }
                if (a.face != null) {
                    state = 'turning';
                    const d = angleDiff(yaw, a.face);
                    const can = turnRate * budget;
                    if (Math.abs(d) <= can) { yaw = norm(a.face); budget -= Math.abs(d) / turnRate; queue.shift(); continue; }
                    yaw = norm(yaw + Math.sign(d) * can);
                    budget = 0;
                    break;
                }
                if (a.move) {
                    state = 'walking';
                    if (!a.move.length) { queue.shift(); continue; }
                    const t = a.move[0];
                    const dx = t.x - pos.x, dy = t.y - pos.y, d = Math.hypot(dx, dy);
                    const v = speed * easeOf(a, d);
                    const can = v * budget;
                    const want = lookAheadYaw(a.move, 0.6);
                    if (d <= can) {
                        pos.x = t.x; pos.y = t.y; budget -= d / v; a.move.shift(); moved(d); a.went = (a.went || 0) + d;
                        if (!a.move.length) queue.shift();
                    } else {
                        pos.x += dx / d * can; pos.y += dy / d * can; moved(can); a.went = (a.went || 0) + can; budget = 0;
                    }
                    const turn = angleDiff(yaw, want), lim = turnRate * 1.6 * Math.max(dt, 0.001);
                    yaw = norm(yaw + Math.max(-lim, Math.min(lim, turn)));
                }
            }
        }

        /**
         * The next choice and the way out from it: where you stand (at a stop) or where this walk stops. null when
         * the next stop is the exit. { cell, heading, here, dir, turn, junction, deadEnd }
         */
        function hint() {
            const at = waiting() ? { cell: here, heading: heading, here: true }
                : ahead ? { cell: ahead.cell, heading: ahead.heading, here: false } : null;
            if (!at) return null;
            const k = key(at.cell.x, at.cell.y);
            const d = guideDir(at.cell);
            if (d == null) return null;
            return { cell: at.cell, heading: at.heading, here: at.here, dir: d, turn: turnOf(at.heading, d), junction: M.forks.get(k) || null, deadEnd: M.ways(at.cell).length === 1 };
        }
        /**
         * At a stop, the way toward the treasure still to find, by the fewest stops (null once it is found, or when not
         * at a stop). Follow the Trail names it after you keep exploring from the way out; unlike a way's kind it holds
         * where a loop also leads back to the exit.
         */
        function chestWay() {
            const t = (level.ends || []).find(e => e.kind === 'treasure');
            if (!t || treasureTaken || !waiting()) return null;
            const tk = key(t.x, t.y);
            let best = null, bd = Infinity;
            for (const o of optionsAt(here, heading)) {
                const e = M.leg(here, o.dir).end, ek = key(e.x, e.y);
                const d = ek === tk ? 0 : M.legsBetween(ek, tk);
                if (d < bd) { bd = d; best = o.turn; }
            }
            return best;
        }
        /** The way from here (or from where this walk stops; before the walk starts, from where you stand) to where the
         *  trail leads (the way out, or the errand stop set by setGuide) with the fewest choices, as cells, ending there:
         *  a thing lying in a corridor is as far as it goes. */
        function wayOn() {
            const d0 = state === 'ready' ? guideDir(here) : null;
            const h = state === 'ready' ? (d0 == null ? null : { cell: here, dir: d0 }) : hint();
            if (!h) return [];
            const out = [{ x: h.cell.x, y: h.cell.y }];
            let c = h.cell, d = h.dir;
            for (let guard = 0; guard < 2000 && d != null; guard++) {
                const l = M.leg(c, d);
                const gi = guide ? l.cells.findIndex(x => x.x === guide.x && x.y === guide.y) : -1;
                const upTo = gi >= 0 ? gi : l.cells.length - 1;
                for (let i = 1; i <= upTo; i++) out.push({ x: l.cells[i].x, y: l.cells[i].y });
                if (gi >= 0) break;
                c = l.end;
                d = guideDir(c);
            }
            return out;
        }

        /** The way on to the way out, whatever Guided's trail leads to (Peek Map's Show the Way: the map shows the way
         *  out, never the things in the maze), as cells; and its next choice, as hint() says it. */
        function wayOut() { const g = guide; guide = null; try { return wayOn(); } finally { guide = g; } }
        function hintOut() { const g = guide; guide = null; try { return hint(); } finally { guide = g; } }

        /** While walking: the cells still to walk on this leg, from the one you are in to where this walk stops. */
        function restOfWalk() {
            if (!leg || !ahead) return [];
            const i = leg.cells.findIndex(c => key(c.x, c.y) === cellKey);
            return leg.cells.slice(Math.max(0, i)).map(c => ({ x: c.x, y: c.y }));
        }
        /**
         * Guided's arrows on the floor, as cells (the arrows never overlap: one set at a time, in order of completion,
         * and when a task is done the next set shows): from
         * where you are to where the trail leads now, and no further (the errand stop's own cell; else the way out).
         * Walking, they start under your feet when the way on carries on from where this walk stops, and from there when
         * it turns back, or comes round again over the way you are walking (so they never run back over themselves or
         * cross); a stop on the way you are walking is just up to it. No cell is in it twice.
         */
        function trailOn() {
            let cells = wayOn();
            const rest = state === 'ready' ? [] : restOfWalk();
            if (rest.length) {
                const gi = guide ? rest.findIndex(c => c.x === guide.x && c.y === guide.y) : -1;
                const walked = new Set(rest.map(c => key(c.x, c.y)));
                if (gi >= 0) cells = rest.slice(0, gi + 1);
                else if (!cells.length) cells = guide ? [] : rest;          // (this walk ends at the way out)
                else if (!cells.slice(1).some(c => walked.has(key(c.x, c.y)))) cells = rest.concat(cells.slice(1));
            }
            const seen = new Set(), out = [];
            for (const c of cells) { const k = key(c.x, c.y); if (seen.has(k)) break; seen.add(k); out.push(c); }
            return out;
        }
        /**
         * Of errand stops [{ x, y }] (the same thing lying about in several places), the one to go for first: one on the
         * way you are walking (the nearer first), else the fewest stops from where you are (walking: from where this
         * walk stops); ties keep their order. null when none is on the maze.
         */
        function nearest(points) {
            const from = ahead ? ahead.cell : here, fk = key(from.x, from.y), rest = state === 'ready' ? [] : restOfWalk();
            let best = null, bd = Infinity;
            for (const p of points || []) {
                const g = goalOf(p);
                if (!g) continue;
                const on = rest.findIndex(c => c.x === p.x && c.y === p.y);
                const d = on >= 0 ? on / 1000 - 1 : Math.min.apply(null, g.ks.map(k => (k === fk ? 0 : M.legsBetween(fk, k))));
                if (d < bd) { bd = d; best = p; }
            }
            return best;
        }

        return {
            on: fn => { listeners.push(fn); },
            update: update,
            choose: choose,
            finish: finish,
            resume: resume,
            pauseAt: pauseAt,
            release: release,
            options: options,
            hint: hint,
            wayOn: wayOn,
            wayOut: wayOut,
            hintOut: hintOut,
            trailOn: trailOn,
            nearest: nearest,
            chestWay: chestWay,
            goBack: goBack,
            goalDone: goalDone,
            /** Where Guided's trail and the hints lead: an errand stop's cell { x, y }, or null for the way out. */
            setGuide: p => { guide = p ? goalOf(p) : null; },
            /** The fewest choices through these errand stops ([{ x, y }], in order) to the way out. */
            fewestThrough: ps => fewestThrough(M, ps.map(goalOf).filter(Boolean)),
            snapshot: snapshot,
            restore: restore,
            setSpeed: v => { speed = v; },
            get state() { return state; },
            get pos() { return { x: pos.x, y: pos.y }; },
            get yaw() { return yaw; },
            /** The committed way (0-3). */
            get heading() { return heading; },
            /** The stop you are at, or last left. */
            get cell() { return { x: here.x, y: here.y }; },
            /** The fork you are at or last left (null if that stop was not a fork). */
            get junction() { return M.forks.get(key(here.x, here.y)) || null; },
            get junctionIndex() { const j = M.forks.get(key(here.x, here.y)); return j ? j.route : -1; },
            /** Choices made, including each Turn around. */
            get decisions() { return decisions; },
            /** The fewest choices that reach the exit. */
            get optimal() { return optimal; },
            /** The fewest for this run: with the treasure's detour when it was fetched. */
            get target() { return currentTarget(); },
            /** The walk to the way out, counted the first time you got there: { decisions, mistakes, target }, or null
             *  before then. */
            get route() { return route ? { decisions: route.decisions, mistakes: route.mistakes, target: route.target } : null; },
            /** Choices that led away from the exit (a dead end, back toward the start). */
            get mistakes() { return mistakes; },
            get treasureTaken() { return treasureTaken; },
            /** This walk has been to the way out (and is exploring on, or standing there). */
            get exitSeen() { return visited.has(M.exitK); },
            /** Stopped at the way in (where Go Back is offered in a journey). */
            get atStart() { return state === 'deadend' && key(here.x, here.y) === M.startK; },
            /** This walk came in at the way out (walking back). */
            get fromExit() { return fromExit; },
            /** The errand stops done on this walk, in order ("x,y"). */
            get goalsDone() { return done.map(g => g.k); },
            /** Every cell walked into ("x,y"), in the order first walked, after those given (opts.walked). A copy. */
            get walked() { return Array.from(walked); }
        };
    }

    // --- cells walked, kept small for saving ------------------------------------------------------------------
    const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const orders = new WeakMap();
    /** A maze's cells in a fixed order (top to bottom, then left to right). */
    function orderOf(level) {
        let o = orders.get(level);
        if (!o) {
            const list = level.cells.slice().sort((a, b) => a.y - b.y || a.x - b.x).map(c => key(c.x, c.y));
            o = { list: list, index: new Map(list.map((k, i) => [k, i])) };
            orders.set(level, o);
        }
        return o;
    }
    /** Cells of a maze ("x,y") packed small: how many cells the maze has, then one bit a cell, six to a letter
     *  ("8c:AAgB..."). */
    function packCells(level, keys) {
        const o = orderOf(level), n = o.list.length, bits = new Uint8Array(n + 6);
        for (const k of keys || []) { const i = o.index.get(String(k)); if (i != null) bits[i] = 1; }
        let s = '';
        for (let i = 0; i < n; i += 6) { let v = 0; for (let b = 0; b < 6; b++) v = v * 2 + bits[i + b]; s += B64[v]; }
        return n.toString(36) + ':' + s;
    }
    /** The cells packCells packed ("x,y"); nothing for a save from another maze (its count differs) or a bad one. */
    function unpackCells(level, packed) {
        const m = /^([0-9a-z]+):([A-Za-z0-9_-]*)$/.exec(typeof packed === 'string' ? packed : '');
        const o = orderOf(level), out = [];
        if (!m || parseInt(m[1], 36) !== o.list.length) return out;
        for (let j = 0; j < m[2].length; j++) {
            const v = B64.indexOf(m[2][j]);
            for (let b = 0; b < 6; b++) { const i = j * 6 + b; if ((v & (32 >> b)) && i < o.list.length) out.push(o.list[i]); }
        }
        return out;
    }

    return { create: create, smoothPath: smoothPath, optimalDecisions: optimalDecisions, optimalWithTreasure: optimalWithTreasure, mapOf: mapOf, goalAt: goalAt, fewestThrough: fewestThrough, dirYaw: dirYaw, angleDiff: angleDiff, turnOf: turnOf, packCells: packCells, unpackCells: unpackCells, STEP: STEP };
})();
