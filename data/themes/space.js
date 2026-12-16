/**
 * NARBE A Maze In Stories - Space Adventure theme. (Same shape as data/themes/pirate.js.)
 */

window.NMM = window.NMM || {};
NMM.Themes = NMM.Themes || {};

NMM.Themes.space = {
    id: 'space',
    name: 'Space Adventure',
    short: 'Space',
    says: 'Blast off, explore the stars, and find your way home.',
    map: { style: 'starchart', route: '#ffd84a', ink: '#bff3ff', path: '#2b5d8a', edge: '#7fd8ff', label: 'rgba(8,24,48,0.9)', marker: '#ff7ad9' },

    surfaces: {
        grating:  { name: 'metal grating',  on: 'clanking over the metal grating', group: 'metal',  step: 'step_metal',   look: 'steel floor grating with diamond holes and bolts, dim blue light below' },
        glass:    { name: 'glass floor',    on: 'across the glass floor',          group: 'metal',  step: 'step_glass',   look: 'thick glass floor tiles in a steel frame with glowing machinery and pipes visible beneath' },
        concrete: { name: 'concrete pad',   on: 'on the concrete pad',             group: 'stone',  step: 'step_stone',   look: 'a launch pad of pale concrete slabs with painted yellow and black hazard stripes and scorch marks' },
        rock:     { name: 'asteroid rock',  on: 'on the asteroid rock',            group: 'stone',  step: 'step_rock',    look: 'grey-brown cratered asteroid rock with tiny sparkling flecks' },
        mat:      { name: 'rubber mat',     on: 'on the soft rubber mat',          group: 'soft',   step: 'step_soft',    look: 'a blue ribbed rubber floor mat with little round studs' },
        moondust: { name: 'moon dust',      on: 'through the moon dust',           group: 'soft',   step: 'step_sand',    look: 'pale silver-grey moon dust with boot prints and small craters' },
        moss:     { name: 'glowing moss',   on: 'over the glowing moss',           group: 'soft',   step: 'step_leaves',  look: 'soft alien moss in teal and violet with tiny glowing dots' },
        lawn:     { name: 'garden lawn',    on: 'across the garden lawn',          group: 'soft',   step: 'step_grass',   look: 'a neat green garden lawn with a few daisies and clover' },
        gravel:   { name: 'gravel',         on: 'over the crunchy gravel',         group: 'crunchy', step: 'step_gravel', look: 'red-brown desert gravel with a few larger stones' },
        crystal:  { name: 'crystal shards', on: 'over the tinkling crystal shards', group: 'crunchy', step: 'step_crystal', look: 'a floor of small broken pale blue and pink crystal shards that catch the light' },
        reddust:  { name: 'red desert',     on: 'across the red desert',           group: 'crunchy', step: 'step_pebbles', look: 'rusty red desert dirt with cracks and small pebbles' },
        goo:      { name: 'alien goo',      on: 'squelching through alien goo',    group: 'water',  step: 'step_mud',     look: 'shiny bright green alien goo puddles on dark purple rock' },
        puddles:  { name: 'puddles',        on: 'splashing through puddles',       group: 'water',  step: 'step_puddle',  look: 'a garden path of flat stones with rain puddles reflecting a sunset sky' },
        boards:   { name: 'wooden floor',   on: 'on the wooden floor',             group: 'wood',   step: 'step_wood',    look: 'warm honey-coloured wooden floorboards of a cosy house' }
    },

    // mount: where it belongs (data/themes/pirate.js explains them; js/maze/decorator.js mountOf), so every object
    // makes sense where it is: a big
    // engine or the ice cream van stands out on the open ground at its real size ('far'), the vent and the airlock are in
    // the wall ('wall', `flat`, foot `at` metres up), the hamster's wheel on a table ('raised'), the jellyfish floats
    // ('air'), the birds sit up a trunk (`perch` metres tall). stand (data/themes/pirate.js explains them): the wind
    // chimes and the songbirds' feeder hang from a post's arm ('post'), the hamster runs in its turning wheel ('wheel'),
    // the alien frogs sit on a giant mushroom ('mushroom'), the satellite is on its test stand ('rig'), the ice crystal
    // stands in its own meltwater ('melt'). The cuckoo clock hangs on a garden shed's timber front (`front`). How things
    // move: `fan` ([x, y, radius] as shares of the vent's picture: its fan turning, ribbons fluttering), `notes` (notes
    // floating up from the music), `pendulum`, `swing` (as in pirate.js); `fxIn`: another effect in one place (in the
    // station the fountain's water rises in floating globes). `chime`: the 3D chimes' kind ('tubes'; js/render/kit.js).
    landmarks: {
        radar:     { name: 'radar dish',      phrase: 'the pinging radar dish',      family: 'beeps',    sound: 'lm_radar',      build: 'radar', look: 'a white radar dish turning on a lattice tower, a red light blinking beside it' },
        console:   { name: 'computer',        phrase: 'the beeping computer',        family: 'beeps',    sound: 'lm_console',    look: 'a chunky retro-future computer console on legs with glowing buttons and dials' },
        robodog:   { name: 'robot dog',       phrase: 'the robot dog',               family: 'beeps',    sound: 'lm_robodog',    look: 'a friendly silver robot dog with an antenna tail, sitting, tongue made of a little light' },
        countdown: { name: 'countdown clock', phrase: 'the countdown beeper',        family: 'beeps',    sound: 'lm_countdown',  build: 'countdown', look: 'a tall launch countdown tower with a big round red button and stripy lights (no numbers or letters)' },
        generator: { name: 'generator',       phrase: 'the humming generator',       family: 'hums',     sound: 'lm_generator',  look: 'a squat power generator with glowing blue coils and cables' },
        forcefield:{ name: 'force field',     phrase: 'the buzzing force field',     family: 'hums',     sound: 'lm_forcefield', build: 'forcefield', look: 'two metal posts with a shimmering blue force field between them' },
        engine:    { name: 'engine',          phrase: 'the rumbling engine',         family: 'hums',     sound: 'lm_engine',     mount: 'far', look: 'a big rocket engine nozzle on a test stand with soft orange glow inside' },
        vent:      { name: 'air vent',        phrase: 'the whooshing air vent',      family: 'whoosh',   sound: 'lm_vent',       mount: 'wall', flat: true, at: 0.7, fan: [0.5, 0.5, 0.36], look: 'a round air vent: a chunky bolted metal rim around a dark empty duct' },
        airlock:   { name: 'airlock',         phrase: 'the hissing airlock',         family: 'whoosh',   sound: 'lm_airlock',    mount: 'wall', flat: true, at: 0, look: 'a round airlock door with a wheel handle', fx: 'puffs' },
        geyser:    { name: 'geyser',          phrase: 'the steaming geyser',         family: 'whoosh',   sound: 'lm_geyser',     mount: 'ground', look: 'a rocky alien vent ringed with purple crystals (no steam drawn)', fx: 'steam' },
        fountain:  { name: 'fountain',        phrase: 'the splashing fountain',      family: 'water',    sound: 'lm_fountain',   look: 'a round metal fountain basin with green plants growing round it (no water jets drawn)', fx: 'spray', fxIn: { station: 'globes' } },
        goopool:   { name: 'goo pool',        phrase: 'the bubbling goo pool',       family: 'water',    sound: 'lm_goopool',    mount: 'ground', build: 'pool', look: 'a little round pool of glowing green goo in a rocky rim (no bubbles drawn)', fx: 'bubbles' },
        sprinkler: { name: 'sprinkler',       phrase: 'the garden sprinkler',        family: 'water',    sound: 'lm_sprinkler',  mount: 'ground', look: 'a garden lawn sprinkler head on a short coil of green hose (no water drawn)', fx: 'spray' },
        drips:     { name: 'drips',           phrase: 'the dripping ice',            family: 'water',    sound: 'lm_drips',      stand: 'melt', look: 'a big blue ice crystal standing in a little pool of its own meltwater (no drops drawn)', fx: 'drips' },
        synth:     { name: 'music player',    phrase: 'the space music',             family: 'music',    sound: 'lm_synth',      notes: true, look: 'a shiny retro jukebox-robot with speakers' },
        choir:     { name: 'singing crystals', phrase: 'the singing crystals',       family: 'music',    sound: 'lm_choir',      look: 'tall glowing alien crystals that hum' },
        windchime: { name: 'wind chimes',     phrase: 'the wind chimes',             family: 'music',    sound: 'lm_windchime',  build: 'chimes', chime: 'tubes', stand: 'post', look: 'silver tube wind chimes hanging from a little round wooden top with a loop' },
        icecream:  { name: 'ice cream van',   phrase: 'the ice cream van',           family: 'music',    sound: 'lm_icecream',   mount: 'far', look: 'a small pastel ice cream van with a giant cone on its roof (no writing)' },
        birds:     { name: 'alien birds',     phrase: 'the chirping alien birds',    family: 'critters', sound: 'lm_birds',      mount: 'tree', perch: 1.5, look: 'three round fluffy alien birds with long feathery antennae huddled side by side, their feet curled as if round a branch' },
        hamster:   { name: 'space hamster',   phrase: 'the space hamster',           family: 'critters', sound: 'lm_hamster',    mount: 'raised', stand: 'wheel', look: 'a hamster in a tiny space helmet, running' },
        jelly:     { name: 'space jellyfish', phrase: 'the floating jellyfish',      family: 'critters', sound: 'lm_jelly',      mount: 'air', look: 'a glowing pink and blue floating space jellyfish with long trailing ribbons' },
        dog:       { name: 'dog',             phrase: 'the barking dog',             family: 'critters', sound: 'lm_dog',        mount: 'ground', look: 'a happy brown and white family dog with its tail up' },
        crickets:  { name: 'crickets',        phrase: 'the chirping crickets',       family: 'critters', sound: 'lm_crickets',   mount: 'ground', look: 'two little green crickets side by side' },
        frogs:     { name: 'alien frogs',     phrase: 'the boinging alien frogs',    family: 'critters', sound: 'lm_alienfrogs', stand: 'mushroom', look: 'two round orange alien frogs with three eyes each, sitting side by side' },
        conveyor:  { name: 'conveyor belt',   phrase: 'the clattering conveyor',     family: 'clicks',   sound: 'lm_conveyor',   look: 'a short conveyor belt carrying glowing ore rocks into a chute' },
        clock:     { name: 'clock',           phrase: 'the ticking clock',           family: 'clicks',   sound: 'lm_clock',      look: 'a round kitchen clock on a little stand with a cheerful painted face (no numbers)' },
        welder:    { name: 'welding robot',   phrase: 'the sparking welder',         family: 'clicks',   sound: 'lm_welder',     look: 'a robot arm holding a welding torch against a metal plate (no sparks drawn)', fx: 'sparks' },
        typewriter:{ name: 'keyboard',        phrase: 'the clacking keyboard',       family: 'clicks',   sound: 'lm_keys',       look: 'a friendly little robot typing on a big glowing keyboard at a desk with a small monitor showing a star chart (no text)' },
        thrusters: { name: 'thrusters',       phrase: 'the puffing thrusters',       family: 'whoosh',   sound: 'lm_thrusters',  stand: 'rig', look: 'a small satellite with little thruster nozzles (no gas drawn)', fx: 'puffs' },
        cuckoo:    { name: 'cuckoo clock',    phrase: 'the ticking cuckoo clock',    family: 'clicks',   sound: 'lm_clock',      mount: 'wall', at: 1.2, front: true, pendulum: [0.5, 0.06, 0.5], look: 'a little carved wooden cuckoo clock shaped like a house, made to hang on a wall, a tiny bird peeking out' },
        songbirds: { name: 'songbirds',       phrase: 'the chirping songbirds',      family: 'critters', sound: 'lm_birds',      stand: 'post', swing: 0.05, look: 'two little songbirds at a wooden bird feeder that hangs from a loop' },
        beacon:    { name: 'beacon',          phrase: 'the singing beacon',          family: 'beeps',    sound: 'lm_beacon',     look: 'a tall alien beacon pillar with a spinning ring of light on top' }
    },

    gags: {
        robot:     { name: 'a confused robot',    sound: 'gag_robot',     line: 'Does not compute! Dead end detected. Please turn around.', look: 'a confused boxy robot with a dented head, question-mark-shaped antenna and big round eyes', home: { set: 'charger', name: 'the charging station' } },
        astronaut: { name: 'a sleepy astronaut',  sound: 'gag_snore',     line: 'Zzz... five more orbits... Oh! Wrong way, space cadet.',   look: 'a sleepy astronaut floating in a white space suit, helmet visor up, yawning, holding a pillow', home: { set: 'door', name: 'the crew cabin door' } },
        blob:      { name: 'an alien blob',       sound: 'gag_blob',      line: 'The alien blob wobbles in its goo and blinks its one big eye. There is no way through here.',   look: 'a cute wobbly green alien blob with one big eye and a little smile', home: { set: 'pool', name: 'the goo pool', fill: '#7ad04a' } },
        spacecat:  { name: 'a space cat',         sound: 'gag_cat',       line: 'The space cat swishes its tail. It has knocked everything off this shelf already, so nothing is left here.', look: 'a smug grey cat in a little space helmet floating upside down', home: { set: 'shelf', name: "the cat's shelf" } },
        tourist:   { name: 'a lost alien tourist', sound: 'gag_tourist',  line: 'Excuse me, is this the way to Earth? No? Me neither!',    look: 'a lost purple alien tourist with four arms, a sun hat, a camera and a folded map', home: { set: 'kiosk', name: 'the map board' } },
        drone:     { name: 'a cleaning drone',    sound: 'gag_drone',     line: 'Beep boop! Floor wet. Dead end. Please use another corridor.', look: 'a small round cleaning drone with a mop and a tiny yellow warning light', home: { set: 'door', name: 'the cleaning cupboard', with: ['cones'] } },
        slug:      { name: 'a grumpy space slug', sound: 'gag_slug',      line: 'The grumpy space slug frowns and slowly turns its back on you. Nothing is down here but slime.',               look: 'a grumpy fat purple space slug with eye stalks, frowning', home: { set: 'pool', name: 'the slime pool', fill: '#b07ad8' } },
        dancebot:  { name: 'a dancing robot',     sound: 'gag_dancebot',  line: 'Dance break! Wrong way, but nice moves. Now back you go!',   look: 'a cheerful dancing robot mid-move with flashing disco lights on its chest', home: { set: 'stage', name: 'the dance floor', disco: true } },
        bubbles:   { name: 'a little alien',      sound: 'gag_bubbles',   line: 'Hee hee! Bubbles! But no way through. Bye!',                 look: 'a little green alien with antennae blowing a big shiny bubble from a wand', home: { set: 'tub', name: 'the bubble tub' } },
        miner:     { name: 'an asteroid miner',   sound: 'gag_miner',     line: 'Nothing here but rocks, pal. I should know. Back you go.',   look: 'a burly asteroid miner in an orange space suit with a helmet lamp and a pickaxe on his shoulder', home: { set: 'shaft', name: 'the old mine shaft' } },
        hologram:  { name: 'a glitchy hologram',  sound: 'gag_hologram',  line: 'Wel-wel-welcome! This-this corridor is closed. Turn around!', look: 'a glitchy blue hologram of a smiling tour guide with a pointer, flickering', home: { set: 'pad', name: 'the hologram pad' } },
        spacegoat: { name: 'a space goat',        sound: 'gag_goat',      line: 'The space goat stamps a hoof in the air. Even in space, this spot is all its own. There is no way through.',          look: 'a grumpy white goat wearing a round space helmet, floating a little', home: { set: 'pen', name: 'the goat pen' } },
        neighbour: { name: 'a friendly neighbour', sound: 'gag_neighbour', line: 'Oh, welcome home! But that\'s my garden shed. Your house is the other way!', look: 'a friendly old neighbour lady in a sun hat and gardening gloves holding a watering can', home: { set: 'door', name: 'the garden shed', with: ['planter'] } }
    },

    sights: {
        // setting (js/maze/decorator.js settingOf; its size and room make sense for what it is): 'room' a
        // room the size of a cell seen through its doorway, furnished in 3D as its `room` (js/render/kit.js ROOMS); 'yard' a
        // yard of open ground with low walls round it; 'view' something big out on the open ground at its real size, seen
        // over a low wall. `floor`: the room's or the yard's own floor (assets/tex/<theme>/floor-<floor>). build: made in 3D
        // by the kit instead of a picture (js/render/kit.js BUILDS); support: what the kit builds round its single-subject
        // picture (SUPPORTS: the spinner's gyro rings, the satellite's work stand, the cart's rails, the tree house's tree).
        rocket:    { setting: 'view', name: 'rocket',          phrase: 'past the big rocket',        sound: 'sight_steam',  build: 'rocket', look: 'a tall white and red rocket standing on its launch pad (no steam drawn)', fx: 'steam', place: 'exit' },   // only out by the launch pads
        control:   { setting: 'room', room: 'control', floor: 'mat', name: 'mission control', phrase: 'past mission control',       sound: 'sight_beeps',  look: 'a mission control desk with glowing screens, buttons and a big round world map screen on a stand (no text)' },
        fueltruck: { setting: 'view', name: 'fuel truck',      phrase: 'past the fuel truck',        sound: null,           look: 'a chunky striped fuel truck with a hose reaching to a tank' },
        spinner:   { setting: 'yard', floor: 'mat', name: 'training spinner', phrase: 'past the training spinner', sound: 'sight_whirr',  support: 'gyro', look: 'a happy astronaut strapped into a padded training seat, waving' },
        satellite: { setting: 'room', room: 'workshop', floor: 'grating', name: 'satellite',       phrase: 'past the new satellite',     sound: null,           support: 'workstand', look: 'a shiny gold-foil satellite with blue solar panels' },
        earth:     { setting: 'room', room: 'control', floor: 'glass', name: 'Earth screen',    phrase: 'past the big Earth screen',  sound: null,           look: 'a big round viewing screen on a metal stand showing the blue Earth with swirling clouds' },
        garden:    { setting: 'room', room: 'garden', floor: 'mat', name: 'space garden',    phrase: 'past the space garden',      sound: 'sight_drip',   look: 'a hydroponic garden: lettuces, tomatoes and strawberries growing in glowing tubes' },
        robotarm:  { setting: 'room', room: 'workshop', floor: 'grating', name: 'robot arm',       phrase: 'past the robot arm',         sound: 'sight_whirr',  look: 'a big jointed white robot arm holding a toolbox' },
        pods:      { setting: 'room', room: 'bunks', floor: 'mat', name: 'sleeping pods',   phrase: 'past the sleeping pods',     sound: 'sight_snore',  look: 'three upright sleeping pods with cosy sleeping bags and little reading lights' },
        treadmill: { setting: 'room', room: 'gym', floor: 'grating', name: 'space gym',       phrase: 'past the space gym',         sound: null,           look: 'an astronaut treadmill with elastic straps and a water bottle floating beside it' },
        minecart:  { setting: 'yard', floor: 'grating', name: 'mining cart',     phrase: 'past the mining cart',       sound: 'sight_clank',  support: 'rails', look: 'a mining cart full of glowing blue ore' },
        bigcrystal:{ setting: 'view', name: 'giant crystal',   phrase: 'past the giant crystal',     sound: 'sight_shimmer', look: 'a huge glowing purple crystal growing from rock' },
        probe:     { setting: 'yard', floor: 'rock', name: 'old probe',       phrase: 'past the old space probe',   sound: null,           support: 'rubble', look: 'an old crashed space probe lying tilted, its antenna bent' },
        drill:     { setting: 'view', name: 'mining drill',    phrase: 'past the mining drill',      sound: 'sight_whirr',  look: 'a big yellow mining drill machine with a spiral drill bit' },
        floatrocks:{ setting: 'view', name: 'floating rocks',  phrase: 'past the floating rocks',    sound: null,           support: 'crater', look: 'a small rock floating in the air, glowing underneath' },
        statues:   { setting: 'view', name: 'stone heads',     phrase: 'past the giant stone heads', sound: null,           look: 'two giant ancient alien stone heads with long faces and glowing eyes, mossy' },
        pillars:   { setting: 'yard', floor: 'crystal', name: 'glowing pillars', phrase: 'past the glowing pillars',   sound: 'sight_hum',    look: 'carved alien stone pillars with glowing spiral patterns (no letters)' },
        flowers:   { setting: 'yard', floor: 'moss', name: 'alien flowers',   phrase: 'past the alien flowers',     sound: 'sight_shimmer', look: 'tall glowing alien flowers shaped like bells and spirals, teal and pink' },
        oldship:   { setting: 'view', name: 'old alien ship',  phrase: 'past the old alien ship',    sound: null,           look: 'an ancient crashed alien spaceship, smooth and shell-shaped, overgrown with glowing vines' },
        orb:       { setting: 'view', name: 'floating orb',    phrase: 'past the floating orb',      sound: 'sight_hum',    build: 'orb', look: 'a big floating golden orb above a stone plinth with rings around it' },
        picnic:    { setting: 'yard', floor: 'lawn', name: 'picnic',          phrase: 'past the picnic',            sound: null,           support: 'blanket', look: 'a wicker picnic basket with its lid open, full of sandwiches, a bottle of lemonade and a little cake' },
        treehouse: { setting: 'view', name: 'tree house',      phrase: 'past the tree house',        sound: 'sight_leaves', support: 'tree', look: 'a cosy wooden tree house cabin on its little platform' },
        balloons:  { name: 'welcome balloons', phrase: 'past the welcome balloons', sound: null,           build: 'balloons', look: 'a bunch of colourful balloons tied to a garden gate with streamers' },
        mailbox:   { setting: 'yard', floor: 'gravel', name: 'mailbox',         phrase: 'past the mailbox',           sound: null,           look: 'a red mailbox on a post with a parcel sitting on top' },
        swing:     { setting: 'yard', floor: 'lawn', name: 'swing set',       phrase: 'past the swing set',         sound: 'sight_creak',  look: 'a garden swing set with two swings and a little slide' }
    },

    props: {
        fueltank: { look: 'a tall white fuel tank on legs with pipes and a little ladder', h: 4.2 },
        supplycrates: { look: 'a stack of white and orange supply crates', h: 1.6 },
        floodlight: { look: 'a tall floodlight tower with four bright lamps on top', h: 6 },
        cones: { look: 'three orange traffic cones beside a short striped barrier', h: 0.9 },
        plant: { look: 'a potted space plant with big glowing leaves in a white pot', h: 1.7 },
        locker: { look: 'a white storage locker with a little round window and a blue light', h: 2.1 },
        helperbot: { look: 'a small round friendly helper robot on wheels', h: 1 },
        crate: { look: 'a white supply crate with blue stripes and handles', h: 0.9 },
        crystalrock: { look: 'a grey rock with glowing purple crystals growing out of it', h: 1.6 },
        spaceboulder: { look: 'a big cratered grey space boulder', h: 1.8 },
        lamppole: { look: 'a mining lamp pole with a bright lamp and a cable', h: 3.6 },
        toolrack: { look: 'a metal rack of spare drill bits, pickaxes and tools', h: 1.5 },
        alienplant: { look: 'a tall alien plant with glowing blue bulbs on curly stems', h: 2.8 },
        brokenpillar: { look: 'a broken carved alien stone pillar with glowing teal spirals', h: 2.4 },
        alienmush: { look: 'a cluster of giant spotted alien mushrooms, pink and orange', h: 1.8 },
        crystalspire: { look: 'a slim glowing teal crystal spire on a rock', h: 3.2 },
        tree: { look: 'a round leafy garden tree', h: 5.2 },
        flowerbush: { look: 'a flowering bush with pink and white flowers', h: 1.3 },
        bench: { look: 'a wooden garden bench', h: 1 },
        birdbath: { look: 'a stone bird bath with a little robin standing on its edge', h: 1.2 }
    },

    areas: {
        launch: {
            name: 'The Launch Base',
            layout: 'lanes',          // roads and paths (js/maze/generator.js STYLES)
            music: 'space_launch',
            look: {
                outdoor: true, border: { style: 'barrier', wall: 'b' }, floor: 'reddust', fog: '#f2c9a0', sun: '#fff1dc', sky: '#ffcf9e', ground: '#8a5a3a', particles: 'dust',
                // The maze kit (js/render/kit.js): Lanes between stacked shipping containers, hazard-striped barriers, concrete pads, floodlights.
                kit: {
                    atmosphere: { fill: '#5281d7', pool: '#ffcc7c', strength: 0.35, scale: 0.41, skyTint: '#ffdac3', horizonHeight: 0.092 },
                    finish: { edge: 'paint', inlay: 'pad', accent: '#f8ad55' },
                    // the open launch field and stacks of containers beside the paths (js/render/kit.js groundOf)
                    grounds: { share: 0.45, dress: ['crates', 'barrels', 'cones'], dressChance: 0.35 },
                    overlook: { style: 'guard', kind: 'rail', h: 1.1 }, outside: { blend: { mat: 'space/floor-gravel', tile: 3.3, amount: 0.52 }, ground: 'space/floor-reddust', y: -0.03, tile: 4 },   // low barriers: the launch site beyond
                    // the launch field round it (js/render/land.js): desert scrub and red rocks, fences, fuel tanks and
                    // floodlight masts, mesas and low red hills toward the haze (no radar dishes: the radar is a landmark)
                    land: { scene: 'spaceport', near: { scrub: 4, stones: 2, boulder: 1 }, band: { scrub: 6, boulder: 3, stones: 3, slab: 0.8, fence: 1, tank: 0.6, mast: 0.6 }, far: { mesa: 1 }, hills: { h: 3.2 }, dense: 0.42,
                        rock: 'space/mat-asteroid', rockTint: '#f0a070', rockTopTex: 'space/floor-reddust', rockTopTint: '#d8a080', scrub: '#7a7a42', scrub2: '#8a6a3c', concrete: 'space/floor-concrete', metal: 'space/mat-metal', stripe: '#d8692c' },
                    exit: 'open', beyond: { ground: 'space/floor-concrete', y: -0.06, groundTile: 4, len: 6, at: 6 },   // out onto the pad where your rocket stands
                    wall: { detail: 'freight', mat: 'space/mat-container', h: 5.0, tile: 2.5 },
                    // its rooms (mission control, the clean room): a container fitted out inside, panelled, a ceiling of lights
                    room: { wall: 'space/mat-panels', wallTile: 3.2, ceil: 'space/ceil-station', light: 'panel', h: 3.0 },
                    floor: { mat: 'space/floor-concrete', tile: 2 },
                    plaza: { mat: 'space/floor-concrete', tile: 3 },
                    trim: { mat: 'space/mat-barrier', h: 0.45, d: 0.2, tile: 1 },
                    ribs: { mat: 'space/mat-metal', every: 6, w: 0.18, d: 0.1, tile: 1 },
                    stone: 'space/mat-metal', crate: 'space/mat-supplycrate', barrel: 'space/mat-drum', barrelTop: '#5a6a7a', door: { color: '#9aa6b4', metal: true },
                    lamp: 'post', props: ['crates', 'barrels', 'cones'],
                    light: { sky: '#ffe2c4', ground: '#8a5a3a', sun: { dir: [0.4, 0.7, -0.5], color: '#fff1dc', k: 0.8 }, lamp: '#fff4e0', lampK: 1.0, range: 7, glow: '#fff6e8', fog: ['#f5a08a', 14, 48] }
                },
                wall: 'a tall wall of white and orange stacked shipping containers with stencilled stripes and rivets (no text)',
                wall2: 'a concrete blast wall with yellow and black hazard stripes, round warning lights and pipes',
                panorama: 'a rocket launch base in the desert at sunrise: a peach and blue sky, two tall rockets on their launch towers far away, a big round radar dish, red mesas and mountains on the horizon.'
            },
            surfaces: ['concrete', 'gravel', 'reddust', 'grating', 'mat'],
            landmarks: ['radar', 'countdown', 'engine', 'console', 'robodog', 'welder', 'vent', 'generator'],
            gags: ['robot', 'drone', 'hologram'],
            sights: ['rocket', 'control', 'fueltruck', 'spinner', 'satellite'],
            props: ['fueltank', 'supplycrates', 'floodlight', 'cones'],
            exit: { name: 'the rocket', phrase: 'the hatch of your rocket', look: 'the open round hatch of a white rocket with a lit-up cabin inside and a little metal stair' },
            treasure: { name: 'a golden star medal' }
        },
        station: {
            name: 'The Space Station',
            layout: 'rings',          // passages that loop round (js/maze/generator.js STYLES)
            music: 'space_station',
            look: {
                outdoor: false, border: { style: 'rail', wall: 'a' }, floor: 'glass', ceilingHeight: 4.4, fog: '#1c2a44', sun: '#dff3ff', sky: '#0b1426', ground: '#1c2a44', particles: 'motes',
                // The maze kit (js/render/kit.js): White padded corridors framed in metal, light panels in the ceiling, supply crates and plants.
                kit: {
                    atmosphere: { fill: '#479bff', pool: '#4ac3ff', strength: 0.4, scale: 0.48, skyTint: '#b6d3ff', lowerSky: true },
                    finish: { edge: 'seam', inlay: 'hub', vault: 'duct', accent: '#64d6ed' },
                    overlook: { style: 'bulkhead', kind: 'window', sill: 0.7, top: 2.6 }, outside: { scene: 'orbit', view: 'space/sky-asteroids' },   // big windows onto space
                    wall: { detail: 'conduit', mat: 'space/mat-panels', h: 3.0, tile: 3.2 },
                    ceiling: { mat: 'space/mat-panels', tile: 3.2 },
                    floor: { mat: 'space/floor-grating', tile: 2 },
                    plaza: { mat: 'space/floor-mat', tile: 2 },
                    trim: { mat: 'space/mat-metal', h: 0.18, d: 0.06, tile: 1 },
                    ribs: { mat: 'space/mat-metal', every: 2, w: 0.24, d: 0.12, tile: 1 },
                    beams: { mat: 'space/mat-metal', every: 2, w: 0.24, h: 0.16, tile: 1 },
                    stone: 'space/mat-metal', crate: 'space/mat-supplycrate', leaf: 'space/mat-gardenhedge', door: { color: '#9aa6b4', metal: true },
                    square: 0.35, lamp: 'panel', lampEvery: 2, props: ['crates', 'planter'],
                    light: { sky: '#b8c8e0', ground: '#2a3448', lamp: '#e8f4ff', lampK: 1.8, range: 6.5, fog: ['#0e1626', 8, 26] }
                },
                wall: 'a space station corridor wall of white padded panels with blue light strips, handrails and little storage hatches',
                wall2: 'a space station wall with a row of round portholes showing stars and a blue planet, between white panels',
                ceiling: 'a space station ceiling of white panels with glowing blue light strips, vents and cable bundles'
            },
            surfaces: ['grating', 'mat', 'glass', 'concrete'],
            landmarks: ['console', 'airlock', 'fountain', 'hamster', 'synth', 'vent', 'typewriter', 'generator'],
            gags: ['astronaut', 'spacecat', 'drone', 'hologram', 'spacegoat'],
            sights: ['earth', 'garden', 'robotarm', 'pods', 'treadmill'],
            props: ['plant', 'locker', 'helperbot', 'crate'],
            exit: { name: 'the docking bay', phrase: 'the docking bay', look: 'a big round docking hatch opening onto a small shuttle, with blinking guide lights' },
            treasure: { name: 'a moon rock' }
        },
        asteroids: {
            name: 'The Asteroid Tunnels',
            layout: 'winding',          // winding paths (js/maze/generator.js STYLES)
            music: 'space_asteroids',
            look: {
                outdoor: true, border: { style: 'rock', wall: 'a' }, floor: 'moondust', fog: '#1a1430', sun: '#cfd8ff', sky: '#140f2a', ground: '#2a2440', particles: 'stars',
                // The maze kit (js/render/kit.js): Rock trenches open to the stars, held up by metal mine props, mining lamps, blue crystals.
                kit: {
                    atmosphere: { fill: '#5ccbea', pool: '#cd99ff', strength: 0.4, scale: 0.59, skyTint: '#cbddff', horizonHeight: 0.052 },
                    finish: { edge: 'shingle', inlay: 'pad', accent: '#94d6f6' },
                    // the open crater floor and rock beside the paths (js/render/kit.js groundOf), boulders along its top
                    grounds: { share: 0.5, canopy: { r: 0.9, n: 3 }, dress: ['boulder', 'boulder', 'crystals'] },
                    overlook: { style: 'cable', kind: 'rail', h: 1.05 }, outside: { blend: { mat: 'space/floor-rock', tile: 6.5, amount: 0.77 }, ground: 'space/floor-moondust', y: -0.03, tile: 4 },   // low rock: the asteroid's surface beyond
                    // the asteroid's surface (js/render/land.js): boulders, craters, rock spires, small glowing crystals
                    // (never tall: the singing crystals are a landmark), ridges toward the haze
                    land: { scene: 'badlands', near: { stones: 3, boulder: 2, crystals: 1 }, band: { boulder: 4, stones: 3, crater: 3, spire: 1.4, crystals: 0.8 }, hills: { h: 3.6, at: 0.45 }, dense: 0.45,
                        rock: 'space/mat-asteroid', glow: '#8fe8ff', glow2: '#bff4ff' },
                    exit: 'open', beyond: { ground: 'space/floor-moondust', y: -0.06, groundTile: 4, len: 5, at: 5 },  // out onto the rock where the escape pod waits
                    wall: { detail: 'geode', mat: 'space/mat-asteroid', h: 3.4, tile: 2.2, rough: 0.16, ragged: 0.45 },
                    floor: { mat: 'space/floor-moondust', tile: 2 },
                    plaza: { mat: 'space/floor-moondust', tile: 2.5 },
                    ribs: { mat: 'space/mat-metal', every: 2, w: 0.22, d: 0.3, tile: 1 },
                    beams: { mat: 'space/mat-metal', every: 2, w: 0.22, h: 0.22, tile: 1 },
                    stone: 'space/mat-metal', rock: 'space/mat-asteroid',
                    lamp: 'post', props: ['crystals', 'boulder'], crystal: '#8fe8ff',
                    light: { sky: '#5a6088', ground: '#1a1628', sun: { dir: [0.3, 0.6, 0.6], color: '#cfd8ff', k: 0.5 }, lamp: '#dfe8ff', lampK: 2.2, range: 7, glow: '#eef4ff', fog: ['#9a80e9', 10, 36] }
                },
                wall: 'asteroid rock wall, grey and brown, with glowing blue crystal veins and metal mining supports',
                wall2: 'asteroid rock with a mining scaffold of metal beams, lamps and cables bolted to it',
                panorama: 'deep space seen from an asteroid field: a starry purple and blue nebula, a big ringed planet, tumbling asteroids, a distant comet with a glowing tail.'
            },
            surfaces: ['rock', 'crystal', 'moondust', 'grating'],
            landmarks: ['conveyor', 'drips', 'choir', 'thrusters', 'beacon', 'welder', 'radar', 'jelly'],
            gags: ['miner', 'slug', 'robot', 'blob'],
            sights: ['minecart', 'bigcrystal', 'probe', 'drill', 'floatrocks'],
            props: ['crystalrock', 'spaceboulder', 'lamppole', 'toolrack'],
            exit: { name: 'the escape pod', phrase: 'the shiny escape pod', look: 'a round shiny escape pod with its door open and a soft light inside' },
            treasure: { name: 'a giant space crystal' }
        },
        ruins: {
            name: 'The Alien Ruins',
            layout: 'halls',          // long halls with rooms off them (js/maze/generator.js STYLES)
            music: 'space_ruins',
            look: {
                outdoor: true, border: { style: 'stone', wall: 'a' }, floor: 'moss', fog: '#5a3d7a', sun: '#ffe6ff', sky: '#7a5ab0', ground: '#3a2a50', particles: 'fireflies',
                // The maze kit (js/render/kit.js): Carved alien stone walls, hexagon-paved plazas, glowing orb posts, broken columns, pink crystals.
                kit: {
                    atmosphere: { fill: '#48e9ef', pool: '#fb84cb', strength: 0.43, scale: 0.7, skyTint: '#ffe4f8', horizonHeight: 0.092 },
                    finish: { edge: 'bloom', inlay: 'mosaic', accent: '#dc98ec' },
                    // open mossy courts and blocks of ruined stone beside the paths (js/render/kit.js groundOf)
                    grounds: { share: 0.5, dress: ['pillar', 'pillar', 'crystals', 'boulder'] },
                    overlook: { style: 'inlay', kind: 'rail', h: 1.05 }, outside: { blend: { mat: 'space/floor-gravel', tile: 4.6, amount: 0.35 }, ground: 'space/floor-moss', y: -0.03, tile: 4 },   // broken walls: the alien valley beyond
                    // the alien valley (js/render/land.js): glowing curly plants, giant mushrooms, broken columns and bits of
                    // old wall, mossy rocks, small pink crystals, rolling hills toward the haze
                    land: { scene: 'sanctuary', near: { alienplant: 4, stones: 2, crystals: 1, column: 1 }, band: { alienplant: 3, mushroom: 3, column: 2, ruin: 1.2, boulder: 2, crystals: 0.8 }, hills: { h: 3 }, dense: 0.38,
                        stone: 'space/mat-alienstone', rock: 'space/mat-asteroid', rockTint: '#b89ad0', leaf: '#3fc8b0', leaf2: '#5a6ad8', stalk: '#3a7a8a', stem: '#d8d0e8', cap: '#c45ad8', cap2: '#6a7ae8', glow: '#ff8ae0', glow2: '#7ff0e0' },
                    exit: 'none',   // the portal is its own gateway
                    // built in 3D (js/render/world.js buildPortal), not its picture: a carved ring, its swirl turning;
                    // asleep, with no swirl, until its stone is set in it (data/errands.js exit.bar 'portal')
                    portal: { ring: 'space/mat-alienstone', glow: '#7ff0e0', stone: '#ff8ae0', dark: '#140c22', deep: '#1c2a5a' },
                    wall: { detail: 'relic', mat: 'space/mat-alienstone', h: 3.2, tile: 2.4, ragged: 0.25 },
                    floor: { mat: 'space/floor-moss', tile: 2 },
                    plaza: { mat: 'space/mat-alienfloor', tile: 3 },
                    trim: { mat: 'space/mat-alienstone', h: 0.3, d: 0.16, tile: 1.2 },
                    stone: 'space/mat-alienstone', rock: 'space/mat-alienstone',
                    lamp: 'orb', props: ['pillar', 'crystals'], crystal: '#ff8ae0',
                    light: { sky: '#9a86c8', ground: '#2a1e3a', sun: { dir: [-0.5, 0.55, 0.4], color: '#ffd8f0', k: 0.45 }, lamp: '#7ff0e0', lampK: 2.0, range: 6.5, glow: '#9ffff0', halo: '#60f0e0', fog: ['#aa79c1', 12, 40] }
                },
                wall: 'ancient alien stone wall, smooth and purple-grey, carved with glowing teal spiral and wave patterns (no letters)',
                wall2: 'a wall of glowing alien plants: tall blue leaves, pink bell flowers and curly vines that light up',
                panorama: 'an alien world at dusk: a violet and teal sky with two moons and a ringed planet, floating islands with waterfalls, tall spiral towers of ancient ruins, glowing forests far away.'
            },
            surfaces: ['moss', 'goo', 'rock', 'crystal', 'reddust'],
            landmarks: ['birds', 'geyser', 'choir', 'frogs', 'goopool', 'beacon', 'jelly', 'forcefield'],
            gags: ['blob', 'tourist', 'bubbles', 'slug'],
            sights: ['statues', 'pillars', 'flowers', 'oldship', 'orb'],
            props: ['alienplant', 'brokenpillar', 'alienmush', 'crystalspire'],
            exit: { name: 'the ancient portal', phrase: 'the glowing ancient portal', look: 'a tall ancient stone ring portal with swirling glowing blue light inside' },
            treasure: { name: 'an alien egg' }
        },
        home: {
            name: 'Home',
            layout: 'lanes',          // roads and paths (js/maze/generator.js STYLES)
            music: 'space_home',
            look: {
                outdoor: true, border: { style: 'hedge', wall: 'a' }, floor: 'lawn', fog: '#ffd9b0', sun: '#fff0d8', sky: '#ffbfa0', ground: '#4a7a3a', particles: 'butterflies',
                // The maze kit (js/render/kit.js): A back-garden hedge maze at sunset: flowering privet, brick edging and patios, garden lamps.
                kit: {
                    atmosphere: { fill: '#83bbff', bounce: 0.12, pool: '#ffbb72', strength: 0.52, scale: 0.78, skyTint: '#cedfff', horizonHeight: 0.092 },
                    finish: { edge: 'petals', inlay: 'garden', accent: '#f9ac72' },
                    // open lawns and clipped hedge blocks beside the paths (js/render/kit.js groundOf)
                    grounds: { share: 0.45, dress: ['bush'], dressChance: 0.45 },
                    overlook: { style: 'picket', kind: 'rail', h: 1.05 }, outside: { blend: { mat: 'space/floor-moss', tile: 3.9, amount: 0.46 }, ground: 'space/floor-lawn', y: -0.03, tile: 3 },   // low hedge: the garden beyond
                    // the gardens round it (js/render/land.js): leafy trees, shrubs, flowerbeds, hedges and picket fences,
                    // a garden shed or two; houses with lit windows and gentle hills toward the haze
                    land: { scene: 'village', near: { bush: 4, flowers: 3 }, band: { tree: 4, bush: 4, flowers: 2, hedge: 1.2, picket: 1.2, shed: 0.3 }, far: { house: 1 }, farChance: 0.4, hills: { h: 2.4 }, dense: 0.4,
                        crown: 'space/mat-gardenhedge', crownTint: '#e8f0d0', crownTint2: '#c8e0b0', bush: 'space/mat-gardenhedge', bushTint: '#d8ecc0', bushTint2: '#f0f8d8', bark: '#6a5038',
                        wood: 'space/floor-boards', woodTint: '#c8b8a8', roof: '#8a4a3a', walls: ['#efe0c8', '#e0cfb0', '#cfdde6', '#f0d8c8'], brick: 'space/mat-bricks', door: '#4f7fa8' },
                    wall: { detail: 'rose', mat: 'space/mat-gardenhedge', h: 3.0, tile: 1.5, hedge: true },
                    floor: { mat: 'space/floor-lawn', tile: 2 },
                    plaza: { mat: 'space/mat-bricks', tile: 2 },
                    trim: { mat: 'space/mat-bricks', h: 0.14, d: 0.14, tile: 1 },
                    stone: 'space/mat-bricks', leaf: 'space/mat-gardenhedge', door: { color: '#4f7fa8' },   // a painted shed door
                    lamp: 'post', props: ['topiary', 'planter'],
                    light: { sky: '#ffd8c0', ground: '#3a4a2a', sun: { dir: [0.6, 0.45, -0.3], color: '#ffd0a0', k: 0.75 }, lamp: '#ffc890', lampK: 1.6, range: 7, fog: ['#f78a5b', 12, 44] }
                },
                wall: 'a tall neat garden hedge with roses and little white flowers',
                wall2: 'a wooden garden fence painted pale blue with sunflowers, bird houses and climbing beans',
                panorama: 'a hometown at golden sunset: a pink and orange sky, cosy houses with lit windows and chimneys, big leafy trees, a park where a small rocket has landed far away.'
            },
            surfaces: ['lawn', 'puddles', 'boards', 'gravel', 'mat'],
            landmarks: ['dog', 'sprinkler', 'windchime', 'icecream', 'crickets', 'cuckoo', 'songbirds', 'fountain'],
            gags: ['neighbour', 'robot', 'dancebot', 'bubbles'],
            sights: ['picnic', 'treehouse', 'balloons', 'mailbox', 'swing'],
            props: ['tree', 'flowerbush', 'bench', 'birdbath'],
            exit: { name: 'your front door', phrase: 'your own front door', look: 'the front door of a cosy house, open, warm light inside, a welcome mat and flower pots (no writing)' },
            treasure: { name: 'a jar of cookies' }
        }
    },

    chest: { look: 'a glowing silver space supply crate with its lid open and soft light and stars spilling out' },

    /** Things a quest asks you to find, carry or deliver (see pirate.js). */
    items: {
        medal:    { name: 'the golden star medal', short: 'Star Medal',  h: 0.55, look: 'a gold star-shaped medal hanging from a red and white ribbon' },
        moonrock: { name: 'the moon rock',         short: 'Moon Rock',   h: 0.5,  look: 'a grey moon rock with sparkly bits inside a small glass display case' },
        crystal:  { name: 'the space crystal',     short: 'Space Crystal', h: 0.6, look: 'a glowing violet space crystal cluster about the size of a melon' },
        egg:      { name: 'the alien egg',         short: 'Alien Egg',   h: 0.45, look: 'a speckled teal alien egg with softly glowing spots, standing upright on its rounded bottom' },
        cookies:  { name: 'the jar of cookies',    short: 'Cookie Jar',  h: 0.55, look: 'a glass jar full of chocolate-chip cookies with a red lid' },
        snacks:   { name: 'the space snacks',      short: 'Space Snacks', h: 0.5, plural: true, look: 'a shiny silver lunchbox with a rocket sticker, a sandwich and a banana peeking out' },
        keycard:  { name: 'the keycard',           short: 'Keycard',     h: 0.45, look: 'a glowing blue keycard on a striped lanyard' },
        battery:  { name: 'the power cell',        short: 'Power Cell',  h: 0.6,  look: 'a big glowing green battery cell with silver metal caps' },
        wrench:   { name: 'the big wrench',        short: 'Big Wrench',  h: 0.65, look: 'a big chunky wrench with an orange rubber handle' },
        helmet:   { name: 'the space helmet',      short: 'Helmet',      h: 0.6,  look: 'a round white space helmet with a gold visor' },
        parcel:   { name: 'the parcel',            short: 'Parcel',      h: 0.5,  look: 'a small cardboard parcel tied with string, with a gold star sticker' }
    },

    host: { id: 'nova', name: 'Commander Nova', h: 1.8, look: 'Commander Nova, a friendly astronaut commander with warm brown skin, short silver hair and a white-and-orange space suit with a round patch, helmet off under one arm, standing whole from head to boots, waving' }
};

