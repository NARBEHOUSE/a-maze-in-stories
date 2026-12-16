/**
 * NARBE A Maze In Stories - Pirate Adventure theme.
 *
 * Sounds are the landmarks. Every `sound` / `step` id is a file in assets/sound (CC0 recordings or sounds made
 * by tools/make-sounds.cjs; CREDITS.md). Every item's `look` describes its painted picture (tools/art-jobs.cjs); art files
 * follow a naming rule (js/assets.js). The game still plays when a file is missing (speech carries everything).
 *
 *   surfaces  - floors; `group` marks surfaces that sound alike (Hard puts them together)
 *   landmarks - one looping sound at a junction; `family` marks look-alike sounds
 *   gags      - who you bump into at a dead end, and what they say
 *   sights    - travel scenes in niches along the way ("past the fishing boats")
 *   areas     - the five places (2 mazes each in the adventure)
 *
 * Plain data in a script (not fetched JSON) so the game also runs from file://.
 */

window.NMM = window.NMM || {};
NMM.Themes = NMM.Themes || {};

NMM.Themes.pirate = {
    id: 'pirate',
    name: 'Pirate Adventure',
    short: 'Pirate',
    says: 'Sail from the docks to the lost treasure.',
    map: { style: 'parchment', route: '#c4281c', ink: '#3a240c', path: '#c99f63', edge: '#6b4a24', label: 'rgba(250,240,210,0.92)', marker: '#1f5fd1' },

    surfaces: {
        planks:  { name: 'wooden planks',  on: 'on the wooden planks',     group: 'wood',    step: 'step_wood',    look: 'weathered grey-brown wooden dock planks running one way, iron nail heads, small gaps between boards' },
        deck:    { name: 'creaky deck',    on: 'on the creaky deck',       group: 'wood',    step: 'step_creak',   look: 'a ship\'s deck of honey-coloured planks with tar-black seams' },
        bridge:  { name: 'rope bridge',    on: 'across the rope bridge',   group: 'wood',    step: 'step_bridge',  look: 'rope bridge slats: short wooden slats tied with thick rope, with dark jungle depth showing in the gaps' },
        cobbles: { name: 'cobblestones',   on: 'on the cobblestones',      group: 'stone',   step: 'step_stone',   look: 'rounded harbour cobblestones, warm grey and ochre, moss in the cracks' },
        rock:    { name: 'wet rock',       on: 'on the wet rock',          group: 'stone',   step: 'step_rock',    look: 'smooth dark wet cave rock with a soft sheen and small pools' },
        shells:  { name: 'crunchy shells', on: 'over the crunchy shells',  group: 'crunchy', step: 'step_gravel',  look: 'a path of crushed white and pink sea shells on sand' },
        pebbles: { name: 'pebbles',        on: 'over the pebbles',         group: 'crunchy', step: 'step_pebbles', look: 'round grey and blue beach pebbles' },
        coins:   { name: 'piles of coins', on: 'through the piles of coins', group: 'crunchy', step: 'step_coins', look: 'a floor of scattered gold coins and a few gems' },
        sand:    { name: 'soft sand',      on: 'on the soft sand',         group: 'soft',    step: 'step_sand',    look: 'soft golden sand with tiny ripples and a few pebbles' },
        sacks:   { name: 'grain sacks',    on: 'over the grain sacks',     group: 'soft',    step: 'step_soft',    look: 'burlap grain sacks lying flat side by side, with spilled grain' },
        leaves:  { name: 'jungle leaves',  on: 'through the jungle leaves', group: 'soft',   step: 'step_leaves',  look: 'a jungle floor of big green and yellow fallen leaves and ferns' },
        shallows:{ name: 'shallow water',  on: 'splashing through shallow water', group: 'water', step: 'step_splash', look: 'shallow clear turquoise water over sand and pebbles with caustic light ripples' },
        puddles: { name: 'puddles',        on: 'through the puddles',      group: 'water',   step: 'step_puddle',  look: 'wet wooden planks with shallow rain puddles reflecting a blue sky' },
        mud:     { name: 'squishy mud',    on: 'through the squishy mud',  group: 'water',   step: 'step_mud',     look: 'wet brown jungle mud with footprints and small puddles' }
    },

    // by: where it belongs at the harbour (look.kit.harbour, js/render/kit.js): 'water' at the quay's edge with the
    // open water behind it, 'wall' against a shed, in front of its `set` (the shell shop, the tavern door), never a
    // cannon or a wind chime standing at random in a maze hallway.
    // mount: where it belongs everywhere else (js/maze/decorator.js mountOf; js/render/kit.js builds it), so every
    // object makes sense where it is (squeaking bats hang from the ceiling, they don't sit on the ground). 'ceiling'
    // hung from the roof or a beam, 'wall' against the corner's wall (`flat` on it like a picture, its foot `at` metres up), 'ground' on the floor, 'tree' on its own trunk
    // (`perch`: a stump that tall under it) or a tree's branch (its stand), 'hearth' in a brick galley hearth under an
    // iron hood and flue; `build`: made in 3D (no picture stood up; `wall`: slung along a wall where there is one);
    // `art`: another picture to show. No mount: on the floor (nothing stands on a plinth). At the harbour `by` and `set`
    // decide instead.
    // stand (so bees fly round a hive, never sit on or in the ground): what holds the picture up,
    // built in 3D by js/render/kit.js (LM_PLACE, LM_BUILDS), as one name or { areaId: name }: 'post' (hung from a post's
    // arm), 'bitt' (a mooring bollard), 'coop' (a hen house), 'branch' (perched on a tree's limb; `grip`: how far up its
    // picture its feet are), 'bough' (hanging from a tree's high bough), 'skep' (a hive hung by its rope from a tree's
    // branch, its bees flying about it), 'perch' (a T-perch), 'pond', 'barrel', 'bracket' (an iron bracket's hook),
    // 'hoard' (heaps of gold round it). How it moves: `swing` (radians it swings from its hook), `pendulum` ([x, y, length]
    // as shares of its picture: a clock's pendulum swinging in front of it).
    landmarks: {
        bell:      { name: "ship's bell",     phrase: "the ship's bell",          family: 'bells',    sound: 'lm_bell',      by: 'water', stand: 'post', swing: 0.025, look: 'a big brass ship\'s bell hanging from a loop on its crown, a short rope pull hanging from its clapper' },
        chimes:    { name: 'shell chimes',    phrase: 'the shell wind chimes',    family: 'bells',    sound: 'lm_chimes',    by: 'wall', set: 'shop', mount: 'ceiling', build: 'chimes', stand: { docks: 'bracket' }, look: 'wind chimes made of sea shells on a driftwood bar, hanging on a cord' },
        gong:      { name: 'gong',            phrase: 'the big gong',             family: 'bells',    sound: 'lm_gong',      look: 'a pirate in a red sash striking a big round golden gong in a carved wooden frame with a padded beater' },
        gulls:     { name: 'seagulls',        phrase: 'the seagulls',             family: 'birds',    sound: 'lm_gulls',     by: 'water', stand: 'bitt', look: 'two seagulls standing side by side, one with its beak open' },
        parrot:    { name: 'parrot',          phrase: 'the squawking parrot',     family: 'birds',    sound: 'lm_parrot',    mount: 'tree', stand: { jungle: 'branch', treasure: 'perch' }, grip: 0.43, look: 'a bright red, blue and yellow parrot with its wings folded, its feet curled as if round a perch' },
        toucan:    { name: 'toucan',          phrase: 'the chattering toucan',    family: 'birds',    sound: 'lm_toucan',    mount: 'tree', perch: 1.15, look: 'a toucan with a huge orange beak, its feet curled as if round a branch' },
        waves:     { name: 'waves',           phrase: 'the splashing waves',      family: 'water',    sound: 'lm_waves',     by: 'water', build: 'waves', look: 'a short stone breakwater with a red-and-white life ring hanging on a wooden post (calm, no splash drawn)', fx: 'spray' },
        drips:     { name: 'drips',           phrase: 'the dripping water',       family: 'water',    sound: 'lm_drips',     mount: 'ceiling', build: 'drips', look: 'a pointed stalactite hanging from the rock roof over a small round rock pool (no drops drawn)', fx: 'drips' },
        waterfall: { name: 'waterfall',       phrase: 'the waterfall',            family: 'water',    sound: 'lm_waterfall', mount: 'wall', build: 'waterfall', look: 'a spring pouring over a mossy rock lip into a little pool, ferns around', fx: 'stream' },
        bubbles:   { name: 'bubbling pool',   phrase: 'the bubbling pool',        family: 'water',    sound: 'lm_bubbles',   mount: 'ground', build: 'pool', look: 'a round rock pool with glowing blue water and pebbles around it (no bubbles drawn)', fx: 'bubbles' },
        ropes:     { name: 'creaking ropes',  phrase: 'the creaking ropes',       family: 'creaks',   sound: 'lm_ropes',     look: 'a small wooden sailboat moored to a post, its mast and thick ropes creaking, sail furled' },
        hammock:   { name: 'hammock',         phrase: 'the swinging hammock',     family: 'creaks',   sound: 'lm_hammock',   mount: 'ceiling', build: 'hammock', wall: true, look: 'a striped canvas hammock slung from hooks in the deck beams, swinging gently' },
        accordion: { name: 'accordion',       phrase: 'the accordion music',      family: 'music',    sound: 'lm_accordion', by: 'wall', set: 'tavern', mount: 'ground', look: 'a jolly old sailor in a striped shirt and cap sitting on a barrel, playing a red and gold accordion' },
        drums:     { name: 'jungle drums',    phrase: 'the jungle drums',         family: 'music',    sound: 'lm_drums',     look: 'a cheerful pirate in a bandana drumming on three carved wooden jungle drums' },
        musicbox:  { name: 'music box',       phrase: 'the tinkling music box',   family: 'music',    sound: 'lm_musicbox',  stand: 'barrel', look: 'an open golden music box with a tiny ship on top' },
        crab:      { name: 'crab',            phrase: 'the clicking crab',        family: 'critters', sound: 'lm_crab',      by: 'water', mount: 'ground', look: 'a red crab raising both claws' },
        cat:       { name: "ship's cat",      phrase: "the ship's cat",           family: 'critters', sound: 'lm_cat',       look: 'a ginger ship\'s cat with a tiny bandana, sitting on a coil of rope' },
        hens:      { name: 'hens',            phrase: 'the clucking hens',        family: 'critters', sound: 'lm_hens',      by: 'wall', stand: 'coop', look: 'two brown hens standing side by side' },
        monkey:    { name: 'monkeys',         phrase: 'the chattering monkeys',   family: 'critters', sound: 'lm_monkey',    mount: 'tree', stand: 'bough', swing: 0.1, look: 'two cheeky brown monkeys hanging in a chain, the top one by one arm, the lower one holding a banana' },
        frogs:     { name: 'frogs',           phrase: 'the croaking frogs',       family: 'critters', sound: 'lm_frogs',     mount: 'ground', stand: 'pond', look: 'a plump green frog sitting up, ready to croak' },
        bats:      { name: 'bats',            phrase: 'the squeaking bats',       family: 'critters', sound: 'lm_bats',      mount: 'ceiling', look: 'three little fruit bats hanging upside down side by side' },
        seal:      { name: 'seal',            phrase: 'the barking seal',         family: 'critters', sound: 'lm_seal',      mount: 'ground', look: 'a happy grey seal lying on its tummy with one flipper raised' },
        bees:      { name: 'bees',            phrase: 'the buzzing bees',         family: 'critters', sound: 'lm_bees',      mount: 'tree', stand: 'skep', swing: 0.03, look: 'a round straw beehive (a skep of coiled golden straw) hanging from a short rope loop' },
        clock:     { name: 'clock',           phrase: 'the ticking clock',        family: 'clicks',   sound: 'lm_clock',     mount: 'wall', stand: { treasure: 'hoard' }, pendulum: [0.5, 0.47, 0.28], look: 'a tall wooden ship\'s clock with a brass dial and a dark glass door below it for the pendulum' },
        chains:    { name: 'chains',          phrase: 'the rattling chains',      family: 'clicks',   sound: 'lm_chains',    look: 'a big iron ship\'s anchor lying on the ground with its heavy chain coiled beside it' },
        jingle:    { name: 'coins',           phrase: 'the jingling coins',       family: 'clicks',   sound: 'lm_jingle',    art: 'prop-goldheap', mount: 'ground', look: 'a heap of gold coins, pearls and jewels with a jewelled golden goblet standing on top' },
        stew:      { name: 'stew pot',        phrase: 'the bubbling stew pot',    family: 'fire',     sound: 'lm_stew',      mount: 'hearth', look: 'a black iron stew pot on a tripod over a little log fire on a brick hearth stone, a ladle inside (no steam drawn)', fx: 'steam' },
        campfire:  { name: 'campfire',        phrase: 'the crackling campfire',   family: 'fire',     sound: 'lm_campfire',  mount: 'ground', look: 'a crackling campfire in a ring of stones with a log seat', fx: 'fire' },
        torch:     { name: 'torch',           phrase: 'the crackling torch',      family: 'fire',     sound: 'lm_torch',     look: 'a tall wooden torch on an iron stand with a bright flame', fx: 'fire' },
        leak:      { name: 'leaky bucket',    phrase: 'the dripping leak',        family: 'water',    sound: 'lm_drips',     mount: 'ceiling', build: 'leak', look: 'a wooden bucket under a dripping deck beam, the planks wet round it (no drops drawn)', fx: 'drips' },
        hoist:     { name: 'cargo hoist',     phrase: 'the creaking hoist',       family: 'creaks',   sound: 'lm_ropes',     by: 'water', build: 'hoist', look: 'a wooden A-frame cargo hoist with a pulley, thick creaking ropes and a crate hanging from its hook' },
        wind:      { name: 'blowhole',        phrase: 'the whooshing blowhole',   family: 'wind',     sound: 'lm_wind',      mount: 'ground', look: 'a big dark sea rock with a round blowhole in its top, shells and seaweed around its base', fx: 'blowhole' }
    },

    gags: {
        goat:     { name: 'a grumpy goat',      sound: 'gag_goat',     line: 'The grumpy goat stamps a hoof and goes back to its hay. There is no way through here.',  look: 'a grumpy goat with shaggy white fur, half-closed eyes and a little beard, standing side-on, looking at the viewer', home: { set: 'pen', name: 'the goat pen' } },
        crabby:   { name: 'a cross crab',       sound: 'gag_crab',     line: 'The cross crab snaps its claws and waves you away. This is a dead end.',             look: 'a big cross orange crab with a tiny pirate hat, claws up, frowning', home: { set: 'pots', name: 'the crab pots' } },
        sleepy:   { name: 'a sleepy pirate',    sound: 'gag_snore',    line: 'Zzz... huh? No treasure here. Let me sleep!',              look: 'a chubby sleepy pirate in a striped shirt and nightcap, sitting against a barrel, yawning', home: { set: 'door', name: 'the store room door', with: ['barrels'] } },
        pelican:  { name: 'a hungry pelican',   sound: 'gag_pelican',  line: 'The hungry pelican looks you over for a fish. You have none, so it turns away. There is no way through here.',      look: 'a hungry pelican with its big pouch beak open, standing on one leg', home: { set: 'perch', name: "the pelican's post" } },
        rat:      { name: 'a tidy rat',         sound: 'gag_rat',      line: 'The tidy rat sweeps the floor and points its broom at your boots. This is a dead end.',     look: 'a tidy little grey rat standing up holding a tiny broom, wearing an apron', home: { set: 'hole', name: 'the rat hole' } },
        cook:     { name: 'the ship\'s cook',   sound: 'gag_cook',     line: 'Oi! No sneaking into my kitchen. Out you go!',             look: 'a round jolly ship\'s cook with a big moustache, apron and wooden spoon, hands on hips', home: { set: 'door', name: 'the kitchen door', with: ['sacks', 'barrels'] } },
        monkey:   { name: 'a cheeky monkey',    sound: 'gag_monkey',   line: 'The cheeky monkey grins and drops a banana peel at your feet. This is the wrong way.',            look: 'a cheeky little monkey in a tiny vest holding out a banana peel, grinning', home: { set: 'tree', name: 'the banana tree' } },
        snake:    { name: 'a polite snake',     sound: 'gag_snake',    line: 'The polite snake bows its head, as if to say sorry. Nothing is down this way.',                        look: 'a polite green jungle snake coiled up, wearing a monocle, smiling', home: { set: 'log', name: "the snake's log" } },
        tortoise: { name: 'a slow tortoise',    sound: 'gag_tortoise', line: 'The slow tortoise chews a lettuce leaf, very, very slowly. There is no way through here.',         look: 'a very old slow tortoise with a long neck and a tiny straw hat', home: { set: 'pen', name: 'the lettuce patch', feed: 'greens' } },
        octopus:  { name: 'a friendly octopus', sound: 'gag_octopus',  line: 'The friendly octopus waves all eight arms. Not one of them points this way!',          look: 'a friendly purple octopus sitting up with all eight arms waving, the tips curling out to the sides', home: { set: 'pool', name: 'the rock pool', water: true } },
        ghost:    { name: 'a friendly ghost',   sound: 'gag_ghost',    line: 'Woooo! Did I scare you? Sorry. Wrong way, though.',        look: 'a friendly see-through pale blue pirate ghost with a tricorn hat, floating, waving', home: { set: 'tomb', name: "the old pirate's grave" } },
        skeleton: { name: 'a jolly skeleton',   sound: 'gag_skeleton', line: 'I took this turn too, long ago. Learn from me. Turn around!', look: 'a jolly cartoon skeleton pirate with an eyepatch and a bandana, sitting on a treasure chest, laughing', home: { set: 'hoard', name: 'the old treasure pile' } },
        bat:      { name: 'a tiny bat',         sound: 'gag_bat',      line: 'The tiny bat opens one eye. You found its nap spot! This is a dead end.',                    look: 'a tiny sleepy brown bat hanging upside down by its feet, wings wrapped round it, one eye open', home: { set: 'roost', name: 'the bat roost', hang: 'ceiling' } }
    },

    sights: {
        // setting (js/maze/decorator.js settingOf; its size and room make sense for what it is): 'room' a
        // room the size of a cell seen through its doorway, furnished in 3D as its `room` (js/render/kit.js ROOMS); 'yard' a
        // yard of open ground with low walls round it; 'view' something big out on the open ground at its real size, seen
        // over a low wall. `floor`: the room's or the yard's own floor (assets/tex/<theme>/floor-<floor>).
        // water: moored afloat in a berth (js/render/kit.js), never stood on the path. by: 'water': at the harbour on a
        // little quay that juts out into the open water (water on three sides and beyond). build: made in 3D by the kit
        // (the cannon on its gun platform, pointing out to sea; the crane at a crane's real size, its jib out over the
        // water), not stood up as a picture. support: what the kit builds round its single-subject picture (js/render/kit.js
        // SUPPORTS: the stove's hearth and stovepipe, the crystals' rock bed, the anchor's sand bank).
        boats:    { name: 'fishing boat',   phrase: 'past the fishing boat',      sound: 'sight_lap',     water: true, build: 'boat', look: 'a small fishing boat moored at a quay, piled with crates of silver fish, a lantern on its mast' },
        nets:     { name: 'net mender',     phrase: 'past the old net mender',    sound: 'sight_net',     by: 'water', look: 'an old bearded sailor sitting on a barrel mending a big fishing net with floats' },
        cannon:   { name: 'old cannon',     phrase: 'past the old cannon',        sound: null,            by: 'water', build: 'cannon', look: 'an old iron cannon on a wooden carriage with a pyramid of cannonballs beside it' },
        stall:    { name: 'fish stall',     phrase: 'past the fish stall',        sound: 'sight_gull',    look: 'a harbour market stall with a red-and-white striped awning selling fish and lobsters on ice' },
        crane:    { name: 'cargo crane',    phrase: 'past the cargo crane',       sound: 'sight_creak',   by: 'water', build: 'crane', look: 'a wooden harbour crane lifting a net full of barrels' },
        bunks:    { setting: 'room', room: 'bunks', floor: 'deck', name: 'hammock bunks',  phrase: 'past the sleeping sailors',  sound: 'sight_snore',   look: 'a row of three hammocks with sleeping sailors, boots hanging below' },
        spices:   { setting: 'room', room: 'store', floor: 'sacks', name: 'cargo of spices', phrase: 'past the cargo of spices',  sound: null,            look: 'open sacks and crates of colourful spices, rolls of silk and a tea chest' },
        galley:   { setting: 'room', room: 'galley', floor: 'deck', name: 'galley stove',   phrase: 'past the galley stove',      sound: 'sight_sizzle',  support: 'stove', look: 'a small iron galley stove with pots on top and a pie cooling' },
        maptable: { setting: 'room', room: 'study', floor: 'planks', name: 'map table',      phrase: "past the captain's map table", sound: null,          look: 'a captain\'s table with a rolled sea chart, brass compass, candles and a quill' },
        gunport:  { setting: 'room', room: 'store', floor: 'deck', name: 'capstan',        phrase: 'past the capstan',           sound: 'sight_creak',   look: 'a big wooden ship\'s capstan with thick rope wound round it and its wooden bars sticking out' },
        hut:      { setting: 'view', name: 'bamboo hut',     phrase: 'past the bamboo hut',        sound: null,            look: 'a little bamboo hut on stilts with a leaf roof and a rope ladder' },
        idol:     { setting: 'view', name: 'stone idol',     phrase: 'past the mossy stone head',  sound: null,            look: 'a giant friendly mossy stone head with a big smile, half covered in vines' },
        flowers:  { setting: 'yard', floor: 'leaves', name: 'giant flowers',  phrase: 'past the giant flowers',     sound: 'sight_buzz',    look: 'giant tropical flowers, pink and orange, taller than a person' },
        lilies:   { setting: 'yard', floor: 'mud', name: 'lily pond',      phrase: 'past the lily pond',         sound: 'sight_plop',    build: 'lilies', look: 'a lily pond with big pads and pink flowers, a little turtle on a log' },
        wreck:    { setting: 'view', name: 'old shipwreck',  phrase: 'past the old shipwreck',     sound: 'sight_creak',   look: 'the bow of an old shipwreck tangled in jungle vines, a figurehead of a mermaid' },
        crystals: { setting: 'room', room: 'grotto', floor: 'rock', name: 'glowing crystals', phrase: 'past the glowing crystals', sound: 'sight_shimmer', support: 'rockbed', look: 'a cluster of glowing blue and violet crystals growing from their own small rock' },
        rowboat:  { name: "smugglers' boat", phrase: "past the smugglers' boat",  sound: 'sight_lap',     water: true, look: 'a small wooden rowing boat with its oars and a lantern' },
        starfish: { setting: 'room', room: 'grotto', floor: 'pebbles', name: 'rock pool',      phrase: 'past the rock pool',         sound: 'sight_plop',    build: 'starfish', look: 'a rock pool with orange starfish, sea anemones and a little crab' },
        glowworms:{ setting: 'room', room: 'grotto', floor: 'rock', name: 'glow worms',     phrase: 'past the glow worms',        sound: 'sight_shimmer', build: 'glowworms', look: 'a rocky overhang covered in tiny glowing green-blue glow worm threads like stars' },
        anchor:   { setting: 'room', room: 'grotto', floor: 'sand', name: 'old anchor',     phrase: 'past the old anchor',        sound: null,            support: 'sandbank', look: 'a huge rusty old anchor standing upright, hung with seaweed' },
        goldpile: { setting: 'room', room: 'vault', floor: 'coins', name: 'mountain of gold', phrase: 'past the mountain of gold', sound: 'sight_jingle', look: 'a glittering heap of gold coins, cups, crowns and pearls' },
        throne:   { setting: 'room', room: 'vault', floor: 'coins', name: 'treasure throne', phrase: 'past the treasure throne',  sound: null,            look: 'a pirate king\'s golden throne covered in jewels with a red velvet cushion' },
        clam:     { setting: 'room', room: 'vault', floor: 'puddles', name: 'giant pearl',    phrase: 'past the giant pearl',       sound: 'sight_shimmer', look: 'a giant open clam shell holding a huge shining pearl' },
        armour:   { setting: 'room', room: 'vault', floor: 'rock', name: 'golden armour',  phrase: 'past the golden armour',     sound: null,            look: 'a suit of golden armour on a stand, a jewelled sword planted in front' },
        statues:  { setting: 'room', room: 'vault', floor: 'sand', name: 'golden parrots', phrase: 'past the golden parrots',    sound: null,            look: 'a golden parrot statue on a carved stone pillar' }
    },

    props: {
        crates: { look: 'a tidy stack of three wooden cargo crates tied with rope', h: 1.9 },
        barrels: { look: 'two wooden barrels side by side with a coil of rope on top', h: 1.3 },
        bollard: { look: 'an iron mooring bollard with a thick rope looped round it', h: 0.9 },
        lamppost: { look: 'a wooden harbour lamp post with a glowing lantern', h: 3.3 },
        sacks: { look: 'a pile of burlap sacks of grain', h: 1.2 },
        ropecoil: { look: 'a big coil of thick rope on a small wooden pallet', h: 0.8 },
        lantern: { look: 'a ship\'s lantern hanging from a short wooden post, glowing warmly', h: 2.2 },
        palm: { look: 'a tall curved coconut palm tree with coconuts', h: 6.5 },
        fern: { look: 'a big lush jungle fern bush', h: 1.6 },
        banana: { look: 'a banana plant with big leaves and a bunch of green bananas', h: 3.2 },
        boulder: { look: 'a big round mossy boulder with little ferns', h: 1.5 },
        stalagmite: { look: 'a tall pointed cave stalagmite, wet and shiny', h: 3.2 },
        crystalrock: { look: 'a dark rock with glowing blue crystals growing out of it', h: 1.6 },
        mushrooms: { look: 'a cluster of glowing cave mushrooms', h: 0.9 },
        searock: { look: 'a dark wet sea rock covered in barnacles and orange starfish', h: 1.4 },
        goldheap: { look: 'a heap of gold coins with a jewelled cup on top', h: 1.1 },
        torchpillar: { look: 'a carved stone pillar with a burning torch in an iron holder', h: 3.2, fx: 'fire' },
        urn: { look: 'a tall golden urn decorated with jewels', h: 1.5 },
        oldchest: { look: 'a closed old treasure chest with iron bands', h: 0.9 }
    },

    areas: {
        docks: {
            name: 'The Docks',
            layout: 'piers',          // long straight piers and quays (js/maze/generator.js STYLES)
            music: 'pirate_docks',
            look: {
                outdoor: true, border: { style: 'rail', wall: 'a' }, floor: 'shallows', fog: '#f0d7a8', sun: '#fff0d0', sky: '#9fd3f2', ground: '#7a5a3a', particles: null,
                // The maze kit (js/render/kit.js): Harbour alleys between weathered warehouses on quay-stone footings, cobbled yards, harbour lamps.
                kit: {
                    atmosphere: { fill: '#8cbeef', pool: '#ffca78', strength: 0.52, scale: 0.68, skyTint: '#e0f1ff', horizonHeight: 0.092 },
                    finish: { edge: 'rope', inlay: 'rose', accent: '#dbad67' },
                    // Quays and piers over the harbour (plenty of open water in view, and partly blocked areas where it
                    // makes sense, while the walk stays on set paths): beside every
                    // path lies open water behind a low quay-stone wall, or a warehouse with a roof (between two paths, on
                    // the inside of every corner, and about `sheds` of the rest, in runs). js/render/kit.js groundOf.
                    harbour: { sheds: 0.3, quay: 'pirate/mat-quaystone', roof: '#7c4a38', ridge: 'pirate/mat-beam' },
                    overlook: { style: 'bollard', kind: 'rail', h: 1.05 }, outside: { blend: { mat: 'pirate/floor-shallows', tile: 6.4, amount: 0.68 }, ground: 'pirate/floor-shallows', y: -0.47, tile: 4, water: true },
                    // out on the harbour (js/render/land.js): mooring piles, buoys, rowing boats tied up, a dinghy at anchor
                    land: { scene: 'harbour', sea: { dolphin: 3, pile: 3, buoy: 3, rowboat: 2, dinghy: 1.2 }, seaChance: 0.16, step: 5, wood: 'pirate/mat-beam', woodTint: '#c8b8a0' },
                    // The quay opens wide onto the harbour where your ship waits at the jetty (open water is kept clear
                    // beyond it), and you start on the landing jetty, the harbour behind you.
                    exit: 'open', beyond: { ground: 'pirate/floor-shallows', y: -0.45, groundTile: 4, jetty: 'pirate/mat-deckboards', side: 'pirate/mat-beam', len: 4.5, at: 5.2 },
                    start: 'open', startBeyond: { y: -0.45, jetty: 'pirate/mat-deckboards', side: 'pirate/mat-beam', len: 6 },
                    wall: { detail: 'quay', mat: 'pirate/mat-warehouse', h: 3.4, tile: 2.2 },
                    floor: { mat: 'pirate/floor-planks', tile: 2 },
                    plaza: { mat: 'pirate/floor-cobbles', tile: 2.5 },
                    trim: { mat: 'pirate/mat-quaystone', h: 0.35, d: 0.18, tile: 1.2 },
                    ribs: { mat: 'pirate/mat-beam', every: 2, w: 0.22, d: 0.12, tile: 1 },
                    stone: 'pirate/mat-quaystone', crate: 'pirate/mat-crate', barrel: 'pirate/mat-barrel',
                    lamp: 'post', props: ['crates', 'barrels'],
                    light: { sky: '#cfe2f2', ground: '#7a6448', sun: { dir: [0.55, 0.6, 0.35], color: '#ffd9a0', k: 0.85 }, lamp: '#ffc27a', lampK: 1.2, range: 7, fog: ['#ed9d7d', 14, 46] }
                },
                wall: 'a harbour warehouse wall of tall weathered blue-grey wooden boards with iron straps, coils of rope hanging, a stone footing',
                wall2: 'a wall of stacked cargo: wooden crates, barrels lying on their sides and sacks, tightly packed, tied with ropes and nets',
                panorama: 'a pirate harbour at golden late afternoon: a warm sky with big soft clouds; on the horizon the masts and furled sails of tall ships, a striped lighthouse on a rocky point, green hills with little white houses, and the glittering sea.'
            },
            surfaces: ['planks', 'cobbles', 'shells', 'puddles', 'sand'],
            // (the moored sailboat stood on a plinth on dry land at a fork: the creaking cargo hoist stands there now)
            landmarks: ['bell', 'gulls', 'waves', 'hoist', 'accordion', 'crab', 'hens', 'chimes'],
            gags: ['goat', 'crabby', 'sleepy', 'pelican'],
            sights: ['boats', 'nets', 'cannon', 'stall', 'crane'],
            props: ['crates', 'barrels', 'bollard', 'lamppost'],
            exit: { name: 'your ship', phrase: 'the gangplank up to your ship', look: 'a wooden gangplank leading up the side of a handsome pirate ship with red sails and a flag (plain, no skull)' },
            treasure: { name: 'gold coins', look: 'a leather bag of gold coins spilling open' }
        },
        hold: {
            name: "The Ship's Hold",
            layout: 'aisles',          // aisles between stacks that join up again (js/maze/generator.js STYLES)
            music: 'pirate_hold',
            look: {
                outdoor: false, border: { style: 'rail', wall: 'a' }, floor: 'deck', ceilingHeight: 4, fog: '#3a2414', sun: '#ffcf8a', sky: '#2a1d14', ground: '#3a2414', particles: 'dust',
                // The maze kit (js/render/kit.js): plank passages below deck, oak ribs and ceiling beams, hanging
                // lanterns, crates and barrels.
                kit: {
                    atmosphere: { fill: '#7abde5', pool: '#ff9c48', strength: 0.28, scale: 0.63, skyTint: '#e8f4ff', horizon: '#eba77e', horizonHeight: 0.092 },
                    finish: { edge: 'tar', inlay: 'hatch', vault: 'joists', accent: '#d69a54' },
                    overlook: { style: 'cabin', kind: 'window', sill: 1.25, top: 2.05 }, outside: { scene: 'fleet', waterTint: true, blend: { mat: 'pirate/floor-shallows', tile: 7, amount: 0.55 }, ground: 'pirate/floor-shallows', y: -2.6, tile: 4, view: 'pirate/sky-docks' },   // gun ports: the sea outside
                    wall: { detail: 'timber', mat: 'pirate/mat-planks', h: 3.2, tile: 2 },
                    ceiling: { mat: 'pirate/mat-planks', tile: 2 },
                    floor: { mat: 'pirate/mat-deckboards', tile: 2 },
                    plaza: { mat: 'pirate/mat-deckboards', tile: 2 },
                    trim: { mat: 'pirate/mat-beam', h: 0.22, d: 0.08, tile: 1 },
                    ribs: { mat: 'pirate/mat-beam', every: 2, w: 0.26, d: 0.14, tile: 1 },
                    beams: { mat: 'pirate/mat-beam', every: 2, w: 0.3, h: 0.28, tile: 1 },
                    stone: 'pirate/mat-beam', crate: 'pirate/mat-crate', barrel: 'pirate/mat-barrel',
                    square: 0.35, lamp: 'lantern', props: ['crates', 'barrels'],
                    light: { sky: '#5a4432', ground: '#22170e', lamp: '#ffb055', lampK: 2.8, range: 6.5, fog: ['#120a06', 7, 24] }
                },
                wall: 'the curved inside of a wooden ship\'s hull: dark oak planks and ribs, brass lanterns on hooks',
                wall2: 'ship\'s hold shelves packed with crates, rope coils, barrels and a hanging lantern',
                ceiling: 'the underside of a ship\'s deck seen from below: heavy dark beams and planks with light glowing through the cracks'
            },
            surfaces: ['deck', 'sacks', 'puddles', 'planks'],
            // (no cargo hoist down here: a quayside A-frame below deck made no sense; a sailor's accordion instead)
            landmarks: ['hammock', 'cat', 'leak', 'clock', 'stew', 'hens', 'accordion', 'chains'],
            gags: ['rat', 'cook', 'goat', 'sleepy'],
            sights: ['bunks', 'spices', 'galley', 'maptable', 'gunport'],
            props: ['sacks', 'barrels', 'ropecoil', 'lantern', 'crates'],
            exit: { name: 'the ladder', phrase: 'the ladder up to the deck', look: 'a steep wooden ladder leading up through a square hatch full of daylight' },
            treasure: { name: 'a silver compass', look: 'a shining silver compass, open, on a little velvet cushion' }
        },
        jungle: {
            name: 'Jungle Island',
            layout: 'winding',          // winding paths (js/maze/generator.js STYLES)
            music: 'pirate_jungle',
            look: {
                outdoor: true, border: { style: 'hedge', wall: 'a' }, floor: 'leaves', fog: '#bfe6c0', sun: '#fff6d8', sky: '#a7e0b5', ground: '#2f5a2a', particles: 'fireflies',
                // The maze kit (js/render/kit.js): Walls of jungle leaves on mossy temple kerbs, old stone clearings, tiki torches, broken pillars.
                kit: {
                    atmosphere: { fill: '#5cbfff', pool: '#ffeda0', strength: 0.88, scale: 1.25, skyTint: '#b8eaff', horizonHeight: 0.092 },
                    finish: { edge: 'fronds', inlay: 'mosaic', accent: '#dfae60' },
                    // open clearings and thick jungle beside the paths (js/render/kit.js groundOf), bushes along its top
                    grounds: { share: 0.5, canopy: { r: 1.15, n: 4 }, dress: ['bush', 'bush', 'boulder', 'pillar'] },
                    // an island: the sea all round it, a beach down into it (or cliffs, below the old stone gate: js/render/kit.js)
                    island: { sea: -0.45, cliff: -4.6 },
                    overlook: { style: 'bamboo', kind: 'rail', h: 1.05 }, outside: { blend: { mat: 'pirate/floor-mud', tile: 3.8, amount: 0.59 }, ground: 'pirate/floor-leaves', y: -0.03, tile: 3 },   // gaps in the hedge onto the jungle
                    // the land round it (js/render/land.js): ferns and big leaves in the clearings, palms along the top of
                    // the beach leaning out over the sand, little islands, sea stacks and rocks out in the bay
                    land: { scene: 'rainforest', near: { fern: 4, bigleaf: 3, palm: 2, boulder: 1, stones: 1 }, nearChance: 0.45, shore: { palm: 6, bigleaf: 1, fern: 1 }, shoreChance: 0.6, sea: { islet: 3, stack: 2, searock: 3 }, seaChance: 0.32,
                        leaf: '#3c7d32', leaf2: '#4f9440', fern: '#4a8a36', fern2: '#3a7a30', stem: '#5a7a34', bark: '#7c6248', bark2: '#6e5640', rock: 'pirate/mat-searock', rockTint: '#c8c8b8', stone: 'pirate/mat-mossystone', bush: 'pirate/mat-jungle', sand: 'pirate/floor-sand', top: 'pirate/floor-leaves' },
                    exit: 'none',   // the stone gate is its own archway
                    wall: { detail: 'fronds', mat: 'pirate/mat-jungle', h: 3.3, tile: 2, hedge: true, ragged: 0.55 },
                    floor: { mat: 'pirate/floor-leaves', tile: 2 },
                    plaza: { mat: 'pirate/mat-ruinfloor', tile: 3 },
                    trim: { mat: 'pirate/mat-mossystone', h: 0.3, d: 0.2, tile: 1.2 },
                    stone: 'pirate/mat-mossystone', rock: 'pirate/mat-mossystone',
                    lamp: 'torch', props: ['boulder', 'pillar'],
                    light: { sky: '#d6f0c8', ground: '#40532a', sun: { dir: [-0.4, 0.75, 0.3], color: '#fff2c8', k: 0.8 }, lamp: '#ffb060', lampK: 1.4, range: 6, fog: ['#7cd6df', 12, 40] }
                },
                wall: 'a dense jungle wall of huge tropical leaves, ferns, vines and flowers, deep green with bright highlights',
                wall2: 'an old mossy stone ruin wall overgrown with vines, roots and little orange flowers',
                panorama: 'a tropical island jungle at bright morning: a blue sky with puffy clouds, tall palm trees and giant jungle trees, a green volcano far away, misty hills.'
            },
            surfaces: ['leaves', 'mud', 'shallows', 'bridge', 'sand'],
            landmarks: ['monkey', 'frogs', 'waterfall', 'drums', 'parrot', 'bees', 'toucan', 'campfire'],
            gags: ['monkey', 'snake', 'tortoise', 'goat'],
            sights: ['hut', 'idol', 'flowers', 'lilies', 'wreck'],
            props: ['palm', 'fern', 'banana', 'boulder'],
            exit: { name: 'the stone gate', phrase: 'the old stone gate', look: 'an ancient stone archway gate covered in vines, bright light shining through' },
            treasure: { name: 'a golden coconut', look: 'a solid gold coconut on a leaf' }
        },
        caves: {
            name: 'The Sea Caves',
            layout: 'winding',          // winding paths (js/maze/generator.js STYLES)
            music: 'pirate_caves',
            look: {
                outdoor: false, border: { style: 'rock', wall: 'a' }, floor: 'shallows', ceilingHeight: 5.2, fog: '#14283a', sun: '#9fd8ff', sky: '#0e1a26', ground: '#14283a', particles: 'drips',
                // The maze kit (js/render/kit.js): Rough sea-cave tunnels with a rock roof and stalactites, sandy grottos, wall torches, glowing crystals.
                kit: {
                    atmosphere: { minerals: true, fill: '#2ddae9', pool: '#44e8ed', strength: 0.56, scale: 0.72 },
                    finish: { edge: 'shingle', inlay: 'tide', vault: 'drip', accent: '#80dfe5' },
                    overlook: false,   // deep in the rock: no way to see out
                    exit: 'none',   // the cave mouth
                    wall: { detail: 'grotto', mat: 'pirate/mat-searock', h: 3.6, tile: 2.2, rough: 0.22 },
                    ceiling: { mat: 'pirate/mat-searock', tile: 2.2, rough: 0.35, stalactites: true },
                    floor: { mat: 'pirate/floor-rock', tile: 2 },
                    plaza: { mat: 'pirate/floor-sand', tile: 2 },
                    stone: 'pirate/mat-searock',
                    square: 0.35, lamp: 'sconce', flame: 'torch', props: ['stalagmite', 'crystals'], crystal: '#7fe8ff',
                    light: { sky: '#3a6a8a', ground: '#0e1a24', lamp: '#ffb060', lampK: 2.6, range: 6.5, fog: ['#081420', 6, 22] }
                },
                wall: 'a sea cave wall of dark blue-grey rock with barnacles, seaweed and glowing blue reflections of water',
                wall2: 'sea cave rock with little crystal veins and shells stuck in it, damp and shiny',
                ceiling: 'a sea cave ceiling of dark rock with dripping stalactites and rippling blue water light'
            },
            surfaces: ['rock', 'shallows', 'pebbles', 'sand'],
            // (no breakwater and life ring inside a sea cave: a crab on its rock instead)
            landmarks: ['drips', 'crab', 'bats', 'wind', 'seal', 'bubbles', 'chimes', 'torch'],
            gags: ['octopus', 'crabby', 'bat', 'ghost'],
            sights: ['crystals', 'rowboat', 'starfish', 'glowworms', 'anchor'],
            props: ['stalagmite', 'crystalrock', 'mushrooms', 'searock'],
            exit: { name: 'the cave mouth', phrase: 'the light at the cave mouth', look: 'a bright cave opening onto a sunny sea, a rowing boat waiting on the sand' },
            treasure: { name: 'a pearl necklace', look: 'a long pearl necklace draped over a shell' }
        },
        treasure: {
            name: 'The Treasure Cave',
            layout: 'rings',          // passages that loop round (js/maze/generator.js STYLES)
            music: 'pirate_treasure',
            look: {
                outdoor: false, border: { style: 'rock', wall: 'a' }, floor: 'coins', ceilingHeight: 4.4, fog: '#3a2a0e', sun: '#ffd27a', sky: '#2a2012', ground: '#3a2a0e', particles: 'sparkles',
                // The maze kit (js/render/kit.js): Gold-veined rock tunnels, grottos heaped with coins, wall torches, glinting gold crystals.
                kit: {
                    atmosphere: { minerals: true, fill: '#a884d4', pool: '#ffad47', strength: 0.53, scale: 0.85 },
                    finish: { edge: 'ore', inlay: 'rose', vault: 'drip', accent: '#ffd060' },
                    overlook: false,   // deep in the rock: no way to see out
                    exit: 'none',   // the chest stands against the end wall
                    wall: { detail: 'ore', mat: 'pirate/mat-goldrock', h: 3.4, tile: 2.2, rough: 0.2 },
                    ceiling: { mat: 'pirate/mat-goldrock', tile: 2.2, rough: 0.3, stalactites: true },
                    floor: { mat: 'pirate/floor-rock', tile: 2 },
                    plaza: { mat: 'pirate/floor-coins', tile: 2 },
                    stone: 'pirate/mat-goldrock', crate: 'pirate/mat-crate', barrel: 'pirate/mat-barrel',
                    square: 0.35, lamp: 'sconce', flame: 'torch', props: ['goldheap', 'barrels', 'crystals'], crystal: '#ffd860',
                    light: { sky: '#6a4a2a', ground: '#1e140a', lamp: '#ffb050', lampK: 2.8, range: 6.5, fog: ['#140c04', 6, 22] }
                },
                wall: 'a cave wall of warm brown rock with veins of gold and embedded jewels glinting',
                wall2: 'cave rock lined with shelves and alcoves full of golden cups, crowns and treasure',
                ceiling: 'a cave ceiling of warm rock glittering with gold flecks and hanging lanterns'
            },
            surfaces: ['rock', 'coins', 'planks', 'sand', 'puddles'],
            landmarks: ['musicbox', 'jingle', 'drips', 'clock', 'chains', 'torch', 'gong', 'parrot'],
            gags: ['skeleton', 'ghost', 'octopus', 'bat'],
            sights: ['goldpile', 'throne', 'clam', 'armour', 'statues'],
            props: ['goldheap', 'torchpillar', 'urn', 'oldchest'],
            exit: { name: 'the treasure chest', phrase: 'the lost treasure chest', look: 'a huge open treasure chest overflowing with gold, jewels and pearls, glowing' },
            treasure: { name: 'a ruby crown', look: 'a golden crown set with big red rubies' }
        }
    },

    chest: { look: 'an open wooden treasure chest with iron bands, overflowing with gold coins and a few jewels' },

    /**
     * Things a quest asks you to find, carry or deliver (Wayfinder). name: said in sentences; short: on buttons
     * and the HUD; h: how tall it stands (metres; small things are shown a little larger than life so they read).
     */
    items: {
        compass:  { name: 'the silver compass',      short: 'Compass',     h: 0.4, look: 'a shining silver pocket compass with its lid open, tilted a little so its star needle shows' },
        hat:      { name: "the captain's lucky hat", short: 'Lucky Hat',   h: 0.6,  look: 'a big blue pirate tricorn hat with gold trim and a curly white feather' },
        spoon:    { name: "the cook's big spoon",    short: 'Big Spoon',   h: 0.6, look: 'a huge wooden cooking spoon standing upright, its bowl at the top' },
        key:      { name: 'the old iron key',        short: 'Iron Key',    h: 0.55, look: 'a big old iron key with a ring handle, tied with a red ribbon' },
        map:      { name: 'the treasure map',        short: 'Treasure Map', h: 0.55, look: 'a rolled-up old treasure map tied with string, one corner unrolled showing a red X' },
        gold:     { name: 'the bag of gold',         short: 'Bag of Gold', h: 0.6,  look: 'a fat leather bag of gold coins, open at the top, a few coins spilling out' },
        coconut:  { name: 'the golden coconut',      short: 'Golden Coconut', h: 0.35, look: 'a solid gold coconut, round and gleaming, its three little eyes at the top' },
        pearls:   { name: 'the pearl necklace',      short: 'Pearls',      h: 0.4,  look: 'a long necklace of big creamy pearls with a small gold clasp, gathered into a loose coil' },
        crown:    { name: 'the ruby crown',          short: 'Ruby Crown',  h: 0.55, look: 'a golden crown set with big red rubies' },
        spyglass: { name: "the captain's spyglass",  short: 'Spyglass',    h: 0.65,  look: 'a brass spyglass telescope pulled out to its full length, lying diagonally' },
        letter:   { name: 'the sealed letter',       short: 'Letter',      h: 0.45, look: 'a folded letter sealed with red wax, tied with a blue ribbon' }
    },

    /** The adventure's host, who stands in the world too (the story pictures show her already). */
    host: { id: 'marigold', name: 'Captain Marigold', h: 1.75, look: 'Captain Marigold, a cheerful pirate captain woman with curly red hair, a big blue tricorn hat with a white feather and a navy coat with gold buttons, standing whole from hat to boots, waving' }
};

