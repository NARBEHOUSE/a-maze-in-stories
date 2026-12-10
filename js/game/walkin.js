/**
 * NARBE A Maze In Stories - the rules of a walk-in room (data/rooms.js), kept apart from the screen and the 3D view
 * so they can be tested without a browser.
 *
 * A room is entered from its doorway, a path cell beside a travel scene (js/maze/decorator.js level.sights). Its
 * doorway is a stop only while something in it is still to be taken, or someone in it still has something to do with
 * you (at). Inside, its walls are the choices, like the
 * ways at a fork: left, front (straight ahead) and right, in that order, each named by what is on it; a wall with
 * nothing on it is left out, and the door behind you (Leave) always comes last (js/ui.js adds it). After each choice the
 * choices start again; you stay inside until you choose Leave.
 *
 * Choosing a wall:
 *   shut, and holding something    it opens (its shut line); the next choice takes what is inside
 *   holding something              it is taken (js/main.js says the find's own line, and its picture flies to the bag)
 *   someone still waiting there    you meet them (js/main.js, js/game/errands.js atRoom): they give, swap, or say what
 *                                  they want, as at a dead end
 *   anything else                  its line is said (what the story has made it now: `when`, then `took` once emptied;
 *                                  someone helped already: their wall's own line)
 */

window.NMM = window.NMM || {};

