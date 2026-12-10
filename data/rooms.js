/**
 * NARBE A Maze In Stories - walk-in rooms: small rooms off a side way that you can step into, look round and take
 * things from (js/render/room.js builds them, js/main.js walks you in and out).
 *
 * Keyed by theme, then by the travel scene (data/themes/*.js sights) whose doorway leads in. A thing lying about names
 * its room (data/errands.js, a find step's `room`), and js/maze/decorator.js puts that scene's room where the thing
 * lies; someone standing in a room names it the same way (a who step's `room`). The walk stops at its doorway (Go In,
 * Walk On, Pause) while there is still something in it to take or someone in it waiting for you; once there is nothing
 * left to do, the doorway is not a stop any more.
 *
 *   name     the room, said mid-sentence ("the galley")
 *   door     said at its doorway, before "Go in, or walk on?"
 *   enter    said as you step in
 *   look     how it is built: wall, floor, ceil (texture ids; leave one out for the place's own), lamp ('lantern' | 'panel'),
 *            light (the lamp's colour), h (its height inside, metres), dust (cobwebs in its top corners)
 *   sound    ambience: sounds heard now and then, softly, from somewhere in the room; every: [fewest, most] seconds
 *            between them; loop: one quiet sound that keeps going while you are inside (a clock ticking)
 *   walls    left, front, right: what is on each (the door is behind you, and is Leave). A wall with nothing on it is left
 *            out: it is never scanned.
 *
 * A wall:
 *   name     what is on it, said when it is highlighted ("the biscuit barrel"), as the thing on it is the choice
 *   say      said when it is chosen
 *   sound    played as it is chosen, from its side of the room
 *   show     what js/render/room.js builds there: { kind, ... } (its kinds are listed there)
 *   holds    the thing it holds (an item id, the find): choosing it takes it (the find's own line is said, its picture
 *            flies to the bag, and the wall changes)
 *   at       'in' | 'on': where the thing is (Guided: "The teapot is on the kitchen shelf, straight ahead.")
 *   shut     { name, say }: shut at first; the first choice opens it (its say), the next takes what is inside
 *   took     { name, say }: what the wall is once its thing has been taken
 *   when     [{ has, name, say }]: the story changed it. The first whose item you carry now gives its name and say
 *            (not while the wall is shut, still holds its thing, or its person is still waiting for you)
 *   who      someone standing there (a character of the place, data/themes/*.js gags), drawn as their cut-out (no show
 *            needed). What they want, give and say is their errand step (data/errands.js: a `who` step with `room` set
 *            to this room, so the maze puts them here, not at a dead end). Choosing them meets them, as at a dead end:
 *            they swap or give, or say what they want. Once helped they show their happy picture, and choosing them
 *            says the wall's `say` (or that they are happy to see you). The wall's name is theirs unless it has one.
 *
 * Someone in a room, as data (a room of its own; both halves are needed):
 *   data/rooms.js       right: { who: 'cook', say: 'The cook hums as they stir the stew.' }
 *   data/errands.js     { who: 'cook', room: 'galley', takes: ['spoon'], gives: ['pie'], wants: '...', say: '...' }
 *
 * The rules (what a choice does, the scan order) are js/game/walkin.js.
 */

window.NMM = window.NMM || {};

NMM.Rooms = {
    pirate: {
        galley: {
            name: 'the galley',
            door: "A low doorway into the ship's galley. Something smells good in there.",
            enter: "You squeeze into the ship's galley. It smells of stew and salty sea air.",
            look: { wall: 'pirate/mat-planks', floor: 'pirate/floor-deck', ceil: 'pirate/ceil-hold', lamp: 'lantern', light: '#ffb766', h: 2.7 },
            sound: { ambience: ['sight_creak', 'sight_sizzle'], every: [9, 16] },
            walls: {
                front: {
                    name: 'the biscuit barrel', at: 'in', holds: 'biscuits',
                    show: { kind: 'stove', pic: 'sight-galley', barrel: true },
                    took: { name: 'the empty barrel', say: 'Just crumbs, and one very surprised beetle.' }
                },
                left: {
                    name: 'the porthole', sound: 'sight_lap',
                    say: 'Green waves roll past the little round window. A fish swims by, and stares at you.',
                    show: { kind: 'porthole' }
                },
                right: {
                    name: "the cook's apron",
                    say: "The cook's apron hangs on its hook. It has so many stew stains, they look like a map. Is that Jungle Island?",
                    sound: 'sight_creak',
                    show: { kind: 'hook', pic: 'room-apron', cloth: '#e8dcc0' }
                }
            }
        }
    },
    space: {
        pods: {
            name: 'the crew quarters',
            door: 'A doorway into the crew quarters. Somebody in there is snoring.',
            enter: 'You tiptoe into the crew quarters. The lights are dim, and somebody is snoring.',
            look: { wall: 'space/mat-panels', floor: 'space/floor-mat', ceil: 'space/ceil-station', lamp: 'panel', light: '#bfd8ff', h: 2.8 },
            sound: { ambience: ['sight_hum', 'sight_snore'], every: [10, 18] },
            walls: {
                front: {
                    name: 'the space snacks', at: 'in', holds: 'snacks',
                    shut: { name: 'the snack locker', say: 'You open the snack locker. Inside is a packet of space snacks!' },
                    show: { kind: 'locker', pic: 'sight-pods' },
                    took: { name: 'the empty locker', say: 'The locker is empty. A note inside says: Back soon. Love, the snacks.' }
                },
                left: {
                    name: 'the bunk', sound: 'sight_snore',
                    say: 'A little robot teddy is fast asleep on the bunk. It snores, then beeps, then snores again. Its tummy light blinks on and off.',
                    show: { kind: 'bunk', pic: 'room-teddy' }
                },
                right: {
                    name: 'the star window', sound: 'sight_shimmer',
                    say: "The window is full of stars. One of them winks at you. Stars can't wink. Can they?",
                    show: { kind: 'window' }
                }
            }
        }
    },
    castle: {
        kitchen: {
            name: 'the kitchen',
            door: 'A doorway into an old kitchen. It looks very dusty in there.',
            enter: 'You step into the dusty old kitchen. Cobwebs hang from the pots, and somewhere a clock is ticking.',
            look: { wall: 'castle/mat-stone', floor: 'castle/floor-flagstones', ceil: 'castle/ceil-library', lamp: 'lantern', light: '#ffc27a', h: 2.9, dust: true },
            sound: { ambience: ['sight_clank', 'sight_creak'], every: [11, 18], loop: 'lm_clock' },
            walls: {
                front: {
                    name: 'the kitchen shelf', at: 'on', holds: 'teapot',
                    show: { kind: 'dresser' },
                    took: { name: 'the kitchen shelf', say: 'Just dust where the teapot was. Even the dust looks lonely.' }
                },
                left: {
                    name: 'the old stove', sound: 'sight_clank',
                    say: 'The old stove rattles and bangs, all by itself. Nothing is cooking. Nothing you can see, anyway.',
                    show: { kind: 'range', pic: 'sight-kitchen' }
                },
                right: {
                    name: 'the painting',
                    say: 'A painting of a very serious cook. Its eyes follow you round the room. Left. Right. Left again.',
                    sound: 'sight_shimmer',
                    show: { kind: 'frame', pic: 'room-painting' },
                    when: [{ has: 'book', say: 'The serious cook in the painting is staring at your magic book. Its eyes have gone very wide. It must love a good story.' }]
                }
            }
        }
    }
};
