/**
 * NARBE A Maze In Stories - the errands: things to carry, who has them, who needs them.
 *
 * Errands grow a little more involved from maze to maze and stay kid friendly: a key from someone opens a door, and by
 * the later mazes you may need to bring a thing from an earlier one. Things depend on each other; a pause page shows
 * every thing and what it might do, and a small, minimal bag shows what you carry. Forgot something? Walk back through
 * the mazes before to find what you missed.
 *
 * It is all exploring and finding things that work in the environment: someone stands in the way to your ship and
 * needs three coins, so you find three coins; a key found in maze 3 is needed in maze 7, so you go back maze by maze
 * for it; and you talk to people to get things, information too. So each adventure has, as well as its swaps: a keeper who
 * wants three of something lying about (maze 2), a key lying about in maze 3 for a lock in maze 7, a thing for later
 * lying about in maze 4, and something you are told (a password, the door code, the magic word) that a way out needs.
 *
 * Per adventure:
 *   items   every thing you can carry: name (said in sentences), plural (said for more than one), short (on screen),
 *           art (assets/art/<theme>/item-<art>, default its id), look (what the picture shows: tools/art-jobs.cjs paints
 *           the missing ones), use (what it is for, said on the Items page), info: true for something you are told
 *           and know (it is never handed over, and needs no picture: the bag shows its word).
 *   keepers who of the adventure's characters can stand in a way out (a Free Play errand's last person stands there
 *           when they can: js/game/errands.js freeShape).
 *   animals who of the adventure's characters are animals. Animals don't talk (only people, robots, ghosts and the
 *           like have voice-overs): their own sound plays, then every line of theirs is narration of what they do and
 *           what they want, naming them first ("The cross crab sighs and snaps its claws."). They still
 *           show you things (js/game/errands.js tip) and understand you (the password). Everyone else talks.
 *   tips    what a talking character at a dead end tells you, in their own recorded voice (the characters give a
 *           nudge for an item; in Explore no narrator tells you everything, so it feels like figuring things out):
 *             here    [who][thing]: about a thing still lying about in this maze. Explore hears only this; Guided
 *                     hears it, then the narrator says where ("Look down a side way near the ship's bell.");
 *             behind  [who][thing]: "Did you know?", about a thing this way out needs that was left in a maze
 *                     before (js/game/errands.js whereIs). Both modes hear only this.
 *           Animals show you instead (narration: Explore only that they keep glancing off, Guided what and where).
 *           tools/voice-lines.py records every tip; tests/errands.test.cjs checks every teller who can be there has one.
 *   stages  one per campaign stage (in order):
 *             problem  Guided's briefing: what is going on here (Explore finds out by exploring);
 *             steps    in order. A step is someone at the end of a side way (`who`: a character of that place, at
 *                      home), a stall you walk past (`at`: a travel scene of that place), or things lying about on side
 *                      ways (`find`: the thing; count: how many, default 1; picked up as you walk over them). takes:
 *                      what they need; gives: what they hand over (or tell); later: true when it is for a later maze.
 *                      say: said when it happens; wants: said when you come without what they need; todo: Guided's
 *                      line for it (Explore hears no to-do lines);
 *             exit     needs: what the way out needs (an id twice is two of it); uses: what it keeps (default: all it
 *                      needs; [] keeps nothing back from you; what you know is never kept); gives: handed to you as you
 *                      go through; keeper: who stands in it (they step aside once they have it); bar: what holds it
 *                      shut, as it is built (js/render/world.js setWayOutShut): 'gate' (iron gates and a lock: a key
 *                      turns in it), 'bars' (a portcullis), 'door' (a door stuck fast), 'shutter' (a metal shutter: a
 *                      keycard, a door code), 'stone' (a stone gate), 'dark' (too dark to go on: a lantern), 'portal'
 *                      (the ancient portal asleep: no swirl until its stone is set in it), or none (nothing to see: a
 *                      boat with no oars - what is said tells you, so even little logical things like that are
 *                      accounted for); locked /
 *                      opens: what is said.
 *   free    Free Play and the Daily Maze, per place: small errands inside one maze (nothing carries over): problem and
 *           steps as above; use / names: what a thing is for, and what it is called, in that little story (the Items
 *           page and the bag say these instead).
 */

window.NMM = window.NMM || {};

