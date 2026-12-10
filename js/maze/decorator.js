/**
 * NARBE A Maze In Stories - dresses a generated maze from a theme.
 *
 * Adds what the player hears and sees: a floor surface for every corridor (footsteps), a landmark at forks (a looping
 * sound in one front corner), a character at every dead end, the treasure, the way in and the way out. With an errand
 * (data/errands.js; opts.errand) there is no treasure: the errand's people wait at dead ends, at home, and its stalls
 * stand on the way (level.stops).
 *
 * Difficulty grows through sound, not just size (MAZEGAME.MD):
 *   Easy   - a unique landmark at every fork on the way, very different floors.
 *   Medium - landmarks at most forks on the way; some turns are told by counting openings.
 *   Hard   - fewer landmarks, look-alike sounds near each other, look-alike floors.
 * Distinctive things are sparse enough that players can remember where they are: a landmark, a travel scene or a
 * character is used at most once in a maze (and a landmark at most once in a whole place, across its two mazes:
 * `exclude`). There are quieter stretches where the landscape itself is the interest: corridors past the last travel scene are just the place itself; things that belong somewhere particular
 * (a rocket on its pad: `place: 'exit'`) are only put there.
 *
 * Headless: runs in Node for the tests.
 */

window.NMM = window.NMM || {};

