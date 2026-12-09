/**
 * NARBE A Maze In Stories - words for a level: the route tour and its recap.
 *
 * The tour is a list of steps, each with something to say and (optionally) a
 * sound to play first: footsteps for a floor, the landmark's own sound at a
 * junction. The audio layer plays them in order; the study map animates along.
 *
 *   "Learn the way from the landing jetty to your ship."
 *   [planks] "On the wooden planks."   [bell] "At the ship's bell, turn left."
 *   ...
 *   "Then you reach the gangplank up to your ship."
 *   recap: "Left at the ship's bell. Right at the next fork. Straight at the seagulls."
 *
 * Unmarked junctions (Medium/Hard) are told by counting: "At the next fork".
 * The tour follows the way with the fewest choices (a maze can have loops: other ways round are left to find).
 * The treasure is always in the tour, described as the chest you will see.
 * Headless: runs in Node for the tests.
 */

window.NMM = window.NMM || {};

NMM.Describe = (function () {
    'use strict';

    const U = NMM.Util;

    const TURN_SAY = { left: 'turn left', right: 'turn right', straight: 'go straight on', back: 'turn around' };
    const TURN_WORD = { left: 'Left', right: 'Right', straight: 'Straight', back: 'Turn around' };
    const PATH_SAY = { left: 'down the left-hand path', right: 'down the right-hand path', straight: 'straight ahead' };

    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

    /** Where a junction is, in words: "at the ship's bell", "at the next fork", "at the first fork". */
    function where(level, theme, i) {
        const j = level.junctions[i];
        if (j.landmark) return 'at ' + theme.landmarks[j.landmark].phrase;
        return i === 0 ? 'at the first fork' : 'at the next fork';
    }

    function correctTurn(j) { return j.exits.find(e => e.kind === 'route').turn; }

    /** "On the wooden planks, past the fishing boats and the old cannon." */
    function stretch(level, theme, i) {
        const seg = level.segments[i];
        const surf = theme.surfaces[seg.surface];
        const sights = (seg.sights || []).map(id => theme.sights && theme.sights[id]).filter(Boolean);
        let s = cap(surf.on);
        if (sights.length) s += ', ' + sights.map((x, k) => k ? 'and ' + x.phrase.replace(/^past /, '') : x.phrase).join(' ');
        return s + '.';
    }

    function tour(level, theme) {
        const steps = [];
        const from = level.startInfo && level.startInfo.name !== 'the way in' ? ' from ' + level.startInfo.name : '';
        steps.push({ kind: 'intro', say: 'Learn the way' + from + ' to ' + level.exitInfo.name + '.' });

        level.junctions.forEach((j, i) => {
            const surf = theme.surfaces[level.segments[i].surface];
            steps.push({ kind: 'walk', junction: i, surface: level.segments[i].surface, sound: surf.step, say: stretch(level, theme, i) });

            const turn = correctTurn(j);
            const lm = j.landmark ? theme.landmarks[j.landmark] : null;
            steps.push({
                kind: 'turn', junction: i, turn: turn, landmark: j.landmark, sound: lm ? lm.sound : null,
                say: cap(where(level, theme, i)) + ', ' + TURN_SAY[turn] + '.'
            });

            const t = j.exits.find(e => e.kind === 'treasure');
            if (t) {
                steps.push({
                    kind: 'treasure', junction: i, turn: t.turn, sound: 'treasure_sparkle',
                    say: 'Treasure! There is a chest ' + PATH_SAY[t.turn] + ' ' + where(level, theme, i) + '.'
                });
            }
        });

        const last = level.segments[level.segments.length - 1];
        const lastSurf = theme.surfaces[last.surface];
        steps.push({ kind: 'walk', junction: level.junctions.length, surface: last.surface, sound: lastSurf.step, say: stretch(level, theme, level.segments.length - 1) });
        steps.push({ kind: 'exit', sound: 'exit_reached', say: 'Then you reach ' + level.exitInfo.phrase + '.' });

        return { steps: steps, recap: recap(level, theme), text: steps.map(s => s.say).join(' ') };
    }

    /** One short line per turn, for "Hear the turns" and the end of the tour. */
    function recap(level, theme) {
        return level.junctions.map((j, i) => TURN_WORD[correctTurn(j)] + ' ' + where(level, theme, i) + '.').join(' ');
    }

    /** "3 forks" / "20 forks" on the way, for menus and the study screen (each is one choice). */
    function size(level) { return U.plural(level.junctions.length, 'fork'); }

    return { tour: tour, recap: recap, where: where, size: size, stretch: stretch, correctTurn: correctTurn, TURN_SAY: TURN_SAY, TURN_WORD: TURN_WORD };
})();
