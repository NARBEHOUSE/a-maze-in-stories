/**
 * NARBE A Maze In Stories - game flow.
 *
 *   menu -> Play: adventure -> Guided or Explore (asked every time) -> (its story, the first time) -> the journey: its
 *          ten mazes in order -> the end. The game is story adventures only; each is kept where you left it.
 *   journey (no picking stages from a list: you go on and back through the mazes in order, and walk back through
 *          for anything you forgot or missed): an adventure's screen offers Carry On, Start Over, Hear the Story and
 *          Back; there is no stage list.
 *          A maze's way out leads on into the next maze, at its start; its way in leads back into the previous maze,
 *          at its way out, facing in. Going on through a maze's way out the first time finishes it, and the next maze
 *          opens with its briefing; after the last, the ending.
 *   the game: simple; go around, explore, find things and use them to get through mazes. No points, no stars and no
 *          fewest choices (the fewest turns does not matter). Nothing is timed.
 *   errands (js/game/errands.js, data/errands.js): things lie about on side ways (picked up as you walk over them),
 *          the people at the dead ends give, swap and tell, the stalls you walk past give, and a way out can need
 *          something: a gate, or someone standing in it who steps aside once they have it. People at the other dead
 *          ends say where things lie about (you talk to people to get things, information too).
 *   modes: Explore (the harder mode) is told nothing it has not found out; Guided's glowing trail leads to
 *          what you need, then the way out, and Guided hears what is going on, where things left behind are, and what
 *          to do next (only Guided gets a list of things to do).
 *   briefing: the scenario, an illustration (the adventure's world map
 *          with this place ringed; never the maze's layout), (Guided) what is going on here, and the objective. Start
 *          Exploring, or (Guided only) Preview the Map.
 *   preview (Guided): the maze's map (layout only), Hear the Way (the narrated tour, which draws the way as it goes)
 *          and Just the Turns.
 *   walk:  you move through the real maze (js/game/walker.js): corridors walk by themselves; every fork and dead end
 *          stops for a choice; Turn Around walks you back down the real corridor; the view looks round at a fork
 *          (js/game/look.js). Pause has Peek Map: free, unlimited, untimed; it shows the way out but never the things
 *          in the maze, and says the first time that
 *          some ways need things you find, or are given or told. Guided's map is the whole maze, with Show the Way.
 *          Explore's pieces together as you walk (only the map and where you are on it): where you have been, no way
 *          drawn; what you walked since the last look draws in along your path as it opens. The way out is a stop
 *          too: Go On, or Turn Around to keep exploring; a shut one offers only Turn Around. In Explore, the first
 *          time it lets you through when you never opened Peek Map in this maze, it says "You found the way without
 *          the map!" (a little congratulations: a line about what you did, never points).
 *   walk-in rooms (data/rooms.js, js/game/walkin.js, js/render/room.js): a few rooms you can step into. Their doorway is a
 *          stop (Go In, Walk On, Pause) while something inside is still to be taken; inside, the walls are the choices
 *          (left, front, right, then Leave), and Leave walks you back out and on.
 *
 * An attempt (the stop you are at, the way you face, whether you looked at the map) is saved at every stop, on Pause
 * and on every look at the map, so leaving and coming back cannot clear them. A journey's bag, who you met and where
 * you have walked in each maze are saved by js/game/errands.js as they change.
 *
 * Speech is never cut by a scene change: gag lines and errand lines finish (plus a breath) before the walk goes on.
 */

window.NMM = window.NMM || {};

