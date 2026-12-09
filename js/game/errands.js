/**
 * NARBE A Maze In Stories - errands: the things you find, who gives and takes what, who stands in a way out, and the
 * journey through an adventure (data/errands.js).
 *
 * The game is simple: go around, explore, find things and use them to get through mazes, all of it working in the
 * environment. A mission can be as simple as finding your ship, with someone standing in the way who needs three coins
 * you find in the maze; a key found in maze 3 may be needed in maze 7, so you go back maze by maze for it. It is not a
 * list of things to do unless Guided is on (Explore is the harder mode). The map shows the way out but not the things
 * to find; it reminds you that sometimes you need items, or to talk to people to get things (information too). There
 * is also a Pause page with every item, a minimal bag, and walking back through the mazes for what you forgot.
 *
 * A maze's errand (data/errands.js) is its steps and its way out:
 *   find   things lying about down side ways (`count` of them): on the floor of a room there (`room`), picked up once
 *          you have walked up to it and looked in (roomAt), else on the path, picked up as you walk over them;
 *   who    someone at home at a dead end, who gives, or wants something and swaps;
 *   at     a stall you walk past, which gives;
 *   exit   what the way out needs (an id twice is two of it: three gold coins), keeps (uses), gives as you go through,
 *          and who stands in it (keeper: they step aside once they have what they want; else a gate or door opens).
 * Information (an item with info: true, such as the door code) is known, not carried: it is never handed over.
 *
 * The journey (one per adventure, saved as it happens under nmm-journey-v1):
 *   started  the adventure has begun (its intro was heard)
 *   at       the maze you are in (0-9), and from: the door you came in by ('start' | 'exit')
 *   reached  how many mazes have been finished; the maze at `reached` is the one you are on your way through
 *   bag      what you carry and know, in the order you got it (two of a thing is in it twice)
 *   used     what you have handed over (to someone, or to a way out)
 *   done     the steps done ('n:i'), and each thing found ('n:i#k');  opened: the ways out opened (they stay open)
 *   met      who you have met ('n:who'), and the ways out found shut ('n:exit'): what they want is known
 *   seen     every thing you have had or heard of
 *   ended    the adventure's last maze was finished
 *   explored where you have walked in each maze (n: js/game/walker.js packCells): Explore's map of it, kept when you
 *            leave and come back (Explore's map shows only where you have been)
 *
 * A Free Play or Daily maze has its own little errand (freeFor: its last person stands in the way out, when they can),
 * whose bag starts empty and never leaves it. Pure logic: no screens and no sounds (js/main.js does those, and decides
 * what Explore and Guided say), so the tests run it in Node.
 */

window.NMM = window.NMM || {};

