/**
 * NARBE A Maze In Stories - the game's sound world, with plain HTML5 <audio> only (the hub's rule: no Web
 * Audio API; an AudioContext can take down the Electron renderer).
 *
 * Positional sound without Web Audio: every placed sound has two files, the same sound in only the
 * LEFT channel (<id>_L.mp3) and only the RIGHT (<id>_R.mp3). Two <audio> elements play them together;
 * their two volumes (equal-power) put the sound left, right or ahead, and near or far. Every other effect is
 * a file made by tools/sound-process.py, crossfaded here by volume.
 *
 *   footsteps   a loop per floor (the floor under you), only while walking; or, with singleSteps(true),
 *               one step at a time (footstep(), called by the walk at each step): the floor's next single
 *               step, a little to the left and right in turn
 *   landmarks   each junction's sound loops from its corner: louder as you come near, panned to its
 *               side as you turn (the nearest three play). With no open line to it through the maze, it
 *               sounds as if through a wall: its muffled copy (muf_<id>) fades in as the clear one fades out
 *   sights      a travel scene makes one soft sound as you pass it, from its side
 *   music       one tune per area (Settings > Music), crossfaded
 *   cues        dead-end characters, the treasure, the exit, the junction choice knock (panned); getting and
 *               giving things, a gate, the way out and a chest play the world's own little tune
 *               (<cue>_pirate, _space, _castle)
 *   rooms       indoor places echo: every sound there also plays its room's echo (echo_<room>_<id>, centred,
 *               fading more slowly with distance than the sound itself); single steps have it baked in
 *
 * Every file is optional: a missing sound is simply silent (speech carries everything).
 */

window.NMM = window.NMM || {};