/**
 * Places data (from the earlier Wayfinder experiment; unused by the game): each area's named places, joined by passages (js/world). Same fields as
 * NMM.Themes.pirate.places: name, `lm` (its own landmark sound, heard through its doorways), `sights`, floor,
 * the line said on first walking in, `start` / `exit`; `items` are the things a quest here can ask for.
 * Every place in an area has its own landmark, so no two places sound alike.
 */
NMM.Themes.space.places = {
    launch: {
        items: ['medal', 'helmet', 'wrench', 'keycard'],
        rooms: {
            pad:      { name: 'The Launch Pad',    lm: 'countdown', sights: ['rocket'],    floor: 'concrete', exit: true, say: 'The countdown beeps beside a tall rocket on its pad.' },
            control:  { name: 'Mission Control',   lm: 'console',   sights: ['control'],   floor: 'mat', start: true, say: 'Screens glow and the computer beeps. This is mission control!' },
            radar:    { name: 'Radar Hill',        lm: 'radar',     sights: [],            floor: 'gravel', start: true, say: 'A big radar dish pings as it turns to the sky.' },
            fuel:     { name: 'The Fuel Depot',    lm: 'generator', sights: ['fueltruck'], floor: 'concrete', exit: true, say: 'A generator hums while the fuel truck fills a tank.' },
            engine:   { name: 'The Engine Stand',  lm: 'engine',    sights: [],            floor: 'concrete', exit: true, say: 'A rocket engine rumbles on its test stand. Feel it shake!' },
            workshop: { name: 'The Workshop',      lm: 'welder',    sights: ['satellite'], floor: 'grating', say: 'A robot welder sparks beside a shiny new satellite.' },
            dogrun:   { name: 'The Dog Run',       lm: 'robodog',   sights: [],            floor: 'reddust', start: true, say: 'A silver robot dog wags its antenna tail. Woof beep!' },
            training: { name: 'The Training Yard', lm: 'vent',      sights: ['spinner'],   floor: 'mat', say: 'Cool air whooshes from a vent by the training spinner.' }
        }
    },
    station: {
        items: ['moonrock', 'snacks', 'keycard', 'battery'],
        rooms: {
            bridge:  { name: 'The Bridge',       lm: 'console',    sights: ['earth'],     floor: 'glass', start: true, say: 'The computer beeps, and a big window shows the blue Earth.' },
            airlock: { name: 'The Airlock',      lm: 'airlock',    sights: ['robotarm'],  floor: 'grating', exit: true, say: 'The airlock hisses. A big robot arm holds a toolbox.' },
            garden:  { name: 'The Space Garden', lm: 'fountain',   sights: ['garden'],    floor: 'mat', start: true, say: 'A fountain splashes by strawberries growing in glowing tubes.' },
            hamster: { name: 'Hamster Corner',   lm: 'hamster',    sights: [],            floor: 'mat', say: 'A space hamster in a tiny helmet runs round its wheel.' },
            lounge:  { name: 'The Music Lounge', lm: 'synth',      sights: [],            floor: 'glass', say: 'Space music plays from a jukebox robot. Time to dance!' },
            bunks:   { name: 'Crew Quarters',    lm: 'vent',       sights: ['pods'],      floor: 'mat', start: true, say: 'A vent whooshes softly by the cosy sleeping pods.' },
            cargo:   { name: 'The Cargo Bay',    lm: 'typewriter', sights: [],            floor: 'concrete', exit: true, say: 'A little robot clacks on a keyboard, counting crates.' },
            gym:     { name: 'The Power Gym',    lm: 'generator',  sights: ['treadmill'], floor: 'grating', say: 'Run on the treadmill and the generator hums along!' }
        }
    },
    asteroids: {
        items: ['crystal', 'battery', 'wrench', 'helmet'],
        rooms: {
            mine:   { name: 'The Ore Mine',      lm: 'conveyor',  sights: ['minecart'],   floor: 'grating', start: true, say: 'The conveyor clatters, and a mine cart glows with blue ore.' },
            ice:    { name: 'The Ice Hollow',    lm: 'drips',     sights: [],             floor: 'rock', say: 'Drip, drip. A big ice crystal drips into a frozen puddle.' },
            choir:  { name: 'The Crystal Choir', lm: 'choir',     sights: ['bigcrystal'], floor: 'crystal', say: 'Crystals sing softly round one giant glowing crystal.' },
            dock:   { name: 'Thruster Dock',     lm: 'thrusters', sights: [],             floor: 'grating', exit: true, say: 'Puff, puff! Little thrusters test a tiny satellite.' },
            beacon: { name: 'Beacon Point',      lm: 'beacon',    sights: [],             floor: 'moondust', exit: true, say: 'A tall beacon sings and spins its ring of light.' },
            repair: { name: 'The Repair Yard',   lm: 'welder',    sights: ['drill'],      floor: 'rock', say: 'A welding robot fixes a big yellow mining drill.' },
            radar:  { name: 'Radar Rock',        lm: 'radar',     sights: ['probe'],      floor: 'rock', start: true, say: 'A radar dish pings beside an old crashed space probe.' },
            jelly:  { name: 'Jellyfish Crater',  lm: 'jelly',     sights: ['floatrocks'], floor: 'moondust', start: true, say: 'A glowing jellyfish drifts past rocks floating in the air.' }
        }
    },
    ruins: {
        items: ['egg', 'crystal', 'snacks', 'helmet'],
        rooms: {
            nest:    { name: 'The Nest Tree',      lm: 'birds',      sights: ['flowers'], floor: 'moss', start: true, say: 'Fluffy alien birds chirp among tall glowing flowers.' },
            springs: { name: 'Steam Springs',      lm: 'geyser',     sights: [],          floor: 'rock', say: 'Pssshh! A warm geyser puffs steam up into the sky.' },
            temple:  { name: 'The Crystal Temple', lm: 'choir',      sights: ['pillars'], floor: 'crystal', say: 'Crystals sing between carved pillars with glowing spirals.' },
            hollow:  { name: 'Frog Hollow',        lm: 'frogs',      sights: [],          floor: 'goo', say: 'Boing, boing! Three-eyed frogs bounce on a big mushroom.' },
            goo:     { name: 'The Goo Pool',       lm: 'goopool',    sights: ['oldship'], floor: 'goo', start: true, say: 'Green goo bubbles beside an old alien ship covered in vines.' },
            plaza:   { name: 'Orb Plaza',          lm: 'beacon',     sights: ['orb'],     floor: 'rock', exit: true, say: 'A beacon sings, and a golden orb floats above its stone.' },
            glade:   { name: 'Jelly Glade',        lm: 'jelly',      sights: [],          floor: 'moss', start: true, say: 'A glowing jellyfish floats by, trailing its long ribbons.' },
            gate:    { name: 'The Head Gate',      lm: 'forcefield', sights: ['statues'], floor: 'reddust', exit: true, say: 'A force field buzzes between two giant stone heads.' }
        }
    },
    home: {
        items: ['cookies', 'parcel', 'snacks', 'medal'],
        rooms: {
            yard:      { name: 'The Dog Yard',       lm: 'dog',       sights: [],            floor: 'lawn', say: 'Woof! A happy dog wags its tail. Welcome home!' },
            lawn:      { name: 'Sprinkler Lawn',     lm: 'sprinkler', sights: ['swing'],     floor: 'lawn', start: true, say: 'The sprinkler sprays the grass beside the swing set.' },
            porch:     { name: 'The Front Porch',    lm: 'windchime', sights: ['balloons'],  floor: 'boards', exit: true, say: 'Wind chimes tinkle, and balloons bob on the garden gate.' },
            corner:    { name: 'Ice Cream Corner',   lm: 'icecream',  sights: ['mailbox'],   floor: 'gravel', start: true, say: 'The ice cream van plays its tune beside the red mailbox.' },
            meadow:    { name: 'Cricket Meadow',     lm: 'crickets',  sights: ['picnic'],    floor: 'lawn', start: true, say: 'Crickets chirp around a picnic blanket. Is that cake?' },
            path:      { name: 'The Garden Path',    lm: 'cuckoo',    sights: [],            floor: 'puddles', exit: true, say: 'Tick tock! A cuckoo clock peeks out over the puddles.' },
            treehouse: { name: 'The Tree House',     lm: 'songbirds', sights: ['treehouse'], floor: 'mat', say: 'Songbirds chirp at their feeder by the cosy tree house.' },
            patio:     { name: 'The Fountain Patio', lm: 'fountain',  sights: [],            floor: 'gravel', say: 'A fountain splashes softly among the garden plants.' }
        }
    }
};

