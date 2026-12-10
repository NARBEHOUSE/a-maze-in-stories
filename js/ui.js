/**
 * NARBE A Maze In Stories - screens and what each one scans.
 *
 *   menu        Play, How to Play, Settings, Exit Game
 *   adventures  (Play) Pirate Adventure, Space Adventure, Haunted Castle, Back
 *   mode        (each time an adventure is opened) how to play it: Guided (a path to follow, with hints), Explore (no
 *               hints or guides, more challenging), Back. Then its story the first time, else its journey.
 *   journey     an adventure (after its story, the first time): where its journey is (the world map, the maze you
 *               are in), Carry On, Start Over (asks first), Hear the Story, Back. There is no list of mazes: you
 *               go on through each maze's way out, and back through its way in. Every adventure is kept where you
 *               left it, so the menu has no Carry On of its own.
 *   story       a painted scene read aloud (the scan waits; any press stops it): Continue, Hear It Again
 *   brief       before every maze: the scenario (Guided also hears what is going on here), the adventure's world map,
 *               where you are going, and how you are playing (Guided or Explore), read aloud: Start Exploring
 *               (or Carry On and Start Over, which asks first, when this maze has an attempt going), Preview the Map
 *               (Guided only: Explore's map is where you have been), Hear It Again, Back
 *   study       Preview the Map (Guided): the maze's map (layout only): Start Exploring, Hear the Way, Just the Turns,
 *               Back
 *   walk        the 3D walk. At a fork: Left / Straight / Right / Turn Around (only real ways), Pause. At a dead
 *               end: Turn Around, Pause. At the way out: Go On, Turn Around (to keep exploring), Pause; a shut way
 *               out: Turn Around, Pause. At the way in
 *               of a campaign maze after the first: Go Back (into the maze before), Turn Around, Pause. Between
 *               stops: Pause, with the scan's
 *               blank step as the dead spot. The map is in Pause (so the main choices of way stay focused). Up top:
 *               where you are, and your bag: the things you carry, pictures only, with a number on a thing you have
 *               more than one of (a small, minimal bag). There are no points, stars or choice counts anywhere (the
 *               fewest turns does not matter).
 *   peek        Peek Map (from Pause): you-are-here on the map (never the things in the maze): Back to the Maze, Show
 *               the Way (Guided only: to the way out), Whole Map / Close Up. Explore's map is only where you have been
 *               (only the map and where you are on it); Whole Map fits that part.
 *               There is no result screen: a maze's way out goes straight on into the next maze's briefing.
 *   pause      Continue, Peek Map, Items, Restart Maze (asks first), Settings, How to Play, I Need Help, Main Menu,
 *               Exit Game
 *   items       (Pause > Items) what you carry first, and what each thing is for; Explore lists only what you have now,
 *               Guided every thing and where to get it; Back
 *   settings    hub order: Text to Speech, Voice, Walk Speed, Look, Motion, Highlight Color, Highlight Style,
 *               Auto Scan, Scan Speed, Sound Effects, Volume, Music, Graphics, Reset Progress (asks first), Back
 *   confirm     the box that asks before Restart Maze, Start Over and Reset Progress: what it undoes, then Keep
 *               Playing (first) and the thing itself (so a maze is never reset by accident)
 *   help        How to Play: five slides, each a little moving picture of the game and a few lines, read aloud as it
 *               is shown (printed and read from the same lines). Next (Done on the last), Previous, Hear It Again, Back
 *
 * Every new screen (and every junction stop) is a new scan context, so it opens with nothing
 * highlighted, parked when Parking is on.
 */

window.NMM = window.NMM || {};

