/**
 * NARBE A Maze In Stories - seeded randomness and small helpers.
 *
 * Every maze comes from a seed, so nothing has to be stored: the same seed
 * always builds the same maze (every adventure's mazes depend on this).
 * Headless (no DOM, no THREE): also runs in Node for the tests.
 */

window.NMM = window.NMM || {};

NMM.Util = (function () {
    'use strict';

    /** A 32-bit hash of any number of values (FNV-1a over their text, then mixed). */
    function hash() {
        let h = 2166136261 >>> 0;
        for (let a = 0; a < arguments.length; a++) {
            const s = String(arguments[a]);
            for (let i = 0; i < s.length; i++) {
                h ^= s.charCodeAt(i);
                h = Math.imul(h, 16777619) >>> 0;
            }
            h ^= 0x9e; h = Math.imul(h, 16777619) >>> 0;   // separator, so (1,23) != (12,3)
        }
        h ^= h >>> 16; h = Math.imul(h, 0x7feb352d) >>> 0;
        h ^= h >>> 15; h = Math.imul(h, 0x846ca68b) >>> 0;
        h ^= h >>> 16;
        return h >>> 0;
    }

    /** A seeded random stream (mulberry32). rng() gives 0..1; helpers give ints, picks and shuffles. */
    function rng(seed) {
        let a = (typeof seed === 'number' ? seed : hash(seed)) >>> 0 || 0x1234567;
        const next = function () {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        next.int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));      // inclusive
        next.pick = (list) => list[Math.floor(next() * list.length)];
        next.chance = (p) => next() < p;
        /** weighted([[value, weight], ...]); zero weights are never picked. */
        next.weighted = function (pairs) {
            let total = 0;
            for (const p of pairs) total += Math.max(0, p[1]);
            if (total <= 0) return pairs.length ? pairs[0][0] : undefined;
            let r = next() * total;
            for (const p of pairs) { if (p[1] <= 0) continue; r -= p[1]; if (r <= 0) return p[0]; }
            for (let i = pairs.length - 1; i >= 0; i--) if (pairs[i][1] > 0) return pairs[i][0];
            return undefined;
        };
        next.shuffle = function (list) {
            const out = list.slice();
            for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); const t = out[i]; out[i] = out[j]; out[j] = t; }
            return out;
        };
        return next;
    }

    /** Today's date as YYYY-MM-DD in the player's own time zone (a default seed for the dev tools). */
    function today(d) {
        d = d || new Date();
        const p = n => (n < 10 ? '0' : '') + n;
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    }

    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const lerp = (a, b, t) => a + (b - a) * t;
    const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

    /** "1st", "2nd" ... spoken as "first", "second" up to tenth. */
    const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
    function ordinal(n) { return ORDINALS[n - 1] || (n + 'th'); }

    function plural(n, word, many) { return n + ' ' + (n === 1 ? word : (many || word + 's')); }

    return { hash: hash, rng: rng, today: today, clamp: clamp, lerp: lerp, smooth: smooth, ordinal: ordinal, plural: plural };
})();