/**
 * Places data (from the earlier Wayfinder experiment; unused by the game). Each area is a little world of named places joined by passages (js/world).
 *   rooms  every place this area can have (a level uses up to eight): name, its sound (`lm`, a landmark id: it plays
 *          in the place and can be heard through its doorways, so a blind player can head toward it), what stands
 *          in it (`sights`), its floor, and one line said when you first walk in. `start`: can be where you arrive;
 *          `exit`: can hold the way out (the area's exit). Indoor areas are rooms; outdoor areas are clearings.
 *   items  the things a quest here can ask for (theme.items).
 * Every place in an area has its own landmark, so no two places sound alike.
 */
NMM.Themes.pirate.places = {
    docks: {
        items: ['hat', 'letter', 'gold', 'spyglass'],
        rooms: {
            square:   { name: 'Harbour Square',  lm: 'bell',      sights: ['cannon'], floor: 'cobbles', start: true, say: "A wide cobbled square. An old sailor rings the ship's bell." },
            market:   { name: 'The Fish Market', lm: 'gulls',     sights: ['stall'],  floor: 'cobbles', start: true, say: 'Fish on ice, and seagulls hoping for a snack.' },
            pier:     { name: 'The Long Pier',   lm: 'waves',     sights: ['boats'],  floor: 'planks', exit: true, say: 'Planks over the sea. Waves splash underneath.' },
            moorings: { name: 'The Moorings',    lm: 'ropes',     sights: ['crane'],  floor: 'planks', exit: true, say: 'Boats creak on their ropes. A crane swings barrels aboard.' },
            tavern:   { name: 'The Tavern Yard', lm: 'accordion', sights: [],         floor: 'cobbles', start: true, say: 'Tables outside the tavern, and a merry tune.' },
            pools:    { name: 'The Rock Pools',  lm: 'crab',      sights: [],         floor: 'sand', say: 'Sand and rock pools. Something clicks its claws.' },
            henyard:  { name: 'The Hen Yard',    lm: 'hens',      sights: ['nets'],   floor: 'shells', say: 'A coop of busy hens, and fishing nets drying in the sun.' },
            shells:   { name: 'The Shell Shop',  lm: 'chimes',    sights: [],         floor: 'shells', exit: true, say: 'Shell wind chimes tinkle outside a little shop.' }
        }
    },
    hold: {
        items: ['compass', 'spoon', 'key', 'map'],
        rooms: {
            bunks:   { name: 'The Crew Bunks',   lm: 'hammock', sights: ['bunks'],    floor: 'deck', start: true, say: 'Hammocks sway, and sleepy sailors snore.' },
            galley:  { name: 'The Galley',       lm: 'stew',    sights: ['galley'],   floor: 'deck', start: true, say: 'A stew bubbles on the galley stove. It smells good.' },
            cargo:   { name: 'The Cargo Hold',   lm: 'accordion', sights: ['spices'], floor: 'sacks', exit: true, say: 'Crates and sacks of spices, and a sailor playing a merry accordion.' },
            charts:  { name: 'The Chart Room',   lm: 'clock',   sights: ['maptable'], floor: 'planks', start: true, say: 'Sea charts on the table, and a ticking clock.' },
            capstan: { name: 'The Capstan Deck', lm: 'chains',  sights: ['gunport'],  floor: 'deck', exit: true, say: 'The anchor chain rattles round the big capstan.' },
            sails:   { name: 'The Sail Locker',  lm: 'cat',     sights: [],           floor: 'sacks', say: "Folded sails, and the ship's cat asleep on top." },
            henpen:  { name: 'The Hen Pen',      lm: 'hens',    sights: [],           floor: 'sacks', say: "The ship's hens cluck in their coop." },
            bilge:   { name: 'The Bilge',        lm: 'leak',    sights: [],           floor: 'puddles', exit: true, say: 'Drip, drip. Water leaks into a bucket.' }
        }
    },
    jungle: {
        items: ['coconut', 'spyglass', 'map', 'hat'],
        rooms: {
            camp:    { name: 'The Beach Camp',   lm: 'campfire',  sights: ['wreck'],   floor: 'sand', start: true, say: 'A campfire crackles on the sand beside an old wreck.' },
            village: { name: 'Drum Village',     lm: 'drums',     sights: ['hut'],     floor: 'sand', start: true, say: 'Huts on stilts, and someone drumming.' },
            grove:   { name: 'Monkey Grove',     lm: 'monkey',    sights: [],          floor: 'leaves', say: 'Monkeys chatter in the palm trees.' },
            pond:    { name: 'Frog Pond',        lm: 'frogs',     sights: ['lilies'],  floor: 'mud', say: 'Lily pads, and frogs croaking all around.' },
            falls:   { name: 'The Waterfall',    lm: 'waterfall', sights: [],          floor: 'shallows', exit: true, say: 'A waterfall splashes into a cool pool.' },
            perch:   { name: 'Parrot Perch',     lm: 'parrot',    sights: ['flowers'], floor: 'leaves', say: 'Giant flowers, and a parrot squawking hello.' },
            glade:   { name: 'The Bee Glade',    lm: 'bees',      sights: [],          floor: 'leaves', exit: true, say: 'A sunny glade. Bees buzz round their hive.' },
            ruins:   { name: 'The Toucan Ruins', lm: 'toucan',    sights: ['idol'],    floor: 'leaves', exit: true, say: 'A giant stone head, and a toucan chattering on top.' }
        }
    },
    caves: {
        items: ['pearls', 'key', 'map', 'compass'],
        rooms: {
            drips:    { name: 'The Dripping Cave',  lm: 'drips',   sights: ['glowworms'], floor: 'rock', start: true, say: 'Water drips, and glow worms twinkle like stars.' },
            grotto:   { name: 'The Crab Grotto',    lm: 'crab',    sights: ['rowboat'],   floor: 'shallows', exit: true, say: 'Sea water laps in. A crab clicks its claws by a little rowing boat.' },
            roost:    { name: 'The Bat Roost',      lm: 'bats',    sights: [],            floor: 'rock', say: 'Squeak! Bats hang from the roof.' },
            blowhole: { name: 'The Blowhole',       lm: 'wind',    sights: [],            floor: 'rock', say: 'Whoosh! The sea blows up through a hole in the rock.' },
            seals:    { name: 'Seal Rock',          lm: 'seal',    sights: ['starfish'],  floor: 'pebbles', exit: true, say: 'A seal barks from its rock by a pool of starfish.' },
            pool:     { name: 'The Crystal Pool',   lm: 'bubbles', sights: ['crystals'],  floor: 'rock', start: true, say: 'A bubbling pool, lit by glowing crystals.' },
            shells:   { name: 'The Shell Cave',     lm: 'chimes',  sights: [],            floor: 'sand', say: 'Shells hang from the roof and chime in the breeze.' },
            hideout:  { name: "Smugglers' Hideout", lm: 'torch',   sights: ['anchor'],    floor: 'sand', start: true, say: 'A torch crackles over an old anchor.' }
        }
    },
    treasure: {
        items: ['crown', 'gold', 'map', 'key'],
        rooms: {
            music:    { name: 'The Music Room',    lm: 'musicbox', sights: [],           floor: 'planks', start: true, say: 'A golden music box tinkles all by itself.' },
            counting: { name: 'The Counting Room', lm: 'jingle',   sights: ['goldpile'], floor: 'coins', exit: true, say: 'Mountains of gold coins jingle as they slide.' },
            vault:    { name: 'The Pearl Vault',   lm: 'drips',    sights: ['clam'],     floor: 'puddles', say: 'Water drips onto a giant pearl in its shell.' },
            clocks:   { name: 'The Clock Vault',   lm: 'clock',    sights: [],           floor: 'rock', start: true, say: 'A tall clock ticks in the dark.' },
            chains:   { name: 'The Chain Room',    lm: 'chains',   sights: ['armour'],   floor: 'rock', say: 'Chains rattle beside a suit of golden armour.' },
            torches:  { name: 'The Torch Hall',    lm: 'torch',    sights: ['statues'],  floor: 'sand', start: true, say: 'Torches light two golden parrot statues.' },
            gong:     { name: 'The Gong Room',     lm: 'gong',     sights: [],           floor: 'rock', say: 'A big golden gong. Bong!' },
            throne:   { name: 'The Throne Room',   lm: 'parrot',   sights: ['throne'],   floor: 'coins', exit: true, say: 'A jewelled throne, and a parrot guarding it.' }
        }
    }
};