NMM.Game = (function () {
    'use strict';

    const S = () => NMM.Settings;
    const UI = () => NMM.UI;
    const ER = () => NMM.Errands;
    let theme = NMM.Themes.pirate;

    let level = null, sibling = null, walker = null, run = null;
    let errand = null;                             // this maze's errand (NMM.Errands.maze), or null
    let guideNow = null;                           // where Guided leads now (errand.next())
    let holding = false;                           // the walk waits while a stall's (or a find's) line is said
    let reminded = false;                          // Peek Map has said, in this maze, that it shows only the way out
    let pendingResume = null;                      // a saved stop to carry on from when the walk begins
    let pausedFrom = null;
    let tourToken = 0;
    let studyView = {};
    let peekState = { close: true, way: false };
    // Explore's map (Peek Map): the cells it has shown (what you walk after that draws in when it opens again), the
    // draw-in going now, the cells walked in the other maze of this place (a journey's part 2 shows them faded),
    // whether Peek Map was opened in this maze during this attempt, and whether the way out has said you found the
    // way without it.
    let inked = new Set(), inkSweep = null, siblingWalked = null, mapLooked = false, wayFound = false;
    let lastT = 0, acc = 0;
    let glide = null;
    const look = NMM.Look.create();
    /** Auto Scan (one switch): the moving highlight must never steer the view. */
    function autoScan() { try { return !!window.NarbeScanManager.getSettings().autoScan; } catch (e) { return false; } }

    // Which way the view is looking down at a fork (so left and straight are never confusing as the view turns from
    // one way to the next): shown on screen all the time it looks round, and said once per way at each fork while
    // the view looks round by itself and nothing else is being said. Never said with Auto Scan (between its choices
    // "Looking right" would sound like one of them) or while two switches hold a way (its choice says it).
    const LOOK_SAY = { left: 'Looking left.', straight: 'Looking straight ahead.', right: 'Looking right.' };
    let lookShown = null;
    const lookSaid = new Set();
    function lookLabel() {
        const f = walker && walker.state === 'junction' ? look.facing : null;
        if (f !== lookShown) { lookShown = f; UI().looking(f); }
        if (f && look.mode === 'idle' && look.settled && !autoScan() && !lookSaid.has(f) && NMM.Voice.idle()) {
            lookSaid.add(f);
            NMM.Voice.say(LOOK_SAY[f]);
        }
    }

    const wait = ms => new Promise(r => setTimeout(r, ms));
    const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
    /** "The Docks" in the middle of a sentence. */
    const mid = s => String(s || '').replace(/^The /, 'the ');
    /** "a sleepy pirate" -> "the sleepy pirate". */
    const the = s => String(s || '').replace(/^(a|an) /i, 'the ');
    function list(names) { return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]; }

    async function boot() {
        const root = document.getElementById('nmm');
        UI().build(root);
        NMM.Input.init();
        NMM.Input.setProvider(UI().scannables);
        NMM.Sound.init();
        try { await NMM.World.init(UI().stage()); } catch (e) { console.warn('[NMM] 3D view unavailable; the game still plays by sound and map', e); }
        window.addEventListener('resize', () => {
            if (UI().current() === 'study') UI().drawStudy(studyView);
            if (UI().current() === 'peek') drawPeek();
            if (UI().current() === 'brief') UI().drawBrief();
            if (UI().current() === 'journey') UI().drawJourney();
        });
        requestAnimationFrame(frame);
        // Spoken with a small "a" so the voice says it like "amazing", not the letter A (the logo has the capitals).
        UI().show('menu', 'NARBE a maze in stories.');
        NMM.Audio.music('title');
    }

    // --- attempts (saved as they happen) ---------------------------------------------------------------------

    const SAVE = 'nmm-attempt-v1';
    /** Which maze an attempt is on: an adventure's stage. */
    function mazeKey(r) { return 'camp:' + r.theme + ':' + r.campaign.n; }
    // One saved attempt per maze (the most recent dozen), so opening another maze never loses one.
    const KEEP = 12;
    function readAll() {
        try { const d = JSON.parse(localStorage.getItem(SAVE) || 'null'); if (d && d.attempts && typeof d.attempts === 'object') return d; } catch (e) { /* fresh */ }
        return { attempts: {} };
    }
    function writeAll(d) { try { localStorage.setItem(SAVE, JSON.stringify(d)); } catch (e) { /* storage unavailable */ } }
    function loadAttempt(key) { const a = readAll().attempts[key]; return a && a.run ? a : null; }
    function saveAttempt() {
        if (!run || !level) return;
        if (walker && walker.state === 'exit') return;
        const snap = pendingResume || (walker ? walker.snapshot() : null), d = readAll(), key = mazeKey(run);
        d.attempts[key] = { key: key, run: run, snap: snap, place: level.areaName, theme: theme.id, savedAt: Date.now(), looked: mapLooked, opened: opened };
        const keys = Object.keys(d.attempts).sort((a, b) => d.attempts[b].savedAt - d.attempts[a].savedAt);
        for (const k of keys.slice(KEEP)) delete d.attempts[k];
        writeAll(d);
        keepWalked();
    }
    /** Leaving a campaign maze by one of its doors: its walk ends here (coming back is a new walk, from the door you
     *  come in by). Whether you looked at its map stays with it until it is finished. */
    function parkAttempt() {
        if (!run || !level) return;
        const d = readAll(), key = mazeKey(run);
        d.attempts[key] = { key: key, run: run, snap: null, place: level.areaName, theme: theme.id, savedAt: Date.now(), looked: mapLooked, opened: opened };
        writeAll(d);
        keepWalked();
    }
    /** A journey keeps where you have walked in each of its mazes (Explore's map, js/game/errands.js explored), so it
     *  is still there through its doors, Carry On, Restart Maze and reopening the game. One bit a cell. */
    function keepWalked() {
        if (run && walker && level) ER().setExplored(run.theme, run.campaign.n, NMM.Walker.packCells(level, walker.walked));
    }
    /** The saved attempt on the maze now open (or null). */
    function attemptHere() { return run ? loadAttempt(mazeKey(run)) : null; }
    /** Every saved campaign attempt (of one adventure, or of all): Start Over and Reset Progress. */
    function clearCampaignAttempts(tid) {
        const d = readAll();
        for (const k of Object.keys(d.attempts)) if (k.indexOf('camp:' + (tid ? tid + ':' : '')) === 0) delete d.attempts[k];
        writeAll(d);
    }

    // --- the journey -----------------------------------------------------------------------------------------

    /** An adventure, once Guided or Explore is chosen (js/ui.js chooseMode): its story first (the first time; Continue
     *  goes straight into the first maze), else its journey screen. */
    function openAdventure(tid) {
        if (!ER().status(tid).started) hearIntro(tid, true);
        else UI().openJourney(tid);
    }
    function hearIntro(tid, first) {
        const c = NMM.Campaigns[tid];
        NMM.Audio.music(NMM.Themes[tid].areas[c.levels[0].area].music);
        storyPage({ theme: tid, scene: c.intro.scene, title: NMM.Themes[tid].name, say: c.intro.say }, () => {
            if (first) { ER().begin(tid); carryOnJourney(tid); }
            else UI().openJourney(tid);
        });
    }
    /**
     * Carry On (Start, the first time) on the journey screen: back into the maze the journey is in. Where you were, if
     * you had got somewhere; else from the door you came in by (a maze met for the first time gets its briefing).
     * After the end it is the last maze, at its way out: you can still walk back for anything you left.
     */
    function carryOnJourney(tid) {
        const j = ER().status(tid);
        const n = j.at, L = NMM.Campaigns.level(tid, n);
        if (!L) { UI().openJourney(tid); return; }
        const saved = loadAttempt('camp:' + tid + ':' + n);
        const going = !!(saved && saved.snap && saved.snap.started);
        const fresh = !going && j.from === 'start' && n >= j.reached;
        // (no music from here on: opening the maze hushes it, js/audio/audio.js enter, so the briefing is quiet too)
        start(tid, { n: n, area: L.area, from: j.from }, going ? { carryOn: true } : fresh ? {} : { walkIn: true });
    }
    /** Start Over (the journey screen, chosen twice): the adventure from the very beginning, with an empty bag. */
    function startOverJourney(tid) {
        ER().startOver(tid);
        clearCampaignAttempts(tid);
        carryOnJourney(tid);
    }
    /** The ending, with everyone you helped (they all come to the party). */
    function theEnd(tid) {
        const c = NMM.Campaigns[tid], who = ER().helped(tid);
        const party = who.length ? ' Everyone you helped comes to celebrate: ' + list(who) + '.' : '';
        NMM.Audio.music('title');
        storyPage({ theme: tid, scene: c.ending.scene, title: 'The End', say: c.ending.say + party }, () => UI().openJourney(tid));
    }
    function toJourney() { const tid = run && run.theme; leaveMaze(); UI().openJourney(tid || 'pirate'); }

    /** The light a walk out through the way out (or which way) ends in: warm daylight, the ancient portal's own, or
     *  black into a way on in shadow (js/render/world.js wayLight 'dark'; js/ui.js passage). */
    function exitLight(which) {
        const w = NMM.World.wayLight && NMM.World.wayLight(which || 'exit');
        return w === 'dark' ? false : w || true;
    }
    /** The maze before or after this one, through a door: a short fade, and you are there (no briefing). */
    function passTo(n, from) {
        const tid = run.theme, L = NMM.Campaigns.level(tid, n);
        if (!L) return;
        parkAttempt();
        UI().passage(() => {
            leaveMaze();
            ER().moveTo(tid, n, from);
            start(tid, { n: n, area: L.area, from: from }, { walkIn: true });
        }, { light: exitLight(from === 'exit' ? 'start' : 'exit') });
    }
    /** Go Back, at the way in (the walker's 'back'): back out the way you came (across the beach toward the ship, up
     *  the ladder to the hatch), into the previous maze at its way out, facing in. */
    function walkBack() {
        if (!(run && run.campaign.n > 0)) return;
        const n = run.campaign.n - 1;
        walkThrough('start', () => passTo(n, 'exit'));
    }
    /**
     * Out through the way in or out (js/render/world.js walkOut; Turn Around at a start takes you back the way you
     * came, for example back across the beach to the ship): the view walks on through it, up the ladder, down the sand, through the doors, and what comes next starts as that
     * walk fades into the light. No presses meanwhile. Without 3D (the tests) it goes on at once.
     */
    function walkThrough(which, then) {
        UI().caption('');
        UI().walking();
        NMM.Input.setEnabled(false);
        let gone = false;
        const go = walked => { if (gone) return; gone = true; NMM.Input.setEnabled(true); then(walked); };
        const T = NMM.World.walkOut ? NMM.World.walkOut(which, { speed: S().walkSpeed(), then: () => go(true) }) : 0;
        if (!T) go(false);
        else setTimeout(() => go(true), T * 1000 + 1500);      // (should the frames stop, it goes on anyway)
    }
    /**
     * Go On, through a maze's way out: the first time, the maze is finished (the journey goes on) and the next
     * one opens with its briefing; a maze finished before leads straight into the next, at its start. After the last
     * maze: the ending, with everyone you have helped so far (Carry On afterwards is that maze, at its way out).
     */
    function goOnward() {
        if (!run) return;
        const tid = run.theme, n = run.campaign.n;
        if (ER().finished(tid, n)) { NMM.Audio.shot('exit_reached', 0.8); NMM.Progress.record(mazeKey(run)); }
        parkAttempt();
        const hasNext = !!NMM.Campaigns.level(tid, n + 1);
        UI().passage(() => {
            leaveMaze();
            if (!hasNext) { ER().moveTo(tid, n, 'exit'); theEnd(tid); return; }
            ER().moveTo(tid, n + 1, 'start');
            carryOnJourney(tid);
        }, { light: exitLight() });
    }
    /** At the way in of a maze after the first: Go Back is offered. */
    function canGoBack() { return !!run && run.campaign.n > 0 && !!walker && walker.atStart; }

    /** A story page, read with the scan held still (see readHolding for stopping it); Continue goes on. */
    function storyPage(page, then) {
        UI().story(page, then);
        readStory(page.say);
    }
    function readStory(text) { readHolding([{ say: text }], null, true); }

    // --- opening a maze ---------------------------------------------------------------------------------

    /**
     * Open maze camp.n of adventure tid; camp: { n, area, from ('start' or 'exit': the door you come in by) }.
     * o.carryOn: go straight back into the saved attempt; o.restart: a new walk from the door you came in by (no
     * briefing); o.walkIn: came through a door from the maze next to it (no briefing).
     */
    function start(tid, camp, o) {
        o = o || {};
        tourToken++;
        NMM.Input.setEnabled(true);
        theme = NMM.Themes[tid] || theme;
        run = { theme: theme.id, campaign: { n: camp.n, area: camp.area, from: camp.from === 'exit' ? 'exit' : 'start' } };
        sibling = null;
        holding = false;
        level = NMM.Campaigns.build(theme.id, camp.n);
        if (NMM.Campaigns.level(theme.id, camp.n).part === 2) sibling = NMM.Campaigns.build(theme.id, camp.n - 1);
        // The attempt on this maze: a new one, or the saved one.
        const saved = attemptHere();
        reminded = false;
        errand = ER().maze({ theme: theme.id, n: camp.n, level: level });
        // (the journey's Carry On goes straight in; the briefing's Carry On and the preview's go in from here too)
        pendingResume = !o.restart && saved && saved.snap && saved.snap.started ? saved.snap : null;
        peekState = { close: true, way: false };
        // Explore's map: where you have walked in this maze before, which the journey keeps (Restart Maze too). Looking
        // at the map counts for the whole attempt (Restart Maze keeps that: you have seen the way).
        const Wk = NMM.Walker;
        const been = Wk.unpackCells(level, ER().explored(theme.id, camp.n));
        siblingWalked = sibling ? Wk.unpackCells(sibling, ER().explored(theme.id, camp.n - 1)) : null;
        mapLooked = !!(saved && saved.looked);
        opened = (saved && saved.opened && typeof saved.opened === 'object') ? saved.opened : {};
        wayFound = false;
        inkSweep = null;
        walker = NMM.Walker.create(level, {
            speed: S().walkSpeed(), from: run.campaign.from, walked: been,
            goals: errand ? errand.goals() : [], canLeave: errand ? () => errand.canLeave() : null
        });
        inked = new Set(walker.walked);
        walker.on(onWalker);
        NMM.World.build(level, theme, { contrast: S().contrast(), calm: S().calm(), walkin: walkinNow });
        dressErrand();
        look.leave();
        look.fold();
        NMM.World.setPose(walker.pos, walker.yaw, false, 0, 0, 0);
        NMM.World.highlight(null);
        NMM.Audio.enter(level, theme);
        if (o.carryOn || o.restart || o.walkIn) { if (!o.carryOn) saveAttempt(); explore({ onward: o.walkIn, again: !!(o.carryOn || o.restart) }); return; }
        if (!saved) saveAttempt();
        brief();
    }

    // --- the errand in the 3D view and on screen ----------------------------------------------------------------

    const artUrl = id => 'assets/art/' + id + '.' + ((NMM.ArtIndex && NMM.ArtIndex.ext) || 'png');
    /** What you carry (pictures in the top corner; none: hidden). pop: a thing just got is shown arriving. */
    function showBag(pop) { UI().bag(errand ? errand.items().filter(x => x.status === 'bag') : [], !!pop); }
    /** A bubble with a thing's picture over everyone who still wants something: in Explore only once they have told
     *  you what (world hook: may not exist). */
    function showWants() {
        if (!errand || !NMM.World.setWant) return;
        for (const x of errand.wants()) NMM.World.setWant(x.x, x.y, x.art && (x.met || S().follow()) ? artUrl(x.art) : null);
    }
    /** The things still lying about, on the floor of their rooms or side ways, and what the stalls have for you, lying in
     *  their rooms (not a boat's: it would float on its water) (world hook: may not exist). */
    function showFinds() {
        // (and a walk-in room's things, on its walls as seen through its doorway: js/render/kit.js furnishIn)
        if (NMM.World.refurnish) NMM.World.refurnish();
        if (!NMM.World.setFinds) return;
        const roomOf = id => { const s = id && level && (level.sights || []).find(q => q.id === id); return s ? { x: s.x, y: s.y, dir: s.dir } : null; };
        const dry = id => !(theme.sights && theme.sights[id] && theme.sights[id].water);
        // (a walk-in room's things are on its walls, inside: js/render/room.js, never on the floor of its doorway)
        const walkIn = id => !!(NMM.WalkIn && NMM.WalkIn.defOf(theme.id, id));
        NMM.World.setFinds(errand ? errand.finds().filter(f => !walkIn(f.room)).map(f => ({ x: f.x, y: f.y, art: artUrl(f.art), room: roomOf(f.room) }))
            .concat((errand.offers ? errand.offers() : []).filter(o => dry(o.at)).map(o => ({ x: o.x, y: o.y, art: artUrl(o.art), room: roomOf(o.at) })).filter(o => o.room)) : []);
    }
    /** Who stands in the way out, and whether they have stepped aside (world hook: may not exist). */
    function showKeeper() {
        if (!NMM.World.setKeeper) return;
        const k = errand ? errand.keeper() : null;
        NMM.World.setKeeper(k ? k.gag : null, k ? k.aside : false);
    }
    /** After the world is built: the barred gate on a way out that needs something (a keeper is its own barrier), the
     *  bubbles, the things lying about, the keeper, the bag, Guided's trail. */
    function dressErrand() {
        // (what holds the way out shut, as the story has it: iron gates and a lock, a door, a shutter, the dark; or
        // nothing to see: data/errands.js exit.bar)
        const bar = errand && errand.barrier ? errand.barrier() : null;
        if (NMM.World.setWayOutShut) NMM.World.setWayOutShut(!!bar, bar);
        showWants();
        showFinds();
        showKeeper();
        // (everyone helped here before stays happy: their happy picture)
        if (NMM.World.setHappy && errand) NMM.World.setHappy(errand.happy());
        // (the journey's last maze: everyone you helped in the mazes before waits at its way out)
        if (NMM.World.setParty) NMM.World.setParty(partyHere());
        showBag(false);
        steer();
    }
    /** The journey's last maze: everyone you helped in the mazes before it, by id, to wait at its way out (anyone who
     *  lives in this maze is at home, not there as well). Anywhere else: nobody. */
    function partyHere() {
        if (!run || !level || NMM.Campaigns.level(run.theme, run.campaign.n + 1)) return [];
        const here = new Set((level.ends || []).map(e => e.gag).filter(Boolean));
        if (level.keeper) here.add(level.keeper);
        return ER().party(run.theme, run.campaign.n).filter(id => !here.has(id));
    }
    /**
     * No presses for ms milliseconds, in this walk: while a way out opens, someone steps out of it, or the view looks
     * back at the gathering (Go On must never walk into any of them). Holds can overlap, so presses come back only
     * when the last of them is over, never in the middle of another.
     */
    let heldTill = 0;
    function holdPresses(ms) {
        const w = walker;
        heldTill = Math.max(heldTill, Date.now() + ms);
        NMM.Input.setEnabled(false);
        const release = () => {
            if (walker !== w) return;
            const left = heldTill - Date.now();
            if (left > 5) setTimeout(release, left); else NMM.Input.setEnabled(true);
        };
        setTimeout(release, ms);
    }
    /** Everyone gathered at the last way out cheers (js/render/world.js cheerParty) from `delay` seconds on, and a few
     *  of them call out in their own sounds, softly, one after another (not the snorers and yawners). */
    function cheer(delay) {
        if (!NMM.World.cheerParty) return;
        // (they line the way you came, so the view turns to look back at them, and back: no presses meanwhile)
        const w = walker, look = NMM.World.lookBackAt ? NMM.World.lookBackAt(delay) : 0, at = delay + (look ? 0.8 : 0);
        if (look) holdPresses(look * 1000);
        const ids = NMM.World.cheerParty(at) || [];
        ids.map(id => theme.gags[id]).filter(g => g && g.sound && !/snore|yawn|shush/.test(g.sound)).slice(0, 3)
            .forEach((g, i) => setTimeout(() => { if (walker === w) NMM.Audio.shot(g.sound, 0.45, 0); }, (at + 0.2 + i * 0.45) * 1000));
    }
    /**
     * Where Guided's trail leads now: what you need on ahead left in a maze behind (out by the way in), else the next
     * thing to find, person or stall here, else the way out. The trail just leads (the game is exploring and finding
     * things that work in the environment); Guided also hears its line (nextLine).
     */
    function steer() {
        if (!walker) return;
        guideNow = errand ? errand.next() : null;
        const x = guideNow;
        // (of the same thing lying about in several places, the nearest first: one on the way you are walking, else
        // the fewest stops away)
        if (x && x.kind === 'stop') {
            const same = errand.finds().filter(f => f.step === x.step);
            const near = same.length > 1 && walker.nearest ? walker.nearest(same) : null;
            if (near) x.stop = { x: near.x, y: near.y };
        }
        if (!x || x.kind === 'exit') walker.setGuide(null);
        else if (x.kind === 'back') walker.setGuide({ x: level.start.x, y: level.start.y });
        else walker.setGuide(x.stop);
        trail();
    }
    /**
     * Guided's arrows on the floor: one set at a time, from where you are to the next thing to do and no further; once
     * it is done, the next set (the arrows never overlap, and follow the order of completion). The world lays no others.
     */
    function trail() {
        if (!walker || !NMM.World.setTrail) return;
        NMM.World.setTrail(S().follow() ? walker.trailOn() : null);
    }
    /** Guided only: where the trail leads now, said ("Find the gold coins lying about on the docks."). Explore is told
     *  nothing it has not found out (Explore is the harder mode). */
    function nextLine() { return S().follow() && guideNow ? guideNow.line : ''; }
    /** nextLine, straight after someone has handed you something: not a thing to pick up for later (just given the
     *  reading room key by the librarian, you need not hear to pick up the key for later: you already have it). The
     *  trail still leads there, and the way out says what is
     *  still lying about. */
    function nextAfterGift() {
        const s = guideNow && guideNow.kind === 'stop' && errand && errand.stage ? errand.stage.steps[guideNow.step] : null;
        return s && s.later ? '' : nextLine();
    }

    /**
     * Things changed hands (a thing picked up, a dead end, a stall, the way out): the soft sounds, the pictures, the
     * bag, the things still lying about, the keeper; the walker counts the stop; Guided moves on.
     */
    function changed(did, x, y, o) {
        // A real hand-over (the thing flies from the bag into their hands, they look happy, and a short tune plays):
        // what you give flies into their hands (js/render/world.js screenOf: the
        // one at this dead end, or the keeper at the way out), and as it lands they look happy and hop and the give
        // tune plays; what they give you comes out of their hands after it. One after the other, never over each
        // other. Calm motion: no flights, so they are happy at once.
        // (o.at: where a give flies to instead, the lock of a gate; o.quiet: its own sound plays, not the give tune;
        // o.used: the gate's own 3D key goes into the lock, so the bag's picture only shows it used, js/ui.js itemFly)
        o = o || {};
        const calm = S().calm(), w = walker, here = x != null;
        const hands = 'at' in o ? o.at : NMM.World.screenOf ? NMM.World.screenOf(here ? x : null, here ? y : null) : null;
        let t = 0, landed = -1;
        for (const s of did) {
            if (s.took.length) {
                const land = calm ? t : t + 1150;
                UI().itemFly(o.used ? 'used' : 'give', s.took.map(id => ER().item(theme.id, id).art), t, hands);
                if (!o.quiet) setTimeout(() => NMM.Audio.shot('ui_give', 0.8), land);
                if (landed < 0) landed = land;
                t = calm ? t + 850 : t + 1400;
            }
            // (o.from: where it lay, in a room you looked into: it lifts from there)
            if (s.gave.length) { const at = t; setTimeout(() => NMM.Audio.shot('ui_get', s.find ? 0.6 : 0.8), at); UI().itemFly('get', s.gave.map(id => ER().item(theme.id, id).art), at, o.from || (s.find ? null : hands)); t += 420; }
        }
        if (walker && x != null) walker.goalDone(x, y);
        // (as it lands: happy, a hop; the keeper steps out of the way once they have it, not before)
        // (o.joy: someone helped inside a walk-in room looks happy there, as it lands)
        const joy = () => {
            if (walker !== w) return;
            if (NMM.World.setHappy && errand) NMM.World.setHappy(here ? errand.happy().filter(h => h.x === x && h.y === y) : [], { now: true, keeper: !here });
            if (o.joy) o.joy();
            showKeeper();
        };
        if (landed > 0) setTimeout(joy, landed); else joy();
        showWants();
        showFinds();
        showBag(true);
        steer();
        saveAttempt();
    }

    /** Explore's briefing, in place of where to go and what to do there. */
    const EXPLORE_GOAL = 'Who is in here, and what is lying about? Explore, and find out!';
    /** What the briefing shows and says. */
    function briefing() {
        const camp = NMM.Campaigns.level(theme.id, run.campaign.n);
        const title = 'Maze ' + camp.number + ': ' + level.areaName;
        // The place to find. Guided also hears what is going on here; Explore finds out by exploring (only Guided
        // gets a list of things to do; Explore's briefing stays mysterious, Guided's tells it at the start): Explore
        // is told only the scene, and that there is more to find out.
        const goal = !S().follow() ? EXPLORE_GOAL : camp.goal;
        const mode = S().follow() ? 'Guided: a glowing trail leads you to what you need, then the way out.'
            : 'Explore: find the way, and anything you need, by yourself.';
        const saved = attemptHere(), going = !!(saved && saved.snap && saved.snap.started);
        return {
            theme: theme.id, area: level.area, scene: camp.scene,
            title: title, say: camp.before, problem: errand && S().follow() ? errand.problem : '',
            goal: goal, mode: mode, going: going
        };
    }

    function brief() {
        const page = briefing();
        UI().brief(page);
        readHolding([{ say: page.title + '.' }, { say: page.say }]
            .concat(page.problem ? [{ say: page.problem }] : [])
            .concat([{ say: page.goal }])
            .concat(page.going ? [{ say: 'You were part way through this maze. Choose Carry On to go back to where you were.' }] : []), null, true);
    }

    /** Preview the Map (Guided): the maze's layout (never the things in it). Explore has none: its map is only where
     *  you have been. */
    function preview() {
        if (!S().follow()) return;
        tourToken++;
        NMM.Voice.cancel();
        saveAttempt();
        studyView = {};
        glide = null;
        UI().show('study');
        UI().studyText(level.areaName + ' · ' + NMM.Describe.size(level) + ' on the best way', 'The map. Start is at ' + startName() + '; you are looking for ' + level.exitInfo.name + '.');
        UI().drawStudy(studyView);
        NMM.Input.announce('The map of ' + level.areaName + '. You start at ' + startName() + ', and you are looking for ' + level.exitInfo.name + '. Choose Hear the Way to be told the way, or Start Exploring.');
    }
    function startName() { return level.startInfo && level.startInfo.name !== 'the way in' ? level.startInfo.name : 'the way in'; }
    function backToBrief() { tourToken++; NMM.Voice.cancel(); NMM.Audio.stopPreview(); brief(); }

    /**
     * Read some steps aloud while holding the scan still (a story page, a briefing, Hear the Way, How to Play): nothing
     * is highlighted and nothing moves, Auto Scan included, until the last word has been said. Each step may first play
     * its sound (a floor's footsteps, a landmark) and may move the map.
     * Stopping it part way: with two switches, a press stops it. With Auto Scan (one switch, pressed for everything) the
     * first press only shows "Press again to skip" and the reading goes on; a second press stops it (one press to
     * hear it, another when the player is ready to move on). The press that stops it
     * does nothing else. A click or tap stops it at once and goes straight in. Afterwards the screen's choices start
     * again with nothing highlighted (once a reading was cut short at 10 s and the scan came back on the choice that
     * started it, Hear It Again, part way through the speech).
     */
    let readSeq = 0, readingNow = 0;                // the reading holding the scan now (0: none)
    function readHolding(steps, onStep, storyMode) {
        const token = ++tourToken, me = readingNow = ++readSeq;
        let stopped = false, armed = false;
        const mine = () => token === tourToken;
        const autoScan = () => { try { return !!window.NarbeScanManager.getSettings().autoScan; } catch (e) { return false; } };
        function done(cut) {
            if (stopped) return;
            stopped = true;
            document.removeEventListener('keydown', onKey, true);
            document.removeEventListener('pointerdown', onPointer, true);
            if (readingNow !== me) return;          // (a newer reading holds the scan now)
            readingNow = 0;
            UI().skipHint(false);
            if (cut && mine()) { NMM.Voice.cancel(); NMM.Audio.stopPreview(); }
            NMM.Input.setEnabled(true);
            NMM.Input.refresh(true);
        }
        function onKey(e) {
            if (e.ctrlKey || e.metaKey || e.altKey || !/^(Space|Enter|NumpadEnter)$/.test(e.code)) return;
            e.preventDefault();
            e.stopImmediatePropagation();           // (the scan never sees this press)
            if (e.repeat) return;
            if (autoScan() && !armed) { armed = true; NMM.Sound.blip(); UI().skipHint(true); return; }
            done(true);
        }
        function onPointer() { done(true); }
        NMM.Input.setEnabled(false);
        document.addEventListener('keydown', onKey, true);
        document.addEventListener('pointerdown', onPointer, true);
        return (async function () {
            for (const step of steps) {
                if (stopped || !mine()) break;
                if (onStep) onStep(step);
                if (!storyMode) UI().studyText(null, step.say);
                if (step.sound) await NMM.Audio.hear(step.sound, step.kind === 'walk' ? 1.6 : 2.2);
                if (stopped || !mine()) break;
                await NMM.Voice.sayAndWait(step.say);
                await wait(220);
            }
            const finished = !stopped && mine();
            done(false);
            return finished;
        })();
    }
    /** How to Play, read aloud the same way (js/ui.js). */
    function readAloud(text) { return readHolding([{ say: text }], null, true); }
    /** Auto Scan, at a stop where someone talks or something happens (js/ui.js stopScreen, o.listen): the line read
     *  the same way, the scan held still until it has all been said. Resolves true if it was said to its end. */
    function listen(text) { return readHolding([{ say: text }], null, true); }
    /** Whose recorded words are in what is said now ("the ship's cook"; '' for narration): the caption's name. */
    function speakerName() {
        const who = NMM.Voice.who ? NMM.Voice.who() : null, g = who && theme ? theme.gags[who.split('/')[1]] : null;
        return g && who.split('/')[0] === theme.id ? the(g.name) : '';
    }

    function centre(c) { return { x: c.x + 0.5, y: c.y + 0.5 }; }

    /** Glide the preview map's view to look at (x, y) (big mazes only). */
    function glideTo(x, y) {
        const canvas = UI().studyMap();
        const target = NMM.Overhead.viewFor(level, x, y, canvas);
        if (!target) { studyView.view = null; return; }
        const from = studyView.view || target;
        glide = { from: from, to: target, t0: performance.now(), dur: 700 };
    }

    /** Hear the Way (in Preview): the narrated tour, drawing the way as it goes. */
    function playTour() {
        if (!level) return;
        const tour = NMM.Describe.tour(level, theme);
        const J = level.junctions;
        readHolding(tour.steps, function (step) {
            const o = { view: studyView.view, route: true };
            if (step.kind === 'intro') { o.upTo = -1; o.marker = Object.assign(centre(level.start), { yaw: level.start.heading * Math.PI / 2 }); }
            else if (step.kind === 'walk' || step.kind === 'turn' || step.kind === 'treasure') {
                const j = J[step.junction];
                o.upTo = step.junction;
                o.marker = j ? Object.assign(centre(j), { yaw: j.heading * Math.PI / 2 }) : Object.assign(centre(level.exit), { yaw: 0 });
                if (j && step.kind !== 'walk') o.turn = { junction: j, turn: step.turn };
            } else if (step.kind === 'exit') { o.upTo = Infinity; o.marker = Object.assign(centre(level.exit), { yaw: 0 }); }
            studyView = o;
            if (o.marker) glideTo(o.marker.x, o.marker.y);
            UI().drawStudy(studyView);
        }).then(function (finished) {
            studyView = { route: true, upTo: Infinity, view: null };
            glide = null;
            UI().drawStudy(studyView);
            if (UI().current() !== 'study') return;
            UI().studyText(null, NMM.Describe.recap(level, theme));
            if (finished) NMM.Input.announce('Choose Start Exploring when you are ready.');
        });
    }

    function playRecap() {
        if (!level) return;
        studyView = { route: true, upTo: Infinity, view: null };
        glide = null;
        UI().drawStudy(studyView);
        const lines = NMM.Describe.recap(level, theme).split(/(?<=\.)\s+/).map(s => ({ say: s }));
        readHolding(lines).then(f => { if (f && UI().current() === 'study') NMM.Input.announce('Choose Start Exploring when you are ready.'); });
    }

    /** Start Exploring / Carry On: into the maze (at the saved stop when carrying on). o.onward: came in through a door. */
    function explore(o) {
        o = o || {};
        tourToken++;
        NMM.Voice.cancel();
        NMM.Audio.stopPreview();
        NMM.Audio.music(null);
        pausedFrom = null;
        UI().show('walk');
        if (pendingResume) {
            const snap = pendingResume;
            pendingResume = null;
            if (walker.restore(snap) && walker.state !== 'ready') {
                inked = new Set(walker.walked);        // (Explore's map shows the way here at once, not drawn in)
                trail();
                UI().caption('Carrying on in ' + level.areaName + '.');
                return;                                // the stop it put you at has been announced
            }
        }
        walker.resume();
        // Through a door from the maze next to it: you walk in through it (down the ladder from the hatch, up the sand
        // from the boat, in through the doors), and the walk starts where that ends (js/render/world.js walkIn).
        if (o.onward && NMM.World.walkIn) {
            const w = walker;
            if (NMM.World.walkIn(w.fromExit ? 'exit' : 'start', w.pos, w.yaw, { speed: S().walkSpeed(), done: () => { if (walker === w) holding = false; } })) holding = true;
        }
        // (Into a maze at its start you are simply standing in it, at eye level: no drop from over the walls.)
        saveAttempt();
        const line = openingLine(o);
        UI().caption(line);
        UI().walking(line);           // through the scan, so Auto Scan waits until it has been said
    }
    /** What is said as the walk starts. */
    function openingLine(o) {
        const g = nextLine() ? ' ' + nextLine() : '';
        if (walker.fromExit) return 'Back in ' + mid(level.areaName) + ', at ' + level.exitInfo.name + '.' + g;
        if (o.onward) return 'On into ' + mid(level.areaName) + '.' + g;
        return S().follow() ? 'Follow the glowing trail.' + g : 'Off you go!';
    }
    /** Start Over (the briefing, when this maze has an attempt going): a new walk from the start. */
    function startOver() { if (!run) return; const r = run; leaveMaze(); start(r.theme, r.campaign, { restart: true }); }

    // --- walking ----------------------------------------------------------------------------------------

    function where(j) { return j && j.landmark ? theme.landmarks[j.landmark].phrase : null; }

    /** Say a line once nothing else is being said (a scene change never cuts speech), the scan holding still for it. */
    async function sayInTurn(text) {
        // (up to 15 s: a long line before it is said to its end; idle() knows when it ends)
        for (let i = 0; i < 150 && !NMM.Voice.idle(); i++) await wait(100);
        await NMM.Voice.sayHeld(text);
    }

    /**
     * Stopped at the doorway of a room with something in it for you (walker 'pause'): the view turns to look in and
     * down at it lying on the floor, it is named and Take is offered ("Take Keycard", with Pause: the bar says what
     * there is to do here, never a way left over from the fork before). Take picks it up (it lifts from where it lay
     * and flies to the bag) with its line said; then the view turns back ahead and the walk goes on (you walk up, turn
     * fully to look into the room, see the thing, and take it). Time only runs on the walk screen: Pause or the Peek
     * Map hold it where it is.
     */
    let roomLook = null;
    async function lookInto(R) {
        const w = R.w, still = () => walker === w && roomLook === R;
        holding = true;
        const toward = NMM.Walker.angleDiff(w.yaw, NMM.Walker.dirYaw(R.sg.dir));
        look.peer(toward, NMM.World.takeGlance ? NMM.World.takeGlance(R.sg.x, R.sg.y) : 0);
        await walkTime(() => look.peerSettled, 4000);
        if (!still()) return;
        const rm = errand && errand.roomAt(R.x, R.y);
        R.things = rm ? rm.what.map(id => ER().item(theme.id, id)) : [];
        if (!R.things.length) return walkOnFromRoom(R);
        R.ready = true;
        const line = findLine();
        UI().caption(line);
        if (UI().current() === 'walk') UI().find(line);
    }
    /** Turned to look in at something in a room beside the path (lookInto): Take or Pause. */
    function atFind() { return !!roomLook && !!roomLook.ready && walker === roomLook.w && walker.state === 'paused'; }
    /** What is in there, by name ("the keycard"; "the gold coin and the map"). */
    function findNames() { return list((roomLook ? roomLook.things : []).map(t => t.name)); }
    /** Said as the view turns to it: what is in there, and the choice. */
    function findLine() { const n = roomLook ? roomLook.things.length : 0; return cap(findNames()) + (n > 1 ? ' are' : ' is') + ' in there. Take ' + (n > 1 ? 'them' : 'it') + '?'; }
    /** Take's button: what it takes ("Take Keycard"), or Take Both, Take All. */
    function findLabel() { const t = roomLook ? roomLook.things : []; return t.length === 1 ? 'Take ' + t[0].short : t.length === 2 ? 'Take Both' : 'Take All'; }
    /** Take's spoken name: "Take the keycard". */
    function findSay() { return 'Take ' + findNames(); }
    /** Take: it is picked up with its line said, then the view turns back ahead and the walk goes on. */
    async function takeFind() {
        if (!atFind()) return;
        const R = roomLook, w = R.w, still = () => walker === w && roomLook === R;
        R.ready = false;
        UI().walking();
        const from = NMM.World.findScreen ? NMM.World.findScreen(R.x, R.y) : null;
        const r = errand && errand.atCell(R.x, R.y);
        if (r) {
            changed(r.did, R.x, R.y, { from: from });
            const line = r.did.map(s => s.say).join(' ') + (nextLine() ? ' ' + nextLine() : '');
            UI().caption(line);
            await sayInTurn(line);
            await wait(250);
        }
        if (still()) await walkOnFromRoom(R);
    }
    /** The view turns back ahead from the room, and the walk goes on. */
    async function walkOnFromRoom(R) {
        const w = R.w;
        look.unpeer();
        await walkTime(() => !look.peering, 4000);
        if (walker !== w || roomLook !== R) return;
        roomLook = null;
        holding = false;
        w.release();
    }
    /** Wait until `done()` (checked every 50 ms), or for `ms` of time on the walk screen (Pause does not count). */
    async function walkTime(done, ms) {
        let left = ms;
        while (left > 0 && !done()) {
            await wait(50);
            if (UI().current() === 'walk') left -= 50;
        }
    }

    // --- walk-in rooms (data/rooms.js, js/game/walkin.js, js/render/room.js) -----------------------------------------

    /**
     * A walk-in room: its doorway is a stop while something in it is still to be taken (Go In, Walk On, Pause), the view
     * turned to look in. Go In fades into the room's own small scene at its door, and you walk in; its walls are the
     * choices (left, front, right, then Leave), the view turning to face the highlighted one with two switches and
     * looking slowly round with Auto Scan. You stay in until Leave: the view turns round to the door, you walk out
     * through it, and the walk goes on. Pause, Peek Map, Settings and Items work inside; a game saved inside carries on
     * at the doorway. Without 3D (the tests) the walking in and out is skipped.
     */
    let door = null;               // stopped at a room's doorway: { w, x, y, sg, def, id }
    let inRoom = null;             // inside: { D (its door), visit, anim, yaw, tilt, walk, hl }
    let opened = {};               // the walls opened in each room of this maze (kept with the attempt)
    const wallLook = NMM.Look.create();
    const WALL_YAW = { left: -Math.PI / 2, front: 0, right: Math.PI / 2 };
    const IN_S = 1.5, TURN_S = 1.1, OUT_S = 1.3;
    /** Walking in or out, before its steps are set (roomAnim): the walls are not choices meanwhile. */
    const MOVING = () => ({ steps: [], i: 0, t: 0, then: () => {} });

    function walkInAt(x, y) { return NMM.WalkIn && errand && level ? NMM.WalkIn.at({ tid: theme.id, level: level, errand: errand }, x, y) : null; }
    /** Stopped at a room's doorway, outside it: Go In or Walk On. */
    function atDoorway() { return !!door && !inRoom && walker === door.w && walker.state === 'paused'; }
    function inside() { return !!inRoom; }
    /** Inside and standing still (not walking in or out): the walls are the choices. */
    function roomReady() { return !!inRoom && !inRoom.anim; }
    function roomWalls() { return inRoom ? inRoom.visit.walls() : []; }
    /** Guided: the wall with what you came for still on it (its side), or null. */
    function roomGuide() { return inRoom && S().follow() ? inRoom.visit.guide() : null; }
    /** Guided: the trail leads to this doorway now (what you came for is in this room). */
    function doorGuided() { const g = S().follow() && door && guideNow; return !!(g && g.kind === 'stop' && g.stop && g.stop.x === door.x && g.stop.y === door.y); }
    /** Something is still in the room beside doorway D (not taken yet). */
    function stillIn(D, id) { const r = errand && errand.roomAt(D.x, D.y); return !!(r && r.what.indexOf(id) >= 0); }
    /** Someone standing in the room beside doorway D still has something to do with you. */
    function waitingIn(D, who) { const r = errand && errand.roomAt(D.x, D.y); return !!(r && (r.who || []).indexOf(who) >= 0); }
    /** A walk-in room as it is now, for the room seen through its doorway (js/render/kit.js): what is still in it, who
     *  still waits there, the walls opened. s: its scene in the maze; def: data/rooms.js. */
    function walkinNow(s, def) {
        const D = { x: s.hx, y: s.hy };
        return {
            visit: NMM.WalkIn.visit(def, {
                has: id => !!errand && errand.bag().indexOf(id) >= 0, here: id => stillIn(D, id),
                waiting: who => waitingIn(D, who), whoName: who => ER().whoName(theme.id, who)
            }, opened[s.id]),
            item: id => ER().item(theme.id, id).art.replace(theme.id + '/', '')
        };
    }

    /** Stopped at a room's doorway (walker 'pause'): the view turns to look in, and Go In or Walk On is offered. */
    function atDoor(w, x, y, wi) {
        door = { w: w, x: x, y: y, sg: wi.sg, def: wi.def, id: wi.id };
        look.peer(NMM.Walker.angleDiff(w.yaw, NMM.Walker.dirYaw(wi.sg.dir)), null);
        trail();
        saveAttempt();
        const line = wi.def.door + (doorGuided() && nextLine() ? ' ' + nextLine() : '') + ' Go in, or walk on?';
        UI().caption(line);
        if (UI().current() === 'walk') UI().doorway(line);
    }
    /** Walk On, at a doorway: the view turns back ahead and the walk goes on (the doorway stays a stop for next time
     *  while something is still in the room). */
    async function walkOnFromDoor() {
        if (!atDoorway()) return;
        const w = door.w;
        door = null;
        look.unpeer();
        UI().caption('');
        UI().walking();
        await walkTime(() => !look.peering, 3000);
        if (walker === w && w.state === 'paused' && !door && !inRoom) w.release();
    }
    /** Go In: a fade into the room, at its door, and you walk in; then its walls are the choices. */
    function goIn() {
        if (!atDoorway() || inRoom) return;
        const D = door, w = D.w;
        const visit = NMM.WalkIn.visit(D.def, {
            has: id => errand.bag().indexOf(id) >= 0, here: id => stillIn(D, id),
            waiting: who => waitingIn(D, who), whoName: who => ER().whoName(theme.id, who)
        }, opened[D.id]);
        UI().caption('');
        NMM.World.highlight(null);
        UI().passage(() => {
            if (walker !== w || door !== D || inRoom) return;
            const calm = S().calm();
            // (walking in: no choices until you stand inside, only Pause)
            const R = inRoom = { D: D, visit: visit, anim: MOVING(), yaw: 0, tilt: 0, walk: calm ? 0 : 1, hl: null };
            buildRoom();
            NMM.Audio.roomSounds(D.def);
            wallLook.leave();
            wallLook.fold();
            UI().walking();
            roomAnim(calm ? [] : [{ yaw: [0, 0], walk: [1, 0], dur: IN_S }], () => { if (inRoom === R) roomChoices(enterLine(R)); });
        });
    }
    /** The room's scene, built for the look now (Settings can change it while you are inside). */
    function buildRoom() {
        const R = inRoom;
        if (!R || !NMM.Room) return;
        const lk = theme.areas[level.area].look || {};
        // (as high as the room seen through its doorway, so it is the same room: js/render/kit.js rooms)
        const k = NMM.World.kit && NMM.World.kit(), sg = R.D.sg;
        const seen = k && k.rooms ? k.rooms.find(r => r.sight === R.D.id && r.cell === sg.x + ',' + sg.y) : null;
        const scene = NMM.Room.build({
            tid: theme.id, def: R.D.def, look: lk, contrast: S().contrast(), calm: S().calm(), visit: R.visit, h: seen ? seen.roomH : null,
            item: id => ER().item(theme.id, id).art.replace(theme.id + '/', ''),
            outside: dim(lk.fog || '#6a5a48', 0.45)
        });
        if (NMM.World.setInterior) NMM.World.setInterior(scene);
    }
    /** A colour darkened to k of itself ('#rrggbb'). */
    function dim(hex, k) {
        const n = parseInt(String(hex).replace('#', ''), 16);
        if (!isFinite(n)) return hex;
        const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v * k));
        return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
    }
    /** Walk or turn in the room (steps of { yaw: [from, to], walk: [from, to], dur }), then `then`. Only time on the
     *  walk screen counts (Pause holds it). Without a 3D room it goes on at once. */
    function roomAnim(steps, then) {
        const R = inRoom;
        if (!R) return;
        if (!steps.length || !(NMM.World.inside && NMM.World.inside())) {
            R.anim = null;
            if (steps.length) { const s = steps[steps.length - 1]; R.yaw = s.yaw[1]; R.walk = s.walk[1]; }
            then();
            return;
        }
        R.anim = { steps: steps, i: 0, t: 0, then: then };
        R.yaw = steps[0].yaw[0];
        R.walk = steps[0].walk[0];
    }
    /** Every frame on the walk screen, inside: the walk in or out, else the view looking round the walls. */
    function roomTick(dt) {
        const R = inRoom, A = R.anim;
        wallLook.update(dt);
        if (!A) {
            R.yaw = wallLook.offset; R.tilt = wallLook.tilt; R.walk = 0;
            // (a wall chosen by a click, a touch or Auto Scan: once the view faces it, it happens)
            if (R.turning && facingWall(R.turning)) { const s = R.turning; R.turning = null; chooseWall(s); }
            return;
        }
        const s = A.steps[A.i];
        if (!s) { R.anim = null; A.then(); return; }
        A.t += dt;
        const k = Math.min(1, A.t / s.dur), e = k * k * (3 - 2 * k);
        R.yaw = s.yaw[0] + (s.yaw[1] - s.yaw[0]) * e;
        R.walk = s.walk[0] + (s.walk[1] - s.walk[0]) * e;
        R.tilt += (0 - R.tilt) * Math.min(1, dt * 4);
        if (k >= 1) { A.i++; A.t = 0; }
    }
    /** What is said as you step in (Guided: where what you came for is, or who you came to see). */
    function enterLine(R) {
        const side = R.visit.guide(), holds = side ? R.D.def.walls[side].holds : null;
        const g = S().follow() && side ? R.visit.guideLine(holds ? ER().item(theme.id, holds).name : '') : '';
        return R.D.def.enter + (g ? ' ' + g : '');
    }
    /** The walls are the choices again (after stepping in, and after each choice), nothing highlighted; `line` said
     *  first (Auto Scan: Continue first). `side`: the wall just chosen, still faced while its line is said. */
    function roomChoices(line, side) {
        const R = inRoom;
        if (!R) return;
        wallLook.atFork(R.visit.walls().map(x => x.turn), autoScan());
        if (side) wallLook.face(NMM.WalkIn.TURN[side]);
        R.hl = null;
        if (line) UI().caption(line);
        if (UI().current() === 'walk') UI().room(line, { listen: !!line });
    }
    /** A wall is highlighted ('left' | 'front' | 'right', 'back' for Leave, or null): it glows, and with two switches
     *  the view turns to face it (Leave: round to the door). */
    function previewWall(side) {
        const R = inRoom;
        if (!R || R.turning) return;
        R.hl = WALL_YAW[side] != null ? side : null;
        if (!autoScan()) wallLook.highlight(side === 'back' ? 'back' : R.hl ? NMM.WalkIn.TURN[R.hl] : null);
        else if (side) wallLook.release(side === 'back' ? 'back' : NMM.WalkIn.TURN[side]);     // (Auto Scan: the wall chosen is faced until the scan moves on to another)
        if (R.hl) NMM.Audio.choiceKnock(NMM.WalkIn.TURN[R.hl]);
    }
    /** The view faces wall `side` and holds still there. */
    function facingWall(side) { return wallLook.facing === NMM.WalkIn.TURN[side] && wallLook.settled; }
    /**
     * A wall chosen. Chosen by a click, a touch or Auto Scan, the view is not facing it yet: it turns to face it first
     * (as a highlight with two switches does), and then the choice happens, so what it does is seen. Without a 3D
     * room (the tests) it happens at once.
     */
    function useWall(side) {
        const R = inRoom;
        if (!roomReady() || R.turning || !R.visit.wall(side)) return;
        wallLook.face(NMM.WalkIn.TURN[side]);
        // (it glows as the view turns to it, so a click shows what it chose)
        if (NMM.World.inside && NMM.World.inside() && !facingWall(side)) { R.turning = side; R.hl = side; return; }
        chooseWall(side);
    }
    /** The wall chosen, faced: it opens, its thing is taken, someone standing there is met, or its line is said; then
     *  the walls are the choices again. */
    function chooseWall(side) {
        const R = inRoom;
        if (!R) return;
        const c = R.visit.choose(side);
        if (!c) return;
        // (someone standing there talks in their own recorded voice; anything else is narration)
        NMM.Voice.speaker(c.who ? talker(c.who) : null);
        const pan = Math.max(-0.9, Math.min(0.9, Math.sin(WALL_YAW[side] - R.yaw) * 0.9));
        let line = c.line;
        if (c.kind === 'meet') {
            // Meeting someone in the room, as at a dead end: they give, swap or tell (what you give flies into their
            // hands, and as it lands they look happy and hop), or say what they want (Guided: where a thing left
            // behind is).
            const er = errand.atRoom(R.D.x, R.D.y, c.who);
            if (!er) return;
            const gag = theme.gags[c.who] || {};
            if (gag.sound) NMM.Audio.shot(gag.sound, 0.9, pan);
            if (er.did.length) {
                const hands = NMM.World.project && NMM.Room ? NMM.World.project(NMM.Room.at(side)) : null;
                changed(er.did, R.D.x, R.D.y, { at: hands, joy: () => { if (inRoom === R && NMM.Room) NMM.Room.cheer(side); } });
                line = er.did.map(s => s.say).join(' ') + (nextAfterGift() ? ' ' + nextAfterGift() : '');
            } else if (er.wants) {
                if (NMM.Room) NMM.Room.rattle(side);
                saveAttempt();
                const where = S().follow() && er.wants.where.length ? ' ' + er.wants.where.join(' ') : '';
                line = er.wants.say + where + (nextLine() ? ' ' + nextLine() : '');
            } else line = cap(the(ER().whoName(theme.id, c.who))) + ' is happy to see you.';
            roomChoices(line, side);
            return;
        }
        if (c.kind === 'open') {
            if (NMM.Room) NMM.Room.open(side);
            opened[R.D.id] = R.visit.opened();
            saveAttempt();
        } else if (c.kind === 'take') {
            const r = errand.takeAt(R.D.x, R.D.y, c.holds);
            if (!r) return;
            const from = NMM.World.project && NMM.Room ? NMM.World.project(NMM.Room.at(side)) : null;
            if (NMM.Room) NMM.Room.took(side, false);
            changed(r.did, R.D.x, R.D.y, { from: from });
            line = r.did.map(s => s.say).join(' ') + (nextLine() ? ' ' + nextLine() : '');
        } else {
            if (NMM.Room) NMM.Room.rattle(side);
            // (someone you have helped, whose wall has no line of its own)
            if (c.who && !line) line = cap(the(ER().whoName(theme.id, c.who))) + ' is happy to see you.';
        }
        // (its sound from its side of the room, as the view faces now)
        if (c.sound) NMM.Audio.shot(c.sound, 0.6, pan);
        roomChoices(line, side);
    }
    /** Leave: the view turns round to the door, you walk out through it, and the walk goes on (the doorway stays a
     *  stop for next time while something is still in the room). */
    function leaveRoom() {
        const R = inRoom;
        if (!roomReady() || R.turning) return;
        const back = R.yaw >= 0 ? Math.PI : -Math.PI;
        wallLook.leave();
        R.hl = null;
        R.anim = MOVING();                // (walking out: the walls are no longer choices)
        UI().caption('');
        UI().walking();
        roomAnim(S().calm() ? [] : [{ yaw: [R.yaw, back], walk: [0, 0], dur: TURN_S }, { yaw: [back, back], walk: [0, 1], dur: OUT_S }],
            () => UI().passage(() => outOfRoom(R)));
    }
    /** Out of the room's door, back in the maze facing away from it: the view turns ahead and the walk goes on. */
    function outOfRoom(R) {
        if (inRoom !== R) return;
        closeRoom();
        const D = R.D, w = D.w;
        door = null;
        if (walker !== w) return;
        const away = NMM.Walker.angleDiff(w.yaw, NMM.Walker.dirYaw(D.sg.dir) + Math.PI);
        look.peer(0, away);
        look.unpeer();
        UI().walking();
        walkTime(() => !look.peering, 3000).then(() => { if (walker === w && w.state === 'paused' && !door && !inRoom) w.release(); });
    }
    /** Out of the room's scene and its sounds (leaving it, or the maze). */
    function closeRoom() {
        inRoom = null;
        NMM.Voice.speaker(null);
        wallLook.leave();
        wallLook.fold();
        if (NMM.World.setInterior) NMM.World.setInterior(null);
        if (NMM.Room) NMM.Room.dispose();
        NMM.Audio.roomSounds(null);
        // (a wall opened inside shows opened through the doorway too)
        if (NMM.World.refurnish) NMM.World.refurnish();
    }

    /** Who talks at a stop, for their recorded voice (js/voice.js speaker): a person, robot or ghost; never an animal,
     *  whose lines are narration. */
    function talker(g) { return g && !ER().animal(theme.id, g) ? theme.id + '/' + g : null; }

    function onWalker(type, d) {
        const w = walker;
        // (only a dead end's character or someone standing in the way out talks in their own voice; anywhere else the
        // last one's words are no longer theirs to say)
        if (type !== 'deadend' && type !== 'wayout') NMM.Voice.speaker(null);
        if (type === 'cell') {
            // The doorway of a walk-in room with something still in it: the walk stops there (atDoor, at 'pause').
            const wi = walkInAt(d.x, d.y);
            if (wi) { if (!roomLook && !door && w.pauseAt && w.pauseAt(d.x, d.y)) door = { w: w, x: d.x, y: d.y, sg: wi.sg, def: wi.def, id: wi.id }; return; }
            // A room beside this cell with something in it for you (a stall's thing, a thing lying on its floor): the walk
            // goes on to its doorway, stops there and turns to look in (lookInto, at 'pause').
            const rm = errand && errand.roomAt ? errand.roomAt(d.x, d.y) : null;
            const sg = rm && level ? (level.sights || []).find(q => q.id === rm.room) : null;
            if (sg && !roomLook && w.pauseAt && w.pauseAt(d.x, d.y)) { roomLook = { w: w, x: d.x, y: d.y, sg: sg }; return; }
            // A stall you walk past gives its thing as you pass; a thing lying on the path is picked up. The walk waits
            // for its line.
            const r = errand && errand.atCell(d.x, d.y);
            if (!r) return;
            holding = true;
            changed(r.did, d.x, d.y);
            const line = r.did.map(s => s.say).join(' ') + (nextLine() ? ' ' + nextLine() : '');
            UI().caption(line);
            sayInTurn(line).then(() => wait(250)).then(() => { if (walker === w) holding = false; });
        } else if (type === 'pause') {
            if (roomLook && roomLook.w === w && roomLook.x === d.x && roomLook.y === d.y) lookInto(roomLook);
            else {
                // (a walk-in room's doorway: stopped at on the walk, or carried on to after a game saved there or inside)
                const wi = door && door.w === w && door.x === d.x && door.y === d.y ? door : walkInAt(d.x, d.y);
                if (wi) atDoor(w, d.x, d.y, wi);
                else { door = null; w.release(); }
            }
        } else if (type === 'junction') {
            const lm = where(d.junction);
            const line = d.again
                ? (lm ? 'Back at ' + lm + '. Which way now?' : 'Back at a fork you have been to. Which way now?')
                : (lm ? 'You hear ' + lm + '. Which way?' : 'A fork in the path. Which way?');
            look.atFork(w.options().map(o => o.turn), autoScan());
            lookSaid.clear();
            trail();
            UI().caption(line);
            if (UI().current() === 'walk') UI().junction(line);
            saveAttempt();
        } else if (type === 'chosen') {
            NMM.World.highlight(null);
            look.leave();
            trail();                    // (a way off the trail: its arrows lead back from where this walk stops)
            UI().caption('');
            UI().walking();
            saveAttempt();
        } else if (type === 'deadend') {
            // (no look round here, but Turn Around highlighted turns the view to face back: js/game/look.js)
            look.atStop(autoScan());
            trail();
            UI().refreshHUD();
            saveAttempt();
            const gag = d.kind === 'gag' && d.end && d.end.gag ? theme.gags[d.end.gag] : null;
            NMM.Voice.speaker(gag ? talker(d.end.gag) : null);
            const er = gag && errand ? errand.atEnd(d.end.x, d.end.y) : null;
            if (er) { errandStop(d, er, gag, w); return; }
            if (gag) {
                NMM.World.hop(d.end);
                NMM.Audio.shot('ui_bump', 0.5);
                if (!d.again) NMM.Audio.shot(gag.sound, 0.9, 0);
                // Where they live, named first (js/render/kit.js homes): "Oops! The goat pen. The grumpy goat ..." A
                // place to remember the dead end by. Then what they know (you talk to people to get things, information
                // too): where a thing lies about here, or where what the shut way out needs was
                // left. Animals don't talk (only people, robots, ghosts and the like have voice-overs): their sound plays, their line is narration, and so is the caption
                // (never "A grumpy goat: ..."). A talking character's tip is in their own recorded words; Explore hears
                // nothing more, Guided where it is (js/game/errands.js tip).
                const home = homeAt(d.end), tip = errand ? errand.tip(d.end.x, d.end.y, { guided: S().follow() }) : null;
                const said = (d.again ? cap(home || gag.name) + ' again. A dead end.' : (home ? cap(home) + '. ' : '') + gag.line) + (tip ? ' ' + tip : '');
                // (the caption is what is said: a character's recorded words a paragraph of their own, js/ui.js caption)
                UI().caption(said);
                // The character has its say first (the scan waits for it; Auto Scan: Continue first), then Turn around
                // is offered.
                wait(450).then(() => { if (walker === w && w.state === 'deadend' && UI().current() === 'walk') UI().deadEnd((d.again ? said : 'Oops! ' + said) + ' Turn around to go back.', { listen: !d.again || !!tip }); });
            } else if (d.kind === 'start' && canGoBack()) {
                // The way in leads back into the maze before (the journey): Go Back, or Turn Around.
                const line = wayInLine();
                UI().caption(line);
                if (UI().current() === 'walk') UI().wayIn(line);
            } else {
                const line = d.kind === 'start' ? 'This is where you came in. Turn around to go on.'
                    : d.kind === 'treasure' ? 'The empty chest. Turn around to go back.' : 'A dead end. Turn around to go back.';
                UI().caption(line);
                if (UI().current() === 'walk') UI().deadEnd(line);
            }
        } else if (type === 'treasure') {
            look.atStop(autoScan());
            NMM.World.hop(d.end);
            NMM.Audio.shot('treasure_sparkle', 0.9);
            saveAttempt();
            // A chest is described as a chest, and what it holds.
            const prize = (d.end && d.end.prize) || theme.areas[level.area].treasure.name;
            const line = 'You found a chest containing ' + prize + '!';
            UI().caption(line);
            if (UI().current() === 'walk') UI().deadEnd(line + ' Turn around to go back.', { listen: true });
        } else if (type === 'wayout') {
            // The way out waits: Go On, or Turn Around (with a reminder, in some modes, of whether you found
            // everything; then the choice to go on to the next place or keep exploring this one). A way out that needs
            // something stays shut until you bring it: a gate, or someone standing in it, who steps aside once they
            // have it (such as someone in the way to your ship who needs 3 coins).
            look.atStop(autoScan());
            NMM.World.highlight(null);
            const bar = errand && errand.barrier ? errand.barrier() : null;     // (what holds it shut, before it opens)
            const ex = errand ? errand.atExit() : { open: true, now: false, gate: false, keeper: null, took: [], gave: [], say: '' };
            const kg = ex.keeper ? theme.gags[ex.keeper] : null;
            NMM.Voice.speaker(kg ? talker(ex.keeper) : null);
            if (ex.now) {
                let give = null;
                if (ex.gate && bar) give = openWayOut(bar, ex.took);
                if (kg) NMM.Audio.shot(kg.sound, 0.9, 0);
                // (someone standing in the way out takes it as it lands and then walks aside, a second or so: no
                // presses until they are out of the way, so Go On never walks into them)
                if (kg && !give) holdPresses((S().calm() ? 0 : 1150) + 1300);
                changed([{ took: ex.took, gave: ex.gave }], null, null, give);
            } else if (!ex.open && kg && !d.again) NMM.Audio.shot(kg.sound, 0.9, 0);
            // (the journey's last way out, open: everyone gathered there cheers; as the hand-over lands when it opens now)
            if (ex.now || (ex.open && !d.again)) cheer(ex.now ? (S().calm() ? 0.4 : 1.5) : 0.3);
            trail();
            UI().refreshHUD();
            saveAttempt();
            const line = wayOutLine(d.again, ex);
            UI().caption(line);
            // (Auto Scan: Continue first when someone there talks or something happens: the keeper, the way out
            // opening, what it needs; a plain "Go on, or turn around?" goes straight to the choices)
            if (UI().current() === 'walk') UI().wayOut(line, { listen: !!(ex.now || !ex.open || (kg && !d.again)) });
        } else if (type === 'exit') {
            look.leave();
            // (on out through it first, into the light: up the ladder, through the doors, toward the ship)
            walkThrough('exit', () => goOnward());
        } else if (type === 'back') {
            look.leave();
            walkBack();
        }
    }

    /**
     * A way out that needed something opens. Iron gates are a small scene (js/render/world.js unlockGate: the camera
     * shows the lock, the key turns, the gate swings open on its hinge, and light spills through): the key flies from the bag to the lock as the view leans in, goes in and turns
     * (click), and the gates swing open. Anything else (a door, a shutter, the dark) opens as what it needed arrives
     * there, its light spilling in. No presses until it is open: Go On must never walk into it. Returns the hand-over's
     * { at, quiet } for changed().
     */
    function openWayOut(bar, took) {
        const w = walker, calm = S().calm(), hold = holdPresses;
        const id = (took || []).join(' '), metal = /gold|brass|clock/.test(id) ? 'gold' : /rust/.test(id) ? 'rust' : 'iron';
        const scene = bar === 'gate' && NMM.World.unlockGate ? NMM.World.unlockGate({ keyAt: calm ? 0 : 1.15, metal: metal }) : null;
        if (scene) {
            setTimeout(() => { if (walker === w) NMM.Audio.shot('ui_gate', 0.8); }, scene.turnAt * 1000);
            hold((scene.openAt + 1.1) * 1000);
            // (one key goes into the lock, the 3D one; the bag's picture of it only shows it used: js/ui.js itemFly)
            return { at: scene.lock, quiet: true, used: true };
        }
        const at = NMM.World.screenOf ? NMM.World.screenOf('gate') : null, land = calm ? 0 : 1150;
        setTimeout(() => {
            if (walker !== w) return;
            NMM.Audio.shot('ui_gate', 0.8);
            if (NMM.World.unlockGate && NMM.World.unlockGate()) return;
            if (NMM.World.setWayOutShut) NMM.World.setWayOutShut(false);
        }, land);
        hold(land + 1200);
        return { at: at, quiet: true };
    }

    /** Someone the errand needs, at home: they give, swap or tell (the walk waits for their line), or say what they
     *  want (Guided also hears where a thing left behind is). An animal's lines are narration (data/errands.js
     *  animals), so the caption is the line as it is said, with no one's name in front. */
    function errandStop(d, er, gag, w) {
        NMM.World.hop(d.end);
        if (!d.again || er.did.length) NMM.Audio.shot(gag.sound, 0.9, 0);
        const home = homeAt(d.end), lead = home ? cap(home) + '. ' : '';
        let line;
        if (er.did.length) {
            changed(er.did, d.end.x, d.end.y);
            line = lead + er.did.map(s => s.say).join(' ') + (nextAfterGift() ? ' ' + nextAfterGift() : '');
        } else if (er.wants) {
            // (now you have met them, Explore's bubble shows what they want too)
            showWants();
            saveAttempt();
            const where = S().follow() && er.wants.where.length ? ' ' + er.wants.where.join(' ') : '';
            line = lead + er.wants.say + where + (nextLine() ? ' ' + nextLine() : '');
        } else line = (home ? 'Back at ' + home + '. ' : '') + cap(the(gag.name)) + ' is happy to see you.';
        UI().caption(line);
        wait(450).then(() => { if (walker === w && w.state === 'deadend' && UI().current() === 'walk') UI().deadEnd(line + ' Turn around to go back.', { listen: true }); });
    }

    /** What the way in says, where it leads back to (the journey). */
    function wayInLine() {
        const n = run.campaign.n, L = NMM.Campaigns.level(theme.id, n), P = NMM.Campaigns.level(theme.id, n - 1);
        const back = P.area === L.area ? 'This is ' + (level.startInfo ? level.startInfo.name : 'the way in') + ', the way back through.' : 'This is the way back to ' + mid(theme.areas[P.area].name) + '.';
        const g = guideNow && guideNow.kind === 'back' && S().follow() ? ' ' + guideNow.line : '';
        return back + g + ' Go back, or turn around and keep exploring?';
    }
    /** What the way out says: shut (who or what is in the way, how far you are; Guided: where a thing left behind is),
     *  or open (Go on, or turn around and keep exploring; Guided says what is still to do here; in a journey, where it goes
 *  on to). */
    function wayOutLine(again, ex) {
        const name = level.exitInfo.name;
        if (!ex.open) {
            // (its locked line says what is in the way: "A cross crab is sitting at the bottom of the gangplank ...")
            const have = ex.have ? ' ' + ex.have : '';
            const where = S().follow() && ex.where && ex.where.length ? ' ' + ex.where.join(' ') + ' Go back the way you came in.' : '';
            const g = !where && nextLine() ? ' ' + nextLine() : '';
            return (again ? 'Back at ' + name + '. ' : '') + (ex.say || cap(name) + ' is shut.') + have + where + g + ' Turn around to keep exploring.';
        }
        const head = ex.now && ex.say ? ex.say : again ? 'Back at ' + name + '.' : 'You found ' + name + '!';
        const still = errand && S().follow() ? errand.stillHere() : null;
        const left = still ? ' ' + still : errand && S().follow() && errand.complete() ? ' You did everything here!' : '';
        const praise = withoutMap(again, ex) ? ' ' + NO_MAP : '';
        if (praise) wayFound = true;
        const n = run.campaign.n, L = NMM.Campaigns.level(theme.id, n), N = NMM.Campaigns.level(theme.id, n + 1);
        const on = !N ? ' Go on, or turn around and keep exploring?' : N.area === L.area ? ' Go on through, or turn around and keep exploring?'
            : ' On to ' + mid(theme.areas[N.area].name) + ', or turn around and keep exploring?';
        return head + left + praise + on;
    }
    /**
     * Explore, never having opened Peek Map in this maze during this attempt (a little congratulations): said once, the first time the way out lets you through,
     * before the question. A line about what you did, never a badge or points. Only until the maze is finished
     * (walking it again is not finding the way).
     */
    const NO_MAP = 'You found the way without the map!';
    function withoutMap(again, ex) {
        if (S().follow() || mapLooked || wayFound || !ex.open || (again && !ex.now)) return false;
        return ER().isNew(theme.id, run.campaign.n);
    }

    function atJunction() { return !!walker && walker.state === 'junction'; }
    function atDeadEnd() { return !!walker && walker.state === 'deadend'; }
    /** Stopped for a choice (a fork, or a dead end's Turn around). */
    function atStop() { return atJunction() || atDeadEnd(); }
    /** Stopped at the way out: Go On, or Turn Around (to keep exploring). */
    function atWayOut() { return !!walker && walker.state === 'wayout'; }
    /** The way out lets you through (a shut one waits for what it needs). */
    function wayOutOpen() { return !errand || errand.canLeave(); }
    /** In the maze and not at the end yet: Pause is offered. */
    function walkOn() { return !!walker && walker.state !== 'exit' && walker.state !== 'ready' && walker.state !== 'back'; }
    function options() { return walker ? walker.options() : []; }
    function choose(turn) {
        if (!walker || !walker.options().some(o => o.turn === turn)) return;
        walker.choose(turn, look.fold());
    }
    /** Go On, at the way out: the maze is finished (or, walked again, on into the next). */
    function goOn() { if (atWayOut()) walker.finish(); }
    /** Go Back, at the way in: into the previous maze. */
    function goBack() { if (canGoBack()) walker.goBack(); }
    /** A choice is highlighted: light its way on the floor and knock from its side; with two switches the view
     *  turns to face it (with Auto Scan the view keeps looking round by itself). */
    function previewTurn(turn) {
        if (!walker) return;
        const o = (atStop() || atWayOut()) && turn ? walker.options().find(x => x.turn === turn) : null;
        NMM.World.highlight(o ? walker.cell : null, o ? o.dir : null, S().highlightColor());
        if (!autoScan()) look.highlight(o ? turn : null);
        if (o) NMM.Audio.choiceKnock(turn);
    }

    // --- Peek Map (in Pause): free, unlimited, untimed ------------------------------------------------------

    /** What Show the Way (Guided) says: the way on to the way out from this stop, or from the stop this walk is heading
     *  for (the map shows the way out, never the things in the maze). */
    function wayLine() {
        const h = walker && walker.hintOut();
        if (!h) return 'You are at the way out.';
        const lm = where(h.junction);
        const turn = NMM.Describe.TURN_SAY[h.turn];
        if (h.here) return (lm ? 'Here at ' + lm : 'Here') + ', ' + turn + '.';
        return (h.deadEnd ? 'At the dead end ahead' : lm ? 'At ' + lm + ', just ahead' : 'At the next fork') + ', ' + turn + '.';
    }
    /**
     * Guided: the whole maze (and Show the Way). Explore: only where you have been, with the walls round it, where you
     * are, and stubs where ways have not been taken; no way drawn (no direction line, only the map and where you are
     * on it). What was walked
     * since the last look draws in along the way it was walked (inkSweep; js/main.js frame() redraws it).
     */
    function drawPeek() {
        if (!walker) return;
        const p = walker.pos, h = walker.hintOut();
        const o = {
            marker: Object.assign({ x: p.x, y: p.y }, { yaw: walker.yaw }),
            sibling: sibling, treasureTaken: walker.treasureTaken,
            view: peekState.close ? NMM.Overhead.viewFor(level, p.x, p.y, UI().peekMap()) : null
        };
        if (!S().follow()) {
            o.explored = walker.walked;
            o.siblingExplored = siblingWalked;
            if (inkSweep) {
                const t = (performance.now() - inkSweep.t0) / inkSweep.dur;
                if (t < 1) o.ink = { cells: inkSweep.cells, t: Math.max(0, t) };
                else inkSweep = null;
            }
        } else if (peekState.way && h) {
            o.way = walker.wayOut();
            if (!h.deadEnd) o.turn = { junction: { x: h.cell.x, y: h.cell.y, heading: h.heading }, dir: h.dir };
        }
        UI().drawPeek(o);
    }
    /**
     * The map's reminder: it shows the way out but not the things in the maze, so it reminds you that sometimes you
     * need things, or to talk to people to get things (information too). Explore's map shows where you have been, so
     * it says that instead.
     */
    const MAP_NOTE = 'The map shows the way out, not the things in the maze. Some ways need something you find, or something people give you or tell you.';
    const MAP_NOTE_EXPLORE = 'The map shows where you have been, not the things in the maze. Some ways need something you find, or something people give you or tell you.';
    const BEEN = 'The map shows where you have been.';
    const peekCaption = () => (S().follow() ? (errand ? MAP_NOTE + ' ' : '') + 'You are the arrow. Show the Way draws the way out from here.'
        : (errand ? MAP_NOTE_EXPLORE : BEEN) + ' You are the arrow.');
    function peek() {
        if (!walker || walker.state === 'exit') return;
        mapLooked = true;
        saveAttempt();
        UI().refreshHUD();
        NMM.World.highlight(null);
        const guided = S().follow();
        // Explore: what you walked since the last look draws in along your path, in 0.6-1 s (at once with Motion: Calm
        // and with Simple High Contrast).
        const fresh = walker.walked.filter(k => !inked.has(k));
        for (const k of fresh) inked.add(k);
        inkSweep = !guided && fresh.length && !S().calm() && !S().contrast()
            ? { cells: fresh, t0: performance.now(), dur: 1000 * Math.min(1, 0.6 + 0.025 * fresh.length) } : null;
        // (the reminder is said the first time in each maze; it stays on screen)
        const first = errand && !reminded;
        reminded = true;
        const note = guided ? (first ? ' ' + MAP_NOTE : '') : ' ' + (first ? MAP_NOTE_EXPLORE : BEEN);
        const line = 'Peek Map. You are the arrow' + (where(walker.junction) && walker.state === 'junction' ? ', at ' + where(walker.junction) : '') + '.' + note;
        UI().show('peek', line);
        UI().peekText(guided && peekState.way ? wayLine() : peekCaption());
        drawPeek();
    }
    /** Show the Way (in Peek, Guided only): draw the way out and say the next turn. */
    function toggleWay() {
        if (!S().follow()) return '';
        peekState.way = !peekState.way;
        const line = peekState.way ? wayLine() : 'The way is hidden again.';
        UI().peekText(peekState.way ? line : peekCaption());
        drawPeek();
        return line;
    }
    function toggleZoom() { peekState.close = !peekState.close; drawPeek(); return peekState.close ? 'Close up, round you.' : 'The whole map.'; }
    /** Back to the walk after Peek or Pause: the same stop, the same way faced, the choices offered again. */
    function backToWalk() {
        pausedFrom = null;
        inkSweep = null;
        look.setAuto(autoScan());          // (Auto Scan may have been switched in Settings)
        wallLook.setAuto(autoScan());
        UI().show('walk');
        if (inRoom) { if (roomReady()) roomChoices(''); else UI().walking(); }
        else if (atDoorway()) UI().doorway('Go in, or walk on?');
        else if (atFind()) UI().find(findLine());
        else if (atJunction()) UI().junction('Which way?');
        else if (canGoBack()) UI().wayIn('Go back, or turn around?');
        else if (atDeadEnd()) UI().deadEnd('Turn around to go back.');
        else if (atWayOut()) UI().wayOut(wayOutOpen() ? 'Go on, or turn around?' : 'Turn around to keep exploring.');
        else UI().walking();
    }
    function unpeek() { backToWalk(); }

    // --- pause, menus, exit -------------------------------------------------------------------------------

    function pause() {
        const scr = UI().current();
        if (['walk', 'peek'].indexOf(scr) < 0) return;
        if (!walker || walker.state === 'exit') return;
        pausedFrom = 'walk';
        tourToken++;
        NMM.Input.setEnabled(true);
        NMM.Audio.stopPreview();
        NMM.Audio.hush();
        NMM.World.highlight(null);
        saveAttempt();
        UI().show('pause', 'Paused.');
    }

    function resume() { backToWalk(); }

    /** Pause > Items: what you carry first; Explore lists only what you have now, Guided every thing and where to get
     *  it (the things to come are Guided's alone). */
    function items() { return errand ? errand.items({ all: S().follow() }) : []; }

    /** What Restart Maze undoes, said in its confirmation box (ui.js confirm): the journey keeps your bag and what you
     *  did. */
    function restartSays() { return run ? 'You go back to the way you came in. What you carry stays in your bag.' : ''; }
    /** Restart Maze (Pause, after its confirmation box): a new walk from the door you came in by (whether you looked at
     *  the map carries on, and the journey keeps where you have walked). */
    function restart() {
        if (!run) return;
        const r = run;
        leaveMaze();
        start(r.theme, r.campaign, { restart: true });
    }
    /** Back from the briefing: to the adventure's journey screen (the attempt stays saved). */
    function briefBack() {
        const r = run;
        leaveMaze();
        if (!r) return toMenu();
        UI().openJourney(r.theme);
    }

    function leaveMaze() {
        tourToken++;
        NMM.Voice.speaker(null);
        NMM.Input.setEnabled(true);
        NMM.Audio.leave();
        NMM.Audio.stopPreview();
        walker = null;
        level = null;
        sibling = null;
        errand = null;
        guideNow = null;
        holding = false;
        roomLook = null;
        door = null;
        closeRoom();
        pendingResume = null;
        look.leave();
        look.fold();
        NMM.World.highlight(null);
        if (NMM.World.setTrail) NMM.World.setTrail(null);
        if (NMM.World.setFinds) NMM.World.setFinds([]);
        if (NMM.World.setKeeper) NMM.World.setKeeper(null, false);
        UI().caption('');
        UI().bag([]);
    }

    function toMenu() {
        leaveMaze();
        UI().show('menu', 'Main menu.');
        NMM.Audio.music('title');
    }

    /** Reset Progress (Settings): the journeys go too (and a maze open now is left: its journey is gone). */
    function resetJourneys() {
        ER().clear();
        clearCampaignAttempts(null);
        if (run && level) { leaveMaze(); run = null; return true; }
        return false;
    }

    function exit() {
        if (walker && walker.state !== 'exit') saveAttempt();
        NMM.Voice.speak('Goodbye.');
        try { NMM.Audio.silence(); NMM.Sound.silence(); } catch (e) { /* none */ }
        try {
            if (window.parent && window.parent !== window) window.parent.postMessage({ action: 'focusBackButton' }, '*');
            else window.location.href = '/bennyshub/index.html';
        } catch (e) { console.warn('[NMM] Could not message the hub:', e); }
    }

    const END_TILT = -0.13;
    let endTilt = 0;
    /** The home built at dead end `end` ("the goat pen"), or null where none was built. */
    function homeAt(end) {
        const k = NMM.World.kit && NMM.World.kit(), s = k && k.spots && k.spots.ends.find(x => x.end === end);
        return (s && s.home) || null;
    }
    function applyWalkSpeed() { if (walker) walker.setSpeed(S().walkSpeed()); }
    function applyLook() {
        if (level) { NMM.World.build(level, theme, { contrast: S().contrast(), calm: S().calm(), walkin: walkinNow }); dressErrand(); }
        if (inRoom) buildRoom();          // (inside a room: its own scene, in the new look)
        if (walker) NMM.World.setPose(walker.pos, walker.yaw, false, 0, look.offset, look.tilt + endTilt);
    }
    /** After the Music setting changes: quiet in the maze (and in Pause / Settings over it), else the right tune. */
    function applyMusic() {
        const scr = UI().current();
        if (level && (pausedFrom || ['study', 'walk', 'peek'].indexOf(scr) >= 0)) NMM.Audio.music(null);
        else NMM.Audio.music(level ? theme.areas[level.area].music : 'title');
    }

    // --- every frame (the 3D view is drawn at most 30 times a second) ----------------------------------------

    const VIEW_SCREENS = ['walk', 'peek', 'pause', 'settings', 'help', 'items'];
    function frame(t) {
        requestAnimationFrame(frame);
        const dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 0;
        lastT = t;
        const scr = UI().current();
        // (held still in Pause and Peek, and while a stall's line is said)
        if (walker && scr === 'walk') { if (!holding) walker.update(dt); look.update(dt); lookLabel(); if (inRoom) roomTick(dt); }
        // Sounds stay where they are in the world: they pan with where the view is looking. (Inside a room, the
        // maze is not heard: only the room's own sounds.)
        if (walker && scr === 'walk' && !inRoom) NMM.Audio.update(walker.pos, walker.yaw + look.offset, walker.state === 'walking' && !holding, dt);
        else NMM.Audio.update(null, 0, false, dt, !!inRoom && scr === 'walk');
        if (glide && scr === 'study') {
            const k = Math.min(1, (performance.now() - glide.t0) / glide.dur), e = k * k * (3 - 2 * k);
            studyView.view = { cx: glide.from.cx + (glide.to.cx - glide.from.cx) * e, cy: glide.from.cy + (glide.to.cy - glide.from.cy) * e, span: glide.to.span };
            UI().drawStudy(studyView);
            if (k >= 1) glide = null;
        }
        acc += dt;
        if (acc < 1 / 30) return;
        const fdt = acc;
        acc = 0;
        if (inkSweep && scr === 'peek') drawPeek();          // Explore's map drawing in what is new
        if (walker && inRoom && VIEW_SCREENS.indexOf(scr) >= 0 && NMM.World.inside && NMM.World.inside()) {
            // Inside a walk-in room: its own scene, through the maze's own camera (the highlighted wall glows; Guided's
            // gold glow is on what you came for).
            const cam = NMM.World.camera();
            NMM.Room.update(fdt, cam, scr === 'walk' ? inRoom.hl : null, S().highlightColor(), roomGuide());
            NMM.Room.pose(cam, inRoom.yaw, inRoom.tilt, inRoom.walk);
            NMM.World.render();
        } else if (walker && VIEW_SCREENS.indexOf(scr) >= 0) {
            // At a dead end the view tips down a little: whoever waits there, at home, is seen whole.
            // (looking down at who lives at a dead end; not once Turn Around turns the view back up the corridor)
            endTilt += ((walker.state === 'deadend' && !look.back ? END_TILT : 0) - endTilt) * Math.min(1, fdt * 3);
            NMM.World.setPose(walker.pos, walker.yaw, scr === 'walk' && walker.state === 'walking' && !holding, fdt, look.offset, look.tilt + endTilt);
            NMM.World.update(fdt);
            NMM.World.render();
        }
        // The moving main menu: a slow drift through one of the places behind the menus (js/render/life.js menuFrame;
        // the still title picture in Calm, high contrast and Low graphics).
        else if (!level && NMM.Life && NMM.Life.menuFrame) NMM.Life.menuFrame(fdt, scr);
    }

    /** Read-only state for the headless tests (tests/dom-smoke.cjs). */
    window.__nmm = function () {
        return {
            screen: UI().current(), highlighted: NMM.Input.focusedId(),
            walker: walker ? walker.state : null, junction: walker ? walker.junctionIndex : -1,
            cell: walker ? walker.cell : null, heading: walker ? walker.heading : null,
            mistakes: walker ? walker.mistakes : 0, decisions: walker ? walker.decisions : 0, optimal: walker ? walker.optimal : 0,
            target: walker ? walker.target : 0, treasure: walker ? walker.treasureTaken : false, route: walker ? walker.route : null,
            peekWay: peekState.way, peekClose: peekState.close, reminded: reminded,
            mapLooked: mapLooked, wayFound: wayFound, explored: walker ? walker.walked : null, inking: !!inkSweep,
            look: look.mode, lookOffset: look.offset, lookFacing: look.facing, lookShown: lookShown, lookSaid: Array.from(lookSaid), autoScan: autoScan(),
            theme: theme.id, area: level ? level.area : null, run: run, saved: attemptHere(),
            errand: errand ? { bag: errand.bag(), next: errand.next(), goals: errand.goals(), canLeave: errand.canLeave(), complete: errand.complete(), stops: errand.stops(),
                keeper: errand.keeper(), finds: errand.finds(), gated: errand.gated() } : null,
            journey: run ? ER().status(run.theme) : null, holding: holding, fromExit: walker ? walker.fromExit : false,
            roomLook: roomLook ? { room: roomLook.sg.id, x: roomLook.x, y: roomLook.y, dir: roomLook.sg.dir } : null, atFind: atFind(),
            door: door ? { room: door.id, x: door.x, y: door.y } : null, atDoorway: atDoorway(),
            inRoom: inRoom ? { room: inRoom.D.id, ready: roomReady(), hl: inRoom.hl, guide: roomGuide(), walls: inRoom.visit.walls(), opened: inRoom.visit.opened(), turning: inRoom.turning || null,
                look: wallLook.mode, yaw: inRoom.yaw } : null,
            opened: opened
        };
    };

    return {
        /** Test hook: walk faster than any setting so a headless run finishes quickly. */
        _testSpeed: function (k) { if (walker) walker.setSpeed(k); },
        boot: boot, start: start, explore: explore, preview: preview, backToBrief: backToBrief, briefBack: briefBack, startOver: startOver,
        attemptHere: attemptHere, briefing: briefing, playTour: playTour, playRecap: playRecap,
        openAdventure: openAdventure, hearIntro: hearIntro, carryOnJourney: carryOnJourney, startOverJourney: startOverJourney,
        toJourney: toJourney, readStory: readStory, readAloud: readAloud, reading: () => readingNow !== 0, listen: listen,
        autoScan: autoScan, speakerName: speakerName,
        atJunction: atJunction, atDeadEnd: atDeadEnd, atStop: atStop, atWayOut: atWayOut, wayOutOpen: wayOutOpen, canGoBack: canGoBack,
        goOn: goOn, goBack: goBack, options: options, choose: choose, previewTurn: previewTurn, walkOn: walkOn,
        atDoorway: atDoorway, doorGuided: doorGuided, goIn: goIn, walkOnFromDoor: walkOnFromDoor,
        atFind: atFind, findLabel: findLabel, findSay: findSay, takeFind: takeFind,
        inside: inside, roomReady: roomReady, roomWalls: roomWalls, roomGuide: roomGuide, useWall: useWall, leaveRoom: leaveRoom, previewWall: previewWall,
        peek: peek, unpeek: unpeek, toggleWay: toggleWay, toggleZoom: toggleZoom, peekState: () => peekState,
        pause: pause, resume: resume, items: items, restart: restart, restartSays: restartSays, leaveMaze: leaveMaze,
        toMenu: toMenu, exit: exit, applyWalkSpeed: applyWalkSpeed, applyLook: applyLook, applyMusic: applyMusic, resetJourneys: resetJourneys,
        level: () => level, sibling: () => sibling, walker: () => walker, theme: () => theme, run: () => run, errand: () => errand, guideNow: () => guideNow
    };
})();

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', NMM.Game.boot);
else NMM.Game.boot();
