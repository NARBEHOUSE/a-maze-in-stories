/**
 * NARBE A Maze In Stories - this game's own settings.
 *
 * Access settings (Text to Speech, Voice, Auto Scan, Scan Speed, Graphics)
 * belong to the shared hub managers; this file never copies them. It stores
 * only what is this game's own, under its own localStorage key.
 * (Pattern from NARBE Space Explorer / Build n Ride.)
 */

window.NMM = window.NMM || {};

NMM.Settings = (function () {
    'use strict';

    const KEY = 'nmm-settings-v1';

    /** The highlight list the other NARBE games offer (colour + an ink ring outside it). */
    const HIGHLIGHT_COLORS = [
        { name: 'Gold', color: '#ffd700', ink: '#1a1008' },
        { name: 'Cyan', color: '#00e5ff', ink: '#1a1008' },
        { name: 'Lime', color: '#00ff00', ink: '#1a1008' },
        { name: 'White', color: '#ffffff', ink: '#1a1008' },
        { name: 'Pink', color: '#ff4fa8', ink: '#1a1008' },
        { name: 'Orange', color: '#ff9a1f', ink: '#1a1008' },
        { name: 'Blue', color: '#2f6bff', ink: '#ffffff' },
        { name: 'Red', color: '#e0302a', ink: '#ffffff' },
        { name: 'Violet', color: '#8a2be2', ink: '#ffffff' }
    ];

    const VOLUMES = [{ name: 'Quiet', level: 0.35 }, { name: 'Medium', level: 0.65 }, { name: 'Loud', level: 1 }];

    /** Walking pace (cells per second; a cell is about 4 m). Nothing is timed. */
    const WALKS = [{ name: 'Slow', k: 0.3 }, { name: 'Medium', k: 0.42 }, { name: 'Fast', k: 0.6 }];

    /** Core modes, on the main menu. */
    const MODES = [
        // (Explore is the harder mode: no list of things to do; only Guided lists them)
        // (Explore's map pieces together as you walk: it shows only where you have been)
        { id: 'remember', name: 'Explore', says: 'Find the way, and anything you need, by yourself. The map shows where you have been.' },
        // (was "Follow the Trail": its trail now leads to what you need, then the way out)
        { id: 'follow', name: 'Guided', says: 'A glowing trail on the floor leads you to what you need, then the way out. Good for learning.' }
    ];

    const DIFFICULTIES = [
        { id: 'easy', name: 'Easy', says: 'About 5 choices. A sound at every fork.' },
        { id: 'medium', name: 'Medium', says: 'About 9 choices, and a loop. Sounds at most forks.' },
        { id: 'hard', name: 'Hard', says: 'About 14 choices, loops and long dead ends. Fewer sounds.' }
    ];

    /** Music levels (the area tunes), as Space Explorer offers. */
    const LEVELS = [{ name: 'Off', level: 0 }, { name: 'Quiet', level: 0.35 }, { name: 'Medium', level: 0.65 }, { name: 'Loud', level: 1 }];

    /** Motion: Calm stills the head bob, the glance at travel scenes and idle wobble. */
    const MOTIONS = [{ id: 'full', name: 'Full' }, { id: 'calm', name: 'Calm' }];

    const DEFAULTS = {
        mode: 'remember',
        difficulty: 'easy',
        theme: 'pirate',            // the adventure last picked for Free Play
        walkIndex: 1,
        look: 'regular',            // regular | contrast (Simple High Contrast)
        motion: 'full',
        sound: true,
        volumeIndex: 1,
        musicIndex: 2,
        highlightColorIndex: 0,
        highlightStyle: 'outline'   // outline | full
    };

    let settings = Object.assign({}, DEFAULTS);

    function idx(v, len, d) { v = v | 0; return v >= 0 && v < len ? v : d; }

    function clamp() {
        if (!MODES.some(m => m.id === settings.mode)) settings.mode = DEFAULTS.mode;
        if (!DIFFICULTIES.some(d => d.id === settings.difficulty)) settings.difficulty = DEFAULTS.difficulty;
        settings.walkIndex = idx(settings.walkIndex, WALKS.length, DEFAULTS.walkIndex);
        if (settings.look !== 'contrast') settings.look = 'regular';
        settings.sound = settings.sound !== false;
        settings.volumeIndex = idx(settings.volumeIndex, VOLUMES.length, DEFAULTS.volumeIndex);
        settings.musicIndex = idx(settings.musicIndex, LEVELS.length, DEFAULTS.musicIndex);
        if (!MOTIONS.some(m => m.id === settings.motion)) settings.motion = 'full';
        if (['pirate', 'space', 'castle'].indexOf(settings.theme) < 0) settings.theme = 'pirate';
        settings.highlightColorIndex = idx(settings.highlightColorIndex, HIGHLIGHT_COLORS.length, 0);
        if (settings.highlightStyle !== 'full') settings.highlightStyle = 'outline';
    }

    function load() {
        try {
            const raw = localStorage.getItem(KEY);
            if (raw) settings = Object.assign({}, DEFAULTS, JSON.parse(raw));
        } catch (e) { settings = Object.assign({}, DEFAULTS); }
        clamp();
    }

    function save() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* storage unavailable */ } }

    load();

    function cycleList(key, list) {
        const i = list.findIndex(x => x.id === settings[key]);
        settings[key] = list[(i + 1) % list.length].id;
        save();
        return settings[key];
    }

    return {
        HIGHLIGHT_COLORS: HIGHLIGHT_COLORS,
        WALKS: WALKS,
        MODES: MODES,
        DIFFICULTIES: DIFFICULTIES,
        VOLUMES: VOLUMES,
        get: function (key) { return settings[key]; },
        set: function (key, value) { settings[key] = value; clamp(); save(); },
        toggle: function (key) { settings[key] = !settings[key]; clamp(); save(); return settings[key]; },
        cycle: function (key, length) { settings[key] = ((settings[key] | 0) + 1) % length; save(); return settings[key]; },
        cycleMode: function () { return cycleList('mode', MODES); },
        mode: function () { return MODES.find(m => m.id === settings.mode); },
        follow: function () { return settings.mode === 'follow'; },
        difficulty: function (id) { return DIFFICULTIES.find(d => d.id === (id || settings.difficulty)); },
        contrast: function () { return settings.look === 'contrast'; },
        walkSpeed: function () { return WALKS[settings.walkIndex].k; },
        walkName: function () { return WALKS[settings.walkIndex].name; },
        volume: function () { return VOLUMES[settings.volumeIndex].level; },
        volumeName: function () { return VOLUMES[settings.volumeIndex].name; },
        LEVELS: LEVELS,
        musicVolume: function () { return LEVELS[settings.musicIndex].level; },
        musicName: function () { return LEVELS[settings.musicIndex].name; },
        calm: function () { return settings.motion === 'calm'; },
        motionName: function () { return MOTIONS.find(m => m.id === settings.motion).name; },
        cycleMotion: function () { return cycleList('motion', MOTIONS); },
        highlightColor: function () { return HIGHLIGHT_COLORS[settings.highlightColorIndex].color; },
        highlightInk: function () { return HIGHLIGHT_COLORS[settings.highlightColorIndex].ink; },
        highlightColorName: function () { return HIGHLIGHT_COLORS[settings.highlightColorIndex].name; }
    };
})();

/**
 * Saved progress: how many mazes have been finished, and which (by maze key: a Free Play difficulty, a Daily date).
 * There are no points or stars (the fewest turns does not matter, and there is no point system). Saved as it happens (ACCESSIBILITY.md: Persistence).
 */
NMM.Progress = (function () {
    'use strict';
    const KEY = 'nmm-progress-v1';
    let data = { done: {}, played: 0 };
    try { const raw = localStorage.getItem(KEY); if (raw) data = Object.assign(data, JSON.parse(raw)); } catch (e) { /* fresh */ }
    if (!data.done || typeof data.done !== 'object' || Array.isArray(data.done)) data.done = {};
    delete data.best;           // (an older save's best scores)
    function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* storage unavailable */ } }
    return {
        /** A maze was finished. */
        record: function (key) { data.played = (data.played | 0) + 1; data.done[key] = (data.done[key] | 0) + 1; save(); },
        /** How many times maze `key` has been finished (0: never). */
        finished: function (key) { return data.done[key] | 0; },
        played: function () { return data.played | 0; },
        clear: function () { data = { done: {}, played: 0 }; save(); },
        empty: function () { return !data.played; }
    };
})();