/**
 * Folk words (from the Wayfinder experiment; unused by the game): the characters you meet (the old dead-end gags, now helpers). `hi` starts everything they say,
 * `chat` is what they say when they have nothing to tell you, `lost` is a thing they like to lose (a quest can
 * ask you to find it for them). They/them wording is fine for everyone. Animals don't talk (data/errands.js
 * animals): their `hi` and `chat` are narration of what they do.
 */
NMM.Themes.pirate.folk = {
    goat:     { hi: 'The grumpy goat looks up from its hay.', chat: 'It goes back to munching.' },
    crabby:   { hi: 'The cross crab snaps its claws.', chat: 'It keeps its claws up, just in case.' },
    sleepy:   { hi: 'Yawn. Oh, hello.',         chat: 'Is it bedtime yet?', lost: 'hat' },
    pelican:  { hi: 'The hungry pelican looks you over for a fish.', chat: 'No fish, so it shrugs its wings.', lost: 'letter' },
    rat:      { hi: 'The tidy rat points its broom at your boots.', chat: 'It sweeps until the floor shines.', lost: 'key' },
    cook:     { hi: 'Oi! Hungry?',              chat: 'The stew is nearly ready. Nearly.', lost: 'spoon' },
    monkey:   { hi: 'The cheeky monkey grins.', chat: 'It holds out a banana for you.', lost: 'coconut' },
    snake:    { hi: 'The polite snake bows its head.', chat: 'It coils up for a rest.', lost: 'spyglass' },
    tortoise: { hi: 'The slow tortoise looks up, very slowly.', chat: 'It is in no rush at all.', lost: 'map' },
    octopus:  { hi: 'The friendly octopus waves hello with all eight arms.', chat: 'It keeps on waving.', lost: 'pearls' },
    ghost:    { hi: 'Woooo! Did I scare you?',  chat: 'Sorry. I am a friendly ghost, really.' },
    skeleton: { hi: 'Ahoy! Bones and all!',     chat: 'I have guarded this cave for a hundred years.', lost: 'crown' },
    bat:      { hi: 'The tiny bat opens one eye.', chat: 'You woke it from its nap!' }
};
