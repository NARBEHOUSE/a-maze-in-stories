/**
 * NARBE A Maze In Stories - looking round at a fork, and looking back at any stop.
 *
 * The view turns far enough to see down each open path (tiny sideways glances are not enough), and the Auto Scan
 * timer never controls the camera.
 *
 * Works out how far the view is turned from the way you face (radians, + = right) and how far it tilts down, so it
 * can be tested without a browser. It never changes the way you face (left and right keep their meaning):
 *   - At a fork with no way highlighted it looks slowly down each open way in turn (ahead, left, ahead, right ...)
 *     and holds on each, for as long as you take. A closed way is never held: with no way straight on, the view
 *     sweeps from left to right through the middle.
 *   - At another stop (atStop: a dead end, the way in, the way out) there is no look round: the view holds ahead.
 *   - Two switches: highlighting Left, Straight or Right turns the view to face straight down that way and holds it
 *     there until the highlight moves (waiting never ends it). Highlighting Turn around turns the view right round to
 *     face back the way you came, at a fork or any other stop (the highlight previews the opposite direction),
 *     whichever way round is nearer from where the view looks
 *     (from straight ahead, by the right); choosing it then walks on from there. Peek and Pause are not ways to look
 *     down: with them highlighted the look round carries on from where the view is (at another stop, back ahead).
 *   - Auto Scan: the moving highlight never touches the view; the slow look round just carries on.
 *   - Facing what was chosen (face / release; a walk-in room's walls): a choice made without a highlight turning the
 *     view first (a click, a touch, Auto Scan) turns the view to face it, and it holds there while what was chosen is
 *     said. With two switches it holds until another way is highlighted; with Auto Scan until the scan moves on to
 *     the ways again (release), then the look round carries on from there.
 *   - Choosing: fold() hands the walker the view's turn (it turns on from where the view looks) and resets to ahead.
 *   - Paused, peeking, in a menu: the game stops calling update(), so the view holds still.
 *   - Beside a room with something on its floor to pick up (peer / unpeer): the walk stops at its doorway, the view
 *     turns right round to face into the room and tips down to the floor, holds while it is picked up, and turns back
 *     ahead before the walk goes on.
 *   - facing: the way the view looks down right now (shown on screen as "Looking: Left" and so on, and said once
 *     per way at a fork when nothing else is being said), so "Left" and "Straight" always mean the same as on the
 *     buttons whichever way the view has turned; 'back' while Turn around holds the view round.
 */

window.NMM = window.NMM || {};