NMM.UI = (function () {
    'use strict';

    const S = () => NMM.Settings;
    const G = () => NMM.Game;
    const ER = () => NMM.Errands;
    const U = NMM.Util;
    const T = id => NMM.Themes[id];
    // The name (a play on "amazing stories" with the word maze). No-break spaces keep "A Maze In
    // Stories" on one line: a narrow screen breaks the logo after NARBE, never inside the pun.
    const LOGO = 'NARBE A Maze In Stories';
    const THEMES = ['pirate', 'space', 'castle'];
    const el = {};
    let screen = 'loading';
    let settingsFrom = 'menu', helpFrom = 'menu';
    let confirmBox = null;              // the confirmation box: { title, text, keep, go, onKeep, onGo }
    let junctionKey = 0;
    let storyNext = null;

    const SCREENS = ['loading', 'menu', 'adventures', 'mode', 'journey', 'story', 'brief', 'study', 'peek', 'pause', 'items', 'settings', 'help', 'confirm', 'error'];
    const ARROWS = { left: 'M30 50 H70 M30 50 L48 32 M30 50 L48 68', straight: 'M50 74 V26 M50 26 L32 44 M50 26 L68 44', right: 'M70 50 H30 M70 50 L52 32 M70 50 L52 68',
        back: 'M66 78 V42 A16 16 0 0 0 34 42 V72 M34 72 L20 58 M34 72 L48 58',
        out: 'M58 34 V22 H24 V78 H58 V66 M40 50 H84 M70 36 L84 50 L70 64' };       // (a doorway, and out through it)

    function node(tag, cls, parent, text) {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        if (parent) parent.appendChild(n);
        return n;
    }
    function button(cls, parent, label, color) {
        const b = node('button', 'nmm-btn ' + (cls || '') + (color ? ' nmm-' + color : ''), parent);
        b.type = 'button';
        if (label != null) node('span', 'nmm-btn-label', b, label);
        return b;
    }
    function icon(parent, d) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 100 100');
        svg.setAttribute('class', 'nmm-icon');
        svg.setAttribute('aria-hidden', 'true');
        const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('d', d);
        svg.appendChild(p);
        parent.prepend(svg);
        return svg;
    }
    function screenEl(name, cls) {
        const s = node('section', 'nmm-screen ' + (cls || ''), el.root);
        s.dataset.name = name;
        el[name] = s;
        return s;
    }
    function card(name, narrow, cls) {
        const c = node('div', 'nmm-card' + (narrow ? ' nmm-card-narrow' : '') + (cls ? ' ' + cls : ''), screenEl(name));
        return c;
    }
    const setText = (b, t) => { const l = b.querySelector('.nmm-btn-label'); if (l) l.textContent = t; };
    const hasTex = id => !!(NMM.ArtIndex && NMM.ArtIndex.tex.indexOf(id) >= 0);
    const hasArt = id => !!(id && NMM.ArtIndex && NMM.ArtIndex.art[id]);
    const artUrl = id => 'assets/art/' + id + '.' + ((NMM.ArtIndex && NMM.ArtIndex.ext) || 'png');
    const texUrl = id => (hasTex(id) ? 'url("assets/tex/' + id + '.jpg")' : 'none');
    /** A thing's picture (or, where there is none, its short name). Something you know (the door code) is a speech
     *  bubble with its name: it is told, never carried. */
    function itemPic(parent, it, cls) {
        if (!it.info && hasArt(it.art)) { const i = node('img', cls, parent); i.alt = ''; i.src = artUrl(it.art); return i; }
        return node('span', cls + ' nmm-pic-word' + (it.info ? ' nmm-pic-info' : ''), parent, it.short || it.name || '');
    }
    /** How many you have, on the corner of a thing's picture (only when it is more than one). */
    function countBadge(parent, it) {
        if ((it.count | 0) > 1) node('span', 'nmm-count', parent, '×' + it.count);
    }

    // --- building ----------------------------------------------------------------------------------

    function build(rootEl) {
        el.root = rootEl;
        el.stage = node('div', 'nmm-stage', rootEl);
        el.backdrop = node('div', 'nmm-backdrop', rootEl);
        el.backdrop.style.backgroundImage = texUrl('title');

        // Walk HUD.
        el.hud = node('div', 'nmm-hud', rootEl);
        const top = node('div', 'nmm-top', el.hud);
        el.where = node('div', 'nmm-chip nmm-where', top);
        // The bag: what you carry, pictures only, in the top corner (hidden while it is empty).
        el.bag = node('div', 'nmm-bag', top);
        el.bag.hidden = true;
        el.bag.setAttribute('aria-label', 'Your bag');
        // At a fork, which way the view is looking down (it looks round by itself): the same word as its button.
        el.looking = node('div', 'nmm-looking', el.hud);
        el.looking.setAttribute('aria-hidden', 'true');      // (said aloud by the game when it can be, not read twice)
        // The caption always sits just above the buttons (a fixed height ran into a bar that wrapped on phones).
        const bottom = node('div', 'nmm-bottom', el.hud);
        el.caption = node('div', 'nmm-caption', bottom);
        el.caption.setAttribute('aria-live', 'polite');
        el.bar = node('div', 'nmm-bar', bottom);
        // Auto Scan, while someone talks or something happens at a stop: the only button (setWalkButtons, listening)
        el.cContinue = button('nmm-choice', el.bar, 'Continue', 'green'); icon(el.cContinue, ARROWS.straight);
        el.cContinue.hidden = true;
        el.cLeft = button('nmm-choice', el.bar, 'Left', 'blue'); icon(el.cLeft, ARROWS.left);
        el.cStraight = button('nmm-choice', el.bar, 'Straight', 'blue'); icon(el.cStraight, ARROWS.straight);
        el.cRight = button('nmm-choice', el.bar, 'Right', 'blue'); icon(el.cRight, ARROWS.right);
        el.cBack = button('nmm-choice', el.bar, 'Turn Around', 'blue'); icon(el.cBack, ARROWS.back);
        // At the way out: go on, or turn around and keep exploring (for anything still to do here). At the way in: go
        // back into the maze before, or turn around. (Its own button: the way out's Turn Around is not a way's.)
        el.cGoOn = button('nmm-choice', el.bar, 'Go On', 'green'); icon(el.cGoOn, ARROWS.out);
        el.cGoBack = button('nmm-choice', el.bar, 'Go Back', 'green'); icon(el.cGoBack, ARROWS.out);
        el.cExplore = button('nmm-choice', el.bar, 'Turn Around', 'blue'); icon(el.cExplore, ARROWS.back);
        // At a walk-in room's doorway: go in, or walk on. Inside: its walls, each named by what is on it (left, front,
        // right, as the ways at a fork), then Leave (back out through the door behind you).
        el.cGoIn = button('nmm-choice', el.bar, 'Go In', 'green'); icon(el.cGoIn, ARROWS.out);
        el.cWalkOn = button('nmm-choice', el.bar, 'Walk On', 'blue'); icon(el.cWalkOn, ARROWS.straight);
        // Turned to look into a room beside the path at something in it: take it (the button says what: "Take Keycard").
        el.cTake = button('nmm-choice', el.bar, 'Take', 'green');
        el.wall = {};
        for (const [side, turn] of [['left', 'left'], ['front', 'straight'], ['right', 'right']]) { el.wall[side] = button('nmm-choice nmm-wall', el.bar, '', 'blue'); icon(el.wall[side], ARROWS[turn]); }
        el.cLeave = button('nmm-choice', el.bar, 'Leave', 'blue'); icon(el.cLeave, ARROWS.back);
        for (const b of [el.cGoIn, el.cWalkOn, el.cTake, el.wall.left, el.wall.front, el.wall.right, el.cLeave]) b.hidden = true;
        el.cPause = button('nmm-choice nmm-choice-small', el.bar, 'Pause', 'slate');

        // Main menu.
        let c = card('menu', true, 'nmm-card-menu');
        node('h1', 'nmm-title nmm-logo', c, LOGO);
        node('p', 'nmm-sub', c, 'Find the way. Remember where you have been.');
        // Two columns, reading order = scan order: Play on its own row, then How to Play and Settings, then Exit Game.
        let list = node('div', 'nmm-list nmm-grid2', c);
        el.mPlay = button('nmm-span2', list, 'Play', 'green');
        el.mHelp = button('', list, 'How to Play', 'teal');
        el.mSettings = button('', list, 'Settings', 'teal');
        el.mExit = button('nmm-span2', list, 'Exit Game', 'slate');

        // Adventures: three painted tiles.
        c = card('adventures', false, 'nmm-card-wide');
        node('h1', 'nmm-title', c, 'Choose an Adventure');
        node('p', 'nmm-sub', c, 'Three story adventures, ten mazes each');
        const row = node('div', 'nmm-tiles', c);
        el.adventuresTiles = THEMES.map(tid => {
            const b = button('nmm-tile', row, null, null);
            const pic = node('div', 'nmm-tile-pic', b);
            pic.style.backgroundImage = texUrl(tid + '/key');
            node('span', 'nmm-tile-name', b, T(tid).name);
            node('span', 'nmm-tile-info', b, '');
            b.dataset.theme = tid;
            return b;
        });
        list = node('div', 'nmm-list nmm-list-row', c);
        el.adventuresBack = button('', list, '← Back', 'slate');

        // How to play the adventure just picked (asked every time one is opened).
        c = card('mode', true);
        el.modeTitle = node('h1', 'nmm-title', c, '');
        node('p', 'nmm-sub', c, 'How do you want to play?');
        list = node('div', 'nmm-list', c);
        el.oGuided = button('nmm-row', list, null, 'green');
        el.oExplore = button('nmm-row', list, null, 'blue');
        el.oBack = button('', list, '← Back', 'slate');
        [[el.oGuided, 'follow'], [el.oExplore, 'remember']].forEach(([b, id]) => {
            const m = S().MODES.find(x => x.id === id);
            node('span', 'nmm-row-label', b, m.name);
            node('span', 'nmm-row-value', b, m.says);
        });

        // An adventure's journey: the world map with where you are ringed, and how far you have come.
        c = card('journey', false, 'nmm-card-wide');
        el.journeyTitle = node('h1', 'nmm-title', c, '');
        el.journeySub = node('p', 'nmm-sub', c, '');
        el.journeyMap = node('canvas', 'nmm-journey-map', c);
        el.journeyInfo = node('p', 'nmm-journey-info', c, '');
        list = node('div', 'nmm-list nmm-list-row', c);
        el.jGo = button('', list, 'Carry On', 'green');
        el.jOver = button('', list, 'Start Over', 'blue');
        el.jStory = button('', list, 'Hear the Story', 'plum');
        el.jBack = button('', list, '← Back', 'slate');

        // Story: a painted scene (or the level's goal over the adventure's picture), read aloud.
        screenEl('story', 'nmm-story');
        el.storyBg = node('div', 'nmm-story-bg', el.story);
        el.storyGoal = node('img', 'nmm-story-goal', el.story);
        el.storyGoal.alt = '';
        const sc = node('div', 'nmm-story-box', el.story);
        el.storyTitle = node('h2', 'nmm-story-title', sc, '');
        el.storyText = node('p', 'nmm-story-text', sc, '');
        el.storyText.setAttribute('aria-live', 'polite');
        list = node('div', 'nmm-bar nmm-story-bar', el.story);
        el.sContinue = button('nmm-choice', list, 'Continue', 'green');
        el.sHear = button('nmm-choice', list, 'Hear It Again', 'blue');

        // Briefing: the scenario, the adventure's world map, the objective.
        screenEl('brief', 'nmm-story nmm-brief');
        el.briefBg = node('div', 'nmm-story-bg', el.brief);
        el.briefMap = node('canvas', 'nmm-brief-map', el.brief);
        const bb = node('div', 'nmm-story-box', el.brief);
        el.briefTitle = node('h2', 'nmm-story-title', bb, '');
        el.briefText = node('p', 'nmm-story-text', bb, '');
        el.briefGoal = node('p', 'nmm-brief-goal', bb, '');
        el.briefInfo = node('p', 'nmm-brief-info', bb, '');
        el.briefText.setAttribute('aria-live', 'polite');
        list = node('div', 'nmm-bar nmm-story-bar', el.brief);
        el.bGo = button('nmm-choice', list, 'Start Exploring', 'green');
        el.bOver = button('nmm-choice', list, 'Start Over', 'blue');
        el.bMap = button('nmm-choice', list, 'Preview the Map', 'teal');
        el.bHear = button('nmm-choice', list, 'Hear It Again', 'blue');
        el.bBack = button('nmm-choice nmm-choice-small', list, '← Back', 'slate');

        // Preview the Map: the themed map fills the screen; the buttons sit along the bottom.
        screenEl('study', 'nmm-study');
        const head = node('div', 'nmm-study-head', el.study);
        el.studyTitle = node('h1', 'nmm-title', head, 'The Map');
        el.studySub = node('p', 'nmm-sub', head, '');
        el.studyMap = node('canvas', 'nmm-map', el.study);
        el.studyCaption = node('div', 'nmm-study-caption', el.study);
        el.studyCaption.setAttribute('aria-live', 'polite');
        const sbar = node('div', 'nmm-bar nmm-study-bar', el.study);
        el.sReady = button('nmm-choice', sbar, 'Start Exploring', 'green');
        el.sAgain = button('nmm-choice', sbar, 'Hear the Way', 'blue');
        el.sTurns = button('nmm-choice', sbar, 'Just the Turns', 'teal');
        el.sBack = button('nmm-choice nmm-choice-small', sbar, '← Back', 'slate');

        // Peek Map (from Pause).
        c = card('peek', false, 'nmm-card-map');
        node('h1', 'nmm-title', c, 'Peek Map');
        el.peekMap = node('canvas', 'nmm-map nmm-map-peek', c);
        el.peekCaption = node('p', 'nmm-sub', c, '');
        list = node('div', 'nmm-list nmm-list-row', c);
        el.kBack = button('', list, 'Back to the Maze', 'green');
        el.kWay = button('', list, 'Show the Way', 'blue');
        el.kZoom = button('', list, 'Whole Map', 'teal');

        // Pause.
        c = card('pause', true);
        node('h1', 'nmm-title', c, 'Paused');
        // (two columns, reading order = scan order: Peek Map takes the whole row when there is no Items)
        list = node('div', 'nmm-list nmm-grid2', c);
        el.zContinue = button('nmm-span2', list, 'Continue', 'green');
        el.zPeek = button('', list, 'Peek Map', 'teal');
        el.zItems = button('', list, 'Items', 'plum');
        el.zRestart = button('', list, 'Restart Maze', 'blue');
        el.zSettings = button('', list, 'Settings', 'teal');
        el.zHelp = button('', list, 'How to Play', 'teal');
        el.zNeed = button('nmm-need', list, 'I Need Help', 'help');
        icon(el.zNeed, 'M50 82 C30 82 24 66 24 54 V34 a6 6 0 0 1 12 0 V50 M36 46 V24 a6 6 0 0 1 12 0 V46 M48 44 V20 a6 6 0 0 1 12 0 V46 M60 46 V26 a6 6 0 0 1 12 0 V58 C72 72 66 82 50 82');
        el.zMenu = button('', list, 'Main Menu', 'slate');
        el.zExit = button('', list, 'Exit Game', 'slate');

        // The confirmation box (Restart Maze, Start Over, Reset Progress): what it undoes; Keep Playing first.
        c = card('confirm', true, 'nmm-card-confirm');
        el.confirmTitle = node('h1', 'nmm-title', c, '');
        el.confirmText = node('p', 'nmm-sub nmm-confirm-text', c, '');
        list = node('div', 'nmm-list', c);
        el.cfKeep = button('', list, 'Keep Playing', 'green');
        el.cfGo = button('', list, '', 'red');

        // Items (from Pause): every thing, what you carry first.
        c = card('items', false, 'nmm-card-wide');
        node('h1', 'nmm-title', c, 'Items');
        el.itemsSub = node('p', 'nmm-sub', c, '');
        el.itemsList = node('div', 'nmm-items', c);
        list = node('div', 'nmm-list nmm-list-row', c);
        el.iBack = button('', list, '← Back', 'slate');

        // Settings.
        c = card('settings');
        node('h1', 'nmm-title', c, 'Settings');
        el.settingsList = node('div', 'nmm-settings', c);

        // How to Play: a slide at a time, a little moving picture of the game beside a few lines (see slides()).
        c = card('help', false, 'nmm-card-wide nmm-howto');
        node('h1', 'nmm-title', c, 'How to Play');
        const dots = node('div', 'nmm-howto-dots', c);
        el.helpDots = slides().map(() => node('span', 'nmm-howto-dot', dots));
        el.helpStep = node('span', 'nmm-howto-step', dots, '');
        const slide = node('div', 'nmm-howto-slide', c);
        el.helpPic = node('div', 'nmm-howto-pic', slide);
        const tiles = node('div', 'nmm-howto-tiles', el.helpPic);
        node('div', 'nmm-howto-tiles-title', tiles, 'Choose an Adventure');
        el.helpTiles = THEMES.map(tid => {
            const t = node('div', 'nmm-howto-tile', tiles);
            node('div', 'nmm-howto-tile-pic', t).style.backgroundImage = texUrl(tid + '/key');
            node('span', '', t, T(tid).name);
            t.dataset.theme = tid;
            return t;
        });
        el.helpBag = node('div', 'nmm-howto-bag', el.helpPic);
        el.helpBar = node('div', 'nmm-howto-bar', el.helpPic);
        el.helpBar.setAttribute('aria-hidden', 'true');
        const words = node('div', 'nmm-howto-text', slide);
        el.helpName = node('h2', 'nmm-howto-name', words, '');
        el.helpBody = node('div', 'nmm-help-body', words);
        list = node('div', 'nmm-list nmm-howto-nav', c);
        el.helpNext = button('nmm-howto-next', list, 'Next', 'green');
        el.helpNext.appendChild(icon(el.helpNext, ARROWS.right));
        el.helpDone = button('nmm-howto-next', list, 'Done', 'green');
        const navRow = node('div', 'nmm-howto-row', list);
        el.helpPrev = button('', navRow, 'Previous', 'blue'); icon(el.helpPrev, ARROWS.left);
        el.helpRead = button('', navRow, 'Hear It Again', 'teal');
        el.helpBack = button('', navRow, '← Back', 'slate');

        // Error and loading.
        c = card('error', true);
        node('h1', 'nmm-title', c, 'Something went wrong');
        el.errorText = node('p', 'nmm-sub', c, '');
        list = node('div', 'nmm-list', c);
        el.errorExit = button('', list, 'Exit Game', 'slate');
        c = card('loading', true);
        node('h1', 'nmm-title nmm-logo', c, LOGO);
        node('p', 'nmm-sub', c, 'Loading…');

        // Going through a door into the maze next to it: a short fade.
        el.fade = node('div', 'nmm-fade', rootEl);
        // While a story or briefing is read with Auto Scan on, after one press (js/main.js readHolding).
        el.skip = node('div', 'nmm-skip-hint', rootEl, 'Press again to skip');

        NMM.Input.onHighlight(function (item) {
            const id = item && item.id;
            if (id && id.indexOf('wall:') === 0) G().previewWall(id === 'wall:leave' ? 'back' : id.slice(5));   // (a walk-in room's walls; Leave faces the door)
            else if (id && id.indexOf('turn:') === 0) G().previewTurn(id.slice(5));
            else if (id === 'exit:explore' || id === 'door:explore') G().previewTurn('back');   // (the way out's and the way in's Turn Around)
            else if (screen === 'walk') { G().previewTurn(null); G().previewWall(null); }
            if (item && item.el && item.el.scrollIntoView && ['settings', 'items'].indexOf(screen) >= 0) item.el.scrollIntoView({ block: 'nearest' });
        });

        applyLook();
        if (window.NarbeVoiceManager && window.NarbeVoiceManager.onSettingsChange) window.NarbeVoiceManager.onSettingsChange(() => { if (screen === 'settings') { renderSettings(); NMM.Input.refresh(false); } });
        if (window.NarbeScanManager && window.NarbeScanManager.subscribe) window.NarbeScanManager.subscribe(() => { if (screen === 'settings') renderSettings(); if (screen === 'help') renderHelp(true); });
    }

    function applyLook() {
        el.root.classList.toggle('nmm-contrast', S().contrast());
        el.root.classList.toggle('nmm-calm', S().calm());
        el.root.style.setProperty('--focus-color', S().highlightColor());
        el.root.style.setProperty('--focus-ink', S().highlightInk());
    }

    // --- showing screens ------------------------------------------------------------------------

    /** Show a screen. `line` is spoken as it opens (the scan adds "park" when it should). */
    function show(name, line) {
        screen = name;
        el.root.dataset.screen = name;
        for (const n of SCREENS) if (el[n]) el[n].classList.toggle('show', n === name);
        el.hud.classList.toggle('show', name === 'walk');
        el.backdrop.classList.toggle('show', ['menu', 'adventures', 'mode', 'journey', 'settings', 'help', 'confirm', 'loading', 'error'].indexOf(name) >= 0 && !G().level());
        if (name === 'adventures') renderTiles();
        if (name === 'mode') el.modeTitle.textContent = T(advTheme).name;
        if (name === 'journey') renderJourney();
        if (name === 'pause') renderPause();
        if (name === 'items') renderItems();
        if (name === 'settings') renderSettings();
        if (name === 'confirm') renderConfirm();
        if (name === 'help') renderHelp();
        if (name === 'walk') { refreshHUD(); setWalkButtons(); }
        fit();
        if (name === 'journey') drawJourney();
        NMM.Input.refresh(true);
        if (line) NMM.Input.announce(line);
    }

    /**
     * Scale the shown card so it always fits the window (nothing falls off the screen, at any window size or
     * text size). Lists that scroll (Settings, levels) keep their own scroll inside. Phones get
     * compact layouts in the stylesheet first; this is the safety net.
     */
    function fit() {
        const s = el[screen];
        const c = s && s.querySelector && s.querySelector('.nmm-card');
        if (!c || !window.innerHeight) return;
        c.style.setProperty('--card-scale', '1');
        // Everything in it, not just its box (content taller or wider than the card spilled off phones unseen).
        const h = Math.max(c.offsetHeight, c.scrollHeight), w = Math.max(c.offsetWidth, c.scrollWidth);
        if (!h || !w) return;
        const k = Math.min(1, (window.innerHeight - 24) / h, (window.innerWidth - 16) / w);
        c.style.setProperty('--card-scale', String(Math.max(0.45, k)));
    }
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', () => fit());

    function current() { return screen; }
    function inPlay() { return screen === 'walk' || screen === 'study' || screen === 'peek' || screen === 'story' || screen === 'brief'; }

    // --- adventures ---------------------------------------------------------------------------------------

    let advTheme = 'pirate';
    /** How far an adventure's journey has come: { started, ended, at, total, area (the place it is in), done (mazes
     *  finished), left (finished mazes with something still to do) }. */
    function journeyInfo(tid) {
        const j = ER().status(tid), c = NMM.Campaigns[tid];
        const L = c.levels[j.at] || c.levels[0];
        const left = j.complete.filter((ok, n) => n < j.reached && !ok).length;
        return { started: j.started, ended: j.ended, at: j.at, from: j.from, total: j.total, area: L.area, done: j.reached, left: left };
    }

    function renderTiles() {
        el.adventuresTiles.forEach(b => {
            const p = journeyInfo(b.dataset.theme);
            b.querySelector('.nmm-tile-info').textContent = !p.started ? 'New!' : p.ended ? 'Finished!' : 'Maze ' + (p.at + 1) + ' of ' + p.total;
        });
    }
    function tileSpeak(tid) {
        const p = journeyInfo(tid);
        if (!p.started) return T(tid).name + '. ' + T(tid).says;
        return T(tid).name + '. ' + (p.ended ? 'Finished!' : 'Maze ' + (p.at + 1) + ' of ' + p.total + '.');
    }

    /** How to play an adventure, asked each time one is opened: Guided or Explore. */
    function chooseMode(tid) {
        advTheme = tid;
        show('mode', T(tid).name + '. How do you want to play? Guided, or Explore.');
    }
    function modeScannables() {
        const pick = id => () => { S().set('mode', id); G().openAdventure(advTheme); };
        const says = id => { const m = S().MODES.find(x => x.id === id); return m.name + '. ' + m.says; };
        return [
            { id: 'mode:follow', el: el.oGuided, speak: says('follow'), action: pick('follow') },
            { id: 'mode:remember', el: el.oExplore, speak: says('remember'), action: pick('remember') },
            { id: 'mode:back', el: el.oBack, speak: 'Back', action: () => show('adventures', 'Choose an adventure.') }
        ];
    }

    /** An adventure's journey screen. */
    function openJourney(tid) {
        advTheme = tid;
        const p = journeyInfo(tid);
        show('journey', T(tid).name + '. ' + journeyLine(tid, p));
    }
    function journeyLine(tid, p) {
        const place = T(tid).areas[p.area].name;
        if (p.ended) return 'You finished the adventure!' +
            (p.left ? ' You left something in ' + U.plural(p.left, 'maze') + ': Carry On to walk back for it.' : '');
        if (!p.done && p.from === 'start') return 'Maze ' + (p.at + 1) + ' of ' + p.total + ', ' + place + '.';
        return 'You are in maze ' + (p.at + 1) + ' of ' + p.total + ', ' + place + '.';
    }
    function renderJourney() {
        const tid = advTheme, p = journeyInfo(tid);
        el.journeyTitle.textContent = T(tid).name;
        el.journeySub.textContent = p.ended ? 'Finished!' : 'Maze ' + (p.at + 1) + ' of ' + p.total + ' · ' + T(tid).areas[p.area].name;
        el.journeyInfo.textContent = p.ended ? (p.left ? 'Something was left behind in ' + U.plural(p.left, 'maze') + '. You can still walk back for it.' : 'You did everything there is to do. Start Over to play it again.')
            : p.done || p.from === 'exit' ? 'Carry On goes back to where you were.' : '';
        el.journeyInfo.hidden = !el.journeyInfo.textContent;
        el.jGo.hidden = p.ended && !p.left;
    }
    /** The world map, with the place the journey is in ringed and the places done ticked. */
    function drawJourney() {
        if (screen !== 'journey' || !NMM.WorldMap) return;
        const tid = advTheme, c = NMM.Campaigns[tid], p = journeyInfo(tid);
        const done = areaId => c.levels.every((L, i) => L.area !== areaId || i < p.done);
        // (Guided shows every corridor; Explore only where you have walked: the Peek Map's rule)
        NMM.WorldMap.draw(el.journeyMap, tid, { current: p.area, done: done, contrast: S().contrast(),
            follow: S().follow(), at: p.at, from: p.from, explored: n => ER().explored(tid, n) });
    }
    function journeyScannables() {
        const tid = advTheme, p = journeyInfo(tid), items = [];
        if (!el.jGo.hidden) items.push({ id: 'journey:go', el: el.jGo, speak: p.ended ? 'Carry On, to walk back for what you left' : 'Carry On', action: () => G().carryOnJourney(tid) });
        items.push(
            { id: 'journey:over', el: el.jOver, speak: 'Start Over, from the first maze',
                action: () => confirm({
                    title: 'Start the adventure over?',
                    text: 'This empties your bag and starts ' + T(tid).name + ' again from the first maze.',
                    keep: 'Keep Playing', go: 'Start Over',
                    onKeep: () => openJourney(tid), onGo: () => G().startOverJourney(tid)
                }) },
            { id: 'journey:story', el: el.jStory, speak: 'Hear the Story', action: () => G().hearIntro(tid, false) },
            { id: 'journey:back', el: el.jBack, speak: 'Back', action: () => show('adventures', 'Choose an adventure.') }
        );
        return items;
    }

    // --- story ------------------------------------------------------------------------------------------

    /** Show a story page: { theme, scene | goalArt, title, say }; then() runs on Continue. */
    function story(page, then) {
        storyNext = then;
        const tid = page.theme;
        const sceneId = page.scene ? tid + '/scene-' + page.scene : null;
        el.story.classList.toggle('nmm-story-scene', !!(sceneId && hasTex(sceneId)));
        el.storyBg.style.backgroundImage = sceneId && hasTex(sceneId) ? texUrl(sceneId) : texUrl(tid + '/key');
        const goal = !sceneId && page.goal && hasArt(page.goal) ? 'assets/art/' + page.goal + '.' + ((NMM.ArtIndex && NMM.ArtIndex.ext) || 'png') : '';
        el.storyGoal.style.display = goal ? '' : 'none';
        if (goal) el.storyGoal.src = goal;
        el.storyTitle.textContent = page.title || '';
        el.storyText.textContent = page.say || '';
        show('story');
    }

    // --- HUD -------------------------------------------------------------------------------------------

    function refreshHUD() {
        const lv = G().level(), w = G().walker();
        if (!lv || !w) return;
        el.where.textContent = lv.areaName;
    }
    /**
     * A caption never sits on as a stale title (such as "Off you go" staying on screen after you get something or start
     * a maze, until you get somewhere). Once you are walking on between stops,
     * nothing of the game's is being said, and the line has had its time to be said and read (CAP_HOLD more), it
     * fades off. At a stop it stays: it is what is there now, until you choose (then the walk clears it).
     */
    const CAP_HOLD = 2000, CAP_FADE = 500;
    let capTimer = null, capFading = null, capUntil = 0;
    /** About how long a line takes to say (as js/voice.js reckons a spoken line), capped. */
    function capSayMs(text) { return Math.min(14000, 600 + String(text).length * 65); }
    function stopCapWatch() {
        if (capTimer) { clearInterval(capTimer); capTimer = null; }
        if (capFading) { clearTimeout(capFading); capFading = null; }
        el.caption.classList.remove('fade');
    }
    function capWatch() {
        if (capFading) return;
        const w = G().walker ? G().walker() : null;
        const onTheWay = screen === 'walk' && !!w && (w.state === 'walking' || w.state === 'turning');
        const saying = NMM.Voice && NMM.Voice.busy && NMM.Voice.busy();
        // (at a stop, off the walk, or while a line is still being said: the hold starts again from now)
        if (!onTheWay || saying) { capUntil = Math.max(capUntil, Date.now() + CAP_HOLD); return; }
        if (Date.now() < capUntil) return;
        el.caption.classList.add('fade');
        capFading = setTimeout(() => { capFading = null; caption(''); }, CAP_FADE);
    }
    /**
     * The caption: what is said, as it is said. A character's own recorded words are a paragraph of their own, with
     * their name, and the narration round them is another (a character's words and the narration are never in the
     * same paragraph). Animals' lines are narration (js/voice.js speaker is never an animal), so they stay one paragraph.
     */
    function caption(text) {
        stopCapWatch();
        el.caption.textContent = '';
        el.caption.classList.toggle('show', !!text);
        if (!text) return;
        capUntil = Date.now() + capSayMs(text) + CAP_HOLD;
        capTimer = setInterval(capWatch, 250);
        let parts = null;
        try { parts = NMM.Voice.parts(String(text)); } catch (e) { parts = null; }
        if (!parts) { node('p', 'nmm-cap-tell', el.caption, String(text)); return; }
        const who = G().speakerName ? G().speakerName() : '';
        let p = null, kind = null;
        for (const part of parts) {
            const k = part.src ? 'voice' : 'tell';
            if (k !== kind) {
                p = node('p', 'nmm-cap-' + k, el.caption);
                if (k === 'voice' && who) node('span', 'nmm-cap-who', p, cap(who) + ': ');
                p = k === 'voice' ? node('span', 'nmm-cap-words', p) : p;
                kind = k;
            }
            p.textContent += (p.textContent ? ' ' : '') + part.text;
        }
    }

    /** The bag: the things you carry ([{ id, name, short, art, info, count }]), pictures only, with a number on a
     *  thing you have more than one of; hidden while empty. pop: a thing that is new, or that you now have more of,
     *  arrives with a little pop (as the flying picture lands). */
    let bagHad = {};
    function bag(items, pop) {
        const was = bagHad;
        bagHad = {};
        for (const x of items) bagHad[x.id] = Math.max(1, x.count | 0);
        el.bag.textContent = '';
        el.bag.hidden = !items.length;
        for (const x of items) {
            const b = node('div', 'nmm-bag-item' + (pop && (was[x.id] | 0) < bagHad[x.id] ? ' nmm-bag-new' : '') + (x.info ? ' nmm-bag-info' : ''), el.bag);
            b.title = (x.count | 0) > 1 ? ER().numberWord(x.count) + ' ' + (x.plural || x.name) : x.name;
            itemPic(b, x, 'nmm-bag-pic');
            countBadge(b, x);
        }
    }
    /**
     * Things changing hands: their pictures fly from the middle of the view into the bag ('get'), or out of the bag
     * to the middle and away ('give'). at ({ x, y }, CSS pixels: someone's hands, js/render/world.js screenOf): a give
     * flies on into their hands, a get comes out of them (the hand-over). Calm motion: no flight (the bag
     * still changes). How long a flight takes: FLY_MS.
     */
    function itemFly(kind, arts, delay, at) {
        if (!arts || !arts.length || S().calm()) return;
        const W = window.innerWidth || 1280, H = window.innerHeight || 720;
        const r = !el.bag.hidden && el.bag.getBoundingClientRect ? el.bag.getBoundingClientRect() : null;
        const bx = r && r.width ? r.right - 34 : W - 70, by = r && r.height ? r.top + r.height / 2 : 60;
        arts.forEach((art, i) => {
            if (!hasArt(art)) return;
            const tf = (x, y, k) => 'translate(' + Math.round(x) + 'px, ' + Math.round(y) + 'px) translate(-50%, -50%) scale(' + k + ')';
            if (kind === 'used') {
                // A key used on a gate (the 3D key goes into the lock, js/render/world.js unlockGate): its picture only
                // comes out of the bag shown used, greyed with a tick, and fades; it never flies into the lock, where a
                // second key made no sense (just one key goes in; the bag's picture only shows it used).
                const box = node('div', 'nmm-fly nmm-fly-used', el.hud);
                const pic = node('img', '', box);
                pic.alt = '';
                pic.src = artUrl(art);
                node('span', 'nmm-used-tick', box, '✓');
                node('span', 'nmm-used-word', box, 'Used');
                const ux = bx - i * 110, uy = by + 110;
                const gone = () => { if (box.parentNode) box.parentNode.removeChild(box); };
                if (box.animate) {
                    const a = box.animate([{ transform: tf(bx, by, 0.45), opacity: 0 }, { transform: tf(ux, uy, 1), opacity: 1, offset: 0.25 },
                        { transform: tf(ux, uy, 1), opacity: 1, offset: 0.8 }, { transform: tf(ux, uy, 0.9), opacity: 0 }],
                    { duration: USED_MS, delay: (delay || 0) + i * 140, easing: 'ease-in-out', fill: 'both' });
                    a.onfinish = gone;
                    a.oncancel = gone;
                }
                setTimeout(gone, (delay || 0) + i * 140 + USED_MS + 300);
                return;
            }
            const img = node('img', 'nmm-fly', el.hud);
            img.alt = '';
            img.src = artUrl(art);
            const cx = W / 2 + (i - (arts.length - 1) / 2) * 130, cy = H * 0.42;
            const mid = tf(cx, cy, 1.4), corner = tf(bx, by, 0.45);
            const hx = at ? at.x + (i - (arts.length - 1) / 2) * 40 : 0, hand = at ? tf(hx, at.y, 0.5) : null;
            const frames = kind === 'get'
                ? (hand ? [{ transform: tf(hx, at.y, 0.3), opacity: 0 }, { transform: hand, opacity: 1, offset: 0.14 }, { transform: mid, opacity: 1, offset: 0.42 }, { transform: mid, opacity: 1, offset: 0.6 }, { transform: corner, opacity: 0.9 }]
                    : [{ transform: tf(cx, cy, 0.6), opacity: 0 }, { transform: mid, opacity: 1, offset: 0.3 }, { transform: mid, opacity: 1, offset: 0.55 }, { transform: corner, opacity: 0.9 }])
                : hand ? [{ transform: corner, opacity: 0 }, { transform: mid, opacity: 1, offset: 0.35 }, { transform: mid, opacity: 1, offset: 0.55 }, { transform: hand, opacity: 1, offset: 0.88 }, { transform: tf(hx, at.y, 0.35), opacity: 0 }]
                    : [{ transform: corner, opacity: 0 }, { transform: mid, opacity: 1, offset: 0.45 }, { transform: mid, opacity: 1, offset: 0.75 }, { transform: tf(cx, cy - 30, 0.9), opacity: 0 }];
            const gone = () => { if (img.parentNode) img.parentNode.removeChild(img); };
            if (img.animate) {
                const a = img.animate(frames, { duration: FLY_MS, delay: (delay || 0) + i * 140, easing: 'ease-in-out', fill: 'both' });
                a.onfinish = gone;
                a.oncancel = gone;
            }
            setTimeout(gone, (delay || 0) + i * 140 + FLY_MS + 300);
        });
    }
    const FLY_MS = 1300, USED_MS = 2600;
    /** Through a door into the maze next to it: the view fades out, `then` runs, and it fades back in. */
    function passage(then, o) {
        // (o.light: through a way out into the light, a warm white, not black: the way-out reveal)
        el.fade.classList.toggle('light', !!(o && o.light));
        // (o.light 'portal': into the ancient portal's own cool light: js/render/world.js wayLight)
        el.fade.classList.toggle('portal', !!(o && o.light === 'portal'));
        el.fade.classList.add('show');
        NMM.Input.setEnabled(false);
        setTimeout(() => {
            try { then(); } finally {
                // (unless what came next is being read aloud, a maze's briefing: that reading holds the scan until it
                // has been said, js/main.js readHolding; switching the scan on here let Auto Scan cut it off)
                if (!G().reading()) NMM.Input.setEnabled(true);
                setTimeout(() => el.fade.classList.remove('show'), 60);
            }
        }, S().calm() ? 650 : 420);
    }
    /**
     * Which way the view is looking down at a fork ('left' | 'straight' | 'right', or null): a label on screen with
     * the button's own arrow and word, and a "Looking" tag on that button, so Left and Straight on the buttons always
     * mean what the view shows (so left and straight are never confusing).
     */
    const LOOK_WORD = { left: 'Left', straight: 'Straight', right: 'Right' };
    function looking(turn) {
        const on = !!LOOK_WORD[turn];
        el.looking.classList.toggle('show', on);
        el.looking.textContent = '';
        if (on) {
            const arrow = node('span', 'nmm-looking-arrow nmm-looking-' + turn, el.looking);
            icon(arrow, ARROWS[turn]);
            node('span', 'nmm-looking-text', el.looking, 'Looking: ' + LOOK_WORD[turn]);
        }
        el.looking.dataset.turn = on ? turn : '';
        for (const [t, b] of [['left', el.cLeft], ['straight', el.cStraight], ['right', el.cRight]]) b.classList.toggle('nmm-viewing', t === turn);
    }

    /** The bar shows exactly what is scanned: the ways at a fork, Turn Around at a fork or dead end, Go On (when it
     *  is open) and Turn Around at the way out, Go Back and Turn Around at the way in; Pause all the way. */
    function setWalkButtons() {
        el.cContinue.hidden = !listening;
        const all = [el.cLeft, el.cStraight, el.cRight, el.cBack, el.cGoOn, el.cGoBack, el.cExplore, el.cGoIn, el.cWalkOn, el.cTake, el.wall.left, el.wall.front, el.wall.right, el.cLeave, el.cPause];
        if (listening) {
            for (const b of all) b.hidden = true;
            el.bar.classList.add('show');
            return;
        }
        // Turned to look into a room at something in it: Take (what it takes), Pause.
        if (G().atFind()) {
            for (const b of all) b.hidden = true;
            el.cTake.hidden = false;
            setText(el.cTake, G().findLabel());
            el.cPause.hidden = false;
            el.bar.classList.add('show');
            return;
        }
        // A walk-in room's doorway (Go In, Walk On), or inside it (its walls, Leave; nothing while you walk in or out)
        const inside = G().inside(), doorway = !inside && G().atDoorway();
        if (inside || doorway) {
            for (const b of all) b.hidden = true;
            el.cGoIn.hidden = el.cWalkOn.hidden = !doorway;
            const ready = inside && G().roomReady(), guide = G().roomGuide();
            for (const w of ready ? G().roomWalls() : []) {
                const b = el.wall[w.side];
                b.hidden = false;
                setText(b, wallLabel(w.name));
                b.classList.toggle('nmm-wanted', guide === w.side);
            }
            el.cLeave.hidden = !ready;
            el.cPause.hidden = false;
            el.bar.classList.add('show');
            return;
        }
        for (const b of [el.cGoIn, el.cWalkOn, el.cTake, el.wall.left, el.wall.front, el.wall.right, el.cLeave]) b.hidden = true;
        const door = G().canGoBack(), at = G().atStop() && !door, out = G().atWayOut(), on = G().walkOn();
        const opts = at ? G().options() : [];
        const has = t => opts.some(e => e.turn === t);
        el.cLeft.hidden = !has('left');
        el.cStraight.hidden = !has('straight');
        el.cRight.hidden = !has('right');
        el.cBack.hidden = !has('back');
        el.cGoOn.hidden = !out || !G().wayOutOpen();
        el.cGoBack.hidden = !door;
        el.cExplore.hidden = !out && !door;
        el.cPause.hidden = !on;
        el.bar.classList.toggle('show', on);
    }

    /**
     * Auto Scan, at a stop where someone talks or something happens (o.listen): only Continue shows while the line is
     * said, with the scan held still and nothing highlighted (js/main.js listen: readHolding, so a press shows "Press
     * again to skip" and a second skips on to the choices); once it has all been said, Continue is highlighted, and
     * Continue brings the stop's own choices. (Otherwise Auto Scan would move on to Turn Around or Pause and cut the
     * voices off: a single Continue lets the whole line be heard, and Auto Scan never interrupts speech or voices.)
     * Two switches: the stop's choices at once (nothing moves until a press, and a press is the player's own).
     */
    let listening = false;
    function stopScreen(line, o) {
        junctionKey++;
        refreshHUD();
        listening = !!(o && o.listen && line && G().autoScan());
        setWalkButtons();
        NMM.Input.refresh(true);
        if (!line) return;
        if (!listening) { NMM.Input.announce(line); return; }
        const key = junctionKey;
        G().listen(line).then(said => { if (!said && listening && key === junctionKey) continueOn(); });
    }
    /** Continue (or a reading skipped with a second press): the stop's own choices, nothing highlighted. */
    function continueOn() {
        if (!listening) return;
        listening = false;
        junctionKey++;                                  // (a new scan context: the stop's own choices)
        setWalkButtons();
        NMM.Input.refresh(true);
    }
    /** A junction stop: a new scan context, so it opens with nothing highlighted. */
    function junction(line) { stopScreen(line); }
    /** A dead end (or back at the start): a new scan context (Turn Around, Pause), opening with nothing
     *  highlighted; `line` is said first (the scan waits for it; o.listen: Auto Scan's Continue first). */
    function deadEnd(line, o) { stopScreen(line, o); }
    /** The way out: a new scan context (Go On, Turn Around, Pause), opening with nothing highlighted; `line` is
     *  said first (the scan waits for it; o.listen: Auto Scan's Continue first). */
    function wayOut(line, o) { stopScreen(line, o); }
    /** The way in, where it leads back into the maze before: a new scan context (Go Back, Turn Around, Pause). */
    function wayIn(line) { stopScreen(line); }
    /** On the way to the next stop: a new scan context (Pause), opening with nothing highlighted. */
    function walking(line) { stopScreen(line); }
    /** A walk-in room's doorway: a new scan context (Go In, Walk On, Pause). */
    function doorway(line) { stopScreen(line); }
    /** Turned to look into a room at something in it: a new scan context (Take, Pause). */
    function find(line) { stopScreen(line); }
    /** Inside a walk-in room: a new scan context (its walls, Leave, Pause), opening with nothing highlighted; `line` is
     *  said first (o.listen: Auto Scan's Continue first). */
    function room(line, o) { stopScreen(line, o); }
    /** A wall's button and its spoken name: what is on it ("the cook's apron" -> "Cook's Apron"). */
    function wallLabel(name) { return String(name || '').replace(/^(the|a|an) /i, '').replace(/(^|\s)(\S)/g, (m, sp, c) => sp + c.toUpperCase()); }

    /** Guided: said with the way the glowing trail goes (to the next thing to do, or the way out). */
    const TRAIL = '. The trail goes this way';
    /** Guided, inside a walk-in room: said with the wall that has what you came for (or who you came to see). */
    const WANTED = '. What you came for', WANTED_WHO = '. Who you came to see';
    function trailWord(e) { return S().follow() && e.guide ? TRAIL : ''; }
    /** Guided at a door: where the trail leads now ('back' | 'stop' | 'exit'), or null. */
    function guideKind() { const x = S().follow() && G().guideNow(); return x ? x.kind : null; }
    function walkScannables() {
        if (!G().walkOn()) return [];                  // the walk is over: any press does nothing here
        if (listening) return [{ id: 'continue', el: el.cContinue, speak: 'Continue', action: continueOn }];
        const items = [];
        if (G().inside()) {
            // (its walls, left to right, the empty ones left out, then Leave; nothing while you walk in or out)
            if (G().roomReady()) {
                const wallOf = side => G().roomWalls().find(q => q.side === side) || null;
                const nameOf = side => { const w = wallOf(side); return w ? w.name : ''; };
                G().roomWalls().forEach(w => items.push({
                    id: 'wall:' + w.side, el: el.wall[w.side],
                    speak: () => wallLabel(nameOf(w.side)) + (G().roomGuide() === w.side ? ((wallOf(w.side) || {}).who ? WANTED_WHO : WANTED) : ''),
                    action: () => G().useWall(w.side)
                }));
                items.push({ id: 'wall:leave', el: el.cLeave, speak: 'Leave', action: () => G().leaveRoom() });
            }
        } else if (G().atFind()) {
            items.push({ id: 'find:take', el: el.cTake, speak: () => G().findSay(), action: () => G().takeFind() });
        } else if (G().atDoorway()) {
            items.push({ id: 'door:in', el: el.cGoIn, speak: () => 'Go In' + (G().doorGuided() ? TRAIL : ''), action: () => G().goIn() },
                { id: 'door:on', el: el.cWalkOn, speak: 'Walk On', action: () => G().walkOnFromDoor() });
        } else if (G().canGoBack()) {
            items.push({ id: 'door:back', el: el.cGoBack, speak: () => 'Go Back' + (guideKind() === 'back' ? TRAIL : ''), action: () => G().goBack() },
                { id: 'door:explore', el: el.cExplore, speak: () => 'Turn Around' + (guideKind() && guideKind() !== 'back' ? TRAIL : ''), action: () => G().choose('back') });
        } else if (G().atStop()) {
            const btn = { left: el.cLeft, straight: el.cStraight, right: el.cRight, back: el.cBack };
            G().options().forEach(e => items.push({
                id: 'turn:' + e.turn,
                el: btn[e.turn],
                speak: () => NMM.Describe.TURN_WORD[e.turn] + trailWord(e),
                action: () => G().choose(e.turn)
            }));
        } else if (G().atWayOut()) {
            if (G().wayOutOpen()) items.push({ id: 'exit:go', el: el.cGoOn, speak: () => 'Go On' + (guideKind() === 'exit' ? TRAIL : ''), action: () => G().goOn() });
            items.push({ id: 'exit:explore', el: el.cExplore, speak: () => 'Turn Around' + (guideKind() && guideKind() !== 'exit' ? TRAIL : ''), action: () => G().choose('back') });
        }
        items.push({ id: 'pause', el: el.cPause, speak: 'Pause', action: () => G().pause() });
        return items;
    }

    // --- study ----------------------------------------------------------------------------------------

    function studyText(sub, cap) {
        if (sub != null) el.studySub.textContent = sub;
        if (cap != null) el.studyCaption.textContent = cap;
    }
    function drawStudy(o) { if (G().level()) NMM.Overhead.draw(el.studyMap, G().level(), G().theme(), Object.assign({ contrast: S().contrast(), sibling: G().sibling() }, o || {})); }
    function drawPeek(o) { if (G().level()) NMM.Overhead.draw(el.peekMap, G().level(), G().theme(), Object.assign({ contrast: S().contrast() }, o || {})); }
    function peekText(t) {
        el.peekCaption.textContent = t;
        const ps = G().peekState();
        el.kWay.hidden = !S().follow();            // (Explore's map draws no way)
        setText(el.kWay, ps.way ? 'Hide the Way' : 'Show the Way');
        setText(el.kZoom, ps.close ? 'Whole Map' : 'Close Up');
    }

    // --- briefing ----------------------------------------------------------------------------------------

    let briefPage = null;
    /** Before a maze: { theme, area, scene, title, say, problem (Guided only: what is going on here), goal (where you
     *  are going), mode (Guided or Explore, in a line), going (an attempt is part way) }. */
    function brief(page) {
        briefPage = page;
        const tid = page.theme;
        const sceneId = page.scene ? tid + '/scene-' + page.scene : null;
        el.brief.classList.toggle('nmm-story-scene', !!(sceneId && hasTex(sceneId)));
        el.briefBg.style.backgroundImage = sceneId && hasTex(sceneId) ? texUrl(sceneId) : texUrl(tid + '/key');
        // (the adventure's world map with this place ringed, never the maze itself)
        el.briefTitle.textContent = page.title;
        el.briefText.textContent = page.say + (page.problem ? ' ' + page.problem : '');
        el.briefGoal.textContent = page.goal || '';
        el.briefInfo.textContent = page.mode || '';
        el.briefInfo.hidden = !page.mode;
        setText(el.bGo, page.going ? 'Carry On' : 'Start Exploring');
        setText(el.sReady, page.going ? 'Carry On' : 'Start Exploring');
        el.bOver.hidden = !page.going;
        el.bMap.hidden = !S().follow();            // (Explore finds the way by itself: its map is where you have been)
        show('brief');
        drawBrief();
    }
    function drawBrief() {
        if (!briefPage || screen !== 'brief') return;
        const tid = briefPage.theme, c = NMM.Campaigns[tid], st = ER().status(tid), reached = st.reached;
        const done = areaId => c.levels.every((L, i) => L.area !== areaId || i < reached);
        const at = c.levels[st.at] && c.levels[st.at].area === briefPage.area ? st.at : null;
        NMM.WorldMap.draw(el.briefMap, tid, { current: briefPage.area, done: done, contrast: S().contrast(),
            follow: S().follow(), at: at, from: st.from, explored: n => ER().explored(tid, n) });
    }
    function briefScannables() {
        const p = briefPage || {};
        const items = [{ id: 'brief:go', el: el.bGo, speak: p.going ? 'Carry On, from where you were' : 'Start Exploring', action: () => G().explore() }];
        if (p.going) items.push({ id: 'brief:over', el: el.bOver, speak: 'Start Over, from the start of this maze',
            action: () => confirm({
                title: 'Start this maze over?', text: G().restartSays(), keep: 'Keep Playing', go: 'Start Over',
                onKeep: () => { show('brief', 'Carry On, or Start Over?'); drawBrief(); }, onGo: () => G().startOver()
            }) });
        if (S().follow()) items.push({ id: 'brief:map', el: el.bMap, speak: 'Preview the Map', action: () => G().preview() });
        items.push(
            { id: 'brief:hear', el: el.bHear, speak: 'Hear It Again', action: () => G().backToBrief() },
            { id: 'brief:back', el: el.bBack, speak: 'Back', action: () => G().briefBack() }
        );
        return items;
    }

    // --- pause and items -------------------------------------------------------------------------------

    function renderPause() {
        el.zItems.hidden = !G().errand();
        // (no gap in the grid: Peek Map takes the whole row when Items is not there)
        el.zPeek.classList.toggle('nmm-span2', el.zItems.hidden);
    }
    /**
     * "In your bag" / "You have three" / "You know it" / "Given away"; Guided: "Lying about here", "The cook has it, in
     * the Ship's Hold"; Explore lists only what you have now.
     */
    function renderItems() {
        const list = G().items(), guided = S().follow();
        const carried = list.filter(x => x.status === 'bag').length;
        el.itemsSub.textContent = (carried ? 'You have ' + U.plural(carried, 'thing') + '.' : 'Your bag is empty.') +
            (guided ? (list.length ? ' Everything on this adventure, and where to get it:' : ' There is nothing to find in this maze.')
                : !list.length ? ' Explore, and talk to people!' : '');
        el.itemsList.textContent = '';
        el.itemBtns = list.map(it => {
            const b = button('nmm-item nmm-item-' + it.status + (it.info ? ' nmm-item-info' : ''), el.itemsList, null, it.status === 'bag' ? 'green' : 'set');
            const pic = node('span', 'nmm-item-picbox', b);
            itemPic(pic, it, 'nmm-item-pic');
            countBadge(pic, it);
            const t = node('span', 'nmm-item-text', b);
            node('span', 'nmm-item-name', t, cap(it.name));
            node('span', 'nmm-item-where', t, it.where);
            if (it.use) node('span', 'nmm-item-use', t, it.use);
            return b;
        });
    }
    const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
    function itemLine(it) { return cap(it.name) + '. ' + it.where + '.' + (it.use ? ' ' + it.use : ''); }
    function itemsScannables() {
        const list = G().items();
        return list.map((it, i) => ({ id: 'item:' + it.id, el: el.itemBtns[i], speak: itemLine(it), action: () => NMM.Input.announce(itemLine(it)) }))
            .concat([{ id: 'items:back', el: el.iBack, speak: 'Back', action: () => show('pause', 'Paused.') }]);
    }

    // --- how to play ------------------------------------------------------------------------------------

    function autoOn() { try { return !!window.NarbeScanManager.getSettings().autoScan; } catch (e) { return false; } }
    /**
     * How to Play, a slide at a time (the game is simple: go around, explore, find things and use them to get through
     * mazes). *Words* are the game's own button names, shown bold; [Key] is a key on the keyboard. Each slide's
     * picture is a demo in HOWTO.
     */
    function slides() {
        return [
            { name: 'Explore the Mazes', demo: 'tiles', lines: [
                'Find things and use them to get through the mazes. There are no points and nothing is timed.',
                'Choose *Play*, then an adventure. Each time you open an adventure, choose how to play: *Guided* has hints and a glowing trail, and *Explore* has none.',
                'Every adventure is kept where you left it: choose *Carry On* to go back.'] },
            { name: 'Choose Your Way', demo: 'fork', lines: [
                'You walk by yourself and stop at every fork. Choose *Left*, *Straight* or *Right*, or *Turn Around* to go back.',
                'While you choose, the view looks down each way. Listen for each fork\'s sound as you come near.',
                'A dead end has a funny character in it.'] },
            { name: 'Find Things', demo: 'room', lines: [
                'Things lie about down side ways. When the walk turns to look into a room, choose *Take* to pick up what is there.',
                'Some rooms you can walk into: choose *Go In*. Some characters give you things, and some tell you what you need.',
                'What you carry shows in your bag, at the top.'] },
            { name: 'The Way Out', demo: 'gate', lines: [
                'Some ways out are shut, or someone is in the way, until you bring what they need.',
                'A thing you find might be needed mazes later. Left something behind? Go back out the way you came in.',
                'At the way out, choose *Go On*, or *Turn Around* to keep exploring.'] },
            { name: 'Map and Switches', demo: 'map', lines: [
                'Choose *Pause* while you walk. *Peek Map* shows where you are: in *Explore* it fills in as you walk, and in *Guided* it shows the whole maze. *Items* shows what you carry.',
                autoOn() ? 'The highlight moves by itself. [Enter] chooses.' : 'Tap [Space] to move the highlight, and hold [Space] to go back. [Enter] chooses.'] }
        ];
    }
    /**
     * The slides' pictures. A demo is a row of frames in one picture (assets/howto/<id>.webp, tools/howto-strips.py)
     * shown a frame at a time, with pretend buttons over it highlighted in step, as the game's own are, and what you
     * carry popping into a little bag. Each step: { f: frame, ms, bar, focus, looking, bag }. Calm motion: `still` alone.
     */
    const WALKING = [['pause', 'Pause', 'slate', null, true]];
    const FORK = [['left', 'Left', 'blue', ARROWS.left], ['straight', 'Straight', 'blue', ARROWS.straight], ['right', 'Right', 'blue', ARROWS.right],
        ['back', 'Turn Around', 'blue', ARROWS.back], ['pause', 'Pause', 'slate', null, true]];
    const TAKE = [['take', 'Take Camera', 'green', null], ['pause', 'Pause', 'slate', null, true]];
    const OUT = [['go', 'Go On', 'green', ARROWS.out], ['back', 'Turn Around', 'blue', ARROWS.back], ['pause', 'Pause', 'slate', null, true]];
    const run = (a, b, ms, st) => { const o = []; for (let f = a; f <= b; f++) o.push(Object.assign({ f: f, ms: ms }, st)); return o; };
    const HOWTO = {
        // choosing an adventure: the highlight going round the three
        tiles: { steps: THEMES.map(tid => ({ ms: 1400, focus: tid })), still: {} },
        // the first fork of the space station: each way highlighted in turn, and the view looking down it
        fork: { frames: 21, steps: [].concat(run(0, 6, 240, { bar: FORK, focus: 'left', looking: true }), run(7, 13, 240, { bar: FORK, focus: 'straight', looking: true }),
            run(14, 20, 240, { bar: FORK, focus: 'right', looking: true })), still: { f: 10, bar: FORK, focus: 'straight', looking: true } },
        // walking up to a room, turning to look in at the camera, Take, and it is in the bag
        room: { frames: 14, steps: run(0, 11, 210, { bar: WALKING }).concat([{ f: 12, ms: 900, bar: TAKE }, { f: 12, ms: 1500, bar: TAKE, focus: 'take' },
            { f: 13, ms: 2400, bar: WALKING, bag: 'space/item-camera', pop: true }]), still: { f: 12, bar: TAKE, focus: 'take' } },
        // the stable key from the bag turns in the gate's lock, the gates swing open, and Go On
        gate: { frames: 16, steps: run(0, 2, 280, { bar: WALKING, bag: 'castle/item-stablekey' }).concat(run(3, 12, 260, { bar: WALKING }),
            [{ f: 13, ms: 500, bar: OUT }, { f: 14, ms: 400, bar: OUT, focus: 'go' }, { f: 15, ms: 2000, bar: OUT, focus: 'go' }]), still: { f: 15, bar: OUT, focus: 'go' } },
        // Explore's map filling in, a cell at a time, as you walk to the way out
        map: { frames: 28, steps: run(0, 26, 170, {}).concat([{ f: 27, ms: 2200 }]), still: { f: 27 } }
    };
    let slideAt = 0, demoTimer = 0, demoToken = 0;
    const bold = l => l.replace(/\*([^*]+)\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]/g, '<kbd class="nmm-key">$1</kbd>');
    const plain = l => l.replace(/\*/g, '').replace(/\[([^\]]+)\]/g, '$1');
    /** Open How to Play at its first slide (from the main menu or Pause), and read it. */
    function openHelp(from) { helpFrom = from; slideAt = 0; show('help'); readSlide(); }
    function goSlide(n) {
        NMM.Voice.cancel();
        slideAt = Math.max(0, Math.min(slides().length - 1, n));
        renderHelp();
        fit();                              // (a slide's words, and Previous, change its height)
        NMM.Input.refresh(true);
        readSlide();
    }
    /** The slide, read aloud with the scan held still, as a story page is (js/main.js readHolding). */
    function readSlide() { const s = slides()[slideAt]; G().readAloud(s.name + '. ' + s.lines.map(plain).join(' ')); }
    /** Show the slide (keepDemo: only its words changed, as when Auto Scan is turned on or off). */
    function renderHelp(keepDemo) {
        const all = slides(), s = all[slideAt], last = slideAt === all.length - 1;
        el.helpName.textContent = s.name;
        el.helpBody.innerHTML = s.lines.map(l => '<p>' + bold(l) + '</p>').join('');
        el.helpDots.forEach((d, i) => d.classList.toggle('on', i === slideAt));
        el.helpStep.textContent = (slideAt + 1) + ' of ' + all.length;
        el.helpNext.hidden = last;
        el.helpDone.hidden = !last;
        el.helpPrev.hidden = slideAt === 0;
        el.helpBack.hidden = last;          // (Done goes back from the last slide)
        if (!keepDemo) playDemo(s.demo);
    }
    function playDemo(id) {
        clearTimeout(demoTimer);
        const token = ++demoToken, D = HOWTO[id];
        el.helpPic.classList.toggle('nmm-howto-tiles-on', id === 'tiles');
        el.helpPic.style.backgroundImage = D.frames ? 'url("assets/howto/' + id + '.webp")' : 'none';
        el.helpPic.style.backgroundSize = D.frames ? (D.frames * 100) + '% 100%' : '';
        demoShow({}, D);
        if (S().calm()) { demoShow(D.still, D); return; }
        let i = 0;
        (function tick() {
            if (token !== demoToken || screen !== 'help') return;
            const st = D.steps[i];
            i = (i + 1) % D.steps.length;
            demoShow(st, D);
            demoTimer = setTimeout(tick, st.ms);
        })();
    }
    function demoShow(st, D) {
        if (D.frames && st.f != null) el.helpPic.style.backgroundPosition = (st.f / (D.frames - 1) * 100) + '% 0';
        const bar = st.bar || [], key = bar.map(b => b[1]).join('|');
        if (el.helpBar.dataset.key !== key) {
            el.helpBar.dataset.key = key;
            el.helpBar.textContent = '';
            for (const [id, label, color, path, small] of bar) {
                const b = button('nmm-choice' + (small ? ' nmm-choice-small' : ''), el.helpBar, label, color);
                b.tabIndex = -1;
                b.dataset.demo = id;
                if (path) icon(b, path);
            }
        }
        for (const b of el.helpBar.children) {
            b.classList.toggle('nmm-demo-focus', b.dataset.demo === st.focus);
            b.classList.toggle('nmm-viewing', b.dataset.demo === st.focus && !!st.looking);
        }
        el.helpTiles.forEach(t => t.classList.toggle('nmm-demo-focus', t.dataset.theme === st.focus));
        const art = st.bag && hasArt(st.bag) ? st.bag : '';
        if ((el.helpBag.dataset.art || '') !== art) {
            el.helpBag.dataset.art = art;
            el.helpBag.textContent = '';
            if (art) { const i = node('img', 'nmm-bag-pic' + (st.pop ? ' nmm-howto-pop' : ''), el.helpBag); i.alt = ''; i.src = artUrl(art); }
            el.helpBag.classList.toggle('show', !!art);
        }
    }
    function skipHint(on) { if (el.skip) el.skip.classList.toggle('show', !!on); }

    // --- settings --------------------------------------------------------------------------------------

    function vm() { return window.NarbeVoiceManager; }
    function sm() { return window.NarbeScanManager; }
    function onOff(v) { return v ? 'On' : 'Off'; }
    function ttsOn() { try { return !!vm().getSettings().ttsEnabled; } catch (e) { return false; } }
    function voiceName() { try { return vm().getVoiceDisplayName(vm().getCurrentVoice()); } catch (e) { return 'Default'; } }
    function speedLabel() { try { return (sm().getScanInterval() / 1000) + ' s'; } catch (e) { return '2 s'; } }
    function graphicsLabel() { try { const q = NMM.World.quality(); return q ? q.label().replace(/^Graphics quality:\s*/, '') : 'High'; } catch (e) { return 'High'; } }

    let settingsCache = [];
    function settingsItems() {
        const s = S();
        const items = [
            { id: 'tts', label: 'Text to Speech', value: () => onOff(ttsOn()), action: () => { try { vm().toggleTTS(); } catch (e) { /* none */ } },
                after: () => ttsOn() ? 'Text to speech on. Everything is read aloud.' : '' },
            { id: 'voice', label: 'Voice', value: voiceName, action: () => { try { vm().cycleVoice(); } catch (e) { /* none */ } },
                after: () => 'Voice, ' + voiceName() + '. This is the voice you will hear.' },
            { id: 'walk', label: 'Walk Speed', value: () => s.walkName(), action: () => { s.cycle('walkIndex', s.WALKS.length); G().applyWalkSpeed(); },
                after: () => 'Walk speed, ' + s.walkName() + '. How fast you walk.' },
            { id: 'look', label: 'Look', value: () => s.contrast() ? 'Simple High Contrast' : 'Regular',
                action: () => { s.set('look', s.contrast() ? 'regular' : 'contrast'); applyLook(); G().applyLook(); },
                after: () => s.contrast() ? 'Look, simple high contrast. White on black with bright outlines.' : 'Look, regular.' },
            { id: 'motion', label: 'Motion', value: () => s.motionName(), action: () => { s.cycleMotion(); G().applyLook(); },
                after: () => s.calm() ? 'Motion, calm. No bobbing, no glancing, gentler movement.' : 'Motion, full.' },
            { id: 'hlcolor', label: 'Highlight Color', value: () => s.highlightColorName(), swatch: () => s.highlightColor(),
                action: () => { s.cycle('highlightColorIndex', s.HIGHLIGHT_COLORS.length); applyLook(); }, after: () => 'Highlight color, ' + s.highlightColorName() + '.' },
            { id: 'hlstyle', label: 'Highlight Style', value: () => s.get('highlightStyle') === 'full' ? 'Block' : 'Bold Band',
                action: () => s.set('highlightStyle', s.get('highlightStyle') === 'full' ? 'outline' : 'full'),
                after: () => s.get('highlightStyle') === 'full' ? 'Highlight style, block. The whole button fills with colour.' : 'Highlight style, bold band. A thick band goes around the button.' },
            { id: 'auto', label: 'Auto Scan', value: () => autoOn() ? 'On — One Switch' : 'Off — Two Switches',
                action: () => { try { sm().toggleAutoScan(); } catch (e) { /* none */ } },
                after: () => autoOn() ? 'Auto scan on. One switch. The highlight moves by itself and Enter chooses.' : 'Auto scan off. Two switches. Space moves the highlight and Enter chooses.' },
            { id: 'speed', label: 'Scan Speed', value: speedLabel, action: () => { try { sm().cycleScanSpeed(); } catch (e) { /* none */ } }, after: () => 'Scan speed, ' + speedLabel() + '.' },
            { id: 'sound', label: 'Sound Effects', value: () => onOff(s.get('sound')), action: () => { s.toggle('sound'); NMM.Sound.sample(); },
                after: () => s.get('sound') ? 'Sound effects on.' : 'Sound effects off.' },
            { id: 'volume', label: 'Volume', value: () => s.volumeName(), action: () => { s.cycle('volumeIndex', s.VOLUMES.length); NMM.Sound.sample(); }, after: () => 'Volume, ' + s.volumeName() + '.' },
            { id: 'music', label: 'Music', value: () => s.musicName(), action: () => { s.cycle('musicIndex', s.LEVELS.length); NMM.Audio.refreshVolumes(); G().applyMusic(); },
                after: () => (s.musicVolume() > 0 ? 'Music, ' + s.musicName() + '. It plays on the menus and story pages. Mazes stay quiet so you can hear the way.' : 'Music off.') }
        ];
        if (NMM.World.quality()) items.push({ id: 'graphics', label: 'Graphics', value: graphicsLabel, action: () => { try { NMM.World.quality().cycle(); } catch (e) { /* none */ } }, after: () => 'Graphics, ' + graphicsLabel() + '.' });
        items.push(
            { id: 'reset', label: 'Reset Progress', danger: true,
                value: () => (NMM.Progress.empty() ? 'Nothing saved' : U.plural(NMM.Progress.played(), 'maze') + ' played'),
                action: () => confirm({
                    title: 'Erase all progress?', text: 'This erases every adventure, and every maze you have finished.',
                    keep: 'Keep Progress', go: 'Erase Progress',
                    onKeep: () => show('settings', 'Settings.'),
                    onGo: () => {
                        NMM.Progress.clear();
                        // (the adventures' journeys go too; a campaign maze open now has gone with its journey)
                        if (G().resetJourneys()) show('menu', 'Progress erased. Main menu.');
                        else show('settings', 'Progress erased.');
                    }
                }) },
            { id: 'back', label: '← Back', value: () => '', nav: true, action: () => show(settingsFrom, settingsFrom === 'pause' ? 'Paused.' : 'Main menu.') }
        );
        return items;
    }

    function renderSettings() {
        settingsCache = settingsItems();
        el.settingsList.innerHTML = '';
        settingsCache.forEach(function (item) {
            const b = button('nmm-row' + (item.nav ? ' nmm-row-nav' : '') + (item.danger ? ' nmm-row-danger' : ''), el.settingsList, null, item.nav ? 'slate' : 'set');
            b.dataset.setting = item.id;
            node('span', 'nmm-row-label', b, item.label);
            const v = node('span', 'nmm-row-value', b);
            const sw = item.swatch && item.swatch();
            if (sw) { const dot = node('span', 'nmm-swatch', v); dot.style.background = sw; }
            node('span', '', v, item.value());
        });
    }

    function settingsScannables() {
        return settingsCache.map(function (item) {
            return {
                id: 'set:' + item.id,
                el: el.settingsList.querySelector('[data-setting="' + item.id + '"]'),
                speak: function () { const v = item.value(); return v ? item.label + ', ' + v : 'Back'; },
                action: function () {
                    item.action();
                    if (item.nav || screen !== 'settings') return;
                    renderSettings();
                    NMM.Input.refresh(false);
                    const fresh = settingsCache.find(x => x.id === item.id);
                    const line = fresh && fresh.after && fresh.after();
                    if (line) NMM.Input.announce(line);
                }
            };
        });
    }

    // --- the confirmation box ------------------------------------------------------------------------

    /**
     * Asks before what can't be undone: Restart Maze, Start Over (the journey's and the briefing's) and Reset Progress
     * (so a maze is never reset by accident). Start Over and Reset Progress used to ask you to choose them twice,
     * which a double press could do. The box says what will be undone; Keep Playing comes first and nothing is highlighted as it opens (parked
     * when Parking is on), so a stray press never does it. o: { title, text, keep, go, onKeep, onGo }.
     */
    function confirm(o) {
        confirmBox = o;
        show('confirm', o.title + ' ' + o.text);
    }
    function renderConfirm() {
        const o = confirmBox || {};
        el.confirmTitle.textContent = o.title || '';
        el.confirmText.textContent = o.text || '';
        setText(el.cfKeep, o.keep || 'Keep Playing');
        setText(el.cfGo, o.go || '');
    }
    function confirmScannables() {
        const o = confirmBox || {};
        const done = f => () => { confirmBox = null; if (f) f(); };
        return [
            { id: 'confirm:keep', el: el.cfKeep, speak: o.keep || 'Keep Playing', action: done(o.onKeep) },
            { id: 'confirm:go', el: el.cfGo, speak: o.go || '', action: done(o.onGo) }
        ];
    }

    // --- what each screen scans ---------------------------------------------------------------------

    function scannables() {
        switch (screen) {
            case 'menu': return [
                { id: 'menu:play', el: el.mPlay, speak: 'Play', action: () => show('adventures', 'Choose an adventure.') },
                { id: 'menu:help', el: el.mHelp, speak: 'How to Play', action: () => openHelp('menu') },
                { id: 'menu:settings', el: el.mSettings, speak: 'Settings', action: () => { settingsFrom = 'menu'; show('settings', 'Settings.'); } },
                { id: 'menu:exit', el: el.mExit, speak: 'Exit Game', action: () => G().exit() }
            ];
            case 'adventures': return el.adventuresTiles.map(b => ({ id: 'adv:' + b.dataset.theme, el: b, speak: () => tileSpeak(b.dataset.theme), action: () => chooseMode(b.dataset.theme) }))
                .concat([{ id: 'adv:back', el: el.adventuresBack, speak: 'Back', action: () => show('menu', 'Main menu.') }]);
            case 'mode': return modeScannables();
            case 'journey': return journeyScannables();
            case 'story': return [
                { id: 'story:continue', el: el.sContinue, speak: 'Continue', action: () => { NMM.Voice.cancel(); const f = storyNext; storyNext = null; if (f) f(); } },
                { id: 'story:hear', el: el.sHear, speak: 'Hear It Again', action: () => G().readStory(el.storyText.textContent) }
            ];
            case 'brief': return briefScannables();
            case 'study': return [
                { id: 'study:ready', el: el.sReady, speak: () => el.sReady.textContent, action: () => G().explore() },
                { id: 'study:again', el: el.sAgain, speak: 'Hear the Way', action: () => G().playTour() },
                { id: 'study:turns', el: el.sTurns, speak: 'Just the Turns', action: () => G().playRecap() },
                { id: 'study:back', el: el.sBack, speak: 'Back', action: () => G().backToBrief() }
            ];
            case 'walk': return walkScannables();
            case 'peek': return [
                { id: 'peek:back', el: el.kBack, speak: 'Back to the Maze', action: () => G().unpeek() }
            ].concat(S().follow() ? [      // (Show the Way: Guided only)
                { id: 'peek:way', el: el.kWay, speak: () => (G().peekState().way ? 'Hide the Way' : 'Show the Way'), action: () => { const line = G().toggleWay(); NMM.Input.refresh(false); NMM.Input.announce(line); } }
            ] : []).concat([
                { id: 'peek:zoom', el: el.kZoom, speak: () => (G().peekState().close ? 'Whole Map' : 'Close Up'), action: () => { const line = G().toggleZoom(); peekText(el.peekCaption.textContent); NMM.Input.refresh(false); NMM.Input.announce(line); } }
            ]);
            case 'pause': return [
                { id: 'pause:continue', el: el.zContinue, speak: 'Continue', action: () => G().resume() },
                { id: 'pause:peek', el: el.zPeek, speak: 'Peek Map', action: () => G().peek() }
            ].concat(el.zItems.hidden ? [] : [
                { id: 'pause:items', el: el.zItems, speak: 'Items. What you have, and what each thing is for', action: () => show('items', 'Items.') }
            ]).concat([
                { id: 'pause:restart', el: el.zRestart, speak: 'Restart Maze, from the way you came in',
                    action: () => confirm({ title: 'Restart this maze?', text: G().restartSays(), keep: 'Keep Playing', go: 'Restart Maze', onKeep: () => show('pause', 'Paused.'), onGo: () => G().restart() }) },
                { id: 'pause:settings', el: el.zSettings, speak: 'Settings', action: () => { settingsFrom = 'pause'; show('settings', 'Settings.'); } },
                { id: 'pause:help', el: el.zHelp, speak: 'How to Play', action: () => openHelp('pause') },
                {
                    id: 'pause:need', el: el.zNeed, quiet: true, speak: 'I need help. Choose this to call a helper.',
                    action: function () {
                        const message = 'I need help, please! I need help, please!';
                        const fallback = function () { return NMM.Voice.speak(message, { force: true }); };
                        if (window.NarbeCommunicationSpeech) window.NarbeCommunicationSpeech.help(fallback, message);
                        else fallback();
                    }
                },
                { id: 'pause:menu', el: el.zMenu, speak: 'Main Menu', action: () => G().toMenu() },
                { id: 'pause:exit', el: el.zExit, speak: 'Exit Game', action: () => G().exit() }
            ]);
            case 'items': return itemsScannables();
            case 'settings': return settingsScannables();
            case 'help': {
                // (Next first: after a slide is read, the scan starts again from the top, one press from the next slide)
                const back = () => { NMM.Voice.cancel(); show(helpFrom, helpFrom === 'pause' ? 'Paused.' : 'Main menu.'); };
                return [
                    { id: 'help:next', el: el.helpNext, speak: 'Next', action: () => goSlide(slideAt + 1) },
                    { id: 'help:done', el: el.helpDone, speak: 'Done', action: back },
                    { id: 'help:prev', el: el.helpPrev, speak: 'Previous', action: () => goSlide(slideAt - 1) },
                    { id: 'help:read', el: el.helpRead, speak: 'Hear It Again', action: readSlide },
                    { id: 'help:back', el: el.helpBack, speak: 'Back', action: back }
                ].filter(it => !it.el.hidden);
            }
            case 'confirm': return confirmScannables();
            case 'error': return [{ id: 'error:exit', el: el.errorExit, speak: 'Exit Game', action: () => G().exit() }];
            default: return [];
        }
    }

    let scanHost = null;
    /** Where the shared "Parked" badge lives, outside the choices; a new key = a fresh menu. */
    function scanContext() {
        if (!scanHost) scanHost = node('div', 'nmm-scan-status');
        const parent = screen === 'walk' ? el.hud : (screen === 'study' || screen === 'story' || screen === 'brief') ? el[screen] : el[screen] && el[screen].querySelector('.nmm-card');
        if (parent && scanHost.parentElement !== parent) parent.prepend(scanHost);
        const key = screen === 'walk' ? 'walk:' + junctionKey : screen === 'journey' ? 'journey:' + advTheme : screen;
        return { key: key, host: scanHost || el.root };
    }

    function showError(message) { el.errorText.textContent = message; show('error', 'NARBE a maze in stories can’t start. ' + message + ' Choose Exit Game.'); }

    return {
        build: build, show: show, current: current, inPlay: inPlay, scannables: scannables, scanContext: scanContext,
        refreshHUD: refreshHUD, caption: caption, looking: looking, junction: junction, deadEnd: deadEnd, wayOut: wayOut, wayIn: wayIn, walking: walking, find: find,
        doorway: doorway, room: room, wallLabel: wallLabel,
        bag: bag, itemFly: itemFly, passage: passage, skipHint: skipHint,
        studyText: studyText, drawStudy: drawStudy, drawPeek: drawPeek, peekText: peekText,
        showError: showError, applyLook: applyLook, story: story, chooseMode: chooseMode, openJourney: openJourney, drawJourney: drawJourney,
        brief: brief, drawBrief: drawBrief,
        stage: () => el.stage, studyMap: () => el.studyMap, peekMap: () => el.peekMap
    };
})();