NMM.Errands = (function () {
    'use strict';

    const KEY = 'nmm-journey-v1';
    const data = tid => (NMM.ErrandData && NMM.ErrandData[tid]) || null;
    const stagesOf = tid => (data(tid) && data(tid).stages) || [];
    const themeOf = tid => (NMM.Themes && NMM.Themes[tid]) || { gags: {}, sights: {}, areas: {}, landmarks: {} };
    const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
    /** "a sleepy pirate" -> "the sleepy pirate" (said once you know who they are). */
    const the = s => String(s || '').replace(/^(a|an) /i, 'the ');
    /** "The Ship's Hold" in the middle of a sentence. */
    const mid = s => String(s || '').replace(/^The /, 'the ');
    function list(names) { return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]; }
    const uniq = ids => ids.filter((id, i, a) => a.indexOf(id) === i);
    const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
    /** 3 -> "three". */
    const numberWord = k => WORDS[k] || String(k);
    /** How many of each: ['coin', 'coin', 'key'] -> Map { coin => 2, key => 1 }, in first-seen order. */
    function tally(ids) { const m = new Map(); for (const id of ids || []) m.set(id, (m.get(id) || 0) + 1); return m; }

    /**
     * A thing you can carry (or know): { id, name (said), plural (said for more than one), short (on screen), use, art
     * (its picture: assets/art/<art>), info (it is something you know, not something you carry) }.
     */
    function item(tid, id) {
        const d = data(tid), it = (d && d.items && d.items[id]) || null;
        return { id: id, name: it ? it.name : id, plural: (it && it.plural) || null, short: it ? it.short : id, use: (it && it.use) || '',
            art: tid + '/item-' + ((it && it.art) || id), info: !!(it && it.info) };
    }
    /** Who someone is, said mid-sentence ("the sleepy pirate"), and a stall ("the fish stall"). */
    function whoName(tid, id) { const g = themeOf(tid).gags[id]; return the(g ? g.name : id); }
    /** An animal doesn't talk (only people, robots, ghosts and the like have voice-overs): what it does and wants is
     *  narrated (data/errands.js animals). */
    const animal = (tid, id) => !!id && (((data(tid) || {}).animals) || []).indexOf(id) >= 0;
    function atName(tid, id) { const s = themeOf(tid).sights[id]; return 'the ' + (s ? s.name : id); }
    /** Where a step happens, said mid-sentence. */
    const placeOf = (tid, s) => (s.who ? whoName(tid, s.who) : s.at ? atName(tid, s.at) : 'here');
    /** A campaign maze's place, said mid-sentence ("the Ship's Hold"). */
    function areaName(tid, n) {
        const L = NMM.Campaigns && NMM.Campaigns[tid] && NMM.Campaigns[tid].levels[n];
        const a = L && themeOf(tid).areas[L.area];
        return mid(a ? a.name : '');
    }
    const areaOf = (tid, n) => { const L = NMM.Campaigns && NMM.Campaigns[tid] && NMM.Campaigns[tid].levels[n]; return L ? L.area : null; };

    /** Where a thing comes from in an adventure: the first step (or way out) that gives it: { n, step, who, at, find }
     *  or { n, exit: true }; null when nothing does. */
    function sourceOf(tid, id) {
        const S = stagesOf(tid);
        for (let n = 0; n < S.length; n++) {
            for (let i = 0; i < S[n].steps.length; i++) {
                const s = S[n].steps[i];
                if (s.find === id || (s.gives || []).indexOf(id) >= 0) return { n: n, step: i, who: s.who || null, at: s.at || null, find: s.find === id };
            }
            if (((S[n].exit || {}).gives || []).indexOf(id) >= 0) return { n: n, exit: true };
        }
        return null;
    }

    // --- the journeys (saved as they happen) ------------------------------------------------------------------

    let saved = null;
    function store() {
        if (saved) return saved;
        try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { saved = null; }
        if (!saved || typeof saved !== 'object') saved = {};
        return saved;
    }
    function persist() { try { localStorage.setItem(KEY, JSON.stringify(store())); } catch (e) { /* storage unavailable */ } }
    function blank() { return { started: false, at: 0, from: 'start', reached: 0, bag: [], used: [], done: {}, opened: {}, met: {}, seen: [], ended: false, explored: {} }; }
    /** A saved journey made safe to use (an old or damaged save never breaks the game). */
    function tidy(j, total) {
        const b = blank();
        for (const k of Object.keys(b)) {
            const ok = k in j && (Array.isArray(b[k]) ? Array.isArray(j[k]) : typeof j[k] === typeof b[k] && j[k] !== null && !Array.isArray(j[k]));
            if (!ok) j[k] = b[k];
        }
        // (points were taken out of the game: an older save's scores go)
        delete j.paid;
        delete j.scores;
        j.reached = Math.max(0, Math.min(total, j.reached | 0));
        j.at = Math.max(0, Math.min(total - 1, Math.min(j.reached, j.at | 0)));
        if (j.from !== 'exit') j.from = 'start';
        j.bag = j.bag.filter(id => typeof id === 'string');
        j.used = uniq(j.used.filter(id => typeof id === 'string'));
        j.seen = uniq(j.seen.filter(id => typeof id === 'string'));
        for (const n of Object.keys(j.explored)) if (typeof j.explored[n] !== 'string') delete j.explored[n];
        return j;
    }
    function journey(tid) {
        const s = store();
        if (!s[tid] || typeof s[tid] !== 'object') s[tid] = blank();
        return tidy(s[tid], Math.max(1, stagesOf(tid).length));
    }

    /** Where an adventure's journey is (a copy, for the screens): complete[n] is every step of maze n done. */
    function status(tid) {
        const j = journey(tid), S = stagesOf(tid);
        const complete = S.map((st, n) => st.steps.every((s, i) => !!j.done[n + ':' + i]));
        return { started: j.started, at: j.at, from: j.from, reached: j.reached, ended: j.ended, total: S.length, bag: j.bag.slice(), complete: complete };
    }
    /** The adventure has begun (its intro was heard). */
    function begin(tid) { const j = journey(tid); if (!j.started) { j.started = true; persist(); } }
    /** Start Over: the adventure from the very beginning, with an empty bag. */
    function startOver(tid) { const j = blank(); j.started = true; store()[tid] = j; persist(); }
    /** Reset Progress: every journey goes. */
    function clear() { saved = {}; persist(); }
    /** You are now in maze n, come in by `from` ('start': the way in; 'exit': walking back, at its way out). */
    function moveTo(tid, n, from) {
        const j = journey(tid);
        j.at = Math.max(0, Math.min(n, j.reached));
        j.from = from === 'exit' ? 'exit' : 'start';
        j.started = true;
        persist();
    }
    /** Maze n was gone on through, by its way out: the journey goes on. true the first time (it is newly finished). */
    function finished(tid, n) {
        const j = journey(tid);
        if (n < j.reached) return false;
        j.reached = n + 1;
        if (j.reached >= stagesOf(tid).length) j.ended = true;
        persist();
        return true;
    }
    /** Maze n has not been finished yet. */
    const isNew = (tid, n) => n >= journey(tid).reached;
    /** Where you have walked in maze n, as saved (js/game/walker.js packCells), or ''. */
    function explored(tid, n) { const v = journey(tid).explored[n]; return typeof v === 'string' ? v : ''; }
    /** Keep where you have walked in maze n (packed): saved when it changes. */
    function setExplored(tid, n, packed) {
        const j = journey(tid);
        if (typeof packed !== 'string' || j.explored[n] === packed) return;
        j.explored[n] = packed;
        persist();
    }
    /** Everyone you helped on this journey, in the order you met them ("the sleepy pirate"), for the party: the people
     *  whose steps are done, and who stood in a way out you opened. */
    function helped(tid) {
        const j = journey(tid), out = [];
        const add = id => { const w = whoName(tid, id); if (out.indexOf(w) < 0) out.push(w); };
        stagesOf(tid).forEach((st, n) => {
            st.steps.forEach((s, i) => { if (s.who && j.done[n + ':' + i]) add(s.who); });
            if (st.exit && st.exit.keeper && j.opened[n]) add(st.exit.keeper);
        });
        return out;
    }
    /** Everyone you helped in the mazes before maze n, by their ids (data/themes/*.js gags), in the order you met them:
     *  the gathering at the journey's last way out (js/render/world.js setParty). */
    function party(tid, n) {
        const j = journey(tid), out = [];
        const add = id => { if (id && out.indexOf(id) < 0) out.push(id); };
        stagesOf(tid).forEach((st, m) => {
            if (m >= n) return;
            st.steps.forEach((s, i) => { if (s.who && j.done[m + ':' + i]) add(s.who); });
            if (st.exit && st.exit.keeper && j.opened[m]) add(st.exit.keeper);
        });
        return out;
    }

    // --- one maze's errand ------------------------------------------------------------------------------------

    /**
     * The errand of the maze you are in.
     *   campaign  maze({ theme, n, level }): stage n's errand (data/errands.js); the bag and who you met are the
     *             journey's.
     *   free      maze({ theme, errand, level, state }): a Free Play / Daily maze's own errand (as freeFor shapes it);
     *             `state` carries on a saved attempt (maze.state()).
     * level.stops (js/maze/decorator.js) says where each step happens. null when there is no errand.
     */
    function maze(o) {
        const tid = o.theme, lv = o.level || {};
        const camp = o.n != null;
        const n = camp ? o.n : -1;
        const stage = camp ? stagesOf(tid)[n] : o.errand;
        if (!stage || !stage.steps) return null;
        const steps = stage.steps, exit = stage.exit || {};
        const stops = lv.stops || [];
        // (a Free Play errand can say what a thing is for, and call it what it is, in its own little story: errand.use,
        // errand.names)
        const itm = id => Object.assign(item(tid, id), !camp && stage.use && stage.use[id] ? { use: stage.use[id] } : {},
            !camp && stage.names && stage.names[id] ? { name: stage.names[id] } : {});
        const own = camp ? null : (function (s) {
            s = s && typeof s === 'object' ? s : {};
            const arr = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string') : []);
            const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? Object.assign({}, v) : {});
            return { bag: arr(s.bag), used: arr(s.used), done: obj(s.done), met: obj(s.met), seen: arr(s.seen), opened: !!s.opened };
        })(o.state);
        const J = () => (camp ? journey(tid) : own);
        const pre = camp ? n + ':' : '';
        const dk = i => pre + i;                              // step i is done
        const fk = (i, k) => pre + i + '#' + k;               // find step i's thing k was picked up
        const isDone = i => !!J().done[dk(i)];
        const found = st => !!J().done[fk(st.step, st.k)];
        const doneAt = (m, i) => !!J().done[m + ':' + i];     // (campaign maze m's step i)
        const count = id => J().bag.filter(x => x === id).length;
        const has = id => count(id) > 0;
        const hasAll = ids => { for (const [id, k] of tally(ids)) if (count(id) < k) return false; return true; };
        /** What is still missing of `ids` (each thing as many times as it is short). */
        const missingOf = ids => { const out = []; for (const [id, k] of tally(ids)) for (let c = count(id); c < k; c++) out.push(id); return out; };
        const isInfo = id => item(tid, id).info;
        const save = () => { if (camp) persist(); };
        const isOpen = () => (camp ? !!J().opened[n] : !!own.opened);
        const setOpen = () => { if (camp) J().opened[n] = true; else own.opened = true; };
        const isMet = w => !!J().met[pre + w];
        const meet = w => { J().met[pre + w] = true; };
        function see(ids) { const j = J(); for (const id of ids || []) if (j.seen.indexOf(id) < 0) j.seen.push(id); }
        const stopOf = i => stops.find(s => s.step === i) || null;
        const findsOf = i => stops.filter(s => s.kind === 'find' && s.step === i);
        const placed = i => stops.some(s => s.step === i);
        const stepsAt = (kind, x, y) => stops.filter(s => s.kind === kind && s.x === x && s.y === y).map(s => s.step);
        /** "a gold coin" / "three gold coins". */
        const amount = (id, k) => { const it = itm(id); return k === 1 ? it.name : numberWord(k) + ' ' + (it.plural || it.name); };
        /** What a list of things is, said: "three gold coins and the old iron key". */
        const thingsSaid = ids => list(Array.from(tally(ids)).map(([id, k]) => amount(id, k)));

        function gain(id) {
            const j = J();
            if (isInfo(id) && has(id)) return;            // (something you know, you know once)
            j.bag.push(id);
            see([id]);
        }
        /** Hand one over (false when you have none, and for something you know: that is told, never given away). */
        function lose(id) {
            const j = J(), b = j.bag.indexOf(id);
            if (b < 0 || isInfo(id)) return false;
            j.bag.splice(b, 1);
            if (j.used.indexOf(id) < 0) j.used.push(id);
            return true;
        }
        /** Do step i: hand over what it takes, get what it gives. { step, took, gave, say } */
        function doStep(i) {
            const s = steps[i], took = [], gave = (s.gives || []).slice();
            for (const id of s.takes || []) if (lose(id)) took.push(id);
            gave.forEach(gain);
            J().done[dk(i)] = true;
            save();
            return { step: i, took: took, gave: gave, say: s.say || '' };
        }
        /** Walk over a thing lying about: you pick it up. { step, took: [], gave: [id], say, find: id, got (how many you
         *  have now), all (every one of that step's is found) } */
        function pick(st) {
            const s = steps[st.step], id = s.find;
            J().done[fk(st.step, st.k)] = true;
            gain(id);
            const all = findsOf(st.step).every(found);
            if (all) J().done[dk(st.step)] = true;
            save();
            const got = count(id);
            const say = (s.say || 'You find ' + itm(id).name + '!') + (got > 1 ? ' You have ' + amount(id, got) + ' now.' : '');
            return { step: st.step, took: [], gave: [id], say: say, find: id, got: got, all: all };
        }

        /**
         * Where a thing you need is when it is in a maze behind you (said in Guided, and by people who have heard): "There
         * is a little rusty key lying about in the Ship's Hold." null when it is here, in your bag, or nowhere behind.
         */
        function whereIs(id) {
            if (!camp || has(id)) return null;
            const src = sourceOf(tid, id);
            if (!src || src.exit || src.n >= n || doneAt(src.n, src.step)) return null;
            const it = itm(id);
            const place = areaOf(tid, src.n) !== areaOf(tid, n) ? 'in ' + areaName(tid, src.n)
                : src.n === n - 1 ? 'in the maze before this one' : 'earlier in this place';
            if (src.find) return 'There is ' + it.name + ' lying about ' + place + '.';
            return src.who ? 'You left ' + it.name + ' with ' + whoName(tid, src.who) + ', ' + place + '.'
                : 'You can get ' + it.name + ' at ' + atName(tid, src.at) + ', ' + place + '.';
        }

        /**
         * Arriving at a dead end. null when no errand step is here; else { who, did: [{ step, took, gave, say }] (what
         * happened, in order: one step can make the next one possible), wants: { step, say, missing, where } (they still
         * need something; where: Guided's lines for things left behind), helped: true (everything here was done before),
         * first: you had not met them before }.
         */
        function atEnd(x, y) {
            const here = stepsAt('end', x, y);
            if (!here.length) return null;
            const who = steps[here[0]].who;
            const did = [];
            for (let guard = 0; guard < 8; guard++) {
                const i = here.find(k => !isDone(k) && hasAll(steps[k].takes));
                if (i == null) break;
                did.push(doStep(i));
            }
            const left = here.filter(k => !isDone(k));
            const r = { who: who, did: did, wants: null, helped: !did.length && !left.length, first: !isMet(who) };
            meet(who);
            if (!did.length && left.length) {
                const s = steps[left[0]], missing = missingOf(s.takes);
                see((s.takes || []).concat(s.gives || []));
                r.wants = { step: left[0], say: s.wants || '', missing: missing, where: uniq(missing).map(whereIs).filter(Boolean) };
            }
            save();
            return r;
        }
        /** Walking over a cell: a stall gives as you pass it, a thing lying there is picked up. null when nothing
         *  happens; else { at (the stall), find (the thing), did }. */
        function atCell(x, y) {
            const did = [];
            let at = null, find = null;
            for (const i of stepsAt('sight', x, y)) if (!isDone(i) && hasAll(steps[i].takes)) { did.push(doStep(i)); at = steps[i].at; }
            for (const st of stops) if (st.kind === 'find' && st.x === x && st.y === y && !found(st)) { did.push(pick(st)); find = steps[st.step].find; }
            return did.length ? { at: at, find: find, did: did } : null;
        }

        /** What the way out needs (nothing once it has been opened). */
        const needs = () => (isOpen() ? [] : (exit.needs || []));
        /** The way out lets you through: opened before, or you carry everything it needs. */
        function canLeave() { return hasAll(needs()); }
        /** A barred gate shows at the way out until it is opened (only where it needs something and nobody stands in
         *  it: a keeper is the way out's own barrier). */
        function gated() { return needs().length > 0 && !exit.keeper; }
        /** What holds the way out shut as it is built, while it is shut (data/errands.js exit.bar: 'gate', 'bars',
         *  'door', 'shutter', 'stone', 'dark'), or null: nothing to see (what is said holds you there). */
        function barrier() { return gated() ? exit.bar || null : null; }
        /** Who stands in the way out: { gag, aside (they have stepped out of the way) }, or null. */
        function keeper() { return exit.keeper ? { gag: exit.keeper, aside: isOpen() } : null; }
        /**
         * Arriving at the way out. Shut: { open: false, keeper, say (what it wants), have (how far you are: "You have two
         * gold coins. You need one more."), missing, where (Guided's lines for things left behind) }. Open: { open: true,
         * now (it opened just now), gate (a barred gate opened), keeper, took, gave, say }.
         */
        function atExit() {
            const kp = exit.keeper || null;
            if (isOpen()) return { open: true, now: false, gate: false, keeper: kp, took: [], gave: [], say: '' };
            const need = exit.needs || [];
            if (!hasAll(need)) {
                const missing = missingOf(need);
                meet('exit');
                see(need);
                save();
                const have = Array.from(tally(need)).filter(([id, k]) => count(id) > 0 && count(id) < k)
                    .map(([id, k]) => 'You have ' + amount(id, count(id)) + '. You need ' + numberWord(k - count(id)) + ' more.').join(' ');
                return { open: false, keeper: kp, say: exit.locked || '', have: have, missing: missing, where: uniq(missing).map(whereIs).filter(Boolean) };
            }
            const took = [];
            for (const id of (exit.uses || need)) if (lose(id)) took.push(id);
            const gave = (exit.gives || []).slice();
            gave.forEach(gain);
            setOpen();
            save();
            const said = need.length > 0 || gave.length > 0;    // (a way out that needs nothing just opens: nothing to say)
            return { open: true, now: said, gate: need.length > 0 && !kp, keeper: kp, took: took, gave: gave, say: said ? exit.opens || '' : '' };
        }

        /** Something needed on ahead (here, or in a maze before the one you are on your way through) was left in a maze
         *  behind you: { id, src }. */
        function behind() {
            if (!camp) return null;
            const j = J(), S = stagesOf(tid), front = Math.max(j.reached, n);
            for (let k = n; k <= front && k < S.length; k++) {
                const need = [];
                S[k].steps.forEach((s, i) => { if (!doneAt(k, i)) need.push.apply(need, s.takes || []); });
                if (!j.opened[k]) need.push.apply(need, (S[k].exit || {}).needs || []);
                for (const [id, c] of tally(need)) {
                    if (count(id) >= c) continue;
                    const src = sourceOf(tid, id);
                    if (src && !src.exit && src.n < n && !doneAt(src.n, src.step)) return { id: id, src: src };
                }
            }
            return null;
        }
        function backLine(b) {
            const it = itm(b.id);
            return areaOf(tid, b.src.n) === areaOf(tid, n) ? 'Go back the way you came in, for ' + it.name + '.' : 'Go back to ' + areaName(tid, b.src.n) + ' for ' + it.name + '.';
        }
        /** Guided's line for the way out: "Go to the gangplank, with three gold coins for the cross crab." */
        function exitLine() {
            const ex = lv.exitInfo || {}, need = needs();
            if (!need.length) return 'Find ' + (ex.phrase || ex.name || 'the way out') + '.';
            return 'Go to ' + (ex.name || 'the way out') + ', with ' + thingsSaid(need) + (exit.keeper ? ' for ' + whoName(tid, exit.keeper) : '') + '.';
        }
        /**
         * Where Guided leads next (it leads to the things you need too, and only Guided lists things to do): the way back, when what you need on
         * ahead was left in a maze behind you; else the next thing to do here, in order (a find's things one by one);
         * else the way out. { kind: 'back' | 'stop' | 'exit', line (said in Guided), art (the thing it is about, or
         * null), stop ({ x, y }: kind 'stop'), step, item (kind 'back') }
         */
        function next() {
            const b = behind();
            if (b) return { kind: 'back', item: b.id, line: backLine(b), art: itm(b.id).art };
            for (let i = 0; i < steps.length; i++) {
                if (isDone(i) || !hasAll(steps[i].takes)) continue;
                const s = steps[i];
                if (s.find) {
                    const f = findsOf(i).find(st => !found(st));
                    if (!f) continue;
                    return { kind: 'stop', step: i, stop: { x: f.x, y: f.y }, line: s.todo || 'Find ' + itm(s.find).name + '.', art: itm(s.find).art };
                }
                const st = stopOf(i);
                if (!st) continue;
                const thing = (s.takes && s.takes[0]) || (s.gives && s.gives[0]);
                return { kind: 'stop', step: i, stop: { x: st.x, y: st.y }, line: s.todo || cap(placeOf(tid, s)) + '.', art: thing ? itm(thing).art : null };
            }
            const need = needs();
            return { kind: 'exit', line: exitLine(), art: need.length ? itm(need[0]).art : null };
        }
        /** What is still to do here, said at the way out in Guided ("There is still a little rusty key lying about
         *  here."), things for later first; null when everything is done. */
        function stillHere() {
            const undone = steps.map((s, i) => i).filter(i => !isDone(i) && placed(i));
            if (!undone.length) return null;
            const i = undone.find(k => steps[k].later) != null ? undone.find(k => steps[k].later) : undone[0];
            const s = steps[i];
            if (s.find) {
                const left = findsOf(i).filter(st => !found(st)).length;
                return left > 1 ? 'There are still ' + amount(s.find, left) + ' lying about here.' : 'There is still ' + itm(s.find).name + ' lying about here.';
            }
            return s.who ? cap(whoName(tid, s.who)) + ' still has something for you.' : 'There is still something for you at ' + atName(tid, s.at) + '.';
        }
        /** Everything here is done. */
        const complete = () => steps.length > 0 && steps.every((s, i) => isDone(i));
        /** Who wants something here (a bubble with its picture over them): [{ x, y, who, art | null, met }] for every errand
         *  dead end (js/main.js shows Explore's only once you have met them). */
        function wants() {
            const out = [], seen = new Set();
            for (const st of stops) {
                if (st.kind !== 'end' || seen.has(st.x + ',' + st.y)) continue;
                seen.add(st.x + ',' + st.y);
                const i = stepsAt('end', st.x, st.y).find(k => !isDone(k));
                const s = i == null ? null : steps[i];
                const want = s && (s.takes || []).length ? s.takes[0] : null;
                out.push({ x: st.x, y: st.y, who: st.who, art: want ? itm(want).art : null, met: isMet(st.who) });
            }
            return out;
        }
        /** Everyone here you have helped ({ x, y, who } at their dead end: every step there is done), for their happy
         *  picture (js/render/world.js setHappy). The keeper who stepped out of the way out is keeper().aside. */
        function happy() {
            const out = [], seen = new Set();
            for (const st of stops) {
                if (st.kind !== 'end' || !st.who || seen.has(st.x + ',' + st.y)) continue;
                seen.add(st.x + ',' + st.y);
                const here = stepsAt('end', st.x, st.y);
                if (here.length && here.every(isDone)) out.push({ x: st.x, y: st.y, who: st.who });
            }
            return out;
        }
        /** The stops still to do here ({ x, y }; a find's every thing still lying about). */
        function goals() {
            const out = [], keys = new Set();
            const put = p => { if (p && !keys.has(p.x + ',' + p.y)) { keys.add(p.x + ',' + p.y); out.push({ x: p.x, y: p.y }); } };
            steps.forEach((s, i) => {
                if (isDone(i)) return;
                if (s.find) findsOf(i).filter(st => !found(st)).forEach(put);
                else put(stopOf(i));
            });
            return out;
        }
        /** The things still lying about here, for the 3D view and Guided's trail: [{ x, y, id, step, art, room }] (room:
         *  the travel scene whose floor it lies on, beside path cell x, y; null: on the path). */
        const finds = () => stops.filter(st => st.kind === 'find' && !found(st)).map(st => ({ x: st.x, y: st.y, id: steps[st.step].find, step: st.step, art: itm(steps[st.step].find).art, room: st.room || null }));
        /** What the stalls here have for you now, lying in their rooms to be seen as you walk up (a stall's step not done
         *  yet, with what it takes in your bag): [{ x, y (the path cell beside it), at, id, step, art }]. */
        const offers = () => stops.filter(st => st.kind === 'sight' && !isDone(st.step) && hasAll(steps[st.step].takes) && (steps[st.step].gives || []).length)
            .map(st => { const id = steps[st.step].gives[0]; return { x: st.x, y: st.y, at: st.at, id: id, step: st.step, art: itm(id).art }; });
        /**
         * Something to take in the room beside path cell (x, y), to walk up to, turn fully to look in at, see on the
         * floor and then pick up: { room (its travel scene's id), what: [id] }, or null. atCell then takes it.
         */
        function roomAt(x, y) {
            const o = offers().filter(f => f.x === x && f.y === y), f = finds().filter(q => q.room && q.x === x && q.y === y);
            if (!o.length && !f.length) return null;
            return { room: o.length ? o[0].at : f[0].room, what: o.map(q => q.id).concat(f.map(q => q.id)) };
        }

        /**
         * What someone at another dead end tells you (you talk to people to get things, information too), in their
         * own recorded words (data/errands.js tips; the characters give a nudge for an item): a thing still lying about
         * here ("Hmph. A pumpkin rolled right past my perch, down a side way."); else, once you have found the way out
         * shut, where what it needs was left behind ("Did you know? ..."). Explore hears only them (so it feels like
         * figuring things out); Guided (o.guided) then hears where a thing lying about is ("Look down a side way near the well."). null when
         * they know nothing useful. An animal shows you instead: Explore hears only that it keeps glancing off down a
         * side way; Guided what and where ("The grumpy goat keeps looking down a side way near the ship's bell. A gold
         * coin lies down there.").
         */
        function tip(x, y, o) {
            const guided = !!(o && o.guided);
            const ends = (lv.ends || []).filter(e => e.kind === 'deadend');
            const at = Math.max(0, ends.findIndex(e => e.x === x && e.y === y));
            const teller = (ends.find(e => e.x === x && e.y === y) || {}).gag, shows = animal(tid, teller), who = cap(whoName(tid, teller));
            // (a talking character's own words: data/errands.js tips, recorded in their voice by tools/voice-lines.py)
            const own = (kind, id) => { const T = ((data(tid) || {}).tips || {})[kind] || {}; return (T[teller] || {})[id] || null; };
            const left = stops.filter(st => st.kind === 'find' && !found(st));
            if (left.length) {
                const st = left[at % left.length], lm = st.near && (themeOf(tid).landmarks || {})[st.near];
                const id = steps[st.step].find, thing = itm(id).name;
                if (shows) {
                    if (!guided) return who + ' keeps glancing off down a side way.';
                    return who + (lm ? ' keeps looking down a side way near ' + lm.phrase + '. ' + cap(thing) + ' lies down there.'
                        : ' keeps glancing off down a side way. ' + cap(thing) + ' lies about somewhere.');
                }
                const said = own('here', id);
                // (Explore: their nudge and nothing more; Guided: the narrator says where, after it)
                if (said) return guided && lm ? said + ' Look down a side way near ' + lm.phrase + '.' : said;
                return guided ? who + ' saw ' + thing + ' lying about' + (lm ? ', down a side way near ' + lm.phrase : '') + '.' : null;
            }
            if (camp && isMet('exit') && !isOpen()) {
                const ids = uniq(missingOf(exit.needs || [])).filter(id => whereIs(id));
                if (ids.length) {
                    const id = ids[at % ids.length];
                    if (shows) return who + ' looks back the way you came in.' + (guided ? ' ' + whereIs(id) : '');
                    return own('behind', id) || (guided ? 'Did you know? ' + whereIs(id) : null);
                }
            }
            return null;
        }

        /** Where a thing comes from, for Guided's Items page ("The cook has it, in the Ship's Hold"). */
        function sourceLabel(id) {
            let src = null;
            if (camp) src = sourceOf(tid, id);
            else {
                const i = steps.findIndex(s => s.find === id || (s.gives || []).indexOf(id) >= 0);
                src = i >= 0 ? { n: n, step: i, who: steps[i].who || null, at: steps[i].at || null, find: steps[i].find === id }
                    : (exit.gives || []).indexOf(id) >= 0 ? { n: n, exit: true } : null;
            }
            if (!src) return 'Not found yet';
            const place = src.n === n ? 'here' : 'in ' + areaName(tid, src.n);
            if (src.exit) return 'At the way out, ' + place;
            if (src.find) return 'Lying about ' + place;
            if (src.who) return cap(whoName(tid, src.who)) + ' has it, ' + place;
            return 'At ' + atName(tid, src.at) + ', ' + place;
        }
        /**
         * The Items page (in Pause: the items and what they might do), what you
         * carry first: { id, name, short, use, art, info, count, status: 'bag' | 'given' | 'find', where }. Explore lists
         * only what you have now; Guided (o.all) every thing in the adventure (Free Play: in this errand),
         * and where to get what you have not.
         */
        function items(o) {
            o = o || {};
            const j = J(), ids = [];
            const add = id => { if (ids.indexOf(id) < 0) ids.push(id); };
            j.bag.forEach(add);
            if (camp) stagesOf(tid).forEach(st => { st.steps.forEach(s => { if (s.find) add(s.find); (s.gives || []).forEach(add); }); ((st.exit || {}).gives || []).forEach(add); });
            else { steps.forEach(s => { if (s.find) add(s.find); (s.takes || []).forEach(add); (s.gives || []).forEach(add); }); (exit.needs || []).concat(exit.gives || []).forEach(add); }
            // (Explore: only what you have now; the things to come are Guided's alone.)
            return ids.filter(id => o.all || has(id)).map(id => {
                const it = itm(id), c = count(id);
                if (c) return Object.assign(it, { status: 'bag', count: c, where: it.info ? 'You know it' : c > 1 ? 'You have ' + numberWord(c) : 'In your bag' });
                if (j.used.indexOf(id) >= 0) return Object.assign(it, { status: 'given', count: 0, where: 'Given away' });
                return Object.assign(it, { status: 'find', count: 0, where: o.all ? sourceLabel(id) : 'Not found yet' });
            });
        }

        return {
            free: !camp, n: n, theme: tid, stage: stage,
            problem: stage.problem || '',
            bag: () => J().bag.slice(),
            has: has, count: count,
            /** Step i of this maze's errand is done. */
            done: isDone,
            /** You have met someone here (who), or found the way out shut ('exit'). */
            met: isMet,
            atEnd: atEnd, atCell: atCell, atExit: atExit, canLeave: canLeave, gated: gated, barrier: barrier, keeper: keeper,
            next: next, stillHere: stillHere, complete: complete,
            wants: wants, happy: happy, goals: goals, finds: finds, offers: offers, roomAt: roomAt, tip: tip, items: items, whereIs: whereIs, amount: amount,
            stops: () => stops.slice(),
            /** Free Play's own errand state, to save with the attempt (null in a campaign: the journey is saved). */
            state: () => (camp ? null : { bag: own.bag.slice(), used: own.used.slice(), done: Object.assign({}, own.done), met: Object.assign({}, own.met), seen: own.seen.slice(), opened: own.opened })
        };
    }

    /**
     * A Free Play errand as it is played: its last person stands in the way out, and steps aside once they have what
     * they want (so the errand is how you get through), when they are someone who can stand there (data/errands.js
     * keepers: never the talking portrait or the bat). Otherwise it stays at the dead ends and the way out is open.
     */
    function freeShape(tid, er) {
        const d = data(tid), last = er && er.steps && er.steps[er.steps.length - 1];
        if (!last || er.exit || !last.who || !(last.takes || []).length || ((d && d.keepers) || []).indexOf(last.who) < 0) return er;
        const name = whoName(tid, last.who), wants = String(last.wants || '');
        // (an animal's wants are narration that names it first: "The hungry pelican is in the way. It opens its big beak
        // ...", not "... The hungry pelican opens its big beak ...")
        const said = animal(tid, last.who) && wants.indexOf(cap(name) + ' ') === 0 ? 'It ' + wants.slice(name.length + 1) : wants;
        return Object.assign({}, er, {
            steps: er.steps.slice(0, -1),
            exit: { keeper: last.who, needs: last.takes.slice(), todo: last.todo,
                locked: cap(name) + ' is in the way. ' + said,
                opens: (last.say ? last.say + ' ' : '') + cap(name) + ' moves out of the way.' }
        });
    }
    /**
     * A Free Play / Daily maze's errands for a place, as they are played (freeShape), the dressing's dice deciding the
     * order they are tried in (the first whose stops all fit the maze is used). [errand]
     */
    function freeFor(tid, area, seed) {
        const d = data(tid), all = (d && d.free && d.free[area]) || [];
        if (!all.length) return [];
        const r = NMM.Util.rng(NMM.Util.hash('nmm-free-errand', tid, area, String(seed)));
        return r.shuffle(all.slice()).map(er => freeShape(tid, er));
    }

    return {
        item: item, sourceOf: sourceOf, stagesOf: stagesOf, whoName: whoName, atName: atName, numberWord: numberWord, animal: animal,
        status: status, begin: begin, startOver: startOver, clear: clear, moveTo: moveTo, finished: finished, isNew: isNew, helped: helped, party: party,
        explored: explored, setExplored: setExplored,
        maze: maze, freeFor: freeFor, freeShape: freeShape, KEY: KEY
    };
})();