NMM.WalkIn = (function () {
    'use strict';

    /** The walls in scan order, and the turn each is (js/game/look.js faces it; js/ui.js uses its arrow). */
    const ORDER = ['left', 'front', 'right'];
    const TURN = { left: 'left', front: 'straight', right: 'right' };
    const SIDE = { left: 'left', straight: 'front', right: 'right' };
    /** Where a wall is, said to Guided ("The teapot is on the kitchen shelf, straight ahead."). */
    const WHERE = { left: 'on your left', front: 'straight ahead', right: 'on your right' };

    /** The room behind scene `sightId`'s doorway in theme `tid` (data/rooms.js), or null. */
    function defOf(tid, sightId) {
        const R = NMM.Rooms && NMM.Rooms[tid];
        return (R && sightId && R[sightId]) || null;
    }
    /** Every item the room's walls hold. */
    function holdsOf(def) { return ORDER.map(s => def.walls[s]).filter(w => w && w.holds).map(w => w.holds); }
    /** Everyone standing in the room (a wall's who). */
    function whoOf(def) { return ORDER.map(s => def.walls[s]).filter(w => w && w.who).map(w => w.who); }

    /**
     * The walk-in room whose doorway is path cell (x, y), while something in it is still to be taken or someone in it
     * still has something to do with you: { sg (the scene), def, id }, or null (no room there, or nothing left to do in
     * it: then the doorway is not a stop). o: { tid, level, errand }.
     */
    function at(o, x, y) {
        const er = o.errand, rm = er && er.roomAt ? er.roomAt(x, y) : null;
        if (!rm) return null;
        const sg = (o.level && o.level.sights || []).find(q => q.id === rm.room && q.hx === x && q.hy === y);
        const def = sg ? defOf(o.tid, sg.id) : null;
        if (!def) return null;
        const holds = holdsOf(def), who = whoOf(def);
        return rm.what.some(id => holds.indexOf(id) >= 0) || (rm.who || []).some(id => who.indexOf(id) >= 0) ? { sg: sg, def: def, id: sg.id } : null;
    }

    /**
     * One visit to a room. o: { has(id): you carry it; here(id): it is still in the room (not taken yet); waiting(who):
     * they still have something to do with you (js/game/errands.js roomAt); whoName(who): who they are, said
     * mid-sentence, for a wall named by them alone }.
     * What has been opened is kept for the visit (and handed back by opened() so a game saved inside keeps it).
     */
    function visit(def, o, opened) {
        const open = new Set(opened || []);
        const waiting = id => !!(o.waiting && o.waiting(id));
        /** What a wall is now: { side, turn, name, say, sound, holds (still here to take), shut (still shut), took,
         *  who (someone standing there), waiting (they still have something to do with you) } or null when nothing is
         *  on it. */
        function wall(side) {
            const w = def.walls[side];
            const name = w && (w.name || (w.who && o.whoName ? o.whoName(w.who) : w.who));
            if (!w || !name) return null;
            const here = !!(w.holds && o.here(w.holds));
            const out = { side: side, turn: TURN[side], name: name, say: w.say || '', sound: w.sound || null, holds: null, shut: false, took: false, at: w.at || 'in',
                who: w.who || null, waiting: !!(w.who && waiting(w.who)) };
            if (w.holds && !here) {
                out.took = true;
                if (w.took) { out.name = w.took.name || out.name; out.say = w.took.say || out.say; }
            } else if (here && w.shut && !open.has(side)) {
                out.shut = true;
                out.name = w.shut.name || out.name;
                out.say = w.shut.say || out.say;
                out.holds = w.holds;
            } else if (here) out.holds = w.holds;
            // (the story has changed it: the first that is true now)
            if (!out.shut && !out.holds && !out.waiting) {
                const c = (w.when || []).find(q => q && q.has && o.has(q.has));
                if (c) { if (c.name) out.name = c.name; if (c.say) out.say = c.say; }
            }
            return out;
        }
        return {
            def: def,
            wall: wall,
            /** The walls to choose from, in scan order (left, front, right), the empty ones left out. */
            walls: () => ORDER.map(wall).filter(Boolean),
            /**
             * Choose a wall: { kind: 'open' (it opened: say its line), 'take' (take what it holds: the caller takes it
             * and says the find's line), 'meet' (meet who is standing there: the caller does their errand step and
             * says what happened), 'say' (say its line), side, line, sound, holds, who }, or null.
             */
            choose: function (side) {
                const w = wall(side);
                if (!w) return null;
                if (w.shut) { open.add(side); return { kind: 'open', side: side, line: w.say, sound: w.sound, holds: w.holds, who: null }; }
                if (w.holds) return { kind: 'take', side: side, line: '', sound: w.sound, holds: w.holds, who: null };
                if (w.waiting) return { kind: 'meet', side: side, line: '', sound: w.sound, holds: null, who: w.who };
                return { kind: 'say', side: side, line: w.say, sound: w.sound, holds: null, who: w.who };
            },
            /** Guided: the wall with what you came for still on it, or who you came to see (side), or null. */
            guide: function () { const w = ORDER.map(wall).find(q => q && (q.holds || q.waiting)); return w ? w.side : null; },
            /**
             * Guided's line inside: where what you came for is ("The teapot is on the kitchen shelf, straight ahead."),
             * or who you came to see ("The ship's cook is on your left."). Something kept shut away is in what it is
             * kept in, open or not ("in the snack locker").
             */
            guideLine: function (itemName) {
                const w = ORDER.map(wall).find(q => q && (q.holds || q.waiting));
                if (!w) return '';
                if (!w.holds) return cap(the(w.name)) + ' is ' + WHERE[w.side] + '.';
                if (!itemName) return '';
                const raw = def.walls[w.side], where = (raw.shut && raw.shut.name) || w.name;
                return cap(the(itemName)) + ' is ' + (w.at === 'on' ? 'on ' : 'in ') + where + ', ' + WHERE[w.side] + '.';
            },
            /** The walls opened so far (to save). */
            opened: () => Array.from(open),
            /** Nothing left to take in the room, and nobody in it waiting for you. */
            empty: () => holdsOf(def).every(id => !o.here(id)) && whoOf(def).every(id => !waiting(id))
        };
    }

    function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
    function the(s) { return String(s || '').replace(/^(a|an) /i, 'the '); }

    return { ORDER: ORDER, TURN: TURN, SIDE: SIDE, WHERE: WHERE, defOf: defOf, holdsOf: holdsOf, whoOf: whoOf, at: at, visit: visit };
})();
