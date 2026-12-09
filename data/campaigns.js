/**
 * NARBE A Maze In Stories - the three campaigns: each a connected world, designed as a whole, whose mazes are routes
 * through specific locations within it.
 *
 *   world   the campaign map (js/render/worldmap.js): where each place is, and how you travel between them (on foot,
 *           by ship, by rocket, through a portal, up and down stairs).
 *   places  one per area: its layout style (js/maze/generator.js STYLES), its seed, where its first maze starts
 *           (`from`) and the archway where its first maze ends and its second begins (`mid`). Each place is ONE
 *           layout holding two joined mazes (NMM.Generator.area), so the first maze's way out is the second maze's way
 *           in, and replaying a place is always the same place.
 *   levels  the stages, in order: place, part (1 or 2), the fewest choices that solve it (3 at first, up to the
 *           brief's 20 at the very end), loops, the scenario read before it (it never gives the way away) and its
 *           objective. Between places the story carries you: a gangplank, a voyage, a rocket, a portal, a staircase.
 * `intro` opens the adventure and `ending` closes it. Everything is read by the hub voice. Story levels are the same
 * for everyone (fixed seeds).
 */

window.NMM = window.NMM || {};

NMM.Campaigns = {
    pirate: {
        intro: { scene: 'intro', say: 'Ahoy! Captain Marigold has found an old map to the lost treasure of Jungle Island. Her ship, the Sea Sprite, waits at Harbour Island, and she needs a navigator with a sharp memory. That is you! Find each way, and lead the crew all the way to the treasure.' },
        world: {
            style: 'islands',
            regions: [
                { id: 'harbour', name: 'Harbour Island', seed: 3, shore: 2, wander: 2, add: [[2, 40, 13], [-2, 58, 15], [8, 76, 11]], label: [-2, 21], ground: 'pirate/floor-leaves', dress: 'houses', dressN: 70 },
                { id: 'jungle', name: 'Jungle Island', seed: 7, shore: 4, wander: 2.5, ground: 'pirate/mat-jungle', dress: 'palms', dressN: 110 }
            ],
            spots: {
                docks: { x: 0.2, y: 0.64, region: 'harbour', at: [14, 24], rot: 2, water: true, shape: 'block' },
                hold: { x: 0.45, y: 0.5, region: null, label: 'The Sea Sprite', at: [66, 30], rot: 1, vessel: 'ship', bow: 'E', shape: 'block' },
                jungle: { x: 0.68, y: 0.42, region: 'jungle', at: [140, 36], rot: 2, rough: 1.8 },
                caves: { x: 0.86, y: 0.3, region: 'jungle', at: [196, 10], rot: 1, rough: 2.4, tint: 'rgba(170,200,200,0.3)' },
                treasure: { x: 0.79, y: 0.64, region: 'jungle', at: [196, 56], rot: 1, rough: 2.2, tint: 'rgba(240,170,90,0.22)' }
            },
            links: [
                { from: 'docks', to: 'hold', by: 'sail' }, { from: 'hold', to: 'jungle', by: 'sail' },
                { from: 'jungle', to: 'caves', by: 'walk', steps: true }, { from: 'caves', to: 'treasure', by: 'row' }
            ]
        },
        places: {
            docks:    { from: { name: 'the landing jetty', phrase: 'the landing jetty' }, mid: { name: 'the harbour archway', phrase: 'the harbour archway' } },
            hold:     { from: { name: 'the deck hatch', phrase: 'the ladder down from the deck hatch' }, mid: { name: 'the cargo archway', phrase: 'the archway into the cargo hold' } },
            jungle:   { from: { name: 'the landing beach', phrase: 'the landing beach' }, mid: { name: 'the vine archway', phrase: 'the vine archway' } },
            caves:    { from: { name: 'the cliff steps', phrase: 'the steps down the cliff' }, mid: { name: 'the tide pool archway', phrase: 'the tide pool archway' } },
            // (gild: the archway is built in gold, a jewel in its keystone, its gates gold too: js/render/kit.js
            // throughArch / archway, js/render/world.js makeGate, so the golden archway really looks golden)
            treasure: { from: { name: 'the hidden cove', phrase: 'the hidden cove' }, mid: { name: 'the golden archway', phrase: 'the golden archway', gild: true } }
        },
        levels: [
            { area: 'docks', part: 1, decisions: 3, before: 'Your little rowing boat bumps against the landing jetty on Harbour Island. The town is through the harbour archway.', goal: 'Find the harbour archway.' },
            { area: 'docks', part: 2, decisions: 4, before: 'Through the archway, the harbour is busy with fishing boats and market stalls. Captain Marigold\'s ship is tied up at the far quay.', goal: 'Find the gangplank up to your ship.' },
            { area: 'hold', part: 1, decisions: 5, before: 'We have set sail for Jungle Island! The captain needs the old sea chart from the cargo hold. Climb down through the deck hatch.', goal: 'Find the archway into the cargo hold.' },
            { area: 'hold', part: 2, decisions: 6, before: 'A wave rocks the ship and the cargo has slid everywhere. You have the sea chart. Now get it up to the captain!', goal: 'Find the ladder up to the deck.' },
            { area: 'jungle', part: 1, decisions: 8, loops: 1, scene: 'mid', before: 'Land ho! The Sea Sprite drops anchor off Jungle Island, and you wade onto the landing beach. The deep jungle starts at the vine archway.', goal: 'Find the vine archway.' },
            { area: 'jungle', part: 2, decisions: 10, loops: 1, before: 'The deep jungle is full of monkeys and waterfalls. The map says the way on is the old stone gate, at the top of the island\'s cliffs.', goal: 'Find the old stone gate.' },
            { area: 'caves', part: 1, decisions: 12, loops: 1, before: 'Through the stone gate, steps go down the cliff into the Sea Caves. The tide is out, so the tunnels are open.', goal: 'Find the tide pool archway.' },
            { area: 'caves', part: 2, decisions: 14, loops: 2, before: 'Deeper caves and darker tunnels. The way out is the cave mouth on the far side of the island, where a rowing boat is waiting.', goal: 'Find the light at the cave mouth.' },
            { area: 'treasure', part: 1, decisions: 17, loops: 2, before: 'You row round the headland to the hidden cove. Behind a curtain of ivy is the Treasure Cave!', goal: 'Find the golden archway.' },
            { area: 'treasure', part: 2, decisions: 20, loops: 2, before: 'This is it! The longest way of all, deep under Jungle Island. Find every turn, and the lost treasure is yours.', goal: 'Find the lost treasure chest.' }
        ],
        ending: { scene: 'end', say: 'You found the lost treasure! Captain Marigold makes you First Mate of the Sea Sprite, and the whole crew cheers your name. Three cheers for the best navigator on the seven seas!' }
    },
    space: {
        intro: { scene: 'intro', say: 'Welcome, cadet! Commander Nova is taking a brand new rocket to the stars, and every mission needs someone who can find the way. From the launch base, to a space station, an asteroid, a green planet, and all the way home. Ready for launch?' },
        world: {
            style: 'stars',
            regions: [
                { id: 'earth', name: 'Earth', kind: 'planet', color: '#2f6fc0', lands: { launch: 'space/floor-reddust', home: 'space/floor-lawn' }, shore: 5, wander: 2.5, seed: 2 },
                { id: 'rock', name: 'The Crystal Asteroid', kind: 'rock', surface: 'space/mat-asteroid', seed: 5 },
                { id: 'green', name: 'The Green Planet', kind: 'planet', surface: 'space/floor-lawn', air: 'rgba(150,255,170,0.5)', seed: 9 }
            ],
            spots: {
                launch: { x: 0.12, y: 0.6, region: 'earth', at: [80, 30], rot: 2, shape: 'block' },
                station: { x: 0.34, y: 0.4, region: null, label: 'The Space Station', at: [150, 40], rot: 1, vessel: 'station' },
                asteroids: { x: 0.52, y: 0.26, region: 'rock', at: [215, 30], rot: 1, rough: 1.6 },
                ruins: { x: 0.8, y: 0.58, region: 'green', at: [300, 30], rough: 1.8 },
                home: { x: 0.22, y: 0.74, region: 'earth', at: [8, 26], shape: 'block' }
            },
            links: [
                { from: 'launch', to: 'station', by: 'fly' }, { from: 'station', to: 'asteroids', by: 'fly' },
                { from: 'asteroids', to: 'ruins', by: 'fly' }, { from: 'ruins', to: 'home', by: 'portal', via: [[330, 128], [200, 136], [96, 128]] }
            ]
        },
        places: {
            launch:    { from: { name: 'mission control', phrase: 'mission control' }, mid: { name: 'the hangar archway', phrase: 'the hangar archway' } },
            station:   { from: { name: 'the arrival hatch', phrase: 'the arrival hatch' }, mid: { name: 'the main doorway', phrase: 'the main doorway' } },
            asteroids: { from: { name: 'the landing pad', phrase: 'the landing pad' }, mid: { name: 'the crystal archway', phrase: 'the crystal archway' } },
            ruins:     { from: { name: 'the pod\'s landing spot', phrase: 'where your escape pod landed' }, mid: { name: 'the stone archway', phrase: 'the stone archway' } },
            home:      { from: { name: 'the park', phrase: 'the park where your rocket landed' }, mid: { name: 'the garden archway', phrase: 'the garden archway' } }
        },
        levels: [
            { area: 'launch', part: 1, decisions: 3, before: 'The launch base is busy getting ready. From mission control, the hangars are through the hangar archway.', goal: 'Find the hangar archway.' },
            { area: 'launch', part: 2, decisions: 4, before: 'Past the hangars, your rocket stands on its launch pad. Countdown soon!', goal: 'Find the hatch of your rocket.' },
            { area: 'station', part: 1, decisions: 5, before: 'Blast off! You have docked at the space station, high above the Earth. Float in through the arrival hatch.', goal: 'Find the main doorway.' },
            { area: 'station', part: 2, decisions: 6, before: 'Beyond the main doorway are the station\'s busiest corridors. A little shuttle waits in the docking bay to take you to the asteroids.', goal: 'Find the docking bay.' },
            { area: 'asteroids', part: 1, decisions: 8, loops: 1, scene: 'mid', before: 'The shuttle lands on an asteroid full of shining crystals. The miners need help! Their tunnels start at the landing pad.', goal: 'Find the crystal archway.' },
            { area: 'asteroids', part: 2, decisions: 10, loops: 1, before: 'A comet is coming! The miners\' escape pod will fly you on to a green planet nearby. There is no rush.', goal: 'Find the escape pod.' },
            { area: 'ruins', part: 1, decisions: 12, loops: 1, before: 'The pod lands on a green planet. Friendly aliens wave hello and invite you into their ancient city.', goal: 'Find the stone archway into the city.' },
            { area: 'ruins', part: 2, decisions: 14, loops: 2, before: 'The aliens say their glowing portal can send you all the way home! The ruins twist and turn. Listen for the singing crystals.', goal: 'Find the ancient portal.' },
            { area: 'home', part: 1, decisions: 17, loops: 2, before: 'Whoosh! The portal drops you in the park back home, right beside your rocket. The garden paths start here.', goal: 'Find the garden archway.' },
            { area: 'home', part: 2, decisions: 20, loops: 2, before: 'Everyone is waiting for you at home. One last walk through the gardens, all the way to your own front door.', goal: 'Find your front door.' }
        ],
        ending: { scene: 'end', say: 'Welcome home, space explorer! Your family, your friends, and even a few new alien friends throw you a party. Commander Nova gives you a shiny gold star badge. Next stop: anywhere you like!' }
    },
    castle: {
        intro: { scene: 'intro', say: 'Lady Lavender, the friendliest ghost in the land, has invited you to a moonlight party at the top of her castle tower. There is just one problem: her castle is a maze, from the gates to the tower top! Find the way, and do not be scared. Everybody here is friendly.' },
        world: {
            style: 'plan',
            regions: [
                { id: 'grounds', name: 'The Castle Grounds', kind: 'grounds', label: false },
                { id: 'keep', name: 'The Castle', kind: 'keep', label: false },
                { id: 'tower', name: 'The Tower', kind: 'tower', label: false },
                { id: 'below', name: 'Under the Castle', kind: 'below' }
            ],
            spots: {
                courtyard: { x: 0.5, y: 0.82, region: 'grounds', at: [10, 24], shape: 'block' },
                library: { x: 0.24, y: 0.36, region: 'keep', at: [50, 36], shape: 'block' },
                portrait: { x: 0.52, y: 0.32, region: 'keep', at: [98, 14], rot: 1, shape: 'block' },
                dungeon: { x: 0.5, y: 0.56, region: 'below', at: [100, 56], rot: 1, shape: 'block' },
                tower: { x: 0.84, y: 0.3, region: 'tower', at: [172, 6], shape: 'block' }
            },
            links: [
                { from: 'courtyard', to: 'library', by: 'door' }, { from: 'library', to: 'portrait', by: 'secret' },
                { from: 'portrait', to: 'dungeon', by: 'stairs' }, { from: 'dungeon', to: 'tower', by: 'stairs' }
            ]
        },
        places: {
            courtyard: { from: { name: 'the castle gates', phrase: 'the castle gates' }, mid: { name: 'the stable archway', phrase: 'the stable archway' } },
            library:   { from: { name: 'the entrance hall', phrase: 'the entrance hall' }, mid: { name: 'the reading room archway', phrase: 'the archway into the reading room' } },
            portrait:  { from: { name: 'the secret passage', phrase: 'the end of the secret passage' }, mid: { name: 'the gallery archway', phrase: 'the gallery archway' } },
            dungeon:   { from: { name: 'the bottom of the stairs', phrase: 'the bottom of the stairs' }, mid: { name: 'the guard room archway', phrase: 'the guard room archway' } },
            tower:     { from: { name: 'the tower door', phrase: 'the tower door' }, mid: { name: 'the clock room archway', phrase: 'the clock room archway' } }
        },
        levels: [
            { area: 'courtyard', part: 1, decisions: 3, before: 'The castle grounds, under a big full moon. You are just inside the castle gates, and the stables are through the stable archway.', goal: 'Find the stable archway.' },
            { area: 'courtyard', part: 2, decisions: 4, before: 'The horses neigh hello. The party is inside the castle, through the great door.', goal: 'Find the great castle door.' },
            { area: 'library', part: 1, decisions: 5, before: 'Inside the great door is the library, where the books like to fly. The reading room is through an archway.', goal: 'Find the reading room archway.' },
            { area: 'library', part: 2, decisions: 6, before: 'Somewhere in the reading room is a secret bookcase that opens like a door. Shhh!', goal: 'Find the secret bookcase.' },
            { area: 'portrait', part: 1, decisions: 8, loops: 1, scene: 'mid', before: 'The secret passage opens into the Portrait Hall. The paintings like to chat as you walk by.', goal: 'Find the gallery archway.' },
            { area: 'portrait', part: 2, decisions: 10, loops: 1, before: 'The skeleton butler is laying the table for the party upstairs. The grand staircase is at the far end of the gallery.', goal: 'Find the grand staircase.' },
            { area: 'dungeon', part: 1, decisions: 12, loops: 1, before: 'Oh dear, the grand staircase went down, not up! You are in the dungeon, under the castle.', goal: 'Find the guard room archway.' },
            { area: 'dungeon', part: 2, decisions: 14, loops: 2, before: 'The dungeon is the twistiest place in the castle, and everything drips and echoes. The stairs up lead into the tower.', goal: 'Find the stairs up.' },
            { area: 'tower', part: 1, decisions: 17, loops: 2, before: 'Up, up, up the tower. The wind whistles and the stars are close.', goal: 'Find the clock room archway.' },
            { area: 'tower', part: 2, decisions: 20, loops: 2, before: 'The party is about to begin! One last climb to the very top of the tower.', goal: 'Find the top of the tower.' }
        ],
        ending: { scene: 'end', say: 'You made it to the top! Lady Lavender, the ghosts, the knight, the dragon and all their friends dance under the moon. Best party ever. You are welcome back any time!' }
    }
};