NMM.Decorator = (function () {
    'use strict';

    const U = NMM.Util;
    const G = NMM.Generator;

    /**
     * landmarks: chance a fork on the way gets one. maxUnmarked: never more unmarked forks in a row than this (keeps
     * counting short). offRoute: chance a fork off the way gets one of the landmarks left over. surface/family: weights
     * for the next pick being the same id, the same sound group/family, or something different.
     */
    const KNOBS = {
        easy:   { landmarks: 1,    maxUnmarked: 0, offRoute: 0.5,  surface: { same: 0,    group: 0.05, other: 1 },    family: { same: 0.02, other: 1 } },
        medium: { landmarks: 0.75, maxUnmarked: 1, offRoute: 0.4,  surface: { same: 0.15, group: 0.6,  other: 1 },    family: { same: 0.5,  other: 1 } },
        hard:   { landmarks: 0.6,  maxUnmarked: 2, offRoute: 0.3,  surface: { same: 0.4,  group: 1,    other: 0.45 }, family: { same: 1,    other: 0.35 } }
    };

    const key = (x, y) => x + ',' + y;

    /**
     * Dead-end homes (data/themes/*.js gags[id].home.set, built by js/render/kit.js) that need no end wall behind them
     * (a pen, a pool, a pile of gold); the rest (a doorway, a hole in the wall, a web across it, the crab pots' net hung
     * on it) keep theirs. (The crab pots were here: with open water behind the end wall it was a low quay wall, and the
     * net hung up on it floated in the air. Every object has to belong where it is.)
     */
    const OPEN_HOMES = ['pen', 'perch', 'pool', 'tub', 'tomb', 'hoard', 'tree', 'log', 'plinth', 'pad'];

    /** Landmark mounts that stand against a wall of the fork's square (in a front corner with a wall beside it). */
    const WALL_MOUNTS = ['wall', 'shelf', 'hearth'];
    /**
     * How landmark `id` stands in place `areaId` (data/themes/*.js landmarks[id].mount; js/render/kit.js builds it):
     * 'ceiling', 'wall', 'shelf', 'hearth', 'ground', 'tree', 'air', 'raised', 'far', 'flat', or null (on the floor:
     * nothing stands on a plinth any more), so squeaking bats hang from the ceiling, never sit on the ground. A mount { areaId: kind } is for those places only. At the harbour `by` decides
     * instead; hanging needs a roof or beams, and standing far out needs open ground round the paths (else it stands on
     * the floor).
     */
    function mountOf(theme, areaId, id) {
        const lm = theme && theme.landmarks && theme.landmarks[id], area = theme && theme.areas && theme.areas[areaId];
        if (!lm || !lm.mount) return null;
        const kitL = area && area.look && area.look.kit;
        if (kitL && kitL.harbour && lm.by) return null;
        const m = typeof lm.mount === 'string' ? lm.mount : lm.mount[areaId] || null;
        if (m === 'ceiling' && !(kitL && (kitL.ceiling || kitL.beams))) return 'ground';
        if (m === 'far' && !(kitL && kitL.grounds && area.look.outdoor)) return 'ground';
        return m;
    }
    /**
     * What holds landmark `id` up in place `areaId` (data/themes/*.js landmarks[id].stand, a word or { areaId: word };
     * js/render/kit.js builds it in 3D): 'post' hung from a post's arm, 'bitt' on a mooring bollard, 'branch' perched on
     * a tree's branch, 'perch' on a perch, 'bough' hanging from a tree's bough, 'skep' a hive hung from a branch, 'pond'
     * in a little pond, 'barrel', 'pillar', 'pedestal', 'mushroom', 'pumpkin' on top of one, 'coop' by its hen house,
     * 'rig' on a test stand, 'wheel' in its wheel, 'melt' in its meltwater, 'hood' under an iron hood and flue, 'pole' on
     * a tall pole, 'frame' hung in a bell frame, 'bracket' hung from a wall bracket, 'hoard' among the gold, 'winch' its
     * chain over a pulley, 'spout' over a rain barrel; null: as its mount says. Never changes where it stands (mountOf
     * and `by` decide that): only what it stands on or hangs from there.
     */
    function standOf(theme, areaId, id) {
        const lm = theme && theme.landmarks && theme.landmarks[id];
        if (!lm || !lm.stand) return null;
        return typeof lm.stand === 'string' ? lm.stand : lm.stand[areaId] || null;
    }

    /**
     * decorate(maze, theme, { area, knobs, exclude: landmark ids the place's other maze uses, exit: { name, phrase,
     * arch: true } (a way on to the place's next maze instead of the area's own exit), start: { name, phrase },
     * errand: { steps: [{ who } | { at } | { find, count }], exit: { keeper } } (data/errands.js) }) -> a new level
     * object (the maze is not changed). The same maze + theme + options always give the same dressing.
     *
     * level.stops (with an errand), in step order: { step, kind: 'end', x, y, who } (a dead end, where that person
     * lives), { step, kind: 'room', x, y (the path cell at its doorway), who, room } (that person stands in a walk-in
     * room: a `who` step with a `room`), { step, kind: 'sight', x, y (the path cell beside it), at } (a stall you walk past), or one per thing
     * lying about: { step, kind: 'find', x, y (a corridor cell), k (which of them: 0, 1, 2 ... nearest the start
     * first), find (the thing), near (the landmark nearest it, or null) }. A step whose place could not be found has no
     * stop (tests/maze.test.cjs checks every campaign stage has them all). level.keeper: who stands in the way out (the
     * errand's exit.keeper; met nowhere else in the maze), or null.
     */
    function decorate(maze, theme, opts) {
        opts = opts || {};
        const k = Object.assign({}, KNOBS[maze.difficulty] || KNOBS.easy, opts.knobs || {});
        const r = U.rng(U.hash('nmm-dress', maze.version, maze.seed, maze.difficulty, theme.id, opts.area || ''));
        const areaId = theme.areas[opts.area] ? opts.area : r.pick(Object.keys(theme.areas));
        const area = theme.areas[areaId];

        const level = JSON.parse(JSON.stringify(maze));
        level.theme = theme.id;
        level.area = areaId;
        level.areaName = area.name;
        level.ambience = area.ambience;
        level.exitInfo = Object.assign({}, opts.exit || area.exit);
        level.startInfo = Object.assign({ name: 'the way in', phrase: 'the way in' }, opts.start || {});
        const cells = G.index(level);

        // Floors: one surface per corridor; the way's corridors follow the difficulty's look-alike rules, side ways take
        // the floor of the corridor they leave now and then, else a new one.
        const pickSurface = prev => r.weighted(area.surfaces.map(id => {
            if (!prev) return [id, 1];
            if (id === prev) return [id, k.surface.same];
            if (theme.surfaces[id].group === theme.surfaces[prev].group) return [id, k.surface.group];
            return [id, k.surface.other];
        }));
        let prev = null;
        const surf = new Map();               // cell key -> surface (corridors, then stops)
        for (const c of level.corridors) {
            if (c.segment < 0) continue;
            c.surface = pickSurface(prev);
            prev = c.surface;
            level.segments[c.segment].surface = c.surface;
            for (const x of c.cells) surf.set(key(x.x, x.y), c.surface);
        }
        for (const s of level.segments) if (!s.surface) s.surface = prev || area.surfaces[0];     // (a corridor of no cells)
        const stopSurface = p => surf.get(key(p.x, p.y));
        for (const c of level.corridors) {
            if (c.segment >= 0) continue;
            const near = stopSurface(c.a) || stopSurface(c.b) || null;
            c.surface = near && r.chance(0.55) ? near : pickSurface(near);
            for (const x of c.cells) surf.set(key(x.x, x.y), c.surface);
            for (const p of [c.a, c.b]) if (!surf.has(key(p.x, p.y))) surf.set(key(p.x, p.y), c.surface);
        }
        level.junctions.forEach((j, i) => {
            j.surfaceIn = level.segments[i].surface;
            j.surfaceOut = level.segments[i + 1] ? level.segments[i + 1].surface : j.surfaceIn;
            surf.set(key(j.x, j.y), j.surfaceIn);
        });
        surf.set(key(level.start.x, level.start.y), level.segments[0].surface);
        surf.set(key(level.exit.x, level.exit.y), level.segments[level.segments.length - 1].surface);
        level.surfaces = {};
        for (const c of level.cells) level.surfaces[key(c.x, c.y)] = surf.get(key(c.x, c.y)) || level.segments[0].surface;

        // Landmarks: each one once (in the whole place); forks on the way first, then a few off it.
        const exclude = new Set(opts.exclude || []);
        const used = new Set();
        let lastFamily = null, unmarkedRun = 0;
        const pool = () => area.landmarks.filter(id => !used.has(id) && !exclude.has(id));
        // A landmark that belongs against a wall stands in a front corner with a wall beside it (a fork with ways on both
        // sides of that corner has none), and such a fork gets another landmark when there is one: at the harbour
        // (look.kit.harbour) one that belongs against a building (`by: 'wall'`: the shell chimes outside their shop, the
        // accordion by the tavern door), everywhere else one mounted on a wall (mountOf: a clock, the air vent, the galley
        // hearth). One that stands far out on the open ground ('far': the rocket engine, the ice cream van) the same, in
        // a front corner with no path or open water kept clear beyond it. (The same draws either way, so every other
        // choice in the maze stays as it was.)
        const kitL = area.look && area.look.kit, atHarbour = !!(kitL && kitL.harbour);
        const mountHere = id => mountOf(theme, areaId, id);
        // (`wall`: one hung from the ceiling that is slung along a wall when it can be: a sailor's hammock)
        const needsWall = id => (atHarbour && theme.landmarks[id].by ? theme.landmarks[id].by === 'wall' : WALL_MOUNTS.indexOf(mountHere(id)) >= 0 || !!(theme.landmarks[id].wall && mountHere(id)));
        const sideOf = (f, corner) => (corner === 'left' ? (f.heading + 3) % 4 : (f.heading + 1) % 4);
        // (a wall with open water or ground kept clear behind it is a low quay wall or fence: nothing hangs on that)
        const wallCorners = f => {
            const c = cells.get(key(f.x, f.y)), h = f.heading, out = [];
            const solid = s => !c.open[s] && !keptClear.has(key(f.x + G.DX[s], f.y + G.DY[s]));
            if (c) for (const corner of ['left', 'right']) { const side = sideOf(f, corner); if (solid(h) || solid(side)) out.push(corner); }
            return out;
        };
        // (beyond the corner: no path, no open water a ship or a rocket keeps clear, nothing of the place's other maze)
        const keptClear = new Set((level.water || []).map(w => key(w.x, w.y)).concat(Array.from(opts.avoid || [])));
        const farCorners = f => ['left', 'right'].filter(corner => {
            const side = sideOf(f, corner), dk = key(f.x + G.DX[f.heading] + G.DX[side], f.y + G.DY[f.heading] + G.DY[side]);
            return !cells.has(dk) && !keptClear.has(dk);
        });
        const pickLandmark = f => {
            let p = pool();
            if (!p.length) return null;
            if (f) {
                const walls = wallCorners(f).length > 0, far = farCorners(f).length > 0;
                const fits = id => (walls || !needsWall(id)) && (far || mountHere(id) !== 'far');
                if (!p.every(fits) && p.some(fits)) p = p.filter(fits);
            }
            const id = r.weighted(p.map(id => [id, lastFamily && theme.landmarks[id].family === lastFamily ? k.family.same : k.family.other]));
            used.add(id);
            lastFamily = theme.landmarks[id].family;
            return id;
        };
        const cornerFor = (id, f) => {
            const coin = r.chance(0.5) ? 'left' : 'right';
            const ok = needsWall(id) ? wallCorners(f) : mountHere(id) === 'far' ? farCorners(f) : null;
            return !ok || !ok.length || ok.indexOf(coin) >= 0 ? coin : ok[0];
        };
        const forkAt = new Map(level.forks.map(f => [f.id, f]));
        for (let i = 0; i < level.junctions.length; i++) {
            const j = level.junctions[i], f = forkAt.get(key(j.x, j.y));
            // Keep enough landmarks back for the forks still to come (never more than maxUnmarked in a row), so a
            // long maze does not spend them all at the start.
            const later = level.junctions.length - i - 1;
            const reserve = k.maxUnmarked > 0 ? Math.floor(later / (k.maxUnmarked + 1)) : later;
            const marked = unmarkedRun >= k.maxUnmarked || (r.chance(k.landmarks) && pool().length > reserve);
            const id = marked ? pickLandmark(f) : null;
            if (!id) { j.landmark = null; j.corner = null; f.landmark = null; f.corner = null; unmarkedRun++; continue; }
            unmarkedRun = 0;
            j.landmark = f.landmark = id;
            j.corner = f.corner = cornerFor(id, f);      // front-left or front-right corner, seen on arrival
        }
        for (const f of level.forks) {
            if (f.route >= 0) continue;
            const id = r.chance(k.offRoute) ? pickLandmark(f) : null;
            f.landmark = id;
            f.corner = id ? cornerFor(id, f) : null;
        }
        // One left over for a fork it cannot stand at (the last one in the pool, at a crossing with no wall in its square:
        // the stew pot's fire out in the open would be a fire hazard anywhere but a well ventilated kitchen) changes
        // places with one at another fork that stands anywhere, and where that fork has
        // the wall (or the open ground) it needs. No draws: every other choice in the maze stays as it was.
        {
            const fitsAt = (id, f) => (!needsWall(id) || wallCorners(f).length > 0) && (mountHere(id) !== 'far' || farCorners(f).length > 0);
            const keepCorner = (id, f) => {
                const ok = needsWall(id) ? wallCorners(f) : mountHere(id) === 'far' ? farCorners(f) : null;
                return !ok || ok.indexOf(f.corner) >= 0 ? f.corner : ok[0];
            };
            const junctionAt = new Map(level.junctions.map(j => [key(j.x, j.y), j]));
            const put = (f, id, corner) => {
                f.landmark = id;
                f.corner = id ? (corner !== undefined ? corner : keepCorner(id, f)) : null;
                const j = junctionAt.get(key(f.x, f.y));
                if (j) { j.landmark = f.landmark; j.corner = f.corner; }
            };
            // (never more than maxUnmarked forks in a row on the way without one)
            const runsOK = () => {
                if (!(k.maxUnmarked > 0)) return true;
                let run = 0;
                for (const j of level.junctions) { run = j.landmark ? 0 : run + 1; if (run > k.maxUnmarked) return false; }
                return true;
            };
            for (const f of level.forks) {
                if (!f.landmark || fitsAt(f.landmark, f)) continue;
                const other = level.forks.find(o => o !== f && o.landmark && fitsAt(o.landmark, f) && fitsAt(f.landmark, o));
                if (other) { const a = f.landmark, b = other.landmark; put(f, b); put(other, a); continue; }
                // (else to a fork without one that has its wall, the nearest along the way: this one left without, or
                // given the one from a third fork, so the way is never left too long without one)
                const id = f.landmark, was = f.corner;
                const near = level.forks.filter(o => !o.landmark && fitsAt(id, o))
                    .sort((a, b) => ((a.route < 0) !== (f.route < 0)) - ((b.route < 0) !== (f.route < 0)) || Math.abs(a.route - f.route) - Math.abs(b.route - f.route));
                let done = false;
                for (const o of near) {
                    put(o, id); put(f, null);
                    if (runsOK()) { done = true; break; }
                    for (const p of level.forks) {
                        if (p === f || p === o || !p.landmark || !fitsAt(p.landmark, f)) continue;
                        const q = p.landmark, qc = p.corner;
                        put(f, q, fitsAt(q, f) && keepCorner(q, Object.assign({}, f, { corner: was })) || was); put(p, null);
                        if (runsOK()) { done = true; break; }
                        put(p, q, qc); put(f, null);
                    }
                    if (done) break;
                    put(o, null); put(f, id, was);
                }
            }
        }

        // Dead ends get characters (no one twice in a row, and spread over all of them); the treasure gets its prize.
        // (a dead end with open water or ground behind it gets someone whose home needs no wall behind it: the store
        // room door stood in a quay wall with the sea behind. That is the open water a ship, a rocket or the jetty keeps
        // clear, anywhere, and the corner a landmark by the water keeps open: js/render/kit.js groundOf)
        // Errands replace the chest. Everyone the
        // errand needs waits at one dead end, at home, and is met nowhere else in this maze (the cook you meet is the
        // cook); everyone else fills the other dead ends as before.
        const errand = opts.errand && opts.errand.steps ? opts.errand : null;
        const deepK = new Set();
        if (errand) {
            for (const e of level.ends) if (e.kind === 'treasure') { e.kind = 'deadend'; delete e.prize; deepK.add(key(e.x, e.y)); }
            for (const c of level.cells) if (c.kind === 'treasure') c.kind = 'deadend';
            for (const j of level.junctions) for (const x of j.exits) if (x.kind === 'treasure') x.kind = 'deadend';
        }
        // (who stands in the way out, a keeper, such as someone standing in the way to your ship, is not at a dead end
        // too)
        const keeperId = errand && errand.exit && errand.exit.keeper && theme.gags[errand.exit.keeper] ? errand.exit.keeper : null;
        level.keeper = keeperId;
        const who = errand ? errand.steps.map(s => s.who).concat(keeperId ? [keeperId] : []).filter((id, i, a) => id && theme.gags[id] && a.indexOf(id) === i) : [];
        const fillers = area.gags.filter(id => who.indexOf(id) < 0);
        const gags = r.shuffle(fillers.length ? fillers : area.gags);
        const seaK = new Set((level.water || []).map(w => key(w.x, w.y)));
        for (const f of level.forks) {
            const lm = f.landmark && theme.landmarks[f.landmark];
            if (!lm || lm.by !== 'water') continue;
            const h = f.heading, side = f.corner === 'left' ? (h + 3) % 4 : (h + 1) % 4;
            seaK.add(key(f.x + G.DX[h] + G.DX[side], f.y + G.DY[h] + G.DY[side]));
            for (const d of [h, side]) seaK.add(key(f.x + G.DX[d], f.y + G.DY[d]));
        }
        const openHome = id => {
            const h = theme.gags[id] && theme.gags[id].home;
            return !h || OPEN_HOMES.indexOf(area.look && area.look.outdoor && h.out && h.out.set ? h.out.set : h.set) >= 0;
        };
        const backOf = e => key(e.x + G.DX[e.dir], e.y + G.DY[e.dir]);
        let gi = 0;
        for (const e of level.ends) {
            if (e.kind === 'deadend') {
                let id = gags[gi++ % gags.length];
                if (seaK.has(backOf(e)) && !openHome(id)) id = gags.find(openHome) || id;
                e.gag = id;
            } else e.prize = area.treasure.name;
        }
        // (the tour names the treasure from its fork on the way)
        for (const j of level.junctions) for (const x of j.exits) if (x.kind === 'treasure') x.prize = area.treasure.name;

        // (an errand's stalls first, so they stand on the way; and a room down a side way for each of its things lying
        // about, all but one of several, and for each person standing in a walk-in room: placeStops)
        const inRooms = errand ? new Set(errand.steps.filter(s => s.who && s.room).map(s => s.who)).size : 0;
        placeSights(level, theme, area, r, cells, opts.avoid ? new Set(opts.avoid) : null, errand ? errand.steps.map(s => s.at).filter(Boolean) : [],
            errand ? errand.steps.filter(s => s.find).reduce((t, s) => t + roomsFor(s.count || 1), 0) + inRooms : 0);
        // (the same for a berth's open water and what a cannon or a crane looks out over, which can reach behind a dead
        // end placed before them: js/render/kit.js groundOf keeps it open)
        const seaOpen = new Set();
        for (const s of level.sights) {
            const sg = theme.sights && theme.sights[s.id];
            if (!sg || !(sg.water || sg.by === 'water')) continue;
            const px = -G.DY[s.dir], py = G.DX[s.dir];
            for (const d of [s.dir, (s.dir + 1) % 4, (s.dir + 3) % 4]) seaOpen.add(key(s.x + G.DX[d], s.y + G.DY[d]));
            for (let t = 1; t <= 2; t++) for (let u = -1; u <= 1; u++) seaOpen.add(key(s.x + G.DX[s.dir] * t + px * u, s.y + G.DY[s.dir] * t + py * u));
        }
        for (const e of level.ends) if (e.kind === 'deadend' && seaOpen.has(backOf(e)) && !openHome(e.gag)) e.gag = gags.find(openHome) || e.gag;
        if (errand) placeStops(level, errand, r, deepK, e => seaK.has(backOf(e)) || seaOpen.has(backOf(e)), openHome, cells, theme, area);
        return level;
    }

    /**
     * A thing kept in a walk-in room, or someone standing in one (data/errands.js a find or who step's `room`,
     * data/rooms.js): the room down a side way
     * picked for it becomes that room. It is picked as ever (the dice are thrown the same, so nothing else in the maze
     * moves) and then renamed; a scene of that name standing elsewhere in the maze takes the picked one's name in its
     * place. Only between two rooms (the same building round them), neither a stall nor one already holding a thing.
     */
    function nameRoom(level, sg, id, theme, area, used, stalls) {
        if (sg.id === id || !theme || settingOf(theme, area, sg.id) !== 'room' || settingOf(theme, area, id) !== 'room') return;
        const other = level.sights.find(q => q !== sg && q.id === id);
        if (other && (used.has(id) || stalls.has(id))) return;
        if (other) {
            other.id = sg.id;
            for (const seg of level.segments) seg.sights = seg.sights.map(x => (x === id ? sg.id : x));
        }
        sg.id = id;
    }

    /** How many of an errand's `n` things lying about lie in rooms down side ways (the rest on a side way's floor): one
     *  alone, else all but one (most things lie in those rooms, now and then one along the path). */
    const roomsFor = n => (n > 1 ? n - 1 : 1);

    /**
     * The errand's stops (level.stops). Its people go to dead ends: the first to the long side way the chest used to
     * be at; each later one to one of the three dead ends that add the fewest choices to the walk through the stops so
     * far and on to the way out (the dressing's dice pick which), so an errand grows a maze by a few choices, not by as
     * many again. Each stands where their home fits (a doorway needs a wall behind it, so not where open water or ground
     * is behind the dead end). Someone met twice in one errand keeps one home. Its stalls are the travel scenes
     * placeSights put first, on the way. Its things lying about (`find`: such as three coins to find in the maze) lie
     * down side ways, so you go down a side way for them: a thing alone, and all but one of
     * several, on the floor of a room placeSights kept down a side way (`room`: its travel scene's id; the stop is the
     * path cell beside it, where the walk stops and turns to look in, so you see the thing you need before you pick it
     * up); the last of several, and
     * any no room is left for, on the floor of its own side way, two thirds of the way down to its dead end; when the
     * side ways run out, on a loop, then on the way itself. Never on a stall's path cell or beside it, beside the way out
     * (where a keeper stands), or on a dead end (someone lives there). The landmark nearest each (`near`) is what
     * people say it lies near.
     */
    function placeStops(level, errand, r, deepK, openBehind, openHome, cells, theme, area) {
        const startK = key(level.start.x, level.start.y), exitK = key(level.exit.x, level.exit.y);
        const A = G.analyse(cells, startK, exitK);
        const far = new Map();
        const legs = (a, b) => {
            if (a === b) return 0;
            if (!far.has(a)) {
                const d = new Map([[a, 0]]);
                let front = [a];
                while (front.length) {
                    const next = [];
                    for (const k of front) for (const l of A.legsOf.get(k)) {
                        const ek = key(l.end.x, l.end.y);
                        if (!d.has(ek)) { d.set(ek, d.get(k) + 1); next.push(ek); }
                    }
                    front = next;
                }
                far.set(a, d);
            }
            const d = far.get(a);
            return d.has(b) ? d.get(b) : 1e6;
        };
        const walk = ks => { let v = 0, at = startK; for (const k of ks) { v += legs(at, k); at = k; } return v + legs(at, exitK); };
        const ends = level.ends.filter(e => e.kind === 'deadend');
        const taken = new Set(), chosen = [];
        // (things lying about: see above)
        const deadK = new Set(ends.map(e => key(e.x, e.y)));
        const blocked = new Set();
        for (const sg of level.sights || []) { blocked.add(key(sg.hx, sg.hy)); for (let d = 0; d < 4; d++) blocked.add(key(sg.hx + G.DX[d], sg.hy + G.DY[d])); }
        for (let d = 0; d < 4; d++) blocked.add(key(level.exit.x + G.DX[d], level.exit.y + G.DY[d]));
        const usedCell = new Set(), usedCorr = new Set();
        /** How many steps along the paths from cell key k0 to every cell. */
        const stepsFrom = k0 => {
            const d = new Map([[k0, 0]]);
            let front = [k0];
            while (front.length) {
                const nx = [];
                for (const k of front) {
                    const c = cells.get(k);
                    if (!c) continue;
                    for (let dir = 0; dir < 4; dir++) {
                        const nk = key(c.x + G.DX[dir], c.y + G.DY[dir]);
                        if (c.open[dir] && cells.has(nk) && !d.has(nk)) { d.set(nk, d.get(k) + 1); nx.push(nk); }
                    }
                }
                front = nx;
            }
            return d;
        };
        const fromStart = stepsFrom(startK);
        /** The landmark nearest cell key k along the paths (at a fork that has one), or null. */
        const nearOf = k => {
            const d = stepsFrom(k);
            let best = null, bd = Infinity;
            for (const f of level.forks || []) {
                const fk = key(f.x, f.y);
                if (f.landmark && d.has(fk) && d.get(fk) < bd) { bd = d.get(fk); best = f.landmark; }
            }
            return best;
        };
        /** Where the next thing lying about goes: { c (its corridor), cell }, or null when there is nowhere. */
        const findSpot = () => {
            const tiers = [
                level.corridors.filter(c => c.segment < 0 && (deadK.has(key(c.a.x, c.a.y)) || deadK.has(key(c.b.x, c.b.y)))),
                level.corridors.filter(c => c.segment < 0),
                level.corridors.filter(c => c.segment >= 0),
                level.corridors
            ];
            for (let t = 0; t < tiers.length; t++) {
                const cand = [];
                for (const c of tiers[t]) {
                    if (t < 3 && usedCorr.has(c)) continue;
                    const free = c.cells.filter(x => !blocked.has(key(x.x, x.y)) && !usedCell.has(key(x.x, x.y)));
                    if (!free.length) continue;
                    // (toward its dead end: a leg's cells run from a to b)
                    const seq = deadK.has(key(c.a.x, c.a.y)) && !deadK.has(key(c.b.x, c.b.y)) ? free.slice().reverse() : free;
                    cand.push({ c: c, cell: seq[Math.min(seq.length - 1, Math.floor(seq.length * 2 / 3))] });
                }
                if (cand.length) return r.pick(cand);
            }
            return null;
        };
        // (the rooms down side ways a thing can lie in: placeSights kept them; never a stall's)
        const stalls = new Set(errand.steps.filter(s => s.at).map(s => s.at)), usedRoom = new Set();
        const rooms = (level.sights || []).filter(sg => sg.segment < 0 && sg.lies && !stalls.has(sg.id));
        level.stops = [];
        errand.steps.forEach((s, i) => {
            if (s.find) {
                const spots = [], n = s.count || 1;
                for (let k = 0; k < n; k++) {
                    // (in a room you walk up to and look into, all but one of several; that one, or any no room is left
                    // for, on the floor of a side way)
                    const left = k < roomsFor(n) ? rooms.filter(sg => !usedRoom.has(sg.id)) : [];
                    if (left.length) {
                        const sg = r.pick(left);
                        // (a thing kept in a walk-in room, data/errands.js `room`: the room picked becomes that one)
                        if (s.room && !k) nameRoom(level, sg, s.room, theme, area, usedRoom, stalls);
                        usedRoom.add(sg.id);
                        spots.push({ x: sg.hx, y: sg.hy, room: sg.id });
                        continue;
                    }
                    const sp = findSpot();
                    if (!sp) break;
                    usedCorr.add(sp.c);
                    usedCell.add(key(sp.cell.x, sp.cell.y));
                    spots.push({ x: sp.cell.x, y: sp.cell.y });
                }
                // (the nearest the start first: Guided's trail goes to them in that order)
                spots.sort((p, q) => (fromStart.get(key(p.x, p.y)) || 0) - (fromStart.get(key(q.x, q.y)) || 0));
                spots.forEach((p, k) => {
                    const st = { step: i, kind: 'find', x: p.x, y: p.y, k: k, find: s.find, near: nearOf(key(p.x, p.y)) };
                    if (p.room) st.room = p.room;
                    level.stops.push(st);
                });
                return;
            }
            if (s.who) {
                const prev = level.stops.find(p => p.who === s.who);
                if (prev) { level.stops.push(Object.assign({}, prev, { step: i })); if (prev.kind === 'end') chosen.push(key(prev.x, prev.y)); return; }
                // (someone standing in a walk-in room, data/errands.js `room`: a room down a side way, picked as a thing's
                // is and renamed that room; with none left that can be, they are at home at a dead end as ever)
                if (s.room) {
                    const left = rooms.filter(sg => !usedRoom.has(sg.id));
                    const sg = left.length ? r.pick(left) : null;
                    if (sg) {
                        nameRoom(level, sg, s.room, theme, area, usedRoom, stalls);
                        usedRoom.add(sg.id);
                        if (sg.id === s.room) { level.stops.push({ step: i, kind: 'room', x: sg.hx, y: sg.hy, who: s.who, room: sg.id }); return; }
                    }
                }
                const fits = e => !taken.has(e) && (!openBehind(e) || openHome(s.who));
                let e = !chosen.length ? ends.find(x => deepK.has(key(x.x, x.y)) && fits(x)) : null;
                if (!e) {
                    const cand = ends.filter(fits).length ? ends.filter(fits) : ends.filter(x => !taken.has(x));
                    const scored = r.shuffle(cand).map(x => ({ e: x, v: walk(chosen.concat([key(x.x, x.y)])) })).sort((a, b) => a.v - b.v);
                    e = scored.length ? r.pick(scored.slice(0, 3)).e : null;
                }
                if (!e) return;
                taken.add(e);
                chosen.push(key(e.x, e.y));
                e.gag = s.who;
                level.stops.push({ step: i, kind: 'end', x: e.x, y: e.y, who: s.who });
            } else if (s.at) {
                const sg = (level.sights || []).find(x => x.id === s.at);
                if (sg) level.stops.push({ step: i, kind: 'sight', x: sg.hx, y: sg.hy, at: s.at });
            }
        });
    }

    /**
     * A travel scene's setting (theme.sights[id].setting; its size and room make sense for what it is: a computer is
     * not in a small alcove but in a room with computers in it):
     *   'room'  a room the size of a cell, seen through its doorway (js/render/kit.js builds it, furnished);
     *   'yard'  a yard of open ground with low walls round it;
     *   'view'  something big out on the open ground, at its real size, seen over a low wall from a lookout.
     * Yards and views only where the place has open ground beside its paths (look.kit.grounds); elsewhere they keep
     * the alcove open to the sky they always had (null: that alcove).
     */
    function settingOf(theme, area, id) {
        // (no theme: the Peek Map's plan, which draws every scene's alcove the same small size; js/render/overhead.js)
        const sg = theme && theme.sights && theme.sights[id], s = sg && sg.setting, kitL = area && area.look && area.look.kit;
        if (s === 'room') return 'room';
        if ((s === 'yard' || s === 'view') && kitL && kitL.grounds && !kitL.harbour) return s;
        return null;
    }

    /** The cells beside a scene's alcove (x, y; dir: from its path into it) at (t ahead, u to the side). */
    function besideOf(x, y, dir, list) {
        const px = -G.DY[dir], py = G.DX[dir];
        return list.map(([t, u]) => key(x + G.DX[dir] * t + px * u, y + G.DY[dir] * t + py * u));
    }
    const KEEP = {
        room: [[1, 0], [0, -1], [0, 1], [1, -1], [1, 1]],                       // its building
        yard: [[1, 0], [0, -1], [0, 1], [1, -1], [1, 1]],                       // the open ground round it
        view: [[0, -1], [0, 1], [1, -1], [1, 0], [1, 1], [2, -1], [2, 0], [2, 1]] // the lookout's sides and the ground out to it
    };
    /**
     * Every cell a level's travel scenes keep (their alcoves, and what a room's building, a yard's or a view's open
     * ground needs round them), as "x,y": a campaign place's other maze keeps out of them (data/campaigns.js).
     */
    function sightKeep(level, theme) {
        const out = new Set(), area = theme.areas[level.area];
        for (const s of level.sights || []) {
            out.add(key(s.x, s.y));
            const st = settingOf(theme, area, s.id);
            if (st) for (const k of besideOf(s.x, s.y, s.dir, KEEP[st])) out.add(k);
        }
        return out;
    }

    /**
     * Travel scenes (plenty to take in as you travel): set pieces in side alcoves along corridors, on
     * straight cells away from their ends; the way's corridors first (one each, two on long ones), then side ways,
     * each scene used once. A niche is an empty cell beside the path that touches no other path and no other niche.
     * `side` of them (not the errand's stalls, `first`) are kept for side ways, for its things lying about to lie in;
     * any no side way has room for stand on the way after all.
     * level.sights: [{ id, x, y (the niche), hx, hy (the path cell), dir (path -> niche), side ('left' | 'right' as you
     * walk the corridor from its first stop), segment (-1 off the way), routeIndex, lies (a thing can lie on its
     * floor: not a boat's berth, nor what looks out to sea) }].
     */
    function placeSights(level, theme, area, r, cellAt, avoid, first, side) {
        const taken = new Set();
        // The open water a moored boat looks out on (beyondClear), and what a room's building, a yard's or a view's
        // open ground keeps round it (KEEP): no later scene's alcove may stand in it.
        const view = new Set();
        // (a campaign place's other maze, and what its scenes keep: `avoid`, in this maze's frame)
        const busy = k => cellAt.has(k) || (avoid !== null && avoid.has(k));
        const free = (x, y, hx, hy) => {
            const k = key(x, y);
            if (busy(k) || taken.has(k) || view.has(k)) return false;
            for (let d = 0; d < 4; d++) {
                const nx = x + G.DX[d], ny = y + G.DY[d];
                if (nx === hx && ny === hy) continue;
                const nk = key(nx, ny);
                if (busy(nk) || taken.has(nk)) return false;
            }
            return true;
        };
        const routeIdx = new Map(level.route.map((c, i) => [key(c.x, c.y), i]));
        const lastSeg = level.segments.length - 1;
        const sights = theme.sights || {};
        // Boats (sights with `water`) are moored in a berth: at a harbour (look.kit.outside.water) only where the berth
        // opens onto open water beyond it; elsewhere (a sea cave) a pool in the rock. Nothing else stands in the open
        // water an open way out or start keeps clear (level.water).
        const water = new Set((level.water || []).map(w => key(w.x, w.y)));
        const kitL = area.look && area.look.kit;
        const harbour = !!(area.look && area.look.outdoor && kitL && kitL.outside && kitL.outside.water);
        const beyondOf = (x, y, d) => {
            const px = -G.DY[d], py = G.DX[d], out = [];
            for (let t = 1; t <= 2; t++) for (let u = -1; u <= 1; u++) out.push(key(x + G.DX[d] * t + px * u, y + G.DY[d] * t + py * u));
            return out;
        };
        const beyondClear = (x, y, d) => beyondOf(x, y, d).every(k => !busy(k) && !taken.has(k));
        // (and at the harbour what looks out to sea, `by: 'water'`: the cannon on its gun platform, the crane at the quay's
        // edge, needs the same open water beyond it)
        const seaward = id => !!(sights[id] && (sights[id].water || (harbour && sights[id].by === 'water')));
        // (something big out on the open ground, a view, needs the same: the ground out to it clear of the maze, and its
        // lookout's sides too)
        const viewOf = id => settingOf(theme, area, id) === 'view';
        const lookoutClear = (x, y, d) => beyondClear(x, y, d) && besideOf(x, y, d, [[0, -1], [0, 1]]).every(k => !busy(k) && !taken.has(k));
        // (only a boat's berth may be in that open water itself: a view's lookout stood in the apron a rocket keeps clear)
        const fits = (id, x, y, d) => (sights[id].water || !water.has(key(x, y))) &&
            (seaward(id) ? !harbour || beyondClear(x, y, d) : viewOf(id) ? lookoutClear(x, y, d) : true);
        // (a room's sides are built up, a yard's or a view's ground is open: never the same cell for both, or a room's
        // wall stood with open ground behind it and nothing built round its outside)
        const massNeed = new Set(), openNeed = new Set(), ROOM_SIDES = [[1, 0], [0, -1], [0, 1]];
        // (and behind every dead end: a home's end wall, a door or a shelf in it, stands full height, built round)
        for (const e of level.ends || []) if (e.kind === 'deadend') massNeed.add(key(e.x + G.DX[e.dir], e.y + G.DY[e.dir]));
        // (and behind the wall a landmark hangs on, a clock, the waterfall, a stable front, the air vent: a yard's or a
        // view's open ground there would make it a low garden wall, and the landmark would have to stand on the ground,
        // a picture of a wall thing standing loose. js/render/kit.js hangs it on the wall ahead if it can, else on the
        // one beside its corner)
        for (const f of level.forks || []) {
            const c = f.landmark && f.corner ? cellAt.get(key(f.x, f.y)) : null;
            if (!c || WALL_MOUNTS.indexOf(mountOf(theme, level.area, f.landmark)) < 0) continue;
            const side = f.corner === 'left' ? (f.heading + 3) % 4 : (f.heading + 1) % 4;
            const behind = s => key(f.x + G.DX[s], f.y + G.DY[s]);
            const d = [f.heading, side].find(s => !c.open[s] && !water.has(behind(s)) && !(avoid !== null && avoid.has(behind(s))));
            if (d !== undefined) massNeed.add(behind(d));
        }
        const agrees = (id, x, y, d) => {
            const st = settingOf(theme, area, id);
            if (st === 'room') return besideOf(x, y, d, ROOM_SIDES).every(k => !openNeed.has(k));
            // (nor what the place's other maze keeps: its rooms' sides are in `avoid` too)
            if (st === 'yard' || st === 'view') return [key(x, y)].concat(besideOf(x, y, d, KEEP[st])).every(k => !massNeed.has(k) && !(avoid !== null && avoid.has(k)));
            return true;
        };
        const atExit = r.shuffle(area.sights.filter(id => sights[id] && sights[id].place === 'exit'));
        let pool = r.shuffle(area.sights.filter(id => sights[id] && sights[id].place !== 'exit'));
        // (an errand's stalls go first: data/errands.js steps with `at`)
        if (first && first.length) pool = first.filter(id => pool.indexOf(id) >= 0).concat(pool.filter(id => first.indexOf(id) < 0));
        // (and `side` of them are kept for side ways, for the errand's things lying about to lie in: rooms you walk up
        // to and look into, never a stall, a boat's berth, something that looks out to sea, or a view if it can help it.
        // Most things lie in those rooms.)
        let spare = [];
        if (side > 0) {
            const can = pool.filter(id => (!first || first.indexOf(id) < 0) && !seaward(id) && !sights[id].water).reverse();
            spare = can.filter(id => !viewOf(id)).concat(can.filter(viewOf)).slice(0, side);
            pool = pool.filter(id => spare.indexOf(id) < 0);
        }
        level.sights = [];
        for (const s of level.segments) s.sights = [];
        const corridors = level.corridors.filter(c => c.cells.length >= 3);
        const order = corridors.filter(c => c.segment >= 0).concat(r.shuffle(corridors.filter(c => c.segment < 0)));
        /** Travel scenes along corridor c, from the list `from()` gives (the spare ones first down a side way). */
        const dress = (c, from) => {
            const forExit = c.segment === lastSeg && atExit.length;
            if (!forExit && !from().length) return;
            const n = c.cells.length;
            const want = c.segment >= 0 && n >= 6 ? 2 : 1;
            const spots = want === 2 ? [Math.round((n - 1) * 0.3), Math.round((n - 1) * 0.7)] : [Math.round((n - 1) * 0.5)];
            for (const target of spots) {
                const list = from();
                const first = forExit && !level.sights.some(s => atExit.indexOf(s.id) >= 0) ? atExit[0] : list[0];
                if (!first) break;
                // (a boat with no berth onto open water here, or a cannon with no sea to point at: the next scene that
                // needs no open water stands here instead)
                const ids = [first];
                if (seaward(first) || viewOf(first)) { const alt = list.find(x => x !== first && !seaward(x) && !viewOf(x)); if (alt) ids.push(alt); }
                let placed = null, id = null;
                for (const cand of ids) {
                    for (const p of [0, 1, -1, 2, -2].map(o => target + o).filter(p => p >= 0 && p <= n - 1)) {
                        const cc = c.cells[p], cell = cellAt.get(key(cc.x, cc.y));
                        if (!cell || cell.kind !== 'path') continue;
                        const before = p > 0 ? c.cells[p - 1] : c.a;
                        const heading = [0, 1, 2, 3].find(d => before.x + G.DX[d] === cc.x && before.y + G.DY[d] === cc.y);
                        if (heading == null) continue;
                        for (const side of r.shuffle(['left', 'right'])) {
                            const d = G.turnDir(heading, side);
                            const x = cc.x + G.DX[d], y = cc.y + G.DY[d];
                            if (!free(x, y, cc.x, cc.y) || !fits(cand, x, y, d) || !agrees(cand, x, y, d)) continue;
                            placed = { x: x, y: y, hx: cc.x, hy: cc.y, dir: d, side: side, segment: c.segment, routeIndex: routeIdx.has(key(cc.x, cc.y)) ? routeIdx.get(key(cc.x, cc.y)) : -1 };
                            break;
                        }
                        if (placed) break;
                    }
                    if (placed) { id = cand; break; }
                }
                if (!placed) continue;
                taken.add(key(placed.x, placed.y));
                if (harbour && seaward(id)) for (const k of beyondOf(placed.x, placed.y, placed.dir)) view.add(k);
                const st = settingOf(theme, area, id);
                if (st) for (const k of besideOf(placed.x, placed.y, placed.dir, KEEP[st])) view.add(k);
                if (st === 'room') for (const k of besideOf(placed.x, placed.y, placed.dir, ROOM_SIDES)) massNeed.add(k);
                else if (st) for (const k of [key(placed.x, placed.y)].concat(besideOf(placed.x, placed.y, placed.dir, KEEP[st]))) openNeed.add(k);
                placed.id = id;
                // (a thing lying about can lie on its floor: not a boat's berth or what looks out to sea)
                if (!seaward(id) && !sights[id].water) placed.lies = true;
                if (atExit[0] === id) atExit.shift(); else { pool = pool.filter(x => x !== id); spare = spare.filter(x => x !== id); }
                level.sights.push(placed);
                if (c.segment >= 0) level.segments[c.segment].sights.push(id);
            }
        };
        for (const c of order) dress(c, () => (c.segment < 0 ? spare.concat(pool) : pool));
        // (spare ones no side way had room for go back on the way, so no scene is lost)
        if (spare.length) for (const c of order) if (c.segment >= 0 && spare.length) dress(c, () => spare);
        level.sights.sort((a, b) => (a.routeIndex < 0) - (b.routeIndex < 0) || a.routeIndex - b.routeIndex);
    }

    /** "x,y" -> surface id for every cell (corridors, forks, dead ends, the start and the exit). */
    function surfaceMap(level) {
        const m = new Map();
        if (level.surfaces) for (const k of Object.keys(level.surfaces)) m.set(k, level.surfaces[k]);
        return m;
    }

    /**
     * Where a fork's landmark stands, in cell units (cell centres are at +0.5): toward a front corner as you arrive.
     * inset 0.5 is the corner itself; OUTSIDE (0.72) is just past it, in the empty diagonal cell, so the landmark stands
     * beside the fork and never in a path (the game, its sound and the map all use OUTSIDE). The diagonal cell is always
     * empty: corridors never touch.
     */
    const OUTSIDE = 0.72;
    function landmarkSpot(j, inset) {
        inset = inset == null ? 0.32 : inset;
        const h = j.heading;
        const side = j.corner === 'left' ? (h + 3) % 4 : (h + 1) % 4;
        return {
            x: j.x + 0.5 + G.DX[h] * inset + G.DX[side] * inset,
            y: j.y + 0.5 + G.DY[h] * inset + G.DY[side] * inset
        };
    }

    return { KNOBS: KNOBS, OUTSIDE: OUTSIDE, OPEN_HOMES: OPEN_HOMES, decorate: decorate, surfaceMap: surfaceMap, landmarkSpot: landmarkSpot, settingOf: settingOf, sightKeep: sightKeep, KEEP: KEEP, mountOf: mountOf, standOf: standOf, WALL_MOUNTS: WALL_MOUNTS };
})();
