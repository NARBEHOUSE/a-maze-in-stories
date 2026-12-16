/**
 * NARBE A Maze In Stories - the first-person 3D world (three.js r155).
 *
 * OUTDOORS: open paths, not walled corridors (the maze is about which way to go, not walls).
 * INDOORS (the ship's hold, sea caves, treasure cave, space station, library, portrait hall, dungeon): passages
 * walled to a low ceiling with the place's own two wall paintings, one painting per 4 m bay between posts (so the
 * hold feels like the inside of a ship, not wide open ground). There,
 * landmarks stand in the fork's front corner, travel scenes in alcoves off the passage, the exit against the
 * passage's end wall, and nothing is scattered between passages (it is solid).
 * Outdoors, each place is a world you walk through:
 *   - the ground is the place's own floor (water under the docks and sea caves, jungle floor, moon dust, a
 *     marble hall...); the paths lie on it, and over water they are raised piers with timber sides;
 *   - paths have LOW edges you can see over, in the place's style: rope rails, low hedges, low stone or rock
 *     walls, striped barriers, low bookshelves, brass posts with velvet ropes. A fork is a gap in the edge;
 *   - scenery (assets/art/<theme>/prop-*) stands along the paths and between them, so you choose a way
 *     toward things you can see; on water only things that belong in water stand in it;
 *   - outdoors a painted sky dome (nothing flying in it); indoors a high painted ceiling over a hall;
 *   - landmarks stand just outside each fork's corner; travel scenes stand beside the path; dead-end
 *     characters stand at the path's end; the exit at the end of the way. All are painted cut-outs that turn
 *     to face you, with a soft shadow; anything that moves (water, steam, fire, sparks) moves as particles;
 *   - at a fork the highlighted way lights up as a glowing strip on the path with an arrow; the view's look round
 *     (js/game/look.js) arrives in setPose; Guided's arrows (setTrail) lead to the next thing to do, one set at a time.
 * The camera bobs gently while walking and glances at travel scenes as you pass (Motion: Calm stills both).
 * Missing art falls back to plain colours and name tags, so the game always runs.
 *
 * Graphics quality (hub NarbeGraphics): pixel ratio, antialiasing, texture sharpness at a slant and particle/scenery
 * counts only.
 * Haze is by real distance (fogByDistance), so a far hall is as hazy at the side of the view as straight ahead.
 */

window.NMM = window.NMM || {};