(function () {
    'use strict';
    const C = NMM.Campaigns;
    const THEMES = ['pirate', 'space', 'castle'];
    const places = new Map();          // 'theme/area' -> { parts: [level, level] } (built once, then kept)

    /** The knobs a stage's dressing follows (how many landmarks, look-alike sounds): by how many choices it needs. */
    const difficultyOf = n => (n <= 5 ? 'easy' : n <= 10 ? 'medium' : 'hard');

    /** A stage's plan: where it is, what it asks for, and how it joins its neighbours. */
    C.level = function (themeId, n) {
        const c = C[themeId], L = c && c.levels[n];
        if (!L) return null;
        const th = NMM.Themes[themeId], a = th.areas[L.area], p = c.places[L.area];
        return {
            theme: themeId, number: n + 1, area: L.area, part: L.part, difficulty: difficultyOf(L.decisions), decisions: L.decisions,
            seed: themeId + '-' + L.area, before: L.before, goal: L.goal, scene: L.scene || null,
            from: L.part === 1 ? p.from : p.mid,
            to: L.part === 1 ? Object.assign({ arch: true }, p.mid) : a.exit
        };
    };

    /**
     * The place a stage is in: both its mazes, built once from the place's seed (so a place is always the same place)
     * and dressed (each part has its own landmarks, so a sound means one spot in the whole place).
     */
    C.place = function (themeId, areaId) {
        const id = themeId + '/' + areaId;
        if (places.has(id)) return places.get(id);
        const c = C[themeId], th = NMM.Themes[themeId], a = th.areas[areaId];
        const stages = c.levels.map((L, i) => ({ L: L, i: i })).filter(s => s.L.area === areaId).sort((x, y) => x.L.part - y.L.part);
        const built = NMM.Generator.area({
            seed: themeId + '-' + areaId, style: a.layout, open: NMM.Generator.openOf(a),
            parts: stages.map(s => ({ decisions: s.L.decisions, loops: s.L.loops || 0, treasure: 1, difficulty: difficultyOf(s.L.decisions) }))
        });
        // Split the place's landmarks between its two mazes (more to the bigger one; at least three each).
        const U = NMM.Util, r = U.rng(U.hash('nmm-place-landmarks', themeId, areaId));
        const pool = r.shuffle(a.landmarks.slice());
        const d1 = stages[0].L.decisions, d2 = stages[1].L.decisions;
        const k1 = Math.max(3, Math.min(pool.length - 3, Math.round(pool.length * d1 / (d1 + d2))));
        const share = [pool.slice(0, k1), pool.slice(k1)];
        // Each maze's travel scenes keep clear of the other maze (and the second's of what the first's keep: a room's
        // building, a yard's or a view's open ground), in its own frame.
        const parts = [];
        built.parts.forEach((m, i) => {
            const plan = C.level(themeId, stages[i].i), other = built.parts[1 - i];
            const dx = other.origin.x - m.origin.x, dy = other.origin.y - m.origin.y;
            const avoid = other.cells.map(c => (c.x + dx) + ',' + (c.y + dy));
            if (i === 1 && NMM.Decorator.sightKeep) for (const k of NMM.Decorator.sightKeep(parts[0], th)) { const [x, y] = k.split(',').map(Number); avoid.push((x + dx) + ',' + (y + dy)); }
            // (each stage's errand: data/errands.js, when it is loaded)
            const errand = NMM.ErrandData && NMM.ErrandData[themeId] ? NMM.ErrandData[themeId].stages[stages[i].i] : null;
            const lv = NMM.Decorator.decorate(m, th, { area: areaId, exclude: share[1 - i], exit: plan.to, start: plan.from, avoid: avoid, errand: errand });
            lv.campaign = { theme: themeId, n: stages[i].i, part: i + 1 };
            parts.push(lv);
        });
        const out = { parts: parts, width: built.width, height: built.height };
        places.set(id, out);
        return out;
    };

    /** The level for stage n (a fresh copy: the game may mark it up). */
    C.build = function (themeId, n) {
        const L = C.level(themeId, n);
        if (!L) return null;
        const lv = C.place(themeId, L.area).parts[L.part - 1];
        return JSON.parse(JSON.stringify(lv));
    };

    C.THEMES = THEMES;
})();
