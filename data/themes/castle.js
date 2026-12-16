/**
 * NARBE A Maze In Stories - Haunted Castle theme (spooky-cosy, never scary). Same shape as data/themes/pirate.js.
 */

window.NMM = window.NMM || {};
NMM.Themes = NMM.Themes || {};

NMM.Themes.castle = {
    id: 'castle',
    name: 'Haunted Castle',
    short: 'Castle',
    says: 'Explore a friendly haunted castle, from the courtyard to the top of the tower.',
    map: { style: 'blueprint', route: '#ffe066', ink: '#e8f0ff', path: '#3d5a8a', edge: '#c8d8ff', label: 'rgba(16,26,58,0.9)', marker: '#ff9a3c' },

    surfaces: {
        flagstones: { name: 'flagstones',     on: 'on the old flagstones',       group: 'stone',   step: 'step_stone',   look: 'big worn grey castle flagstones with moss in the joints' },
        marble:     { name: 'marble floor',   on: 'on the shiny marble',         group: 'stone',   step: 'step_marble',  look: 'a black and white marble checkerboard floor, polished, with fine veins' },
        steps:      { name: 'stone steps',    on: 'up the stone steps',          group: 'stone',   step: 'step_rock',    look: 'worn sandstone steps seen from above, each step a long slab' },
        gravel:     { name: 'gravel path',    on: 'along the gravel path',       group: 'crunchy', step: 'step_gravel',  look: 'a pale gravel garden path with a few fallen petals' },
        leaves:     { name: 'autumn leaves',  on: 'through the autumn leaves',   group: 'crunchy', step: 'step_leaves',  look: 'crunchy orange, red and brown autumn leaves covering the ground' },
        straw:      { name: 'straw',          on: 'over the straw',              group: 'crunchy', step: 'step_leaves',  look: 'golden straw scattered on a stone floor' },
        grass:      { name: 'wet grass',      on: 'across the wet grass',        group: 'soft',    step: 'step_grass',   look: 'thick dark green lawn with dew drops and tiny white flowers' },
        rug:        { name: 'thick rug',      on: 'along the thick rug',         group: 'soft',    step: 'step_soft',    look: 'a thick deep red patterned carpet with gold swirls' },
        carpet:     { name: 'velvet carpet',  on: 'along the velvet carpet',     group: 'soft',    step: 'step_soft',    look: 'a royal purple velvet carpet runner with a gold border pattern' },
        floorboards:{ name: 'creaky floorboards', on: 'over the creaky floorboards', group: 'wood', step: 'step_creak',  look: 'old dark oak floorboards with knots and a few nail heads' },
        drawbridge: { name: 'drawbridge',     on: 'across the drawbridge',       group: 'wood',    step: 'step_bridge',  look: 'thick wooden drawbridge planks with iron studs and chains' },
        puddles:    { name: 'puddles',        on: 'through the puddles',         group: 'water',   step: 'step_puddle',  look: 'wet cobbles with rain puddles reflecting moonlight' },
        moat:       { name: 'shallow moat',   on: 'splashing through the shallow moat', group: 'water', step: 'step_splash', look: 'shallow dark green moat water over stones with lily leaves' },
        cobbles:    { name: 'cobbles',        on: 'over the cobbles',            group: 'stone',   step: 'step_stone',   look: 'rounded dark castle cobbles with moss between them' }
    },

    // mount: where it belongs (data/themes/pirate.js explains them; js/maze/decorator.js mountOf), so squeaking bats
    // are never on the ground: the bats hang from a beam,
    // the fireplace has its chimney in the wall (`breast`), the horse looks out of a stable front (`stable`), the drips
    // run down a pillar to the roof (`tall`), the trapdoor lies in the floor, the library's owl sits up on a shelf.
    // stand (data/themes/pirate.js explains them): the bell hangs in a timber bell frame ('frame'), the owl perches on a
    // tree's branch in the courtyard and on a T-perch on the tower ('branch', 'perch'), the raven's bust is on a marble
    // pedestal ('pedestal'), the frogs are at a pond ('pond'), the crickets on a pumpkin ('pumpkin'), the mice on a
    // barrel ('barrel'), the gargoyle crouches on a pillar ('pillar'), the weathervane turns on its pole ('pole', `vane`:
    // how far it swings round), the cauldron's fire is vented under an iron hood and flue ('hood'), the rain spout has
    // a rain barrel under it ('spout'), the guard's winch raises the dungeon's own portcullis, its chain over a pulley
    // and in through the wall ('winch'), the wind chimes hang from an iron bracket ('bracket'; built in 3D, `chime`:
    // 'stars'). How things move: `pendulum`, `rock` (the rocking chair), `smoke` ([x, y] of the dragon's nostrils as
    // shares of its picture: a curl of smoke as it snores).
    landmarks: {
        clock:     { name: 'grandfather clock', phrase: 'the grandfather clock',   family: 'clicks',  sound: 'lm_bigclock', pendulum: [0.5, 0.57, 0.28], look: 'a tall carved grandfather clock with a moon-face dial (no numbers) and a dark glass door below it for the pendulum' },
        chains:    { name: 'winch',           phrase: 'the rattling chains',       family: 'clicks',  sound: 'lm_chains',   mount: 'wall', stand: 'winch', look: 'a sturdy castle guard in a helmet turning a big wooden winch wound with heavy iron chain, raising the dungeon\'s portcullis gate' },
        armour:    { name: 'suit of armour',  phrase: 'the clanking armour',       family: 'clicks',  sound: 'lm_armour',   look: 'an empty shiny suit of armour on a stand, its visor half open' },
        teaparty:  { name: 'tea table',       phrase: 'the clinking teacups',      family: 'clicks',  sound: 'lm_teacups',  look: 'two friendly ghosts having tea at a little round table with a flowery teapot, teacups and cakes (no steam drawn)', fx: 'steam' },
        organ:     { name: 'pipe organ',      phrase: 'the pipe organ',            family: 'music',   sound: 'lm_organ',    look: 'a friendly ghost in an old-fashioned coat playing a small carved pipe organ with golden pipes and candles' },
        musicbox:  { name: 'music box',       phrase: 'the music box',             family: 'music',   sound: 'lm_musicbox', mount: 'raised', look: 'an open music box with a tiny dancing ballerina' },
        harp:      { name: 'harp',            phrase: 'the playing harp',          family: 'music',   sound: 'lm_harp',     look: 'a friendly ghost lady playing a golden harp' },
        choir:     { name: 'humming ghosts',  phrase: 'the humming ghosts',        family: 'music',   sound: 'lm_choir',    mount: 'air', look: 'three small friendly ghosts in a row singing with their mouths in little O shapes' },
        fireplace: { name: 'fireplace',       phrase: 'the crackling fireplace',   family: 'fire',    sound: 'lm_fire',     mount: 'wall', flat: true, breast: true, look: 'a stone fireplace with a cosy crackling fire and two candlesticks on the mantel', fx: 'fire' },
        candles:   { name: 'candelabra',      phrase: 'the flickering candles',    family: 'fire',    sound: 'lm_candles',  look: 'a tall silver candelabra with five lit candles', fx: 'fire' },
        dragon:    { name: 'sleeping dragon', phrase: 'the snoring dragon',        family: 'fire',    sound: 'lm_dragon',   smoke: [0.14, 0.52], look: 'a small round green dragon curled up asleep on a cushion' },
        owl:       { name: 'owl',             phrase: 'the hooting owl',           family: 'birds',   sound: 'lm_owl',      mount: { library: 'shelf' }, stand: { courtyard: 'branch', tower: 'perch' }, grip: 0.03, look: 'a fluffy brown owl with big orange eyes, its feet curled as if round a branch' },
        raven:     { name: 'raven',           phrase: 'the cawing raven',          family: 'birds',   sound: 'lm_raven',    stand: 'pedestal', look: 'a glossy black raven perched on a stone bust, head tilted' },
        cat:       { name: 'black cat',       phrase: 'the purring cat',           family: 'critters', sound: 'lm_purr',    look: 'a fluffy black cat with green eyes curled on a purple cushion' },
        frogs:     { name: 'frogs',           phrase: 'the moat frogs',            family: 'critters', sound: 'lm_frogs',   mount: 'ground', stand: 'pond', look: 'a plump green frog sitting up, ready to croak' },
        crickets:  { name: 'crickets',        phrase: 'the chirping crickets',     family: 'critters', sound: 'lm_crickets', mount: 'ground', stand: 'pumpkin', look: 'two crickets side by side' },
        horse:     { name: 'horse',           phrase: 'the neighing horse',        family: 'critters', sound: 'lm_horse',   mount: 'wall', flat: true, stable: true, look: 'a friendly grey horse looking over a stable half-door' },
        bats:      { name: 'bats',            phrase: 'the squeaking bats',        family: 'critters', sound: 'lm_bats',    mount: 'ceiling', look: 'three little bats hanging upside down side by side' },
        rats:      { name: 'mice',            phrase: 'the squeaking mice',        family: 'critters', sound: 'lm_mice',    stand: 'barrel', look: 'two little mice nibbling a wedge of cheese' },
        drips:     { name: 'drips',           phrase: 'the dripping water',        family: 'water',   sound: 'lm_drips',    mount: 'wall', flat: true, tall: true, build: 'seep', look: 'a mossy stone pillar at the wall, water seeping from a crack down it into a little wooden bucket (no drops drawn)', fx: 'drips' },
        fountain:  { name: 'fountain',        phrase: 'the splashing fountain',    family: 'water',   sound: 'lm_fountain', look: 'a small stone fountain basin with a fish statue in the middle (no water drawn)', fx: 'spray' },
        rain:      { name: 'rain barrel',     phrase: 'the splashing rain barrel', family: 'water',   sound: 'lm_rain',     mount: 'wall', at: 1.75, stand: 'spout', look: 'a grumpy stone gargoyle rain spout (no water drawn)', fx: 'stream' },
        cauldron:  { name: 'cauldron',        phrase: 'the bubbling cauldron',     family: 'water',   sound: 'lm_cauldron', stand: 'hood', look: 'a big black cauldron of glowing green potion over a small fire (no steam drawn)', fx: 'steam' },
        wind:      { name: 'weathervane',     phrase: 'the windy weathervane',     family: 'wind',    sound: 'lm_wind',     stand: 'pole', vane: 0.5, look: 'an iron weathervane: a little dragon standing on an arrow, on a short spindle' },
        door:      { name: 'rocking chair',   phrase: 'the rocking chair, rocking on the boards', family: 'wind',   sound: 'lm_rocking',  mount: 'ground', rock: 0.05, look: 'a friendly granny ghost knitting in an old wooden rocking chair' },
        pages:     { name: 'big book',        phrase: 'the rustling big book',     family: 'wind',    sound: 'lm_pages',    look: 'a friendly ghost reading a huge open old book on a carved wooden lectern (no writing)' },
        bell:      { name: 'bell',            phrase: 'the bell',                  family: 'bells',   sound: 'lm_castlebell', stand: 'frame', look: 'a big bronze bell hanging from a loop on its crown, a rope hanging from its clapper' },
        chimes:    { name: 'wind chimes',     phrase: 'the wind chimes',           family: 'bells',   sound: 'lm_chimes',   mount: 'wall', at: 0.9, build: 'chimes', chime: 'stars', stand: 'bracket', look: 'glass wind chimes shaped like little stars hanging from a small iron ring' },
        gargoyle:  { name: 'gargoyle',        phrase: 'the grumbling gargoyle',    family: 'wind',    sound: 'lm_gargoyle', stand: 'pillar', look: 'a small stone gargoyle with a grumpy face and tiny wings, crouching' },
        trapdoor:  { name: 'trapdoor',        phrase: 'the creaking trapdoor',     family: 'wind',    sound: 'lm_door',     mount: 'flat', build: 'trapdoor', look: 'an old wooden trapdoor set in a square of stone floor, with an iron ring handle, half open' },
        spinning:  { name: 'spinning wheel',  phrase: 'the whirring spinning wheel', family: 'clicks', sound: 'lm_wheel',    look: 'a friendly old ghost lady spinning golden thread at an old wooden spinning wheel' }
    },

    gags: {
        ghost:     { name: 'a friendly ghost',   sound: 'gag_ghost',     line: 'Boo! Ha ha, only joking. Wrong way, though.',              look: 'a round friendly white ghost with rosy cheeks waving both hands', home: { set: 'wardrobe', name: 'the old wardrobe', out: { set: 'tomb', name: 'the old gravestone' } } },
        bat:       { name: 'a tiny bat',         sound: 'gag_bat',       line: 'The tiny bat wakes up with a start, then folds its wings again. This is a dead end.',                          look: 'a tiny fluffy brown bat hanging upside down, wings wrapped round it, one eye open', home: { set: 'roost', name: 'the bat roost', hang: 'wall' } },
        knight:    { name: 'a sleepy knight',    sound: 'gag_knight',    line: 'Halt! Who goes there? Oh. Nothing to guard here. Back you go.', look: 'a sleepy knight in slightly too-big armour leaning on a spear, helmet over his eyes', home: { set: 'door', name: 'the guard room door', with: ['barrels'] } },
        librarian: { name: 'a ghost librarian',  sound: 'gag_shush',     line: 'Shhh! Dead end. Quietly turn around, please.',             look: 'a ghost librarian with glasses and a bun holding a stack of books, finger to her lips', home: { set: 'desk', name: 'the library desk' } },
        spider:    { name: 'a spider in a top hat', sound: 'gag_spider', line: 'The spider in a top hat tips its hat. It spun this whole corner. Lovely, but there is no way through.', look: 'a polite fuzzy spider wearing a tiny top hat and bow tie, sitting in a web', home: { set: 'web', name: 'the cobweb corner' } },
        butler:    { name: 'a skeleton butler',  sound: 'gag_butler',    line: 'Ahem. This is the broom cupboard. May I suggest another way?', look: 'a tall skeleton butler in a black tailcoat holding a silver tray with a teacup', home: { set: 'door', name: 'the broom cupboard', with: ['broom'] } },
        portrait:  { name: 'a talking portrait', sound: 'gag_portrait',  line: 'Oh! Don\'t stare at me! Look, the way out is not here.',   look: 'a gold-framed portrait of a grand lady with a huge powdered wig and a red gown, talking and pointing out of the picture', home: { set: 'gallery', name: 'the portrait corner' } },
        dragon:    { name: 'a little dragon',    sound: 'gag_dragon',    line: 'The little dragon hiccups, and a puff of smoke pops out. This is a dead end.',               look: 'a little purple dragon sitting up, its cheeks puffed out with a hiccup, wings half open, tail curled round its feet', home: { set: 'hoard', name: "the dragon's treasure", puff: true } },
        count:     { name: 'a sleepy count',     sound: 'gag_yawn',      line: 'Too early! I don\'t do mornings. Or dead ends. Go!',       look: 'a sleepy pale count in a high-collared cape and nightcap holding a candle, yawning (no fangs)', home: { set: 'door', name: "the count's bedroom door" } },
        mouse:     { name: 'a mouse with a candle', sound: 'gag_mouse',  line: 'The mouse with a candle holds its candle up high. It is dark down here, and empty.',     look: 'a little mouse in a nightshirt holding a tiny candle', home: { set: 'hole', name: 'the mouse hole' } },
        gargoyle:  { name: 'a grumpy gargoyle',  sound: 'gag_gargoyle',  line: 'Grrr. I\'ve sat here five hundred years. Nobody gets past. Shoo.', look: 'a grumpy stone gargoyle with folded wings and crossed arms', home: { set: 'plinth', name: "the gargoyle's perch" } },
        jester:    { name: 'a ghost jester',     sound: 'gag_jester',    line: 'Ta-da! The joke\'s on you! Dead end! Hee hee!',            look: 'a see-through ghost jester with a three-pointed bell hat doing a little bow', home: { set: 'stage', name: "the jester's stage" } },
        cook:      { name: 'the castle cook',    sound: 'gag_cook',      line: 'Out of my pantry! The way you want is back there!',        look: 'a round castle cook with a tall hat holding a rolling pin and a pie', home: { set: 'door', name: 'the pantry door', with: ['sacks', 'barrels'] } }
    },

    sights: {
        // setting (js/maze/decorator.js settingOf; its size and room make sense for what it is): 'room' a
        // room the size of a cell seen through its doorway, furnished in 3D as its `room` (js/render/kit.js ROOMS); 'yard' a
        // yard of open ground with low walls round it; 'view' something big out on the open ground at its real size, seen
        // over a low wall. `floor`: the room's or the yard's own floor (assets/tex/<theme>/floor-<floor>). build: made in 3D
        // by the kit instead of a picture (js/render/kit.js BUILDS); support: what the kit builds round its single-subject
        // picture (SUPPORTS: the flying books' copies, the nook's lamp, a wall hook and cords for framed pictures).
        well:       { setting: 'yard', floor: 'grass', name: 'old well',        phrase: 'past the old well',          sound: 'sight_plop',   look: 'an old stone wishing well with a little wooden roof and a bucket' },
        statue:     { setting: 'yard', floor: 'cobbles', name: 'knight statue',   phrase: 'past the statue',            sound: null,           look: 'a stone statue of a knight on a horse on a mossy plinth' },
        pumpkins:   { setting: 'yard', floor: 'leaves', name: 'pumpkin patch',   phrase: 'past the pumpkin patch',     sound: null,           look: 'a pumpkin patch with big orange pumpkins, one carved with a smile and glowing' },
        stables:    { setting: 'yard', floor: 'cobbles', name: 'stables',         phrase: 'past the stables',           sound: 'sight_straw',  build: 'stables', look: 'a wooden stable with hay bales, a saddle on a rail and a lantern' },
        topiary:    { setting: 'yard', floor: 'gravel', name: 'hedge animals',   phrase: 'past the hedge animals',     sound: null,           look: 'two clipped topiary hedge animals: a dragon and a cat' },
        shelves:    { setting: 'room', room: 'library', floor: 'floorboards', name: 'tall bookshelves', phrase: 'past the tall bookshelves', sound: null,           look: 'very tall bookshelves full of old books with a rolling ladder' },
        floating:   { setting: 'room', room: 'library', floor: 'carpet', name: 'floating books',  phrase: 'past the floating books',    sound: 'sight_pages',  support: 'flock', look: 'an old open book flying with its glowing pages spread like wings' },
        nook:       { setting: 'room', room: 'study', floor: 'rug', name: 'reading nook',    phrase: 'past the reading nook',      sound: null,           support: 'lamp', look: 'a cosy armchair with a blanket and a little side table with a cup of cocoa' },
        globe:      { setting: 'room', room: 'study', floor: 'marble', name: 'giant globe',     phrase: 'past the giant globe',       sound: null,           look: 'a giant old world globe on a carved wooden stand, with a telescope beside it' },
        owlbooks:   { setting: 'room', room: 'library', floor: 'floorboards', name: 'sleepy owl',      phrase: 'past the owl on the books',  sound: null,           look: 'a tiny sleepy owl wearing reading glasses on top of a book pile' },
        paintings:  { setting: 'room', room: 'parlour', floor: 'carpet', name: 'portraits',       phrase: 'past the portraits',         sound: null,           support: 'wall', look: 'three funny gold-framed portraits grouped together: a king, a dog in a ruff, a baby with a crown' },
        armourrow:  { setting: 'room', room: 'parlour', floor: 'marble', name: 'row of armour',   phrase: 'past the row of armour',     sound: 'sight_clank',  look: 'three suits of armour in a row holding banners (plain banners, no symbols)' },
        chandelier: { setting: 'room', room: 'parlour', floor: 'rug', name: 'velvet sofa',     phrase: 'past the velvet sofa',       sound: null,           look: 'a long purple velvet sofa with gold legs, fat cushions and a sleeping cat' },
        piano:      { setting: 'room', room: 'parlour', floor: 'marble', name: 'grand piano',     phrase: 'past the grand piano',       sound: 'sight_piano',  look: 'a friendly ghost in a tailcoat playing a black grand piano with candles on it' },
        banquet:    { setting: 'room', room: 'hall', floor: 'floorboards', name: 'banquet table',   phrase: 'past the banquet table',     sound: null,           look: 'a long banquet table with a roast, fruit, a cake and candlesticks' },
        cell:       { setting: 'room', room: 'cell', floor: 'straw', name: 'sleeping troll',  phrase: 'past the sleeping troll',    sound: 'sight_snore',  look: 'a big iron cage with its door open and a big friendly troll asleep inside, hugging a teddy bear' },
        barrels:    { setting: 'room', room: 'store', floor: 'straw', name: 'barrels',         phrase: 'past the barrels',           sound: null,           look: 'old wooden barrels and a crate stacked together' },
        potions:    { setting: 'room', room: 'potions', floor: 'flagstones', name: 'potion shelves',  phrase: 'past the potion shelves',    sound: 'sight_bubble', look: 'shelves of glowing potion bottles in every colour, with jars and a skull-free hourglass' },
        oldchests:  { setting: 'room', room: 'store', floor: 'flagstones', name: 'locked chests',   phrase: 'past the locked chests',     sound: 'sight_clank',  look: 'three old chests wrapped in chains and big padlocks' },
        rack:       { setting: 'room', room: 'store', floor: 'puddles', name: 'old cart',        phrase: 'past the old cart',          sound: null,           look: 'an old wooden handcart full of turnips and a lantern' },
        telescope:  { setting: 'yard', floor: 'flagstones', name: 'telescope',       phrase: 'past the telescope',         sound: null,           look: 'a big brass telescope on a tripod pointing up at the stars' },
        wizard:     { setting: 'room', room: 'study', floor: 'carpet', name: "wizard's desk",   phrase: "past the wizard's desk",     sound: 'sight_bubble', look: 'a wizard\'s desk with bubbling bottles, a quill, an open spellbook (no text) and a crystal' },
        crystalball:{ setting: 'room', room: 'study', floor: 'carpet', name: 'crystal ball',    phrase: 'past the crystal ball',      sound: 'sight_shimmer', look: 'a glowing crystal ball on a little claw stand with purple swirls inside' },
        orrery:     { setting: 'room', room: 'study', floor: 'floorboards', name: 'star globe',      phrase: 'past the star globe',        sound: null,           look: 'a brass orrery of planets on rings with a little glowing sun' },
        moonwindow: { setting: 'room', room: 'study', floor: 'flagstones', name: 'star chart',      phrase: 'past the star chart',        sound: null,           support: 'wall', cords: 2, look: 'a big framed star chart of stars and planets (no writing)' },
        // (a walk-in room, data/rooms.js: the dusty old kitchen a teapot was left in; on no place's list, it is the room
        // js/maze/decorator.js names for that thing. Its iron range is built in 3D: range)
        kitchen:    { setting: 'room', room: 'kitchen', floor: 'flagstones', name: 'old kitchen',  phrase: 'past the old kitchen',       sound: 'sight_clank',  support: 'range', look: 'an old black iron kitchen range with a big copper pot and a dented kettle on top, its oven door a little open, a few cobwebs' }
    },

    props: {
        cypress: { look: 'a tall dark green cypress tree', h: 5.8 },
        urnflowers: { look: 'a stone urn overflowing with purple and white flowers', h: 1.4 },
        lamp: { look: 'an old iron lamp post with a glowing lantern', h: 3.3 },
        haybale: { look: 'a round golden bale of hay', h: 1.2 },
        bookcase: { look: 'a tall wooden bookcase full of colourful old books', h: 3.3 },
        bookpile: { look: 'a wobbly pile of old leather books', h: 1 },
        readinglamp: { look: 'a brass reading lamp on a tall stand with a green glass shade, glowing', h: 1.9 },
        armchair: { look: 'a cosy red leather armchair', h: 1.2 },
        bust: { look: 'a white marble bust of a smiling old king on a tall plinth', h: 2.2 },
        pottedpalm: { look: 'a potted palm in a big brass pot', h: 2.3 },
        candlestand: { look: 'a tall golden candle stand with three lit candles', h: 2, fx: 'fire' },
        vase: { look: 'a tall blue and white vase full of flowers', h: 1.5 },
        torchpillar: { look: 'a thick stone pillar with a burning torch in an iron bracket', h: 3.4, fx: 'fire' },
        dbarrels: { look: 'two old wooden barrels with a lantern on top', h: 1.5 },
        strawpile: { look: 'a soft pile of golden straw', h: 0.7 },
        bench: { look: 'a rough wooden bench', h: 0.9 },
        banner: { look: 'a tall pole with a long purple banner (plain, no symbols)', h: 4.2 },
        potplant: { look: 'a big clay pot with a little round tree', h: 1.6 },
        crystalpillar: { look: 'a short stone pillar with a glowing blue crystal on top', h: 1.9 },
        smallchest: { look: 'a small wooden chest with brass corners', h: 0.8 }
    },

    areas: {
        courtyard: {
            name: 'The Courtyard',
            layout: 'winding',          // winding paths (js/maze/generator.js STYLES)
            music: 'castle_courtyard',
            look: {
                outdoor: true, border: { style: 'hedge', wall: 'b' }, floor: 'grass', fog: '#4a4a7a', sun: '#cdd8ff', sky: '#3a3a70', ground: '#2a3a2a', particles: 'fireflies',
                // The maze kit (js/render/kit.js): a moonlit hedge maze with gravel paths, stone kerbs, paved squares
                // at the forks, lamp posts and potted topiary.
                kit: {
                    atmosphere: { fill: '#91c6ff', bounce: 0.32, pool: '#acbfff', strength: 0.43, scale: 0.77, skyTint: '#d6d3ff', horizonHeight: 0.092 },
                    finish: { edge: 'leaf', inlay: 'garden', accent: '#dba459' },
                    // open lawns and clipped hedge blocks beside the paths (js/render/kit.js groundOf)
                    grounds: { share: 0.45, dress: ['bush', 'bush', 'topiary'], dressChance: 0.45 },
                    overlook: { style: 'baluster', kind: 'rail', h: 1.05 }, outside: { blend: { mat: 'castle/floor-leaves', tile: 3.8, amount: 0.42 }, ground: 'castle/floor-grass', y: -0.03, tile: 3 },   // low hedge: the castle grounds
                    // the castle grounds (js/render/land.js): dark oaks and cypresses, clipped hedges, urns of flowers on
                    // plinths, lamp posts lit along the lawns, rolling hills toward the haze
                    land: { scene: 'gardens', near: { bush: 3, cypress: 2, urn: 1 }, band: { tree: 4, cypress: 3, bush: 3, hedge: 1.2, urn: 0.8, lamppost: 0.7, boulder: 0.5 }, hills: { h: 3 }, dense: 0.45,
                        crown: 'castle/mat-hedge', crownTint: '#c8d8c0', crownTint2: '#b0c4ac', bush: 'castle/mat-hedge', bushTint: '#d0e0c8', bushTint2: '#e0ecd8', bark: '#4a3a2c',
                        stone: 'castle/mat-stone', rock: 'castle/mat-stone', rockTint: '#b0b0b8', lamp: '#ffc27a', pool: '#ffd9a0', iron: '#26262c' },
                    wall: { detail: 'ivy', mat: 'castle/mat-hedge', h: 3.1, tile: 1.5, hedge: true },
                    floor: { mat: 'castle/mat-gravel', tile: 1.5 },
                    plaza: { mat: 'castle/mat-paving', tile: 3 },
                    trim: { mat: 'castle/mat-stone', h: 0.2, d: 0.16, tile: 1 },
                    stone: 'castle/mat-stone',
                    lamp: 'post', props: ['topiary'],
                    light: { sky: '#4c5888', ground: '#1a2030', sun: { dir: [-0.35, 0.8, -0.45], color: '#aebcff', k: 0.42 }, lamp: '#ffc27a', lampK: 2.6, range: 8, fog: ['#9072bd', 9, 34] }
                },
                wall: 'a castle stone wall of big grey blocks with ivy and iron lanterns glowing warm yellow',
                wall2: 'a tall clipped dark green hedge with red roses and a little lantern',
                panorama: 'a friendly haunted castle at twilight: a deep blue and purple sky with a big glowing full moon and stars, a castle with many turrets and warm lit windows, misty hills.'
            },
            surfaces: ['cobbles', 'gravel', 'grass', 'leaves', 'drawbridge', 'moat'],
            landmarks: ['fountain', 'owl', 'frogs', 'horse', 'crickets', 'bell', 'chimes', 'raven'],
            gags: ['ghost', 'knight', 'gargoyle', 'jester'],
            sights: ['well', 'statue', 'pumpkins', 'stables', 'topiary'],
            props: ['cypress', 'urnflowers', 'lamp', 'haybale'],
            exit: { name: 'the great door', phrase: 'the great castle door', look: 'a huge arched wooden castle door with iron hinges, open, warm light inside' },
            treasure: { name: 'a golden key' }
        },
        library: {
            name: 'The Library',
            layout: 'aisles',          // aisles between stacks that join up again (js/maze/generator.js STYLES)
            music: 'castle_library',
            look: {
                outdoor: false, border: { style: 'shelf', wall: 'a' }, floor: 'floorboards', ceilingHeight: 4.6, fog: '#3a2618', sun: '#ffd9a0', sky: '#2a1a10', ground: '#3a2618', particles: 'motes',
                // The maze kit (js/render/kit.js): Aisles of tall bookcases under beamed ceilings, rugs in the reading rooms, hanging lamps, tables of books.
                kit: {
                    atmosphere: { fill: '#919de4', pool: '#ffb75a', strength: 0.33, scale: 0.52, skyTint: '#d0c4ff', horizon: '#716399', horizonHeight: 0.092 },
                    finish: { edge: 'bind', inlay: 'rug', vault: 'coffer', accent: '#c89758' },
                    overlook: { style: 'tracery', kind: 'window', sill: 1.0, top: 2.6 }, outside: { scene: 'citadel', ground: 'castle/floor-grass', y: -7, tile: 5, view: 'castle/sky-courtyard' },   // tall windows over the grounds
                    // (books only along runs of shelving: a stack's ends and the stubs between corners are panelled,
                    // about one bay in five is plain panelling, posts at the corners, a cornice along the top)
                    wall: { detail: 'stacks', mat: 'castle/mat-bookshelf', h: 3.4, tile: 2.6, ends: { mat: 'castle/mat-wainscot', tile: [1.8, 3.4] }, mix: { mat: 'castle/mat-wainscot', tile: [1.8, 3.4], share: 0.2 } },
                    posts: { mat: 'castle/mat-darkwood', w: 0.18 },
                    cornice: { mat: 'castle/mat-darkwood', h: 0.16, d: 0.07 },
                    ceiling: { mat: 'castle/ceil-library', tile: 4 },
                    floor: { mat: 'castle/floor-floorboards', tile: 2 },
                    plaza: { mat: 'castle/floor-rug', tile: 2.5 },
                    trim: { mat: 'castle/mat-darkwood', h: 0.28, d: 0.08, tile: 1 },
                    ribs: { mat: 'castle/mat-darkwood', every: 1.2, w: 0.09, d: 0.06, tile: 1 },
                    beams: { mat: 'castle/mat-darkwood', every: 2, w: 0.26, h: 0.24, tile: 1 },
                    stone: 'castle/mat-darkwood', wood: 'castle/mat-darkwood',
                    square: 0.35, lamp: 'lantern', props: ['table'],
                    light: { sky: '#7a5a3a', ground: '#2a1a10', lamp: '#ffc27a', lampK: 2.8, range: 6.5, fog: ['#1a1008', 7, 24] }
                },
                wall: 'a wall of tall wooden bookshelves full of old coloured books with a rolling ladder',
                wall2: 'dark wood panelling with candle sconces and small framed paintings of landscapes',
                ceiling: 'a vaulted wooden library ceiling with carved beams and a warm glow'
            },
            surfaces: ['floorboards', 'rug', 'carpet', 'marble'],
            // (no lit candles loose among the books: the granny ghost knitting in her rocking chair instead)
            landmarks: ['pages', 'clock', 'fireplace', 'owl', 'cat', 'musicbox', 'door', 'spinning'],
            gags: ['librarian', 'spider', 'ghost', 'butler'],
            sights: ['shelves', 'floating', 'nook', 'globe', 'owlbooks'],
            props: ['bookcase', 'bookpile', 'readinglamp', 'armchair'],
            exit: { name: 'the secret bookcase', phrase: 'the secret bookcase door', look: 'a bookcase swung open like a door, revealing a glowing secret passage' },
            treasure: { name: 'a magic book' }
        },
        portrait: {
            name: 'The Portrait Hall',
            layout: 'halls',          // long halls with rooms off them (js/maze/generator.js STYLES)
            music: 'castle_portrait',
            look: {
                outdoor: false, border: { style: 'rope', wall: 'a' }, floor: 'marble', ceilingHeight: 5.6, fog: '#3a1a2a', sun: '#ffe0c0', sky: '#2a1420', ground: '#3a1a2a', particles: 'motes',
                // The maze kit (js/render/kit.js): Red damask halls over oak panelling, marble pilasters, portraits in gilt frames, candle sconces.
                kit: {
                    atmosphere: { fill: '#899ae8', pool: '#ffb266', strength: 0.27, scale: 0.58, skyTint: '#e5d5ff', horizon: '#716399', horizonHeight: 0.092 },
                    finish: { edge: 'bind', inlay: 'rug', vault: 'gilt', accent: '#deb673' },
                    overlook: { style: 'tracery', kind: 'window', sill: 0.9, top: 3.0 }, outside: { scene: 'citadel', ground: 'castle/floor-grass', y: -7, tile: 5, view: 'castle/sky-courtyard' },   // tall windows over the grounds
                    wall: { detail: 'gilt', mat: 'castle/mat-damask', h: 3.8, tile: 1.5 },
                    dado: { mat: 'castle/mat-wainscot', h: 1.1, tile: [2.4, 1.1], rail: 'castle/mat-darkwood' },
                    ceiling: { mat: 'castle/ceil-portrait', tile: 4 },
                    floor: { mat: 'castle/floor-marble', tile: 2 },
                    plaza: { mat: 'castle/mat-marble', tile: 1.5 },
                    trim: { mat: 'castle/mat-darkwood', h: 0.2, d: 0.05, tile: 1 },
                    ribs: { fillet: '#e8ae49', mat: 'castle/mat-marble', at: 'ends', w: 0.34, d: 0.1, tile: 1.5 },
                    // (the paintings in the frames, a different one in every frame in sight: js/render/kit.js pickPainting.
                    // The first four, square; then 35 of the castle's cast in new poses, clothes and shapes:
                    // tools/art-jobs.cjs PORTRAITS. A painting that has to go is `skip: [cell]`, its redo a new sheet.)
                    pictures: { chance: 0.7, sets: [
                        { tex: 'castle/mat-portraits', grid: [2, 2], shape: 'square', pad: 0.004 },
                        { tex: 'castle/portraits-busts-a', grid: [3, 2], shape: 'bust' },
                        { tex: 'castle/portraits-busts-b', grid: [3, 2], shape: 'bust', skip: [2, 3] },   // (a signature; a low neckline)
                        { tex: 'castle/portraits-tall-a', grid: [2, 2], shape: 'tall' },
                        { tex: 'castle/portraits-tall-b', grid: [2, 2], shape: 'tall', skip: [0] },       // (numerals on the clock)
                        { tex: 'castle/portraits-wide-a', grid: [2, 2], shape: 'wide' },
                        { tex: 'castle/portraits-wide-b', grid: [2, 2], shape: 'wide' },
                        { tex: 'castle/portraits-busts-c', grid: [3, 2], shape: 'bust' },
                        { tex: 'castle/portraits-tall-c', grid: [2, 2], shape: 'tall' }
                    ] },
                    stone: 'castle/mat-marble',
                    square: 0.35, lamp: 'sconce', flame: 'candle', lampEvery: 2, props: ['pedestal'],
                    light: { sky: '#8a5a5a', ground: '#2a1418', lamp: '#ffc890', lampK: 2.6, range: 6.5, fog: ['#1e0c12', 7, 24] }
                },
                wall: 'deep red damask wallpaper with gold-framed portraits of funny castle people and pets',
                wall2: 'white marble pillars between tall arched windows full of moonlight and stars',
                ceiling: 'an ornate plaster ceiling with gold mouldings and painted clouds'
            },
            surfaces: ['marble', 'carpet', 'rug', 'floorboards'],
            landmarks: ['organ', 'harp', 'armour', 'teaparty', 'choir', 'candles', 'clock', 'cat'],
            gags: ['portrait', 'butler', 'count', 'ghost'],
            sights: ['paintings', 'armourrow', 'chandelier', 'piano', 'banquet'],
            props: ['bust', 'pottedpalm', 'candlestand', 'vase'],
            exit: { name: 'the grand staircase', phrase: 'the grand staircase', look: 'the bottom of a grand curving staircase with a red carpet and golden banisters going up' },
            treasure: { name: 'a silver goblet' }
        },
        dungeon: {
            name: 'The Dungeon',
            layout: 'rings',          // passages that loop round (js/maze/generator.js STYLES)
            music: 'castle_dungeon',
            look: {
                outdoor: false, border: { style: 'stone', wall: 'a' }, floor: 'flagstones', ceilingHeight: 4.6, fog: '#1e2a24', sun: '#ffb070', sky: '#141a16', ground: '#1e2a24', particles: 'embers',
                // The maze kit (js/render/kit.js): Rough stone passages under heavy beams, torches in iron brackets, barrels and crates.
                kit: {
                    atmosphere: { fill: '#529fc3', pool: '#79c9bb', strength: 0.26, scale: 0.57, skyTint: '#c3d9ff', horizon: '#625983', horizonHeight: 0.092 },
                    finish: { edge: 'crack', inlay: 'drain', vault: 'vault', accent: '#998775' },
                    overlook: { style: 'grille', kind: 'window', sill: 1.75, top: 2.45, bars: true }, outside: { scene: 'wildwood', ground: 'castle/floor-grass', y: 1.72, tile: 3, view: 'castle/sky-courtyard' },   // barred windows at grass level
                    wall: { detail: 'masonry', mat: 'castle/mat-dungeonstone', h: 3.2, tile: 2, rough: 0.07 },
                    ceiling: { mat: 'castle/ceil-dungeon', tile: 4 },
                    floor: { mat: 'castle/floor-flagstones', tile: 2 },
                    plaza: { mat: 'castle/floor-flagstones', tile: 2.5 },
                    beams: { mat: 'castle/mat-darkwood', every: 2, w: 0.3, h: 0.3, tile: 1 },
                    stone: 'castle/mat-dungeonstone', crate: 'pirate/mat-crate', barrel: 'pirate/mat-barrel',
                    square: 0.35, lamp: 'sconce', flame: 'torch', props: ['barrels', 'crates'],
                    light: { sky: '#4a5a50', ground: '#141a16', lamp: '#ff9a40', lampK: 3.0, range: 6.5, fog: ['#0a0e0c', 6, 22] }
                },
                wall: 'a dungeon wall of rough grey stone blocks with moss, an iron torch bracket with a warm flame',
                wall2: 'stone dungeon wall with an old iron-barred door and hanging keys',
                ceiling: 'a low stone vaulted dungeon ceiling with cobwebs and warm torch light'
            },
            surfaces: ['flagstones', 'straw', 'puddles', 'steps'],
            landmarks: ['chains', 'drips', 'rats', 'bats', 'cauldron', 'trapdoor', 'dragon', 'gargoyle'],
            gags: ['cook', 'bat', 'mouse', 'knight', 'spider'],
            sights: ['cell', 'barrels', 'potions', 'oldchests', 'rack'],
            props: ['torchpillar', 'dbarrels', 'strawpile', 'bench'],
            exit: { name: 'the stairs up', phrase: 'the stairs up out of the dungeon', look: 'a stone stairway going up through an arch toward warm light' },
            treasure: { name: 'a crystal ball' }
        },
        tower: {
            name: 'The Tower',
            layout: 'spiral',          // passages that wind round and up (js/maze/generator.js STYLES)
            music: 'castle_tower',
            look: {
                outdoor: true, border: { style: 'stone', wall: 'a' }, floor: 'flagstones', fog: '#2a3a6a', sun: '#d8e4ff', sky: '#1a2450', ground: '#2a3050', particles: 'stars',
                // The maze kit (js/render/kit.js): Battlemented walls of pale tower stone under the moon, flagstone landings, torches.
                kit: {
                    atmosphere: { fill: '#6da7ff', pool: '#89bcff', strength: 0.41, scale: 0.49, skyTint: '#b4d6ff', horizonHeight: 0.092 },
                    finish: { edge: 'crack', inlay: 'rose', accent: '#b7cfee' },
                    overlook: { style: 'baluster', kind: 'rail', h: 1.05 }, outside: { scene: 'citadel', ground: 'castle/floor-grass', y: -9, tile: 6 },   // the battlements: the grounds far below
                    wall: { detail: 'heraldry', mat: 'castle/mat-towerstone', h: 3.0, tile: 2 },
                    room: { ceil: 'castle/ceil-library', light: 'lantern' },     // its rooms (the wizard's study): beamed, lantern-lit
                    floor: { mat: 'castle/floor-flagstones', tile: 2 },
                    plaza: { mat: 'castle/floor-flagstones', tile: 2.5 },
                    trim: { mat: 'castle/mat-towerstone', h: 0.22, d: 0.12, tile: 1 },
                    crenel: { mat: 'castle/mat-towerstone', w: 0.6, gap: 0.45, h: 0.6, d: 0.5, tile: 1 },
                    stone: 'castle/mat-towerstone', crate: 'pirate/mat-crate', barrel: 'pirate/mat-barrel',
                    lamp: 'torch', props: ['barrels', 'crates'],
                    light: { sky: '#5a6898', ground: '#1a2038', sun: { dir: [0.35, 0.75, 0.4], color: '#c8d4ff', k: 0.45 }, lamp: '#ffb060', lampK: 2.4, range: 7, fog: ['#49859a', 10, 36] }
                },
                wall: 'castle tower battlements: pale stone with crenellations along the top and little arrow-slit windows',
                wall2: 'pale tower stone with a big arched window and a flag pole bracket',
                panorama: 'the view from the top of a castle tower at night: a sky full of stars and a glowing green-blue aurora, a huge moon, a wide valley far below with a river and a little village with lights.'
            },
            surfaces: ['steps', 'flagstones', 'carpet', 'floorboards'],
            landmarks: ['wind', 'bell', 'owl', 'raven', 'chimes', 'rain', 'harp', 'dragon'],
            gags: ['jester', 'gargoyle', 'count', 'dragon'],
            sights: ['telescope', 'wizard', 'crystalball', 'orrery', 'moonwindow'],
            props: ['banner', 'potplant', 'crystalpillar', 'smallchest'],
            exit: { name: 'the top of the tower', phrase: 'the very top of the tower', look: 'a little wooden door open onto the tower rooftop under a huge full moon and stars' },
            treasure: { name: "the king's crown" }
        }
    },

    chest: { look: 'a small jewelled casket of gold and purple velvet, open, glowing softly' },

    /** Things a quest asks you to find, carry or deliver (see pirate.js). */
    items: {
        key:        { name: 'the golden key',        short: 'Golden Key',   h: 0.55, look: 'a big ornate golden key with a heart-shaped handle' },
        book:       { name: 'the magic book',        short: 'Magic Book',   h: 0.55, look: 'a thick magic spell book with a purple cover and a glowing gold clasp' },
        goblet:     { name: 'the silver goblet',     short: 'Goblet',       h: 0.55, look: 'a silver goblet set with blue gems' },
        crystalball:{ name: 'the crystal ball',      short: 'Crystal Ball', h: 0.55, look: 'a crystal ball on a little claw-footed stand, swirling purple mist inside' },
        crown:      { name: "the king's crown",      short: "King's Crown", h: 0.55, look: "a golden king's crown with red velvet and a white fur trim" },
        sunhat:     { name: "the horse's sun hat",   short: 'Sun Hat',      h: 0.5,  look: 'a straw sun hat with a ring of flowers and two holes cut for horse ears' },
        candle:     { name: 'the silver candlestick', short: 'Candlestick', h: 0.7,  look: 'a silver candlestick holding a tall white candle (unlit)' },
        wand:       { name: 'the magic wand',        short: 'Magic Wand',   h: 0.6,  look: 'a dark wooden magic wand with a gold star on its tip, lying diagonally' },
        teapot:     { name: 'the teapot',            short: 'Teapot',       h: 0.5,  look: 'a round china teapot painted with pink flowers' },
        invitation: { name: 'the party invitation',  short: 'Invitation',   h: 0.45, look: 'a cream party invitation card with a lavender ribbon and a purple wax seal' },
        cheese:     { name: 'the wedge of cheese',   short: 'Cheese',       h: 0.45, look: 'a big wedge of yellow cheese with round holes' }
    },

    host: { id: 'lavender', name: 'Lady Lavender', h: 1.8, look: 'Lady Lavender, a friendly, elegant lavender-coloured ghost lady in an old-fashioned gown with a lace collar, floating a little above the ground and smiling, whole from head to the hem of her gown' }
};