NMM.World = (function () {
    'use strict';

    const GAME_ID = 'memorymaze';
    const CELL = 4, EYE = 1.62;
    // The view (wide enough to see more of the characters in their little coves): FOV degrees top to bottom (was 70; about 112 across on a 16:9 screen), and taller on
    // narrow screens (an upright phone) so it always sees at least FOV_ACROSS degrees across, up to FOV_MAX.
    const FOV = 80, FOV_ACROSS = 95, FOV_MAX = 100;
    // Walking past a travel scene the view turns toward its alcove: GLANCE_GAIN of the way round to it, at most
    // GLANCE_MAX radians (were 0.55 and 0.42, which left the scene at the screen's edge, hard to see as you walked by).
    const GLANCE_GAIN = 0.75, GLANCE_MAX = 0.85, GLANCE_RATE = 2.5;
    const FLOOR_TILE = 2, GROUND_TILE = 2.6, WALL_TILE = 2.6, CEIL_TILE = 4;
    const G = () => NMM.Generator;

    let THREE = null, renderer = null, scene = null, camera = null, host = null, quality = null;
    let root = null, glowStrip = null, arrow = null, hemi = null, sun = null;
    let level = null, theme = null, area = null, contrast = false, calm = false;
    let particles = null, pathY = 0.03, kitInfo = null;
    let time = 0;
    // (the place's tint and the time of day now: js/render/life.js grade; null in high contrast)
    let gradeNow = null;
    const billboards = [];          // { mesh, x, z, face (yaw | null), range, bob, hop, flicker }
    const pulses = [];              // materials that breathe
    const water = [];               // textures that drift
    const emitters = [];            // particle effects at objects
    const lmMoving = [];            // landmarks that move ({ tick(t, dt, calm) }: lmMotion, and kit.js spots.lmParts)
    const texCache = new Map();
    let glance = 0, bob = 0, lastPos = null, stride = null;
    let lean = 0, lastYaw = null;                 // the lean into a turn (setPose)
    const LEAN_GAIN = 0.018, LEAN_MAX = 0.03;     // radians of lean per radian a second of turn; at most about 1.7 degrees

    /** Trim colour per area (rails, posts, pier sides). */
    const TRIM = {
        docks: '#6b4a2e', hold: '#5a3a22', jungle: '#4a3a22', caves: '#2a3440', treasure: '#4a3418',
        launch: '#d8d8dc', station: '#c8d0dc', asteroids: '#4a4450', ruins: '#5a4a6a', home: '#f2efe6',
        courtyard: '#6a6a74', library: '#4a2e1a', portrait: '#c8a040', dungeon: '#4a4a46', tower: '#8a8a94'
    };
    const FLOORS = { wood: '#b98a52', stone: '#8d9096', crunchy: '#e6d6b8', soft: '#e8cf8f', water: '#4ea3c9', metal: '#9aa4b2' };
    /** Places whose exit is a doorway, which stands in a tall wall of the place. */
    const EXIT_WALL = ['courtyard', 'library', 'portrait', 'dungeon', 'tower', 'station', 'hold'];
    /** Things that belong standing in water (everything else on a water ground stands on a little deck). */
    const IN_WATER = ['sight-boats', 'sight-rowboat', 'lm-ropes', 'lm-seal', 'lm-waves', 'lm-wind', 'sight-starfish', 'sight-crystals', 'sight-glowworms', 'prop-searock', 'prop-stalagmite', 'prop-crystalrock'];

    // --- setup --------------------------------------------------------------------------------------

    async function init(hostEl) {
        THREE = window.THREE;
        host = hostEl;
        if (!THREE) throw new Error('three.js did not load');
        fogByDistance(THREE);
        try {
            if (window.NarbeGraphics) { quality = window.NarbeGraphics.openGame(GAME_ID); await quality.ready; }
        } catch (e) { console.warn('[NMM] graphics settings unavailable', e); quality = null; }
        const opts = { antialias: true, alpha: false, powerPreference: 'high-performance' };
        renderer = new THREE.WebGLRenderer(quality ? quality.rendererOptions(opts) : opts);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.domElement.className = 'nmm-gl';
        renderer.domElement.setAttribute('aria-hidden', 'true');
        host.appendChild(renderer.domElement);

        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 900);
        hemi = new THREE.HemisphereLight(0xffffff, 0x554433, 1.5);
        sun = new THREE.DirectionalLight(0xffffff, 1.6);
        sun.position.set(30, 60, 20);
        scene.add(hemi, sun, sun.target);

        if (quality) quality.subscribe(resize);
        if (window.ResizeObserver) new ResizeObserver(resize).observe(host);
        window.addEventListener('resize', resize);
        resize();
    }

    /**
     * Haze by how far away a thing really is, worked out for every pixel. three.js fogs by depth straight ahead
     * (vFogDepth = -mvPosition.z), so with this game's wide view a far hall at the side of the screen got far less haze
     * than the same hall straight ahead: as the camera turned, far halls lit up, and looking straight down a hall they
     * went dark. The distance is taken per pixel from the position in
     * view, never at a piece's corners and blended across it: that is far too big in the middle of a big piece, and the
     * land round the maze (one big piece of ground) was all haze while the trees and rocks standing on it were clear
     * (the ground must be seen too).
     * tools/node-render.cjs fogs the same way. Runs before anything is drawn.
     */
    function fogByDistance(T) {
        const C = T.ShaderChunk;
        if (!C) return;
        // (scaled down and back up: a far distance squared would overflow a phone's medium-precision floats)
        const parts = [
            ['fog_pars_vertex', 'varying float vFogDepth;', 'varying vec3 vFogPos;'],
            ['fog_vertex', 'vFogDepth = - mvPosition.z;', 'vFogPos = mvPosition.xyz;'],
            ['fog_pars_fragment', 'varying float vFogDepth;', 'varying vec3 vFogPos;'],
            ['fog_fragment', '#ifdef USE_FOG', '#ifdef USE_FOG\n\tfloat vFogDepth = 100.0 * length( vFogPos * 0.01 );']
        ];
        // (all four or none: a shader whose parts disagree would not compile; another three.js: at least by distance at
        // the corners)
        if (parts.every(([k, from]) => typeof C[k] === 'string' && C[k].indexOf(from) >= 0)) {
            for (const [k, from, to] of parts) C[k] = C[k].replace(from, to);
        } else if (typeof C.fog_vertex === 'string' && C.fog_vertex.indexOf('- mvPosition.z') >= 0) {
            C.fog_vertex = C.fog_vertex.replace('- mvPosition.z', 'length( mvPosition.xyz )');
        }
    }

    function qualityLevel() { try { return quality ? quality.get().quality : 'high'; } catch (e) { return 'high'; } }
    const density = () => { const q = qualityLevel(); return q === 'low' ? 0.45 : q === 'standard' ? 0.75 : 1; };

    function resize() {
        if (!renderer || !host) return;
        const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
        const base = Math.min(window.devicePixelRatio || 1, 2);
        renderer.setPixelRatio(quality ? quality.pixelRatio(base, w, h) : base);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.fov = fovFor(camera.aspect);
        camera.updateProjectionMatrix();
    }
    /** The view's height in degrees for a screen shape: FOV, or taller where FOV would see under FOV_ACROSS across. */
    function fovFor(aspect) {
        const tall = 2 * Math.atan(Math.tan(FOV_ACROSS * Math.PI / 360) / aspect) * 180 / Math.PI;
        return Math.min(FOV_MAX, Math.max(FOV, tall));
    }

    // --- assets ---------------------------------------------------------------------------------------

    const index = () => NMM.ArtIndex || { art: {}, tex: [] };
    function hasTex(id) { return index().tex.indexOf(id) >= 0; }
    function artSize(id) { return index().art[id] || null; }
    function loadTex(path, repeat) {
        const key = path + (repeat ? '|r' : '');
        if (texCache.has(key)) return texCache.get(key);
        const t = new THREE.TextureLoader().load(path);
        t.colorSpace = THREE.SRGBColorSpace;
        if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
        t.anisotropy = anisotropy();
        texCache.set(key, t);
        return t;
    }
    /** Texture sharpness at a slant (floors and walls down a long hall): the most the device allows, up to 16; 4 on
     *  Low graphics. Was always 4. */
    function anisotropy() {
        let most = 4;
        try { most = renderer.capabilities.getMaxAnisotropy() || 4; } catch (e) { most = 4; }
        return Math.max(1, Math.min(qualityLevel() === 'low' ? 4 : 16, most));
    }
    const tex = id => (hasTex(id) ? loadTex('assets/tex/' + id + '.jpg', true) : null);
    const art = id => (artSize(id) ? loadTex('assets/art/' + id + '.' + ((NMM.ArtIndex && NMM.ArtIndex.ext) || 'png'), false) : null);

    let dotTex = null;
    function dot() {
        if (dotTex) return dotTex;
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const g = c.getContext('2d');
        const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        grd.addColorStop(0, 'rgba(255,255,255,1)');
        grd.addColorStop(0.45, 'rgba(255,255,255,0.55)');
        grd.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grd;
        g.fillRect(0, 0, 64, 64);
        dotTex = new THREE.CanvasTexture(c);
        return dotTex;
    }

    function label(text, color) {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 128;
        const g = c.getContext('2d');
        g.fillStyle = 'rgba(20,14,8,0.82)';
        g.fillRect(6, 6, 500, 116);
        g.lineWidth = 8; g.strokeStyle = color; g.strokeRect(6, 6, 500, 116);
        g.fillStyle = '#ffffff';
        g.font = 'bold 52px "Baloo 2", "Segoe UI", sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(text, 256, 68, 470);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        return new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    }

    // --- geometry batches -------------------------------------------------------------------------------

    function Batch() { this.p = []; this.n = []; this.u = []; this.i = []; }
    Batch.prototype.quad = function (a, b, c, d, n, ua, ub, uc, ud) {
        const k = this.p.length / 3;
        [a, b, c, d].forEach(v => this.p.push(v[0], v[1], v[2]));
        for (let q = 0; q < 4; q++) this.n.push(n[0], n[1], n[2]);
        [ua, ub, uc, ud].forEach(t => this.u.push(t[0], t[1]));
        this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    /** An axis-aligned box from (x0,y0,z0) to (x1,y1,z1); faces textured by world position (u per `tile` m). */
    Batch.prototype.box = function (x0, y0, z0, x1, y1, z1, tile, vScale) {
        const T = tile || 2.6, V = vScale || T;
        // sides
        this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [x0 / T, y0 / V], [x1 / T, y0 / V], [x1 / T, y1 / V], [x0 / T, y1 / V]);
        this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [x1 / T, y0 / V], [x0 / T, y0 / V], [x0 / T, y1 / V], [x1 / T, y1 / V]);
        this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [z1 / T, y0 / V], [z0 / T, y0 / V], [z0 / T, y1 / V], [z1 / T, y1 / V]);
        this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [z0 / T, y0 / V], [z1 / T, y0 / V], [z1 / T, y1 / V], [z0 / T, y1 / V]);
        // top
        this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [x0 / T, z1 / T], [x1 / T, z1 / T], [x1 / T, z0 / T], [x0 / T, z0 / T]);
    };
    Batch.prototype.mesh = function (mat) {
        if (!this.i.length) return null;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
        g.setIndex(this.i);
        g.computeBoundingSphere();
        return new THREE.Mesh(g, mat);
    };

    function disposeTree(obj) {
        obj.traverse(o => {
            if (o.geometry) o.geometry.dispose();
            // (a texture made for this one thing alone goes with it: a high-contrast glow, glowTex)
            if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map && m.map.userData && m.map.userData.own) m.map.dispose(); m.dispose(); });
        });
    }

    // A small seeded random for scenery placement (the same level always looks the same).
    function srand(seed) { let a = (NMM.Util.hash('nmm-scenery', seed) >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

    // --- building a level ------------------------------------------------------------------------------

    function build(lv, th, opts) {
        opts = opts || {};
        level = lv; theme = th; area = th.areas[lv.area];
        contrast = !!opts.contrast;
        calm = !!opts.calm;
        // (a footstep at each stride of the walk, setPose: the floor's single steps, not its loop)
        if (NMM.Audio && NMM.Audio.singleSteps) NMM.Audio.singleSteps(true);
        resetHooks();                             // (main.js dresses the new maze again: bars, bubbles, finds, keeper)
        journey = null;                           // (a walk out of the maze before ends with it)
        if (!scene) return;                       // no WebGL: the game still plays by sound and map
        if (root) { scene.remove(root); disposeTree(root); }
        billboards.length = 0; pulses.length = 0; water.length = 0; emitters.length = 0; lmMoving.length = 0;
        particles = null;
        root = new THREE.Group();
        scene.add(root);
        kitInfo = null;
        gradeNow = null;

        const look = area.look, tid = th.id, rnd = srand(lv.seed + '|' + lv.area);
        // A place with a maze kit is built as a real maze (js/render/kit.js); the others keep the first look for now.
        if (look.kit && NMM.Kit) { buildKit(lv, th, opts, rnd); return; }
        const groundSid = look.floor && th.surfaces[look.floor] ? look.floor : lv.segments[0].surface;
        const onWater = th.surfaces[groundSid].group === 'water';
        pathY = onWater ? 0.35 : 0.04;
        const border = look.border || { style: 'hedge', wall: 'a' };
        const interior = !look.outdoor;
        const ceilH = look.ceilingHeight || 4.4;

        // Light, fog, background.
        const fogC = new THREE.Color(contrast ? '#000000' : look.fog);
        scene.background = fogC.clone();
        scene.fog = contrast ? new THREE.Fog(fogC, CELL * 4, CELL * 16) : new THREE.Fog(fogC, look.outdoor ? CELL * 4 : CELL * 3, look.outdoor ? CELL * 18 : CELL * 11);
        hemi.color.set(contrast ? '#ffffff' : look.sky);
        hemi.color.lerp(new THREE.Color('#ffffff'), 0.55);
        hemi.groundColor.set(contrast ? '#ffffff' : look.ground);
        hemi.groundColor.lerp(new THREE.Color('#ffffff'), look.outdoor ? 0.15 : 0.3);
        hemi.intensity = contrast ? 2.6 : (look.outdoor ? 1.55 : 1.45);
        sun.color.set(look.sun);
        sun.intensity = contrast ? 0.6 : (look.outdoor ? 1.5 : 0.9);
        sun.position.set(lv.width * CELL * 0.5 - 40, 70, lv.height * CELL * 0.5 - 25);
        sun.target.position.set(lv.width * CELL * 0.5, 0, lv.height * CELL * 0.5);

        const cellAt = G().index(lv);
        const surfaces = NMM.Decorator.surfaceMap(lv);
        const W = lv.width * CELL, H = lv.height * CELL, MARGIN = CELL * 16;

        // The ground: the place's own floor, far past the maze.
        {
            const gt = contrast ? null : tex(tid + '/floor-' + groundSid);
            const gm = new THREE.MeshLambertMaterial(gt ? { map: gt } : { color: contrast ? '#101010' : (FLOORS[th.surfaces[groundSid].group] || '#7a6a5a') });
            if (gt && onWater) water.push(gt);
            const gb = new Batch();
            const x0 = -MARGIN, x1 = W + MARGIN, z0 = -MARGIN, z1 = H + MARGIN;
            gb.quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [0, 1, 0], [x0 / GROUND_TILE, -z1 / GROUND_TILE], [x1 / GROUND_TILE, -z1 / GROUND_TILE], [x1 / GROUND_TILE, -z0 / GROUND_TILE], [x0 / GROUND_TILE, -z0 / GROUND_TILE]);
            const m = gb.mesh(gm);
            if (contrast) m.material.color.set('#0a0a0a');
            root.add(m);
        }

        // Paths: each cell's floor, raised a little (over water: a pier with timber sides).
        const floorMats = {}, floorBatches = {};
        function floorMat(sid) {
            if (floorMats[sid]) return floorMats[sid];
            const t = contrast ? null : tex(tid + '/floor-' + sid);
            const s = th.surfaces[sid] || {};
            const m = new THREE.MeshLambertMaterial(t ? { map: t } : { color: contrast ? '#3a3a3a' : (FLOORS[s.group] || '#999999') });
            if (t && s.group === 'water') water.push(t);
            floorBatches[sid] = new Batch();
            return (floorMats[sid] = m);
        }
        const trimMat = new THREE.MeshLambertMaterial({ color: contrast ? '#ffffff' : (TRIM[lv.area] || '#5a3d26') });
        const sideBatch = new Batch();
        const edges = [];                         // path edges with no opening: [cell, dir]
        const exBefore = lv.route[lv.route.length - 2];
        const exitDir = [0, 1, 2, 3].find(k => exBefore.x + G().DX[k] === lv.exit.x && exBefore.y + G().DY[k] === lv.exit.y);
        // Indoors a travel scene's niche is an alcove off the passage: its own floor, walled on its other three sides.
        const niches = new Map();
        if (interior) for (const s of lv.sights || []) niches.set(G().key(s.x, s.y), s);
        const floorQuad = (cx, cy, sid) => {
            const x0 = cx * CELL, x1 = x0 + CELL, z0 = cy * CELL, z1 = z0 + CELL;
            floorMat(sid);
            floorBatches[sid].quad([x0, pathY, z1], [x1, pathY, z1], [x1, pathY, z0], [x0, pathY, z0], [0, 1, 0],
                [x0 / FLOOR_TILE, -z1 / FLOOR_TILE], [x1 / FLOOR_TILE, -z1 / FLOOR_TILE], [x1 / FLOOR_TILE, -z0 / FLOOR_TILE], [x0 / FLOOR_TILE, -z0 / FLOOR_TILE]);
        };
        for (const c of lv.cells) {
            const k = G().key(c.x, c.y);
            floorQuad(c.x, c.y, surfaces.get(k) || lv.segments[0].surface);
            for (let d = 0; d < 4; d++) {
                if (c.open[d]) continue;
                if (niches.has(G().key(c.x + G().DX[d], c.y + G().DY[d]))) continue;   // indoors: the alcove's mouth
                // Outdoors the way's end is open to the exit; indoors the exit stands against the passage's end wall.
                if (interior || c.kind !== 'exit' || d !== exitDir) edges.push([c, d]);
                if (pathY > 0.1 && !interior) {    // pier side down to the water
                    const e = edgeLine(c, d);
                    sideBatch.quad([e.ax, -0.4, e.az], [e.bx, -0.4, e.bz], [e.bx, pathY, e.bz], [e.ax, pathY, e.az], e.out, [0, 0], [1, 0], [1, 1], [0, 1]);
                }
            }
        }
        for (const s of niches.values()) {
            floorQuad(s.x, s.y, surfaces.get(G().key(s.hx, s.hy)) || lv.segments[0].surface);
            const toHost = (s.dir + 2) % 4;
            for (let d = 0; d < 4; d++) if (d !== toHost) edges.push([{ x: s.x, y: s.y }, d]);
        }
        for (const sid of Object.keys(floorBatches)) { const m = floorBatches[sid].mesh(floorMats[sid]); if (m) root.add(m); }
        if (pathY > 0.1 && !interior) { const m = sideBatch.mesh(trimMat); if (m) root.add(m); }

        if (interior) buildWalls(edges, lv.area, tid, ceilH);
        else buildEdges(edges, border, trimMat, lv.area, tid);

        // Indoors: the painted ceiling, low over the passages (the tops of the walls meet it).
        if (interior) {
            const ch = ceilH;
            const t = contrast ? null : tex(tid + '/ceil-' + lv.area);
            const cb = new Batch(), x0 = -MARGIN, x1 = W + MARGIN, z0 = -MARGIN, z1 = H + MARGIN;
            cb.quad([x0, ch, z0], [x1, ch, z0], [x1, ch, z1], [x0, ch, z1], [0, -1, 0], [x0 / CEIL_TILE, z0 / CEIL_TILE], [x1 / CEIL_TILE, z0 / CEIL_TILE], [x1 / CEIL_TILE, z1 / CEIL_TILE], [x0 / CEIL_TILE, z1 / CEIL_TILE]);
            root.add(cb.mesh(new THREE.MeshBasicMaterial(t ? { map: t, color: 0x8a847c } : { color: contrast ? '#000000' : look.ground })));
        }

        // Outdoors: the sky dome (the panorama wraps round; above it the sky's top colour carries on).
        if (look.outdoor && !contrast) skyDome(lv, tid);

        // Everything stands at its real height (data/sizes.js); big things stand further back so they never
        // overlap the path (no tiny boats: every picture to scale).
        const size = id => (NMM.Sizes ? NMM.Sizes.of(tid, id) : 1.8);
        const widthOf = (id, h) => { const s = artSize(tid + '/' + id); return s ? h * s[0] / s[1] : h; };
        // Indoors everything stands under the ceiling and inside the passage (real sizes, but no taller than the room).
        const fit = (id, h, maxW) => { let k = Math.min(1, (ceilH - 0.3) / h); const w = widthOf(id, h * k); if (w > maxW) k *= maxW / w; return h * k; };

        // Landmarks: outdoors just outside each fork's front corner, beside the way (never in it); indoors in the
        // fork's front corner, against the wall or the post between two doorways, clear of the walker's line.
        const placed = [];   // spots taken by landmarks / scenes / characters (scenery keeps clear of them)
        for (const j of lv.junctions) {
            if (!j.landmark) continue;
            // (`art`: a landmark shown with another picture, as the jingle with the heap of gold; its size is its own)
            const lm = th.landmarks[j.landmark], key = lm.art || 'lm-' + j.landmark, id = tid + '/' + key;
            let p, h = size('lm-' + j.landmark), y;
            if (interior) {
                h = fit(key, h, 1.9);
                const off = Math.max(0.9, 2 - 0.4 - widthOf(key, h) / 2) / CELL;
                const hd = j.heading, side = j.corner === 'left' ? (hd + 3) % 4 : (hd + 1) % 4;
                p = { x: j.x + 0.5 + G().DX[hd] * 0.3 + G().DX[side] * off, y: j.y + 0.5 + G().DY[hd] * 0.3 + G().DY[side] * off };
                y = pathY;
            } else {
                const base = landmarkOutside(j), w = widthOf(key, h);
                const push = Math.min(1.6, Math.max(0, w / 2 - 1.3)) / CELL * 0.7;   // along the diagonal, out from the corner
                p = { x: base.x + Math.sign(base.x - (j.x + 0.5)) * push, y: base.y + Math.sign(base.y - (j.y + 0.5)) * push };
                y = groundFor(id, onWater, p, j.surfaceIn, floorMat, w);
            }
            const b = cutout(id, p.x * CELL, p.y * CELL, h, { name: lm.name, color: '#ffd84a', bob: 0.018, max: interior ? 1.9 : 7, y: y });
            if (b && lm.fx) fx(lm.fx, p.x * CELL, p.y * CELL, y, b.h);
            placed.push(p);
        }
        // Dead-end characters and the treasure, at the path's end.
        for (const j of lv.junctions) {
            for (const e of j.exits) {
                if (e.kind === 'route') continue;
                const end = e.cells[e.cells.length - 1];
                const x = (end.x + 0.5 + G().DX[e.dir] * 0.2) * CELL, z = (end.y + 0.5 + G().DY[e.dir] * 0.2) * CELL;
                if (e.kind === 'deadend') {
                    const b = cutout(tid + '/gag-' + e.gag, x, z, size('gag-' + e.gag), { name: (th.gags[e.gag].name || '').replace(/^an? |^the /i, ''), color: '#ff9a6a', bob: 0.035, max: 3, y: pathY });
                    if (b) b.gag = e;
                } else {
                    cutout(tid + '/chest', x, z, size('chest'), { name: 'Treasure!', color: '#ffd84a', max: 2, y: pathY });
                    sparkle(x, z);
                }
            }
        }
        // Travel scenes: beside the path, over its low edge; wide ones (a boat, a stable) stand further back.
        for (const s of lv.sights || []) {
            const key = 'sight-' + s.id, id = tid + '/' + key, sg = th.sights[s.id];
            let h = size(key), p, y;
            if (interior) {
                // In its alcove, a little toward the back wall.
                h = fit(key, h, 3.2);
                p = { x: s.x + 0.5 + G().DX[s.dir] * 0.08, y: s.y + 0.5 + G().DY[s.dir] * 0.08 };
                y = pathY;
            } else {
                const w = widthOf(key, h), back = Math.min(2.4, Math.max(0, w / 2 - 1.5)) / CELL;
                p = { x: s.x + 0.5 + G().DX[s.dir] * (back - 0.12), y: s.y + 0.5 + G().DY[s.dir] * (back - 0.12) };
                y = groundFor(id, onWater, p, surfaces.get(G().key(s.hx, s.hy)), floorMat, w);
            }
            const faceYaw = Math.atan2(-G().DX[s.dir], -G().DY[s.dir]);
            const b = cutout(id, p.x * CELL, p.y * CELL, h, { name: sg.name, color: '#9fd3f2', face: faceYaw, range: 0.75, max: interior ? 3.2 : 8, y: y });
            if (b && sg.fx) fx(sg.fx, p.x * CELL, p.y * CELL, y, b.h);
            placed.push(p);
        }
        // The exit, past the end of the way (the end is left open to it), with a warm glow behind it.
        {
            const ex = lv.exit, before = lv.route[lv.route.length - 2];
            const d = [0, 1, 2, 3].find(k => before.x + G().DX[k] === ex.x && before.y + G().DY[k] === ex.y);
            const key = 'exit-' + lv.area;
            const h = interior ? fit(key, size(key), 3.3) : size(key), w = widthOf(key, h);
            // Indoors the exit stands against the passage's end wall; outdoors past the open end of the way.
            const out = interior ? 0.28 : 0.32 + Math.min(0.9, Math.max(0, w / 2 - 1.8) / CELL * 0.8);
            const glowBack = interior ? 0.3 : 0.6, gw = interior ? Math.min(CELL - 0.8, w * 1.2) : Math.max(CELL * 1.2, w * 1.1);
            const x = (ex.x + 0.5 + G().DX[d] * out) * CELL, z = (ex.y + 0.5 + G().DY[d] * out) * CELL;
            // Indoors only a faint warm glow on the end wall (a strong one read as a pale panel).
            const gBase = interior ? 0.2 : 0.45;
            const g = new THREE.Mesh(new THREE.PlaneGeometry(gw, interior ? Math.min(ceilH - 0.2, h * 1.1) : Math.max(4.2, h * 1.1)), new THREE.MeshBasicMaterial({ map: dot(), color: contrast ? 0xffffff : 0xfff2c0, transparent: true, opacity: gBase, blending: THREE.AdditiveBlending, depthWrite: false }));
            g.position.set(x + G().DX[d] * glowBack, pathY + (interior ? Math.min(ceilH - 0.2, h * 1.1) / 2 : Math.max(2, h * 0.5)), z + G().DY[d] * glowBack);
            g.rotation.y = -d * Math.PI / 2;
            root.add(g);
            pulses.push({ mat: g.material, base: gBase, amp: interior ? 0.07 : 0.15, speed: 1.3 });
            cutout(tid + '/' + key, x, z, h, { name: lv.exitInfo.name, color: '#7ee08a', face: Math.atan2(-G().DX[d], -G().DY[d]), range: 0.6, max: interior ? 3.3 : 12, y: !interior && pathY > 0.1 && out > 0.6 ? 0 : pathY });
            // A doorway needs a wall: the castle door, the secret bookcase, the stairs and the hatch stand in a tall
            // wall of their own place (a door standing alone at a path's end looked wrong). Indoors the passage's own
            // end wall does it.
            if (!interior && EXIT_WALL.indexOf(lv.area) >= 0) {
                const wt = contrast ? null : tex(tid + '/wall-' + lv.area + '-a');
                const wm = new THREE.MeshLambertMaterial(wt ? { map: wt } : { color: contrast ? '#000000' : (TRIM[lv.area] || '#6a6a74') });
                const wh = Math.max(6, h + 2), half = CELL * 1.6, depth = 0.6, back = 0.35;
                const px = x + G().DX[d] * back, pz = z + G().DY[d] * back;
                const wb = new Batch();
                if (d === 0 || d === 2) wb.box(px - half, pathY - 0.05, pz + (d === 0 ? -depth : 0), px + half, pathY + wh, pz + (d === 0 ? 0 : depth), WALL_TILE, 3.4);
                else wb.box(px + (d === 3 ? -depth : 0), pathY - 0.05, pz - half, px + (d === 3 ? 0 : depth), pathY + wh, pz + half, WALL_TILE, 3.4);
                root.add(wb.mesh(wm));
            }
        }

        buildScenery(lv, th, rnd, onWater, cellAt, placed, interior ? ceilH : 0);

        buildParticles(look.particles);
        buildChoiceGlow();
    }

    /**
     * A place built with the maze kit, so it feels like a maze you can get lost in:
     * tall walls, corridors, a lit square at each fork, real 3D lamps and props (js/render/kit.js). The painted
     * characters stand where the kit says, at their real sizes (fitted under the wall tops), tinted by the light there.
     */
    function buildKit(lv, th, opts, rnd) {
        const look = area.look, tid = th.id, L = look.kit.light || {};
        pathY = 0.02;
        // The place's tint and the time of day (js/render/life.js): the bake, the haze, the sky and the lamps' glow.
        gradeNow = !contrast && NMM.Life && NMM.Life.grade ? NMM.Life.grade(lv, th, opts) : null;
        const fogDef = L.fog || [look.fog, 9, 32];
        const fogC = new THREE.Color(contrast ? '#000000' : fogDef[0]);
        if (gradeNow) fogC.setRGB(fogC.r * gradeNow.fog[0], fogC.g * gradeNow.fog[1], fogC.b * gradeNow.fog[2]);
        if (gradeNow && gradeNow.fogTo) fogC.lerp(new THREE.Color().setRGB(gradeNow.fogTo[0], gradeNow.fogTo[1], gradeNow.fogTo[2]), gradeNow.fogTo[3]);
        scene.background = fogC.clone();
        scene.fog = new THREE.Fog(fogC, contrast ? CELL * 5 : fogDef[1], contrast ? CELL * 18 : fogDef[2]);
        hemi.intensity = 0; sun.intensity = 0;           // everything is lit by the bake

        // Corridors show their spoken floors; water floors drift.
        const waterFloor = id => { const m = /\/floor-(\w+)$/.exec(id), s = m && th.surfaces[m[1]]; return !!(s && s.group === 'water'); };
        const kit = NMM.Kit.build({
            THREE: THREE, root: root, level: lv, theme: th, look: look, contrast: contrast, rnd: rnd, pathY: pathY,
            surfaces: NMM.Decorator.surfaceMap(lv),
            // (a campaign stage: the place's other maze, seen through the archway between them)
            beyond: NMM.Kit.beyondOf ? NMM.Kit.beyondOf(lv) : null,
            tex: id => { const t = tex(id); if (t && waterFloor(id) && water.indexOf(t) < 0) water.push(t); return t; },
            clear: () => true, density: density(),      // (the graphics setting: how much land round the maze, js/render/land.js)
            halo: (x, y, z, s, color, fire) => halo(x, y, z, s * 0.7, color, fire),
            grade: gradeNow, cullDecor: true,
            // (whether a hanging lantern swings here, hung by js/render/life.js on its own pivot: the ship's hold)
            swayLamp: (l, top) => !!(NMM.Life && NMM.Life.swayLamp && NMM.Life.swayLamp(lv, l, top, contrast, calm)),
            // (a walk-in room seen through its doorway as it is now: main.js, { visit, item })
            walkin: opts.walkin || null, calm: calm
        });
        const H = kit.height;
        kitInfo = kit;
        if (look.outdoor && !contrast) skyDome(lv, tid);
        // Indoors, windows look out on the place's surroundings (the sky over the grounds, the sea, space).
        else if (!contrast && kit.overlooks && kit.overlooks.length && look.kit.outside && look.kit.outside.view) skyDome(lv, tid, look.kit.outside.view);

        const size = id => (NMM.Sizes ? NMM.Sizes.of(tid, id) : 1.8);
        const widthOf = (id, h) => { const s = artSize(tid + '/' + id); return s ? h * s[0] / s[1] : h; };
        /** Real height, but under the wall tops and no wider than its spot. */
        const fit = (id, h, maxH, maxW) => { let k = Math.min(1, maxH / h); const w = widthOf(id, h * k); if (w > maxW) k *= maxW / w; return h * k; };
        const tint = (b, x, z) => { if (!b || contrast) return b; const c = kit.light(x, 1.3, z); b.mesh.material.color.setRGB(c[0], c[1], c[2]); return b; };
        const put = (key, x, z, h, o) => tint(cutout(tid + '/' + key, x, z, h, Object.assign({ y: pathY }, o)), x, z);

        // Landmarks where they belong (js/render/kit.js spots; squeaking bats hang from the ceiling, never sit on the
        // ground): hung under the roof (top), flat on or against a wall
        // (face, no turning), on a shelf or in the hearth (h: the size the kit made room for), up on a table or a trunk
        // (y), far out on the open ground at their real size (maxH), floating a little (float), on or under what holds
        // them up (the kit built it: a tree's branch, a post's arm, a bollard, a pond). The kit built some whole in 3D
        // (built: the hammock, the trapdoor, the leak's bucket, the waterfall, the radar dish): only their effect is
        // added here. Each moves as it would (lmMotion); more of them stand about it (copies: the frogs on the pond's
        // rim stones); `fx` is their effect here when not their own (the fountain's water in floating globes).
        for (const j of lv.forks || []) {
            const s = kit.spots.landmarks[j.id];
            if (!s || !j.landmark) continue;
            const lm = th.landmarks[j.landmark], key = 'lm-' + j.landmark, pic = lm.art || key, fk = s.fx || lm.fx;
            if (s.built) { if (fk && s.fxAt) fx(fk, s.fxAt.x, s.fxAt.z, s.fxAt.y, s.fxAt.h); continue; }
            const maxW = s.maxW || 1.5;
            const h = s.h != null ? s.h : fit(pic, size(key), s.maxH || Math.min(H - 0.5, look.outdoor ? 2.6 : 2.2), maxW);
            const y = s.top != null ? s.top - h : s.y != null ? s.y : pathY;
            const o = { name: lm.name, color: '#ffd84a', bob: s.bob != null ? s.bob : 0.018, max: maxW, y: y };
            if (s.face != null) { o.face = s.face; o.range = s.range || 0; }
            if (s.shadow != null) o.shadow = s.shadow;
            const b = put(pic, s.x, s.z, h, o);
            if (b) { b.lm = { id: j.landmark, x: j.x, y: j.y, mount: s.mount || null }; lmTurn(b, s, j); }
            if (b && s.float) b.float = s.float;
            if (b && fk) { if (s.fxAt) fx(fk, s.fxAt.x, s.fxAt.z, s.fxAt.y, s.fxAt.h); else fx(fk, s.x, s.z, y, b.h); }
            if (b && !contrast) lmMotion(b, s);
            if (s.copies && !contrast) for (const c of s.copies) {
                const cb = put(pic, c.x, c.z, c.h, Object.assign({}, o, { y: c.y, shadow: false }));
                if (cb && c.flip && cb.mesh.material.map) cb.mesh.geometry.scale(-1, 1, 1);
                if (cb) { cb.lm = { id: j.landmark, x: j.x, y: j.y, mount: s.mount || null, copy: true }; lmTurn(cb, s, j); }
            }
        }
        // (and the moving parts the kit built for them: the hamster's wheel, the radar dish, the crate on the hoist, the
        // bees round their hive, the chimes, the hammock; each set as it is now)
        for (const p of kit.spots.lmParts || []) lmMoving.push(p);
        for (const p of lmMoving) p.tick(time, 0, calm);
        // (what moves in the travel scenes and homes, turned in moveSights: the kit's moving parts, then the copies and
        // the puffs added below)
        movers.length = 0;
        for (const m of kit.spots.movers || []) movers.push(moverOf(m));
        for (const s of kit.spots.ends) {
            const e = s.end;
            if (e.kind === 'deadend' && e.gag) {
                // At home (js/render/kit.js homes): standing in it, up on it (y), or hung from above (top).
                const key = 'gag-' + e.gag, base = s.y != null ? s.y : pathY;
                const h = fit(key, size(key), s.top != null ? s.top - pathY - 0.2 : H - 0.4 - (base - pathY), 1.7);
                // (one hung from above keeps still where it hangs: a bat's feet on its bracket, a portrait's frame on its
                // cords; its pivot is its bottom edge, so a breath would lift its top off the hook)
                const o = { name: (th.gags[e.gag].name || '').replace(/^an? |^the /i, ''), color: '#ff9a6a', bob: s.top != null ? 0 : 0.035, max: 1.7, y: s.top != null ? s.top - h : base };
                if (s.face != null) { o.face = s.face; o.range = 0.001; }
                if (s.shadow != null) o.shadow = s.shadow;
                const b = put(key, s.x, s.z, h, o);
                // (turning to you, their picture, happy one too, clear of the walls: facing out of the dead end where
                // turning all the way round would touch, and a step across where even that would, when nothing holds
                // them up: on the ground, or floating over it; keepClear)
                const loose = s.top == null && s.face == null && (s.y == null || (typeof s.shadow === 'number' && s.shadow < s.y - 0.05));
                if (b) keepClear(b, gagHalf(e.gag, h, 1.7, o.bob), { face: Math.atan2(-G().DX[e.dir], -G().DY[e.dir]), slide: loose ? 0.45 : 0 });
                if (b) { b.gag = e; if (s.hopH != null) b.hopH = s.hopH; if (s.fx) fx(s.fx, s.x, s.z, base + 0.35, b.h); if (s.puff) puffOf(b); }
            } else if (e.kind === 'treasure') {
                const b = put('chest', s.x, s.z, size('chest'), { name: 'Treasure!', color: '#ffd84a', max: 1.6 });
                if (b) b.chest = e;
                sparkle(s.x, s.z);
            }
        }
        // Travel scenes (js/render/kit.js spots.sights). Some the kit built whole in 3D (built: the cannon on its gun
        // platform, the lily pond and its turtle, the rocket on its pad): only their effect is added here. The others are
        // single-subject pictures on what the kit built round them (SUPPORTS): hung from a hook (top), held in a seat at a
        // share of their height (seat: the astronaut in the gyro rings), raised onto a platform (lift: the tree house), or
        // several copies of one, each moving (copies: the floating rocks over their crater, the books flying round). In
        // Simple High Contrast too, since there they are their pictures, not their names.
        for (const s of kit.spots.sights) {
            const key = 'sight-' + s.sight.id, sg = th.sights[s.sight.id];
            if (s.built) { if (sg.fx && s.fxAt) fx(sg.fx, s.fxAt.x, s.fxAt.z, s.fxAt.y, s.fxAt.h); continue; }
            // (a boat floats in its berth, on the water below the quay)
            // (at its real size: in a room under its ceiling, between its furniture; in a yard as it is; out on the open
            // ground as big as it really is, a rocket as tall as a rocket: js/render/kit.js puts it far enough out)
            const RS = s.setting === 'room' ? [(s.roomH || H) - 0.25, 2.6] : s.setting === 'yard' ? [4.5, 3.5] : s.setting === 'view' ? [16, 9] : null;
            const sh = s.h != null ? s.h : RS ? fit(key, size(key), RS[0], RS[1]) : fit(key, size(key), H - 0.3, 2.7);
            const at = s.y != null ? s.y : pathY;
            const y = s.top != null ? s.top - sh : s.seat ? s.seat.y - s.seat.k * sh : at + (s.lift || 0);
            const o = { name: sg.name, color: '#9fd3f2', face: s.face, range: s.range != null ? s.range : 0.75, max: RS ? RS[1] : 2.7, y: y };
            if (s.shadow != null) o.shadow = s.shadow;
            if (s.copies) {
                for (const c of s.copies) {
                    const b = put(key, c.x, c.z, c.h, Object.assign({}, o, { y: c.y, shadow: false, bob: 0, range: c.range != null ? c.range : o.range }));
                    if (b && c.move) movers.push(moverOf(Object.assign({ b: b, y: c.y }, c.move)));
                }
                continue;
            }
            const b = put(key, s.x, s.z, sh, o);
            if (b && sg.fx) fx(sg.fx, s.x, s.z, at, b.h);
        }
        if (kit.spots.exit && kit.spots.exit.doorway) {
            // The way on into the place's next part: a bright archway (where you will start next time).
            doorGlow(kit.spots.exit, 1);
        } else if (kit.spots.exit && look.kit.portal && !contrast && !kit.spots.exit.open && !kit.spots.exit.built) {
            // The ancient portal, built here and not its picture (buildPortal).
            buildPortal(kit.spots.exit, look.kit.portal);
        } else if (kit.spots.exit) {
            const e = kit.spots.exit, key = 'exit-' + lv.area;
            // (an open exit waits out in the world: a ship afloat at the quay stands on the water, below the path)
            // (built in 3D, js/render/kit.js BUILD: the house, the cave mouth, the ladder up to the hatch is the way out
            // itself, and its picture only where the kit asks for it, e.pic: the old stone gate at the cliff top; the
            // same in high contrast, where what is built is plain white)
            if (!e.built || e.pic) put(key, e.x, e.z, fit(key, size(key), e.h, e.w), { name: lv.exitInfo.name, color: '#7ee08a', face: e.face, range: 0.35, max: e.w, y: e.y != null ? e.y : pathY });
        }
        // The way you came in, behind you at the start: a dimmer archway (a landing jetty is open to the daylight; a
        // built way in has its own light: the hatch's daylight, mission control's lit doorway).
        if (kit.spots.start && !kit.spots.start.open && !kit.spots.start.built) doorGlow(kit.spots.start, 0.45);
        // What is built at the ways in and out asks for (js/render/kit.js BUILD): soft light panels (daylight in a
        // doorway, the sky through a hatch, a lit airlock), daylight falling in through the hatch, and the cut-outs
        // that belong out there (the Sea Sprite at anchor in the bay, the escape pod in its furrow, the rocket on the
        // lawn; in high contrast too, glowing like the rest).
        for (const gl of kit.spots.glows || []) endGlow(gl);
        for (const sf of kit.spots.shafts || []) endShaft(sf);
        for (const p of kit.spots.pics || []) {
            const k = (p.keys || []).find(k2 => artSize(tid + '/' + k2));
            if (!k) continue;
            const h = fit(k, size(k), p.maxH, p.maxW);
            const b = put(k, p.x, p.z, h, { face: p.face, range: p.range || 0, max: p.maxW, y: p.y - (p.sink || 0) * h, shadow: p.shadow === false ? false : p.y, bob: 0, name: '' });
            if (b && p.fx) fx(p.fx, p.x, p.z, p.y, b.h);
        }

        buildParticles(look.particles);
        buildChoiceGlow();
        buildLife(lv, th);
    }

    // --- landmarks that move (js/render/kit.js spots.landmarks: swing, rock, vane, pendulum, fan, smoke, notes) ------
    // Nothing that moves in life is left frozen: the ship's bell, the monkeys and the hive sway from their hooks, the
    // granny ghost's rocking chair rocks, the weathervane turns in the wind, a clock's pendulum swings, a vent's fan
    // turns with its ribbons fluttering in its draught, smoke curls up from the sleeping dragon's nostrils, notes float
    // up from the music. Each moves whole, round its real pivot (a hook, the chair's rockers, the vane's spindle, the
    // pendulum's pin, the fan's hub). In Calm what hangs, rocks or turns in the wind holds still, pendulums swing half
    // as far, fans turn slowly and notes rise slowly; the smoke is as it was.
    function lmMotion(b, s) {
        const mesh = b.mesh, geo = mesh.geometry, P = geo.parameters, ph = b.phase;
        if (!P || P.width == null) return;                 // (its name: no picture to move)
        const w = P.width, h = P.height;
        geo.computeBoundingBox();
        let y0l = geo.boundingBox.min.y;
        const at = (fx2, fy, dz) => new THREE.Vector3((fx2 - 0.5) * w, y0l + fy * h, dz);
        const tinted = hex => new THREE.Color(hex).multiply(mesh.material.color);
        if (s.swing) {
            // (its pivot is its hook, at the top of its picture; a slow pendulum for its size)
            geo.translate(0, -h, 0); y0l -= h; b.y += h; mesh.position.y = b.y;
            const amp = s.swing, om = Math.sqrt(9.81 / Math.max(0.25, 0.6 * h)) * 0.7;
            lmMoving.push({ tick: (t, dt, cm) => { mesh.rotation.z = cm ? 0 : amp * Math.sin(t * om + ph); } });
        }
        if (s.rock) lmMoving.push({ tick: (t, dt, cm) => { mesh.rotation.z = cm ? 0 : s.rock * Math.sin(t * 1.9 + ph); } });
        if (s.vane) lmMoving.push({ tick: (t, dt, cm) => { if (!cm && b.face != null) mesh.rotation.y = b.face + s.vane * Math.sin(t * 0.21 + ph + 0.9 * Math.sin(t * 0.67)); } });
        if (s.pendulum) {
            // ([x, y, length]: its pin as shares of the picture, its length as a share of its height)
            const len = s.pendulum[2] * h, r = Math.min(0.12, 0.07 * w), M = new THREE.MeshBasicMaterial({ color: tinted('#d0a848') });
            const g = new THREE.Group(), rod = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.012, 0.012 * w), len, 0.006), M), disk = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.012, 18), M);
            rod.position.y = -len / 2; disk.rotation.x = Math.PI / 2; disk.position.y = -len;
            g.add(rod); g.add(disk); g.position.copy(at(s.pendulum[0], s.pendulum[1], 0.015)); mesh.add(g);
            const om = Math.sqrt(9.81 / Math.max(0.1, len));
            lmMoving.push({ tick: (t, dt, cm) => { g.rotation.z = (cm ? 0.065 : 0.13) * Math.sin(t * om + ph); } });
        }
        if (s.fan) {
            // ([x, y, radius]: its hub as shares of the picture, its radius as a share of its height): five pitched
            // blades round a hub, and three ribbons tied along the top of the grille, blown out and fluttering
            const R = s.fan[2] * h, g = new THREE.Group(), bm = new THREE.MeshBasicMaterial({ color: tinted('#8a96a4'), side: THREE.DoubleSide });
            for (let i = 0; i < 5; i++) {
                const arm = new THREE.Group(), bl = new THREE.Mesh(new THREE.BoxGeometry(R * 0.36, R * 0.9, 0.008), bm);
                bl.position.y = R * 0.52; bl.rotation.y = 0.4; arm.add(bl); arm.rotation.z = i / 5 * Math.PI * 2; g.add(arm);
            }
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.16, R * 0.16, 0.05, 14), new THREE.MeshBasicMaterial({ color: tinted('#4a525c') }));
            hub.rotation.x = Math.PI / 2; g.add(hub);
            const c = at(s.fan[0], s.fan[1], 0.02);
            g.position.copy(c); mesh.add(g);
            const ribs = ['#e0402a', '#f4f0e8', '#3a6ad8'].map((col, i) => {
                const len = R * 0.75, pg = new THREE.PlaneGeometry(R * 0.1, len);
                pg.translate(0, -len / 2, 0);
                const m = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: tinted(col), side: THREE.DoubleSide }));
                m.position.set(c.x + (i - 1) * 0.5 * R, c.y + R * 1.02, c.z + 0.01); mesh.add(m);
                return m;
            });
            lmMoving.push({ tick: (t, dt, cm) => {
                g.rotation.z -= dt * (cm ? 2.2 : 7);
                ribs.forEach((m, i) => { m.rotation.x = cm ? -0.75 : -(1.0 + 0.22 * Math.sin(t * 9 + i * 2.1) + 0.1 * Math.sin(t * 23 + i)); });
            } });
        }
        if (s.smoke) {
            // ([x, y]: its nostrils as shares of the picture): a slow curl of smoke, following them as it turns to you
            const n0 = emitters.length;
            fx('smoke', b.x, b.z, b.y, 0.1);
            const e = emitters[n0], p = at(s.smoke[0], s.smoke[1], 0.03);
            if (e) lmMoving.push({ tick: () => {
                const a = mesh.rotation.y, x = p.x * mesh.scale.x;
                e.x = mesh.position.x + x * Math.cos(a) + p.z * Math.sin(a); e.z = mesh.position.z - x * Math.sin(a) + p.z * Math.cos(a); e.y = mesh.position.y + p.y * mesh.scale.y;
            } });
        }
        if (s.notes) {
            // (golden notes rising from the music and fading)
            const src = Array.isArray(s.notes) ? s.notes : [[0.12, 0.8], [0.88, 0.8], [0.5, 0.95], [0.3, 0.9]], gold = tinted('#ffe070');
            const list = src.map((q, i) => {
                const M = new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
                const g = new THREE.Group(), head = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), M), stem = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.16, 0.006), M), flag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.006), M);
                head.scale.set(1.25, 0.9, 0.4); stem.position.set(0.045, 0.08, 0); flag.position.set(0.07, 0.15, 0); flag.rotation.z = -0.5;
                g.add(head); g.add(stem); g.add(flag); mesh.add(g);
                return { g: g, M: M, p: at(q[0], q[1], 0.05), off: i / src.length, side: i % 2 ? 1 : -1 };
            });
            lmMoving.push({ tick: (t, dt, cm) => {
                for (const N of list) {
                    const k = (t * (cm ? 0.16 : 0.31) + N.off) % 1;
                    N.g.position.set(N.p.x + N.side * Math.sin(k * 5) * 0.08, N.p.y + k * 0.9, N.p.z);
                    N.g.scale.setScalar(0.7 + 0.5 * k);
                    N.M.opacity = Math.sin(k * Math.PI);
                }
            } });
        }
    }

    // --- travel scenes that move (js/render/kit.js spots.movers and copies) -----------------------------------------
    // Nothing is left frozen in mid motion: the gyro rings turn round the astronaut, the rope swing and the balloons
    // sway, the orb bobs in its turning rings, the floating rocks bob over their crater, the books fly round the
    // library, and the little dragon hiccups a puff of smoke now and then. Each moves whole, round its real pivot. In
    // Calm it all carries on gently: turning at about a third of the speed, swaying and bobbing less than half as far
    // and more slowly, the books gliding slowly, the hiccups smaller and further apart. High contrast has no smoke
    // (no particles there); its scenes move as here (they are their pictures there too).
    const movers = [];
    /** A mover as it turns here: the kit's group (obj) or a picture (b), its axes made ready. */
    function moverOf(m) {
        const v = Object.assign({ phase: 0 }, m);
        if (m.axis) v.ax = new THREE.Vector3(m.axis[0], m.axis[1], m.axis[2]).normalize();
        if (m.axis2) { v.ax2 = new THREE.Vector3(m.axis2[0], m.axis2[1], m.axis2[2]).normalize(); v.q2 = new THREE.Quaternion(); v.phase2 = 0; }
        if (m.obj) v.y0 = m.obj.position.y;
        return v;
    }
    /** The little dragon's hiccups (gags[..].home.puff): a small puff of smoke from its mouth every few seconds. */
    function puffOf(b) {
        if (contrast || !b) return;
        const n = 5, g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.2, map: dot(), color: 0xdcd8e0, transparent: true, opacity: 0, depthWrite: false }));
        pts.frustumCulled = false;
        root.add(pts);
        movers.push({ kind: 'puff', b: b, pts: pts, t: 1.5 + Math.random() * 2, seeds: Array.from({ length: n }, (_, i) => [Math.cos(i * 2.4) * 0.06, Math.sin(i * 2.4) * 0.05]) });
    }
    function moveSights(dt) {
        const ks = calm ? 0.6 : 1, ka = calm ? 0.4 : 1;
        for (const m of movers) {
            switch (m.kind) {
                case 'spin':                       // (the gyro's rings, the orb's rings)
                    m.phase += dt * m.speed * (calm ? 0.35 : 1);
                    m.obj.quaternion.setFromAxisAngle(m.ax, m.phase);
                    break;
                case 'swing':                      // (on its hinge or its string: the rope swing, the balloons)
                    m.phase += dt * m.speed * ks;
                    m.obj.quaternion.setFromAxisAngle(m.ax, Math.sin(m.phase + (m.off || 0)) * m.amp * ka);
                    if (m.ax2) {
                        m.phase2 += dt * (m.speed2 || m.speed) * ks;
                        m.q2.setFromAxisAngle(m.ax2, Math.sin(m.phase2 + (m.off || 0) * 1.7) * (m.amp2 || 0) * ka);
                        m.obj.quaternion.multiply(m.q2);
                    }
                    break;
                case 'bob':                        // (the orb in the air over its plinth)
                    m.phase += dt * m.speed * ks;
                    m.obj.position.y = m.y0 + Math.sin(m.phase + (m.off || 0)) * m.amp * ka;
                    break;
                case 'hover':                      // (a copy of a picture floating: a rock over the crater)
                    m.phase += dt * m.speed * ks;
                    m.b.mesh.position.y = m.y + Math.sin(m.phase + (m.off || 0)) * m.amp * ka;
                    break;
                case 'fly': {                      // (a copy flying a slow loop: a book round the library)
                    m.phase += dt * m.speed * (calm ? 0.3 : 1);
                    const t = m.phase + (m.off || 0), cu = Math.cos(t) * m.ru, sv = Math.sin(t) * m.rv, b = m.b;
                    const x = m.cx + m.ux * cu + m.vx * sv, z = m.cz + m.uz * cu + m.vz * sv;
                    // a gentle rocking as it glides, round its middle (the picture's own pivot is its bottom edge)
                    const r = Math.sin(t * 2.3 + (m.off || 0)) * (m.roll || 0) * (calm ? 0.5 : 1), a = b.mesh.rotation.y, ox = b.h / 2 * Math.sin(r);
                    b.x = x; b.z = z;
                    b.mesh.rotation.z = r;
                    b.mesh.position.set(x + Math.cos(a) * ox, m.y + Math.sin(t * (m.bob || 1)) * (m.amp || 0) * (calm ? 0.5 : 1) + b.h / 2 * (1 - Math.cos(r)), z - Math.sin(a) * ox);
                    break;
                }
                case 'puff': {                     // (a hiccup: a puff from the mouth, rising, growing and fading)
                    const b = m.b, period = calm ? 6 : 4.2, life = 1.7, pos = m.pts.geometry.attributes.position;
                    m.t += dt;
                    const u = (m.t % period) / life;
                    if (u >= 1) { m.pts.material.opacity = 0; break; }
                    const a = b.mesh.rotation.y, w = (b.mesh.geometry.parameters && b.mesh.geometry.parameters.width) || b.h;
                    const rx = Math.cos(a), rz = -Math.sin(a), fx0 = Math.sin(a), fz0 = Math.cos(a);   // (right, and toward you)
                    const mx = b.x + rx * w * 0.16 + fx0 * 0.12, mz = b.z + rz * w * 0.16 + fz0 * 0.12, my = b.mesh.position.y + b.h * 0.68;
                    const k = calm ? 0.75 : 1, spread = (0.35 + u) * k;
                    m.seeds.forEach((q, i) => pos.setXYZ(i, mx + rx * (0.22 * u + q[0] * spread * 2), my + 0.45 * u * k + q[1] * spread * 2, mz + rz * (0.22 * u + q[0] * spread * 2)));
                    pos.needsUpdate = true;
                    m.pts.material.size = (0.12 + 0.3 * u) * k;
                    m.pts.material.opacity = Math.min(1, u * 8) * (1 - u) * 0.85;
                    break;
                }
            }
        }
    }

    /** What lives in the maze, the stars, the clouds and the weather (js/render/life.js). */
    function buildLife(lv, th) {
        if (!NMM.Life || !NMM.Life.build) return;
        try {
            NMM.Life.build({
                THREE: THREE, root: root, scene: scene, camera: camera, level: lv, theme: th, look: area.look, kit: kitInfo, grade: gradeNow,
                contrast: contrast, calm: calm, density: density(), quality: qualityLevel(), pathY: pathY, CELL: CELL, EYE: EYE,
                dot: dot, tex: tex, art: art, artSize: artSize, billboards: billboards, halo: halo,
                skyCentre: { x: lv.width * CELL / 2, y: EYE - 6, z: lv.height * CELL / 2 }
            });
        } catch (e) { console.warn('[NMM] life', e); }
    }

    /**
     * Light in an archway (the way on, k = 1; the way you came in, dimmer): a soft upright glow and a halo. An open
     * archway (spot.through: the place's other maze is built behind it, its first square seen through it) is never
     * filled (an archway shows something behind it that carries on the story, never a blocked-off wall). The way on keeps a faint warm halo low in it; the way you came in, none.
     */
    function doorGlow(spot, k) {
        if (spot.through) {
            if (k >= 1) halo(spot.x, pathY + 0.5, spot.z, spot.w * 0.9, contrast ? 0xffffff : 0xffe2a0, false);
            return;
        }
        const c = document.createElement('canvas');
        c.width = 32; c.height = 64;
        const g = c.getContext('2d');
        const grd = g.createLinearGradient(0, 64, 0, 0);
        grd.addColorStop(0, 'rgba(255,255,255,1)');
        grd.addColorStop(1, 'rgba(255,255,255,0.35)');
        g.fillStyle = grd; g.fillRect(0, 0, 32, 64);
        const geo = new THREE.PlaneGeometry(spot.w, spot.h);
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: contrast ? 0xffffff : 0xfff0c0, transparent: true, opacity: 0.85 * k, fog: false }));
        m.position.set(spot.x, pathY + spot.h / 2, spot.z);
        m.rotation.y = spot.face;
        root.add(m);
        pulses.push({ mat: m.material, base: 0.8 * k, amp: 0.08 * k, speed: 1.1 });
        halo(spot.x, pathY + spot.h * 0.55, spot.z, spot.w * 1.4 * k + 0.6, contrast ? 0xffffff : 0xffe2a0, false);
    }

    /**
     * A soft light panel at a built way in or out (js/render/kit.js F.glow): upright, facing back into the square
     * (daylight in a doorway: brightest low down), round (a lit airlock), or flat overhead facing down (the sky seen up
     * through the hatch).
     */
    function endGlow(gl) {
        const c = document.createElement('canvas');
        c.width = 64; c.height = 64;
        const g = c.getContext('2d');
        let grd;
        if (gl.round) {
            grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
            grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.7, 'rgba(255,255,255,0.75)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
        } else if (gl.flat) {
            grd = g.createRadialGradient(32, 32, 8, 32, 32, 46);
            grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0.7)');
        } else {
            grd = g.createLinearGradient(0, 64, 0, 0);
            grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0.4)');
        }
        g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(gl.w, gl.h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: contrast ? 0xffffff : gl.color, transparent: true, opacity: Math.min(1, 0.9 * (gl.k || 1)), fog: false, depthWrite: false }));
        m.position.set(gl.x, gl.y, gl.z);
        if (gl.flat) { m.rotation.order = 'YXZ'; m.rotation.y = gl.face; m.rotation.x = Math.PI / 2; }
        else m.rotation.y = gl.face;
        root.add(m);
    }

    /**
     * Daylight falling in through the open hatch (js/render/kit.js spots.shafts): four soft sheets of light from the
     * hatch down to the floor, brightest at the top, and a pool of light where it lands. Breathes a little.
     */
    function endShaft(sf) {
        if (contrast) return;
        const c = document.createElement('canvas');
        c.width = 8; c.height = 64;
        const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 64);
        grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grd; g.fillRect(0, 0, 8, 64);
        const k = sf.k || 1, tall = sf.y1 - sf.y0;
        const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: sf.color, transparent: true, opacity: 0.2 * k, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
        const grp = new THREE.Group();
        grp.position.set(sf.x, sf.y0, sf.z);
        grp.rotation.y = sf.face;
        // (local x across the hatch, local z along it)
        for (const [wide, off, across] of [[sf.w * 0.9, sf.h * 0.2, true], [sf.w * 0.9, -sf.h * 0.2, true], [sf.h * 0.9, sf.w * 0.2, false], [sf.h * 0.9, -sf.w * 0.2, false]]) {
            const geo = new THREE.PlaneGeometry(wide, tall);
            geo.translate(0, tall / 2, 0);
            const m = new THREE.Mesh(geo, mat);
            if (across) m.position.z = off; else { m.rotation.y = Math.PI / 2; m.position.x = off; }
            grp.add(m);
        }
        const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ map: dot(), color: sf.color, transparent: true, opacity: 0.3 * k, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        pool.rotation.x = -Math.PI / 2;
        pool.scale.set(sf.w * 0.75, sf.h * 0.75, 1);
        pool.position.y = 0.015;
        grp.add(pool);
        root.add(grp);
        pulses.push({ mat: mat, base: 0.2 * k, amp: 0.04 * k, speed: 0.7 });
    }

    /**
     * Guided's arrows on the floor (setTrail). The trail never blends into the ground: it is easy to see (it was soft
     * pale dots, lost on sand): each arrow is solid bright yellow on a dark rim (it stands
     * out on pale floors and dark ones alike), points the way, and the fog never fades it. Only one set is ever down
     * (the arrows never overlap: one set at a time, in order of completion, the next set once a task is done): the
     * build lays none.
     */
    /** The arrows along cells [{x, y}] (smoothed as the walker walks them): { group, pulse } (both kept to take away). */
    function drawTrail(cells) {
        const trail = new THREE.Group();
        const outline = (P, w, l) => { P.moveTo(0, l / 2); P.lineTo(w / 2, -l / 2); P.lineTo(0, -l / 2 + l * 0.38); P.lineTo(-w / 2, -l / 2); P.closePath(); return P; };
        const flatG = s => { const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g; };   // flat, point toward -z
        // (the rim is a ring round the arrow, not a bigger arrow under it: the two never overlap, so whichever is drawn
        // last cannot hide the other)
        const fillG = flatG(outline(new THREE.Shape(), 0.62, 0.52));
        const rimS = outline(new THREE.Shape(), 0.98, 0.8);
        rimS.holes.push(outline(new THREE.Path(), 0.62, 0.52));
        const rimG = flatG(rimS);
        const flat = (color, opacity, off) => new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: opacity, fog: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: off, polygonOffsetUnits: off });
        const fill = flat(contrast ? 0xffffff : 0xffd21f, 1, -2), rim = flat(0x140c04, 0.85, -1);
        const pulse = { mat: fill, base: 0.93, amp: 0.07, speed: 2.2 };
        pulses.push(pulse);
        const pts = NMM.Walker.smoothPath(cells);
        for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.round(len / 0.45));
            if (len < 1e-6) continue;
            const yaw = Math.atan2(-(b.x - a.x), -(b.y - a.y));
            for (let k = 0; k < n; k++) {
                const t = (k + 0.5) / n, x = (a.x + (b.x - a.x) * t) * CELL, z = (a.y + (b.y - a.y) * t) * CELL;
                const r = new THREE.Mesh(rimG, rim), f = new THREE.Mesh(fillG, fill);
                r.position.set(x, pathY + 0.03, z); f.position.set(x, pathY + 0.036, z);
                r.rotation.y = f.rotation.y = yaw;
                r.renderOrder = 1; f.renderOrder = 2;
                trail.add(r, f);
            }
        }
        root.add(trail);
        return { group: trail, pulse: pulse };
    }

    /** The painted sky all round (outdoors), centred on the level. */
    function skyDome(lv, tid, id) {
        const t = tex(id || tid + '/sky-' + lv.area);
        if (!t) return;
        t.wrapT = THREE.ClampToEdgeWrapping;
        const air = area.look.kit && area.look.kit.atmosphere;
        const lower = air && air.lowerSky;
        const R = 360, geo = new THREE.SphereGeometry(R, 48, lower ? 32 : 20, 0, Math.PI * 2, 0, Math.PI * (lower ? 1 : .62));
        const pos = geo.attributes.position, uv = geo.attributes.uv;
        const tint = air && new THREE.Color(air.skyTint || '#ffffff'), colors = [];
        const key = air && area.look.kit.light && area.look.kit.light.sun;
        const dir = key && new THREE.Vector3(...key.dir).normalize();
        // The panorama runs from 8 degrees below the horizon to straight overhead: the painting fills it up to 38
        // degrees and tools/cut.py sky_extend carries its sky on above (on an upright phone the tall view looked above
        // the painting, where its top row was stretched up into streaks).
        const lo = -8 * Math.PI / 180, hi = 90 * Math.PI / 180;
        for (let i = 0; i < pos.count; i++) {
            const el = Math.asin(Math.max(-1, Math.min(1, pos.getY(i) / R)));
            const altitude = lower ? .81 * el + .19 : el;
            uv.setXY(i, uv.getX(i) * 3, Math.max(0, Math.min(1, (altitude - lo) / (hi - lo))));
            if (air) {
                const lit = dir ? Math.pow(Math.max(0, (pos.getX(i) * dir.x + pos.getY(i) * dir.y + pos.getZ(i) * dir.z) / R), 8) : 0;
                const high = Math.max(0, Math.min(1, el * 1.45));
                const k = lower && el < -.12 ? .12 + .88 * Math.exp((el + .12) * 5) : 1;
                colors.push(k * (1 + (tint.r - 1) * high + lit * .27), k * (1 + (tint.g - 1) * high + lit * .18), k * (1 + (tint.b - 1) * high + lit * .09));
            }
        }
        if (air) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        const dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, vertexColors: !!air, side: THREE.BackSide, fog: false, depthWrite: false }));
        // (tinted by the time of day: js/render/life.js; the sky seen through windows by the time outside)
        if (gradeNow) { const s = id ? gradeNow.view : gradeNow.sky; dome.material.color.setRGB(s[0], s[1], s[2]); }
        dome.position.set(lv.width * CELL / 2, EYE - 6, lv.height * CELL / 2);
        dome.renderOrder = -5;
        root.add(dome);
        // Where the land meets the sky: a band of the haze's own colour round the bottom of the painting, fading out a
        // few degrees above the horizon. The ground fades into the haze with distance (each outdoor place's haze is its
        // painted sky's own haze under the horizon: data/themes/*.js), so where the far ground stops there is no line
        // and no flat band of another colour under the painted hills (the ground outside a maze never looks like a
        const c = (!id || (air && air.horizon)) && scene.fog && typeof document !== 'undefined' && document.createElement ? document.createElement('canvas') : null;
        const g = c && c.getContext ? (c.width = 4, c.height = 64, c.getContext('2d')) : null;
        if (g && g.createLinearGradient) {
            const R2 = 300, yB = -40, y1 = EYE - 0.012 * R2, yT = EYE + (air && air.horizonHeight || .06) * R2, f1 = 1 - (y1 - yB) / (yT - yB);
            const grd = g.createLinearGradient(0, 0, 0, 64);
            // (down the canvas: the band's top, clear, to the horizon and below it, solid)
            grd.addColorStop(0, 'rgba(255,255,255,0)');
            grd.addColorStop(f1 * 0.55, 'rgba(255,255,255,0.45)');
            grd.addColorStop(f1, 'rgba(255,255,255,1)');
            grd.addColorStop(1, 'rgba(255,255,255,1)');
            g.fillStyle = grd;
            g.fillRect(0, 0, 4, 64);
            const band = new THREE.Mesh(new THREE.CylinderGeometry(R2, R2, yT - yB, 48, 1, true), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: scene.fog.color.clone(), transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }));
            band.position.set(lv.width * CELL / 2, (yB + yT) / 2, lv.height * CELL / 2);
            if (id && air && air.horizon) band.material.color.set(air.horizon);
            band.material.map.userData.own = true;
            band.renderOrder = -4;
            root.add(band);
        }
    }

    /** A soft glow round a lamp, a flame or crystals (an additive disc that turns to face you; flames flicker). */
    function halo(x, y, z, s, color, fire) {
        // (stronger at dusk and at night, when the lamps light the way: js/render/life.js grade)
        const k = gradeNow ? Math.max(0.6, Math.min(1.8, gradeNow.halo)) : 1;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: dot(), color: color || 0xffb860, transparent: true, opacity: 0.32 * k, blending: THREE.AdditiveBlending, depthWrite: false }));
        m.position.set(x, y, z);
        root.add(m);
        const made = [{ mesh: m, x: x, z: z, y: y, h: s, face: null, range: 0, bob: 0, hop: 0, phase: Math.abs(x * 7.3 + z * 3.1) % 6, halo: true, flicker: !!fire }];
        billboards.push(made[0]);
        pulses.push({ mat: m.material, base: 0.3 * k, amp: (fire ? 0.07 : 0.04) * k, speed: fire ? 7 + Math.abs(x + z) % 3 : 1.3 });
        // A soft glow round a lamp or a flame at Standard and High graphics: a wide faint disc, the light blooming in the
        // air (three.js r155 has no bloom pass). Low graphics and high contrast keep the plain halo.
        if (!contrast && s <= 2.2 && qualityLevel() !== 'low') {
            const b = new THREE.Mesh(new THREE.PlaneGeometry(s * 2.8, s * 2.8), new THREE.MeshBasicMaterial({ map: bloomTex(), color: color || 0xffb860, transparent: true, opacity: 0.16 * k, blending: THREE.AdditiveBlending, depthWrite: false }));
            b.position.set(x, y, z);
            root.add(b);
            made.push({ mesh: b, x: x, z: z, y: y, h: s * 2.8, face: null, range: 0, bob: 0, hop: 0, phase: 0, halo: true, flicker: false });
            billboards.push(made[1]);
        }
        return made;                               // (a lantern that swings moves them with it: js/render/life.js)
    }
    let bloomT = null;
    /** The bloom's falloff: bright in the middle, fading softly a long way out. */
    function bloomTex() {
        if (bloomT) return bloomT;
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        grd.addColorStop(0, 'rgba(255,255,255,0.9)');
        grd.addColorStop(0.18, 'rgba(255,255,255,0.5)');
        grd.addColorStop(0.45, 'rgba(255,255,255,0.16)');
        grd.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grd;
        g.fillRect(0, 0, 64, 64);
        bloomT = new THREE.CanvasTexture(c);
        return bloomT;
    }

    /** The grid edge of a cell's side d, and the direction pointing out of the cell. */
    function edgeLine(c, d) {
        const x0 = c.x * CELL, x1 = x0 + CELL, z0 = c.y * CELL, z1 = z0 + CELL;
        if (d === 0) return { ax: x1, az: z0, bx: x0, bz: z0, out: [0, 0, -1] };
        if (d === 2) return { ax: x0, az: z1, bx: x1, bz: z1, out: [0, 0, 1] };
        if (d === 1) return { ax: x1, az: z1, bx: x1, bz: z0, out: [1, 0, 0] };
        return { ax: x0, az: z0, bx: x0, bz: z1, out: [-1, 0, 0] };
    }

    /** Low path edges in the place's style. */
    function buildEdges(edges, border, trimMat, areaId, tid) {
        const style = border.style;
        const wt = contrast ? null : tex(tid + '/wall-' + areaId + '-' + (border.wall || 'a'));
        const T = 0.32;                            // edge thickness (m), inset into the path cell
        const hOf = { hedge: 1.0, stone: 0.95, rock: 0.85, barrier: 1.0, shelf: 1.3 }[style] || 1.0;
        if (style === 'rail' || style === 'rope') {
            // Posts every 2 m along each edge, and rails (or a sagging rope) between them.
            const postGeo = style === 'rope' ? new THREE.CylinderGeometry(0.07, 0.11, 1.0, 10) : new THREE.BoxGeometry(0.16, 1.05, 0.16);
            postGeo.translate(0, style === 'rope' ? 0.5 : 0.525, 0);
            const postMat = style === 'rope' ? new THREE.MeshLambertMaterial({ color: contrast ? '#ffffff' : '#d8b040', emissive: 0x2a2000 }) : trimMat;
            const railMat = style === 'rope' ? new THREE.MeshLambertMaterial({ color: contrast ? '#ffffff' : '#a01828' }) : trimMat;
            const posts = new Map();
            const rails = new Batch();
            for (const [c, d] of edges) {
                const e = edgeLine(c, d), inX = -e.out[0] * T * 0.5, inZ = -e.out[2] * T * 0.5;
                const pts = [0, 0.5, 1].map(f => [e.ax + (e.bx - e.ax) * f + inX, e.az + (e.bz - e.az) * f + inZ]);
                pts.forEach(p => posts.set(p[0].toFixed(2) + ',' + p[1].toFixed(2), p));
                for (let i = 0; i < 2; i++) {
                    const a = pts[i], b = pts[i + 1];
                    if (style === 'rope') {
                        // three short pieces sagging between posts
                        const N = 4;
                        for (let k = 0; k < N; k++) {
                            const t0 = k / N, t1 = (k + 1) / N, s0 = Math.sin(Math.PI * t0) * 0.16, s1 = Math.sin(Math.PI * t1) * 0.16;
                            ropeSeg(rails, a[0] + (b[0] - a[0]) * t0, pathY + 0.88 - s0, a[1] + (b[1] - a[1]) * t0, a[0] + (b[0] - a[0]) * t1, pathY + 0.88 - s1, a[1] + (b[1] - a[1]) * t1);
                        }
                    } else {
                        for (const y of [0.55, 0.98]) railBox(rails, a, b, pathY + y, 0.07);
                    }
                }
            }
            const list = [...posts.values()];
            const inst = new THREE.InstancedMesh(postGeo, postMat, list.length);
            const m4 = new THREE.Matrix4();
            list.forEach((p, i) => { m4.makeTranslation(p[0], pathY, p[1]); inst.setMatrixAt(i, m4); });
            root.add(inst);
            const rm = rails.mesh(railMat);
            if (rm) root.add(rm);
            return;
        }
        // Solid low edges (hedge, stone, rock, barrier, shelf): a low box along each closed side, textured with the
        // lower part of the place's wall painting at its natural size, with a little height variety for rock.
        const mat = new THREE.MeshLambertMaterial(wt ? { map: wt } : { color: contrast ? '#000000' : (TRIM[areaId] || '#556655') });
        const b = new Batch();
        const edgeMat = contrast ? new THREE.LineBasicMaterial({ color: 0xffffff }) : null;
        for (const [c, d] of edges) {
            const e = edgeLine(c, d);
            const h = hOf * (style === 'rock' ? 0.8 + 0.4 * (((c.x * 7 + c.y * 13 + d) % 5) / 4) : 1);
            const ox = -e.out[0] * T, oz = -e.out[2] * T;
            const x0 = Math.min(e.ax, e.bx, e.ax + ox), x1 = Math.max(e.ax, e.bx, e.bx + ox);
            const z0 = Math.min(e.az, e.bz, e.az + oz), z1 = Math.max(e.az, e.bz, e.bz + oz);
            b.box(x0, pathY - 0.05, z0, x1, pathY + h, z1, WALL_TILE, 3.4);
        }
        const m = b.mesh(mat);
        if (m) {
            root.add(m);
            if (edgeMat) root.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 30), edgeMat));
        }
    }
    /**
     * Indoors: every closed side of a passage (and of a travel scene's alcove) is a wall up to the ceiling, painted
     * with the place's own wall paintings: one whole painting per 4 m bay, floor to ceiling (the hull and the cargo
     * racks of a ship's hold, bookshelves and panelling, portraits and tall windows, dungeon stone...). Where a
     * wall ends at an opening it runs on 30 cm, like a door frame: that also closes the outside corners where two
     * passages meet. (Corner posts did that first, but as plain dark boxes they read as plain brown blocks.)
     */
    function buildWalls(edges, areaId, tid, height) {
        const T = 0.3, y0 = pathY - 0.05;
        const mats = ['a', 'b'].map(k => {
            const t = contrast ? null : tex(tid + '/wall-' + areaId + '-' + k);
            return new THREE.MeshLambertMaterial(t ? { map: t } : { color: contrast ? '#000000' : (TRIM[areaId] || '#6a6a74') });
        });
        const batches = [new Batch(), new Batch()];
        const walled = new Set(edges.map(([c, d]) => c.x + ',' + c.y + ',' + d));
        for (const [c, d] of edges) {
            const e = edgeLine(c, d), ox = -e.out[0] * T, oz = -e.out[2] * T;
            // Along the wall from a to b; run on past an end unless the next cell in line has this wall too
            // (running on there would lay two paintings over each other).
            const ux = Math.sign(e.bx - e.ax), uz = Math.sign(e.bz - e.az);
            const ea = walled.has((c.x - ux) + ',' + (c.y - uz) + ',' + d) ? 0 : T;
            const eb = walled.has((c.x + ux) + ',' + (c.y + uz) + ',' + d) ? 0 : T;
            const ax = e.ax - ux * ea, az = e.az - uz * ea, bx = e.bx + ux * eb, bz = e.bz + uz * eb;
            const x0 = Math.min(ax, bx, ax + ox, bx + ox), x1 = Math.max(ax, bx, ax + ox, bx + ox);
            const z0 = Math.min(az, bz, az + oz, bz + oz), z1 = Math.max(az, bz, az + oz, bz + oz);
            // Mostly the first painting, some bays the second; fixed by position, so a level always looks the same.
            const k = (((c.x * 73856093) ^ (c.y * 19349663) ^ (d * 83492791)) >>> 0) % 100 < 36 ? 1 : 0;
            batches[k].box(x0, y0, z0, x1, height, z1, CELL, height);    // u: one painting per cell side; v: floor to ceiling
        }
        const edgeMat = contrast ? new THREE.LineBasicMaterial({ color: 0xffffff }) : null;
        batches.forEach((b, i) => {
            const m = b.mesh(mats[i]);
            if (!m) return;
            root.add(m);
            if (edgeMat) root.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 30), edgeMat));
        });
    }
    function railBox(batch, a, b, y, s) {
        const x0 = Math.min(a[0], b[0]) - s, x1 = Math.max(a[0], b[0]) + s, z0 = Math.min(a[1], b[1]) - s, z1 = Math.max(a[1], b[1]) + s;
        batch.box(x0, y - s, z0, x1, y + s, z1, 1, 1);
    }
    function ropeSeg(batch, x0, y0, z0, x1, y1, z1) {
        const s = 0.035;
        batch.box(Math.min(x0, x1) - s, Math.min(y0, y1) - s, Math.min(z0, z1) - s, Math.max(x0, x1) + s, Math.max(y0, y1) + s, Math.max(z0, z1) + s, 1, 1);
    }

    /** Where a fork's landmark stands: past the front corner, outside the path (decorator.js OUTSIDE). */
    function landmarkOutside(j) { return NMM.Decorator.landmarkSpot(j, NMM.Decorator.OUTSIDE); }

    /**
     * Outdoors on water, most things stand on a little jetty at pier height (as wide as they are): a plank top like
     * the pier's, timber sides and a pile at each corner going down into the water. (They were plain brown boxes
     * once.) Some things belong in the water and stand in it.
     */
    function groundFor(id, onWater, p, sid, floorMat, width) {
        if (!onWater || IN_WATER.some(w => id.endsWith('/' + w))) return 0;
        const s = Math.max(1.15, Math.min(2.6, (width || 2) * 0.55)), x = p.x * CELL, z = p.y * CELL;
        const x0 = x - s, x1 = x + s, z0 = z - s, z1 = z + s, top = pathY + 0.012;   // (over the pier's corner: no flicker)
        // The top: the pier's own planks (never a watery path surface).
        const wood = Object.keys(theme.surfaces).filter(k => theme.surfaces[k].group === 'wood');
        const topSid = theme.surfaces[sid] && theme.surfaces[sid].group === 'wood' ? sid : (wood.find(k => (area.surfaces || []).indexOf(k) >= 0) || wood[0]);
        const tb = new Batch();
        tb.quad([x0, top, z1], [x1, top, z1], [x1, top, z0], [x0, top, z0], [0, 1, 0],
            [x0 / FLOOR_TILE, -z1 / FLOOR_TILE], [x1 / FLOOR_TILE, -z1 / FLOOR_TILE], [x1 / FLOOR_TILE, -z0 / FLOOR_TILE], [x0 / FLOOR_TILE, -z0 / FLOOR_TILE]);
        root.add(tb.mesh(topSid ? floorMat(topSid) : new THREE.MeshLambertMaterial({ color: contrast ? '#3a3a3a' : '#b98a52' })));
        // Timber sides (a fascia board round the edge) and four piles.
        const wood2 = new THREE.MeshLambertMaterial({ color: contrast ? '#3a3a3a' : (TRIM[level.area] || '#6b4a2e') });
        const sb = new Batch();
        sb.box(x0, top - 0.32, z0 - 0.04, x1, top + 0.02, z0 + 0.04, 1, 1);
        sb.box(x0, top - 0.32, z1 - 0.04, x1, top + 0.02, z1 + 0.04, 1, 1);
        sb.box(x0 - 0.04, top - 0.32, z0, x0 + 0.04, top + 0.02, z1, 1, 1);
        sb.box(x1 - 0.04, top - 0.32, z0, x1 + 0.04, top + 0.02, z1, 1, 1);
        root.add(sb.mesh(wood2));
        const pile = new THREE.CylinderGeometry(0.13, 0.15, top + 0.9, 10);
        pile.translate(0, (top + 0.9) / 2 - 0.7, 0);
        const piles = new THREE.InstancedMesh(pile, wood2, 4), m4 = new THREE.Matrix4();
        [[x0 + 0.12, z0 + 0.12], [x1 - 0.12, z0 + 0.12], [x0 + 0.12, z1 - 0.12], [x1 - 0.12, z1 - 0.12]].forEach((q, i) => { m4.makeTranslation(q[0], 0, q[1]); piles.setMatrixAt(i, m4); });
        root.add(piles);
        return top;
    }

    /**
     * Scenery: props along the paths' edges (crates along a pier, lamps along a garden path) and, on land,
     * between the paths and round the maze (palms, rocks, trees), keeping clear of landmarks and scenes.
     */
    function buildScenery(lv, th, rnd, onWater, cellAt, placed, ceiling) {
        const ids = (th.areas[lv.area].props || []).filter(id => th.props && th.props[id]);
        if (!ids.length) return;
        const dens = density();
        const tid = th.id;
        const near = (x, y, r) => placed.some(p => Math.hypot(p.x - x, p.y - y) < r);
        const sightCells = new Set((lv.sights || []).map(s => G().key(s.x, s.y)));
        const tall = ids.filter(id => th.props[id].h > 3);
        // Indoors (a ceiling): only things that fit under it, against the passage walls.
        const small = ids.filter(id => th.props[id].h <= (ceiling ? ceiling - 0.6 : 3.4));
        // Along the paths: every few straight cells, one prop at the edge of the walkway (never at a fork).
        const routeCells = lv.segments.flatMap(s => s.cells);
        routeCells.forEach((c, i) => {
            const cell = cellAt.get(G().key(c.x, c.y));
            if (!cell || cell.kind !== 'path' || rnd() > 0.34 * dens || !small.length) return;
            const sides = [0, 1, 2, 3].filter(d => !cell.open[d] && !sightCells.has(G().key(c.x + G().DX[d], c.y + G().DY[d])));
            if (!sides.length) return;
            const d = sides[Math.floor(rnd() * sides.length)];
            const x = c.x + 0.5 + G().DX[d] * 0.33, y = c.y + 0.5 + G().DY[d] * 0.33;
            if (near(x, y, 0.6)) return;
            prop(tid, th, small[Math.floor(rnd() * small.length)], x, y, pathY, rnd);
            placed.push({ x: x, y: y });
        });
        if (ceiling) return;                      // indoors the space between passages is solid
        // Between and round the paths (land only, or things that belong in water): candidates near the paths are
        // likelier, and the total is capped (a big Hard maze could otherwise ask for 400+ cut-outs).
        const pool = onWater ? ids.filter(id => IN_WATER.indexOf('prop-' + id) >= 0) : ids;
        if (!pool.length) return;
        const reach = 4, cands = [];
        for (let gy = -reach; gy < lv.height + reach; gy++) {
            for (let gx = -reach; gx < lv.width + reach; gx++) {
                if (cellAt.has(G().key(gx, gy)) || sightCells.has(G().key(gx, gy))) continue;
                let dist = 9;
                for (let dy = -3; dy <= 3 && dist > 1; dy++) for (let dx = -3; dx <= 3; dx++) if (cellAt.has(G().key(gx + dx, gy + dy))) dist = Math.min(dist, Math.max(Math.abs(dx), Math.abs(dy)));
                const chance = dist === 1 ? 0.42 : dist === 2 ? 0.26 : dist === 3 ? 0.12 : 0.05;
                if (rnd() < chance) cands.push([gx, gy, dist]);
            }
        }
        for (let i = cands.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); const t = cands[i]; cands[i] = cands[k]; cands[k] = t; }
        const cap = Math.round(230 * dens);
        let n = 0;
        for (const [gx, gy, dist] of cands) {
            if (n >= cap) break;
            const x = gx + 0.25 + rnd() * 0.5, y = gy + 0.25 + rnd() * 0.5;
            if (near(x, y, 0.9)) continue;
            const tallPool = tall.filter(id => pool.indexOf(id) >= 0);
            const list = dist >= 2 && tallPool.length && rnd() < 0.5 ? tallPool : pool;
            prop(tid, th, list[Math.floor(rnd() * list.length)], x, y, 0, rnd);
            n++;
        }
    }
    function prop(tid, th, id, x, y, baseY, rnd) {
        const p = th.props[id], h = p.h * (0.88 + rnd() * 0.24);
        const b = cutout(tid + '/prop-' + id, x * CELL, y * CELL, h, { name: '', max: h * 1.6, y: baseY, bob: 0, prop: true });
        if (b && p.fx) fx(p.fx, x * CELL, y * CELL, baseY, b.h);
    }

    /**
     * A painted cut-out standing at (x, y, z), bottom on the ground, turning to face the camera. In Simple High
     * Contrast it is its picture too, in its own colours, with a white glow round its outline (glowOn): the main
     * things and characters show, with no background, and never as name plates. Never a name plate there:
     * one with no picture painted is a small white light (standIn). Scenery (o.prop) stays out of high contrast.
     */
    function cutout(id, x, z, height, o) {
        o = o || {};
        const size = artSize(id), t = contrast && o.prop ? null : art(id);
        let mesh, h = height, sh = null;
        if (t && size) {
            let w = height * size[0] / size[1];
            if (w > (o.max || 3)) { h *= (o.max || 3) / w; w = o.max || 3; }
            const geo = new THREE.PlaneGeometry(w, h);
            geo.translate(0, h / 2, 0);
            mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide }));
            // its shadow where it stands (o.shadow: false for none, as when hung up or in water; or the ground's y)
            if (o.shadow !== false) {
                sh = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ map: dot(), color: 0x000000, transparent: true, opacity: 0.36, depthWrite: false }));
                sh.rotation.x = -Math.PI / 2;
                sh.scale.set(w * 0.5, Math.max(0.35, w * 0.22), 1);
                sh.position.set(x, (typeof o.shadow === 'number' ? o.shadow : (o.y || 0)) + 0.02, z);
                root.add(sh);
            }
        } else if (o.prop) {
            return null;                          // no stand-in boxes for missing scenery
        } else if (contrast) {
            mesh = standIn();
        } else {
            mesh = label(o.name || '?', o.color || '#ffd84a');
            mesh.geometry.translate(0, 1.2, 0);
        }
        mesh.position.set(x, o.y || 0, z);
        root.add(mesh);
        // (sh: its shadow, moved with it when it walks: the keeper stepping aside)
        const b = { mesh: mesh, sh: sh, x: x, z: z, y: o.y || 0, h: h, face: o.face == null ? null : o.face, range: o.range || 0, bob: o.bob || 0, hop: 0, phase: Math.random() * 6.28 };
        billboards.push(b);
        if (contrast && t && size) glowOn(mesh);
        return b;
    }
    /** Simple High Contrast, where a picture was never painted: a small white light about chest high, softly haloed. */
    function standIn() {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        m.geometry.translate(0, 1.0, 0);
        const g = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: dot(), color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
        g.position.set(0, 1.0, -0.05);
        m.add(g);
        return m;
    }

    /**
     * Simple High Contrast: a clear white glow round a picture's outline, so it stands out on the black. Worked out from the picture's own outline once it has
     * loaded (glowTex), on a slightly larger plane just behind it: a child of the picture, so it turns, hops and moves
     * with it, and is made again when the picture changes (a happy picture). A picture whose pixels cannot be read
     * gets a soft white oval behind it instead. Waits in glowQ while the picture loads (moveHooks).
     */
    const glowQ = [];
    function glowOn(mesh) {
        if (!mesh || !mesh.material) return;
        const t = mesh.material.map;
        if (t && t.image && t.image.width) setGlow(mesh, t);
        else if (glowQ.indexOf(mesh) < 0) glowQ.push(mesh);
    }
    function setGlow(mesh, t) {
        const old = mesh.userData.glow;
        if (old) { mesh.remove(old); disposeTree(old); mesh.userData.glow = null; }
        const geo0 = mesh.geometry;
        if (!geo0 || !geo0.parameters || geo0.parameters.width == null) return;
        geo0.computeBoundingBox();
        const bb = geo0.boundingBox, w = bb.max.x - bb.min.x, h = bb.max.y - bb.min.y;
        let G = null;
        try { G = glowTex(t.image); } catch (e) { G = null; }
        const geo = G ? new THREE.PlaneGeometry(w * G.kx, h * G.ky) : new THREE.PlaneGeometry(w * 1.3, h * 1.18);
        geo.translate((bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, 0);
        const g = new THREE.Mesh(geo, new THREE.MeshBasicMaterial(G ? { map: G.tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }
            : { map: dot(), color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
        g.position.z = -0.03;                     // (just behind it, so the picture is drawn over its own glow)
        g.userData.glow = true;
        mesh.add(g);
        mesh.userData.glow = g;
    }
    /**
     * The glow for a picture (an <img>, or decoded pixels { data, width, height } as tools/shot.cjs gives): its outline
     * from its alpha at about 128 pixels across, then outward from it a thin dark line (so it also stands apart from
     * something white behind it), a solid white band and a soft white fade. { tex, kx, ky }: the texture and how much
     * bigger than the picture its plane is. null where its pixels cannot be read.
     */
    function glowTex(img) {
        if (!img || !img.width || !img.height || typeof document === 'undefined' || !document.createElement) return null;
        const N = 128, P = 11, iw = img.width, ih = img.height, k = N / Math.max(iw, ih);
        const gw = Math.max(8, Math.round(iw * k)), gh = Math.max(8, Math.round(ih * k)), W = gw + 2 * P, H = gh + 2 * P;
        const A = new Float32Array(gw * gh);
        if (img.data && img.data.length >= iw * ih * 4) {
            for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
                let s = 0;
                for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
                    const sx = Math.min(iw - 1, Math.floor((x + (i + 0.5) / 2) / k)), sy = Math.min(ih - 1, Math.floor((y + (j + 0.5) / 2) / k));
                    s += img.data[(sy * iw + sx) * 4 + 3];
                }
                A[y * gw + x] = s / (4 * 255);
            }
        } else {
            const c0 = document.createElement('canvas');
            c0.width = gw; c0.height = gh;
            const g0 = c0.getContext && c0.getContext('2d');
            if (!g0 || !g0.drawImage || !g0.getImageData) return null;
            g0.drawImage(img, 0, 0, gw, gh);
            const d = g0.getImageData(0, 0, gw, gh).data;
            for (let i = 0; i < gw * gh; i++) A[i] = d[i * 4 + 3] / 255;
        }
        // how far each pixel is from the picture's outline (pixels; two passes, diagonals at 1.41)
        const D = new Float32Array(W * H).fill(1e6);
        for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (A[y * gw + x] >= 0.6) D[(y + P) * W + x + P] = 0;
        const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 1e6 : D[y * W + x]);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const i = y * W + x;
            if (D[i]) D[i] = Math.min(D[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.41, at(x + 1, y - 1) + 1.41);
        }
        for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
            const i = y * W + x;
            if (D[i]) D[i] = Math.min(D[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.41, at(x - 1, y + 1) + 1.41);
        }
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const g = c.getContext && c.getContext('2d');
        if (!g || !g.putImageData) return null;
        const im = g.createImageData ? g.createImageData(W, H) : { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) }, px = im.data;
        const RING = 1.3, BAND = 3.4, FADE = P - 1;
        let any = false;
        for (let i = 0; i < W * H; i++) {
            const d = D[i];
            if (d === 0 || d > FADE) continue;              // (inside the picture: drawn over it anyway; too far out)
            any = true;
            if (d <= RING) { px[i * 4 + 3] = 255; continue; }
            const a = d <= BAND ? 1 : Math.pow(1 - (d - BAND) / (FADE - BAND), 1.6) * 0.9;
            px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 255; px[i * 4 + 3] = Math.round(a * 255);
        }
        if (!any) return null;
        g.putImageData(im, 0, 0);
        const tex2 = new THREE.CanvasTexture(c);
        tex2.colorSpace = THREE.SRGBColorSpace;
        tex2.userData.own = true;                 // (disposed with its glow: disposeTree)
        return { tex: tex2, kx: W / gw, ky: H / gh };
    }

    function sparkle(x, z) {
        const n = 14, pos = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { pos[i * 3] = x + (Math.random() - 0.5) * 1.2; pos[i * 3 + 1] = pathY + 0.3 + Math.random() * 1.2; pos[i * 3 + 2] = z + (Math.random() - 0.5) * 1.2; }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const m = new THREE.PointsMaterial({ size: 0.22, map: dot(), color: contrast ? 0xffffff : 0xfff0a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
        root.add(new THREE.Points(g, m));
        pulses.push({ mat: m, base: 0.7, amp: 0.3, speed: 3.1 });
    }

    // --- things that move: particle effects at objects ---------------------------------------------------

    /**
     * kind: spray (a fountain), stream (water pouring from a spout), drips, bubbles, steam, fire (embers and a
     * flicker), sparks, puffs (thruster gas), blowhole (a burst every few seconds). At (x, z) on a base y,
     * for an object h tall.
     */
    const FX = {
        spray:    { n: 40, color: 0xcfefff, size: 0.12, top: 0.65, life: 1.1 },
        stream:   { n: 40, color: 0xbfe6ff, size: 0.12, top: 0.55, life: 0.8 },
        drips:    { n: 8,  color: 0x9fd8ff, size: 0.09, top: 0.85, life: 1.0 },
        bubbles:  { n: 24, color: 0xd8f4ff, size: 0.11, top: 0.15, life: 1.6 },
        steam:    { n: 26, color: 0xffffff, size: 0.5,  top: 0.75, life: 2.4 },
        fire:     { n: 18, color: 0xffa040, size: 0.08, top: 0.55, life: 1.2 },
        sparks:   { n: 30, color: 0xfff0a0, size: 0.07, top: 0.5,  life: 0.5 },
        puffs:    { n: 20, color: 0xffffff, size: 0.35, top: 0.5,  life: 1.0 },
        blowhole: { n: 50, color: 0xe8f8ff, size: 0.16, top: 0.85, life: 1.4 },
        smoke:    { n: 10, color: 0xd8d8d8, size: 0.22, top: 0,    life: 3.4 },      // (a slow curl from a dragon's nostrils)
        globes:   { n: 12, color: 0xbfe8ff, size: 0.16, top: 0.75, life: 4.2 }       // (a fountain's water rising in floating globes)
    };
    function fx(kind, x, z, y, h) {
        const F = FX[kind];
        if (!F || contrast) return;
        const n = Math.max(4, Math.round(F.n * density()));
        const pos = new Float32Array(n * 3);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const m = new THREE.PointsMaterial({ size: F.size, map: dot(), color: F.color, transparent: true, opacity: kind === 'steam' || kind === 'puffs' || kind === 'smoke' ? 0.45 : 0.9, depthWrite: false, blending: kind === 'fire' || kind === 'sparks' ? THREE.AdditiveBlending : THREE.NormalBlending });
        const pts = new THREE.Points(g, m);
        pts.frustumCulled = false;
        root.add(pts);
        const seeds = Array.from({ length: n }, (_, i) => ({ t: (i / n) * F.life, a: Math.random() * 6.28, r: Math.random() }));
        emitters.push({ kind: kind, F: F, x: x, z: z, y: y, h: h, pts: pts, seeds: seeds });
        if (kind === 'fire') for (const b of billboards) if (Math.abs(b.x - x) < 0.01 && Math.abs(b.z - z) < 0.01) b.flicker = true;
    }
    function moveEmitters(dt) {
        for (const e of emitters) {
            const pos = e.pts.geometry.attributes.position, F = e.F, top = e.y + e.h * F.top;
            e.seeds.forEach((s, i) => {
                s.t += dt;
                if (s.t > F.life) { s.t -= F.life; s.a = Math.random() * 6.28; s.r = Math.random(); }
                const k = s.t / F.life;
                let px = e.x, py = top, pz = e.z;
                switch (e.kind) {
                    case 'spray': { const v = 0.6 + s.r * 0.5; px += Math.cos(s.a) * v * k * 0.8; pz += Math.sin(s.a) * v * k * 0.8; py = top + 1.6 * k - 2.6 * k * k; break; }
                    case 'stream': { px += Math.cos(s.a) * 0.06; pz += Math.sin(s.a) * 0.06; py = top - (top - e.y) * k * k; break; }
                    case 'drips': { py = k < 0.25 ? top : top - (top - e.y) * Math.min(1, ((k - 0.25) / 0.75) * ((k - 0.25) / 0.75) * 1.8); break; }
                    case 'bubbles': { px += Math.cos(s.a) * 0.4 * s.r + Math.sin(time * 3 + i) * 0.03; pz += Math.sin(s.a) * 0.4 * s.r; py = e.y + 0.1 + k * 0.9; break; }
                    case 'steam': { px += Math.cos(s.a) * 0.25 * k + Math.sin(time + i) * 0.08 * k; pz += Math.sin(s.a) * 0.25 * k; py = top + k * 1.6; break; }
                    case 'fire': { px += Math.cos(s.a) * 0.2 * k; pz += Math.sin(s.a) * 0.2 * k; py = top + k * 1.4; break; }
                    case 'sparks': { const v = 1.2 + s.r; px += Math.cos(s.a) * v * k; pz += Math.sin(s.a) * v * k; py = top + 0.8 * k - 2.2 * k * k; break; }
                    case 'puffs': { px += Math.cos(s.a) * 1.0 * k; pz += Math.sin(s.a) * 1.0 * k; py = top + 0.2 * k; break; }
                    case 'blowhole': { const burst = (time % 3.2) < 1.4; const v = 0.3 + s.r * 0.6; px += Math.cos(s.a) * v * k; pz += Math.sin(s.a) * v * k; py = burst ? top + 3.2 * k - 3.0 * k * k : -50; break; }
                    case 'smoke': { px += Math.cos(s.a) * 0.15 * k + Math.sin(time * 0.8 + i) * 0.1 * k; pz += Math.sin(s.a) * 0.15 * k; py = top + k * 1.1; break; }
                    case 'globes': { px += Math.cos(s.a) * 0.35 * k * (0.4 + s.r) + Math.sin(time * 1.3 + i) * 0.05; pz += Math.sin(s.a) * 0.35 * k * (0.4 + s.r) + Math.cos(time * 1.1 + i) * 0.05; py = top + k * 1.3; break; }
                }
                pos.setXYZ(i, px, py, pz);
            });
            pos.needsUpdate = true;
        }
    }

    /** Area particles drifting in the air. */
    const PARTS = {
        dust:       { n: 160, color: 0xffe2b0, size: 0.07, y: [0.3, 3.2], drift: [0.05, 0.02], wobble: 0.15 },
        motes:      { n: 140, color: 0xd8ecff, size: 0.06, y: [0.3, 3.2], drift: [0.04, 0.01], wobble: 0.12 },
        fireflies:  { n: 90,  color: 0xd8ff6a, size: 0.13, y: [0.4, 3.0], drift: [0.1, 0.05], wobble: 0.5, blink: true },
        drips:      { n: 70,  color: 0x9fd8ff, size: 0.06, y: [0, 6], fall: 2.6 },
        sparkles:   { n: 120, color: 0xffe080, size: 0.09, y: [0.2, 3.2], drift: [0.02, 0.02], wobble: 0.1, blink: true },
        stars:      { n: 220, color: 0xffffff, size: 0.5, y: [40, 140], drift: [0, 0], wobble: 0, blink: true, far: true },
        embers:     { n: 80,  color: 0xffa040, size: 0.08, y: [0, 5], rise: 0.5, wobble: 0.3 },
        butterflies:{ n: 40,  color: 0xffb0e0, size: 0.14, y: [0.6, 2.6], drift: [0.3, 0.1], wobble: 0.8 }
    };
    function buildParticles(kind) {
        const P = PARTS[kind];
        if (!P || contrast) return;
        const n = Math.round(P.n * density());
        const W = level.width * CELL, H = level.height * CELL;
        const pos = new Float32Array(n * 3), seed = [];
        for (let i = 0; i < n; i++) {
            const spread = P.far ? 2.5 : 1;
            pos[i * 3] = W / 2 + (Math.random() - 0.5) * W * spread;
            pos[i * 3 + 1] = P.y[0] + Math.random() * (P.y[1] - P.y[0]);
            pos[i * 3 + 2] = H / 2 + (Math.random() - 0.5) * H * spread;
            seed.push(Math.random() * 6.28);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const m = new THREE.PointsMaterial({ size: P.size, map: dot(), color: P.color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: !P.far });
        particles = new THREE.Points(g, m);
        particles.frustumCulled = false;
        particles.userData = { P: P, seed: seed, W: W, H: H };
        root.add(particles);
        if (P.blink) pulses.push({ mat: m, base: 0.75, amp: 0.25, speed: 1.7 });
    }

    // --- the highlighted way at a fork ------------------------------------------------------------------

    /** A glowing strip on the path leading out through the opening, and an arrow on its threshold. */
    function buildChoiceGlow() {
        const c = document.createElement('canvas');
        c.width = 64; c.height = 128;
        const g = c.getContext('2d');
        const grd = g.createLinearGradient(0, 128, 0, 0);
        grd.addColorStop(0, 'rgba(255,255,255,0.9)');
        grd.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grd; g.fillRect(0, 0, 64, 128);
        const gt = new THREE.CanvasTexture(c);
        const geo = new THREE.PlaneGeometry(CELL * 0.55, CELL * 1.25);
        geo.rotateX(-Math.PI / 2);
        geo.translate(0, 0, -CELL * 0.62);   // starts at the fork's middle and runs out through the opening
        glowStrip = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: gt, color: 0xffd700, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        glowStrip.visible = false;
        root.add(glowStrip);
        pulses.push({ mat: glowStrip.material, base: 0.36, amp: 0.12, speed: 2.4 });

        const shape = new THREE.Shape();
        shape.moveTo(0, 0.95); shape.lineTo(0.66, 0.15); shape.lineTo(0.25, 0.15); shape.lineTo(0.25, -0.75);
        shape.lineTo(-0.25, -0.75); shape.lineTo(-0.25, 0.15); shape.lineTo(-0.66, 0.15); shape.closePath();
        const ag = new THREE.ShapeGeometry(shape);
        ag.rotateX(-Math.PI / 2);
        arrow = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: 0xffd700, side: THREE.DoubleSide, fog: false }));
        arrow.visible = false;
        root.add(arrow);
    }

    /** Light up the way out of a stop's cell ({ x, y }) in direction d (0-3), or nothing (null). */
    function highlight(cell, d, color) {
        if (!glowStrip) return;
        if (!cell || d == null) { glowStrip.visible = false; arrow.visible = false; clearOfHighlight(); return; }
        const c = new THREE.Color(color || '#ffd700');
        glowStrip.material.color.copy(c);
        arrow.material.color.copy(c);
        const cx = (cell.x + 0.5) * CELL, cz = (cell.y + 0.5) * CELL;
        glowStrip.position.set(cx, pathY + 0.03, cz);
        glowStrip.rotation.y = -d * Math.PI / 2;
        glowStrip.visible = true;
        arrow.position.set(cx + G().DX[d] * CELL * 0.4, pathY + 0.05, cz + G().DY[d] * CELL * 0.4);
        arrow.rotation.y = -d * Math.PI / 2;
        arrow.visible = true;
        clearOfHighlight();
    }
    /** Guided's arrows give way to the highlight's arrow at a fork: none lies under it while it shows (arrows never
     *  overlap). */
    function clearOfHighlight() {
        if (!trailNow || !trailNow.group) return;
        const on = !!(arrow && arrow.visible), R = CELL * 0.33;
        for (const m of trailNow.group.children) m.visible = !on || Math.hypot(m.position.x - arrow.position.x, m.position.z - arrow.position.z) > R;
    }

    /** A dead-end character (or the chest) hops when you reach it: end is one of level.ends. */
    function hop(end) { for (const b of billboards) if (end && (b.gag === end || b.chest === end)) b.hop = 1; }

    // --- every frame -------------------------------------------------------------------------------------

    // --- walking out through a way in or out, and in through one ---------------------------------------------
    // Going back: Turn Around at a start takes you back the way you came, for example back across the beach to the
    // ship (and big scene changes are journeys, not cuts). The kit gives each
    // way in and out a path for your feet (js/render/kit.js endPath: up the ladder through the hatch, down the sand
    // toward the boat, up the steps into the daylight, through the doors into the lit hall); walkOut follows it from
    // where you stand, the view turning the way you go, and calls o.then just before the end (main.js fades and
    // goes on); walkIn follows it backwards into the maze and ends exactly where the walk starts. setPose gives way
    // to it while it runs.
    let journey = null;
    const CLIMB = 1.0;                       // metres a second up or down a ladder
    /** The legs of a path: time each, and the way the view looks along it. */
    function legsOf(pts, pace, yaw0) {
        const legs = [];
        let yaw = yaw0;
        for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1], b = pts[i], h = Math.hypot(b.x - a.x, b.z - a.z), dy = b.y - a.y;
            const climb = Math.abs(dy) > 1.2 * h && Math.abs(dy) > 0.3;
            if (!climb && h > 0.05) yaw = Math.atan2(b.x - a.x, -(b.z - a.z));
            const pitch = climb ? (dy > 0 ? 0.55 : -0.25) : Math.max(-0.3, Math.min(0.22, Math.atan2(dy, Math.max(0.01, h)) * 0.45));
            legs.push({ a: a, b: b, h: h, dt: climb ? Math.abs(dy) / CLIMB : Math.hypot(h, dy) / pace, yaw: yaw, pitch: pitch, climb: climb });
        }
        return legs;
    }
    const turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
    /** A start's or exit's way out ('start' | 'exit'), or null where the kit made none (no 3D, an old place). */
    function wayPath(which) {
        const s = kitInfo && kitInfo.spots ? kitInfo.spots[which] : null;
        return s && s.path && s.path.length ? s.path : null;
    }
    /**
     * Walk out through the way in or out from where the view is now. o.speed: cells a second (the walk speed);
     * o.then: called once, o.lead seconds before the end (default 0.45). Returns how long it takes (seconds), or false
     * when there is nothing to walk.
     */
    function walkOut(which, o) {
        o = o || {};
        const P = wayPath(which);
        if (!camera || !P) return false;
        lookBack = null;                           // (walking on ends a look back at the gathering)
        const pace = Math.max(1.2, (o.speed || 0.42) * CELL * 1.1);
        const here = { x: camera.position.x, y: camera.position.y - EYE, z: camera.position.z };
        const yaw0 = -camera.rotation.y, pts = [here].concat(P.map(p => ({ x: p.x, y: p.y, z: p.z })));
        const legs = legsOf(pts, pace, yaw0);
        const T = legs.reduce((s, l) => s + l.dt, 0);
        journey = { legs: legs, T: T, t: 0, yaw: yaw0, pitch: camera.rotation.x, inward: false, then: o.then || null, lead: o.lead != null ? o.lead : leadOf(legs, T, P.fade), fired: false, bob: 0, stride: null, last: here };
        return Math.max(0.1, T);                 // (how long it takes, seconds)
    }
    /**
     * How long before the end of a walk the light should start to come: when `fade` metres of it are left (the path's
     * own, js/render/kit.js endPath; a doorway's light or a door must never fill the view as a flat panel). The walk
     * eases in (journeyPose), so the moment is found by stepping back from the end.
     */
    function leadOf(legs, T, fade) {
        if (fade == null || !(T > 0)) return 0.45;
        const lenOf = l => l.climb ? Math.abs(l.b.y - l.a.y) : Math.hypot(l.h, l.b.y - l.a.y);
        const left = s => { let r = 0, acc = 0; for (const l of legs) { const a = Math.max(0, Math.min(l.dt, s - acc)); r += lenOf(l) * (1 - (l.dt > 0 ? a / l.dt : 1)); acc += l.dt; } return r; };
        const A = 0.22, ramp = q => q < A ? q * q / (2 * A) / (1 - A / 2) : (q - A / 2) / (1 - A / 2);
        let t = T;
        while (t > 0 && left(ramp(t / T) * T) < fade) t -= 0.02;
        return Math.max(0.3, T - Math.max(0, t));
    }
    /**
     * Walk in through the way in or out, ending where the walk begins: pos (cells) and yaw as the walker has them.
     * done is called at the end. Returns false when there is nothing to walk.
     */
    function walkIn(which, pos, yaw, o) {
        o = o || {};
        const P = wayPath(which);
        if (!camera || !P) return false;
        const pace = Math.max(1.2, (o.speed || 0.42) * CELL * 1.1);
        const end = { x: pos.x * CELL, y: pathY, z: pos.y * CELL };
        const pts = P.slice().reverse().map(p => ({ x: p.x, y: p.y, z: p.z })).concat([end]);
        // (from the far end facing in: the first leg's way, or the walk's own)
        const f = pts[1] || end, yaw0 = Math.hypot(f.x - pts[0].x, f.z - pts[0].z) > 0.05 ? Math.atan2(f.x - pts[0].x, -(f.z - pts[0].z)) : yaw;
        const legs = legsOf(pts, pace, yaw0);
        const T = legs.reduce((s, l) => s + l.dt, 0);
        journey = { legs: legs, T: T, t: 0, yaw: yaw0, pitch: 0, inward: true, endYaw: yaw, then: o.done || null, lead: 0, fired: false, bob: 0, stride: null, last: pts[0] };
        journeyPose(0);
        return true;
    }
    /** Whether a walk through a way in or out is under way. */
    function walkingThrough() { return !!journey; }
    const LOOK_AHEAD = 1.4;                 // metres on along a walk through a way that the view looks toward
    /** The way to the point LOOK_AHEAD metres on along the walk from p (on leg i), over the ground (not up a ladder);
     *  `or` where that point is too near to say (the walk's end). */
    function aheadYaw(J, i, p, or) {
        let rest = LOOK_AHEAD, a = p, q = null;
        for (let j = i; j < J.legs.length; j++) {
            const L = J.legs[j];
            if (L.climb) break;
            const d = Math.hypot(L.b.x - a.x, L.b.z - a.z);
            if (d >= rest) { const t = rest / d; q = { x: a.x + (L.b.x - a.x) * t, z: a.z + (L.b.z - a.z) * t }; break; }
            rest -= d; a = L.b; q = L.b;
        }
        if (!q) return or;
        const dx = q.x - p.x, dz = q.z - p.z;
        return Math.hypot(dx, dz) > 0.3 ? Math.atan2(dx, -dz) : or;
    }
    /** The view on the journey, dt seconds on. */
    function journeyPose(dt) {
        const J = journey;
        J.t = Math.min(J.T, J.t + dt);
        const k = J.T > 0 ? J.t / J.T : 1, A = 0.22;
        // (speeding up from a standstill; walking in, slowing to one at the end)
        const ramp = q => q < A ? q * q / (2 * A) / (1 - A / 2) : (q - A / 2) / (1 - A / 2);
        const e = J.inward ? 1 - ramp(1 - k) : ramp(k);
        let s = e * J.T, i = 0;
        while (i < J.legs.length - 1 && s > J.legs[i].dt) { s -= J.legs[i].dt; i++; }
        const L = J.legs[i], f = L && L.dt > 0 ? Math.min(1, s / L.dt) : 1;
        const p = L ? { x: L.a.x + (L.b.x - L.a.x) * f, y: L.a.y + (L.b.y - L.a.y) * f, z: L.a.z + (L.b.z - L.a.z) * f } : J.last;
        // (the view looks where the walk is going, a little way on along it, so a turn round a corner shows before the
        // corner and the walk never goes face first at the wall beyond it into the light: you never walk into a brick
        // wall to enter a new maze; up a ladder it keeps facing the ladder)
        if (L) { J.yaw = turnTo(J.yaw, L.climb ? L.yaw : aheadYaw(J, i, p, L.yaw), Math.min(1, dt * 4)); J.pitch += (L.pitch - J.pitch) * Math.min(1, dt * 3); }
        // walking in, the view comes round to the walk's own way, level, by the end
        let yaw = J.yaw, pitch = J.pitch;
        if (J.inward) { const w = Math.max(0, Math.min(1, (k - 0.55) / 0.45)), ww = w * w * (3 - 2 * w); yaw = turnTo(yaw, J.endYaw, ww); pitch *= 1 - ww; }
        // a footstep at each stride on the ground (not on a ladder); the stride bobs as walking does
        const moved = Math.hypot(p.x - J.last.x, p.z - J.last.z);
        J.last = p;
        if (L && !L.climb) {
            J.bob += moved * 2.6;
            const st = Math.floor((J.bob - 1.5 * Math.PI) / (2 * Math.PI));
            if (J.stride !== null && st !== J.stride && NMM.Audio && NMM.Audio.footstep) NMM.Audio.footstep(Math.cos(J.bob * 0.5) < 0 ? -1 : 1);
            J.stride = st;
        }
        const by = calm ? 0 : Math.sin(J.bob) * 0.03 * (J.inward ? 1 - k : 1);
        camera.position.set(p.x, p.y + EYE + by, p.z);
        camera.rotation.set(pitch, -yaw, 0, 'YXZ');
        if (!J.fired && J.t >= J.T - J.lead) { J.fired = true; if (J.then) J.then(); }
        // (walked in: the walk takes over from here, where it stands)
        if (J.inward && J.t >= J.T && journey === J) journey = null;
    }

    // (No arrival swoop: a maze starts with you standing in it at eye level. The slow drop and hover forward from over
    // the walls each time was taken out.)

    /**
     * The walk stopped beside the room at niche (x, y) to look in (js/main.js lookInto): the glance toward it so far is
     * handed over to the look (js/game/look.js peer, from where the view already is, so nothing jumps), and that room
     * is not glanced at again on the way past it. Returns the glance (radians, + right).
     */
    let glanceSkip = null;
    function takeGlance(x, y) { const g = glance; glance = 0; glanceSkip = x + ',' + y; return g; }

    /** Where you stand and face; lookYaw / lookTilt: the view's turn (+ right) and tilt from the look round. */
    function setPose(pos, yaw, walking, dt, lookYaw, lookTilt) {
        if (!camera) return;
        dt = dt || 0;
        if (journey) { journeyPose(dt); return; }
        let want = 0;
        if (!calm && level && level.sights && walking) {
            let best = null, bd = 1e9;
            const fx0 = Math.sin(yaw), fy0 = -Math.cos(yaw);
            for (const s of level.sights) {
                const dx = s.x + 0.5 - pos.x, dy = s.y + 0.5 - pos.y, d = Math.hypot(dx, dy);
                // (not the room just looked into, until it is behind you: takeGlance)
                if (glanceSkip === s.x + ',' + s.y) { if (d > 2.4) glanceSkip = null; continue; }
                const ahead = dx * fx0 + dy * fy0;
                // (from about two cells before its doorway until just past it, when the wall hides it again)
                if (d < 2.3 && ahead > -0.45 && d < bd) { bd = d; best = { dx: dx, dy: dy }; }
            }
            if (best) {
                const rel = Math.atan2(best.dx, -best.dy) - yaw;
                const a = Math.atan2(Math.sin(rel), Math.cos(rel));
                const k = Math.max(0, Math.min(1, (2.3 - bd) / 1.0));
                want = Math.max(-GLANCE_MAX, Math.min(GLANCE_MAX, a * GLANCE_GAIN)) * k;
            }
        }
        glance += (want - glance) * Math.min(1, dt * GLANCE_RATE);
        // (the stride runs on in Calm too, for the footsteps: only the camera keeps still)
        if (walking && lastPos) bob += Math.hypot(pos.x - lastPos.x, pos.y - lastPos.y) * CELL * 2.6;
        lastPos = { x: pos.x, y: pos.y };
        // A footstep at the low point of each stride, left and right in turn (js/audio/audio.js footstep).
        const k = Math.floor((bob - 1.5 * Math.PI) / (2 * Math.PI));
        if (stride !== null && k !== stride && walking && NMM.Audio && NMM.Audio.footstep) NMM.Audio.footstep(Math.cos(bob * 0.5) < 0 ? -1 : 1);
        stride = k;
        const by = calm ? 0 : Math.sin(bob) * 0.03, bx = calm ? 0 : Math.cos(bob * 0.5) * 0.015;
        // A slight lean into a turn as you walk round a corner, a degree or two (none in Calm, none turning on the spot
        // at a stop).
        const turning = walking && lastYaw !== null && dt > 0 ? Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw)) / dt : 0;
        lastYaw = yaw;
        lean += ((calm ? 0 : Math.max(-LEAN_MAX, Math.min(LEAN_MAX, -turning * LEAN_GAIN))) - lean) * Math.min(1, dt * 5);
        camera.position.set(pos.x * CELL + Math.cos(yaw) * bx, pathY + EYE + by, pos.y * CELL + Math.sin(yaw) * bx);
        camera.rotation.set(lookTilt || 0, -(yaw + glance + (lookYaw || 0)), lean, 'YXZ');
        if (unlock) unlockPose(dt);                // (the key and the gate: the view leans in to the lock, unlockGate)
        if (lookBack) lookBackPose(dt);            // (the last way out: a look back at everyone cheering, lookBackAt)
    }

    function update(dt) {
        if (!root) return;
        time += dt;
        if (kitInfo && kitInfo.tick) kitInfo.tick(dt);
        const cx = camera.position.x, cz = camera.position.z;
        for (const b of billboards) {
            let a = Math.atan2(cx - b.x, cz - b.z);
            if (b.face != null) {
                let d = a - b.face;
                d = Math.atan2(Math.sin(d), Math.cos(d));
                a = b.face + Math.max(-b.range, Math.min(b.range, d));
            }
            b.mesh.rotation.y = a;
            let s = 1 + (calm ? 0 : Math.sin(time * 1.6 + b.phase) * b.bob);
            if (b.flicker) s *= 1 + Math.sin(time * 17 + b.phase) * 0.012 + Math.sin(time * 9.3) * 0.01;
            b.mesh.scale.set(1 / Math.sqrt(s), s, 1);
            if (b.hop > 0) { b.hop = Math.max(0, b.hop - dt * 1.6); b.mesh.position.y = b.y + Math.sin((1 - b.hop) * Math.PI) * (b.hopH != null ? b.hopH : 0.45) * (calm ? 0.4 : 1); }
            // (a balloon or a jellyfish drifting slowly up and down; still when calm)
            else if (b.float) b.mesh.position.y = b.y + (calm ? 0 : Math.sin(time * 0.7 + b.phase) * b.float);
        }
        moveHooks(dt);
        if (portal) posePortal(dt);
        for (const p of pulses) p.mat.opacity = Math.max(0, Math.min(1, p.base + Math.sin(time * p.speed) * p.amp));
        for (const t of water) { t.offset.x = time * 0.02; t.offset.y = Math.sin(time * 0.4) * 0.03; }
        if (arrow && arrow.visible) arrow.position.y = pathY + 0.05 + (calm ? 0 : Math.abs(Math.sin(time * 2.4)) * 0.06);
        if (particles) moveParticles(dt);
        if (emitters.length) moveEmitters(dt);
        if (movers.length) moveSights(dt);         // (the travel scenes' moving parts, the dragon's hiccups)
        for (const p of lmMoving) p.tick(time, dt, calm);     // (the landmarks' moving parts: lmMotion, kit spots.lmParts)
        if (NMM.Life && NMM.Life.tick) NMM.Life.tick(dt, time, camera.position);
    }

    function moveParticles(dt) {
        const u = particles.userData, P = u.P, pos = particles.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const s = u.seed[i];
            let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
            if (P.fall) { y -= P.fall * dt; if (y < 0) y = P.y[1]; }
            else if (P.rise) { y += P.rise * dt; x += Math.sin(time + s) * P.wobble * dt; if (y > P.y[1]) y = P.y[0]; }
            else {
                x += ((P.drift ? P.drift[0] : 0) + Math.sin(time * 0.7 + s) * P.wobble) * dt;
                z += ((P.drift ? P.drift[1] : 0) + Math.cos(time * 0.6 + s * 1.3) * P.wobble) * dt;
                y += Math.sin(time * 0.9 + s * 2) * P.wobble * 0.3 * dt;
            }
            if (x > u.W * 1.3) x -= u.W * 1.6;
            if (x < -u.W * 0.3) x += u.W * 1.6;
            pos.setXYZ(i, x, y, z);
        }
        pos.needsUpdate = true;
    }

    // --- the errand's things in the 3D view ------------------------------------------------------------------------
    // main.js calls each hook after every build and again as things change. Each is safe before a build, without WebGL
    // and in Node (nothing to do), does nothing new when called again the same, and starts empty with every build (so a
    // rebuild shows things as they are, with no animation). None of them is drawn on the map (it shows the way out,
    // never the things in the maze).

    let gate = null, keeper = null, trailNow = null, bubbleT = null;
    const wants = new Map(), finds = new Map(), fading = [], stands = new Map();
    const happyQ = [];                         // happy pictures waiting for their picture to load (swapHappy)
    function resetHooks() { party = []; lookBack = null; portal = null; unlock = null; gate = null; keeper = null; trailNow = null; wants.clear(); finds.clear(); fading.length = 0; stands.clear(); happyQ.length = 0; glowQ.length = 0; shapeCache = null; keeperMemo = null; glanceSkip = null; }
    const HDX = [0, 1, 0, -1], HDY = [-1, 0, 1, 0];
    const smooth = t => t * t * (3 - 2 * t);
    const lightAt = (x, z) => (!contrast && kitInfo ? kitInfo.light(x, 1.3, z) : [1, 1, 1]);
    /** A plain material lit like the cut-outs where it stands (the maze kit bakes its light: nothing else lights it). */
    function litMat(color, x, z, o) {
        const m = new THREE.MeshBasicMaterial(Object.assign({ color: color }, o || {})), c = lightAt(x, z);
        m.color.multiply(new THREE.Color(c[0], c[1], c[2]));
        return m;
    }
    function drop(obj) { if (!obj) return; if (obj.parent) obj.parent.remove(obj); disposeTree(obj); }
    function dropBillboard(b) {
        if (!b) return;
        const i = billboards.indexOf(b);
        if (i >= 0) billboards.splice(i, 1);
        drop(b.mesh); drop(b.sh);
    }
    /** A picture's URL (an id such as 'pirate/item-coin' is taken too) and its [w, h], when it is painted. */
    function picOf(url) {
        const ext = (NMM.ArtIndex && NMM.ArtIndex.ext) || 'png';
        if (!/\.\w+$/.test(url)) url = 'assets/art/' + url + '.' + ext;
        const id = url.replace(/^.*assets\/art\//, '').replace(/\.\w+$/, ''), sz = artSize(id);
        return { url: url, size: sz, tex: sz ? loadTex(url, false) : null };
    }

    /**
     * The way out shut (an errand not done yet; data/errands.js exit.bar: what holds it shut) or open, across its
     * opening (js/render/kit.js spots.gate). 'gate': iron gates with a lock, swinging open on their hinges (out through
     * an archway or between gateposts, where there is room beyond; in, where the way out stands against the far
     * wall). 'door': wooden doors, the same way. 'stone': one stone slab with a round hole in it (where the coconut
     * goes), sinking into the ground with a rumble. 'bars' (a portcullis) and 'shutter' (a metal shutter): lifting up
     * into the roof, or under the open sky sinking into the ground. 'dark': the way on pitch dark, the dark lifting.
     * 'portal': nothing across the opening; the ancient portal itself (buildPortal) sleeps, dark and still, its socket
     * empty, until the stone arrives and its swirl spins up (posePortal). Over about a second, eased (things move whole and never warp); as it is straight after a build. Wood, stone and
     * metal are the place's own (assets/tex/<theme>/mat-*), lit where they stand. kind: 'gate' unless said.
     */
    function setWayOutShut(shut, kind) {
        shut = !!shut;
        const g = kitInfo && kitInfo.spots && kitInfo.spots.gate;
        if (!root || !g) return;
        if (!gate) {
            if (!shut) return;
            gate = makeGate(g, kind || 'gate');
            poseGate();
            return;
        }
        gate.want = shut ? 1 : 0;
    }
    function makeGate(g, kind) {
        const d = g.dir, px = -HDY[d], pz = HDX[d], y0 = g.y != null ? g.y : 0;
        const grp = new THREE.Group();
        grp.position.set(g.x, y0, g.z);
        grp.rotation.y = Math.atan2(-pz, px);              // local x along the opening, local -z on out through it
        root.add(grp);
        // (under a roof a portcullis or a shutter lifts up into it; under the open sky, where it would rise into the
        // air over the wall, it sinks down into the ground)
        const G = { grp: grp, kind: kind, g: g, leaves: [], dirs: [], open: 1.45, lift: false, veil: null, lock: null, spill: null, y0: y0, h: g.h, k: 1, want: 1, up: area && area.look && area.look.outdoor ? -1 : 1 };
        // (the ancient portal asleep: the portal itself shows it, its swirl waking as this opens: posePortal)
        if (kind === 'portal') return G;
        if (kind === 'dark') {
            // pitch dark beyond: a black the light lifts (a lantern, a candlestick)
            const veil = new THREE.Mesh(new THREE.PlaneGeometry(g.w, g.h), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.94, depthWrite: false, fog: false, side: THREE.DoubleSide }));
            veil.position.set(0, g.h / 2, -0.05);
            // (drawn after the way's own warm glow, doorGlow's halo, so that dark is dark until the light lifts it;
            // anything standing in front of it still shows: the cut-outs write depth)
            veil.renderOrder = 5;
            grp.add(veil);
            G.veil = veil;
            return G;
        }
        // (the golden archway's gates are gold, their lock a darker gold: js/render/kit.js spots.gate.gild)
        const gold = kind === 'gate' && !!g.gild;
        const colour = { door: 0x6a4a2e, stone: 0x8a8478, shutter: 0x9aa4b2 }[kind] || (gold ? 0xe0ac40 : 0x4a4038);
        // (wood, stone or metal as the place has it, lit where it stands; a plain colour where it has none)
        const surface = { door: ['mat-darkwood', 'mat-planks', 'mat-crate'], stone: ['mat-stone', 'mat-quaystone', 'mat-alienstone', 'mat-towerstone'], shutter: ['mat-metal', 'mat-panels'] }[kind] || [];
        const sid = contrast || !theme ? null : surface.map(s => theme.id + '/' + s).find(hasTex), T = sid ? tex(sid) : null;
        const mat = litMat(contrast || T ? 0xffffff : colour, g.x, g.z, T ? { map: T } : undefined), iron = litMat(contrast ? 0xffffff : gold ? 0x9a6a1e : 0x2a2622, g.x, g.z);
        const bw = 0.05, solid = kind === 'door' || kind === 'stone' || kind === 'shutter', thick = kind === 'stone' ? 0.16 : kind === 'door' ? 0.07 : 0.05;
        // (round-topped in a round archway)
        const top = u => (g.arch ? g.h - g.arch + Math.sqrt(Math.max(0, g.arch * g.arch - u * u)) : g.h) - 0.03;
        const rails = [0.16, Math.min(g.h - 0.3, g.arch ? g.h - g.arch - 0.08 : g.h * 0.55)].concat(g.arch ? [] : [g.h - 0.1]);
        // One leaf from u0 to u1 along the opening, hung on its hinge at u = hinge: bars and rails; or planks up to the
        // opening's top (a door with iron straps across it, a stone gate, a shutter with its ribs).
        const leaf = (u0, u1, hinge) => {
            // (planks, ribs and bars every 16 cm; a stone slab in two or three great blocks)
            const B = new Batch(), S2 = solid ? new Batch() : null, n = Math.max(2, Math.round((u1 - u0) / (kind === 'stone' ? 0.5 : 0.16)));
            if (solid) {
                for (let i = 0; i < n; i++) {
                    const a = u0 + (u1 - u0) * i / n, b = u0 + (u1 - u0) * (i + 1) / n;
                    B.box(a - hinge + 0.004, 0.02, -thick / 2, b - hinge - 0.004, Math.min(top(a), top(b)), thick / 2, 1);
                }
                const across = kind === 'shutter' ? [0.4, 0.9, 1.4, 1.9, 2.4].filter(y => y < g.h - 0.25) : kind === 'door' ? [0.35, g.h * 0.5, Math.min(g.h - 0.35, (g.arch ? g.h - g.arch : g.h) - 0.35)] : [];
                for (const y of across) S2.box(u0 - hinge, y - 0.035, -thick / 2 - 0.012, u1 - hinge, y + 0.035, thick / 2 + 0.012, 1);
            } else {
                for (let i = 0; i <= n; i++) {
                    const u = u0 + (u1 - u0) * i / n;
                    B.box(u - hinge - bw / 2, 0.02, -bw / 2, u - hinge + bw / 2, top(u), bw / 2, 1);
                }
                for (const y of rails) B.box(u0 - hinge, y - 0.03, -bw * 0.8, u1 - hinge, y + 0.03, bw * 0.8, 1);
            }
            const pivot = new THREE.Group();
            pivot.position.x = hinge;
            pivot.add(B.mesh(mat));
            const sm = S2 ? S2.mesh(iron) : null;
            if (sm) pivot.add(sm);
            grp.add(pivot);
            return pivot;
        };
        const w = g.w / 2 - 0.02;
        if (kind === 'bars' || kind === 'shutter' || kind === 'stone') {
            // one piece that lifts (or sinks) out of the way. A stone gate is one slab that sinks into the ground,
            // rumbling (data/errands.js: "the gate rumbles open"); swung open, its two leaves stood about beside the
            // way out like boards.
            G.leaves.push(leaf(-w, w, 0));
            G.lift = true;
            if (kind === 'stone') {
                G.up = -1;
                G.rumble = true;
                // the round hole the size of a coconut, at chest height where what opens it arrives (screenOf('gate')):
                // dark inside, its worn edge round it
                const hy = Math.min(1.2, g.h * 0.5), fz = thick / 2;
                const edge = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.155, 28), litMat(contrast ? 0xffffff : 0x5e5a50, g.x, g.z));
                edge.position.set(0, hy, fz + 0.004);
                const hole = new THREE.Mesh(new THREE.CircleGeometry(0.12, 28), new THREE.MeshBasicMaterial({ color: 0x0e0b08 }));
                hole.position.set(0, hy, fz + 0.005);
                G.leaves[0].add(edge, hole);
            }
            return G;
        }
        const beyond = !!(g.arch || g.swing || (!g.frame && (kitInfo.exitStyle === 'open' || kitInfo.exitStyle === 'built')));
        G.leaves.push(leaf(-w, -0.01, -w), leaf(0.01, w, w));
        G.dirs = beyond ? [1, -1] : [-1, 1];
        if (kind === 'gate') {
            // the lock, on the right leaf where they meet, at hand height: an iron box, its keyhole on your side
            const L = G.leaves[1], lu = 0.1 - w, ly = Math.min(1.05, g.h * 0.45);
            const box = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.09), iron);
            box.position.set(lu, ly, 0);
            L.add(box);
            const hole = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.06, 0.01), new THREE.MeshBasicMaterial({ color: 0x000000 }));
            hole.position.set(lu, ly - 0.02, 0.05);
            L.add(hole);
            G.lock = { leaf: L, u: lu, y: ly };
        }
        return G;
    }
    function poseGate() {
        const e = smooth(gate.k);
        if (gate.veil) { gate.veil.material.opacity = 0.94 * e; gate.veil.visible = gate.k > 0.001; }
        else if (gate.lift) {
            gate.grp.position.y = gate.y0 + gate.up * (1 - e) * (gate.h + 0.2);
            gate.grp.visible = gate.k > 0.001;
            // (a stone gate shakes a little as it rumbles down; still when calm, and once it has stopped)
            if (gate.rumble) gate.leaves[0].position.x = !calm && gate.k !== gate.want ? Math.sin(time * 47) * 0.012 : 0;
        }
        else gate.leaves.forEach((L, i) => { L.rotation.y = gate.dirs[i] * (1 - e) * gate.open; });
        // (the light spilling in as it opens, settling to a glow once it is open)
        if (gate.spill) gate.spill.material.opacity = (1 - e) * (gate.k > 0.02 ? 0.5 : 0.32);
    }
    /**
     * The ancient portal (the space ruins: kit.portal), built here instead of its picture, standing against the far
     * wall: a carved stone ring on a low step, glowing studs round it, a socket at its top, and inside it the swirl,
     * two layers turning against each other over a deep glow. Asleep (data/errands.js exit.bar 'portal': it needs its
     * stone) it is a dark disc in a ring with dark studs, the socket empty and nothing moving; as the stone arrives it
     * is set in its socket and the swirl spins up (posePortal, with the gate's k: setWayOutShut, unlockGate). Nothing
     * is ever frozen: the swirl is either still and asleep, before the portal stone, or turning.
     */
    let portal = null;
    function buildPortal(e, P) {
        const R = Math.max(0.9, Math.min(1.3, (e.h - 0.5) / 2, e.w / 2 - 0.25)), cy = 0.3 + R + 0.06;
        const grp = new THREE.Group();
        grp.position.set(e.x, e.y != null ? e.y : pathY, e.z);
        grp.rotation.y = e.face;                                   // (its face toward the square)
        root.add(grp);
        const T = P.ring && hasTex(P.ring) ? tex(P.ring) : null, rock = litMat(T ? 0xffffff : 0x8a7aa0, e.x, e.z, T ? { map: T } : undefined);
        // (a little over a kerb as high as it, along the wall behind: level with it, their tops showed through each other)
        const step = new THREE.Mesh(new THREE.BoxGeometry(2 * R + 0.8, 0.32, 0.8), rock);
        step.position.set(0, 0.16, 0.05);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.2, 14, 56), rock);
        ring.position.set(0, cy, 0);
        grp.add(step, ring);
        // (studs round it, all but the top, where the socket is)
        const studM = new THREE.MeshBasicMaterial({ color: P.glow || '#7ff0e0' });
        for (let i = 1; i < 8; i++) {
            const a = Math.PI / 2 + i * Math.PI / 4, s = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), studM);
            s.position.set(Math.cos(a) * R, cy + Math.sin(a) * R, 0.17);
            grp.add(s);
        }
        const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 18), new THREE.MeshBasicMaterial({ color: 0x0c0810 }));
        sock.rotation.x = Math.PI / 2;
        sock.position.set(0, cy + R, 0.18);
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshBasicMaterial({ color: P.stone || '#ff8ae0' }));
        gem.position.set(0, cy + R, 0.24);
        grp.add(sock, gem);
        // the swirl over a deep glow (dark when it sleeps), and its light round it
        const film = new THREE.Mesh(new THREE.CircleGeometry(R - 0.1, 56), new THREE.MeshBasicMaterial({ color: P.dark || '#140c22' }));
        film.position.set(0, cy, -0.02);
        const swirl = (k, z) => {
            const m = new THREE.Mesh(new THREE.CircleGeometry(R - 0.1, 56), new THREE.MeshBasicMaterial({ map: swirlTex(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
            m.position.set(0, cy, z);
            m.scale.set(k, Math.abs(k), 1);
            return m;
        };
        const A = swirl(1, 0.01), B = swirl(-0.8, 0.03);
        const glowM = new THREE.MeshBasicMaterial({ map: bloomTex(), color: P.glow || '#7ff0e0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(R * 3.4, R * 3.4), glowM);
        glow.position.set(0, cy, 0.12);
        grp.add(film, A, B, glow);
        portal = { grp: grp, A: A, B: B, film: film, gem: gem, studM: studM, glowM: glowM, R: R, cy: cy, spin: 0,
            on: new THREE.Color(P.glow || '#7ff0e0'), off: new THREE.Color('#2a3440'), deep: new THREE.Color(P.deep || '#1c2a5a'), dark: new THREE.Color(P.dark || '#140c22') };
        posePortal(0);
    }
    /** The portal, dt on: asleep (its gate shut), waking as it opens, else awake and turning. */
    function posePortal(dt) {
        const P = portal, shut = gate && gate.kind === 'portal';
        const o = shut ? 1 - smooth(gate.k) : 1;
        P.spin += dt * (0.3 + 0.9 * o) * (calm ? 0.4 : 1);
        P.A.rotation.z = P.spin;
        P.B.rotation.z = -P.spin * 1.35;
        P.A.material.opacity = 0.95 * o;
        P.B.material.opacity = 0.6 * o;
        P.glowM.opacity = 0.32 * o;
        P.film.material.color.copy(P.dark).lerp(P.deep, o);
        P.studM.color.copy(P.off).lerp(P.on, o);
        P.gem.visible = !shut || gate.k < 0.97;                   // (set in its socket as it opens)
        P.gem.rotation.y = P.spin * 0.6;
    }
    let swirlT = null;
    /** Three soft spiral arms, teal, blue and pink, round a bright heart. */
    function swirlTex() {
        if (swirlT) return swirlT;
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const g = c.getContext('2d'), cols = ['127,240,224', '120,140,255', '255,138,224'];
        for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 70; i++) {
            const t = i / 70, a = arm * Math.PI * 2 / 3 + t * Math.PI * 3, r = 5 + t * 55, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, s = 3 + t * 8;
            const grd = g.createRadialGradient(x, y, 0, x, y, s);
            grd.addColorStop(0, 'rgba(' + cols[arm] + ',' + (0.5 * (1 - t * 0.55)).toFixed(3) + ')');
            grd.addColorStop(1, 'rgba(' + cols[arm] + ',0)');
            g.fillStyle = grd;
            g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill();
        }
        const h = g.createRadialGradient(64, 64, 0, 64, 64, 24);
        h.addColorStop(0, 'rgba(225,255,255,0.85)'); h.addColorStop(1, 'rgba(225,255,255,0)');
        g.fillStyle = h; g.fillRect(0, 0, 128, 128);
        swirlT = new THREE.CanvasTexture(c);
        return swirlT;
    }

    /** Warm light on the floor, in through the way out as it opens: brightest at the opening, fading in toward you. */
    function spillLight() {
        if (!gate || gate.spill || contrast) return;
        const g = gate.g, c = document.createElement('canvas');
        c.width = 8; c.height = 64;
        const x = c.getContext('2d'), grd = x.createLinearGradient(0, 0, 0, 64);
        grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.55, 'rgba(255,255,255,0.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = grd; x.fillRect(0, 0, 8, 64);
        // (warm daylight; the portal's own cool glow once its swirl wakes)
        const glow = gate.kind === 'portal' && portal ? portal.on : 0xffd9a0;
        const len = 2.6, m = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.8, g.w - 0.1), len), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: glow, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
        // (flat on the floor in the gate's own frame, whose +z is in toward you: the picture's top at the opening)
        m.rotation.x = -Math.PI / 2;
        m.position.set(0, 0.014, len / 2 + 0.05);
        const holder = new THREE.Group();
        holder.position.set(gate.grp.position.x, gate.y0, gate.grp.position.z);
        holder.rotation.y = gate.grp.rotation.y;
        holder.add(m);
        root.add(holder);
        gate.spill = m;
    }

    /**
     * The key and the gate, a small scene (the camera shows the lock, the key turns, the gate swings open on its hinge,
     * and light spills through). The view
     * leans in to the lock; at keyAt seconds (as the key's flight lands: js/ui.js itemFly) the key goes into the lock
     * and turns; the gates swing open and warm light spills in across the floor; the view comes back. Calm: the view
     * keeps still. o.metal: the key's ('gold' | 'rust' | 'iron'). Returns { T, turnAt, openAt, lock: where the lock is
     * on the screen once the view has leaned in (CSS px) }; null where there is no lock (it just opens, its light
     * spilling in: a door, the dark lifting).
     */
    let unlock = null;
    function unlockGate(o) {
        o = o || {};
        if (!gate || !camera) return null;
        if (!gate.lock) { spillLight(); gate.want = 0; return null; }
        const keyAt = Math.max(0, o.keyAt != null ? o.keyAt : 1.15);
        const U = { t: 0, keyAt: keyAt, turnAt: keyAt + 0.3, openAt: keyAt + 0.75, T: keyAt + 0.75 + 1.1 + 1.0, lean: !calm };
        U.back = U.T - 0.8;
        const km = new THREE.MeshBasicMaterial({ color: contrast ? 0xffffff : ({ gold: 0xf0c040, rust: 0xb86a3a, iron: 0xc8ccd4 }[o.metal] || 0xf0c040) });
        // the key: its bow (upright, in line with its blade), its shaft into the lock, its bit; hung on the lock's leaf
        // so that it swings open with it
        const key = new THREE.Group();
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 8, 20), km);
        bow.rotation.y = Math.PI / 2;
        bow.position.z = 0.15;
        key.add(bow);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.11, 8), km);
        shaft.rotation.x = Math.PI / 2;
        shaft.position.z = 0.06;
        key.add(shaft);
        const bit = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.03, 0.024), km);
        bit.position.set(0, -0.02, 0.025);
        key.add(bit);
        key.position.set(gate.lock.u, gate.lock.y - 0.02, 0.2);
        key.scale.setScalar(1.7);                 // (a key you can see from a step back)
        key.visible = false;
        gate.lock.leaf.add(key);
        U.key = key;
        unlock = U;
        let lock = null;
        if (U.lean) lock = canvasPoint(0, 0);
        else { const v = lockAt().project(camera); lock = canvasPoint(v.x, v.y); }
        return { T: U.T, turnAt: U.turnAt, openAt: U.openAt, lock: lock };
    }
    /** The keyhole, in the world. */
    function lockAt() {
        gate.grp.updateMatrixWorld(true);
        return gate.lock.leaf.localToWorld(new THREE.Vector3(gate.lock.u, gate.lock.y - 0.02, 0.05));
    }
    /** A point of the view (-1..1 across and up) on the screen, in CSS pixels. */
    function canvasPoint(nx, ny) {
        const r = renderer && renderer.domElement && renderer.domElement.getBoundingClientRect ? renderer.domElement.getBoundingClientRect() : null;
        if (!r || !r.width) return null;
        return { x: r.left + (nx + 1) / 2 * r.width, y: r.top + (1 - ny) / 2 * r.height };
    }
    /** The scene, dt on: the key, the gates, the light, and the view leaning in and back (after setPose's own). */
    function unlockPose(dt) {
        const U = unlock;
        U.t += dt;
        const t = U.t;
        if (U.key && gate && gate.lock) {
            if (t >= U.keyAt) {
                U.key.visible = true;
                const a = smooth(Math.min(1, (t - U.keyAt) / 0.25)), b = smooth(Math.max(0, Math.min(1, (t - U.turnAt) / 0.3)));
                U.key.position.z = 0.3 - 0.25 * a;
                U.key.rotation.z = -b * Math.PI / 2;
            }
            if (t >= U.openAt && !U.opened) { U.opened = true; spillLight(); gate.want = 0; }
        }
        // the view: in to the lock over 0.8 s, held, and back as the gates finish opening
        const inW = smooth(Math.min(1, t / 0.8)), outW = smooth(Math.max(0, Math.min(1, (t - U.back) / 0.8)));
        const w = U.lean && gate && gate.lock ? inW * (1 - outW) : 0;
        if (w > 0.001) {
            // (looking at the lock where it was, then, as the gates swing, through the opening: not after the lock as
            // its gate swings away)
            if (!U.L0) U.L0 = lockAt();
            if (!U.mid) { gate.grp.updateMatrixWorld(true); U.mid = gate.grp.localToWorld(new THREE.Vector3(0, Math.min(1.2, gate.h * 0.45), -1.0)); }
            const n = new THREE.Vector3(0, 0, 1).applyQuaternion(gate.grp.quaternion), side = new THREE.Vector3(-1, 0, 0).applyQuaternion(gate.grp.quaternion);
            const P = U.L0.clone().addScaledVector(n, 1.35).addScaledVector(side, 0.14);
            P.y = U.L0.y + 0.32;
            const L = U.L0.clone().lerp(U.mid, smooth(Math.max(0, Math.min(1, (t - U.openAt) / 0.7))));
            const Q = camera.position.clone().lerp(P, w);
            const yaw0 = -camera.rotation.y, pitch0 = camera.rotation.x;
            const yawL = Math.atan2(L.x - Q.x, -(L.z - Q.z)), pitchL = Math.atan2(L.y - Q.y, Math.hypot(L.x - Q.x, L.z - Q.z));
            camera.position.copy(Q);
            camera.rotation.set(pitch0 + (pitchL - pitch0) * w, -turnTo(yaw0, yawL, w), camera.rotation.z * (1 - w), 'YXZ');
        }
        if (t >= U.T) unlock = null;
    }
    /** Whether the key-and-gate scene is under way. */
    function unlocking() { return !!unlock; }

    /**
     * A bubble over the one at dead end (x, y) with a picture of what they want (url: 'assets/art/<id>.webp'; null:
     * none). Over their head, turning to face you, drifting gently (still when calm).
     */
    function setWant(x, y, url) {
        if (!root || x == null || y == null) return;
        const k = x + ',' + y, had = wants.get(k);
        if (had && had.url === (url || null)) return;
        if (had) { drop(had.grp); wants.delete(k); }
        if (!url) return;
        const who = billboards.find(b => b.gag && b.gag.x === x && b.gag.y === y);
        // (over their head, and never lower than just above your eyes: over a goat or a rat it would hide them)
        const roof = kitInfo ? kitInfo.height - 0.45 : 3.2;
        const bx = who ? who.x : x * CELL + 2, bz = who ? who.z : y * CELL + 2;
        const by = Math.min(roof, Math.max((who ? who.y + who.h : pathY + 1.6) + 0.45, pathY + EYE + 0.5));
        const grp = new THREE.Group();
        grp.position.set(bx, by, bz);
        grp.add(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: bubbleTex(), transparent: true, depthWrite: false })));
        const P = picOf(url);
        if (P.tex) {
            const a = P.size[0] / P.size[1], pw = a > 1 ? 0.5 : 0.5 * a, ph = a > 1 ? 0.5 / a : 0.5;
            const pic = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: P.tex, transparent: true, alphaTest: 0.05, depthWrite: false }));
            pic.position.set(0, 0.06, 0.01);
            pic.renderOrder = 1;                    // (always over its bubble)
            grp.add(pic);
        }
        root.add(grp);
        wants.set(k, { grp: grp, url: url, x: bx, z: bz, y: by, phase: (x * 7 + y * 3) % 6 });
    }
    function bubbleTex() {
        if (bubbleT) return bubbleT;
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const g = c.getContext('2d');
        const circle = () => { g.beginPath(); g.arc(64, 56, 50, 0, Math.PI * 2); };
        const tail = () => { g.beginPath(); g.moveTo(50, 96); g.lineTo(64, 124); g.lineTo(78, 96); g.closePath(); };
        // (outlines first, then the white over them: one outline round the bubble and its tail together)
        g.lineWidth = 8; g.strokeStyle = '#2a2018'; g.lineJoin = 'round';
        circle(); g.stroke(); tail(); g.stroke();
        g.fillStyle = '#ffffff'; circle(); g.fill(); tail(); g.fill();
        bubbleT = new THREE.CanvasTexture(c);
        bubbleT.colorSpace = THREE.SRGBColorSpace;
        return bubbleT;
    }

    /** Guided's arrows along cells [{x, y}] (from where you are to where it leads now); null, or one cell: none. */
    function setTrail(cells) {
        if (!root) return;
        const sig = cells && cells.length > 1 ? cells.map(c => c.x + ',' + c.y).join(';') : '';
        if (trailNow && trailNow.sig === sig) return;
        if (trailNow) { drop(trailNow.group); const i = pulses.indexOf(trailNow.pulse); if (i >= 0) pulses.splice(i, 1); }
        trailNow = null;
        if (!sig || !NMM.Walker || !NMM.Walker.smoothPath) return;
        trailNow = Object.assign(drawTrail(cells), { sig: sig });
        clearOfHighlight();
    }

    /**
     * Things lying in the maze to pick up, [{ x, y, art, room }] (cells; art: the picture's URL; room { x, y, dir }: the
     * room beside path cell x, y it lies in, its cell and the way into it from the path). One in a room lies on its
     * floor just inside the doorway (ROOM_FIND_IN), a size bigger, seen as the walk stops and turns to look in; a
     * stall's thing waiting to be taken lies there too. Any other rests on something of
     * its place against a side wall of its corridor (at a bend in its outer corner): a crate in the docks and the hold,
     * a rock in the caves and out among the asteroids, a stool or a stone block in the castle. Never floating, never on
     * the walk line, seen from down the corridor, with a soft slow glint (steady when calm). One no longer listed was
     * picked up: it lifts a little and fades away (0.4 s). [] clears.
     */
    const ROOM_FIND_IN = 0.95;                    // a room's thing lies this far (m) from the middle of its cell toward the doorway: ~1 m in
    const STANDS = { docks: 'crate', hold: 'crate', caves: 'rock', treasure: 'rock', jungle: 'stump', launch: 'supply', station: 'supply', asteroids: 'rock', ruins: 'block', home: 'stool', courtyard: 'block', library: 'stool', portrait: 'stool', dungeon: 'block', tower: 'block' };
    function setFinds(list) {
        if (!root) return;
        const now = new Map();
        for (const f of list || []) if (f && f.art && f.x != null && f.y != null) now.set(f.x + ',' + f.y + '|' + f.art, f);
        for (const [k, F] of finds) if (!now.has(k)) {
            finds.delete(k);
            if (F.pic) { F.pic.material.transparent = true; F.pic.material.alphaTest = 0.01; F.pic.material.needsUpdate = true; }
            F.t = 0; fading.push(F);
        }
        for (const [k, f] of now) if (!finds.has(k)) finds.set(k, makeFind(f));
    }
    function findSpot(f) {
        const c = kitInfo && kitInfo.cells ? kitInfo.cells.get(f.x + ',' + f.y) : null;
        const cx = f.x * CELL + 2, cz = f.y * CELL + 2, wl = 2 - (c ? c.c : 0.8);
        const closed = c ? [0, 1, 2, 3].filter(s => !c.open[s]) : [1, 3];
        const out = [];
        // (a bend: its outer corner first, away from where the walk cuts the inner one)
        if (closed.length === 2 && (closed[1] - closed[0]) % 2 === 1) out.push([cx + (HDX[closed[0]] + HDX[closed[1]]) * (wl - 0.42), cz + (HDY[closed[0]] + HDY[closed[1]]) * (wl - 0.42), closed[0]]);
        const order = (f.x * 7 + f.y * 13) % 2 ? closed.slice().reverse() : closed;
        for (const s of order) out.push([cx + HDX[s] * (wl - 0.36), cz + HDY[s] * (wl - 0.36), s]);
        if (!out.length) out.push([cx + (HDX[0] + HDX[1]) * (wl - 0.42), cz + (HDY[0] + HDY[1]) * (wl - 0.42), 0]);
        // (not where a lamp, a prop or a landmark already stands)
        const free = p => (!kitInfo || ((kitInfo.taken || []).every(t => Math.hypot(t[0] - p[0], t[1] - p[1]) > t[2] + 0.2) &&
            (kitInfo.props || []).every(q => Math.hypot(q.x - p[0], q.z - p[1]) > 0.7) && (kitInfo.lamps || []).every(l => Math.hypot(l.x - p[0], l.z - p[1]) > 0.5)));
        return out.find(free) || out[0];
    }
    function makeFind(f) {
        // (in a room beside the path: on its floor just inside the doorway, a little to one side of the middle so the
        // room's scene is still seen behind it, a size bigger than on a crate, seen as you turn to look in)
        if (f.room) {
            const R = f.room, nx = R.x * CELL + 2, nz = R.y * CELL + 2, side = (R.x * 7 + R.y * 13) % 2 ? 1 : -1;
            return placeFind(f, nx - HDX[R.dir] * ROOM_FIND_IN - HDY[R.dir] * side * 0.45, nz - HDY[R.dir] * ROOM_FIND_IN + HDX[R.dir] * side * 0.45, pathY, 1.3);
        }
        // (what it rests on stays when it is picked up; one put back there rests on the same)
        const sk = f.x + ',' + f.y, S = stands.get(sk) || makeStand(f);
        stands.set(sk, S);
        return placeFind(f, S.x, S.z, S.top);
    }
    function makeStand(f) {
        const at = findSpot(f), x = at[0], z = at[1], kind = STANDS[level && level.area] || 'crate';
        const stand = new THREE.Group();
        stand.position.set(x, 0, z);
        stand.rotation.y = at[2] % 2 ? Math.PI / 2 : 0;
        const tid = theme ? theme.id : '';
        // (its place's own material where there is one, else its colour; plain white in high contrast, as what holds a
        // thing up is built there)
        const M = (color, id) => { const t = id && !contrast ? tex(id) : null; return litMat(contrast || t ? 0xffffff : color, x, z, t ? { map: t } : {}); };
        const box = (m, w, h, d, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.y = y + h / 2; stand.add(b); return b; };
        let top;
        if (kind === 'crate') { box(M(0x8a6238, 'pirate/mat-crate'), 0.5, 0.44, 0.5, 0); top = 0.44; }
        else if (kind === 'supply') { box(M(0x9aa4b2, 'space/mat-supplycrate'), 0.56, 0.4, 0.46, 0); top = 0.4; }
        else if (kind === 'block') { box(M(0x8d8a86, tid === 'space' ? 'space/mat-alienstone' : 'castle/mat-stone'), 0.5, 0.42, 0.42, 0); top = 0.42; }
        else if (kind === 'rock') {
            const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), M(0x8a7d6c, tid === 'space' ? 'space/mat-asteroid' : null));
            r.scale.set(1.15, 0.62, 0.95); r.position.y = 0.14; stand.add(r); top = 0.3;
        } else if (kind === 'stump') {
            const s = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.29, 0.42, 12), M(0x6a4a2e));
            s.position.y = 0.21; stand.add(s);
            const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.01, 12), M(0xb08a5a));
            ring.position.y = 0.425; stand.add(ring); top = 0.43;
        } else {
            // a stool: a round seat on three legs
            const m = M(0x5a3a22, 'castle/mat-darkwood');
            const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 14), m);
            seat.position.y = 0.43; stand.add(seat);
            for (let i = 0; i < 3; i++) {
                const a = i * Math.PI * 2 / 3, leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.42, 6), m);
                leg.position.set(Math.cos(a) * 0.14, 0.2, Math.sin(a) * 0.14); leg.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
                stand.add(leg);
            }
            top = 0.46;
        }
        root.add(stand);
        return { x: x, z: z, top: top };
    }
    function placeFind(f, x, z, top, scale) {
        const F = { x: x, z: z, y: top, pic: null, glow: null, phase: (f.x * 5 + f.y * 3) % 6, key: f.x + ',' + f.y };
        // the thing itself, standing on top and turning to face you (unpainted yet: a small bundle in its place)
        const P = picOf(f.art), sc = scale || 1;
        if (P.tex) {
            const a = P.size[0] / P.size[1], ph = Math.min(0.42, 0.55 / a) * sc, pw = ph * a, c = lightAt(x, z);
            const g = new THREE.PlaneGeometry(pw, ph);
            g.translate(0, ph / 2, 0);
            F.pic = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: P.tex, alphaTest: 0.4, side: THREE.DoubleSide }));
            F.pic.material.color.setRGB(Math.min(1, c[0] * 1.15), Math.min(1, c[1] * 1.15), Math.min(1, c[2] * 1.15));
            F.h = ph;
            if (contrast) glowOn(F.pic);             // (high contrast: its glow round its outline, as the people's)
        } else {
            F.pic = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), litMat(contrast ? 0xffffff : 0xc9a66b, x, z));
            F.pic.geometry.translate(0, 0.1, 0); F.pic.scale.set(1, 0.85, 1);
            F.h = 0.22;
        }
        F.pic.position.set(x, top, z);
        root.add(F.pic);
        F.glow = new THREE.Mesh(new THREE.PlaneGeometry(0.6 * sc, 0.6 * sc), new THREE.MeshBasicMaterial({ map: dot(), color: contrast ? 0xffffff : 0xfff0b0, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false }));
        F.glow.position.set(x, top + F.h * 0.5, z);
        root.add(F.glow);
        return F;
    }

    /**
     * Someone keeping the way out (gagId: their cut-out <theme>/gag-<id>, as at the dead ends; null: no one). aside
     * false: standing in the way out, facing in (main.js opens the bars: no gate as well); true: to one side of it, the
     * way clear. From standing in it to aside they walk there, eased and at a calm walk (about a second); straight after
     * a build they are shown where they are. Lit like the dead-end characters.
     */
    function setKeeper(gagId, aside) {
        if (!root) return;
        aside = !!aside;
        const g = kitInfo && kitInfo.spots && kitInfo.spots.gate;
        if (keeper && (!gagId || keeper.id !== gagId)) { dropBillboard(keeper.b); keeper = null; }
        if (!gagId || !g || !theme || !theme.gags || !theme.gags[gagId]) return;
        const key = 'gag-' + gagId, tid = theme.id;
        const h = Math.min(NMM.Sizes ? NMM.Sizes.of(tid, key) : 1.6, kitInfo.height - 0.5);
        // (where they stand and how far they turn there, their whole picture clear of the walls: keeperSpots)
        const P = keeperSpots(g, gagHalf(gagId, h, 1.7, 0.03));
        if (!keeper) {
            const at = aside ? P.aside : P.block;
            const b = cutout(tid + '/' + key, at.x, at.z, h, { name: (theme.gags[gagId].name || '').replace(/^an? |^the /i, ''), color: '#ff9a6a', bob: 0.03, max: 1.7, y: pathY, face: at.face, range: at.range });
            const c = lightAt(at.x, at.z);
            if (!contrast) b.mesh.material.color.setRGB(c[0], c[1], c[2]);
            keeper = { id: gagId, b: b, aside: aside, from: at, to: at, t: 1, dur: 1 };
            if (aside) swapHappy(b, gagId, false);           // (stepped aside before: helped, happy)
            return;
        }
        if (keeper.aside === aside) return;
        keeper.aside = aside;
        keeper.from = { x: keeper.b.x, z: keeper.b.z, face: keeper.b.face };
        keeper.to = aside ? P.aside : P.block;
        keeper.t = 0;
        // (turning toward where they go as they walk, and no further about than clears on the way)
        keeper.b.range = Math.min(keeper.b.range, P.moveRange);
        // (no faster than a calm walk: about a metre a second, never under one second)
        keeper.dur = Math.max(1, Math.hypot(keeper.to.x - keeper.from.x, keeper.to.z - keeper.from.z));
    }
    /**
     * Everyone you have helped looks happy: their happy picture (<theme>/gag-<id>-happy, the same size and framing as
     * their own) where there is one. list: [{ x, y }] of dead ends (js/game/errands.js happy); o.keeper: the keeper too
     * (who stepped out of the way out); o.now: helped just now, so they hop for joy. main.js calls it after every build
     * (they stay happy) and as the hand-over lands (painted poses: each person has a happy picture that shows when
     * you help them).
     */
    function setHappy(list, o) {
        o = o || {};
        if (!root) return;
        for (const it of list || []) {
            const b = billboards.find(q => q.gag && q.gag.x === it.x && q.gag.y === it.y);
            if (b) swapHappy(b, b.gag.gag, !!o.now);
        }
        if (o.keeper && keeper) swapHappy(keeper.b, keeper.id, !!o.now);
    }
    function swapHappy(b, gagId, now) {
        if (!b || !b.mesh) return;
        if (b.happy || !theme || !gagId) { if (now) b.hop = 1; return; }
        const id = theme.id + '/gag-' + gagId + '-happy', size = artSize(id), t = size ? art(id) : null;
        if (!t || !b.mesh.material || !b.mesh.material.map) { if (now) b.hop = 1; return; }
        b.happy = true;
        const go = () => {
            // (the same height; its own width, kept within what a dead end holds)
            const h = b.h, old = b.mesh.geometry;
            let w = h * size[0] / size[1], hh = h;
            if (w > 1.7) { hh = h * 1.7 / w; w = 1.7; }
            const geo = new THREE.PlaneGeometry(w, hh);
            geo.translate(0, hh / 2, 0);
            b.mesh.geometry = geo;
            if (old) old.dispose();
            b.mesh.material.map = t;
            b.mesh.material.needsUpdate = true;
            if (contrast) glowOn(b.mesh);           // (its glow round the happy picture's outline)
            if (b.sh) b.sh.scale.set(w * 0.5, Math.max(0.35, w * 0.22), 1);
            if (now) b.hop = 1;
        };
        if (t.image && t.image.width) go(); else happyQ.push({ t: t, go: go });
    }

    /**
     * Everyone you helped on the journey, waiting at its last way out (a gathering at the end of the world: everyone
     * you helped comes to the party): happy, lining both sides of the
     * last squares of the way to it, facing in across the path and turning a little to you as you come. ids: their gag
     * ids, the first you met nearest the way out (js/game/errands.js party; main.js leaves out anyone who lives in this
     * maze). They stand only against walls (never across a side way, a travel scene's niche or the way out), clear of
     * everything already standing there (kitInfo.taken: lamps, props, landmarks, homes), the things lying about, the
     * travel scenes and the keeper's two spots.
     */
    let party = [];
    function setParty(ids) {
        for (const b of party) dropBillboard(b);
        party = [];
        if (!root || !level || !kitInfo || !theme || !theme.gags || !ids || !ids.length) return;
        const tid = theme.id, who = ids.filter(id => theme.gags[id]), spots = partySpots(who.length);
        who.slice(0, spots.length).forEach((id, i) => {
            const s = spots[i], happy = tid + '/gag-' + id + '-happy', key = artSize(happy) ? happy : tid + '/gag-' + id;
            const h = Math.min(NMM.Sizes ? NMM.Sizes.of(tid, 'gag-' + id) : 1.5, kitInfo.height - 0.5);
            const b = cutout(key, s.x, s.z, h, { name: (theme.gags[id].name || '').replace(/^an? |^the /i, ''), color: '#ff9a6a', bob: 0.03, max: 1.4, y: pathY, face: s.face, range: s.range != null ? s.range : 0.4 });
            if (!b) return;
            if (!contrast) { const c = lightAt(s.x, s.z); b.mesh.material.color.setRGB(c[0], c[1], c[2]); }
            b.happy = true; b.hopH = 0.3; b.partyOf = id;
            party.push(b);
        });
    }
    /**
     * Where they stand (metres): back along the way from the way out, a square at a time, close against its walls. In a
     * narrow way one at a time, on alternate sides (you pass each in turn; two side by side pinched the way to an
     * aisle); where it is wide, two to a wall. In the way out's own square only beside the opening, never in front of it.
     */
    function partySpots(n) {
        const R = level.route || [], cells = kitInfo.cells, D = G().DX, E = G().DY, out = [];
        if (!cells || R.length < 3) return out;
        const sp = kitInfo.spots || {}, g = sp.gate || null, wayOut = g ? [sp.exit, g].filter(Boolean) : [];
        // (everything already standing there, but not the way out itself: that is kept clear below)
        const busy = (kitInfo.taken || []).filter(t => !wayOut.some(w => Math.hypot(t[0] - w.x, t[1] - w.z) < 0.4)).map(t => [t[0], t[1], (t[2] || 0.5) + 0.35]);
        for (const F of finds.values()) busy.push([F.x, F.z, 1.0]);
        for (const k in sp.landmarks || {}) busy.push([sp.landmarks[k].x, sp.landmarks[k].z, 1.2]);
        for (const s of sp.sights || []) busy.push([s.x, s.z, 1.5]);
        if (g && level.keeper && theme) {
            const kh = Math.min(NMM.Sizes ? NMM.Sizes.of(theme.id, 'gag-' + level.keeper) : 1.6, kitInfo.height - 0.5), P = keeperSpots(g, gagHalf(level.keeper, kh, 1.7, 0.03));
            busy.push([P.block.x, P.block.z, 1.0], [P.aside.x, P.aside.z, 1.0]);
        }
        // (each picture clear of the walls however they turn: a step along their wall or out from it where it would touch)
        const ok = offWalls(wallGap());
        // (beside the opening, or well back from it: never in the way through it)
        const clearOfWay = (x, z) => {
            if (!g) return true;
            const d = g.dir, along = (x - g.x) * HDX[d] + (z - g.z) * HDY[d], across = Math.abs((x - g.x) * -HDY[d] + (z - g.z) * HDX[d]);
            return along < -1.6 || across > g.w / 2 + 0.2;
        };
        const free = (x, z) => busy.every(b => Math.hypot(x - b[0], z - b[1]) > b[2]) && out.every(o => Math.hypot(x - o.x, z - o.z) > 0.9) && clearOfWay(x, z);
        const openTo = (c, d) => {
            const a = cells.get(c.x + ',' + c.y), b = cells.get((c.x + D[d]) + ',' + (c.y + E[d]));
            return !!((a && a.open[d]) || (b && b.open && b.open[(d + 2) % 4]));
        };
        const dirOf = (a, b) => [0, 1, 2, 3].find(d => a.x + D[d] === b.x && a.y + E[d] === b.y);
        const last = R.length - 1;
        for (let i = last; i >= Math.max(1, last - 7) && out.length < n; i--) {
            const c = R[i], ci = cells.get(c.x + ',' + c.y);
            if (!ci) continue;
            const t = dirOf(R[i - 1], c), o = i === last ? level.exitDir : dirOf(c, R[i + 1]);
            if (t == null || o == null) continue;
            const wl = CELL / 2 - (ci.c != null ? ci.c : 0.3), off = Math.min(wl - 0.3, 1.3);
            if (off < 0.6) continue;                       // (too narrow to stand aside in)
            const cx = c.x * CELL + CELL / 2, cz = c.y * CELL + CELL / 2, wide = wl >= 1.6;
            // (not where you came in, not on out, not across anything open)
            const walls = [0, 1, 2, 3].filter(d => d !== (t + 2) % 4 && d !== o && !openTo(c, d));
            const at = [];
            walls.forEach((sd, wi) => {
                const ax = sd % 2 !== o % 2 ? o : t;       // (along the wall: toward the way on)
                const alongs = wide ? [0.95, -0.95] : [wi % 2 ? -0.95 : 0.95];
                for (const along of alongs) at.push({ x: cx + D[sd] * off + D[ax] * along, z: cz + E[sd] * off + E[ax] * along, face: Math.atan2(-D[sd], -E[sd]), k: -along });
            });
            // (nearest the way on first, both walls in turn)
            at.sort((p, q) => p.k - q.k);
            for (const p of at) {
                if (out.length >= n) break;
                const f = fitSpot(p.x, p.z, PARTY_HALF, p.face, 0.4, ok, 0.6, 0.3);
                if (!f) continue;
                p.x = f.x; p.z = f.z; p.range = f.range;
                if (free(p.x, p.z)) out.push(p);
            }
        }
        return out;
    }
    /** They cheer, hopping for joy one after another from `delay` seconds on. Returns their ids in that order. */
    function cheerParty(delay) {
        party.forEach((b, i) => { b.cheerAt = time + (delay || 0) + i * 0.16; });
        return party.map(b => b.partyOf);
    }
    /**
     * At the journey's last way out the view turns to look back at everyone gathered along the way as they cheer, and
     * then back to the way out (main.js cheer: they line the way you came, so from the way out they are behind you).
     * From `delay` seconds on; about 3 s. Not when calm, and not with nobody there. Returns when it ends (s), else 0.
     */
    let lookBack = null;
    const LOOK_BACK = 3.2;
    function lookBackAt(delay) {
        if (calm || !party.length || !camera) return 0;
        lookBack = { t: -(delay || 0) };
        return (delay || 0) + LOOK_BACK;
    }
    function lookBackPose(dt) {
        const L = lookBack;
        L.t += dt;
        if (L.t >= LOOK_BACK || !party.length) { lookBack = null; return; }
        if (L.t <= 0) return;
        // (round over 0.9 s, held, and back over 0.9 s: toward the nearest three, a little down to their faces)
        const w = smooth(Math.min(1, L.t / 0.9)) * (1 - smooth(Math.max(0, Math.min(1, (L.t - (LOOK_BACK - 0.9)) / 0.9))));
        const P = camera.position, near = party.slice(0, 3);
        const tx = near.reduce((s, b) => s + b.x, 0) / near.length, tz = near.reduce((s, b) => s + b.z, 0) / near.length;
        const yawL = Math.atan2(tx - P.x, -(tz - P.z)), yaw0 = -camera.rotation.y;
        camera.rotation.set(camera.rotation.x * (1 - w) - 0.06 * w, -turnTo(yaw0, yawL, w), camera.rotation.z * (1 - w), 'YXZ');
    }
    /**
     * Where on the screen (CSS pixels { x, y }) the hands are of the one at dead end (x, y), or of the keeper (x null):
     * where a thing handed over flies to (js/ui.js itemFly). null when they are not in view.
     */
    function screenOf(x, y) {
        if (!camera || !renderer || !renderer.domElement) return null;
        camera.updateMatrixWorld();
        let v;
        if (x === 'gate') {
            // (the way out's barrier, about chest high: where a lantern or a keycard goes)
            if (!gate) return null;
            gate.grp.updateMatrixWorld(true);
            // (the portal's stone goes to the socket at its top)
            if (gate.kind === 'portal' && portal) { portal.grp.updateMatrixWorld(true); v = portal.grp.localToWorld(new THREE.Vector3(0, portal.cy + portal.R, 0.24)).project(camera); }
            else v = gate.grp.localToWorld(new THREE.Vector3(0, Math.min(1.2, gate.h * 0.5), 0)).project(camera);
        } else {
            const b = x == null ? (keeper && keeper.b) : billboards.find(q => q.gag && q.gag.x === x && q.gag.y === y);
            if (!b || !b.mesh) return null;
            v = new THREE.Vector3(b.x, b.y + b.h * 0.45, b.z).project(camera);
        }
        if (!(v.z < 1) || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return null;
        const r = renderer.domElement.getBoundingClientRect ? renderer.domElement.getBoundingClientRect() : null;
        if (!r || !r.width) return null;
        return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
    }
    /** Where on the screen (CSS pixels { x, y }) the thing lying in the room beside path cell (x, y) is, at its middle:
     *  where it lifts from on its way to the bag as it is picked up (js/ui.js itemFly). null when none is, or out of view. */
    function findScreen(x, y) {
        if (!camera || !renderer || !renderer.domElement) return null;
        let F = null;
        for (const q of finds.values()) if (q.key === x + ',' + y && q.pic) { F = q; break; }
        if (!F) return null;
        camera.updateMatrixWorld();
        const v = new THREE.Vector3(F.x, F.y + (F.h || 0.3) * 0.5, F.z).project(camera);
        if (!(v.z < 1) || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return null;
        const r = renderer.domElement.getBoundingClientRect ? renderer.domElement.getBoundingClientRect() : null;
        if (!r || !r.width) return null;
        return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
    }
    // --- cut-outs kept clear of the walls --------------------------------------------------------------------------
    // (So no hand clips into a hedge as a character moves, as the jester's once did.) A character's cut-out turns
    // to face you (within `range` of its `face`; free all the way round when face is null), breathes (bob: a little
    // wider breathing out) and the keeper walks aside: their whole picture, both hands, everywhere it turns and walks,
    // keeps off the walls by what stands out of them (kitInfo.proud: a hedge's bulge, a kerb, a rail). Where it would
    // touch they turn less, or stand where they clear: moved whole, never squeezed.
    let shapeCache = null, keeperMemo = null;
    /** The maze kit's walls and walkway of cell key k (js/render/kit.js shapeOf), worked out once a build. */
    function shapeAt(k) {
        if (!kitInfo || !kitInfo.cells || !NMM.Kit || !NMM.Kit.shapeOf) return null;
        if (!shapeCache) shapeCache = new Map();
        if (!shapeCache.has(k)) { const c = kitInfo.cells.get(k); shapeCache.set(k, c ? NMM.Kit.shapeOf(c, kitInfo.depth) : null); }
        return shapeCache.get(k);
    }
    /** How far (x, z) is from the nearest wall face (metres), or -1 off the walkway. */
    function wallRoom(x, z) {
        const i = Math.floor(x / CELL), j = Math.floor(z / CELL), own = shapeAt(i + ',' + j);
        if (!own || !own.rects.some(r => x >= r[0] - 1e-6 && x <= r[2] + 1e-6 && z >= r[1] - 1e-6 && z <= r[3] + 1e-6)) return -1;
        let best = 9;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
            const s = shapeAt((i + a) + ',' + (j + b));
            if (s) for (const f of s.faces) {
                const dx = f[2] - f[0], dz = f[3] - f[1], l2 = dx * dx + dz * dz;
                const t = l2 ? Math.max(0, Math.min(1, ((x - f[0]) * dx + (z - f[1]) * dz) / l2)) : 0;
                best = Math.min(best, Math.hypot(x - f[0] - dx * t, z - f[1] - dz * t));
            }
        }
        return best;
    }
    /** How far off the walls a picture's edge keeps: as far as anything on them stands out (the kit's proud). */
    const wallGap = () => Math.max(0.12, (kitInfo && kitInfo.proud) || 0.12);
    const offWalls = m => (x, z) => wallRoom(x, z) >= m;
    /**
     * Whether a picture hw half wide standing at (x, z) clears everywhere it turns (face ± range; face null: all the way
     * round): its edges and the points between. ok(x, z): a point of it is clear.
     */
    function sweepClear(x, z, hw, face, range, ok) {
        const n = face == null ? 24 : range > 0.005 ? 8 : 0;
        for (let i = 0; i <= n; i++) {
            const a = face == null ? i * Math.PI * 2 / n : face + (n ? -range + 2 * range * i / n : 0);
            const ux = Math.cos(a), uz = -Math.sin(a);              // (its width: the plane's x turned by a)
            for (const t of [-1, -0.5, 0, 0.5, 1]) if (!ok(x + ux * hw * t, z + uz * hw * t)) return false;
        }
        return true;
    }
    /** The most it can turn there and stay clear (up to `most`), or -1 where even facing `face` it touches. */
    function fitTurn(x, z, hw, face, most, ok) {
        for (const k of [1, 0.75, 0.5, 0.25, 0]) if (sweepClear(x, z, hw, face, most * k, ok)) return most * k;
        return -1;
    }
    /**
     * A landmark's picture turns all the way round to face you wherever it can do that clear of the walls and of what
     * is built for it there (the hens' hen house, a tree's trunk, a bell frame's posts; not what it stands on or hangs
     * from). Where it cannot, it turns as far as clears, never less than the kit set. One flat on a wall (range 0) or
     * turned by the wind (a vane) keeps its facing; one off the walkway (far out, in a pond) is left as built. (The
     * seagulls once showed as a thin edge-on image when walked past from some ways: the kit let them turn only 0.35
     * either side of the way in, so from another way in they showed their edge.)
     */
    function lmTurn(b, s, fork) {
        if (!b || b.face == null || !(b.range > 0) || s.vane || !kitInfo || wallRoom(b.x, b.z) < 0) return;
        const geo = b.mesh.geometry;
        geo.computeBoundingBox();
        const hw = Math.max(Math.abs(geo.boundingBox.min.x), Math.abs(geo.boundingBox.max.x)) / Math.sqrt(1 - Math.min(0.5, b.bob || 0));
        const walls = offWalls(wallGap()), parts = [];
        for (const mt of kitInfo.mounts || []) {
            if (!mt.fork || mt.fork.x !== fork.x || mt.fork.y !== fork.y) continue;
            for (const p of mt.parts || []) if (Math.hypot(b.x - p[0], b.z - p[1]) > p[2]) parts.push(p);      // (not its own stand)
        }
        const ok = (x, z) => walls(x, z) && parts.every(p => Math.hypot(x - p[0], z - p[1]) >= p[2] + 0.03);
        // (finely: every 10 degrees or so, and along its width every eighth, as tests/kit.test.cjs checks it)
        const sweep = (face, r) => {
            const n = face == null ? 36 : Math.max(8, Math.ceil(r / 0.087));
            for (let i = 0; i <= n; i++) {
                const a = face == null ? i * Math.PI * 2 / n : face - r + 2 * r * i / n, ux = Math.cos(a), uz = -Math.sin(a);
                for (let t = -1; t <= 1.0001; t += 0.125) if (!ok(b.x + ux * hw * t, b.z + uz * hw * t)) return false;
            }
            return true;
        };
        if (sweep(null, 0)) { b.face = null; b.range = 0; b.lmTurned = true; return; }
        for (const k of [1, 0.75, 0.5, 0.25]) {
            const r = Math.PI * k;
            if (r > b.range && sweep(b.face, r)) { b.range = r; b.lmTurned = true; return; }
        }
    }
    /**
     * Near (x, z), where a picture facing `face` clears turning at least half of `most` (else at all): the least step
     * there, along its wall up to `along` m and out from it up to `out` m. { x, z, range } or null.
     */
    function fitSpot(x, z, hw, face, most, ok, along, out) {
        const nx = Math.sin(face), nz = Math.cos(face), wx = Math.cos(face), wz = -Math.sin(face), steps = [];
        for (let i = 0; i <= Math.round(out / 0.05); i++) for (let j = -Math.round(along / 0.05); j <= Math.round(along / 0.05); j++) steps.push([i * 0.05, j * 0.05]);
        steps.sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]));
        for (const need of [most * 0.5, 0]) for (const s of steps) {
            const px = x + nx * s[0] + wx * s[1], pz = z + nz * s[0] + wz * s[1], r = fitTurn(px, pz, hw, face, most, ok);
            if (r >= need - 1e-9) return { x: px, z: pz, range: r };
        }
        return null;
    }
    /**
     * Half the widest a character's picture gets standing h tall (their own, capped at max wide as cutout caps it, or
     * their happy one as swapHappy sizes it), breathing out by bob.
     */
    function gagHalf(gagId, h, max, bob) {
        const tid = theme ? theme.id : '', s = artSize(tid + '/gag-' + gagId), sh = artSize(tid + '/gag-' + gagId + '-happy');
        let w = s ? h * s[0] / s[1] : 2.4, hh = h;
        if (s && w > max) { hh = h * max / w; w = max; }
        if (sh) w = Math.max(w, Math.min(1.7, hh * sh[0] / sh[1]));
        return w / 2 / Math.sqrt(1 - Math.min(0.5, bob || 0));
    }
    // (everyone at the party: their happy picture, no wider than 1.4 m, breathing out)
    const PARTY_HALF = 0.7 / Math.sqrt(1 - 0.03);
    /**
     * Keep a standing character's turn (a dead end's) clear of the walls: where turning freely would touch, they face
     * o.face (the way you come) and turn only as far as clears. Where even facing that way they touch (a wide one
     * beside its gravestone, its wardrobe, its map board) and o.slide (m) lets them, they stand that much further
     * across or out, whole, with their shadow; else they are left as built. Not when their foot is off the walkway.
     */
    function keepClear(b, hw, o) {
        if (!b || !kitInfo || wallRoom(b.x, b.z) < 0) return b;
        const ok = offWalls(wallGap());
        if (b.face == null && (o.face == null || sweepClear(b.x, b.z, hw, null, 0, ok))) return b;
        const face = b.face == null ? o.face : b.face, most = b.face == null ? 1.2 : b.range;
        let r = fitTurn(b.x, b.z, hw, face, most, ok);
        if (r < 0 && o.slide) {
            const f = fitSpot(b.x, b.z, hw, face, most, ok, o.slide, o.slide / 2);
            if (f) {
                b.x = f.x; b.z = f.z; r = f.range;
                b.mesh.position.x = f.x; b.mesh.position.z = f.z;
                if (b.sh) { b.sh.position.x = f.x; b.sh.position.z = f.z; }
            }
        }
        if (r >= 0) { b.face = face; b.range = r; }
        return b;
    }
    /**
     * Where the keeper stands (metres, each { x, z, face, range }): in the way out (block), just this side of where the
     * bars go, facing in; aside, beside the opening and a little back from it, the way through clear. hw: half their
     * picture's width at its widest. Their whole picture stays in the square (in the opening only between its sides),
     * off its walls, however they turn there and as they walk between the two (moveRange: how far they turn walking).
     * Where they are too wide to stand beside the opening facing in, they turn a little toward the way through (as if
     * waving you on) and turn less; the way through keeps at least 0.45 m clear of them. Worked out once a build.
     */
    function keeperSpots(g, hw) {
        hw = hw || 0.75;
        if (keeperMemo && keeperMemo.g === g && Math.abs(keeperMemo.hw - hw) < 1e-6) return keeperMemo.P;
        const d = g.dir, ax = -HDY[d], az = HDX[d], face0 = Math.atan2(-HDX[d], -HDY[d]);
        const c = kitInfo.cells && level ? kitInfo.cells.get(level.exit.x + ',' + level.exit.y) : null, wl = 2 - (c ? c.c : 0.3);
        // (u across the way out, v out through it, from the middle of its square)
        const cx = (level.exit.x + 0.5) * CELL, cz = (level.exit.y + 0.5) * CELL;
        const at = (u, v) => ({ x: cx + HDX[d] * v + ax * u, z: cz + HDY[d] * v + az * u });
        const vOf = (x, z) => (x - cx) * HDX[d] + (z - cz) * HDY[d], uOf = (x, z) => (x - cx) * ax + (z - cz) * az;
        const m = wallGap(), gv = vOf(g.x, g.z), openOut = !!(c && c.open[d]), se = (kitInfo.spots && kitInfo.spots.exit) || {};
        // (past the front only within the opening: a built doorway's frame, an archway's piers; nothing past a way out
        // against the far wall's bars: what stands there)
        const front = openOut ? wl - 0.2 - m : g.frame ? gv : gv - 0.1;
        const ow = openOut ? Math.min(se.w || g.w, g.w) / 2 : g.frame ? 0 : g.w / 2;
        const ok = (x, z) => {
            const v = vOf(x, z), u = Math.abs(uOf(x, z));
            if (v < -(wl - m) || u > wl - m) return false;                 // (in the square, not its side ways)
            if (v > front && !(u <= ow - m && v <= (openOut ? 2 - 0.02 : wl - m))) return false;
            return wallRoom(x, z) >= m;
        };
        // in the way out: just this side of where the bars go (a step further back where turning would take a hand
        // past them)
        const bv = gv - 0.3;
        let block = null;
        for (let k = 0; k <= 1.0 + 1e-6 && !(block && block.range >= 0.45); k += 0.05) {
            const p = at(0, bv - k), r = fitTurn(p.x, p.z, hw, face0, 0.6, ok);
            if (r >= 0 && (!block || r > block.range + 1e-6)) block = { x: p.x, z: p.z, face: face0, range: r };
        }
        if (!block) { const p = at(0, bv); block = { x: p.x, z: p.z, face: face0, range: 0.6 }; }
        // aside: on the side with a wall (else the other), as far out as clears, for each turn toward the way through
        // and each step back from the opening; the best by how clear the way is, then turning most, facing in, near
        const sg0 = c && c.open[(d + 1) % 4] && !c.open[(d + 3) % 4] ? -1 : 1, cands = [];
        const across = a => Math.abs(Math.cos(a) * ax - Math.sin(a) * az);
        for (const sg of [sg0, -sg0]) for (let t = 0; t <= 1.2 + 1e-6; t += 0.1) {
            const f = Math.atan2(-HDX[d] * Math.cos(t) - sg * ax * Math.sin(t), -HDY[d] * Math.cos(t) - sg * az * Math.sin(t));
            for (let back = 0.45; back <= 1.65 + 1e-6; back += 0.15) for (let u = wl - m; u >= 0.35; u -= 0.05) {
                const p = at(sg * u, bv - back), r = fitTurn(p.x, p.z, hw, f, 0.6, ok);
                if (r < 0.15) continue;
                let gap = 9;
                for (const a of [f - r, f - r / 2, f, f + r / 2, f + r]) gap = Math.min(gap, u - hw * across(a));
                if (gap >= 0.45) cands.push({ x: p.x, z: p.z, face: f, range: r, sc: Math.min(gap, 0.6) * 3 + r * 0.6 - t * 0.8 - back * 0.4 - (sg !== sg0 ? 1 : 0) });
                break;                                  // (the furthest out that clears, for this turn and step back)
            }
        }
        cands.sort((p, q) => q.sc - p.sc);
        let aside = null, moveRange = 0;
        for (const p of cands) {
            // (and clear all the way there, facing between the two)
            const r0 = Math.min(block.range, p.range);
            const way = r => [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].every(s => { const e = smooth(s); return sweepClear(block.x + (p.x - block.x) * e, block.z + (p.z - block.z) * e, hw, turnTo(block.face, p.face, e), r, ok); });
            const r = [r0, r0 / 2, 0].find(way);
            if (r != null) { aside = p; moveRange = r; break; }
        }
        if (!aside) {
            // (nowhere clears: where they always stood, facing in)
            const u = Math.min(wl - 0.45, g.w / 2 + 0.1), p = at(sg0 * u, bv - 0.45);
            aside = { x: p.x, z: p.z, face: face0, range: Math.max(0, fitTurn(p.x, p.z, hw, face0, 0.6, ok)) };
            moveRange = Math.min(block.range, aside.range);
        }
        const P = { block: { x: block.x, z: block.z, face: block.face, range: block.range }, aside: { x: aside.x, z: aside.z, face: aside.face, range: aside.range }, moveRange: moveRange, face: face0 };
        keeperMemo = { g: g, hw: hw, P: P };
        return P;
    }

    function moveHooks(dt) {
        for (let i = happyQ.length - 1; i >= 0; i--) if (happyQ[i].t.image && happyQ[i].t.image.width) { const q = happyQ[i]; happyQ.splice(i, 1); q.go(); }
        // (high contrast: a picture's glow once the picture has loaded; none for one taken away meanwhile)
        for (let i = glowQ.length - 1; i >= 0; i--) {
            const m = glowQ[i], t = m.material && m.material.map;
            if (!m.parent || !t) glowQ.splice(i, 1);
            else if (t.image && t.image.width) { glowQ.splice(i, 1); setGlow(m, t); }
        }
        for (const b of party) {
            if (b.cheerAt != null && time >= b.cheerAt) { b.cheerAt = null; b.hop = 1; }
            // (and each hops for joy as you come by: once each time you come)
            if (!camera) continue;
            const near = Math.hypot(camera.position.x - b.x, camera.position.z - b.z) < 2.4;
            if (near && !b.near && b.hop <= 0 && b.cheerAt == null) b.hop = 1;
            b.near = near;
        }
        if (gate && gate.k !== gate.want) {
            gate.k = gate.want > gate.k ? Math.min(gate.want, gate.k + dt / 1.1) : Math.max(gate.want, gate.k - dt / 1.1);
            poseGate();
        }
        if (keeper && keeper.t < 1) {
            keeper.t = Math.min(1, keeper.t + dt / keeper.dur);
            const e = smooth(keeper.t), b = keeper.b;
            b.x = keeper.from.x + (keeper.to.x - keeper.from.x) * e;
            b.z = keeper.from.z + (keeper.to.z - keeper.from.z) * e;
            if (keeper.from.face != null && keeper.to.face != null) b.face = turnTo(keeper.from.face, keeper.to.face, e);
            if (keeper.t >= 1 && keeper.to.range != null) b.range = keeper.to.range;
            // (a little step in the walk; none when calm)
            b.mesh.position.set(b.x, b.y + (calm || keeper.t >= 1 ? 0 : Math.abs(Math.sin(keeper.t * Math.PI * 4)) * 0.04), b.z);
            if (b.sh) { b.sh.position.x = b.x; b.sh.position.z = b.z; }
            if (keeper.t >= 1 && !contrast) { const c = lightAt(b.x, b.z); b.mesh.material.color.setRGB(c[0], c[1], c[2]); }
        }
        if (!camera) return;
        const cx = camera.position.x, cz = camera.position.z;
        for (const w of wants.values()) {
            w.grp.rotation.y = Math.atan2(cx - w.x, cz - w.z);
            w.grp.position.y = w.y + (calm ? 0 : Math.sin(time * 1.3 + w.phase) * 0.04);
        }
        const face = F => { const a = Math.atan2(cx - F.x, cz - F.z); if (F.pic) F.pic.rotation.y = a; if (F.glow) F.glow.rotation.y = a; };
        for (const F of finds.values()) {
            face(F);
            if (F.glow) F.glow.material.opacity = calm ? 0.24 : 0.2 + Math.sin(time * 1.2 + F.phase) * 0.08;
        }
        for (let i = fading.length - 1; i >= 0; i--) {
            const F = fading[i];
            F.t = Math.min(1, F.t + dt / 0.4);
            const e = smooth(F.t);
            face(F);
            if (F.pic) { F.pic.position.y = F.y + e * 0.25; F.pic.material.transparent = true; F.pic.material.opacity = 1 - e; if (F.pic.userData.glow) F.pic.userData.glow.material.opacity = 1 - e; }
            if (F.glow) { F.glow.position.y = F.y + F.h * 0.5 + e * 0.25; F.glow.material.opacity = 0.24 * (1 - e); }
            if (F.t >= 1) { drop(F.pic); drop(F.glow); F.pic = F.glow = null; fading.splice(i, 1); }
        }
    }

    /**
     * A walk-in room (js/render/room.js) is its own small scene, drawn in place of the maze while you are in it, with
     * the same renderer and camera (js/main.js sets it going in, and back to null coming out).
     */
    let roomScene = null;
    function setInterior(s) { roomScene = s || null; }
    function render() {
        if (!renderer || !(roomScene || root)) return;
        if (!roomScene && kitInfo && kitInfo.cullDecor && scene.fog) kitInfo.cullDecor(camera.position, scene.fog.far);
        renderer.render(roomScene || scene, camera);
    }
    /** Where on the screen (CSS pixels { x, y }) a point { x, y, z } of the scene drawn now is: null out of view. */
    function project(p) {
        if (!camera || !renderer || !renderer.domElement || !p) return null;
        camera.updateMatrixWorld();
        const v = new THREE.Vector3(p.x, p.y, p.z).project(camera);
        if (!(v.z < 1) || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return null;
        const r = renderer.domElement.getBoundingClientRect ? renderer.domElement.getBoundingClientRect() : null;
        if (!r || !r.width) return null;
        return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
    }

    return {
        init: init, build: build, highlight: highlight, hop: hop, setPose: setPose, update: update, render: render, resize: resize,
        quality: function () { return quality; },
        scene: function () { return scene; }, camera: function () { return camera; },
        landmarkOutside: function (j) { return landmarkOutside(j); },
        /** What the maze kit built (spots, lamps, overlooks), for tools and tests. */
        kit: function () { return kitInfo; },
        /** The walk-in rooms seen through their doorways built again as they are now (main.js: a thing taken, someone helped). */
        refurnish: function () { if (kitInfo && kitInfo.refurnish) kitInfo.refurnish(); },
        // the errand's things (main.js, after every build and as they change)
        setWayOutShut: setWayOutShut, setWant: setWant, setTrail: setTrail, setFinds: setFinds, setKeeper: setKeeper,
        // the people you helped, happy; where someone's hands are on the screen (the hand-over)
        setHappy: setHappy, screenOf: screenOf, findScreen: findScreen, takeGlance: takeGlance,
        // everyone you helped, gathered at the journey's last way out, and their cheer (main.js)
        setParty: setParty, cheerParty: cheerParty, lookBackAt: lookBackAt, partySpots: n => (level && kitInfo ? partySpots(n) : []),
        // (the cut-outs standing now: every one, the keeper's, the party's; tests check they turn clear of the walls)
        standing: () => ({ all: billboards.slice(), keeper: keeper ? keeper.b : null, party: party.slice() }),
        // (the light a walk out through a way ends in: 'portal', the ancient portal's own cool light; 'dark', a way on in
        // shadow (js/render/kit.js endOnward: the view goes to black); or null for warm daylight: js/ui.js passage)
        wayLight: which => (which === 'exit' && portal ? 'portal' : kitInfo && kitInfo.spots && kitInfo.spots[which] && kitInfo.spots[which].dark ? 'dark' : null),
        // the key and the gate (main.js, as a way out that needs something opens)
        unlockGate: unlockGate, unlocking: unlocking,
        // walking out through a way in or out, and in through one (main.js: Go Back, Go On, coming through a door)
        walkOut: walkOut, walkIn: walkIn, walkingThrough: walkingThrough,
        // a walk-in room drawn in place of the maze, and where a point of it is on the screen (main.js)
        setInterior: setInterior, inside: () => !!roomScene, project: project,
        CELL: CELL, EYE: EYE
    };
})();