NMM.ErrandData = {
    pirate: {
        items: {
            key:        { name: 'the old iron key',      short: 'Iron Key',     use: 'Opens the harbour gate. Keep it: it opens something else at the very end.' },
            coin:       { name: 'a gold coin', plural: 'gold coins', short: 'Gold Coin', look: 'one shiny round gold pirate doubloon with a little anchor stamped on it', use: 'Somebody on the docks wants gold coins.' },
            fish:       { name: 'a fish',                short: 'Fish',         look: 'a plump shiny silver-blue fish with a curly tail, fresh from a fish stall', use: 'A hungry pelican would swap anything for it.' },
            spoon:      { name: "the cook's big spoon",  short: 'Big Spoon',    use: 'The ship\'s cook lost it. The cook has a lantern to swap.' },
            lantern:    { name: 'the galley lantern',    short: 'Lantern',      look: "a brass ship's lantern with a ring handle on top and a warm glowing candle behind its glass", use: 'Lights the dark cargo hold.' },
            chart:      { name: 'the old sea chart',     short: 'Sea Chart',    art: 'map', use: 'The captain needs it to sail to Jungle Island.' },
            rustykey:   { name: 'a little rusty key',    short: 'Rusty Key',    look: 'a small old iron key with a round bow, speckled with orange-brown rust', use: 'It must open something small. A padlock, maybe?' },
            biscuits:   { name: "a bag of ship's biscuits", short: 'Biscuits',  look: "a small tied cloth sack of round hard ship's biscuits, a few biscuits peeking out of the top", use: 'The cheeky monkey on Jungle Island loves them.' },
            flower:     { name: 'a jungle flower',       short: 'Flower',       look: 'one big bright pink and orange tropical flower on a short green stalk with two leaves', use: 'A birthday present for the polite snake.' },
            compass:    { name: 'the silver compass',    short: 'Compass',      use: 'A ghost in the Sea Caves has been lost for a hundred years.' },
            password:   { name: 'the jungle password',   short: 'Password',     info: true, use: 'It is Banana! The slow tortoise at the vine archway asks for it.' },
            coconut:    { name: 'the golden coconut',    short: 'Gold Coconut', use: 'Fits the round hole in the old stone gate.' },
            crystal:    { name: 'a glowing crystal',     short: 'Crystal',      look: 'a small cluster of glowing blue-green cave crystals, softly shining', use: 'A night light for the tiny bat, who is scared of the dark.' },
            letter:     { name: 'the sealed letter',     short: 'Letter',       use: 'It is for the cross crab, from its pen pal!' },
            pearls:     { name: 'the pearl necklace',    short: 'Pearls',       use: 'Somebody fancy should wear it, for the treasure party.' },
            oars:       { name: 'a pair of oars',        short: 'Oars',         look: 'a pair of old wooden rowing oars crossed in an X', use: 'The rowing boat at the cave mouth has none.' },
            feather:    { name: 'a golden feather',      short: 'Gold Feather', look: 'one long shiny golden parrot feather', use: 'The jolly skeleton wants to look smart.' },
            goldkey:    { name: 'the golden key',        short: 'Golden Key',   look: 'a big ornate golden key whose bow is shaped like a parrot', use: 'Opens the golden archway.' },
            spade:      { name: 'a spade',               short: 'Spade',        look: 'a sturdy little digging spade with a wooden handle and an iron blade', use: 'For digging up the lost treasure chest.' },
            crown:      { name: 'the ruby crown',        short: 'Ruby Crown',   use: 'Part of the lost treasure!' },
            gold:       { name: 'the bag of gold',       short: 'Bag of Gold',  use: 'Part of the lost treasure!' },
            spyglass:   { name: 'a spyglass',            short: 'Spyglass',     use: 'For watching out for ships.' }
        },
        keepers: ['sleepy', 'cook', 'goat', 'pelican', 'crabby', 'rat', 'monkey', 'snake', 'tortoise', 'ghost', 'skeleton'],
        // (narrated, never voiced; the sleepy pirate, the ship's cook, the friendly ghost and the jolly skeleton talk)
        animals: ['goat', 'crabby', 'pelican', 'rat', 'monkey', 'snake', 'tortoise', 'octopus', 'bat'],
        tips: {
            here: {
                sleepy: {
                    coin: 'I was dreaming about gold. Then I saw a real gold coin, off down a side way!',
                    rustykey: 'Huh? Something rusty went clinking past me. A little key, I think. Down a side way!',
                    biscuits: 'Mmm, biscuits... I can smell ship\'s biscuits, down a side way. Too sleepy to fetch them.'
                },
                cook: {
                    biscuits: 'Oi! A whole bag of my ship\'s biscuits fell off the cart. It\'s lying about down a side way!'
                }
            },
            behind: {
                ghost: {
                    rustykey: 'Woooo. Did you know? There\'s a little rusty key lying about in the ship\'s hold. Go back and look!',
                    key: 'Woooo. Did you know? The sleepy pirate still has your old iron key, back on the docks.'
                },
                skeleton: {
                    key: 'Ahoy! Did you know? You left the old iron key with the sleepy pirate, back on the docks, matey!'
                }
            }
        },
        stages: [
            {   // 1 The Docks -> the harbour archway
                problem: 'The harbour gate is locked this early in the morning. Someone here keeps the key.',
                steps: [
                    { who: 'sleepy', gives: ['key'], todo: 'Get the old iron key from the sleepy pirate.', say: 'Yawn... Here is the key. Keep it. It might open something else one day!' }
                ],
                exit: { bar: 'gate', needs: ['key'], uses: [], locked: 'The harbour gate is locked. Someone here has the key.', opens: 'The old iron key turns, and the gate swings open. You keep the key.' }
            },
            {   // 2 The Docks -> the gangplank (someone standing in the way who needs 3 coins)
                problem: 'A cross crab is charging a toll at the gangplank: three gold coins. Some have been dropped around the docks.',
                steps: [
                    { find: 'coin', count: 3, todo: 'Find the gold coins lying about on the docks.', say: 'You find a gold coin!' }
                ],
                exit: { keeper: 'crabby', needs: ['coin', 'coin', 'coin'], locked: 'A cross crab is sitting at the bottom of the gangplank, snapping its claws. It wants a toll of three gold coins before anyone goes aboard.', opens: 'The cross crab counts the three gold coins, snaps its claws happily, and scuttles out of the way. All aboard!' }
            },
            {   // 3 The Ship's Hold -> the cargo archway
                problem: 'The captain needs the old sea chart from the cargo hold, but it is pitch dark in there.',
                steps: [
                    { who: 'rat', gives: ['spoon'], todo: 'Get the big spoon from the tidy rat.', say: 'The tidy rat looks a bit embarrassed. It was only tidying! It gives you the cook\'s big spoon.' },
                    { who: 'cook', takes: ['spoon'], gives: ['lantern'], todo: 'Swap the spoon with the cook for the lantern.', wants: 'Oi! Someone tidied away my big spoon. Find it, and you can have my lantern.', say: 'My spoon! Thank you. Take the galley lantern.' },
                    // (for maze 7's padlock: a key found in maze 3 is needed in maze 7)
                    { find: 'rustykey', later: true, todo: 'Pick up the little rusty key lying about, for later.', say: 'You find a little rusty key. It must open something small.' }
                ],
                exit: { bar: 'dark', needs: ['lantern'], gives: ['chart'], locked: 'The cargo hold is pitch dark. The cook has a lantern.', opens: 'The lantern lights up the cargo hold, and there is the old sea chart on a crate. You take it.' }
            },
            {   // 4 The Ship's Hold -> the ladder up to the deck
                problem: 'Take the old sea chart up to the captain. The cargo slid everywhere, so something useful might be lying about.',
                steps: [
                    { find: 'biscuits', later: true, todo: 'Pick up the bag of ship\'s biscuits lying about, for later.', say: 'You find a bag of ship\'s biscuits. Monkeys love these!' }
                ],
                exit: { needs: ['chart'], locked: 'You need the old sea chart for the captain.', opens: 'The captain takes the sea chart. Next stop, Jungle Island!' }
            },
            {   // 5 Jungle Island -> the vine archway
                problem: 'A slow tortoise sits in the vine archway, and only lets you through with the jungle password. And it is the polite snake\'s birthday, and nobody remembered.',
                steps: [
                    { at: 'flowers', gives: ['flower'], todo: 'Pick a flower at the giant flowers.', say: 'You pick a big jungle flower.' },
                    { who: 'snake', takes: ['flower'], gives: ['compass', 'password'], later: true, todo: 'Give the flower to the snake for its birthday.', wants: 'The polite snake sits alone in a little party hat. Nobody remembered its birthday. A present would cheer it up.', say: 'The polite snake curls happily round the flower, and gives you a silver compass. A ghost in the Sea Caves lost one just like it. Then the polite snake draws a banana in the sand with its tail: the jungle password is Banana!' }
                ],
                exit: { keeper: 'tortoise', needs: ['password'], locked: 'A slow tortoise is sitting in the vine archway. It won\'t budge. It is waiting for the password.', opens: 'You whisper the password: Banana! The slow tortoise nods, and steps very, very slowly out of the way.' }
            },
            {   // 6 Jungle Island -> the old stone gate
                problem: 'The stone gate has a round hole in the middle, just the size of a coconut.',
                steps: [
                    { who: 'monkey', takes: ['biscuits'], gives: ['coconut'], todo: 'Swap the ship\'s biscuits with the monkey for the golden coconut.', wants: 'The cheeky monkey holds up a golden coconut, then rubs its tummy. It would swap the coconut for some ship\'s biscuits.', say: 'The cheeky monkey grabs the biscuits and jumps for joy. It gives you its golden coconut.' }
                ],
                exit: { bar: 'stone', needs: ['coconut'], locked: 'The stone gate has a round hole the size of a coconut. The monkey has a golden one.', opens: 'The golden coconut fits the hole, and the gate rumbles open.' }
            },
            {   // 7 The Sea Caves -> the tide pool archway
                problem: 'The tiny bat is scared of the dark, and the cross crab never gets any letters. The tide pool gate has a rusty padlock.',
                steps: [
                    { at: 'crystals', gives: ['crystal'], todo: 'Take a glowing crystal at the glowing crystals.', say: 'You take a little glowing crystal.' },
                    { who: 'bat', takes: ['crystal'], gives: ['letter'], todo: 'Give the crystal to the bat for a letter.', wants: 'The tiny bat hides behind its wings and shivers. It is scared of the dark, and wishes it had a night light.', say: 'The tiny bat cuddles up to the glowing crystal. It gives you a letter it found in a bottle.' },
                    { who: 'crabby', takes: ['letter'], gives: ['pearls'], later: true, todo: 'Take the letter to the crab.', wants: 'The cross crab sighs and snaps its claws. Nobody ever sends it any letters.', say: 'The cross crab opens the letter. It is from its pen pal! It does a happy sideways dance, and gives you a pearl necklace. Somebody fancy should wear it.' }
                ],
                // (the little rusty key lies about in maze 3, the Ship's Hold)
                exit: { bar: 'gate', needs: ['rustykey'], locked: 'A rusty old padlock holds the tide pool gate shut. It needs a little key. Have you seen one anywhere?', opens: 'The little rusty key fits the padlock! Click! The tide pool gate swings open.' }
            },
            {   // 8 The Sea Caves -> the cave mouth
                problem: 'The rowing boat at the cave mouth has no oars.',
                steps: [
                    { who: 'ghost', takes: ['compass'], gives: ['oars'], todo: 'Give the silver compass to the ghost for the oars.', wants: 'Woooo. I have been lost for a hundred years. If only I had a compass.', say: 'A compass! Now I can find my way to the beach, for a holiday! Take my old oars.' }
                ],
                exit: { needs: ['oars'], locked: 'The rowing boat has no oars. The friendly ghost has some.', opens: 'You put the oars in the boat. Row, row, row!' }
            },
            {   // 9 The Treasure Cave -> the golden archway
                problem: 'The jolly skeleton keeps the golden archway key, and wants to look smart for the treasure party.',
                steps: [
                    { at: 'statues', gives: ['feather'], todo: 'Take a golden feather at the golden parrots.', say: 'You take a golden feather.' },
                    { who: 'skeleton', takes: ['feather', 'pearls'], gives: ['goldkey'], todo: 'Give the feather and the pearl necklace to the skeleton.', wants: 'Ahoy! I want to look smart for the party. A feather and some pearls would do it!', say: 'How do I look? Smart! Here is the golden key.' }
                ],
                exit: { bar: 'gate', needs: ['goldkey'], locked: 'The golden archway is locked. The jolly skeleton keeps the key.', opens: 'The golden key turns, and the golden archway opens.' }
            },
            {   // 10 The Treasure Cave -> the lost treasure chest
                problem: 'The treasure is buried at the end of the longest way. You will need a spade.',
                steps: [
                    { who: 'octopus', gives: ['spade'], todo: 'Get a spade from the octopus.', say: 'The friendly octopus waves hello with all eight arms, and a spade in each one. It gives you a spade.' }
                ],
                exit: { needs: ['spade', 'key'], gives: ['crown', 'gold'], locked: 'You need a spade to dig, and a key for the chest\'s lock.', opens: 'You dig up the chest, and the old iron key from the harbour fits its lock! Inside are a ruby crown and a bag of gold!' }
            }
        ],
        // Free Play and the Daily Maze: three small errands per place (one is picked for each maze).
        free: {
            docks: [
                {   problem: 'A hungry pelican is too hungry to fly home.',
                    steps: [
                        { at: 'stall', gives: ['fish'], todo: 'Get a fish at the fish stall.', say: 'You take a fish from the fish stall.' },
                        { who: 'pelican', takes: ['fish'], todo: 'Give the fish to the hungry pelican.', wants: 'The hungry pelican opens its big beak and looks at you. It is too hungry to fly home, and wants a fish.', say: 'The hungry pelican gulps down the fish in one go. Now it can fly home!' }
                    ],
                    use: { fish: 'The hungry pelican is too hungry to fly home.' } },
                {   problem: 'The sleepy pirate is meant to watch for ships, but the spyglass is lost.',
                    steps: [
                        { who: 'crabby', gives: ['spyglass'], todo: 'Get the spyglass from the cross crab.', say: 'The cross crab glares at a spyglass that fell into its pots, and pushes it over to you with one claw.' },
                        { who: 'sleepy', takes: ['spyglass'], todo: 'Take the spyglass to the sleepy pirate.', wants: 'Yawn... I\'m meant to watch for ships, but I lost my spyglass.', say: 'My spyglass! Now I can watch for ships. Right after my nap.' }
                    ] },
                {   problem: 'The cross crab is cross because nobody ever sends it any letters.',
                    steps: [
                        { at: 'boats', gives: ['letter'], todo: 'Get the letter at the fishing boat.', say: 'A fisher on the fishing boat hands you a letter. It is for the cross crab!' },
                        { who: 'crabby', takes: ['letter'], todo: 'Take the letter to the cross crab.', wants: 'The cross crab sighs and snaps its claws. Nobody ever sends it any letters.', say: 'The cross crab opens the letter. It is from its pen pal! It does a happy sideways dance.' }
                    ] }
            ],
            hold: [
                {   problem: 'The ship\'s cook can\'t stir the stew. Someone tidied away the big spoon!',
                    steps: [
                        { who: 'rat', gives: ['spoon'], todo: 'Get the big spoon from the tidy rat.', say: 'The tidy rat looks a bit embarrassed. It was only tidying! It gives you the cook\'s big spoon.' },
                        { who: 'cook', takes: ['spoon'], todo: 'Take the big spoon to the ship\'s cook.', wants: 'Oi! Someone tidied away my big spoon. I can\'t stir the stew!', say: 'My spoon! Now I can stir the stew. Thank you!' }
                    ],
                    use: { spoon: 'The ship\'s cook can\'t stir the stew without it.' } },
                {   problem: 'The grumpy goat is grumpy because it is hungry.',
                    steps: [
                        { who: 'cook', gives: ['biscuits'], todo: 'Get some ship\'s biscuits from the ship\'s cook.', say: 'Oi! Is that goat grumpy again? Take it these ship\'s biscuits.' },
                        { who: 'goat', takes: ['biscuits'], todo: 'Take the biscuits to the grumpy goat.', wants: 'The grumpy goat stamps a hoof, and its tummy rumbles. It is so hungry it could eat a hammock!', say: 'The grumpy goat munches the biscuits and wags its little tail. It is not grumpy any more.' }
                    ],
                    use: { biscuits: 'The grumpy goat is hungry.' } },
                {   problem: 'The sleepy pirate can\'t find a hammock in the dark.',
                    steps: [
                        { at: 'galley', gives: ['lantern'], todo: 'Get the lantern at the galley stove.', say: 'You take the lantern from beside the galley stove.' },
                        { who: 'sleepy', takes: ['lantern'], todo: 'Take the lantern to the sleepy pirate.', wants: 'Yawn... It\'s too dark down here. Where is my hammock?', say: 'A lantern! Now I can find my hammock. Night night!' }
                    ],
                    use: { lantern: 'The sleepy pirate can\'t find a hammock in the dark.' } }
            ],
            jungle: [
                {   problem: 'It is the polite snake\'s birthday, and nobody remembered.',
                    steps: [
                        { at: 'flowers', gives: ['flower'], todo: 'Pick a flower at the giant flowers.', say: 'You pick a big jungle flower.' },
                        { who: 'snake', takes: ['flower'], todo: 'Give the flower to the polite snake.', wants: 'The polite snake sits alone in a little party hat. Nobody remembered its birthday. A present would cheer it up.', say: 'The polite snake curls happily round the flower. It is the best birthday ever!' }
                    ] },
                {   problem: 'The slow tortoise has been walking to the lily pond for a week, and is lost.',
                    steps: [
                        { at: 'wreck', gives: ['compass'], todo: 'Get the compass at the old shipwreck.', say: 'You find a silver compass in the old shipwreck.' },
                        { who: 'tortoise', takes: ['compass'], todo: 'Take the compass to the slow tortoise.', wants: 'The slow tortoise looks this way, then that way, very slowly. It is lost on the way to the lily pond.', say: 'The slow tortoise looks at the compass, and smiles a slow smile. Now it can find the lily pond.' }
                    ],
                    use: { compass: 'The slow tortoise is lost on the way to the lily pond.' } },
                {   problem: 'The cheeky monkey is bored of bananas.',
                    steps: [
                        { at: 'hut', gives: ['biscuits'], todo: 'Get the ship\'s biscuits at the bamboo hut.', say: 'You get a bag of ship\'s biscuits at the bamboo hut.' },
                        { who: 'monkey', takes: ['biscuits'], todo: 'Take the biscuits to the cheeky monkey.', wants: 'The cheeky monkey throws a banana over its shoulder. It is bored of bananas, and wants something new.', say: 'The cheeky monkey crunches the ship\'s biscuits and claps its hands.' }
                    ] }
            ],
            caves: [
                {   problem: 'The tiny bat is scared of the dark. Yes, really!',
                    steps: [
                        { at: 'crystals', gives: ['crystal'], todo: 'Take a glowing crystal at the glowing crystals.', say: 'You take a little glowing crystal.' },
                        { who: 'bat', takes: ['crystal'], todo: 'Give the crystal to the tiny bat.', wants: 'The tiny bat hides behind its wings and shivers. It is scared of the dark, and wishes it had a night light.', say: 'The tiny bat cuddles up to the glowing crystal. It is not scared any more.' }
                    ] },
                {   problem: 'The friendly ghost has been lost in these caves for a hundred years.',
                    steps: [
                        { at: 'rowboat', gives: ['compass'], todo: 'Get the compass at the smugglers\' boat.', say: 'You find a silver compass in the smugglers\' boat.' },
                        { who: 'ghost', takes: ['compass'], todo: 'Take the compass to the friendly ghost.', wants: 'Woooo. I have been lost for a hundred years. If only I had a compass.', say: 'A compass! Now I can find my way to the beach, for a holiday!' }
                    ] },
                {   problem: 'The friendly octopus wants to look smart for a party.',
                    steps: [
                        { at: 'anchor', gives: ['pearls'], todo: 'Get the pearls at the old anchor.', say: 'A pearl necklace is caught on the old anchor. You take it.' },
                        { who: 'octopus', takes: ['pearls'], todo: 'Take the pearls to the friendly octopus.', wants: 'The friendly octopus looks at all eight of its bare arms. It wants something smart to wear to the party.', say: 'The friendly octopus puts on the pearls and waves all eight arms. It looks so smart!' }
                    ],
                    use: { pearls: 'The friendly octopus wants to look smart for a party.' } }
            ],
            treasure: [
                {   problem: 'The jolly skeleton wants to look smart for the treasure party.',
                    steps: [
                        { at: 'statues', gives: ['feather'], todo: 'Take a golden feather at the golden parrots.', say: 'You take a golden feather.' },
                        { who: 'skeleton', takes: ['feather'], todo: 'Give the feather to the jolly skeleton.', wants: 'Ahoy! I want to look smart for the party. A feather in my hat would do it!', say: 'How do I look? Smart! Thank you, matey!' }
                    ] },
                {   problem: 'The friendly ghost was a pirate king once, and lost the crown.',
                    steps: [
                        { at: 'throne', gives: ['crown'], todo: 'Get the crown at the treasure throne.', say: 'You find a ruby crown on the treasure throne.' },
                        { who: 'ghost', takes: ['crown'], todo: 'Take the crown to the friendly ghost.', wants: 'Woooo. I was a pirate king once. Now I can\'t find my crown.', say: 'My crown! Woooo! I feel like a king again.' }
                    ],
                    use: { crown: 'The friendly ghost was a pirate king once.' } },
                {   problem: 'The jolly skeleton buried a lucky gold tooth, and has nothing to dig with.',
                    steps: [
                        { who: 'octopus', gives: ['spade'], todo: 'Get a spade from the friendly octopus.', say: 'The friendly octopus waves hello with all eight arms, and a spade in each one. It gives you a spade.' },
                        { who: 'skeleton', takes: ['spade'], todo: 'Take the spade to the jolly skeleton.', wants: 'Ahoy! I buried my lucky gold tooth, and I have nothing to dig with!', say: 'A spade! Dig, dig... my lucky gold tooth! Thank you!' }
                    ],
                    use: { spade: 'The jolly skeleton buried something.' } }
            ]
        }
    },

    space: {
        items: {
            keycard:     { name: 'the keycard',          short: 'Keycard',      use: 'Opens the hangar door.' },
            powercell:   { name: 'a power cell', plural: 'power cells', short: 'Power Cell', art: 'battery', use: 'Robots run on them.' },
            housekey:    { name: 'your house key',       short: 'House Key',    look: 'a shiny brass house key on a ring with a little rocket key fob', use: 'For your own front door, at the very end.' },
            wrench:      { name: 'the big wrench',       short: 'Wrench',       use: 'Fixes the glitchy hologram.' },
            doorcode:    { name: 'the door code',        short: 'Door Code',    info: true, use: 'One, two, three, star. It opens the space station\'s doors.' },
            camera:      { name: 'a little camera',      short: 'Camera',       look: 'a chunky bright-green alien holiday camera with three round lenses', use: 'Somebody lost it on holiday.' },
            snacks:      { name: 'a packet of space snacks', short: 'Snacks',   use: 'Asteroid miners are always hungry.' },
            hardhat:     { name: "a miner's hard hat",   short: 'Hard Hat',     look: "a bright yellow miner's hard hat with a headlamp on the front", use: 'The asteroid miner lost it.' },
            crystal:     { name: 'the space crystal',    short: 'Crystal',      use: 'The aliens on the green planet love these.' },
            podcell:     { name: "the pod's power cell", short: 'Pod Cell',     art: 'battery', use: 'Powers the miners\' escape pod.' },
            glowflower:  { name: 'a glow flower',        short: 'Glow Flower',  look: 'a glowing alien flower with curly purple petals and a shining yellow middle', use: 'The little alien collects them.' },
            bubblewand:  { name: 'a bubble wand',        short: 'Bubble Wand',  look: 'a colourful alien bubble wand with a big round loop, three soap bubbles floating from it', use: 'Only bubbles cheer up the grumpy space slug.' },
            egg:         { name: 'the alien egg',        short: 'Alien Egg',    use: 'Take it to a party. It hatches when everyone is happy!' },
            portalstone: { name: 'the portal stone',     short: 'Portal Stone', look: 'a smooth round stone glowing with swirly green alien light', use: 'Opens the ancient portal home.' },
            carrot:      { name: 'a carrot',             short: 'Carrot',       look: 'a big fresh orange carrot with a leafy green top', use: 'The little alien has never seen an Earth carrot.' },
            gatekey:     { name: 'the garden gate key',  short: 'Gate Key',     look: 'an old iron garden gate key with a loop of green garden string tied through its bow', use: 'Opens the garden gate.' },
            cookies:     { name: 'the cookie jar',       short: 'Cookies',      use: 'For the welcome-home party.' },
            medal:       { name: 'the gold star medal',  short: 'Star Medal',   use: 'From Commander Nova, for a brilliant trip!' },
            moonrock:    { name: 'a sparkly moon rock',  short: 'Moon Rock',    use: 'Very sparkly.' },
            parcel:      { name: 'a parcel',             short: 'Parcel',       use: 'A parcel in the post.' }
        },
        keepers: ['robot', 'drone', 'hologram', 'astronaut', 'spacecat', 'spacegoat', 'miner', 'bubbles', 'tourist', 'neighbour', 'dancebot'],
        // (narrated, never voiced. The alien blob is one, and the little alien and the cleaning drone talk. The
        // robots, the astronaut, the tourist, the miner, the hologram and the neighbour talk.)
        animals: ['blob', 'spacecat', 'slug', 'spacegoat'],
        tips: {
            here: {
                drone: {
                    powercell: 'Beep boop! I swept past a power cell, down a side way. That\'s not rubbish, is it?',
                    snacks: 'Beep boop! Someone dropped a packet of space snacks, down a side way. Crumbs everywhere!'
                },
                hologram: {
                    powercell: 'Pow-pow-power cell! I saw one-one, down a side way!',
                    snacks: 'Sn-sn-snacks! A packet of space snacks, down-down a side way!'
                },
                astronaut: {
                    camera: 'Mmm... did I dream it? A little green camera, floating down a side way.',
                    snacks: 'Space snacks! I can smell them, down a side way. Save some for me!'
                }
            },
            behind: {
                astronaut: {
                    doorcode: 'Did you know? The glitchy hologram knows the door code. It\'s back in the maze before this one.'
                },
                drone: {
                    doorcode: 'Beep boop! Did you know? The glitchy hologram knows the door code, back in the maze before this one.'
                },
                hologram: {
                    doorcode: 'Did-did you know? The door code is back-back in the last maze. Fix-fix the hologram there!'
                },
                bubbles: {
                    egg: 'Blip! Did you know? The grumpy space slug is keeping your alien egg, back in the ruins!'
                },
                neighbour: {
                    egg: 'Oh, did you know, dear? You left the alien egg with that grumpy space slug, back in the alien ruins.'
                },
                dancebot: {
                    egg: 'Did you know? The grumpy space slug has your alien egg. It is back in the alien ruins.'
                }
            }
        },
        stages: [
            {   // 1 The Launch Base -> the hangar archway
                problem: 'The hangar door needs a keycard. Someone here has one.',
                steps: [
                    { who: 'drone', gives: ['keycard'], todo: 'Get the keycard from the cleaning drone.', say: 'Beep boop! I found this keycard while I was sweeping. Here you go!' }
                ],
                exit: { bar: 'shutter', needs: ['keycard'], locked: 'The hangar door needs a keycard. The cleaning drone found one.', opens: 'Beep! The hangar door slides open.' }
            },
            {   // 2 The Launch Base -> your rocket's hatch
                problem: 'The confused robot\'s battery went flat, right in front of your rocket\'s hatch! It needs three power cells to move. Some have rolled off the fuel truck.',
                steps: [
                    { find: 'powercell', count: 3, todo: 'Find the power cells lying about the launch base.', say: 'You find a power cell!' }
                ],
                exit: { keeper: 'robot', needs: ['powercell', 'powercell', 'powercell'], gives: ['housekey'], locked: 'The confused robot is standing in front of your rocket\'s hatch. Beep... boop... battery... flat... Need... three... power... cells...', opens: 'Beep! Three power cells! I feel brand new! The confused robot rolls out of the way, and Commander Nova gives you your house key, for when you get home.' }
            },
            {   // 3 The Space Station -> the main doorway
                problem: 'The main doorway needs a door code, and only the glitchy hologram knows it. But it says everything twice-twice.',
                steps: [
                    { who: 'drone', gives: ['wrench'], todo: 'Get the big wrench from the cleaning drone.', say: 'Whirr! Borrow my big wrench.' },
                    { who: 'hologram', takes: ['wrench'], gives: ['doorcode'], todo: 'Fix the hologram with the wrench.', wants: 'Hello-hello! I need fixing-fixing!', say: 'Clunk. Hello! Fixed! The door code is one, two, three, star. It opens the docking bay too.' },
                    // (for maze 7's lost alien tourist)
                    { find: 'camera', later: true, todo: 'Pick up the little camera lying about, for later.', say: 'You find a little green camera. Somebody must have lost it.' }
                ],
                exit: { bar: 'shutter', needs: ['doorcode'], locked: 'The main doorway has a keypad. It needs the door code. The glitchy hologram knows it.', opens: 'You tap in the door code: one, two, three, star. Beep! The main doorway opens.' }
            },
            {   // 4 The Space Station -> the docking bay
                problem: 'The door code opens the docking bay too. Something useful might be floating about.',
                steps: [
                    { find: 'snacks', later: true, todo: 'Pick up the packet of space snacks lying about, for later.', say: 'You find a packet of space snacks. Asteroid miners are always hungry!' }
                ],
                exit: { bar: 'shutter', needs: ['doorcode'], locked: 'The docking bay has a keypad. It needs the door code.', opens: 'You tap in the door code, and the docking bay opens.' }
            },
            {   // 5 The Asteroid Tunnels -> the crystal archway
                problem: 'The miners need help: the confused robot wandered off with a miner\'s hard hat.',
                steps: [
                    { who: 'robot', gives: ['hardhat'], todo: 'Get the hard hat from the robot.', say: 'Beep. Is this a soup bowl? Take it.' },
                    { who: 'miner', takes: ['hardhat'], gives: ['crystal'], later: true, todo: 'Take the hard hat to the miner.', wants: 'Has anybody seen my hard hat?', say: 'My hard hat! Take this space crystal. The aliens on the green planet love them!' }
                ],
                exit: {}
            },
            {   // 6 The Asteroid Tunnels -> the escape pod
                problem: 'A comet is coming! The escape pod\'s power cell is in the miner\'s lunchbox, and the miner is too hungry to think.',
                steps: [
                    { who: 'miner', takes: ['snacks'], gives: ['podcell'], todo: 'Swap the space snacks with the miner for the pod\'s power cell.', wants: 'So... hungry... can\'t... think...', say: 'Snacks! Yum. Here is the pod\'s power cell.' }
                ],
                exit: { needs: ['podcell'], locked: 'The escape pod has no power. The miner has the power cell.', opens: 'The power cell clicks in, and the escape pod hums to life.' }
            },
            {   // 7 The Alien Ruins -> the stone archway
                problem: 'The grumpy space slug is the grumpiest slug on the planet. Only bubbles cheer it up. And a lost alien tourist is sitting in the stone archway.',
                steps: [
                    { at: 'flowers', gives: ['glowflower'], todo: 'Pick a glow flower at the alien flowers.', say: 'You pick a glowing alien flower.' },
                    { who: 'bubbles', takes: ['glowflower'], gives: ['bubblewand'], todo: 'Swap the glow flower with the little alien for a bubble wand.', wants: 'Blip! I collect glow flowers.', say: 'Blip! A glow flower! Here is a bubble wand.' },
                    { who: 'slug', takes: ['bubblewand'], gives: ['egg'], later: true, todo: 'Give the bubble wand to the slug.', wants: 'The grumpy space slug frowns at you. Nothing cheers it up. Well, nothing but bubbles.', say: 'The grumpy space slug blows a bubble, and giggles. It gives you an alien egg. Take it to a party: it hatches when everyone is happy!' }
                ],
                // (the little camera lies about in maze 3, the space station)
                exit: { keeper: 'tourist', needs: ['camera'], locked: 'A lost alien tourist is sitting in the stone archway. Boo hoo! I lost my camera on my holiday, at the space station. No photos, no going home!', opens: 'My camera! You found it! Click! Say cheese! The tourist hops out of the way, taking pictures of everything.' }
            },
            {   // 8 The Alien Ruins -> the ancient portal
                problem: 'The portal can send you home, but it needs a glowing stone.',
                steps: [
                    { who: 'blob', takes: ['crystal'], gives: ['portalstone'], todo: 'Give the space crystal to the alien blob.', wants: 'The alien blob wobbles over and peers at your bag with its one big eye. Its goo can make a crystal glow, if you bring it one.', say: 'The alien blob dips the crystal in its goo, and the crystal starts to glow. Now it is a portal stone, and the blob gives it to you.' }
                ],
                exit: { bar: 'portal', needs: ['portalstone'], locked: 'The portal needs a glowing stone. The alien blob can make one.', opens: 'The portal stone glows, and the portal swirls open.' }
            },
            {   // 9 Home -> the garden archway
                problem: 'The garden gate is locked, and the little alien who followed you home is playing with the gate key!',
                steps: [
                    { who: 'neighbour', gives: ['carrot'], todo: 'Get a carrot from the friendly neighbour.', say: 'Welcome home! Have a carrot from my garden.' },
                    { who: 'bubbles', takes: ['carrot'], gives: ['gatekey'], todo: 'Swap the carrot with the little alien for the gate key.', wants: 'Blip! I found a shiny key! What other Earth things are there?', say: 'Blip! An Earth carrot! Crunchy! Here is the shiny key.' }
                ],
                exit: { bar: 'gate', needs: ['gatekey'], locked: 'The garden gate is locked. The little alien has the key.', opens: 'The key turns, and the garden gate opens.' }
            },
            {   // 10 Home -> your front door
                problem: 'You are nearly home. What did the robot bake?',
                steps: [
                    { who: 'robot', gives: ['cookies'], todo: 'Get the cookies from the robot.', say: 'Beep! Cookies! Or are they rocks? Take them to the party.' }
                ],
                exit: { needs: ['housekey', 'egg', 'cookies'], gives: ['medal'], locked: 'You need your house key, the alien egg and the cookies for the party.', opens: 'Surprise! A welcome-home party! The alien egg hatches into a baby alien, and Commander Nova gives you a gold star medal.' }
            }
        ],
        // Free Play and the Daily Maze: three small errands per place (one is picked for each maze).
        free: {
            launch: [
                {   problem: 'The confused robot\'s battery is flat.',
                    steps: [
                        { at: 'fueltruck', gives: ['powercell'], todo: 'Get a power cell at the fuel truck.', say: 'You take a power cell from the fuel truck.' },
                        { who: 'robot', takes: ['powercell'], todo: 'Give the power cell to the confused robot.', wants: 'Beep... boop... battery... low...', say: 'Beep! Power! I feel brand new. Thank you, human!' }
                    ] },
                {   problem: 'The glitchy hologram says everything twice-twice.',
                    steps: [
                        { who: 'drone', gives: ['wrench'], todo: 'Get the big wrench from the cleaning drone.', say: 'Whirr! Borrow my big wrench.' },
                        { who: 'hologram', takes: ['wrench'], todo: 'Fix the glitchy hologram with the wrench.', wants: 'Hello-hello! I need fixing-fixing!', say: 'Clunk. Hello! Fixed! Thank you!' }
                    ] },
                {   problem: 'The cleaning drone is locked out of its cupboard.',
                    steps: [
                        { at: 'control', gives: ['keycard'], todo: 'Get the keycard at mission control.', say: 'Mission control gives you a spare keycard.' },
                        { who: 'drone', takes: ['keycard'], todo: 'Take the keycard to the cleaning drone.', wants: 'Beep boop! I\'m locked out of my cupboard. Where do I put my mop?', say: 'Beep boop! My cupboard opens! Mop away!' }
                    ],
                    use: { keycard: 'The cleaning drone is locked out of its cupboard.' } }
            ],
            station: [
                {   problem: 'The space goat is hungry.',
                    steps: [
                        { at: 'garden', gives: ['carrot'], todo: 'Pick a carrot at the space garden.', say: 'You pick a carrot in the space garden.' },
                        { who: 'spacegoat', takes: ['carrot'], todo: 'Give the carrot to the space goat.', wants: 'The space goat nibbles at its helmet. Even in space, a goat gets hungry!', say: 'The space goat crunches the carrot, and does a happy little float.' }
                    ],
                    use: { carrot: 'The space goat is hungry.' } },
                {   problem: 'The sleepy astronaut is too hungry to sleep.',
                    steps: [
                        { who: 'drone', gives: ['snacks'], todo: 'Get the space snacks from the cleaning drone.', say: 'Beep boop! I found these space snacks under a seat.' },
                        { who: 'astronaut', takes: ['snacks'], todo: 'Take the space snacks to the sleepy astronaut.', wants: 'Yawn... I\'m too hungry to sleep.', say: 'Space snacks! Munch munch. Now I can sleep. Zzz.' }
                    ],
                    use: { snacks: 'The sleepy astronaut is too hungry to sleep.' } },
                {   problem: 'The space cat knocked everything off its shelf, and now it is bored.',
                    steps: [
                        { at: 'robotarm', gives: ['moonrock'], todo: 'Get the moon rock at the robot arm.', say: 'The robot arm hands you a sparkly moon rock.' },
                        { who: 'spacecat', takes: ['moonrock'], todo: 'Give the moon rock to the space cat.', wants: 'The space cat swishes its tail. It has knocked everything off its shelf, and now it is bored.', say: 'The space cat bats the sparkly moon rock round and round, and purrs.' }
                    ],
                    use: { moonrock: 'Just the thing for a bored space cat.' } }
            ],
            asteroids: [
                {   problem: 'The asteroid miner can\'t mine without a hard hat.',
                    steps: [
                        { who: 'robot', gives: ['hardhat'], todo: 'Get the hard hat from the confused robot.', say: 'Beep. Is this a soup bowl? Take it.' },
                        { who: 'miner', takes: ['hardhat'], todo: 'Take the hard hat to the asteroid miner.', wants: 'Has anybody seen my hard hat? No hat, no mining!', say: 'My hard hat! Back to work. Thanks, space pal!' }
                    ] },
                {   problem: 'The alien blob collects crystals.',
                    steps: [
                        { at: 'bigcrystal', gives: ['crystal'], todo: 'Get a crystal at the giant crystal.', say: 'A little crystal has broken off the giant crystal. You take it.' },
                        { who: 'blob', takes: ['crystal'], todo: 'Give the crystal to the alien blob.', wants: 'The alien blob wobbles over to your bag. It collects crystals, and hopes you have one.', say: 'The alien blob tucks the shiny crystal into its goo, and glows a happy green.' }
                    ],
                    use: { crystal: 'The alien blob collects them.' } },
                {   problem: 'The grumpy space slug is grumpy. Something sparkly might help.',
                    steps: [
                        { at: 'minecart', gives: ['moonrock'], todo: 'Get the moon rock at the mining cart.', say: 'You find a sparkly moon rock in the mining cart.' },
                        { who: 'slug', takes: ['moonrock'], todo: 'Give the moon rock to the grumpy space slug.', wants: 'The grumpy space slug sighs a big sigh. Nothing sparkly ever happens to it.', say: 'The grumpy space slug looks at the sparkly rock for a long time. Then, very slowly, it smiles.' }
                    ],
                    use: { moonrock: 'The grumpy space slug likes sparkly things.' } }
            ],
            ruins: [
                {   problem: 'The little alien collects glow flowers.',
                    steps: [
                        { at: 'flowers', gives: ['glowflower'], todo: 'Pick a glow flower at the alien flowers.', say: 'You pick a glowing alien flower.' },
                        { who: 'bubbles', takes: ['glowflower'], todo: 'Give the glow flower to the little alien.', wants: 'Blip! I collect glow flowers.', say: 'Blip! A glow flower! It\'s the best one yet!' }
                    ] },
                {   problem: 'The lost alien tourist has lost a parcel of postcards, too.',
                    steps: [
                        { at: 'oldship', gives: ['parcel'], todo: 'Get the parcel at the old alien ship.', say: 'You find a parcel in the old alien ship.' },
                        { who: 'tourist', takes: ['parcel'], todo: 'Take the parcel to the lost alien tourist.', wants: 'Excuse me! I lost my parcel of postcards. Have you seen it?', say: 'My postcards! Now I can send one home. Thank you!' }
                    ],
                    use: { parcel: 'The lost alien tourist\'s postcards are inside.' } },
                {   problem: 'The grumpy space slug is the grumpiest slug on the planet. Only bubbles cheer it up.',
                    steps: [
                        { who: 'bubbles', gives: ['bubblewand'], todo: 'Get a bubble wand from the little alien.', say: 'Hee hee! Take my bubble wand!' },
                        { who: 'slug', takes: ['bubblewand'], todo: 'Give the bubble wand to the grumpy space slug.', wants: 'The grumpy space slug frowns at you. Nothing cheers it up. Well, nothing but bubbles.', say: 'The grumpy space slug blows a bubble, and giggles. It is not grumpy any more.' }
                    ] }
            ],
            home: [
                {   problem: 'The friendly neighbour is waiting for a parcel.',
                    steps: [
                        { at: 'mailbox', gives: ['parcel'], todo: 'Get the parcel at the mailbox.', say: 'There is a parcel in the mailbox. It is for the friendly neighbour!' },
                        { who: 'neighbour', takes: ['parcel'], todo: 'Take the parcel to the friendly neighbour.', wants: 'Oh, hello, dear! I\'m waiting for a parcel. Has the post come?', say: 'My new gardening gloves! Thank you, dear!' }
                    ],
                    use: { parcel: 'It is for the friendly neighbour.' } },
                {   problem: 'The little alien has never seen an Earth carrot.',
                    steps: [
                        { who: 'neighbour', gives: ['carrot'], todo: 'Get a carrot from the friendly neighbour.', say: 'Have a carrot from my garden, dear.' },
                        { who: 'bubbles', takes: ['carrot'], todo: 'Give the carrot to the little alien.', wants: 'Blip! What do Earth people eat?', say: 'Blip! An Earth carrot! Crunchy!' }
                    ] },
                {   problem: 'The dancing robot is having a dance party, but there are no snacks.',
                    steps: [
                        { at: 'picnic', gives: ['cookies'], todo: 'Get the cookies at the picnic.', say: 'You take the cookie jar from the picnic.' },
                        { who: 'dancebot', takes: ['cookies'], todo: 'Take the cookies to the dancing robot.', wants: 'Dance party! But no snacks for my guests!', say: 'Cookies for the dance party! Let\'s boogie!' }
                    ],
                    use: { cookies: 'For the dancing robot\'s party.' } }
            ]
        }
    },

    castle: {
        items: {
            stablekey:   { name: 'the stable key',       short: 'Stable Key',   look: 'an old iron key whose bow is shaped like a horseshoe', use: 'Opens the stable gate.' },
            pumpkin:     { name: 'a little pumpkin', plural: 'little pumpkins', short: 'Pumpkin', look: 'a small round orange pumpkin with a curly green stalk', use: 'Just right for juggling.' },
            invitation:  { name: 'your party invitation', short: 'Invitation',  use: 'Shows you are a guest at the party, at the very top of the tower.' },
            glasses:     { name: 'the reading glasses',  short: 'Glasses',      look: 'a pair of round golden reading glasses', use: 'The ghost librarian can\'t see without them.' },
            readingkey:  { name: 'the reading room key', short: 'Reading Key',  art: 'key', use: 'Opens the reading room archway.' },
            brasskey:    { name: 'a little brass key',   short: 'Brass Key',    look: 'a small shiny brass key with a round bow', use: 'It must open a little lock somewhere.' },
            book:        { name: 'the magic book',       short: 'Magic Book',   use: 'The missing book from the secret bookcase.' },
            teapot:      { name: 'the teapot',           short: 'Teapot',       use: 'For the party table. The skeleton butler needs it.' },
            duster:      { name: 'a feather duster',     short: 'Duster',       look: 'a fluffy feather duster with a wooden handle and soft grey feathers', use: 'For tickling an itchy painted nose.' },
            wand:        { name: 'the magic wand',       short: 'Magic Wand',   use: 'It opens stuck doors.' },
            magicword:   { name: 'the magic word',       short: 'Magic Word',   info: true, use: 'It is please! The friendly ghost at the gallery archway asks for it.' },
            candlestick: { name: 'the silver candlestick', short: 'Candlestick', art: 'candle', use: 'Lights the dark grand staircase.' },
            cheese:      { name: 'a wedge of cheese',    short: 'Cheese',       use: 'The castle cook can make it into cheese on toast.' },
            toast:       { name: 'the cheese on toast',  short: 'Cheese Toast', look: 'a slice of golden toast with bubbly melted cheese on top, on a little plate', use: 'The sleepy knight\'s favourite snack.' },
            guardkey:    { name: 'the guard room key',   short: 'Guard Key',    look: 'a heavy iron key whose bow is shaped like a knight\'s shield', use: 'Opens the guard room archway.' },
            cocoa:       { name: 'a cup of cocoa',       short: 'Cocoa',        look: 'a steaming mug of hot cocoa with a marshmallow, on a saucer', use: 'The sleepy count is so grumpy without it.' },
            clockkey:    { name: 'the clock key',        short: 'Clock Key',    look: 'a brass clock winding key with a butterfly-shaped handle', use: 'Winds the big clock, to open the clock room archway.' },
            jackbox:     { name: 'a jack-in-the-box',    short: 'Jack Box',     look: 'a jack-in-the-box: a cheerful jester popping up on a spring from a painted box', use: 'A big surprise cures hiccups.' },
            crown:       { name: 'the crown',            short: 'Crown',        use: 'A present for Lady Lavender, from the little dragon.' },
            crystalball: { name: 'a little crystal ball', short: 'Crystal Ball', use: 'It glows softly in the dark.' },
            goblet:      { name: 'a goblet',             short: 'Goblet',       use: 'For the banquet table.' }
        },
        keepers: ['jester', 'knight', 'ghost', 'librarian', 'butler', 'count', 'cook', 'dragon'],
        // (narrated, never voiced. The little dragon is one, and the grumpy gargoyle talks.
        // The ghosts, the knight, the librarian, the butler, the portrait, the count and the cook talk.)
        animals: ['bat', 'spider', 'dragon', 'mouse'],
        tips: {
            here: {
                ghost: {
                    pumpkin: 'Boo! I saw a little pumpkin roll by, down a side way. Even ghosts like pumpkins!',
                    brasskey: 'Boo! There\'s a little brass key down a side way. I can\'t pick it up. I\'m a ghost!',
                    teapot: 'Woooo! There\'s a teapot down a side way. Oh, I\'d love a nice cup of tea!'
                },
                knight: {
                    pumpkin: 'Halt! Oh, it\'s you. A little pumpkin rolled past me, down a side way. Too sleepy to chase it.'
                },
                gargoyle: {
                    pumpkin: 'Hmph. A pumpkin rolled right past my perch, down a side way. Didn\'t even say hello.'
                },
                librarian: {
                    teapot: 'Shhh! Somebody left a teapot down a side way. Not in my library, thank you!'
                },
                butler: {
                    teapot: 'Ahem. I believe our teapot is down a side way. Do fetch it for the party table.'
                }
            },
            behind: {
                knight: {
                    wand: 'Did you know, friend? You left the magic wand with the talking portrait, in the portrait hall.'
                }
            }
        },
        stages: [
            {   // 1 The Courtyard -> the stable archway
                problem: 'The stable gate is locked for the night. Someone here keeps the key.',
                steps: [
                    { who: 'gargoyle', gives: ['stablekey'], todo: 'Get the stable key from the grumpy gargoyle.', say: 'Hmph. Take it. Nobody ever visits me, you know.' }
                ],
                exit: { bar: 'gate', needs: ['stablekey'], locked: 'The stable gate is locked. The grumpy gargoyle keeps the key.', opens: 'The stable key turns, and the gate creaks open.' }
            },
            {   // 2 The Courtyard -> the great castle door
                problem: 'The ghost jester is juggling in the great doorway, and won\'t stop until there are three pumpkins to juggle. Some have rolled out of the pumpkin patch.',
                steps: [
                    { find: 'pumpkin', count: 3, todo: 'Find the little pumpkins lying about the courtyard.', say: 'You find a little pumpkin!' }
                ],
                exit: { keeper: 'jester', needs: ['pumpkin', 'pumpkin', 'pumpkin'], gives: ['invitation'], locked: 'The ghost jester is floating in the great doorway. Hee hee! Nobody goes in until I have three pumpkins to juggle!', opens: 'Three pumpkins! Hee hee, look at me juggle! The ghost jester floats aside, and hands you your party invitation.' }
            },
            {   // 3 The Library -> the reading room archway
                problem: 'The ghost librarian keeps the reading room key, but she can\'t find her reading glasses.',
                steps: [
                    { who: 'butler', gives: ['glasses'], todo: 'Get the reading glasses from the skeleton butler.', say: 'Ahem. I found these on the stairs while dusting. Do give them back to her.' },
                    { who: 'librarian', takes: ['glasses'], gives: ['readingkey'], todo: 'Give the glasses to the librarian.', wants: 'Shhh! I can\'t see a thing without my reading glasses.', say: 'My glasses! Shhh! Here is the reading room key.' },
                    // (for maze 7's second lock)
                    { find: 'brasskey', later: true, todo: 'Pick up the little brass key lying about, for later.', say: 'You find a little brass key. It must open a little lock somewhere.' }
                ],
                exit: { bar: 'gate', needs: ['readingkey'], locked: 'The reading room archway is locked. The ghost librarian keeps the key.', opens: 'Shhh! The reading room archway opens.' }
            },
            {   // 4 The Library -> the secret bookcase
                problem: 'One book is missing from the secret bookcase, and it won\'t open without it. And something for later might be lying about.',
                steps: [
                    { who: 'spider', gives: ['book'], todo: 'Get the magic book from the spider in a top hat.', say: 'The spider in a top hat closes the book with a happy sigh. What a lovely ending! It gives you the magic book.' },
                    { find: 'teapot', later: true, todo: 'Pick up the teapot somebody left lying about, for later.', say: 'Somebody left a teapot lying about! You pick it up. The skeleton butler will want it for the party table.' }
                ],
                exit: { needs: ['book'], locked: 'The secret bookcase has a gap. The spider in a top hat is reading the missing book.', opens: 'You put the book back, and the bookcase swings open.' }
            },
            {   // 5 The Portrait Hall -> the gallery archway
                problem: 'The grand lady in the talking portrait has an itchy nose, and she can\'t scratch it. She\'s only paint! And the friendly ghost in the gallery archway wants a magic word.',
                steps: [
                    { who: 'butler', gives: ['duster'], todo: 'Borrow a feather duster from the skeleton butler.', say: 'Rattle rattle. Borrow my feather duster.' },
                    { who: 'portrait', takes: ['duster'], gives: ['wand', 'magicword'], later: true, todo: 'Tickle the portrait\'s nose with the duster.', wants: 'Oh, my nose is so itchy!', say: 'Aaah! Thank you, dear. Take this magic wand. It opens stuck doors. And if the ghost asks you for the magic word, it is please!' }
                ],
                exit: { keeper: 'ghost', needs: ['magicword'], locked: 'The friendly ghost is floating in the gallery archway. Woooo! Nobody passes without the magic word!', opens: 'You say the magic word: please! Woooo, how polite! The friendly ghost floats out of the way.' }
            },
            {   // 6 The Portrait Hall -> the grand staircase
                problem: 'The grand staircase is too dark to climb, and the skeleton butler has no teapot for the party table.',
                steps: [
                    { who: 'butler', takes: ['teapot'], gives: ['candlestick'], todo: 'Swap the teapot with the butler for a silver candlestick.', wants: 'Rattle. No teapot for the party table. What a disaster.', say: 'A teapot! Splendid. Take this silver candlestick to light the stairs.' }
                ],
                exit: { bar: 'dark', needs: ['candlestick'], locked: 'The grand staircase is too dark to climb. The skeleton butler has a candlestick.', opens: 'The candlestick lights the way down the grand staircase.' }
            },
            {   // 7 The Dungeon -> the guard room archway
                problem: 'The sleepy knight has the guard room key, but he won\'t wake up without his favourite snack.',
                steps: [
                    { who: 'mouse', gives: ['cheese'], todo: 'Get a wedge of cheese from the mouse.', say: 'The mouse with a candle hugs a wedge of cheese. It was saving it, but it gives it to you anyway.' },
                    { who: 'cook', takes: ['cheese'], gives: ['toast'], todo: 'Ask the cook to make the cheese into cheese on toast.', wants: 'Bring me some cheese, and I\'ll make something lovely.', say: 'Cheese on toast, coming up!' },
                    { who: 'knight', takes: ['toast'], gives: ['guardkey'], todo: 'Wake the sleepy knight with the cheese on toast.', wants: 'Zzz... cheese on toast... zzz...', say: 'Mmm! Is it morning? Here is the guard room key.' }
                ],
                // (the little brass key lies about in maze 3, the library)
                exit: { bar: 'gate', needs: ['guardkey', 'brasskey'], locked: 'The guard room archway has two locks: a big iron one, and a little brass one. The sleepy knight has the big key.', opens: 'The guard room key turns the big lock, and the little brass key turns the little one. Click, click! The guard room archway opens.' }
            },
            {   // 8 The Dungeon -> the stairs up
                problem: 'The door to the stairs up is stuck. It hasn\'t been opened for a hundred years! And somebody here has something for later.',
                steps: [
                    { who: 'cook', gives: ['cocoa'], later: true, todo: 'Get a cup of cocoa from the cook, for later.', say: 'Take this cup of cocoa up to the count in the tower. The count is so grumpy without it!' }
                ],
                exit: { bar: 'door', needs: ['wand'], locked: 'The door is stuck fast. Something magic might open it.', opens: 'One tap of the magic wand, and the door creaks open.' }
            },
            {   // 9 The Tower -> the clock room archway
                problem: 'The sleepy count keeps the clock key, but is far too grumpy to look for it before a cup of cocoa.',
                steps: [
                    { who: 'count', takes: ['cocoa'], gives: ['clockkey'], todo: 'Give the cup of cocoa to the sleepy count.', wants: 'Grumble. No cocoa, no clock key.', say: 'Ahh, that\'s better. Here is the clock key.' }
                ],
                exit: { bar: 'bars', needs: ['clockkey'], locked: 'The clock room archway only opens when the big clock is wound. The count has the clock key.', opens: 'You wind the big clock. Tick tock! The clock room archway opens.' }
            },
            {   // 10 The Tower -> the top of the tower
                problem: 'The party is about to start, but the little dragon has the hiccups! Everyone knows a big surprise cures hiccups.',
                steps: [
                    { who: 'jester', gives: ['jackbox'], todo: 'Get a jack-in-the-box from the ghost jester.', say: 'Hee hee! Here is a jack-in-the-box. What a surprise!' },
                    { who: 'dragon', takes: ['jackbox'], gives: ['crown'], todo: 'Surprise the little dragon with the jack-in-the-box.', wants: 'The little dragon hiccups, and a puff of smoke pops out with each one. A big surprise would cure them.', say: 'Boing! The little dragon jumps, and its hiccups are gone! It gives you a crown from its treasure, for Lady Lavender.' }
                ],
                exit: { needs: ['invitation', 'crown'], locked: 'Invitation, please! And a present for Lady Lavender would be lovely.', opens: 'Invitation, please! You show it, and Lady Lavender gets her crown.' }
            }
        ],
        // Free Play and the Daily Maze: three small errands per place (one is picked for each maze).
        free: {
            courtyard: [
                {   problem: 'The ghost jester wants something new to juggle.',
                    steps: [
                        { at: 'pumpkins', gives: ['pumpkin'], todo: 'Get a little pumpkin at the pumpkin patch.', say: 'You pick a little pumpkin.' },
                        { who: 'jester', takes: ['pumpkin'], todo: 'Give the pumpkin to the ghost jester.', wants: 'Hee hee! I\'ve juggled everything here. Have you got something new?', say: 'Ooh, a pumpkin! Much better for juggling. Hee hee!' }
                    ] },
                {   problem: 'The grumpy gargoyle never gets invited to anything.',
                    steps: [
                        { who: 'ghost', gives: ['invitation'], todo: 'Get the invitation from the friendly ghost.', say: 'Boo! Ha ha. This party invitation is for the grumpy gargoyle. Will you take it?' },
                        { who: 'gargoyle', takes: ['invitation'], todo: 'Take the invitation to the grumpy gargoyle.', wants: 'Grrr. Nobody ever invites me to anything.', say: 'An invitation? For me? Grrr... I mean, thank you!' }
                    ],
                    names: { invitation: 'a party invitation' }, use: { invitation: 'For the grumpy gargoyle, who never gets invited to anything.' } },
                {   problem: 'The sleepy knight wants to go for a ride, but the stable is locked.',
                    steps: [
                        { who: 'gargoyle', gives: ['stablekey'], todo: 'Get the stable key from the grumpy gargoyle.', say: 'Hmph. Take it. Nobody ever visits me, you know.' },
                        { who: 'knight', takes: ['stablekey'], todo: 'Take the stable key to the sleepy knight.', wants: 'Halt! Oh. I want to ride my horse, but the stable is locked.', say: 'The stable key! Off for a ride. Thank you, friend!' }
                    ],
                    use: { stablekey: 'The sleepy knight wants to go for a ride.' } }
            ],
            library: [
                {   problem: 'The ghost librarian can\'t see a thing without reading glasses.',
                    steps: [
                        { who: 'butler', gives: ['glasses'], todo: 'Get the reading glasses from the skeleton butler.', say: 'Ahem. I found these on the stairs while dusting. Do give them back to her.' },
                        { who: 'librarian', takes: ['glasses'], todo: 'Give the glasses to the ghost librarian.', wants: 'Shhh! I can\'t see a thing without my reading glasses.', say: 'My glasses! Shhh! Thank you.' }
                    ] },
                {   problem: 'The spider in a top hat has read every book in the cobweb corner. Twice!',
                    steps: [
                        { at: 'shelves', gives: ['book'], todo: 'Get a book at the tall bookshelves.', say: 'You take a magic book from the tall bookshelves.' },
                        { who: 'spider', takes: ['book'], todo: 'Take the book to the spider in a top hat.', wants: 'The spider in a top hat tips its hat, then sighs. It has read every book in its corner. Twice!', say: 'The spider in a top hat opens the new book, and settles down in its web to read.' }
                    ],
                    names: { book: 'a magic book' }, use: { book: 'The spider in a top hat wants something new to read.' } },
                {   problem: 'The friendly ghost would love a cup of tea.',
                    steps: [
                        { who: 'butler', gives: ['teapot'], todo: 'Get the teapot from the skeleton butler.', say: 'Rattle rattle. Tea for the ghost? Take this teapot.' },
                        { who: 'ghost', takes: ['teapot'], todo: 'Take the teapot to the friendly ghost.', wants: 'Woooo. What I\'d really love is a nice cup of tea.', say: 'Tea! Woooo, lovely. Thank you!' }
                    ],
                    use: { teapot: 'The friendly ghost would love a cup of tea.' } }
            ],
            portrait: [
                {   problem: 'The grand lady in the talking portrait has an itchy nose. She\'s only paint!',
                    steps: [
                        { who: 'butler', gives: ['duster'], todo: 'Borrow a feather duster from the skeleton butler.', say: 'Rattle rattle. Borrow my feather duster.' },
                        { who: 'portrait', takes: ['duster'], todo: 'Tickle the portrait\'s nose with the duster.', wants: 'Oh, my nose is so itchy!', say: 'Aaah! Thank you, dear. That\'s much better.' }
                    ] },
                {   problem: 'The sleepy count is so grumpy without a cup of cocoa.',
                    steps: [
                        { at: 'banquet', gives: ['cocoa'], todo: 'Get a cup of cocoa at the banquet table.', say: 'You take a cup of cocoa from the banquet table.' },
                        { who: 'count', takes: ['cocoa'], todo: 'Give the cocoa to the sleepy count.', wants: 'Grumble. No cocoa, no smiles.', say: 'Ahh, that\'s better. Thank you!' }
                    ] },
                {   problem: 'The skeleton butler is one goblet short for the banquet.',
                    steps: [
                        { at: 'armourrow', gives: ['goblet'], todo: 'Get the goblet at the row of armour.', say: 'A suit of armour is holding a goblet. You take it.' },
                        { who: 'butler', takes: ['goblet'], todo: 'Take the goblet to the skeleton butler.', wants: 'Rattle. One goblet is missing from the banquet table. What a disaster.', say: 'The missing goblet! Splendid. Thank you.' }
                    ] }
            ],
            dungeon: [
                {   problem: 'The castle cook wants to make cheese on toast, but there is no cheese.',
                    steps: [
                        { who: 'mouse', gives: ['cheese'], todo: 'Get a wedge of cheese from the mouse.', say: 'The mouse with a candle hugs a wedge of cheese. It was saving it, but it gives it to you anyway.' },
                        { who: 'cook', takes: ['cheese'], todo: 'Take the cheese to the castle cook.', wants: 'Cheese on toast for supper! But I have no cheese.', say: 'Cheese! Cheese on toast for everyone!' }
                    ],
                    use: { cheese: 'The castle cook wants to make cheese on toast.' } },
                {   problem: 'The tiny bat is scared of the dark. Yes, really!',
                    steps: [
                        { at: 'potions', gives: ['crystalball'], todo: 'Get the little crystal ball at the potion shelves.', say: 'A little crystal ball glows softly on the potion shelves. You take it.' },
                        { who: 'bat', takes: ['crystalball'], todo: 'Give the crystal ball to the tiny bat.', wants: 'The tiny bat hides behind its wings and shivers. It is scared of the dark, and wishes it had a night light.', say: 'The tiny bat cuddles up to the glowing crystal ball. It is not scared any more.' }
                    ] },
                {   problem: 'The sleepy knight keeps falling asleep on guard.',
                    steps: [
                        { who: 'cook', gives: ['cocoa'], todo: 'Get a cup of cocoa from the castle cook.', say: 'Take this cup of cocoa to the sleepy knight. It will keep him awake!' },
                        { who: 'knight', takes: ['cocoa'], todo: 'Take the cocoa to the sleepy knight.', wants: 'Zzz... I\'m on guard... zzz...', say: 'Cocoa! Mmm. Wide awake now. Thank you, friend!' }
                    ],
                    use: { cocoa: 'Keeps the sleepy knight awake on guard.' } }
            ],
            tower: [
                {   problem: 'The little dragon has the hiccups! Everyone knows a big surprise cures hiccups.',
                    steps: [
                        { who: 'jester', gives: ['jackbox'], todo: 'Get a jack-in-the-box from the ghost jester.', say: 'Hee hee! Here is a jack-in-the-box. What a surprise!' },
                        { who: 'dragon', takes: ['jackbox'], todo: 'Surprise the little dragon with the jack-in-the-box.', wants: 'The little dragon hiccups, and a puff of smoke pops out with each one. A big surprise would cure them.', say: 'Boing! The little dragon jumps, and its hiccups are gone!' }
                    ] },
                {   problem: 'The grumpy gargoyle has sat on one perch for five hundred years, and its toes are stuck.',
                    steps: [
                        { at: 'wizard', gives: ['wand'], todo: 'Get the magic wand at the wizard\'s desk.', say: 'You take a magic wand from the wizard\'s desk.' },
                        { who: 'gargoyle', takes: ['wand'], todo: 'Take the magic wand to the grumpy gargoyle.', wants: 'Grrr. Five hundred years on one perch, and my toes are stuck.', say: 'One tap, and I can wiggle my toes! Grrr... I mean, thank you!' }
                    ],
                    use: { wand: 'It unsticks stuck things.' } },
                {   problem: 'The big clock stopped, so the sleepy count doesn\'t know when bedtime is.',
                    steps: [
                        { at: 'orrery', gives: ['clockkey'], todo: 'Get the winding key at the star globe.', say: 'The star globe\'s brass winding key fits the big clock too. You take it.' },
                        { who: 'count', takes: ['clockkey'], todo: 'Take the clock key to the sleepy count.', wants: 'Yawn. The big clock stopped. Is it bedtime yet?', say: 'Tick tock! It\'s bedtime. Goodnight!' }
                    ],
                    use: { clockkey: 'Winds the big clock.' } }
            ]
        }
    }
};
