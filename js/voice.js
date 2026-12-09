/**
 * NARBE A Maze In Stories - speech, through the hub's shared voice manager
 * (TTS on/off and the chosen voice live there; this file never copies them).
 * (From NARBE Space Explorer / Build n Ride.)
 *
 * Scan labels and selections speak at once and clear the queue. Game events
 * (a gag's line, "You found the treasure!") wait their turn so a scene change
 * never cuts them off; stale ones are dropped.
 *
 * Character voices. A talking character's own words play their
 * recording, in the voice picked for them on the voice test page (assets/voice-index.js, from tools/voice-lines.py;
 * DEVELOPMENT.md "Character voices"). What is said round them (where you are, what to do next, a keeper's narration) stays
 * text to speech, in order, as one ticket, so the scan waits for all of it. main.js names who is talking at a stop
 * (speaker); their recorded words are found inside the sentence by their exact text, longest first. Recordings play
 * only while Text to Speech is on, at the voice manager's volume. A recording that cannot play is said instead.
 */

window.NMM = window.NMM || {};

NMM.Voice = (function () {
    'use strict';
    function vm() { return window.NarbeVoiceManager; }
    function on() { try { return !!vm().getSettings().ttsEnabled; } catch (e) { return false; } }
    let current = null, queue = [], busy = false;
    // Whatever was said last (scan labels too) and when it should be over, so idle() can tell nothing is being said.
    let talking = null, talkingUntil = 0;
    // Who is talking at this stop ('theme/gag', or null), and the recorded line playing now (a sequence ticket).
    let speaker = null, playing = null;

    // ── recorded lines ──────────────────────────────────────────────────────────────────────────────────────────
    function linesOf(who) {
        const V = window.NMM && window.NMM.VoiceLines, e = who && V ? V[who] : null;
        return e && e.lines ? e.lines : null;
    }
    /** Is s[i, j) a whole stretch of words (nothing glued on either side)? */
    const whole = (s, i, j) => (i === 0 || /\s/.test(s[i - 1])) && (j === s.length || /\s/.test(s[j]));
    /**
     * `text` in the order it is said: { text, src } for words `who` has recorded, { text } for the rest. null when
     * none of it is theirs (then it is all text to speech, as before).
     */
    function split(text, who) {
        const L = linesOf(who);
        if (!L || !text) return null;
        const keys = Object.keys(L).sort((a, b) => b.length - a.length), s = String(text), out = [];
        let at = 0, any = false;
        while (at < s.length) {
            let best = -1, key = null;
            for (const k of keys) {
                let i = s.indexOf(k, at);
                while (i >= 0 && !whole(s, i, i + k.length)) i = s.indexOf(k, i + 1);
                if (i >= 0 && (best < 0 || i < best)) { best = i; key = k; }   // (longest first: a tie keeps the longer)
            }
            if (best < 0) break;
            if (best > at) out.push({ text: s.slice(at, best) });
            out.push({ text: key, src: L[key] });
            any = true;
            at = best + key.length;
        }
        if (!any) return null;
        if (at < s.length) out.push({ text: s.slice(at) });
        return out.map(p => p.src ? p : { text: p.text.trim() }).filter(p => p.src || p.text);
    }
    function volume() {
        try { const v = vm().getSettings().volume; return typeof v === 'number' ? Math.max(0, Math.min(1, v)) : 1; } catch (e) { return 1; }
    }
    // A line longer than a scan label is a passage (the voice manager's longForm). Its time limit for anything else is
    // a label's, at most 10 s: past that, a story or a long line counted as said while it was still being read, and
    // whatever came next (the story page's buttons, an Auto Scan label, the next line) cut it off (the intro story
    // never finished). A passage's limit allows for every word at a slow
    // pace, so the line is waited for to its end; the hub's Auto Scan hold (holdForSpeech) waits as long.
    const PASSAGE = 60;
    const passage = text => String(text || '').length > PASSAGE;
    const asSaid = (text, opts) => (passage(text) && !(opts && 'longForm' in opts) ? Object.assign({}, opts, { longForm: true }) : (opts || {}));
    const clipTimeout = text => Math.min(20000, 3000 + String(text).length * 110);
    const ttsTimeout = text => {
        try { return vm().getSpeechTimeout(text, undefined, passage(text)); } catch (e) {
            return passage(text) ? 5000 + String(text).length * 125 : Math.min(10000, 2000 + String(text).length * 70);
        }
    };
    /** One recording, as a ticket like the voice manager's. If it will not play, its words are said instead. */
    function clipTicket(part, opts) {
        let done = false, resolveStart, resolveFinish, audio = null, instead = null, watchdog = null;
        const started = new Promise(r => { resolveStart = r; }), finished = new Promise(r => { resolveFinish = r; });
        function finish(result) {
            if (done) return;
            done = true;
            clearTimeout(watchdog);
            if (audio) { audio.onended = audio.onerror = null; try { audio.pause(); } catch (e) { /* gone */ } }
            resolveStart(!!result.started);
            resolveFinish(result);
        }
        function sayInstead() {
            if (done || instead) return;
            if (audio) { audio.onended = audio.onerror = null; }
            try { instead = vm() ? vm().speak(part.text, asSaid(part.text, opts)) : null; } catch (e) { instead = null; }
            if (instead && instead.finished) Promise.resolve(instead.finished).then(r => finish(r || { reason: 'end', started: true }), () => finish({ reason: 'error', started: false }));
            else finish({ reason: 'error', started: false });
        }
        const ticket = {
            started, finished, timeoutMs: clipTimeout(part.text),
            cancel() { if (instead) { try { instead.cancel(); } catch (e) { /* none */ } } finish({ reason: 'cancelled', started: true }); }
        };
        try {
            audio = new Audio(part.src);
            audio.volume = volume();
            audio.onended = () => finish({ reason: 'end', started: true });
            audio.onerror = sayInstead;
            const p = audio.play();
            resolveStart(true);
            if (p && typeof p.catch === 'function') p.catch(sayInstead);
        } catch (e) { sayInstead(); }
        watchdog = setTimeout(() => finish({ reason: 'timeout', started: true }), ticket.timeoutMs);
        return ticket;
    }
    /** Parts said one after another (recordings and text to speech), as one ticket. */
    function sequence(list, opts) {
        let cancelled = false, part = null, began = false, resolveStart, resolveFinish;
        const ticket = {
            started: new Promise(r => { resolveStart = r; }),
            finished: new Promise(r => { resolveFinish = r; }),
            timeoutMs: list.reduce((t, p) => t + (p.src ? clipTimeout(p.text) : ttsTimeout(p.text)), 0),
            cancel() {
                if (cancelled) return;
                cancelled = true;
                if (part) { try { part.cancel(); } catch (e) { /* none */ } }
                if (playing === ticket) playing = null;
                resolveStart(began);
                resolveFinish({ reason: 'cancelled', started: began });
            }
        };
        playing = ticket;
        (async function () {
            for (const p of list) {
                if (cancelled) return;
                if (!on()) { ticket.cancel(); return; }        // (Text to Speech was turned off part way through)
                try { part = p.src ? clipTicket(p, opts) : (vm() ? vm().speak(p.text, asSaid(p.text, opts)) : null); } catch (e) { part = null; }
                if (!began) { began = true; resolveStart(true); }
                const r = part && part.finished ? await Promise.resolve(part.finished) : null;
                if (cancelled) return;
                // (something else was said over a spoken part: the voice manager cancelled it, so stop here too)
                if (!p.src && r && r.reason === 'cancelled') { ticket.cancel(); return; }
            }
            if (playing === ticket) playing = null;
            resolveFinish({ reason: 'end', started: true });
        })();
        return ticket;
    }
    function stopRecorded() { if (playing) playing.cancel(); }
    // (turning Text to Speech off stops a recording at once, as it stops the voice manager's own speech)
    let watching = false;
    function watch() {
        if (watching || !vm() || typeof vm().onSettingsChange !== 'function') return;
        watching = true;
        vm().onSettingsChange(s => { if (s && !s.ttsEnabled) stopRecorded(); });
    }

    function speakNow(text, opts) {
        stopRecorded();
        watch();
        let ticket = null;
        try {
            const parts = text && vm() && on() ? split(text, speaker) : null;
            ticket = parts ? sequence(parts, opts) : text && vm() ? vm().speak(text, asSaid(text, opts)) : null;
        } catch (e) { ticket = null; }
        if (text) {
            talking = ticket || {};
            talkingUntil = Date.now() + (ticket && ticket.timeoutMs ? ticket.timeoutMs : Math.min(9000, 500 + String(text).length * 65));
            const me = talking;
            if (ticket && ticket.finished) Promise.resolve(ticket.finished).then(() => { if (talking === me) { talking = null; talkingUntil = 0; } }, () => {});
        }
        return ticket;
    }
    /** How long a ticket may take before the queue moves on anyway: its own time limit (a passage's allows for all of
     *  it; a recorded line can be longer than a spoken one), never less than `least`. */
    const capFor = (ticket, least) => Math.max(least, ticket && ticket.timeoutMs ? ticket.timeoutMs + 1000 : 0);

    function next() {
        busy = false;
        const now = Date.now();
        while (queue.length && now - queue[0].at > 9000) queue.shift();
        const item = queue.shift();
        if (!item) return;
        run(item.text, item.opts);
    }

    function run(text, opts) {
        busy = true;
        const ticket = current = speakNow(text, opts);
        const done = ticket && ticket.finished ? Promise.resolve(ticket.finished) : new Promise(r => setTimeout(r, Math.min(7000, 400 + text.length * 70)));
        const cap = new Promise(r => setTimeout(r, capFor(ticket, 11000)));
        Promise.race([done, cap]).then(() => { if (current === ticket) next(); });
        return ticket;
    }

    /**
     * Resolves when `text` has been said (or would have been, with speech off: an estimate,
     * so captions still stay up long enough to read). Capped so a stuck engine never freezes play.
     */
    function sayAndWait(text, opts) {
        const ticket = run(text, opts);
        const estimate = Math.min(9000, 600 + text.length * 55);
        const done = ticket && ticket.finished ? Promise.resolve(ticket.finished) : new Promise(r => setTimeout(r, estimate));
        return Promise.race([done, new Promise(r => setTimeout(r, capFor(ticket, 12000)))]);
    }

    return {
        /** Speak now, interrupting (scan labels, selections, screen titles). */
        speak: function (text, opts) { queue = []; busy = false; current = null; return speakNow(text, opts); },
        /** Say a game event after whatever is being said now. */
        say: function (text, opts) {
            if (!text) return;
            if (!busy) run(text, opts);
            else if (queue.length < 3) queue.push({ text: text, opts: opts, at: Date.now() });
        },
        /** Say a game event right now, dropping anything queued. Returns the ticket. */
        sayNow: function (text, opts) { queue = []; return run(text, opts); },
        /** Say it now and resolve when it ends (+ nothing else queued behind it). */
        sayAndWait: function (text, opts) { queue = []; return sayAndWait(text, opts); },
        /**
         * sayAndWait for a line said while a scan is up (a character's line on the walk): Auto Scan waits until it
         * has been said, so a scanned label never cuts it off (the hub's holdForSpeech). A switch press still moves.
         */
        sayHeld: function (text, opts) {
            queue = [];
            const done = sayAndWait(text, opts);
            try { if (window.NarbeChoiceScanAdapter && window.NarbeChoiceScanAdapter.holdForSpeech) window.NarbeChoiceScanAdapter.holdForSpeech(current, text); } catch (e) { /* no scanner */ }
            return done;
        },
        cancel: function () { stopRecorded(); queue = []; busy = false; current = null; talking = null; talkingUntil = 0; try { if (vm()) vm().cancel(); } catch (e) { /* none */ } },
        busy: function () { return busy || queue.length > 0; },
        /** Nothing is being said (no game event, no scan label) and nothing is waiting to be. */
        idle: function () { return !busy && !queue.length && !playing && (!talking || Date.now() >= talkingUntil); },
        on: on,
        /** Who is talking at this stop ('theme/gag': a person, robot or ghost; null for no one or an animal). */
        speaker: function (who) { speaker = who || null; },
        /** Who is talking now ('theme/gag', or null). */
        who: function () { return speaker; },
        /** How `text` would be said by `who` (tests): its recorded and spoken parts, or null. */
        parts: function (text, who) { return split(text, who === undefined ? speaker : who); }
    };
})();
