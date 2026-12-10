/**
 * NARBE A Maze In Stories - how tall each painted thing really is, in metres, so every picture is to scale (no
 * tiny boats).
 *
 * The 3D world stands every cut-out at its real height (a person's eye is 1.62 m; a path is 4 m wide), so a
 * fishing boat is a boat, a rocket towers over you and a crab is small. Keys are the art ids after the theme
 * ('lm-bell', 'sight-boats', 'exit-docks', 'gag-goat'); scenery props carry their own `h` in the theme data.
 * Anything missing falls back to its kind's default (and tests/assets.test.cjs requires every id here).
 *
 * The pictures are single subjects, one object each (most of the world is built in three.js): a bell is the bell (its
 * post and arm are built), a parrot the bird (its perch is built).
 *
 * A landmark that belongs somewhere (data/themes/*.js landmarks `mount`) is its own size there, not stood up big on a
 * plinth (every object belongs where it is): a hamster in its wheel on a
 * table, bats hung from the roof, a toucan or alien birds up their trunk, a vent in the wall.
 */

window.NMM = window.NMM || {};

NMM.Sizes = {
    DEFAULT: { lm: 1.8, gag: 1.5, sight: 2.6, exit: 3.6, chest: 1.05 },

    pirate: {
        'lm-bell': 0.9, 'lm-chimes': 2.2, 'lm-gong': 2.5, 'lm-gulls': 0.65, 'lm-parrot': 0.9, 'lm-toucan': 0.65, 'lm-waves': 1.7,
        'lm-drips': 1.4, 'lm-waterfall': 2.3, 'lm-bubbles': 0.9, 'lm-ropes': 5.5, 'lm-hammock': 1.8, 'lm-accordion': 1.6,
        'lm-drums': 1.75, 'lm-musicbox': 0.75, 'lm-crab': 0.55, 'lm-cat': 1.0, 'lm-hens': 0.4, 'lm-monkey': 1.4, 'lm-frogs': 0.25,
        'lm-bats': 0.6, 'lm-seal': 0.8, 'lm-bees': 0.7, 'lm-clock': 2.3, 'lm-chains': 1.6, 'lm-jingle': 1.0, 'lm-stew': 1.7,
        'lm-campfire': 1.1, 'lm-torch': 2.3, 'lm-wind': 2.2, 'lm-leak': 1.7, 'lm-hoist': 3.0,
        'sight-boats': 4.8, 'sight-nets': 1.6, 'sight-cannon': 1.4, 'sight-stall': 2.9, 'sight-crane': 6.5, 'sight-bunks': 2.4,
        'sight-spices': 1.5, 'sight-galley': 1.35, 'room-apron': 0.95, 'sight-maptable': 1.7, 'sight-gunport': 1.6, 'sight-hut': 4.8, 'sight-idol': 3.6,
        'sight-flowers': 3.3, 'sight-lilies': 1.9, 'sight-wreck': 5.5, 'sight-crystals': 2.3, 'sight-rowboat': 1.15,
        'sight-starfish': 1.3, 'sight-glowworms': 3.0, 'sight-anchor': 3, 'sight-goldpile': 2.1, 'sight-throne': 2.7,
        'sight-clam': 1.7, 'sight-armour': 2.3, 'sight-statues': 2.6,
        'exit-docks': 9, 'exit-hold': 4.8, 'exit-jungle': 5.2, 'exit-caves': 5.2, 'exit-treasure': 2.5,
        'gag-goat': 1.25, 'gag-crabby': 0.9, 'gag-sleepy': 1.5, 'gag-pelican': 1.4, 'gag-rat': 0.8, 'gag-cook': 1.85,
        'gag-monkey': 1.1, 'gag-snake': 1.0, 'gag-tortoise': 0.9, 'gag-octopus': 0.9, 'gag-ghost': 1.9, 'gag-skeleton': 1.8,
        'gag-bat': 1.1, 'chest': 1.05,
        // (built ways in and out: the Sea Sprite at anchor, the rowing boat drawn up, the shuttle on its pad)
        'seasprite': 8, 'rowboat': 0.65
    },

    space: {
        'lm-radar': 3.8, 'lm-console': 1.8, 'lm-robodog': 0.9, 'lm-countdown': 3.2, 'lm-generator': 1.7, 'lm-forcefield': 2.5,
        'lm-engine': 3.2, 'lm-vent': 1.3, 'lm-airlock': 2.4, 'lm-geyser': 1.3, 'lm-fountain': 1.4, 'lm-goopool': 0.7,
        'lm-sprinkler': 0.55, 'lm-drips': 1.9, 'lm-synth': 2.0, 'lm-choir': 2.8, 'lm-windchime': 1.1, 'lm-icecream': 3.0,
        'lm-birds': 0.6, 'lm-hamster': 0.17, 'lm-jelly': 2.2, 'lm-dog': 1.05, 'lm-crickets': 0.2, 'lm-frogs': 0.55,
        'lm-conveyor': 1.9, 'lm-clock': 1.2, 'lm-welder': 2.4, 'lm-typewriter': 1.6, 'lm-thrusters': 1.25, 'lm-beacon': 4.2, 'lm-cuckoo': 0.95, 'lm-songbirds': 0.8,
        'sight-rocket': 12, 'sight-control': 2.5, 'sight-fueltruck': 3.8, 'sight-spinner': 1.45, 'sight-satellite': 2,
        'sight-earth': 3.3, 'sight-garden': 2.5, 'sight-robotarm': 3.2, 'sight-pods': 2.5, 'sight-treadmill': 1.9, 'room-teddy': 0.45,
        'sight-minecart': 1.4, 'sight-bigcrystal': 4.2, 'sight-probe': 2, 'sight-drill': 4.2, 'sight-floatrocks': 1,
        'sight-statues': 5.2, 'sight-pillars': 4.2, 'sight-flowers': 3.2, 'sight-oldship': 6.5, 'sight-orb': 3.6,
        'sight-picnic': 0.55, 'sight-treehouse': 2.8, 'sight-balloons': 3.2, 'sight-mailbox': 1.5, 'sight-swing': 2.7,
        'exit-launch': 7, 'exit-station': 4.2, 'exit-asteroids': 3.6, 'exit-ruins': 6.2, 'exit-home': 5.5,
        'gag-robot': 1.5, 'gag-astronaut': 1.85, 'gag-blob': 1.0, 'gag-spacecat': 0.9, 'gag-tourist': 1.75, 'gag-drone': 1.0,
        'gag-slug': 1.0, 'gag-dancebot': 1.75, 'gag-bubbles': 1.1, 'gag-miner': 1.95, 'gag-hologram': 1.85, 'gag-spacegoat': 1.35,
        'gag-neighbour': 1.65, 'chest': 1.05,
        // (built ways in and out: the Sea Sprite at anchor, the rowing boat drawn up, the shuttle on its pad)
        'shuttle': 3
    },

    castle: {
        'lm-clock': 2.4, 'lm-chains': 2.0, 'lm-armour': 2.2, 'lm-teaparty': 1.6, 'lm-organ': 3.2, 'lm-musicbox': 0.7,
        'lm-harp': 2.0, 'lm-choir': 1.9, 'lm-fireplace': 2.3, 'lm-candles': 2.0, 'lm-dragon': 1, 'lm-owl': 0.6, 'lm-raven': 1.1,
        'lm-cat': 0.8, 'lm-frogs': 0.3, 'lm-crickets': 0.12, 'lm-horse': 2.7, 'lm-bats': 0.5, 'lm-rats': 0.4, 'lm-drips': 1.9,
        'lm-fountain': 1.7, 'lm-rain': 0.9, 'lm-cauldron': 1.5, 'lm-wind': 1.5, 'lm-door': 1.5, 'lm-pages': 1.95, 'lm-bell': 2.6,
        'lm-chimes': 1.3, 'lm-gargoyle': 0.95, 'lm-spinning': 1.8, 'lm-trapdoor': 0.7,
        'sight-well': 2.7, 'sight-statue': 3.4, 'sight-pumpkins': 1.1, 'sight-stables': 3.4, 'sight-topiary': 2.8,
        'sight-shelves': 3.6, 'sight-floating': 0.6, 'sight-nook': 1.2, 'sight-globe': 2.3, 'sight-owlbooks': 1.3,
        'sight-paintings': 1.8, 'sight-armourrow': 2.5, 'sight-chandelier': 1.4, 'sight-piano': 1.8, 'sight-banquet': 1.7,
        'sight-cell': 3.0, 'sight-barrels': 2.0, 'sight-potions': 2.5, 'sight-oldchests': 1.3, 'sight-rack': 1.7,
        'sight-telescope': 2.8, 'sight-wizard': 1.9, 'sight-crystalball': 1.4, 'sight-orrery': 1.9, 'sight-moonwindow': 1.6, 'sight-kitchen': 1.9,
        'exit-courtyard': 5.5, 'exit-library': 3.8, 'exit-portrait': 5.2, 'exit-dungeon': 4.8, 'exit-tower': 3.6,
        'gag-ghost': 1.85, 'gag-bat': 0.7, 'gag-knight': 1.95, 'gag-librarian': 1.85, 'gag-spider': 1.5, 'gag-butler': 2.0,
        'gag-portrait': 1.35, 'gag-dragon': 1.5, 'gag-count': 1.95, 'gag-mouse': 0.6, 'gag-gargoyle': 1.4, 'gag-jester': 1.8,
        'gag-cook': 1.85, 'chest': 1.05
    }
};

/** Real height (m) of a theme's art id ('lm-bell', 'sight-boats', ...). */
NMM.Sizes.of = function (themeId, id) {
    const t = NMM.Sizes[themeId] || {};
    id = String(id).replace(/-happy$/, '');          // (a helped character's happy picture: its own size)
    if (t[id]) return t[id];
    const kind = id.indexOf('-') > 0 ? id.slice(0, id.indexOf('-')) : id;
    return NMM.Sizes.DEFAULT[kind] || 1.8;
};
