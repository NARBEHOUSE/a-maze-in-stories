/**
 * NARBE A Maze In Stories - light and life in the world (three.js r155).
 *
 * What it adds:
 *   - each place's own tint of its light, for richer colour: a cool shade at the docks, a
 *     warm one in the treasure cave, violet out among the asteroids, amber in the castle's halls (PLACES);
 *   - the time of day across a journey (morning at stage 1, golden light halfway through, and a bright storybook night
 *     by stage 10 with lanterns lit and stars out): the light, the painted sky, the haze and the lamps shift with how far
 *     the journey has got, so a place walked back to later shows the time it is now (grade). The Haunted Castle's story
 *     starts "under a big full moon", so its journey runs from twilight to deep night. A maze outside a journey (the
 *     tools' test mazes) keeps each place's own painted time. Night stays bright and easy to see: the shade turns moonlit blue, never dark, and
 *     the lamps glow brighter;
 *   - stars at night, a slow layer of thin cloud drifting over the painted sky (the painted hills stay still), and
 *     weather on some stages: rain on the water at the docks, snow at the castle, a meteor shower among the asteroids
 *     (visual only: no weather sounds; a landmark's sound is a navigation cue).
 * Simple High Contrast gets none of it. Motion: Calm keeps the weather gentle and the sky still. Low graphics: fewer
 * raindrops and snowflakes.
 *
 * js/render/world.js asks grade(level, theme, opts) before it builds a maze (js/render/kit.js bakes the light with
 * it), calls build(api) once the maze is built and tick(dt, t, view) every frame.
 */
window.NMM = window.NMM || {};