/**
 * Places data (from the earlier Wayfinder experiment; unused by the game): each area's named places, joined by passages (js/world). Same fields as
 * NMM.Themes.pirate.places: name, `lm` (its own landmark sound, heard through its doorways), `sights`, floor,
 * the line said on first walking in, `start` / `exit`; `items` are the things a quest here can ask for.
 * Every place in an area has its own landmark, so no two places sound alike.
 */
NMM.Themes.castle.places = {
    courtyard: {
        items: ['key', 'sunhat', 'invitation', 'candle'],
        rooms: {
            square:   { name: 'Fountain Square',  lm: 'fountain', sights: ['statue'],   floor: 'cobbles', exit: true, say: 'A fountain splashes by a stone knight on a stone horse.' },
            well:     { name: 'The Wishing Well', lm: 'owl',      sights: ['well'],     floor: 'grass', start: true, say: 'Hoo hoo! An owl hoots from a branch above the old well.' },
            moat:     { name: 'The Moat Bank',    lm: 'frogs',    sights: [],           floor: 'grass', say: 'Splish splash! Frogs croak in the moat beside the bank.' },
            stables:  { name: 'The Stable Yard',  lm: 'horse',    sights: ['stables'],  floor: 'cobbles', say: 'A friendly grey horse neighs hello over the stable door.' },
            pumpkins: { name: 'Pumpkin Patch',    lm: 'crickets', sights: ['pumpkins'], floor: 'leaves', start: true, say: 'Crickets chirp in the pumpkin patch. One pumpkin is smiling!' },
            gate:     { name: 'The Gatehouse',    lm: 'bell',     sights: [],           floor: 'drawbridge', start: true, say: 'Ding dong! A little ghost rings the welcome bell.' },
            garden:   { name: 'The Hedge Garden', lm: 'chimes',   sights: ['topiary'],  floor: 'gravel', say: 'Star chimes tinkle by a hedge dragon and a hedge cat.' },
            steps:    { name: 'The Castle Steps', lm: 'raven',    sights: [],           floor: 'cobbles', exit: true, say: 'A raven caws from its stone perch by the big castle steps.' }
        }
    },
    library: {
        items: ['book', 'candle', 'wand', 'invitation'],
        rooms: {
            reading:  { name: 'The Reading Room',   lm: 'pages',     sights: ['shelves'],  floor: 'floorboards', exit: true, say: 'A ghost rustles the pages of a big book by tall shelves.' },
            clock:    { name: 'The Clock Corner',   lm: 'clock',     sights: ['globe'],    floor: 'marble', start: true, say: 'Tick tock! A grandfather clock stands by a giant globe.' },
            fireside: { name: 'The Fireside',       lm: 'fireplace', sights: ['nook'],     floor: 'rug', start: true, say: 'A fire crackles by a cosy armchair and a cup of cocoa.' },
            loft:     { name: 'The Owl Loft',       lm: 'owl',       sights: ['owlbooks'], floor: 'floorboards', say: 'An owl hoots, and a tiny owl in glasses naps on some books.' },
            cushions: { name: 'The Cushion Room',   lm: 'cat',       sights: [],           floor: 'rug', say: 'A fluffy black cat purrs on a soft purple cushion.' },
            music:    { name: 'The Music Alcove',   lm: 'musicbox',  sights: ['floating'], floor: 'carpet', say: 'A music box tinkles, and books float and twirl in the air.' },
            hall:     { name: 'The Knitting Corner', lm: 'door',     sights: [],           floor: 'carpet', exit: true, say: 'A friendly granny ghost knits, rocking to and fro in her rocking chair.' },
            spinning: { name: 'The Spinning Room',  lm: 'spinning',  sights: [],           floor: 'floorboards', start: true, say: 'Whirr! A friendly ghost spins golden thread on a wheel.' }
        }
    },
    portrait: {
        items: ['goblet', 'teapot', 'invitation', 'candle'],
        rooms: {
            organ:    { name: 'The Organ Gallery',  lm: 'organ',    sights: [],             floor: 'marble', exit: true, say: 'A friendly ghost plays the pipe organ. How grand!' },
            harp:     { name: 'The Harp Room',      lm: 'harp',     sights: [],             floor: 'carpet', say: 'A ghost plays a golden harp. What a lovely tune.' },
            armour:   { name: 'The Armour Gallery', lm: 'armour',   sights: ['armourrow'],  floor: 'marble', say: 'Clank! Shiny suits of armour stand in a row.' },
            tea:      { name: 'The Tea Room',       lm: 'teaparty', sights: [],             floor: 'rug', start: true, say: 'Two ghosts clink their teacups over cake. Tea, anyone?' },
            ballroom: { name: 'The Ballroom',       lm: 'choir',    sights: ['piano'],      floor: 'marble', say: 'Little ghosts hum along to the grand piano.' },
            banquet:  { name: 'The Banquet Hall',   lm: 'candles',  sights: ['banquet'],    floor: 'floorboards', start: true, say: 'Candles flicker over a long table full of yummy food.' },
            landing:  { name: 'The Clock Landing',  lm: 'clock',    sights: ['paintings'],  floor: 'carpet', exit: true, say: 'A grandfather clock ticks by some very funny portraits.' },
            parlour:  { name: 'The Velvet Parlour', lm: 'cat',      sights: ['chandelier'], floor: 'rug', start: true, say: 'A black cat purrs beside a long purple velvet sofa.' }
        }
    },
    dungeon: {
        items: ['crystalball', 'cheese', 'key', 'wand'],
        rooms: {
            winch:    { name: 'The Winch Room',    lm: 'chains',   sights: ['oldchests'], floor: 'steps', exit: true, say: 'Chains rattle round a big winch beside three locked chests.' },
            cellar:   { name: 'The Drippy Cellar', lm: 'drips',    sights: ['rack'],      floor: 'puddles', say: 'Drip, drop! Water plinks by an old cart of turnips.' },
            store:    { name: 'The Cheese Store',  lm: 'rats',     sights: ['barrels'],   floor: 'straw', start: true, say: 'Two little mice squeak and nibble cheese on the barrels.' },
            bats:     { name: 'The Bat Cellar',    lm: 'bats',     sights: [],            floor: 'flagstones', start: true, say: 'Squeak! Three little bats hang upside down from a beam.' },
            potions:  { name: 'The Potion Room',   lm: 'cauldron', sights: ['potions'],   floor: 'flagstones', start: true, say: 'A cauldron bubbles by shelves of glowing potions.' },
            trapdoor: { name: 'The Trapdoor Room', lm: 'trapdoor', sights: [],            floor: 'steps', exit: true, say: 'Creak! An old wooden trapdoor swings open and shut.' },
            den:      { name: "The Dragon's Den",  lm: 'dragon',   sights: [],            floor: 'straw', say: 'A little green dragon snores on a cushion. Shh!' },
            cells:    { name: 'The Old Cells',     lm: 'gargoyle', sights: ['cell'],      floor: 'flagstones', say: 'A gargoyle grumbles. A friendly troll naps with a teddy.' }
        }
    },
    tower: {
        items: ['crown', 'wand', 'crystalball', 'book'],
        rooms: {
            vane:    { name: 'The Weathervane',   lm: 'wind',   sights: [],              floor: 'flagstones', exit: true, say: 'Whoosh! The wind spins a little dragon weathervane.' },
            belfry:  { name: 'The Belfry',        lm: 'bell',   sights: [],              floor: 'floorboards', exit: true, say: 'Bong! A little ghost rings the big bronze bell.' },
            lookout: { name: 'Owl Lookout',       lm: 'owl',    sights: ['telescope'],   floor: 'flagstones', start: true, say: 'An owl hoots beside a big brass telescope.' },
            ledge:   { name: 'The Battlements',   lm: 'raven',  sights: ['moonwindow'],  floor: 'flagstones', say: 'A raven caws beside a big chart of the stars.' },
            balcony: { name: 'The Star Balcony',  lm: 'chimes', sights: ['orrery'],      floor: 'floorboards', say: 'Star chimes tinkle over a little brass globe of planets.' },
            spout:   { name: 'The Rain Spout',    lm: 'rain',   sights: [],              floor: 'steps', start: true, say: 'Splash! A gargoyle spout pours into a rain barrel.' },
            terrace: { name: 'The Moon Terrace',  lm: 'harp',   sights: ['crystalball'], floor: 'carpet', say: 'A ghost plays the harp by a glowing crystal ball.' },
            study:   { name: "The Wizard's Nook", lm: 'dragon', sights: ['wizard'],      floor: 'carpet', start: true, say: "A little dragon snores under the wizard's bubbling desk." }
        }
    }
};