NMM.Look = (function () {
    'use strict';

    const ANGLE = { left: -Math.PI / 2, straight: 0, right: Math.PI / 2 };
    const BACK = Math.PI;         // Turn around: right round (+ by the right, - by the left)
    const PACE = 0.75;            // looking round: about 2 s to turn 90 degrees (eased, so ~65 deg/s at its fastest)
    const AIM_PACE = 1.6;         // turning to face a highlighted way (Turn around: about 2 s right round)
    const HOLD_SIDE = 2.0;        // seconds spent looking down a side way
    const HOLD_AHEAD = 1.2;       // ... and straight ahead
    const FIRST_HOLD = 1.0;       // on arriving, before the first look aside
    const TILT_AIM = -0.13, TILT_FORK = -0.05;
    // Looking into a room beside the path for what lies on its floor (peer): about a second to turn to face it, eased,
    // and the view tipped down enough to see the floor just inside its doorway with the room's scene still in sight.
    const PEER_PACE = 1.6, TILT_PEER = -0.18;
    const sstep = t => t * t * (3 - 2 * t);
    /** An angle that looks back (Turn around's, either way round). */
    const isBack = a => a != null && Math.abs(a) > 3 * Math.PI / 4;

    function create() {
        let offset = 0, tilt = 0;
        let ways = null;            // the open ways at this fork (of left / straight / right); [] at another stop; null: walking
        let auto = false;
        let aim = null;             // the highlighted way's angle (two switches), or null
        let cycle = [], ci = 0;     // the look round: [{ a, hold }], and which of them we are on
        let move = null;            // { from, to, t, dur }
        let hold = 0;               // seconds still to hold
        let peer = null;            // looking into a room beside the path: { back } (back: turning back ahead); null: not
        let held = false;           // facing what was chosen (face), until another way is highlighted or release()

        function go(to, pace) {
            const d = Math.abs(to - offset);
            move = d < 1e-4 ? null : { from: offset, to: to, t: 0, dur: Math.max(0.45, d / pace) };
        }
        function buildCycle() {
            if (!ways.length) return [{ a: 0, hold: Infinity }];      // (another stop: no look round, the view holds ahead)
            const L = ways.indexOf('left') >= 0, S = ways.indexOf('straight') >= 0, R = ways.indexOf('right') >= 0;
            const ahead = { a: 0, hold: HOLD_AHEAD }, left = { a: ANGLE.left, hold: HOLD_SIDE }, right = { a: ANGLE.right, hold: HOLD_SIDE };
            if (!S && L && R) return [left, right];                 // sweeps through the middle without stopping
            const c = [ahead];
            if (L) c.push(left);
            if (L && R) c.push(ahead);
            if (R) c.push(right);
            return c;
        }
        function next() { ci = (ci + 1) % cycle.length; go(cycle[ci].a, PACE); hold = cycle[ci].hold; }
        function facingWay() {
            if (ways === null) return null;
            if (isBack(aim)) return 'back';
            if (!ways.length) return null;
            let best = null, bd = Infinity;
            for (const t of ways) { const d = Math.abs(ANGLE[t] - offset); if (d < bd - 1e-9) { bd = d; best = t; } }
            return best;
        }
        /** Carry on looking round from wherever the view is now (from looking back: at the pace of an aim). */
        function carryOn() {
            let best = 0;
            for (let i = 1; i < cycle.length; i++) if (Math.abs(cycle[i].a - offset) < Math.abs(cycle[best].a - offset)) best = i;
            ci = best;
            go(cycle[ci].a, isBack(offset) || !ways.length ? AIM_PACE : PACE);
            hold = cycle[ci].hold;
        }
        /** At a stop (a fork: its open ways; another stop: none). */
        function stopAt(turns, isAuto) {
            peer = null;
            held = false;
            ways = (turns || []).filter(t => ANGLE[t] != null);
            auto = !!isAuto;
            aim = null;
            cycle = buildCycle();
            ci = cycle[0].a === 0 ? 0 : -1;
            hold = ways.length ? FIRST_HOLD : Infinity;
            // (it looks ahead as it arrives; if it was still turned, it comes back ahead first)
            if (ways.length || Math.abs(offset) < 1e-4) move = null;
            else go(0, AIM_PACE);
        }

        return {
            /** Stopped at a fork: `turns` are its open ways (Turn around is not looked round, only aimed); `isAuto`:
             *  Auto Scan is on. */
            atFork: function (turns, isAuto) { stopAt(turns, isAuto); },
            /** Stopped at a dead end, the way in or the way out: no look round, but Turn around can still be aimed. */
            atStop: function (isAuto) { stopAt([], isAuto); },
            /** Not at a stop any more (walking on): the view settles straight ahead. */
            leave: function () { ways = null; aim = null; move = null; peer = null; held = false; },
            /**
             * Stopped beside a room on the walk (js/game/walker.js pauseAt): turn the view to `a` (radians from the way
             * you face, + right: the room's doorway) and tip it down to see what lies on its floor, from `from` (where
             * the view already looks: the walk's glance toward the room, handed over so nothing jumps).
             */
            peer: function (a, from) { ways = null; aim = null; peer = { back: false }; if (from != null) offset = from; go(a, PEER_PACE); },
            /** Done looking in: turn back to face the way on (peering ends once the view is ahead again). */
            unpeer: function () { if (peer) { peer.back = true; go(0, PEER_PACE); } },
            /** Auto Scan switched on or off (from Settings). */
            setAuto: function (on) { auto = !!on; if (auto && aim != null) { aim = null; carryOn(); } },
            /** The highlighted choice changed ('left' | 'straight' | 'right' | 'back' | null ...). */
            highlight: function (turn) {
                if (ways === null || auto) return;
                // (what was chosen stays faced while nothing, or it again, is highlighted; another way highlighted turns
                // to that one)
                if (held && (turn == null || ANGLE[turn] === aim)) return;
                held = false;
                const a = turn === 'back' ? (isBack(aim) ? aim : offset >= 0 ? BACK : -BACK)
                    : ways.indexOf(turn) >= 0 ? ANGLE[turn] : null;
                if (a === aim) return;
                aim = a;
                if (aim == null) carryOn();
                else go(aim, AIM_PACE);
            },
            /** Chosen without a highlight turning to it first (a click, a touch, Auto Scan): turn to face way `turn`
             *  and hold there (Auto Scan too), until another way is highlighted or release(). */
            face: function (turn) {
                if (ways === null || ANGLE[turn] == null) return;
                held = true;
                aim = ANGLE[turn];
                go(aim, AIM_PACE);
            },
            /** Stop holding what was chosen (Auto Scan: the scan has moved on to another way, `turn`; none given: at
             *  once): look round from there. */
            release: function (turn) {
                if (!held || (turn != null && (turn === 'back' ? isBack(aim) : ANGLE[turn] === aim))) return;
                held = false; aim = null; carryOn();
            },
            /** A way was chosen: hand over the view's turn (the walker turns on from there) and look ahead again. */
            fold: function () { const o = offset; offset = 0; ways = null; aim = null; move = null; peer = null; held = false; return o; },
            update: function (dt) {
                if (peer) {
                    if (move) {
                        move.t += dt;
                        const k = Math.min(1, move.t / move.dur);
                        offset = move.from + (move.to - move.from) * sstep(k);
                        if (k >= 1) move = null;
                    } else if (peer.back) { peer = null; offset = 0; }
                } else if (ways === null) {
                    offset += (0 - offset) * Math.min(1, dt * 4);
                } else if (move) {
                    move.t += dt;
                    const k = Math.min(1, move.t / move.dur);
                    offset = move.from + (move.to - move.from) * sstep(k);
                    if (k >= 1) move = null;
                } else if (aim == null) {
                    if (hold > 0) hold -= dt;
                    else next();
                }
                const want = peer ? (peer.back ? 0 : TILT_PEER) : ways === null ? 0 : aim != null ? TILT_AIM : ways.length ? TILT_FORK : 0;
                tilt += (want - tilt) * Math.min(1, dt * 3.5);
            },
            /** Looking into a room beside the path (peer), or turning back ahead from it. */
            get peering() { return !!peer; },
            /** Turned right round to the room and holding still there. */
            get peerSettled() { return !!peer && !peer.back && !move && Math.abs(tilt - TILT_PEER) < 0.03; },
            get offset() { return offset; },
            get tilt() { return tilt; },
            /**
             * The open way the view looks down: the nearest one to where it is turned, so it changes as the view
             * turns from one way to the next (the direction shown always says which way the view is looking); 'back'
             * while Turn around holds it round. null
             * away from a fork.
             */
            get facing() { return facingWay(); },
            /** Looking straight down that way and holding still there (not turning). */
            get settled() { const f = facingWay(); return !!f && !move && Math.abs((f === 'back' ? aim : ANGLE[f]) - offset) < 0.05; },
            /** Turn around is highlighted: the view is turned (or turning) right round. */
            get back() { return ways !== null && isBack(aim); },
            /** 'idle' (looking round, or holding ahead at another stop), 'aim' (holding a highlighted way), 'face'
             *  (holding what was chosen) or 'off' (walking). */
            get mode() { return peer ? 'peer' : ways === null ? 'off' : held ? 'face' : aim != null ? 'aim' : 'idle'; }
        };
    }

    return { create: create, ANGLE: ANGLE, BACK: BACK, PACE: PACE, AIM_PACE: AIM_PACE, HOLD_SIDE: HOLD_SIDE, HOLD_AHEAD: HOLD_AHEAD, PEER_PACE: PEER_PACE, TILT_PEER: TILT_PEER };
})();