NMM.Life = (function () {
    'use strict';

    // --- the light: each place's tint and the time of day --------------------------------------------------------

    /**
     * The time of day, t from 0 (morning) through 0.25 (midday), 0.5 (golden afternoon) and 0.75 (dusk) to 1 (night):
     * multipliers (linear colour) on the light's shade (amb: the sky and ground light) and sun, the painted sky and the
     * haze; how strong the lamps are and how much they glow (halo); how many stars show; how deep the night blue over a
     * painted day sky is (veil, and the haze turns toward a moonlit blue: fogTo).
     */
    const DAY = [
        { t: 0, amb: [0.94, 0.98, 1.07], sun: [0.97, 0.98, 0.96], sky: [0.95, 0.99, 1.07], fog: [0.96, 1.0, 1.06], lamp: 0.85, halo: 0.8, stars: 0, veil: 0 },
        { t: 0.25, amb: [1, 1, 1], sun: [1, 1, 1], sky: [1, 1, 1], fog: [1, 1, 1], lamp: 0.9, halo: 0.85, stars: 0, veil: 0 },
        { t: 0.5, amb: [1.05, 0.98, 0.88], sun: [1.14, 0.96, 0.74], sky: [1.07, 0.97, 0.84], fog: [1.06, 0.97, 0.86], lamp: 1, halo: 1, stars: 0, veil: 0 },
        { t: 0.75, amb: [0.84, 0.74, 0.84], sun: [0.95, 0.6, 0.45], sky: [0.9, 0.7, 0.76], fog: [0.86, 0.7, 0.76], lamp: 1.2, halo: 1.35, stars: 0.3, veil: 0.3 },
        { t: 1, amb: [0.5, 0.58, 0.9], sun: [0.36, 0.42, 0.62], sky: [0.38, 0.44, 0.72], fog: [0.36, 0.42, 0.66], lamp: 1.35, halo: 1.6, stars: 1, veil: 1 }
    ];
    /**
     * Each place: `base`, the time its painted sky shows (outdoors; null: no time there, as in space or deep inside);
     * `view`, the time of the sky seen through its windows (indoors); its tint (multipliers on the shade, the sun and
     * the lamps); `clouds` (how thick the drifting cloud is over its sky, 0 none); `stars` (its painted sky has none: stars
     * and a moon come out over it at night); `veilMax` (its painted sky is a night one already: night only deepens it).
     */
    const PLACES = {
        docks:     { base: 0.48, amb: [0.86, 0.96, 1.16], sun: [1.06, 1.0, 0.9], clouds: 0.3, stars: true },
        hold:      { base: null, view: 0.48, amb: [1.08, 0.94, 0.76], lamp: [1.08, 0.96, 0.8] },
        jungle:    { base: 0.08, amb: [0.9, 1.06, 0.9], clouds: 0.4, stars: true },
        caves:     { base: null, amb: [0.8, 0.96, 1.24] },
        treasure:  { base: null, amb: [1.12, 0.96, 0.68], lamp: [1.08, 1.0, 0.8] },
        launch:    { base: 0.02, amb: [0.9, 0.96, 1.12], sun: [1.08, 1.0, 0.88], clouds: 0.35, stars: true },
        station:   { base: null, amb: [0.86, 0.96, 1.16] },
        asteroids: { base: null, amb: [1.04, 0.84, 1.28], sun: [0.92, 0.88, 1.16] },
        ruins:     { base: 0.72, amb: [1.08, 0.88, 1.16], clouds: 0.25, stars: true },
        home:      { base: 0.62, amb: [1.06, 0.96, 0.9], clouds: 0.3, stars: true },
        courtyard: { base: 0.88, amb: [0.8, 0.9, 1.24], sun: [0.84, 0.92, 1.16], clouds: 0.35, veilMax: 0.5 },
        library:   { base: null, view: 0.88, amb: [1.1, 0.92, 0.72], lamp: [1.06, 0.96, 0.8] },
        portrait:  { base: null, view: 0.88, amb: [1.08, 0.9, 0.84] },
        dungeon:   { base: null, view: 0.88, amb: [0.84, 1.0, 1.0] },
        tower:     { base: 1, amb: [0.73, 0.85, 1.18], sun: [0.79, 0.88, 1.18], clouds: 0.3 }
    };
    /** The time a journey's first and last mazes are at (the castle's story starts at night: "under a big full moon";
     *  its first maze shows its own painted night, and the night deepens from there: an earlier time paled its sky). */
    const SPAN = { pirate: [0, 1], space: [0, 1], castle: [0.88, 1] };
    /** Weather on some stages (0-based stage numbers; a maze outside a journey, as the tools build: one in three). */
    const WEATHER = { docks: { kind: 'rain', stages: [1] }, courtyard: { kind: 'snow', stages: [1] }, tower: { kind: 'snow', stages: [8, 9] }, asteroids: { kind: 'meteors', stages: [4, 5] } };
    /** How weather changes the light (multipliers, as DAY's). */
    const OVERCAST = { rain: { amb: [0.94, 0.96, 1.0], sun: [0.55, 0.57, 0.6], sky: [0.74, 0.78, 0.86], fog: [0.84, 0.88, 0.94] }, snow: { amb: [1.04, 1.05, 1.1], sun: [0.9, 0.92, 1], sky: [0.92, 0.94, 1.0], fog: [1.06, 1.08, 1.12] } };

    const ONE = [1, 1, 1];
    const mul3 = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
    const div3 = (a, b) => [a[0] / b[0], a[1] / b[1], a[2] / b[2]];
    const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    /** The day's look at time t (between its keyframes). */
    function dayAt(t) {
        t = Math.max(0, Math.min(1, t));
        let i = 0;
        while (i < DAY.length - 2 && t > DAY[i + 1].t) i++;
        const a = DAY[i], b = DAY[i + 1], k = (t - a.t) / (b.t - a.t), s = k * k * (3 - 2 * k);
        return {
            amb: lerp3(a.amb, b.amb, s), sun: lerp3(a.sun, b.sun, s), sky: lerp3(a.sky, b.sky, s), fog: lerp3(a.fog, b.fog, s),
            lamp: a.lamp + (b.lamp - a.lamp) * s, halo: a.halo + (b.halo - a.halo) * s, stars: a.stars + (b.stars - a.stars) * s,
            veil: a.veil + (b.veil - a.veil) * s
        };
    }
    /** A small stable hash of a string (0 .. 1). */
    function hash01(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; }

    /** The time of day a maze is at: a campaign stage at how far its journey has got (null: its own painted time). */
    function timeOf(lv, th) {
        if (!lv || !lv.campaign || !th) return null;
        let n = lv.campaign.n | 0;
        try {
            const s = NMM.Errands && NMM.Errands.status ? NMM.Errands.status(th.id) : null;
            if (s && s.started) n = Math.max(n, Math.min(9, s.reached | 0));
        } catch (e) { /* no journey */ }
        const R = SPAN[th.id] || [0, 1];
        return R[0] + (R[1] - R[0]) * Math.max(0, Math.min(9, n)) / 9;
    }
    /** The weather in a maze, or null. */
    function weatherOf(lv) {
        const W = lv && WEATHER[lv.area];
        if (!W) return null;
        if (lv.campaign) return W.stages.indexOf(lv.campaign.n | 0) >= 0 ? W.kind : null;
        return hash01('nmm-weather|' + lv.seed + '|' + lv.area) < 0.34 ? W.kind : null;
    }

    /**
     * The light of a maze: { t (time of day, or null), amb, sun, lamp (multipliers on the bake's shade, sun and lamps:
     * js/render/kit.js), fog (on the haze), sky (on the painted sky and the clouds), view (on the sky seen through
     * windows), halo (on the glow round lamps), stars (0..1), veil (0..1: night blue over a painted day sky), moon (a
     * storybook moon over it), clouds (0..1), weather ('rain', 'snow', 'meteors' or null) }. Null in Simple High Contrast (nothing changes). opts.tod / opts.weather: try another time or weather.
     */
    function grade(lv, th, opts) {
        opts = opts || {};
        swayList = [];                  // (a new maze is being built: its kit asks swayLamp afresh)
        if (opts.contrast || !lv) return null;
        const P = PLACES[lv.area] || {};
        const t = opts.tod != null ? opts.tod : timeOf(lv, th);
        const weather = opts.weather !== undefined ? (opts.weather || null) : weatherOf(lv);
        const g = { t: t, amb: (P.amb || ONE).slice(), sun: (P.sun || ONE).slice(), lamp: (P.lamp || ONE).slice(), fog: ONE.slice(), sky: ONE.slice(), view: ONE.slice(), halo: 1, stars: 0, veil: 0, moon: false, clouds: P.clouds || 0, weather: weather, night: 0 };
        if (t != null && P.base != null) {
            const now = dayAt(t), was = dayAt(P.base);
            g.amb = mul3(g.amb, div3(now.amb, was.amb));
            g.sun = mul3(g.sun, div3(now.sun, was.sun));
            g.fog = div3(now.fog, was.fog);
            g.sky = div3(now.sky, was.sky);
            g.lamp = g.lamp.map(v => v * now.lamp / was.lamp);
            g.halo = now.halo / was.halo;
            g.stars = P.stars ? Math.max(0, now.stars - was.stars) / Math.max(0.2, 1 - was.stars) : 0;
            g.veil = Math.min(P.veilMax || 1, Math.max(0, now.veil - was.veil) / Math.max(0.2, 1 - was.veil));
            g.moon = !!P.stars && g.veil > 0.45;
            // (the haze at night: a moonlit blue that meets the sky's horizon, whatever colour the painted day's haze was)
            if (g.veil > 0.02) g.fogTo = [0.098, 0.15, 0.342, 0.6 * Math.min(1, g.veil)];
            g.night = Math.max(0, Math.min(1, (t - P.base) / Math.max(0.05, 1 - P.base)));
        } else if (t != null && P.view != null) {
            const now = dayAt(t), was = dayAt(P.view);
            g.view = div3(now.sky, was.sky);
        }
        // (the drifting cloud is lit as the sky is at that time, not as its painting: a night sky's cloud is a dim,
        // moonlit one, never a pale sheet over its moon)
        const ct = t != null ? t : P.base;
        g.cloud = ct != null ? dayAt(ct).sky : ONE.slice();
        // (snow under a painted night sky falls from a clear night: no grey over its moon, stars and lights, and no
        // paler haze; g.clearSnow tells build() so)
        g.clearSnow = weather === 'snow' && P.base != null && P.base >= 0.75;
        const W = weather && !g.clearSnow && OVERCAST[weather];
        if (W) { g.amb = mul3(g.amb, W.amb); g.sun = mul3(g.sun, W.sun); g.sky = mul3(g.sky, W.sky); g.fog = mul3(g.fog, W.fog); g.cloud = mul3(g.cloud, W.sky); if (weather === 'rain') { g.stars = 0; g.moon = false; } }
        return g;
    }

    // --- what lives in a maze ----------------------------------------------------------------------------------------

    let A = null;                       // the build's api (world.js): THREE, root, level, kit, grade ...
    const movers = [];                  // { tick(dt, t, view) } things that move by themselves

    function tex2d(w, h, paint) {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const g = c.getContext('2d');
        paint(g, w, h);
        const t = new A.THREE.CanvasTexture(c);
        t.colorSpace = A.THREE.SRGBColorSpace;
        return t;
    }
    /** A texture painted pixel by pixel: fn(x, y) -> [r, g, b, a] (0..255). */
    function texPixels(w, h, fn) {
        return tex2d(w, h, (g) => {
            const img = g.createImageData(w, h), d = img && img.data;
            if (!d) return;                     // (a stand-in canvas with no pixels, as in tests/dom-smoke.cjs: left blank)
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), o = (y * w + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = c[3]; }
            g.putImageData(img, 0, 0);
        });
    }

    /** Smooth value noise that wraps round every `px` lattice cells across (so a band of cloud joins up all round). */
    function wrapNoise(x, y, px, seed) {
        const h = (i, j) => { let n = (Math.imul(((i % px) + px) % px, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1274126177)) >>> 0; n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
        const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }

    /** The middle of the painted sky (world.js skyDome) and its size. */
    function skyCentre() { return A.skyCentre || { x: A.level.width * A.CELL / 2, y: A.EYE - 6, z: A.level.height * A.CELL / 2 }; }

    /**
     * Stars over the painted sky at night: two layers (small faint ones and a few bright ones) that twinkle out of step,
     * from 12 degrees above the horizon up (the painted hills and roofs stay clear), behind anything nearer.
     */
    function buildStars(k) {
        const T = A.THREE, C = skyCentre(), R = 300, layers = [];
        for (const [n, size, op] of [[260, 2, 0.75], [60, 3.2, 0.95]]) {
            const pos = new Float32Array(n * 3);
            let s = 7 + n;
            const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
            for (let i = 0; i < n; i++) {
                const az = rnd() * Math.PI * 2, el = Math.asin(Math.sin(12 * Math.PI / 180) + rnd() * (1 - Math.sin(12 * Math.PI / 180)));
                pos[i * 3] = C.x + Math.cos(az) * Math.cos(el) * R; pos[i * 3 + 1] = C.y + Math.sin(el) * R; pos[i * 3 + 2] = C.z + Math.sin(az) * Math.cos(el) * R;
            }
            const g = new T.BufferGeometry();
            g.setAttribute('position', new T.BufferAttribute(pos, 3));
            const m = new T.PointsMaterial({ size: size, sizeAttenuation: false, map: A.dot(), color: 0xf4f8ff, transparent: true, opacity: op * k, blending: T.AdditiveBlending, depthWrite: false, fog: false });
            const p = new T.Points(g, m);
            p.frustumCulled = false;
            p.renderOrder = -4;
            A.root.add(p);
            layers.push({ m: m, base: op * k });
        }
        movers.push({ tick: (dt, t) => { if (A.calm) return; layers.forEach((L, i) => { L.m.opacity = L.base * (0.82 + 0.18 * Math.sin(t * (1.3 + i * 0.9) + i * 2)); }); } });
    }

    /**
     * Night over a sky painted by day: a veil of deep blue over the painting (thickest overhead, thin over the painted
     * hills and roofs, so the horizon still reads), and a big round storybook moon a little to one side of the way the
     * maze starts, so it is there in the first look. How thick: how much later than the painted time it is now.
     */
    /** The night blue over a painted day sky, and the grey of rain or snow cloud: [colour, alpha] overhead, at the
     *  middle height, just above the horizon, at it and below it. */
    const VEILS = {
        night: [['22,42,98', 0.84], ['28,52,112', 0.7], ['46,66,122', 0.46], ['52,70,124', 0.36], ['40,54,100', 0.3]],
        rain: [['104,112,126', 0.78], ['118,126,140', 0.66], ['136,144,156', 0.5], ['146,152,162', 0.42], ['120,126,136', 0.36]],
        snow: [['176,182,204', 0.34], ['186,192,212', 0.3], ['200,206,222', 0.26], ['206,210,224', 0.22], ['180,186,204', 0.2]]
    };
    /** A veil over the painted sky (thickest overhead, thin over the painted hills and roofs, so the horizon still
     *  reads); r: its size (a little inside the painted sky; a nearer one lies over a farther one). */
    function buildVeil(kind, k, r) {
        const T = A.THREE, C = skyCentre(), th = Math.PI * 0.62, V = VEILS[kind];
        const veilTex = tex2d(4, 128, (g, w, h) => {
            const grd = g.createLinearGradient(0, 0, 0, h), hz = (Math.PI / 2) / th;       // (hz: the horizon, down the canvas)
            [0, hz * 0.55, hz * 0.88, hz, 1].forEach((at, i) => grd.addColorStop(at, 'rgba(' + V[i][0] + ',' + V[i][1] + ')'));
            g.fillStyle = grd;
            g.fillRect(0, 0, w, h);
        });
        const veil = new T.Mesh(new T.SphereGeometry(r, 32, 12, 0, Math.PI * 2, 0, th), new T.MeshBasicMaterial({ map: veilTex, transparent: true, opacity: Math.min(1, k), side: T.BackSide, fog: false, depthWrite: false }));
        veil.position.set(C.x, C.y, C.z);
        veil.renderOrder = -5;
        A.root.add(veil);
    }

    function buildNight(k, moon) {
        const T = A.THREE, C = skyCentre();
        buildVeil('night', k, 350);
        if (!moon) return;
        const S = 128, rD = S / 2 / 2.6;
        const moonTex = tex2d(S, S, (g) => {
            const c = S / 2;
            let grd = g.createRadialGradient(c, c, rD * 0.9, c, c, c);
            grd.addColorStop(0, 'rgba(226,234,255,0.42)');
            grd.addColorStop(0.35, 'rgba(206,220,255,0.16)');
            grd.addColorStop(1, 'rgba(200,214,255,0)');
            g.fillStyle = grd;
            g.fillRect(0, 0, S, S);
            grd = g.createRadialGradient(c - rD * 0.3, c - rD * 0.3, rD * 0.1, c, c, rD);
            grd.addColorStop(0, '#fffbea');
            grd.addColorStop(1, '#e9e2c6');
            g.fillStyle = grd;
            g.beginPath(); g.arc(c, c, rD, 0, Math.PI * 2); g.fill();
            g.fillStyle = 'rgba(196,188,160,0.45)';
            for (const [dx, dy, r] of [[-0.32, -0.18, 0.22], [0.28, 0.1, 0.16], [-0.05, 0.38, 0.18], [0.22, -0.4, 0.1], [-0.42, 0.22, 0.09]]) { g.beginPath(); g.arc(c + dx * rD, c + dy * rD, r * rD, 0, Math.PI * 2); g.fill(); }
        });
        const st = A.level.start || { x: 0, y: 0, heading: 0 }, Gn = NMM.Generator;
        const hx = Gn ? Gn.DX[st.heading] : 0, hz2 = Gn ? Gn.DY[st.heading] : -1;
        const turn = (hash01('nmm-moon|' + A.level.area) < 0.5 ? -1 : 1) * 0.55, el = 30 * Math.PI / 180, Rm = 290;
        const dx = hx * Math.cos(turn) - hz2 * Math.sin(turn), dz = hx * Math.sin(turn) + hz2 * Math.cos(turn);
        const size = 2 * Rm * Math.tan(3.6 * Math.PI / 180) * 2.6;
        const m = new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshBasicMaterial({ map: moonTex, transparent: true, opacity: Math.min(1, (k - 0.45) / 0.35), fog: false, depthWrite: false }));
        m.position.set(C.x + dx * Math.cos(el) * Rm, C.y + Math.sin(el) * Rm, C.z + dz * Math.cos(el) * Rm);
        m.lookAt(C.x, C.y, C.z);
        m.renderOrder = -3;
        A.root.add(m);
    }

    /**
     * Thin cloud drifting slowly over the painted sky: a band from just over the horizon to high up, painted in code
     * (soft noise, wrapping all the way round), tinted by the time of day, turning very slowly (still when calm).
     */
    function buildClouds(k) {
        const T = A.THREE, C = skyCentre(), R = 330, lo = 4 * Math.PI / 180, hi = 48 * Math.PI / 180;
        const seed = Math.floor(hash01(A.level.area) * 1000);
        const W = 256, H = 64;
        const map = texPixels(W, H, (x, y) => {
            const u = x / W, v = y / H;
            let n = 0, amp = 0.55, f = 6;
            for (let o = 0; o < 4; o++) { n += wrapNoise(u * f, v * f * 0.5 + o * 7.3, f, seed + o) * amp; amp *= 0.5; f *= 2; }
            const d = Math.max(0, Math.min(1, (n - 0.42) / 0.3));
            const fade = Math.min(1, v / 0.35) * Math.min(1, (1 - v) / 0.3);       // (v 0: the top of the band)
            return [255, 255, 255, Math.round(255 * d * d * (3 - 2 * d) * fade)];
        });
        map.wrapS = T.RepeatWrapping;
        map.wrapT = T.ClampToEdgeWrapping;
        const geo = new T.SphereGeometry(R, 48, 8, 0, Math.PI * 2, Math.PI / 2 - hi, hi - lo);
        const pos = geo.attributes.position, uv = geo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
            const el = Math.asin(Math.max(-1, Math.min(1, pos.getY(i) / R)));
            uv.setXY(i, uv.getX(i) * 2, (el - lo) / (hi - lo));
        }
        const s = A.grade ? A.grade.cloud || A.grade.sky : ONE;
        const m = new T.MeshBasicMaterial({ map: map, color: new T.Color(Math.min(1, 0.97 * s[0]), Math.min(1, 0.96 * s[1]), Math.min(1, 0.95 * s[2])), transparent: true, opacity: k, side: T.BackSide, fog: false, depthWrite: false });
        const dome = new T.Mesh(geo, m);
        dome.position.set(C.x, C.y, C.z);
        dome.renderOrder = -4;
        A.root.add(dome);
        movers.push({ tick: (dt) => { if (!A.calm) map.offset.x = (map.offset.x + dt / 900) % 1; } });
    }

    /** Keeps points (x, y, z triples, world places) within a box `box` across round (cx, cz): one out on a side comes
     *  back in on the other. */
    function wrapBox(pos, n, cx, cz, box) {
        const h = box / 2;
        for (let i = 0; i < n; i++) {
            const dx = pos[i * 3] - cx, dz = pos[i * 3 + 2] - cz;
            if (dx > h) pos[i * 3] -= box * Math.ceil((dx - h) / box); else if (dx < -h) pos[i * 3] += box * Math.ceil((-h - dx) / box);
            if (dz > h) pos[i * 3 + 2] -= box * Math.ceil((dz - h) / box); else if (dz < -h) pos[i * 3 + 2] += box * Math.ceil((-h - dz) / box);
        }
    }

    /** A soft streak (rain) or a dot (snow) for the weather's points. */
    function streakTex() {
        return texPixels(16, 64, (x, y) => {
            const a = Math.max(0, 1 - Math.abs(x - 7.5) / 1.5) * Math.sin(Math.PI * y / 64);
            return [255, 255, 255, Math.round(255 * Math.max(0, a))];
        });
    }

    /**
     * Rain on the water at the docks: streaks falling round you (always round where you are, so a few hundred do), and
     * rings spreading on the harbour where drops land. Calm: half as many, the same speed (rain falls as rain does).
     */
    function buildRain() {
        const T = A.THREE, n = Math.round(900 * A.density * (A.calm ? 0.5 : 1)), BOX = 22, TOP = 9;
        const pos = new Float32Array(n * 3), sp = new Float32Array(n);
        for (let i = 0; i < n; i++) {
            pos[i * 3] = (Math.random() - 0.5) * BOX; pos[i * 3 + 1] = Math.random() * TOP; pos[i * 3 + 2] = (Math.random() - 0.5) * BOX; sp[i] = 7 + Math.random() * 2;
            if (Math.abs(pos[i * 3]) < 1.4 && Math.abs(pos[i * 3 + 2]) < 1.4) pos[i * 3] += pos[i * 3] < 0 ? -1.6 : 1.6;
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(pos, 3));
        const m = new T.PointsMaterial({ size: 0.5, map: streakTex(), color: 0xdbe6f2, transparent: true, opacity: 0.75, depthWrite: false });
        const drops = new T.Points(g, m);
        drops.frustumCulled = false;
        A.root.add(drops);
        // the rings on the water (below the quays; under a quay's floor they are hidden)
        const sea = A.kit && A.kit.seaY != null ? A.kit.seaY : (A.look.kit && A.look.kit.outside && A.look.kit.outside.water ? A.pathY + (A.look.kit.outside.y || -0.45) + 0.02 : null);
        const rings = [];
        if (sea != null) {
            const ringTex = texPixels(64, 64, (x, y) => { const r = Math.hypot(x - 31.5, y - 31.5) / 32, a = Math.max(0, 1 - Math.abs(r - 0.8) / 0.12); return [255, 255, 255, Math.round(255 * a)]; });
            const N = Math.round(30 * A.density);
            for (let i = 0; i < N; i++) {
                const rm = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: ringTex, color: 0xe8f2ff, transparent: true, opacity: 0, depthWrite: false }));
                rm.rotation.x = -Math.PI / 2;
                rm.position.y = sea;
                rm.visible = false;
                A.root.add(rm);
                rings.push({ m: rm, t: Math.random() * 1.2 });
            }
        }
        const base = A.pathY - 1.2;
        for (let i = 0; i < n; i++) pos[i * 3 + 1] += base;
        movers.push({
            tick: (dt, t, view) => {
                const cx = view.x, cz = view.z;
                // (each drop falls where it is in the world; one that drifts out of the box round you comes in on its
                // other side, so you walk through the rain)
                wrapBox(pos, n, cx, cz, BOX);
                for (let i = 0; i < n; i++) {
                    let y = pos[i * 3 + 1] - sp[i] * dt;
                    // (a drop starting again at the top; none falls right in front of your eyes, where it would be a blur)
                    if (y < base) { y += TOP; if (Math.abs(pos[i * 3] - cx) < 1.4 && Math.abs(pos[i * 3 + 2] - cz) < 1.4) pos[i * 3] += pos[i * 3] < cx ? -1.6 : 1.6; }
                    // (nor one you walk on into: it starts again at the top)
                    else if (Math.abs(pos[i * 3] - cx) < 0.9 && Math.abs(pos[i * 3 + 2] - cz) < 0.9 && Math.abs(y - view.y) < 0.9) y += TOP;
                    pos[i * 3 + 1] = y;
                }
                drops.geometry.attributes.position.needsUpdate = true;
                for (const R of rings) {
                    R.t += dt;
                    if (R.t > 1.2) { R.t = 0; R.m.position.x = cx + (Math.random() - 0.5) * 26; R.m.position.z = cz + (Math.random() - 0.5) * 26; R.m.visible = true; }
                    const k = R.t / 1.2, s = 0.15 + k * 0.75;
                    R.m.scale.set(s, s, 1);
                    R.m.material.opacity = 0.5 * (1 - k);
                }
            }
        });
    }

    /** Snow at the castle: soft flakes drifting down round you, swaying as they fall. Calm: fewer, slower. */
    function buildSnow() {
        const T = A.THREE, n = Math.round(820 * A.density * (A.calm ? 0.6 : 1)), BOX = 24, TOP = 10;
        const pos = new Float32Array(n * 3), ph = new Float32Array(n);
        for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * BOX; pos[i * 3 + 1] = Math.random() * TOP; pos[i * 3 + 2] = (Math.random() - 0.5) * BOX; ph[i] = Math.random() * 6.28; }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(pos, 3));
        const m = new T.PointsMaterial({ size: 0.13, map: A.dot(), color: 0xf6f8ff, transparent: true, opacity: 0.95, depthWrite: false });
        const flakes = new T.Points(g, m);
        flakes.frustumCulled = false;
        A.root.add(flakes);
        const fall = A.calm ? 0.45 : 0.8, base = A.pathY - 0.2;
        for (let i = 0; i < n; i++) pos[i * 3 + 1] += base;
        // (none right at the lens, where a flake is a big blur: cleared round the view at first, and as each comes round)
        const clear = (i, view) => { if (Math.abs(pos[i * 3] - view.x) < 1.2 && Math.abs(pos[i * 3 + 2] - view.z) < 1.2) pos[i * 3] += pos[i * 3] < view.x ? -1.4 : 1.4; };
        let first = true;
        movers.push({
            tick: (dt, t, view) => {
                wrapBox(pos, n, view.x, view.z, BOX);
                if (first) { first = false; for (let i = 0; i < n; i++) clear(i, view); }
                for (let i = 0; i < n; i++) {
                    let y = pos[i * 3 + 1] - fall * dt * (0.8 + 0.4 * ((i * 7) % 5) / 4);
                    if (y < base) { y += TOP; clear(i, view); }
                    // (walking on into a flake would bring it right up to the lens, a big white blur: it goes back up
                    // to fall again instead)
                    else if (Math.abs(pos[i * 3] - view.x) < 1.0 && Math.abs(pos[i * 3 + 2] - view.z) < 1.0 && Math.abs(y - view.y) < 0.9) y += TOP;
                    pos[i * 3 + 1] = y;
                    pos[i * 3] += Math.sin(t * 0.9 + ph[i]) * 0.25 * dt;
                    pos[i * 3 + 2] += Math.cos(t * 0.7 + ph[i] * 1.3) * 0.2 * dt;
                }
                flakes.geometry.attributes.position.needsUpdate = true;
            }
        });
    }

    /**
     * A meteor shower among the asteroids: now and then a bright streak crosses the sky high up and fades (never more
     * than a few at once). None when calm.
     */
    function buildMeteors() {
        if (A.calm) return;
        const T = A.THREE, C = skyCentre(), R = 280;
        const tail = tex2d(128, 8, (g) => { const grd = g.createLinearGradient(0, 0, 128, 0); grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.85, 'rgba(220,235,255,0.8)'); grd.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = grd; g.fillRect(0, 2, 128, 4); });
        const list = [];
        for (let i = 0; i < 4; i++) {
            const m = new T.Mesh(new T.PlaneGeometry(26, 0.9), new T.MeshBasicMaterial({ map: tail, color: 0xffffff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, fog: false, side: T.DoubleSide }));
            m.visible = false;
            m.renderOrder = -4;
            m.userData.life = 'meteor';
            A.root.add(m);
            list.push({ m: m, t: 0, life: 0, wait: 0.8 + i * 1.7 });
        }
        const v = new T.Vector3(), fw = new T.Vector3(), toCam = new T.Vector3(), xA = new T.Vector3(), yA = new T.Vector3(), zA = new T.Vector3(), basis = new T.Matrix4();
        movers.push({
            tick: (dt, t, view) => {
                for (const M of list) {
                    if (M.life <= 0) {
                        M.wait -= dt;
                        if (M.wait > 0) continue;
                        // a new one: high in the sky, somewhere ahead of where you look (one behind you is missed), crossing
                        // at a slant
                        let az = Math.random() * Math.PI * 2;
                        if (A.camera) { A.camera.getWorldDirection(fw); az = Math.atan2(fw.z, fw.x) + (Math.random() - 0.5) * 1.6; }
                        const el = (28 + Math.random() * 32) * Math.PI / 180;
                        M.p = new T.Vector3(C.x + Math.cos(az) * Math.cos(el) * R, C.y + Math.sin(el) * R, C.z + Math.sin(az) * Math.cos(el) * R);
                        const side = new T.Vector3(-Math.sin(az), 0, Math.cos(az)).multiplyScalar(Math.random() < 0.5 ? -1 : 1);
                        M.d = side.add(new T.Vector3(0, -0.45, 0)).normalize();
                        M.life = M.t = 0.9 + Math.random() * 0.5;
                        M.m.visible = true;
                    }
                    M.life -= dt;
                    const k = 1 - M.life / M.t;
                    v.copy(M.p).addScaledVector(M.d, k * 70);
                    M.m.position.copy(v);
                    // (the streak lies along its way, its bright head in front, its face toward you)
                    toCam.set(view.x - v.x, view.y - v.y, view.z - v.z).normalize();
                    xA.copy(M.d);
                    zA.copy(toCam).addScaledVector(xA, -toCam.dot(xA)).normalize();
                    yA.crossVectors(zA, xA);
                    M.m.quaternion.setFromRotationMatrix(basis.makeBasis(xA, yA, zA));
                    M.m.material.opacity = Math.sin(Math.PI * Math.min(1, k)) * 0.9;
                    if (M.life <= 0) { M.m.visible = false; M.wait = 1.5 + Math.random() * 3; }
                }
            }
        });
    }

    // --- creatures, and lanterns that swing -----------------------------------------------------------------------
    //
    // Lanterns, flags, sails and wind chimes that swing, and creatures: gulls that fly off dock posts as you come near,
    // bats shuffling in caves, a cleaning drone in the space station, fish jumping, birds over the jungle; always
    // moving, never frozen. All made here in code, lit by the bake where they are (kit.light), each moving whole on a real pivot.
    // None in Motion: Calm (nothing is left frozen in their place: they are simply not there) or Simple High Contrast;
    // fewer at Low graphics. They make no sound (a sound in the maze is a landmark's, a navigation cue), and they keep
    // well away from the forks whose landmark is their own kind (the seagulls, the bats), so a landmark is never
    // mistaken for them.

    let GEO = null;
    const C3 = (x, y, z) => new A.THREE.Vector3(x, y, z);
    function lightAt(x, y, z) { try { return A.kit && A.kit.light ? A.kit.light(x, y, z) : [1, 1, 1]; } catch (e) { return [1, 1, 1]; } }
    /** A plain material, its colour lit as the bake lights that place. */
    function litMat(hex, lt, extra) {
        const c = new A.THREE.Color(hex);
        c.setRGB(c.r * lt[0], c.g * lt[1], c.b * lt[2]);
        return new A.THREE.MeshBasicMaterial(Object.assign({ color: c }, extra || {}));
    }
    /** A flat shape lying in the xz plane, pts [[x, z], ...] round its edge (fanned from the first). */
    function fanGeo(pts) {
        const T = A.THREE, p = [];
        for (let i = 1; i + 1 < pts.length; i++) p.push(pts[0][0], 0, pts[0][1], pts[i][0], 0, pts[i][1], pts[i + 1][0], 0, pts[i + 1][1]);
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
        g.computeVertexNormals();
        return g;
    }
    function shapes() {
        const T = A.THREE;
        return {
            sph: new T.SphereGeometry(1, 12, 8), cone: new T.ConeGeometry(1, 1, 8), cyl: new T.CylinderGeometry(1, 1, 1, 6), box: new T.BoxGeometry(1, 1, 1),
            disc: new T.CylinderGeometry(1, 1, 1, 18),
            gullWing: fanGeo([[0, 0.06], [0.15, 0.045], [0.24, 0.0], [0.24, -0.06], [0.1, -0.08], [0, -0.07]]),
            gullTip: fanGeo([[0.24, 0.0], [0.33, -0.05], [0.24, -0.06]]),
            batWing: fanGeo([[0, 0.03], [0.07, 0.05], [0.16, 0.02], [0.13, -0.02], [0.1, -0.06], [0.06, -0.03], [0.03, -0.06], [0, -0.04]]),
            fishTail: fanGeo([[0, 0], [0.06, -0.07], [-0.06, -0.07]]),
            birdWing: fanGeo([[0, 0.05], [0.32, -0.02], [0.3, -0.07], [0, -0.05]])
        };
    }
    function part(parent, geo, m, sx, sy, sz, x, y, z) {
        const o = new A.THREE.Mesh(geo, m);
        o.scale.set(sx, sy, sz);
        o.position.set(x, y, z);
        parent.add(o);
        return o;
    }
    /**
     * The parts of a creature that move together drawn as one shape (one draw call, not one a part): the meshes directly
     * in `grp` (its sub-groups, a head that turns or a wing that beats, move on their own) baked in their places, each
     * keeping its own colour. `keep`: parts left as they are (a light that blinks). Parts with a picture or see-through
     * are left too, and only parts drawn the same side as the first are joined.
     */
    function bake(grp, keep) {
        const T = A.THREE, list0 = grp.children.filter(o => o.isMesh && !o.material.map && !o.material.transparent && !(keep && keep.indexOf(o) >= 0));
        const side = list0.length ? list0[0].material.side : null, list = list0.filter(o => o.material.side === side);
        if (list.length < 2) return null;
        const pos = [], col = [], v = new T.Vector3();
        for (const o of list) {
            o.updateMatrix();
            const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.attributes.position, c = o.material.color;
            const order = o.matrix.determinant() < 0 ? [0, 2, 1] : [0, 1, 2];          // (a mirrored part keeps its outside out)
            for (let i = 0; i + 2 < p.count; i += 3) {
                for (const k of order) { v.fromBufferAttribute(p, i + k).applyMatrix4(o.matrix); pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
            }
            if (g !== o.geometry) g.dispose();
            grp.remove(o);
        }
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: side, fog: list[0].material.fog }));
        grp.add(mesh);
        return mesh;
    }
    /** How far (metres, across the ground) from the view. */
    const flat = (p, v) => Math.hypot(p.x - v.x, p.z - v.z);
    /** The forks whose landmark is `id`, in metres. */
    function landmarkAt(id) {
        return (A.level.forks || []).filter(j => j.landmark === id).map(j => ({ x: (j.x + 0.5) * A.CELL, z: (j.y + 0.5) * A.CELL }));
    }
    const farFrom = (list, x, z, d) => list.every(q => Math.hypot(q.x - x, q.z - z) >= d);

    // -- seagulls on the quay wall, off as you come near ------------------------------------------------------------

    function makeGull(lt) {
        const T = A.THREE, g = new T.Group(), D = GEO;
        const white = litMat('#f2f2ec', lt), grey = litMat('#9aa5ae', lt), wingM = litMat('#9aa5ae', lt, { side: T.DoubleSide });
        const tipM = litMat('#2a2e34', lt, { side: T.DoubleSide }), dark = litMat('#2a2e34', lt), gold = litMat('#f0b030', lt);
        part(g, D.sph, white, 0.085, 0.08, 0.17, 0, 0.2, -0.01);                       // body
        const head = new T.Group(); head.position.set(0, 0.25, 0.1); g.add(head);       // (turns at the neck)
        part(head, D.sph, white, 0.058, 0.058, 0.064, 0, 0.04, 0.03);
        const bk = part(head, D.cone, gold, 0.016, 0.07, 0.016, 0, 0.033, 0.11); bk.rotation.x = Math.PI / 2;
        for (const s of [-1, 1]) part(head, D.sph, dark, 0.01, 0.01, 0.01, s * 0.033, 0.05, 0.06);
        // (perched: the wings folded along the back, their black tips past the tail, and the legs; shown together)
        const perch = new T.Group(); g.add(perch);
        for (const s of [-1, 1]) {
            part(perch, D.sph, grey, 0.045, 0.05, 0.15, s * 0.06, 0.225, -0.06);
            part(perch, D.sph, dark, 0.025, 0.02, 0.07, s * 0.04, 0.235, -0.2);
            part(perch, D.cyl, gold, 0.009, 0.13, 0.009, s * 0.03, 0.065, 0);
        }
        const wings = [];
        for (const s of [-1, 1]) {
            const piv = new T.Group(); piv.position.set(s * 0.06, 0.225, 0.02); g.add(piv);
            const w = new T.Mesh(D.gullWing, wingM); w.scale.set(s, 1, 1); piv.add(w);
            const t2 = new T.Mesh(D.gullTip, tipM); t2.scale.set(s, 1, 1); piv.add(t2);
            piv.visible = false;
            wings.push({ p: piv, s: s });
            bake(piv);
        }
        bake(head); bake(perch);
        return { g: g, head: head, folded: [perch], legs: [], wings: wings };
    }
    /** Shows a gull perched (wings folded, on its feet) or flying (wings out and beating, feet tucked). */
    function gullPose(m, flying, t, ph) {
        for (const f of m.folded) f.visible = !flying;
        for (const l of m.legs) l.visible = !flying;
        for (const w of m.wings) {
            w.p.visible = flying;
            if (flying) w.p.rotation.set(0, 0, w.s * (0.2 + 0.62 * Math.sin(t * 8.5 + ph)));
        }
    }
    function buildGulls() {
        const ovs = (A.kit && A.kit.overlooks || []).filter(o => o.kind === 'rail');
        if (!ovs.length || !(A.look.kit && A.look.kit.outside && A.look.kit.outside.water)) return;
        const oh = (A.look.kit.overlook && A.look.kit.overlook.h) || 1.05, out = 0.24 + ((A.kit && A.kit.rough) || 0);
        const lm = landmarkAt('gulls'), st = { x: (A.level.start.x + 0.5) * A.CELL, z: (A.level.start.y + 0.5) * A.CELL };
        const perches = [];
        for (const o of ovs) {
            const [ax, az, bx, bz, nx, nz] = o.face;
            if (Math.hypot(bx - ax, bz - az) < 1.2) continue;
            const x = (ax + bx) / 2 - nx * out / 2, z = (az + bz) / 2 - nz * out / 2;
            // (the seagulls landmark's fork and the start keep clear: the landmark is never mistaken, nothing flies at once)
            if (!farFrom(lm, x, z, 11) || Math.hypot(x - st.x, z - st.z) < 7) continue;
            perches.push({ x: x, y: A.pathY + (o.h || oh) + 0.1, z: z, sea: [-nx, -nz], used: false });
        }
        if (!perches.length) return;
        const n = Math.min(perches.length, Math.max(1, Math.round(4 * A.density)));
        const list = [];
        const order = perches.slice().sort((p, q) => hash01('g' + p.x + ',' + p.z) - hash01('g' + q.x + ',' + q.z));
        for (let i = 0; i < n; i++) {
            const P = order[i];
            P.used = true;
            const m = makeGull(lightAt(P.x, P.y + 0.3, P.z));
            m.g.userData.life = 'gull';
            m.g.position.set(P.x, P.y, P.z);
            m.g.rotation.y = Math.atan2(P.sea[0], P.sea[1]) + (hash01('gy' + i) - 0.5) * 2.2;
            A.root.add(m.g);
            gullPose(m, false, 0, 0);
            list.push({ m: m, P: P, state: 'perched', t: 0, ph: i * 1.7, look: 0, lookT: 1 + i, bored: 30 + hash01('gb' + i) * 40 });
        }
        /** The way off (and, run backwards, the way in to land): out over the water, away from the view, climbing. */
        const along = (G, k, out2) => {
            const s = 4.2 * k + 0.5 * k * k, up = 1.1 * k + 0.45 * k * k;
            return out2.set(G.P.x + G.d[0] * s, G.P.y + up, G.P.z + G.d[1] * s);
        };
        const awayFrom = (P, view) => {
            const ax = P.x - view.x, az = P.z - view.z, al = Math.hypot(ax, az) || 1;
            const dx = P.sea[0] * 1.2 + ax / al, dz = P.sea[1] * 1.2 + az / al, dl = Math.hypot(dx, dz) || 1;
            return [dx / dl, dz / dl];
        };
        const p = C3(0, 0, 0), q = C3(0, 0, 0);
        movers.push({
            tick: (dt, t, view) => {
                for (const G of list) {
                    G.t += dt;
                    if (G.state === 'perched') {
                        // looking about; off when you come near, or now and then by itself
                        G.lookT -= dt;
                        if (G.lookT <= 0) { G.look = (Math.random() - 0.5) * 1.6; G.lookT = 1.2 + Math.random() * 2.5; }
                        G.m.head.rotation.y += (G.look - G.m.head.rotation.y) * Math.min(1, dt * 6);
                        G.m.g.position.y = G.P.y + Math.max(0, Math.sin(t * 2.1 + G.ph)) * 0.004;
                        if (flat(G.P, view) < 6.5 || G.t > G.bored) {
                            G.d = awayFrom(G.P, view); G.state = 'off'; G.t = 0;
                            G.m.head.rotation.y = 0;
                        }
                    } else if (G.state === 'off' || G.state === 'in') {
                        const T2 = G.state === 'off' ? 5.5 : 4.5;
                        const k = G.state === 'off' ? G.t : Math.max(0, T2 - G.t);
                        along(G, k, p); along(G, k + 0.05, q);
                        G.m.g.position.copy(p);
                        const s = G.state === 'off' ? 1 : -1, vx = (q.x - p.x) * s, vy = (q.y - p.y) * s, vz = (q.z - p.z) * s;
                        G.m.g.rotation.set(-Math.atan2(vy, Math.hypot(vx, vz)) * 0.6, Math.atan2(vx, vz), 0, 'YXZ');
                        gullPose(G.m, true, t, G.ph);
                        if (G.t >= T2) {
                            if (G.state === 'off') { G.state = 'away'; G.t = 0; G.m.g.visible = false; G.P.used = false; G.wait = 8 + Math.random() * 14; }
                            else { G.state = 'perched'; G.t = 0; G.bored = 40 + Math.random() * 50; G.m.g.position.set(G.P.x, G.P.y, G.P.z); G.m.g.rotation.set(0, Math.atan2(G.P.sea[0], G.P.sea[1]) + (Math.random() - 0.5) * 2, 0); gullPose(G.m, false, t, G.ph); }
                        }
                    } else if (G.state === 'away' && G.t > G.wait) {
                        // back to a free place on the wall out of your way, gliding in from over the water
                        const free = perches.filter(P => !P.used && flat(P, view) > 10);
                        if (!free.length) { G.t = 0; continue; }
                        const P = free[Math.floor(Math.random() * free.length)];
                        P.used = true; G.P = P; G.state = 'in'; G.t = 0;
                        G.d = awayFrom(P, view);
                        G.m.g.visible = true;
                    }
                }
            }
        });
    }

    // -- fish jumping in the harbour --------------------------------------------------------------------------------

    function buildFish(ringTex) {
        const water = A.level.water || [];
        const OUT = A.look.kit && A.look.kit.outside;
        if (!water.length || !OUT || !OUT.water) return;
        const T = A.THREE, sea = A.pathY + (OUT.y != null ? OUT.y : -0.45) + 0.01, D = GEO;
        const lt = lightAt((water[0].x + 0.5) * A.CELL, sea + 0.5, (water[0].y + 0.5) * A.CELL);
        const fish = new T.Group(), silver = litMat('#b8c8d0', lt), back = litMat('#4a6a80', lt), fin = litMat('#8aa0ae', lt, { side: T.DoubleSide });
        part(fish, D.sph, silver, 0.045, 0.06, 0.16, 0, 0, 0);
        part(fish, D.sph, back, 0.03, 0.03, 0.13, 0, 0.03, 0);
        const tail = part(fish, D.fishTail, fin, 1, 1, 1, 0, 0, -0.14); tail.rotation.z = Math.PI / 2;
        fish.visible = false;
        fish.userData.life = 'fish';
        A.root.add(fish);
        const rings = [];
        for (let i = 0; i < 3; i++) {
            const r = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: ringTex, color: 0xeaf4ff, transparent: true, opacity: 0, depthWrite: false }));
            r.rotation.x = -Math.PI / 2; r.position.y = sea; r.visible = false;
            A.root.add(r);
            rings.push({ m: r, t: 9 });
        }
        const splash = (x, z) => { const R = rings.reduce((a, b) => (a.t > b.t ? a : b)); R.t = 0; R.m.position.x = x; R.m.position.z = z; R.m.visible = true; };
        const J = { wait: 2.5, t: -1, a: null, b: null };
        const fw = C3(0, 0, 0);
        movers.push({
            tick: (dt, t, view) => {
                for (const R of rings) {
                    if (R.t > 1.6) { R.m.visible = false; continue; }
                    R.t += dt;
                    const k = R.t / 1.6, s = 0.25 + k * 1.3;
                    R.m.scale.set(s, s, 1);
                    R.m.material.opacity = 0.6 * (1 - k);
                }
                if (J.t < 0) {
                    J.wait -= dt;
                    if (J.wait > 0) return;
                    // a fish somewhere in front of you, a little way out
                    if (A.camera) A.camera.getWorldDirection(fw); else fw.set(0, 0, -1);
                    const near = water.map(w => ({ x: (w.x + 0.5) * A.CELL, z: (w.y + 0.5) * A.CELL })).filter(w => {
                        const dx = w.x - view.x, dz = w.z - view.z, dd = Math.hypot(dx, dz);
                        return dd > 5 && dd < 18 && (dx * fw.x + dz * fw.z) / dd > 0.45;
                    });
                    J.wait = 3 + Math.random() * 4;
                    if (!near.length) return;
                    const w = near[Math.floor(Math.random() * near.length)], an = Math.random() * Math.PI * 2;
                    J.a = { x: w.x + (Math.random() - 0.5) * 2, z: w.z + (Math.random() - 0.5) * 2 };
                    J.b = { x: J.a.x + Math.cos(an) * 1.1, z: J.a.z + Math.sin(an) * 1.1 };
                    J.t = 0;
                    fish.visible = true;
                    splash(J.a.x, J.a.z);
                }
                J.t += dt;
                const k = Math.min(1, J.t / 0.8), h = 0.55 * 4 * k * (1 - k);
                fish.position.set(J.a.x + (J.b.x - J.a.x) * k, sea + h - 0.05, J.a.z + (J.b.z - J.a.z) * k);
                fish.rotation.set(-Math.atan2(0.55 * 4 * (1 - 2 * k), 1.1), Math.atan2(J.b.x - J.a.x, J.b.z - J.a.z), 0, 'YXZ');
                tail.rotation.y = Math.sin(t * 30) * 0.4;
                if (k >= 1) { fish.visible = false; splash(J.b.x, J.b.z); J.t = -1; }
            }
        });
    }

    // -- bats hanging from the cave roof, shuffling -----------------------------------------------------------------

    function makeBat(lt) {
        const T = A.THREE, g = new T.Group(), D = GEO;
        const fur = litMat('#7a5e4c', lt), skin = litMat('#46362e', lt), memb = litMat('#5a4438', lt, { side: T.DoubleSide });
        // (built head down: it hangs by its feet from the roof at y 0)
        part(g, D.sph, fur, 0.045, 0.065, 0.04, 0, -0.09, 0);                           // body
        part(g, D.sph, fur, 0.032, 0.03, 0.03, 0, -0.165, 0.006);                        // head
        for (const s of [-1, 1]) { const e = part(g, D.cone, skin, 0.012, 0.03, 0.01, s * 0.016, -0.195, 0); e.rotation.z = Math.PI + s * 0.35; }
        for (const s of [-1, 1]) part(g, D.cyl, skin, 0.004, 0.03, 0.004, s * 0.012, -0.015, 0);   // feet to the roof
        const fold = new T.Group(); g.add(fold);                                         // (the wings folded round it)
        for (const s of [-1, 1]) part(fold, D.sph, skin, 0.03, 0.07, 0.03, s * 0.03, -0.09, 0.012);
        const wings = [];
        for (const s of [-1, 1]) {
            const piv = new T.Group(); piv.position.set(s * 0.035, -0.07, 0); g.add(piv);
            const w = new T.Mesh(D.batWing, memb); w.scale.set(s, 1, 1); w.rotation.x = Math.PI / 2; piv.add(w);
            piv.visible = false;
            wings.push({ p: piv, s: s });
        }
        bake(g); bake(fold);
        return { g: g, folded: [fold], wings: wings };
    }
    function batPose(m, open, t, ph) {
        for (const f of m.folded) f.visible = open <= 0.05;
        for (const w of m.wings) { w.p.visible = open > 0.05; w.p.rotation.set(0, 0, w.s * (1.35 - 1.2 * open + (open > 0.9 ? Math.sin(t * 14 + ph) * 0.3 : 0))); }
    }
    function buildBats() {
        const lm = landmarkAt('bats'), cells = (A.level.cells || []).filter(c => c.kind === 'path');      // (straight passage, not a fork or a bend)
        const st = A.level.start, roof = (x, z) => (A.kit && A.kit.roofAt ? A.kit.roofAt(x, z) : A.pathY + ((A.kit && A.kit.height) || 3.4)) - 0.02;
        const spots = [];
        for (const c of cells) {
            const x = (c.x + 0.5) * A.CELL, z = (c.y + 0.5) * A.CELL;
            if (!farFrom(lm, x, z, 9) || (Math.abs(c.x - st.x) + Math.abs(c.y - st.y)) < 2) continue;
            spots.push({ x: x, z: z, ns: !!(c.open && (c.open[0] || c.open[2])), h: hash01('bat' + c.x + ',' + c.y) });
        }
        spots.sort((a, b) => a.h - b.h);
        const groups = Math.min(spots.length, Math.max(1, Math.round(5 * A.density)));
        const bats = [];
        for (let i = 0; i < groups; i++) {
            const S = spots[i], n = 2 + (i % 2);
            for (let j = 0; j < n; j++) {
                // side by side across the passage, near its middle (where the rock roof is highest)
                const off = -0.2 + j * 0.2 + (S.h - 0.5) * 0.2, x = S.ns ? S.x + off : S.x, z = S.ns ? S.z : S.z + off, y = roof(x, z);
                const m = makeBat(lightAt(x, y - 0.3, z));
                m.g.scale.setScalar(1.6);                 // (a fruit bat: some 25 cm from its feet to its ears)
                m.g.userData.life = 'bat';
                m.g.position.set(x, y, z);
                m.g.rotation.y = hash01('by' + i + ',' + j) * Math.PI * 2;
                A.root.add(m.g);
                batPose(m, 0, 0, 0);
                bats.push({ m: m, ph: (i * 3 + j) * 1.3, stretch: -1, next: 2 + hash01('bn' + i + ',' + j) * 6, turn: m.g.rotation.y });
            }
        }
        movers.push({
            tick: (dt, t) => {
                for (const B of bats) {
                    // a slow sway on its feet, now and then a shuffle round, a stretch of the wings
                    B.m.g.rotation.x = Math.sin(t * 0.9 + B.ph) * 0.12;
                    B.m.g.rotation.z = Math.sin(t * 0.7 + B.ph * 1.7) * 0.1;
                    B.m.g.rotation.y += (B.turn - B.m.g.rotation.y) * Math.min(1, dt * 1.5);
                    B.next -= dt;
                    if (B.next <= 0) {
                        if (Math.random() < 0.5) B.stretch = 0; else B.turn += (Math.random() - 0.5) * 1.6;
                        B.next = 3 + Math.random() * 6;
                    }
                    let open = 0;
                    if (B.stretch >= 0) { B.stretch += dt; const k = B.stretch / 1.4; open = Math.sin(Math.PI * Math.min(1, k)); if (k >= 1) B.stretch = -1; }
                    batPose(B.m, open, t, B.ph);
                }
            }
        });
    }

    // -- a cleaning drone in the space station ---------------------------------------------------------------------

    function buildDrone() {
        // along a straight run of corridor, above your head and to one side (out of your way), polishing the wall panels
        const Gn = NMM.Generator, cells = A.level.cells || [], byKey = new Map(cells.map(c => [c.x + ',' + c.y, c]));
        const straight = (c, d) => c && c.kind === 'path' && c.open && c.open[d] && c.open[(d + 2) % 4];
        const runs = [];
        for (const c of cells) {
            for (const d of [1, 2]) {
                if (!straight(c, d) || straight(byKey.get((c.x - Gn.DX[d]) + ',' + (c.y - Gn.DY[d])), d)) continue;   // (from its first cell)
                const run = [c];
                for (let q = byKey.get((c.x + Gn.DX[d]) + ',' + (c.y + Gn.DY[d])); straight(q, d); q = byKey.get((q.x + Gn.DX[d]) + ',' + (q.y + Gn.DY[d]))) run.push(q);
                if (run.length >= 2) runs.push({ cells: run, d: d });
            }
        }
        if (!runs.length) return;
        runs.sort((a, b) => b.cells.length - a.cells.length || hash01('r' + a.cells[0].x + ',' + a.cells[0].y) - hash01('r' + b.cells[0].x + ',' + b.cells[0].y));
        const n = Math.min(runs.length, A.density > 0.8 ? 2 : 1), T = A.THREE, D = GEO;
        const drones = [];
        for (let i = 0; i < n; i++) {
            const R = runs[i], d = R.d, dx = Gn.DX[d], dz = Gn.DY[d], side = hash01('ds' + i) < 0.5 ? -1 : 1;
            // (toward its wall from the corridor's middle, 0.82 m: a hand's breadth clear of the wall's ribs)
            const sx = -dz * side, sz = dx * side;
            const a = R.cells[0], b = R.cells[R.cells.length - 1];
            const y = A.pathY + Math.min(2.3, ((A.kit && A.kit.height) || 3.2) - 0.75);
            const p0 = { x: (a.x + 0.5) * A.CELL + sx * 0.82, z: (a.y + 0.5) * A.CELL + sz * 0.82 }, p1 = { x: (b.x + 0.5) * A.CELL + sx * 0.82, z: (b.y + 0.5) * A.CELL + sz * 0.82 };
            const lt = lightAt(p0.x, y, p0.z);
            const g = new T.Group(), shell = litMat('#e8edf2', lt), trim = litMat('#5d6b7a', lt), glass = new T.MeshBasicMaterial({ color: 0x7fd8ff }), led = new T.MeshBasicMaterial({ color: 0x6dff9a });
            part(g, D.disc, shell, 0.17, 0.07, 0.17, 0, 0, 0);
            part(g, D.disc, trim, 0.175, 0.02, 0.175, 0, -0.03, 0);
            part(g, D.sph, glass, 0.07, 0.04, 0.07, 0, 0.04, 0);
            const light = part(g, D.sph, led, 0.016, 0.016, 0.016, 0, 0.02, -0.16);
            // its brush on a short arm toward the wall, spinning
            part(g, D.box, trim, 0.025, 0.025, 0.2, 0, 0, 0.17);
            const brush = new T.Group(); brush.position.set(0, 0, 0.29); g.add(brush);
            part(brush, D.disc, litMat('#7a8fb0', lt), 0.08, 0.03, 0.08, 0, 0, 0).rotation.x = Math.PI / 2;
            for (let k = 0; k < 4; k++) { const br = part(brush, D.box, litMat('#c8d4e8', lt), 0.012, 0.15, 0.03, 0, 0, 0.02); br.rotation.z = k * Math.PI / 4; }
            bake(g, [light]); bake(brush);                // (its blinking light stays its own)
            g.position.set(p0.x, y, p0.z);
            g.rotation.y = Math.atan2(sx, sz);           // (facing its wall, the brush on it)
            g.userData.life = 'drone';
            A.root.add(g);
            drones.push({ g: g, brush: brush, light: light, p0: p0, p1: p1, y: y, k: hash01('dk' + i), dir: 1, len: Math.hypot(p1.x - p0.x, p1.z - p0.z), ph: i * 2.1 });
        }
        movers.push({
            tick: (dt, t) => {
                for (const Dr of drones) {
                    // along the wall and back, slowing to turn at each end of its stretch
                    const ease = 0.35 + 0.65 * Math.min(1, Math.min(Dr.k, 1 - Dr.k) * 6 + 0.05);
                    Dr.k += Dr.dir * (0.35 / Math.max(1, Dr.len)) * dt * ease;
                    if (Dr.k >= 1) { Dr.k = 1; Dr.dir = -1; } else if (Dr.k <= 0) { Dr.k = 0; Dr.dir = 1; }
                    Dr.g.position.set(Dr.p0.x + (Dr.p1.x - Dr.p0.x) * Dr.k, Dr.y + Math.sin(t * 1.7 + Dr.ph) * 0.03, Dr.p0.z + (Dr.p1.z - Dr.p0.z) * Dr.k);
                    Dr.g.rotation.z = Math.sin(t * 1.1 + Dr.ph) * 0.04;
                    Dr.brush.rotation.z = t * 9;
                    Dr.light.visible = Math.sin(t * 3 + Dr.ph) > -0.2;
                }
            }
        });
    }

    // -- birds over the jungle ---------------------------------------------------------------------------------------

    function buildBirds() {
        const T = A.THREE, C = skyCentre(), D = GEO;
        const m = new T.MeshBasicMaterial({ color: 0x2b2a2a, side: T.DoubleSide, fog: false });
        const flock = [];
        const n = Math.max(3, Math.round(5 * A.density));
        for (let i = 0; i < n; i++) {
            const g = new T.Group(), w = [];
            part(g, D.sph, m, 0.12, 0.1, 0.35, 0, 0, 0);
            for (const s of [-1, 1]) { const piv = new T.Group(); g.add(piv); const wing = new T.Mesh(D.birdWing, m); wing.scale.set(s * 2.2, 1, 2.2); piv.add(wing); w.push({ p: piv, s: s }); }
            g.visible = false;
            g.userData.life = 'bird';
            A.root.add(g);
            flock.push({ g: g, w: w, off: C3((i % 2 ? 1 : -1) * Math.ceil(i / 2) * 2.2, (i % 3) * 0.6, -Math.ceil(i / 2) * 2.6), ph: i * 0.9 });
        }
        const F = { t: 0, T: 0, wait: 3, a: C3(0, 0, 0), b: C3(0, 0, 0) }, p = C3(0, 0, 0), dir = C3(0, 0, 0), side = C3(0, 0, 0), up = C3(0, 1, 0);
        movers.push({
            tick: (dt, t, view) => {
                if (F.T <= 0) {
                    F.wait -= dt;
                    if (F.wait > 0) return;
                    // a flock crossing the sky high over the maze, from one side to the other
                    const an = Math.random() * Math.PI * 2, R = 70, h = 18 + Math.random() * 10, sk = (Math.random() - 0.5) * 30;
                    F.a.set(view.x + Math.cos(an) * R - Math.sin(an) * sk, C.y + h, view.z + Math.sin(an) * R + Math.cos(an) * sk);
                    F.b.set(view.x - Math.cos(an) * R - Math.sin(an) * sk, C.y + h + 4, view.z - Math.sin(an) * R + Math.cos(an) * sk);
                    F.T = F.a.distanceTo(F.b) / 7; F.t = 0;
                    for (const B of flock) B.g.visible = true;
                }
                F.t += dt;
                const k = Math.min(1, F.t / F.T);
                dir.subVectors(F.b, F.a).normalize();
                side.crossVectors(up, dir).normalize();
                for (const B of flock) {
                    p.lerpVectors(F.a, F.b, k).addScaledVector(side, B.off.x).addScaledVector(dir, B.off.z);
                    p.y += B.off.y + Math.sin(t * 0.8 + B.ph) * 0.4;
                    B.g.position.copy(p);
                    B.g.rotation.set(0, Math.atan2(dir.x, dir.z), 0);
                    for (const W of B.w) W.p.rotation.z = W.s * Math.sin(t * 6 + B.ph) * 0.55;
                }
                if (k >= 1) { F.T = 0; F.wait = 18 + Math.random() * 25; for (const B of flock) B.g.visible = false; }
            }
        });
    }

    // -- lanterns swinging in the ship's hold -----------------------------------------------------------------------

    /** The places whose hanging lanterns swing (the ship's hold rocks at anchor; a library's lanterns hang still). */
    const SWAY = { hold: true };
    let swayList = [];
    /**
     * js/render/kit.js drawLamp asks, for each hanging lantern, whether it swings here (world.js passes this on):
     * when it does, it is not built into the maze's batches; build() hangs it on its own pivot at its hook instead.
     */
    function swayLamp(lv, l, top, contrast, calm) {
        if (contrast || calm || !lv || !SWAY[lv.area]) return false;
        swayList.push({ x: l.x, y: l.y, z: l.z, top: top });
        return true;
    }
    /** Boxes [w, h, d, x, y, z] as one shape (a lantern's ironwork: drawn once for them all). */
    function boxesGeo(list) {
        const T = A.THREE, pos = [];
        for (const b of list) {
            const g = new T.BoxGeometry(b[0], b[1], b[2]).translate(b[3], b[4], b[5]).toNonIndexed(), p = g.attributes.position.array;
            for (let k = 0; k < p.length; k++) pos.push(p[k]);
            g.dispose();
        }
        const out = new T.BufferGeometry();
        out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        return out;
    }
    function buildLanterns() {
        const list = swayList;
        swayList = [];
        if (!list.length) return;
        const T = A.THREE, L = (A.look.kit && A.look.kit.light) || {}, n = list.length;
        // (all of them drawn at once, three shapes: the ironwork, the chain, the glass; lit as the first one's place is)
        const lt = lightAt(list[0].x, list[0].y + 0.3, list[0].z), iron = litMat('#2a2622', lt);
        const bodyGeo = boxesGeo([[0.34, 0.07, 0.34, 0, 0.235, 0], [0.3, 0.04, 0.3, 0, -0.22, 0]].concat([[-1, -1], [-1, 1], [1, -1], [1, 1]].map(q => [0.025, 0.4, 0.025, q[0] * 0.115, 0, q[1] * 0.115])));
        const body = new T.InstancedMesh(bodyGeo, iron, n), chain = new T.InstancedMesh(new T.BoxGeometry(0.04, 1, 0.04), iron, n);
        const glass = new T.InstancedMesh(new T.BoxGeometry(0.21, 0.4, 0.21), new T.MeshBasicMaterial({ color: L.glow || '#ffc560' }), n);
        for (const m of [body, chain, glass]) { m.frustumCulled = false; m.userData.life = 'lantern'; A.root.add(m); }
        const swing = list.map(l => ({ hook: C3(l.x, l.top, l.z), dy: l.y - l.top, chain: Math.max(0.01, l.top - (l.y + 0.25)),
            glow: A.halo ? (A.halo(l.x, l.y, l.z, 1.5 * 0.7, L.halo || '#ffb860', false) || []) : [] }));
        const q = new T.Quaternion(), e = new T.Euler(), M = new T.Matrix4(), local = new T.Matrix4(), v = C3(0, 0, 0), one = C3(1, 1, 1), sc = C3(1, 1, 1);
        const place = (t) => {
            // the ship's slow roll at anchor: every lantern swings together, a few degrees across the ship and a little
            // along it, from its hook
            e.set(Math.sin(t * 2 * Math.PI / 6.1 + 1.1) * 0.035, 0, Math.sin(t * 2 * Math.PI / 4.6) * 0.07);
            q.setFromEuler(e);
            swing.forEach((S, i) => {
                M.compose(S.hook, q, one);
                body.setMatrixAt(i, local.makeTranslation(0, S.dy, 0).premultiply(M));
                glass.setMatrixAt(i, local.makeTranslation(0, S.dy, 0).premultiply(M));
                sc.set(1, S.chain, 1);
                chain.setMatrixAt(i, local.compose(v.set(0, S.dy + 0.25 + S.chain / 2, 0), new T.Quaternion(), sc).premultiply(M));
                v.set(0, S.dy, 0).applyMatrix4(M);
                for (const b of S.glow) { b.mesh.position.set(v.x, v.y, v.z); b.x = v.x; b.y = v.y; b.z = v.z; }
            });
            body.instanceMatrix.needsUpdate = glass.instanceMatrix.needsUpdate = chain.instanceMatrix.needsUpdate = true;
        };
        place(0);
        movers.push({ tick: (dt, t) => place(t) });
    }

    /**
     * Adds the maze's light and life (world.js, once the maze is built). api: { THREE, root, scene, camera, level, theme,
     * look, kit, grade, contrast, calm, density, quality, pathY, CELL, EYE, dot(), tex(), art(), halo(), skyCentre }.
     */
    function build(api) {
        movers.length = 0;
        A = api;
        if (!api || api.contrast || !api.THREE || !api.root) { A = null; swayList = []; return null; }
        const G = api.grade, outdoor = !!(api.look && api.look.outdoor);
        const made = { stars: 0, veil: 0, moon: false, clouds: 0, weather: null };
        if (outdoor && G && G.veil > 0.02) { buildNight(G.veil, G.moon); made.veil = G.veil; made.moon = G.moon; }
        if (outdoor && G && G.stars > 0.02) { buildStars(Math.min(1, G.stars)); made.stars = G.stars; }
        if (outdoor && G && G.clouds > 0) { buildClouds(G.clouds); made.clouds = G.clouds; }
        const wx = G && G.weather;
        if (wx === 'rain' && outdoor) { buildVeil('rain', 1, 345); buildRain(); made.weather = 'rain'; }
        else if (wx === 'snow' && outdoor) { if (!G.clearSnow) buildVeil('snow', 1, 345); buildSnow(); made.weather = 'snow'; }
        else if (wx === 'meteors' && outdoor) { buildMeteors(); made.weather = 'meteors'; }
        // the creatures and the swinging lanterns (none in Calm: nothing is left frozen in their place)
        GEO = shapes();
        buildLanterns();
        made.creatures = [];
        if (!api.calm) {
            const area = api.level.area;
            const ring = () => texPixels(64, 64, (x, y) => { const r = Math.hypot(x - 31.5, y - 31.5) / 32, a = Math.max(0, 1 - Math.abs(r - 0.8) / 0.12); return [255, 255, 255, Math.round(255 * a)]; });
            if (area === 'docks') { buildGulls(); buildFish(ring()); made.creatures.push('gulls', 'fish'); }
            if (area === 'caves') { buildBats(); made.creatures.push('bats'); }
            if (area === 'station') { buildDrone(); made.creatures.push('drone'); }
            if (area === 'jungle') { buildBirds(); made.creatures.push('birds'); }
        }
        return made;
    }

    /** Moves them on by dt seconds (t: the world's clock; view: { x, y, z } where the camera is). */
    function tick(dt, t, view) {
        if (!A || !movers.length) return;
        for (const m of movers) m.tick(dt, t, view);
    }

    // --- the moving main menu -----------------------------------------------------------------------------------

    /**
     * A moving main menu: the menus over a slow drift through one of the 15
     * places, a maze of its own (never one you play), at eye level and round its corners, wandering on for as long as
     * the menu is up. Motion: Calm, Simple High Contrast and Low graphics keep the still title picture. The menus
     * themselves are untouched (they open and scan as before). main.js calls menuFrame(dt, screen) on each drawn frame
     * while no maze is open; the maze is only built once a menu has been up for a moment with no press (its build, a
     * tenth to a quarter of a second, falls in a pause, not as a press comes). The title picture then dissolves into
     * the drift, never cut away (a cut from the picture into the walk-through is jarring): sooner (0.4 s, not 0.9 s),
     * and over DISSOLVE seconds (css .nmm-dissolve), the soft dark edge coming back over the view after it.
     */
    const MENU_SCREENS = ['menu', 'adventures', 'themes', 'journey', 'pick', 'settings', 'help', 'confirm'];
    const drift = { on: false, wait: 0, kit: null, walker: null, failed: false, fade: -1 };
    const WAIT = 0.4, DISSOLVE = 1.5;         // (seconds: a pause with no press before it is built; the picture dissolving)
    if (typeof window !== 'undefined' && window.addEventListener) {
        for (const ev of ['keydown', 'pointerdown', 'mousedown', 'touchstart']) window.addEventListener(ev, () => { drift.wait = 0; }, { capture: true, passive: true });
    }
    function menuWanted(scr) {
        const W = NMM.World, S = NMM.Settings;
        if (drift.failed || MENU_SCREENS.indexOf(scr) < 0 || !W || !W.scene || !W.scene() || !W.kit) return false;
        if (NMM.Game && NMM.Game.level && NMM.Game.level()) return false;
        if (S && ((S.contrast && S.contrast()) || (S.calm && S.calm()))) return false;
        let q = 'high';
        try { const g = W.quality && W.quality(); q = g ? g.get().quality : 'high'; } catch (e) { /* the default */ }
        return q !== 'low';
    }
    const backdrop = () => (typeof document !== 'undefined' && document.querySelector ? document.querySelector('.nmm-backdrop') : null);
    /** The title picture behind the menus, or (live) the 3D view through it, under its soft dark edge. Going live, the
     *  picture first fades away over the drift (nmm-dissolve, as menuFrame counts DISSOLVE seconds), then it is gone
     *  (nmm-live) and the soft edge fades back in. */
    function showDrift(on) {
        drift.on = on;
        const bd = backdrop();
        if (!bd || !bd.classList) return;
        if (!on) { drift.fade = -1; bd.classList.remove('nmm-dissolve'); bd.classList.remove('nmm-live'); return; }
        if (bd.classList.contains('nmm-live')) return;
        drift.fade = 0;
        bd.classList.add('nmm-dissolve');
    }
    /** The dissolve, dt seconds on: once the picture has faded away, it is gone. */
    function dissolveOn(dt) {
        if (drift.fade < 0) return;
        drift.fade += dt;
        if (drift.fade < DISSOLVE) return;
        drift.fade = -1;
        const bd = backdrop();
        if (bd && bd.classList) { bd.classList.add('nmm-live'); bd.classList.remove('nmm-dissolve'); }
    }
    /** A place to drift through (any of the 15), its maze laid out as its place's mazes are. */
    function buildDrift() {
        const places = [];
        for (const th of Object.values(NMM.Themes || {})) for (const id of Object.keys(th.areas || {})) if (th.areas[id].look && th.areas[id].look.kit) places.push([th, id]);
        if (!places.length || !NMM.Generator || !NMM.Decorator || !NMM.Walker) return false;
        const pick = places[Math.floor(Math.random() * places.length)], th = pick[0], area = th.areas[pick[1]];
        const maze = NMM.Generator.generate({ seed: 'nmm-menu-drift', difficulty: 'easy', style: area.layout, open: NMM.Generator.openOf ? NMM.Generator.openOf(area) : undefined });
        const lv = NMM.Decorator.decorate(maze, th, { area: pick[1] });
        NMM.World.build(lv, th, { contrast: false, calm: false, weather: null });
        drift.kit = NMM.World.kit();
        drift.walker = NMM.Walker.create(lv, { speed: 0.2 });
        drift.walker.resume();
        return !!drift.kit;
    }
    /** On round the maze: on along each corridor, a way taken at random at each fork (back only at a dead end). */
    function stepDrift(dt) {
        const w = drift.walker;
        if (w.state === 'junction' || w.state === 'deadend' || w.state === 'wayout') {
            const opts = w.options(), on = opts.filter(o => o.turn !== 'back'), pick = (on.length ? on : opts)[Math.floor(Math.random() * (on.length || opts.length))];
            if (pick) w.choose(pick.turn);
        }
        w.update(dt);
        NMM.World.setPose(w.pos, w.yaw, false, dt, 0, 0);
    }
    /** Every drawn frame on a menu (main.js). */
    function menuFrame(dt, scr) {
        if (!menuWanted(scr)) { if (drift.on) showDrift(false); drift.wait = 0; return false; }
        if (!drift.kit || NMM.World.kit() !== drift.kit) {
            if (drift.on) showDrift(false);
            drift.wait += dt;
            if (drift.wait < WAIT) return false;
            drift.wait = 0;
            try { if (!buildDrift()) { drift.failed = true; return false; } } catch (e) { drift.kit = null; drift.failed = true; console.warn('[NMM] menu drift', e); return false; }
        }
        stepDrift(dt);
        NMM.World.update(dt);
        NMM.World.render();
        if (!drift.on) showDrift(true);
        else dissolveOn(dt);
        return true;
    }

    return { build: build, tick: tick, grade: grade, timeOf: timeOf, weatherOf: weatherOf, dayAt: dayAt, PLACES: PLACES, menuFrame: menuFrame, swayLamp: swayLamp };
})();