/**
 * Wayfinder folk (see NMM.Themes.pirate.folk): `hi` starts everything they say, `chat` is what they say when they
 * have nothing to tell you, `lost` is a thing they like to lose (a quest can ask you to find it for them).
 */
NMM.Themes.castle.folk = {
    ghost:     { hi: 'Boo! Ha ha, only joking!', chat: 'I do love a good spooky giggle.' },
    bat:       { hi: 'The tiny bat opens one eye.', chat: 'It goes back to its upside-down nap.' },
    knight:    { hi: 'Halt! Oh, a friend!',      chat: 'This armour is a bit big. I will grow into it.', lost: 'key' },
    librarian: { hi: 'Shhh! Oh, hello.',         chat: 'Every book back on its shelf, please.', lost: 'book' },
    spider:    { hi: 'The spider in a top hat tips its hat.', chat: 'It shows off the web it spun all by itself.', lost: 'invitation' },
    butler:    { hi: 'Ahem. Good day.',          chat: 'Tea will be served at once. Or soon-ish.', lost: 'teapot' },
    portrait:  { hi: 'Oh! Hello, darling!',      chat: 'Do I look grand today? Be honest.' },
    dragon:    { hi: 'The little dragon hiccups.', chat: 'Each hiccup makes a little puff of smoke.' },
    count:     { hi: 'Yawn. Good evening.',      chat: 'Is it bedtime yet? I do hope so.', lost: 'candle' },
    mouse:     { hi: 'The mouse with a candle waves its tiny paw.', chat: 'It sniffs the air for cheese.', lost: 'cheese' },
    gargoyle:  { hi: 'Grrr. Oh, it is you.',     chat: 'Five hundred years on this pillar. So comfy.' },
    jester:    { hi: 'Ta-da! Hee hee!',          chat: 'Knock knock! Boo! Boo who? Aw, do not cry!', lost: 'crown' },
    cook:      { hi: 'Oi! Hungry, are we?',      chat: 'The pie is in the oven. Smells good, eh?' }
};