NMM.Audio = (function () {
    'use strict';

    const S = () => NMM.Settings;
    const G = () => NMM.Generator;
    const idx = () => NMM.SoundIndex || {};
    const has = id => !!(id && idx()[id]);
    const url = (id, side) => 'assets/sound/' + id + (side ? '_' + side : '') + '.mp3';

    const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
    /** Every sound effect (footsteps, landmarks, sights, cues, room echoes) plays 30% quieter than its file and the
     *  caps below allow, so the world sits well under the voice even when nothing is said. Voices and music keep
     *  their own levels. */
    const EFFECTS = 0.7;
    function sfx() { return S().get('sound') ? S().volume() * EFFECTS : 0; }
    function musicVol() { return S().musicVolume(); }

    /** Indoor places and the room each sounds like: a wooden hold, a stone cave, a metal station, a stone castle hall
     *  (tools/sound-process.py makes each room's echo for every sound heard there, reading this table through
     *  tools/make-sounds.cjs --places). Outdoor places have no echo. */
    const ROOMS = { hold: 'wood', caves: 'cave', treasure: 'cave', station: 'metal', library: 'hall', portrait: 'hall', dungeon: 'hall' };
    const WORLD_ROOM = { pirate: 'wood', space: 'metal', castle: 'hall' };   // a new indoor place not in ROOMS yet
    function roomOf(th, areaId) {
        const a = th && th.areas && th.areas[areaId];
        if (!a || !a.look || a.look.outdoor) return null;
        return ROOMS[areaId] || WORLD_ROOM[th.id] || 'hall';
    }
    /** The cues with a little tune of their own in each world (tools/make-sounds.cjs: <cue>_<world>). */
    const WORLD_CUES = ['ui_get', 'ui_give', 'ui_gate', 'exit_reached', 'treasure_sparkle'];

    function el(src, loop) {
        let a = null;
        try { a = new Audio(src); a.loop = !!loop; a.preload = 'auto'; } catch (e) { a = null; }
        return a;
    }
    function play(a) { if (!a) return; try { const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* none */ } }
    function stopEl(a) { if (!a) return; try { a.pause(); } catch (e) { /* none */ } }
    function vol(a, v) { if (a) { try { a.volume = clamp01(v); } catch (e) { /* none */ } } }
    function timeOf(a) { try { return (a && a.currentTime) || 0; } catch (e) { return 0; } }
    function seek(a, t) { if (!a) return; try { const d = a.duration; a.currentTime = d > 0 ? t % d : t; } catch (e) { /* none */ } }

    // --- under the voice ----------------------------------------------------------------------------------
    //
    // No sound plays over the spoken voice. assets/sound-levels.js (tools/sound-levels.cjs) holds how
    // loud each file is; the hub's voice is about -21 dBFS on that scale. Caps, in dBFS at full Volume (the Volume
    // setting still scales everything: at the default Medium a sound sits 3.7 dB under its cap, and EFFECTS takes
    // 3.1 dB more off every effect):
    //   one-shots (characters, travel scenes, cues)  at most 9 dB under the voice at Medium
    //   landmarks (heard passing their corner, with their room's echo)  at most 9 dB under the voice at Medium
    // A sound over its cap drops by at least 30%, and further where it needs to. Landmarks also dip 9 dB more while
    // anything is said (update()).
    const CAP_SHOT = -23.3, CAP_LANDMARK = -23.3;
    const levels = () => NMM.SoundLevels || {};
    /** The volume factor (0..1) that keeps these layers ([id, gain] pairs that play together) under `cap`. */
    function under(cap, layers) {
        let p = 0;
        for (const [id, gain] of layers) {
            const l = id ? levels()[id] : null;
            if (l != null && gain > 0) p += Math.pow(10, (l + 20 * Math.log10(gain)) / 10);
        }
        if (!(p > 0)) return 1;
        const db = 10 * Math.log10(p);
        return db > cap ? Math.min(0.7, Math.pow(10, (cap - db) / 20)) : 1;
    }

    /** A placed sound: two elements (left-only, right-only). pan -1 (left) .. 1 (right). */
    function Placed(id, loop) {
        this.id = id;
        this.l = el(url(id, 'L'), loop);
        this.r = el(url(id, 'R'), loop);
        this.on = false;
    }
    Placed.prototype.set = function (gain, pan) {
        const a = (clamp01((pan + 1) / 2)) * Math.PI / 2;
        vol(this.l, gain * Math.cos(a));
        vol(this.r, gain * Math.sin(a));
    };
    Placed.prototype.start = function () { if (this.on) return; this.on = true; play(this.l); play(this.r); };
    Placed.prototype.stop = function () { this.on = false; stopEl(this.l); stopEl(this.r); };
    Placed.prototype.seek = function (t) { seek(this.l, t); seek(this.r, t); };

    // --- one-shots -------------------------------------------------------------------------------------

    let world = null, room = null;           // the theme ('pirate', 'space', 'castle') and the room you are in (or null)

    /** A cue's own tune in this world, when there is one (ui_win and ui_treasure are the same as exit_reached and
     *  treasure_sparkle, so they get the world's tune too). */
    const CUE_ALIAS = { ui_win: 'exit_reached', ui_treasure: 'treasure_sparkle' };
    function cueOf(id) {
        const w = (CUE_ALIAS[id] || id) + '_' + world;
        return world && WORLD_CUES.indexOf(CUE_ALIAS[id] || id) >= 0 && has(w) ? w : id;
    }

    /** Play a sound once: placed (pan) when it has _L/_R copies, else centred; indoors with its room's echo. */
    function shot(id, gain, pan) {
        id = cueOf(id);
        if (!has(id) || sfx() <= 0) return;
        const e = room ? 'echo_' + room + '_' + id : null;
        const asked = gain == null ? 0.8 : gain;
        const g = asked * under(CAP_SHOT, [[id, asked], [has(e) ? e : null, asked]]) * sfx();
        if (idx()[id].p && pan != null) {
            const p = new Placed(id, false);
            p.set(g, pan);
            p.start();
        } else {
            const a = el(url(id), false);
            vol(a, g);
            play(a);
        }
        if (has(e)) { const a = el(url(e), false); vol(a, g); play(a); }
    }

    // --- music -------------------------------------------------------------------------------------------
    //
    // Music plays only on the menus, story pages and results, and quietly. Learn the Way and the maze
    // have none: the player finds the way by ear, so music would get in the way.

    // 30% under the old 0.2 so speech sits clearly on top (louder music made the spoken voice hard to hear).
    const MUSIC_GAIN = 0.14;
    let tune = null, tuneId = null, fadeOut = [];
    function music(id) {
        id = id ? 'music_' + id : null;
        if (id === tuneId) { if (tune) tune._target = musicVol() * MUSIC_GAIN; return; }
        if (tune) fadeOut.push({ a: tune, v: tune.volume });
        tune = null; tuneId = id;
        if (!id || !has(id) || musicVol() <= 0) return;
        tune = el(url(id), true);
        vol(tune, 0);
        tune._target = musicVol() * MUSIC_GAIN;
        play(tune);
    }
    function refreshVolumes() {
        if (tune) tune._target = musicVol() * MUSIC_GAIN;
        if (musicVol() <= 0 && tune) { stopEl(tune); tune = null; tuneId = null; }
    }

    // --- landmarks: clear, through a wall, and their room's echo ------------------------------------------------

    const QUIET = 0.002;                     // a layer this quiet is paused (and picks up in step when needed again)

    /** A landmark's voice: its loop (placed); the same loop as through a wall (muf_<id>, placed), crossfaded with it by
     *  how open the way to it is; and indoors the room's echo of it (centred). */
    function Voice(id) {
        this.clear = new Placed(id, true);
        this.mufId = has('muf_' + id) ? 'muf_' + id : null;
        this.muf = null;                     // made when first needed
        const e = room ? 'echo_' + room + '_' + id : null;
        this.wet = has(e) ? el(url(e), true) : null;
        this.wetOn = false;
        this.open = null;                    // 0 (behind walls) .. 1 (an open line), eased
        // kept under the voice where it is loudest: walking past its corner, with its echo
        const near = clamp01(1 - lmInset / REACH);
        this.k = under(CAP_LANDMARK, [[id, Math.pow(near, 1.2) * LM_DRY], [this.wet ? e : null, Math.pow(near, 0.6) * LM_WET]]);
    }
    /** The time the voice is at (from whichever loop is playing). */
    Voice.prototype.time = function () { return this.clear.on ? timeOf(this.clear.l) : this.muf && this.muf.on ? timeOf(this.muf.l) : 0; };
    Voice.prototype.set = function (gain, pan, open, wet, dt) {
        this.open = this.open == null ? open : this.open + (open - this.open) * Math.min(1, dt * 3);
        const o = this.mufId ? this.open : 1;
        const cg = gain * o, mg = gain * (1 - o);
        if (cg > QUIET && !this.clear.on) { const t = this.time(); if (this.muf && this.muf.on) this.clear.seek(t); this.clear.start(); }
        if (mg > QUIET && !(this.muf && this.muf.on)) {
            const t = this.time();
            if (!this.muf) this.muf = new Placed(this.mufId, true);
            this.muf.seek(t);
            this.muf.start();
        }
        if (cg <= QUIET && this.clear.on && this.muf && this.muf.on) this.clear.stop();
        if (mg <= QUIET && this.muf && this.muf.on) this.muf.stop();
        this.clear.set(cg, pan);
        if (this.muf) this.muf.set(mg, pan);
        if (this.wet) {
            vol(this.wet, wet);
            if (wet > QUIET && !this.wetOn) { seek(this.wet, this.time()); this.wetOn = true; play(this.wet); }
            else if (wet <= QUIET && this.wetOn) { this.wetOn = false; stopEl(this.wet); }
        }
    };
    Voice.prototype.stop = function () { this.clear.stop(); if (this.muf) this.muf.stop(); if (this.wet) { this.wetOn = false; stopEl(this.wet); } };

    let cellMap = null;
    /** Does a straight line between two points (in cells) pass only through open sides of the maze's cells? */
    function clearLine(ax, ay, bx, by) {
        let cx = Math.floor(ax), cy = Math.floor(ay);
        const tx = Math.floor(bx), ty = Math.floor(by), K = G().key;
        let cur = cellMap.get(K(cx, cy));
        if (!cur) return false;
        const dx = bx - ax, dy = by - ay, sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
        const ddx = dx !== 0 ? Math.abs(1 / dx) : Infinity, ddy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
        let mx = dx !== 0 ? (dx > 0 ? cx + 1 - ax : ax - cx) * ddx : Infinity;
        let my = dy !== 0 ? (dy > 0 ? cy + 1 - ay : ay - cy) * ddy : Infinity;
        const ex = sx > 0 ? 1 : 3, ey = sy > 0 ? 2 : 0;          // the sides crossed: east/west, south/north
        const pass = (c, d) => !!(c && c.open[d]);
        for (let guard = 0; (cx !== tx || cy !== ty) && guard < 64; guard++) {
            if (Math.abs(mx - my) < 1e-9) {                      // through a corner: either way round will do
                const viaX = pass(cur, ex) && pass(cellMap.get(K(cx + sx, cy)), ey);
                const viaY = pass(cur, ey) && pass(cellMap.get(K(cx, cy + sy)), ex);
                if (!viaX && !viaY) return false;
                cx += sx; cy += sy; mx += ddx; my += ddy;
            } else if (mx < my) {
                if (!pass(cur, ex)) return false;
                cx += sx; mx += ddx;
            } else {
                if (!pass(cur, ey)) return false;
                cy += sy; my += ddy;
            }
            cur = cellMap.get(K(cx, cy));
            if (!cur) return false;
        }
        return true;
    }
    /** How open the way to a fork's landmark is, 0..1: the share of a few straight lines, from around you to around
     *  the fork (its middle, and toward the landmark's corner), that pass no wall. */
    function openness(pos, j, p) {
        if (!cellMap) return 1;
        const fx = j.x + 0.5, fy = j.y + 0.5;
        const kx = fx + Math.max(-0.35, Math.min(0.35, p.x - fx)), ky = fy + Math.max(-0.35, Math.min(0.35, p.y - fy));
        const dx = fx - pos.x, dy = fy - pos.y, len = Math.hypot(dx, dy) || 1;
        const ox = -dy / len * 0.22, oy = dx / len * 0.22;
        let n = 0;
        for (const s of [0, 1, -1]) {
            if (clearLine(pos.x + ox * s, pos.y + oy * s, fx, fy)) n++;
            if (clearLine(pos.x + ox * s, pos.y + oy * s, kx, ky)) n++;
        }
        return n / 6;
    }

    // --- the world around the walker ------------------------------------------------------------------------

    let level = null, theme = null, surfaces = null;
    let step = null, stepId = null, stepGain = 0;
    const marks = new Map();                 // fork id -> { voice }
    let duck = 1;                            // the world goes quiet under speech
    const heard = new Set();                 // sights already sounded this walk
    let lmInset = 0.72;                      // where a fork's landmark stands (a maze-kit place: in its square's corner)
    let lastPos = null;                      // where the walker was at the last update
    const REACH = 3.4;                       // a landmark is heard within this many cells
    const LM_DRY = 0.95, LM_WET = 0.95;      // a landmark's loop and its room's echo, close by (before its cap)

    function enter(lv, th) {
        leave();
        level = lv; theme = th;
        world = th && th.id || null;
        room = roomOf(th, lv.area);
        surfaces = NMM.Decorator.surfaceMap(lv);
        cellMap = G().index(lv);
        lmInset = th.areas[lv.area] && th.areas[lv.area].look.kit ? 0.26 : NMM.Decorator.OUTSIDE;
        heard.clear();
        music(null);            // no music while learning the way or walking it
    }

    function leave() {
        roomSounds(null);
        for (const m of marks.values()) m.voice.stop();
        marks.clear();
        if (step) { stopEl(step); step = null; stepId = null; }
        for (const a of feet.values()) stopEl(a);
        feet.clear();
        level = null; room = null; cellMap = null; lastPos = null;      // (the world stays: the way out's tune follows)
    }

    /**
     * Call every frame with the walker's position (cells), heading and whether it is walking. In a walk-in room pos is
     * null (the maze is not heard) and inRoom is true while its own sounds play (the walk screen showing).
     */
    function update(pos, yaw, walking, dt, inRoom) {
        dt = Math.min(0.1, dt || 0.016);
        // music fades
        if (tune && tune._target != null) { const v = tune.volume + (tune._target - tune.volume) * Math.min(1, dt * 1.5); vol(tune, v); }
        fadeOut = fadeOut.filter(f => { f.v -= dt * 0.8; if (f.v <= 0) { stopEl(f.a); return false; } vol(f.a, f.v); return true; });
        // World sounds never mask a spoken choice or line: they dip while the voice speaks. Any speech counts: queued
        // lines, and the scan labels, screen titles and choices said at once (busy() alone missed those).
        const V = NMM.Voice;
        const speaking = !!(V && (V.idle ? !V.idle() : V.busy && V.busy()));
        duck += ((speaking ? 0.35 : 1) - duck) * Math.min(1, dt * (speaking ? 10 : 2.5));
        if (inside) roomTick(dt, !!inRoom, speaking);
        if (!level || !pos) return;
        lastPos = { x: pos.x, y: pos.y };
        const g = sfx() * duck;

        // Footsteps: the floor under you, only while walking (the loop; quiet while single steps are on).
        const sid = surfaces.get(G().key(Math.floor(pos.x), Math.floor(pos.y)));
        const want = !single && walking && g > 0 && sid && theme.surfaces[sid] ? theme.surfaces[sid].step : null;
        if (want !== stepId) {
            if (step) stopEl(step);
            step = want && has(want) ? el(url(want), true) : null;
            stepId = want;
            stepGain = 0;
            if (step) { vol(step, 0); play(step); }
        }
        if (step) { stepGain += ((walking ? 0.55 : 0) - stepGain) * Math.min(1, dt * 6); vol(step, stepGain * g); }

        // Landmarks: the nearest three within reach.
        const near = [];
        for (const j of level.forks || []) {
            if (!j.landmark) continue;
            const p = NMM.Decorator.landmarkSpot(j, lmInset);
            const d = Math.hypot(p.x - pos.x, p.y - pos.y);
            if (d < REACH) near.push({ j: j, p: p, d: d });
        }
        near.sort((a, b) => a.d - b.d);
        const keep = new Set(near.slice(0, 3).map(n => n.j.id));
        for (const [k, m] of marks) if (!keep.has(k)) { m.voice.stop(); marks.delete(k); }
        for (const n of near.slice(0, 3)) {
            const id = theme.landmarks[n.j.landmark].sound;
            if (!has(id) || g <= 0) continue;
            let m = marks.get(n.j.id);
            if (!m) { m = { voice: new Voice(id) }; marks.set(n.j.id, m); }
            const rel = Math.atan2(n.p.x - pos.x, -(n.p.y - pos.y)) - yaw;
            const pan = Math.sin(rel), behind = Math.cos(rel) < 0 ? 0.75 : 1;
            const near01 = clamp01(1 - n.d / REACH);
            const gain = Math.pow(near01, 1.2) * LM_DRY * behind * g * m.voice.k;
            // a room's echo fades more slowly than the sound itself: far off, a landmark is mostly its echo
            m.voice.set(gain, pan * 0.9, openness(pos, n.j, n.p), Math.pow(near01, 0.6) * LM_WET * g * m.voice.k, dt);
        }

        // Travel scenes: one soft sound as you pass.
        for (const s of level.sights || []) {
            const k = s.x + ',' + s.y;
            if (heard.has(k)) continue;
            const d = Math.hypot(s.x + 0.5 - pos.x, s.y + 0.5 - pos.y);
            if (d < 1.3) {
                heard.add(k);
                const sound = theme.sights[s.id] && theme.sights[s.id].sound;
                if (sound) {
                    const rel = Math.atan2(s.x + 0.5 - pos.x, -(s.y + 0.5 - pos.y)) - yaw;
                    shot(sound, 0.45, Math.sin(rel) * 0.9);
                }
            }
        }
    }

    /** Hush the world (pause, menus) without forgetting where things are. */
    function hush() {
        for (const m of marks.values()) m.voice.stop();
        marks.clear();
        if (step) { stopEl(step); step = null; stepId = null; }
        if (inside && inside.loop) inside.loop.stop();
    }

    // --- a walk-in room's own sounds (data/rooms.js sound; js/main.js going in and out) --------------------------------
    //
    // Inside, the maze is not heard; the room has its own sounds: now and then one of them, softly, from somewhere in
    // the room (never over the voice: it waits), and one quiet sound that keeps going while you are in it (a clock
    // ticking on the wall), kept under the voice like a landmark and dipping while anything is said.
    const ROOM_SHOT = 0.32, ROOM_LOOP = 0.5;
    let inside = null;
    /** Into a room (its data/rooms.js entry), or out of it (null). */
    function roomSounds(def) {
        if (inside && inside.loop) inside.loop.stop();
        inside = null;
        if (!def) return;
        hush();
        const s = def.sound || {}, every = s.every || [10, 18];
        inside = { ambience: (s.ambience || []).filter(has), every: every, next: 2.5 + Math.random() * 2.5, loop: null, k: 1, last: null };
        if (s.loop && has(s.loop)) {
            inside.loop = new Placed(s.loop, true);
            inside.loop.set(0, 0);
            inside.k = under(CAP_LANDMARK, [[s.loop, ROOM_LOOP]]);
        }
    }
    function roomTick(dt, on, speaking) {
        const g = sfx() * duck;
        if (inside.loop) {
            if (on && g > 0) { inside.loop.set(ROOM_LOOP * inside.k * g, 0.45); inside.loop.start(); }
            else inside.loop.stop();
        }
        if (!on || !inside.ambience.length) return;
        inside.next -= dt;
        if (inside.next > 0) return;
        if (speaking) { inside.next = 1.2; return; }
        // (one of its sounds, not the one just heard when there are more, from a different side each time)
        const pool = inside.ambience.length > 1 ? inside.ambience.filter(id => id !== inside.last) : inside.ambience;
        const id = pool[Math.floor(Math.random() * pool.length)];
        inside.last = id;
        shot(id, ROOM_SHOT, (Math.random() * 2 - 1) * 0.8);
        inside.next = inside.every[0] + Math.random() * (inside.every[1] - inside.every[0]);
    }

    // --- footsteps, one at a time ---------------------------------------------------------------------------------
    //
    // With single steps on, the walk calls footstep() at each step (the low point of its bob): the floor under you
    // plays the next of its four single steps, foot_<floor>_<n> (odd ones a little to the left, even ones a little to
    // the right), indoors with the room's echo in it (foot_<floor>_<n>_<room>). The floor's loop stays quiet meanwhile.

    let single = false, footN = 0;
    const feet = new Map();                  // file id -> its <audio>, played again from the start each time

    /** Use single steps (true) instead of the footstep loop, or the loop again (false). */
    function singleSteps(on) {
        single = !!on;
        if (single && step) { stopEl(step); step = null; stepId = null; }
    }

    /** One footstep on the floor under you. side: -1 the left foot, 1 the right, or leave it out to take turns. */
    function footstep(side) {
        if (!level || !lastPos || sfx() <= 0) return;
        const sid = surfaces.get(G().key(Math.floor(lastPos.x), Math.floor(lastPos.y)));
        const floor = sid && theme.surfaces[sid] ? theme.surfaces[sid].step : null;
        if (!floor) return;
        footN = footN % 4 + 1;
        if ((side < 0 && footN % 2 === 0) || (side > 0 && footN % 2 === 1)) footN = footN % 4 + 1;
        const base = 'foot_' + floor.replace(/^step_/, '') + '_';
        let id = has(base + footN) ? base + footN : base + 1;
        if (!has(id)) return;
        if (room && has(id + '_' + room)) id += '_' + room;
        let a = feet.get(id);
        if (!a) { a = el(url(id), false); if (!a) return; feet.set(id, a); }
        else { stopEl(a); seek(a, 0); }
        vol(a, 0.55 * sfx() * duck);
        play(a);
    }

    // --- the study tour: hear a floor or a landmark for a moment ------------------------------------------------

    let preview = null;
    function hear(id, secs) {
        stopPreview();
        id = cueOf(id);                          // the tour's treasure and exit sound as they will in the maze
        if (!has(id) || sfx() <= 0) return Promise.resolve();
        const info = idx()[id];
        const asked = id.indexOf('step_') === 0 ? 0.7 : 0.8;
        const g = sfx() * asked * under(info.k === 'loop' ? CAP_LANDMARK : CAP_SHOT, [[id, asked]]);
        let stop;
        if (info.p && info.k === 'loop') { const p = new Placed(id, true); p.set(g, 0); p.start(); stop = () => p.stop(); }
        else { const a = el(url(id), info.k === 'step'); vol(a, g); play(a); stop = () => stopEl(a); }
        const ms = Math.round(1000 * Math.min(secs || 1.8, info.k === 'shot' ? info.d : 9));
        return new Promise(res => { preview = { stop: stop, timer: setTimeout(() => { stopPreview(); res(); }, ms), res: res }; });
    }
    function stopPreview() { if (preview) { clearTimeout(preview.timer); preview.stop(); const r = preview.res; preview = null; r(); } }

    /** The junction choice knock, from the side of the highlighted way. */
    function choiceKnock(turn) { shot('ui_dir', 0.55, turn === 'left' ? -0.9 : turn === 'right' ? 0.9 : 0); }

    function silence() { leave(); stopPreview(); music(null); fadeOut.forEach(f => stopEl(f.a)); fadeOut = []; }

    // A browser may refuse sound until the first press; the tune that was refused starts then.
    function unlock() { if (tune && tune.paused) play(tune); }
    if (typeof document !== 'undefined' && document.addEventListener) {
        const once = function () { unlock(); document.removeEventListener('keydown', once, true); document.removeEventListener('pointerdown', once, true); };
        document.addEventListener('keydown', once, true);
        document.addEventListener('pointerdown', once, true);
    }

    return {
        enter: enter, leave: leave, update: update, hush: hush, music: music, refreshVolumes: refreshVolumes,
        shot: shot, hear: hear, stopPreview: stopPreview, choiceKnock: choiceKnock, silence: silence, has: has,
        footstep: footstep, singleSteps: singleSteps, roomSounds: roomSounds,
        /** In a walk-in room now (its sounds playing or held). */
        inRoom: function () { return !!inside; },
        /** The tune playing now ('music_<id>'), or null. */
        current: function () { return tuneId; },
        /** The room you are in ('wood', 'cave', 'metal', 'hall') or null outdoors. */
        room: function () { return room; },
        ROOMS: ROOMS, WORLD_CUES: WORLD_CUES, roomOf: roomOf, under: under, CAP_SHOT: CAP_SHOT, CAP_LANDMARK: CAP_LANDMARK
    };
})();