/**
 * Wayfinder folk (see NMM.Themes.pirate.folk): `hi` starts everything they say, `chat` is what they say when they
 * have nothing to tell you, `lost` is a thing they like to lose (a quest can ask you to find it for them).
 */
NMM.Themes.space.folk = {
    robot:     { hi: 'Beep boop! Hello, human!', chat: 'Does not compute! Oh wait, it does. Hi!', lost: 'battery' },
    astronaut: { hi: 'Zzz... oh! Hello there!',  chat: 'Five more orbits, then I will get up.', lost: 'helmet' },
    blob:      { hi: 'The alien blob wobbles.', chat: 'It wobbles some more. That means have a nice day!' },
    spacecat:  { hi: 'The space cat looks at you, then looks away.', chat: 'It knocks a star off the shelf. Oops.' },
    tourist:   { hi: 'Hello! Lovely planet!',    chat: 'Say cheese! I take pictures of everything.', lost: 'snacks' },
    drone:     { hi: 'Beep beep! Wet floor!',    chat: 'Swish, swish. I love a shiny floor.', lost: 'keycard' },
    slug:      { hi: 'The grumpy space slug frowns.', chat: 'It slides off fast. Well, fast for a slug.' },
    dancebot:  { hi: 'Boogie beep boop!',        chat: 'Spin, step, wiggle! Want to dance?', lost: 'medal' },
    bubbles:   { hi: 'Hee hee! Hi!',             chat: 'Look! This bubble is bigger than me!' },
    miner:     { hi: 'Howdy, space pal!',        chat: 'Dig, dig, dig. Ooh, a shiny one!', lost: 'crystal' },
    hologram:  { hi: 'Wel-wel-welcome!',         chat: 'Please en-en-enjoy your stay!' },
    spacegoat: { hi: 'The space goat taps its helmet.', chat: 'It munches some space grass. Yum.' },
    neighbour: { hi: 'Oh, hello, dear!',         chat: 'My tomatoes are growing lovely this year.', lost: 'parcel' }
};
