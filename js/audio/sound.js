/**
 * NARBE A Maze In Stories - sound effects (prototype).
 *
 * Plain HTML5 audio through the hub's SafeAudio, never the Web Audio API (an
 * AudioContext can take down the Electron renderer). The prototype uses only
 * SafeAudio's built-in synthesised cues; the audio milestone adds footsteps per
 * floor, positional landmark loops (left/right <audio> pairs whose volumes pan
 * and fade), gag sounds and ambience, from CC0 recordings (CREDITS.md).
 *
 * Frequent cues stay short, soft and below ~2.5 kHz (the hub's rule for sounds
 * heard hundreds of times a session).
 */

window.NMM = window.NMM || {};

NMM.Sound = (function () {
    'use strict';

    function SA() { return window.SafeAudio; }
    function on() { return NMM.Settings.get('sound'); }
    let ready = false;

    function init() {
        if (ready || !SA()) return;
        ready = true;
        // Built-ins only: pass NO url, or a missing file would silently shadow the synthesised sound.
        ['hover', 'select', 'score', 'win', 'bust'].forEach(n => { try { SA().preload(n); } catch (e) { /* none */ } });
    }

    function play(name, level) {
        if (!on() || !SA()) return;
        init();
        // 0.7: menu sounds are 30% quieter, like every other effect (js/audio/audio.js EFFECTS).
        try { SA().play(name, (level == null ? 0.6 : level) * NMM.Settings.volume() * 0.7); } catch (e) { /* none */ }
    }

    return {
        init: init,
        /** The highlight moved (very frequent: quiet). */
        blip: function () { play('hover', 0.25); },
        /** Something was chosen. */
        choose: function () { play('select', 0.4); },
        /** Bumped into a dead end's character. */
        bump: function () { play('bust', 0.35); },
        treasure: function () { play('score', 0.7); },
        win: function () { play('win', 0.8); },
        sample: function () { play('select', 0.6); },
        silence: function () { try { if (SA() && SA().stopAll) SA().stopAll(); } catch (e) { /* none */ } }
    };
})();
