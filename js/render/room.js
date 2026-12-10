/**
 * NARBE A Maze In Stories - a walk-in room's own small 3D scene (data/rooms.js, js/game/walkin.js): four walls, a
 * floor and a ceiling in the place's own textures, lit by the room's lamp (baked into the walls, corners darker, as in
 * the maze), and on each wall what is there. js/main.js walks you in and out, turns the view with js/game/look.js and
 * draws it with the maze's own camera (NMM.World.setInterior), so it looks through the same lens.
 *
 * The room's frame: x across (+ to your right as you walk in), y up, z toward the door. The far wall, ahead as you come
 * in, is at z = -D/2; the door is behind you at z = +D/2. You stand a little back from the middle (STAND), so the far
 * wall is seen whole. A view turned by yaw 0 looks at the far wall, -PI/2 at the left wall, +PI/2 at the right.
 *
 * What a wall's `show` builds (its kind):
 *   stove     a galley stove (its picture, pic) on a brick hearth, its pipe up through the ceiling; barrel: the barrel
 *             beside it that holds the thing
 *   locker    a tall metal locker whose door swings open, the thing on its shelf, beside the room's picture (pic)
 *   dresser   an old kitchen dresser, plates and jugs on its shelves, the thing on its worktop
 *   porthole  a round brass porthole with the sea rolling past, and now and then a fish
 *   window    a window full of stars, one of which winks
 *   hook      a picture (pic) hung from a peg rail
 *   bunk      a bunk, someone asleep on it (pic), its tummy light blinking
 *   range     an old iron range (its picture, pic) on a stone hearth against the left wall, its flue up through the
 *             ceiling from behind it; it rattles now and then
 *   frame     a painting (pic) in a gold frame
 *   who       someone standing there (a wall with a `who` needs no show): their cut-out (<theme>/gag-<id>, as at the
 *             dead ends) at their real size, a step out from the wall and turned to you; their happy picture once you
 *             have helped them (cheer)
 * Every picture the rooms name is painted (tools/art-jobs.cjs ROOM_ART and the kitchen's painting). One that is missing
 * (a copy without its art) is built plainly in its place (a cloth, a little robot, an old portrait, a plain figure), so
 * the room is never missing anything. In Simple High Contrast the room is black and what is in it white.
 */

window.NMM = window.NMM || {};

NMM.Room = (function () {
    'use strict';

    const EYE = 1.62, STAND = 0.5;
    // (the room's inside, and where pictures turn to face: the walk-in room's own, or the maze's room while furnish
    // builds for it)
    let W = 4.4, D = 4.4, VIEW = STAND;
    const DOOR_W = 1.15, DOOR_H = 2.2, OUT = 0.7;               // the doorway, and how deep the passage outside it is
    const TRIM = { pirate: 'pirate/mat-beam', space: 'space/mat-metal', castle: 'castle/mat-darkwood' };
    const TRIM_COLOR = { pirate: '#4a3020', space: '#8a96a4', castle: '#3a2418' };

    let THREE = null, scene = null, R = null, time = 0;
    const cache = new Map();

    // --- pictures and textures ---------------------------------------------------------------------------------

    const index = () => NMM.ArtIndex || { art: {}, tex: [] };
    const artSize = id => index().art[id] || null;
    const hasTex = id => !!id && index().tex.indexOf(id) >= 0;
    function load(path, repeat) {
        const k = path + (repeat ? '|r' : '');
        if (cache.has(k)) return cache.get(k);
        const t = new THREE.TextureLoader().load(path);
        t.colorSpace = THREE.SRGBColorSpace;
        if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 4;
        cache.set(k, t);
        return t;
    }
    const tex = id => (hasTex(id) ? load('assets/tex/' + id + '.jpg', true) : null);
    const art = id => (artSize(id) ? load('assets/art/' + id + '.' + (index().ext || 'png'), false) : null);
    /** A small canvas to paint on (null where there is none). */
    function canvas(w, h) {
        try {
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            const g = c.getContext && c.getContext('2d');
            return g ? { c: c, g: g } : null;
        } catch (e) { return null; }
    }
    function canvasTex(cv) {
        const t = new THREE.CanvasTexture(cv.c);
        t.colorSpace = THREE.SRGBColorSpace;
        t.userData = { own: true };
        return t;
    }
    let dotTex = null;
    function dot() {
        if (dotTex) return dotTex;
        const cv = canvas(64, 64);
        if (!cv) return null;
        const grd = cv.g.createRadialGradient(32, 32, 0, 32, 32, 32);
        grd.addColorStop(0, 'rgba(255,255,255,1)');
        grd.addColorStop(0.45, 'rgba(255,255,255,0.5)');
        grd.addColorStop(1, 'rgba(255,255,255,0)');
        cv.g.fillStyle = grd;
        cv.g.fillRect(0, 0, 64, 64);
        dotTex = new THREE.CanvasTexture(cv.c);
        return dotTex;
    }

    // --- light, baked into the vertices ----------------------------------------------------------------------------

    /** The light at a point facing (nx, ny, nz): the room's dim fill, its lamp falling off with distance, its corners
     *  and the floor's edges darker. [r, g, b] 0..1. */
    function lightAt(x, y, z, nx, ny, nz) {
        const L = R.lamp, dx = L.x - x, dy = L.y - y, dz = L.z - z, d = Math.hypot(dx, dy, dz) || 1;
        const lam = Math.max(0, (dx * nx + dy * ny + dz * nz) / d);
        const fall = 1 / (1 + 0.13 * d * d);
        const k = L.k * (0.3 + 0.7 * lam) * fall;
        const edge = Math.min(W / 2 - Math.abs(x), D / 2 - Math.abs(z), y, R.h - y);
        const ao = 1 - 0.3 * Math.exp(-Math.max(0, edge) * 2.6);
        return [0, 1, 2].map(i => Math.min(1, (R.fill[i] + L.c[i] * k) * ao));
    }
    const bakes = [];
    /** Light a mesh where it stands (once everything is placed: bakeAll). */
    function bake(mesh) {
        const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal;
        if (!P || !N) return;
        const m = mesh.matrixWorld, nm = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3(), n = new THREE.Vector3();
        const col = new Float32Array(P.count * 3);
        for (let i = 0; i < P.count; i++) {
            v.fromBufferAttribute(P, i).applyMatrix4(m);
            n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
            const c = lightAt(v.x, v.y, v.z, n.x, n.y, n.z);
            col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    /** The colour a flat picture is tinted at (x, y, z): as the maze tints its cut-outs, a little lighter than the
     *  walls so it reads. */
    function tint(x, y, z) { const c = lightAt(x, y, z, 0, 0, 0).map(v => Math.min(1, v * 1.15 + 0.3)); return new THREE.Color(c[0], c[1], c[2]); }

    // --- building -----------------------------------------------------------------------------------------------------

    /** A material: lit by the bake (a texture or a colour), or giving light itself (glow). In high contrast the
     *  room's shell is black and everything in it plain white (a glow asked to be black, the doorway's dark, stays). */
    function mat(o) {
        if (R.contrast) return new THREE.MeshBasicMaterial({ color: o.glow === '#000000' || (o.shell && !o.floor) ? '#000000' : o.shell ? '#2a2a2a' : '#ffffff', side: o.side || THREE.FrontSide });
        if (o.glow) return new THREE.MeshBasicMaterial({ color: o.glow, side: o.side || THREE.FrontSide });
        const t = o.tex ? tex(o.tex) : null;
        return new THREE.MeshBasicMaterial(Object.assign({ vertexColors: true, side: o.side || THREE.FrontSide },
            t ? { map: t } : { color: o.color || '#8a8070' }));
    }
    function put(geo, m, x, y, z, parent) {
        const mesh = new THREE.Mesh(geo, m);
        mesh.position.set(x, y, z);
        (parent || R.root).add(mesh);
        if (m.vertexColors) bakes.push(mesh);
        return mesh;
    }
    /** A box from its bottom (y), centred on x, z. */
    function box(w, h, d, m, x, y, z, parent) { return put(new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z, parent); }
    /** A standing cylinder from its bottom (y); r2: its top's radius (a jug); open: no ends (a barrel's staves). */
    function cyl(r, h, m, x, y, z, segs, parent, r2, open) { return put(new THREE.CylinderGeometry(r2 == null ? r : r2, r, h, segs || 14, 1, !!open), m, x, y + h / 2, z, parent); }
    function sphere(r, m, x, y, z, parent) { return put(new THREE.SphereGeometry(r, 14, 10), m, x, y, z, parent); }
    /** Stretch a plane's texture to repeat every `tile` metres. */
    function tiled(geo, w, h, tile) {
        const uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile);
        uv.needsUpdate = true;
        return geo;
    }
    /** A flat panel (w x h) at (x, y, z) facing `face` (radians: 0 faces +z, the way you came in). */
    function panel(w, h, m, x, y, z, face, segs, parent) {
        const mesh = put(new THREE.PlaneGeometry(w, h, segs || 1, segs || 1), m, x, y, z, parent);
        mesh.rotation.y = face || 0;
        return mesh;
    }
    /** Which way to face to look at where you stand (the yaw for a picture at x, z). */
    const toYou = (x, z) => Math.atan2(0 - x, VIEW - z);

    /**
     * A painted picture standing (or hung) at its real size: its base at y, facing `face`. Fitted under maxH and
     * maxW. Its mesh, or null where it is not painted yet.
     */
    function picture(key, h, x, y, z, face, o) {
        o = o || {};
        const id = R.tid + '/' + key, s = artSize(id), t = s ? art(id) : null;
        if (!t) return null;
        let hh = h;
        if (o.maxH && hh > o.maxH) hh = o.maxH;
        let w = hh * s[0] / s[1];
        if (o.maxW && w > o.maxW) { hh *= o.maxW / w; w = o.maxW; }
        const geo = new THREE.PlaneGeometry(w, hh);
        geo.translate(0, hh / 2, 0);
        const m = new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide, color: R.contrast ? '#ffffff' : tint(x, y + hh / 2, z) });
        const mesh = new THREE.Mesh(geo, m);
        mesh.position.set(x, y, z);
        mesh.rotation.y = face || 0;
        (o.parent || R.root).add(mesh);
        mesh.userData.w = w; mesh.userData.h = hh;
        return mesh;
    }
    const size = key => (NMM.Sizes && NMM.Sizes.of ? NMM.Sizes.of(R.tid, key) : 1.5);

    // --- the room's shell ---------------------------------------------------------------------------------------------

    function shell(look) {
        const h = R.h, wt = R.tid === 'space' ? 3.2 : 2.2;
        const wallM = mat({ tex: look.wall, color: '#6a5440', shell: true });
        const floorM = mat({ tex: look.floor, color: '#7a6a58', shell: true, floor: true });
        const ceilM = mat({ tex: look.ceil, color: '#4a3a2c', shell: true });
        const trimM = mat({ tex: TRIM[R.tid], color: TRIM_COLOR[R.tid] || '#4a3020' });
        // floor (on out under the doorway into the passage) and ceiling
        const f = put(tiled(new THREE.PlaneGeometry(W, D + OUT, 8, 10), W, D + OUT, 2), floorM, 0, 0, OUT / 2);
        f.rotation.x = -Math.PI / 2;
        const c = put(tiled(new THREE.PlaneGeometry(W, D, 6, 6), W, D, 3), ceilM, 0, h, 0);
        c.rotation.x = Math.PI / 2;
        // the walls: the far one, the left, the right; the near one round the doorway
        for (const [w, x, z, face] of [[W, 0, -D / 2, 0], [D, -W / 2, 0, Math.PI / 2], [D, W / 2, 0, -Math.PI / 2]]) tiled(panel(w, h, wallM, x, h / 2, z, face, 10).geometry, w, h, wt);
        const sw = (W - DOOR_W) / 2;
        for (const s of [-1, 1]) tiled(panel(sw, h, wallM, s * (DOOR_W / 2 + sw / 2), h / 2, D / 2, Math.PI, 4).geometry, sw, h, wt);
        tiled(panel(DOOR_W, h - DOOR_H, wallM, 0, DOOR_H + (h - DOOR_H) / 2, D / 2, Math.PI, 2).geometry, DOOR_W, h - DOOR_H, wt);
        // the doorway's sides and top, and the passage just outside it (dim: the maze's light comes in from there)
        for (const s of [-1, 1]) panel(OUT, DOOR_H, wallM, s * DOOR_W / 2, DOOR_H / 2, D / 2 + OUT / 2, -s * Math.PI / 2);
        const top = put(new THREE.PlaneGeometry(DOOR_W, OUT), wallM, 0, DOOR_H, D / 2 + OUT / 2);
        top.rotation.x = Math.PI / 2;
        panel(DOOR_W + 0.02, DOOR_H + 0.02, mat({ glow: R.contrast ? '#000000' : R.outside }), 0, DOOR_H / 2, D / 2 + OUT, Math.PI);
        // a skirting board and a cornice (trims), the door's frame
        trims(look, trimM);
        for (const s of [-1, 1]) {
            box(sw, 0.14, 0.04, trimM, s * (DOOR_W / 2 + sw / 2), 0, D / 2 - 0.02);
            box(0.12, DOOR_H + 0.12, 0.06, trimM, s * (DOOR_W / 2 + 0.06), 0, D / 2 - 0.03);
        }
        box(DOOR_W + 0.24, 0.12, 0.06, trimM, 0, DOOR_H, D / 2 - 0.03);
        // the lamp
        const L = R.lamp;
        if (R.lampKind === 'panel') {
            box(1.3, 0.03, 0.55, mat({ glow: R.contrast ? '#ffffff' : '#f4f8ff' }), L.x, h - 0.03, L.z);
        } else {
            const iron = mat({ color: '#2a2622' });
            cyl(0.012, h - L.y - 0.2, iron, L.x, L.y + 0.2, L.z, 6);
            box(0.2, 0.03, 0.2, iron, L.x, L.y + 0.17, L.z);
            box(0.2, 0.03, 0.2, iron, L.x, L.y - 0.17, L.z);
            for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) box(0.02, 0.34, 0.02, iron, L.x + a * 0.09, L.y - 0.17, L.z + b * 0.09);
            sphere(0.07, mat({ glow: R.contrast ? '#ffffff' : '#ffe2a0' }), L.x, L.y, L.z);
        }
        halo(L.x, L.y - (R.lampKind === 'panel' ? 0.1 : 0), L.z, R.lampKind === 'panel' ? 1.6 : 1.1, R.contrast ? '#ffffff' : R.lightHex, 0.55);
    }
    /** Along the far, left and right walls a skirting board and a cornice; overhead beams across a wooden ceiling, light
     *  strips along a station's; an old, dusty room's cobwebs in its top corners. */
    function trims(look, trimM) {
        const h = R.h;
        trimM = trimM || mat({ tex: TRIM[R.tid], color: TRIM_COLOR[R.tid] || '#4a3020' });
        // (the far wall's run between the side walls' runs: lapping in the corners, their tops showed through each other)
        const run = [[0, -D / 2 + 0.02, W - 0.08, 0.04], [-W / 2 + 0.02, 0, 0.04, D], [W / 2 - 0.02, 0, 0.04, D]];
        for (const [x, z, w, d] of run) { box(w, 0.14, d, trimM, x, 0, z); box(w, 0.1, d, trimM, x, h - 0.1, z); }
        if (R.tid === 'space') {
            for (const s of [-1, 1]) box(0.12, 0.03, D - 0.4, mat({ glow: '#cfe4ff' }), s * (W / 2 - 0.35), h - 0.03, 0);
        } else {
            for (const z of [-D / 2 + 1.0, -D / 2 + 2.5, -D / 2 + 3.8].filter(q => q < D / 2 - 0.3)) box(W, 0.2, 0.22, trimM, 0, h - 0.2, z);
        }
        if (look.dust) for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cobweb(sx, sz, sz < 0 ? 0.55 : 0.4);
    }
    /** A soft glow (a lamp's, a highlight's). Its mesh, or null where nothing can be painted. */
    function halo(x, y, z, s, color, opacity) {
        const t = dot();
        if (!t) return null;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: t, color: color, transparent: true, opacity: opacity, depthWrite: false }));
        m.position.set(x, y, z);
        m.userData.face = true;                 // turned to face the view (update)
        R.root.add(m);
        R.faces.push(m);
        return m;
    }

    // --- what is on the walls ----------------------------------------------------------------------------------------

    let FAR = -D / 2;
    const BUILD = {
        /** A galley stove on its stone hearth, a stone back keeping its heat off the hull, its pipe up through the
         *  ceiling; the barrel beside it holds the thing. */
        stove: function (w, s) {
            const stone = mat({ tex: 'pirate/mat-quaystone', color: '#8a4a32' }), iron = mat({ color: '#2a2622' });
            tiled(box(1.6, 0.12, 0.85, stone, -0.75, 0, FAR + 0.43).geometry, 1.6, 0.85, 0.8);
            tiled(box(1.6, 1.75, 0.03, stone, -0.75, 0, FAR + 0.02).geometry, 1.6, 1.75, 0.8);
            cyl(0.075, R.h - 1.05, iron, -0.75, 1.05, FAR + 0.2, 10);
            const pic = picture(s.pic, size(s.pic), -0.75, 0.12, FAR + 0.45, 0, { maxH: 1.5, maxW: 1.5 });
            if (!pic) {
                box(0.85, 0.7, 0.55, iron, -0.75, 0.12, FAR + 0.45);
                cyl(0.14, 0.2, mat({ color: '#a8603a' }), -0.95, 0.82, FAR + 0.45);
                cyl(0.12, 0.16, mat({ color: '#5a5a5a' }), -0.55, 0.82, FAR + 0.45);
            }
            if (!s.barrel) return { at: new THREE.Vector3(-0.75, 1.0, FAR + 0.5) };
            // (an open barrel: its staves and iron hoops seen inside and out, its dark depths a little way down)
            const bx = 0.85, bz = FAR + 0.62, bh = 0.9;
            cyl(0.36, bh, mat({ tex: 'pirate/mat-barrel', color: '#7a5232', side: THREE.DoubleSide }), bx, 0, bz, 18, null, 0.33, true);
            const ring = mat({ color: '#2a2622', side: THREE.DoubleSide });
            for (const [y, r] of [[0.12, 0.362], [bh - 0.14, 0.338]]) cyl(r, 0.05, ring, bx, y, bz, 18, null, r, true);
            cyl(0.3, 0.02, mat({ color: '#3a2414' }), bx, bh - 0.2, bz, 18);
            const item = R.item(w.holds);
            const thing = item ? picture(item, 0.42, bx, bh - 0.2, bz + 0.04, toYou(bx, bz), { maxW: 0.55 }) : null;
            const crumbs = new THREE.Group();
            R.root.add(crumbs);
            for (let i = 0; i < 7; i++) sphere(0.02, mat({ color: '#d8c098' }), bx + Math.sin(i * 2.4) * 0.18, bh - 0.17, bz + Math.cos(i * 2.4) * 0.16, crumbs);
            crumbs.visible = false;
            return { at: new THREE.Vector3(bx, bh + 0.15, bz), thing: thing, empty: crumbs };
        },
        /** A tall metal locker whose door swings open, the thing on its shelf; the room's picture beside it. */
        locker: function (w, s) {
            const lx = 1.2, lw = 0.78, lh = 1.95, ld = 0.5, lz = FAR + ld / 2, metal = mat({ color: '#9aa4b2' }), dark = mat({ color: '#3a4048' });
            // (no wider than leaves it clear of the left wall: the maze's room seen through the doorway is narrower)
            if (!picture(s.pic, size(s.pic), -0.75, 0, FAR + 0.4, 0, { maxH: R.h - 0.35, maxW: Math.min(2.3, W - 1.6) })) {
                for (const x of [-1.45, -0.75, -0.05]) { box(0.6, 2.1, 0.5, mat({ color: '#c8d0dc' }), x, 0, FAR + 0.3); box(0.44, 1.6, 0.02, mat({ glow: '#6fd0ff' }), x, 0.3, FAR + 0.56); }
            }
            // (its top, bottom and back between its sides, not through them: their faces were one, in stripes)
            box(lw - 0.06, 0.04, ld, metal, lx, 0, lz);
            box(lw - 0.06, 0.04, ld, metal, lx, lh - 0.04, lz);
            box(0.03, lh, ld, metal, lx - lw / 2 + 0.015, 0, lz);
            box(0.03, lh, ld, metal, lx + lw / 2 - 0.015, 0, lz);
            box(lw - 0.06, lh - 0.08, 0.03, dark, lx, 0.04, FAR + 0.015);
            box(lw - 0.06, 0.03, ld - 0.04, metal, lx, 1.0, lz);
            const item = R.item(w.holds);
            const thing = item ? picture(item, 0.34, lx, 1.03, lz + 0.02, toYou(lx, lz), { maxW: 0.6 }) : null;
            const note = panel(0.14, 0.18, mat({ color: '#f4f0e6' }), lx + 0.05, 1.13, lz + 0.05, -0.15);
            note.rotation.x = -0.25;
            note.visible = false;
            // the door, hinged at its left edge
            const hinge = new THREE.Group();
            hinge.position.set(lx - lw / 2, 0, FAR + ld + 0.015);
            R.root.add(hinge);
            box(lw, lh, 0.03, metal, lw / 2, 0, 0, hinge);
            box(0.03, 0.22, 0.03, dark, lw - 0.1, 0.95, 0.03, hinge);
            for (const y of [1.55, 1.62, 1.69]) box(lw * 0.5, 0.02, 0.01, dark, lw / 2, y, 0.02, hinge);
            const shut = w.shut ? 0 : -1.95;
            hinge.rotation.y = shut;
            return { at: new THREE.Vector3(lx, 1.2, FAR + ld + 0.1), thing: thing, empty: note, door: { g: hinge, to: shut } };
        },
        /** An old kitchen dresser: plates and jugs on its shelves, the thing on its worktop. */
        dresser: function (w) {
            const wood = mat({ tex: 'castle/mat-darkwood', color: '#4a2e1a' }), z0 = FAR;
            box(1.9, 0.86, 0.55, wood, 0, 0, z0 + 0.28);
            box(2.0, 0.05, 0.6, wood, 0, 0.86, z0 + 0.3);
            for (const x of [-0.47, 0.47]) { box(0.8, 0.62, 0.02, mat({ tex: 'castle/mat-darkwood', color: '#5a3a22' }), x, 0.12, z0 + 0.56); sphere(0.025, mat({ color: '#c8a040' }), x + (x < 0 ? 0.3 : -0.3), 0.5, z0 + 0.585); }
            // (its back and shelves between its sides, not through them: their faces were one, in stripes)
            box(1.81, 1.25, 0.04, wood, 0, 0.91, z0 + 0.03);
            for (const x of [-0.93, 0.93]) box(0.05, 1.25, 0.3, wood, x, 0.91, z0 + 0.16);
            const plateW = mat({ color: '#f2efe6' }), plateB = mat({ color: '#3a5aa8' });
            for (const y of [1.28, 1.64, 2.0]) box(1.81, 0.035, 0.3, wood, 0, y, z0 + 0.16);
            for (const [y, n] of [[1.315, 5], [1.675, 4]]) for (let i = 0; i < n; i++) {
                const x = -0.72 + i * (1.44 / (n - 1));
                const g = new THREE.Group();
                g.position.set(x, y + 0.13, z0 + 0.1);
                g.rotation.x = -0.18;
                R.root.add(g);
                put(new THREE.CircleGeometry(0.13, 20), plateB, 0, 0, 0, g);
                put(new THREE.CircleGeometry(0.095, 20), plateW, 0, 0, 0.003, g);
            }
            const jug = mat({ color: '#e8dcc0' }), cop = mat({ color: '#b8683a' });
            for (const [x, m] of [[-0.6, jug], [-0.25, cop], [0.2, jug], [0.6, cop]]) cyl(0.07, 0.2, m, x, 2.035, z0 + 0.16, 12, null, 0.055);
            cyl(0.13, 0.08, cop, -0.6, 0.91, z0 + 0.3, 16);
            const item = R.item(w.holds);
            const thing = item ? picture(item, 0.32, 0.25, 0.91, z0 + 0.34, toYou(0.25, z0 + 0.34), { maxW: 0.5 }) : null;
            return { at: new THREE.Vector3(0.25, 1.1, z0 + 0.4), thing: thing };
        },
        /** A round brass porthole on the left wall, the sea rolling past it. */
        porthole: function () {
            const x = -W / 2 + 0.03, y = 1.5, z = -0.3, brass = mat({ color: '#c8a040' });
            const ring = put(new THREE.TorusGeometry(0.38, 0.06, 10, 32), brass, x + 0.02, y, z);
            ring.rotation.y = Math.PI / 2;
            for (let i = 0; i < 8; i++) sphere(0.02, brass, x + 0.05, y + Math.sin(i * Math.PI / 4) * 0.46, z + Math.cos(i * Math.PI / 4) * 0.46);
            const cv = R.contrast ? null : canvas(128, 128);
            const sea = put(new THREE.CircleGeometry(0.36, 32), cv ? new THREE.MeshBasicMaterial({ map: canvasTex(cv) }) : mat({ glow: R.contrast ? '#ffffff' : '#2f7f80' }), x + 0.01, y, z);
            sea.rotation.y = Math.PI / 2;
            const calm = R.calm;
            if (cv) R.anim.push({ every: 0.1, t: 0, draw: k => drawSea(cv, k, sea.material.map, calm) });
            return { at: new THREE.Vector3(x + 0.1, y, z) };
        },
        /** A window full of stars on the right wall. */
        window: function () {
            const x = W / 2 - 0.03, y = 1.55, z = -0.3, fw = 1.6, fh = 1.0, metal = mat({ color: '#8a96a4' });
            const cv = R.contrast ? null : canvas(256, 160);
            const glass = panel(fw, fh, cv ? new THREE.MeshBasicMaterial({ map: canvasTex(cv) }) : mat({ glow: R.contrast ? '#000000' : '#0a1030' }), x - 0.005, y, z, -Math.PI / 2);
            box(0.08, 0.08, fw + 0.16, metal, x - 0.02, y + fh / 2, z);
            box(0.08, 0.08, fw + 0.16, metal, x - 0.02, y - fh / 2 - 0.08, z);
            for (const s of [-1, 1]) box(0.08, fh, 0.08, metal, x - 0.02, y - fh / 2, z + s * (fw / 2 + 0.04));
            box(0.22, 0.04, fw + 0.2, metal, x - 0.1, y - fh / 2 - 0.1, z);
            if (cv) { const stars = starField(); R.anim.push({ every: 0.08, t: 0, draw: k => drawStars(cv, stars, k, glass.material.map) }); }
            return { at: new THREE.Vector3(x - 0.1, y, z) };
        },
        /** A picture hung from a peg rail on the right wall (the cook's apron). */
        hook: function (w, s) {
            const x = W / 2 - 0.04, z = 0.2, top = 1.9, wood = mat({ tex: TRIM[R.tid], color: '#4a3020' });
            box(0.05, 0.09, 1.1, wood, x - 0.005, top, z);
            for (const dz of [-0.35, 0, 0.35]) { const p = cyl(0.018, 0.1, wood, x - 0.07, top + 0.04, z + dz, 8); p.rotation.z = Math.PI / 2; }
            const pic = picture(s.pic, size(s.pic), x - 0.06, 0, z, -Math.PI / 2, { maxH: 1.0, maxW: 0.8 });
            if (pic) pic.position.y = top + 0.06 - pic.userData.h;
            else apron(x - 0.06, top + 0.06, z, s.cloth || '#e8dcc0');
            // and a little shelf of jars along the wall
            box(0.26, 0.03, 0.9, wood, x - 0.13, 1.25, -1.35);
            const jars = ['#c8a070', '#8a5a3a', '#d8d0b8', '#6a8a6a'];
            jars.forEach((c, i) => cyl(0.055, 0.14 + (i % 2) * 0.05, mat({ color: c }), x - 0.13, 1.28, -1.68 + i * 0.22, 10));
            return { at: new THREE.Vector3(x - 0.1, top - 0.35, z) };
        },
        /** A bunk along the left wall, someone asleep on it, a tummy light blinking. */
        bunk: function (w, s) {
            const x0 = -W / 2, bw = 0.95, len = 2.1, z = -0.35, frame = mat({ color: '#8a96a4' });
            box(bw, 0.42, len, frame, x0 + bw / 2, 0, z);
            box(bw - 0.08, 0.14, len - 0.1, mat({ color: '#5a6a8a' }), x0 + bw / 2, 0.42, z);
            box(0.5, 0.1, 0.32, mat({ color: '#f2f4f8' }), x0 + 0.4, 0.56, z - len / 2 + 0.25);
            box(bw - 0.06, 0.06, len * 0.45, mat({ color: '#3a6ad8' }), x0 + bw / 2, 0.56, z + len * 0.25);
            box(0.03, 0.9, len, frame, x0 + 0.015, 0.42, z);
            box(0.03, 0.04, 0.5, mat({ glow: R.contrast ? '#ffffff' : '#ffd27f' }), x0 + 0.04, 1.55, z - 0.6);
            const tx = x0 + 0.42, tz = z - len / 2 + 0.55, ty = 0.56;
            const g = new THREE.Group();
            g.position.set(tx, ty, tz);
            R.root.add(g);
            const face = toYou(tx, tz), pic = picture(s.pic, size(s.pic), 0, 0, 0, face, { maxH: 0.6, maxW: 0.6, parent: g });
            let th = 0.45;
            if (pic) th = pic.userData.h;
            else teddy(g);
            // (the light blinks over the one painted on its tummy: TUMMY is where that is, a share of the picture's width
            // from its left and of its height up from its bottom, measured on the cut-out; just in front of the picture)
            const TUMMY = [0.543, 0.329];
            const light = sphere(pic ? 0.016 : 0.025, mat({ glow: R.contrast ? '#ffffff' : '#7fffb0' }), 0, th * 0.42, 0.03, g);
            if (pic) {
                const across = (TUMMY[0] - 0.5) * pic.userData.w;
                light.position.set(Math.cos(face) * across + Math.sin(face) * 0.02, th * TUMMY[1], -Math.sin(face) * across + Math.cos(face) * 0.02);
            }
            const calm = R.calm;
            R.anim.push({ every: 0, t: 0, draw: k => {
                light.visible = Math.sin(k * 2.4) > -0.2;
                if (!calm) g.scale.y = 1 + 0.018 * Math.sin(k * 1.6);
            } });
            return { at: new THREE.Vector3(tx + 0.1, ty + th * 0.6, tz) };
        },
        /** An old iron range against the left wall: its picture on a stone hearth, turned a little toward you, its
         *  flue up through the ceiling from behind it (as the maze's doorway shows it: js/render/kit.js SUPPORTS
         *  range); it rattles, whole. */
        range: function (w, s) {
            const x0 = -W / 2, d = 0.72, z = -0.4, wz = 1.4, iron = mat({ color: '#2a2622' }), brass = mat({ color: '#c8a040' });
            const g = new THREE.Group();
            R.root.add(g);
            // (turned TURN from flat against the wall toward the door, its near end just off the wall)
            const TURN = 0.3, a = s.pic ? artSize(R.tid + '/' + s.pic) : null;
            if (a) {
                const hh = Math.min(size(s.pic), R.h - 0.5), pw = Math.min(1.8, hh * a[0] / a[1]), px = x0 + 0.1 + pw / 2 * Math.sin(TURN);
                // (its hearth: dark stone slabs, half a step out in front of it and a little wider)
                tiled(box(0.85, 0.08, 1.85, mat({ tex: 'castle/mat-dungeonstone', color: '#4a433d' }), x0 + 0.425, 0, z).geometry, 0.85, 1.85, 0.6);
                cyl(0.085, R.h - 1.2, iron, x0 + 0.16, 1.2, z, 12);
                cyl(0.17, 0.05, iron, x0 + 0.16, R.h - 0.05, z, 14);
                const pic = picture(s.pic, size(s.pic), px, 0.08, z, Math.PI / 2 - TURN, { maxH: R.h - 0.5, maxW: 1.8, parent: g });
                if (pic) return { at: new THREE.Vector3(px + 0.2, 0.08 + pic.userData.h * 0.5, z), shake: g };
            }
            // (no picture: built plainly, under its hood)
            box(d, 0.86, wz, iron, x0 + d / 2, 0, z, g);
            box(d + 0.04, 0.04, wz + 0.04, mat({ color: '#4a4440' }), x0 + d / 2, 0.86, z, g);
            for (const dz of [-0.33, 0.33]) {
                box(0.02, 0.42, 0.5, mat({ color: '#3a3430' }), x0 + d + 0.01, 0.2, z + dz, g);
                sphere(0.03, brass, x0 + d + 0.04, 0.55, z + dz + 0.18, g);
            }
            cyl(0.15, 0.22, mat({ color: '#5a5a5a' }), x0 + d / 2, 0.9, z - 0.3, 14, g);
            cyl(0.13, 0.16, mat({ color: '#b8683a' }), x0 + d / 2, 0.9, z + 0.32, 14, g);
            box(d + 0.1, 0.45, wz + 0.2, iron, x0 + d / 2, 1.85, z);
            box(0.4, R.h - 2.3, 0.5, iron, x0 + 0.2, 2.3, z);
            return { at: new THREE.Vector3(x0 + d + 0.1, 1.0, z), shake: g };
        },
        /** A painting in a gold frame on the right wall. */
        frame: function (w, s) {
            const x = W / 2 - 0.03, y = 1.6, z = -0.2, fw = 0.95, fh = 1.2, gold = mat({ color: '#c8a040' });
            box(0.06, 0.08, fw + 0.16, gold, x - 0.01, y + fh / 2, z);
            box(0.06, 0.08, fw + 0.16, gold, x - 0.01, y - fh / 2 - 0.08, z);
            for (const q of [-1, 1]) box(0.06, fh, 0.08, gold, x - 0.01, y - fh / 2, z + q * (fw / 2 + 0.04));
            // (a painting is a sheet of tools/cut.py paintings, each cell inside a 2% border: its own one-cell sheet, or
            // where that is missing, the castle cook's portrait in the Portrait Hall's first sheet, its fifth cell)
            const id = R.tid + '/' + s.pic, PAD = 0.02;
            const cell = hasTex(id) ? { tex: id, uv: [PAD, PAD, 1 - 2 * PAD, 1 - 2 * PAD] }
                : hasTex('castle/portraits-busts-a') ? { tex: 'castle/portraits-busts-a', uv: [(1 + PAD) / 3, 1 - (2 - PAD) / 2, (1 - 2 * PAD) / 3, (1 - 2 * PAD) / 2] } : null;
            let m = null;
            if (cell && !R.contrast) {
                const t = load('assets/tex/' + cell.tex + '.jpg', false).clone();
                t.userData = { own: true };
                t.offset.set(cell.uv[0], cell.uv[1]); t.repeat.set(cell.uv[2], cell.uv[3]); t.needsUpdate = true;
                m = new THREE.MeshBasicMaterial({ map: t, color: tint(x, y, z) });
            } else m = mat({ color: '#4a3a2a' });
            panel(fw, fh, m, x - 0.02, y, z, -Math.PI / 2);
            return { at: new THREE.Vector3(x - 0.1, y, z) };
        },
        /** Someone standing at a wall, a step out from it, turned to you (their happy picture once helped). */
        who: function (w) {
            const P = { left: [-W / 2 + 0.85, -0.3], front: [0.35, FAR + 0.9], right: [W / 2 - 0.85, -0.3] }[w.side] || [0, FAR + 0.9];
            const h = Math.min(size('gag-' + w.who), R.h - 0.35);
            const p = { who: w.who, x: P[0], z: P[1], h: h, mesh: null, hop: 0 };
            person(p, !!w.helped);
            return { at: new THREE.Vector3(P[0], h * 0.62, P[1]), person: p };
        }
    };

    /** A person's picture (happy: their happy picture, where it is painted), in place of the one before; a plain
     *  figure where they are not painted yet. */
    function person(p, happy) {
        if (p.mesh) {
            R.root.remove(p.mesh);
            p.mesh.traverse(n => { if (n.geometry) n.geometry.dispose(); if (n.material) n.material.dispose(); });
            p.mesh = null;
        }
        const own = 'gag-' + p.who, glad = own + '-happy';
        const key = happy && artSize(R.tid + '/' + glad) ? glad : own;
        p.mesh = picture(key, p.h, p.x, 0, p.z, toYou(p.x, p.z), { maxH: R.h - 0.35, maxW: 1.5 });
        if (p.mesh) return;
        // (tinted where it stands, not baked: it can be made again after the room is built)
        const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: R.contrast ? new THREE.Color('#ffffff') : tint(p.x, p.h * 0.5, p.z).multiply(new THREE.Color('#b09680')) });
        g.position.set(p.x, 0, p.z);
        cyl(0.2, p.h * 0.72, m, 0, 0, 0, 14, g, 0.13);
        sphere(0.16, m, 0, p.h * 0.72 + 0.14, 0, g);
        R.root.add(g);
        p.mesh = g;
    }

    /** A cook's apron, plainly, where its picture is missing: a cloth on a loop, stained. */
    function apron(x, top, z, color) {
        const cv = R.contrast ? null : canvas(128, 192);
        if (cv) {
            const g = cv.g;
            g.fillStyle = color;
            g.beginPath(); g.moveTo(40, 0); g.lineTo(88, 0); g.lineTo(92, 50); g.lineTo(118, 70); g.lineTo(112, 188); g.lineTo(16, 188); g.lineTo(10, 70); g.lineTo(36, 50); g.closePath(); g.fill();
            g.fillStyle = 'rgba(120,70,30,0.45)';
            for (const [cx, cy, r] of [[60, 110, 16], [76, 120, 10], [48, 140, 8], [86, 150, 6], [70, 96, 5]]) { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); }
        }
        const m = cv ? new THREE.MeshBasicMaterial({ map: canvasTex(cv), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, color: tint(x, top - 0.4, z) }) : mat({ color: color });
        const p = panel(0.55, 0.82, m, x, top - 0.41, z, -Math.PI / 2);
        return p;
    }
    /** A little robot teddy, plainly, where its picture is missing: round and silver, asleep. */
    function teddy(g) {
        const s = mat({ color: '#b8c0cc' }), dk = mat({ color: '#3a4048' });
        sphere(0.13, s, 0, 0.14, 0, g);
        sphere(0.1, s, 0, 0.33, 0, g);
        for (const q of [-1, 1]) { sphere(0.04, s, q * 0.08, 0.42, 0, g); box(0.04, 0.008, 0.01, dk, q * 0.035, 0.34, 0.095, g); }
        for (const q of [-1, 1]) sphere(0.05, s, q * 0.12, 0.06, 0.04, g);
    }
    /**
     * A cobweb across one of the room's top corners (sx, sz: which, -1 or 1 across and along): a sagging triangle from
     * the corner itself out along the two walls' top edges, its threads fanning out from the corner.
     */
    function cobweb(sx, sz, s) {
        if (R.contrast) return;
        const cv = canvas(96, 96);
        if (!cv) return;
        const g = cv.g;
        g.strokeStyle = 'rgba(235,235,235,0.7)';
        g.lineWidth = 1.3;
        for (let a = 0; a <= 6; a++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a * Math.PI / 12) * 96, Math.sin(a * Math.PI / 12) * 96); g.stroke(); }
        for (let r = 14; r < 96; r += 13) { g.beginPath(); g.arc(0, 0, r, 0.03, Math.PI / 2 - 0.03); g.stroke(); }
        const cx = sx * W / 2, cz = sz * D / 2, y = R.h - 0.01;
        const geo = new THREE.BufferGeometry();
        // (the corner, then along the wall across, then along the wall ahead; the canvas's top-left is the corner)
        geo.setAttribute('position', new THREE.Float32BufferAttribute([cx, y, cz, cx - sx * s, y - s * 0.25, cz, cx, y - s * 0.25, cz - sz * s], 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0], 2));
        geo.computeVertexNormals();
        const m = new THREE.MeshBasicMaterial({ map: canvasTex(cv), transparent: true, depthWrite: false, side: THREE.DoubleSide });
        R.root.add(new THREE.Mesh(geo, m));
    }

    // --- moving pictures: the sea, the stars --------------------------------------------------------------------------

    function drawSea(cv, k, t, calm) {
        const g = cv.g, sp = calm ? 0.35 : 1;
        const grd = g.createLinearGradient(0, 0, 0, 128);
        grd.addColorStop(0, '#5fb8a8'); grd.addColorStop(1, '#14505a');
        g.fillStyle = grd;
        g.fillRect(0, 0, 128, 128);
        // light rippling through the water
        g.fillStyle = 'rgba(255,255,255,0.12)';
        for (let i = 0; i < 5; i++) {
            const y = 18 + i * 24 + Math.sin(k * 0.8 * sp + i) * 4;
            g.beginPath();
            for (let x = 0; x <= 128; x += 8) g.lineTo(x, y + Math.sin(x * 0.08 + k * 1.6 * sp + i * 2) * 3);
            g.lineTo(128, y + 5); g.lineTo(0, y + 5); g.closePath(); g.fill();
        }
        // now and then a fish swims past, and stares
        const f = (k * 0.12 * sp) % 1;
        if (f < 0.55) {
            const fx = -20 + f / 0.55 * 168, fy = 70 + Math.sin(k * 2) * 4;
            g.fillStyle = '#f0a040';
            g.beginPath(); g.ellipse(fx, fy, 14, 8, 0, 0, Math.PI * 2); g.fill();
            g.beginPath(); g.moveTo(fx - 12, fy); g.lineTo(fx - 24, fy - 8); g.lineTo(fx - 24, fy + 8); g.closePath(); g.fill();
            g.fillStyle = '#ffffff'; g.beginPath(); g.arc(fx + 7, fy - 2, 3.2, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#101010'; g.beginPath(); g.arc(fx + 8, fy - 2, 1.6, 0, Math.PI * 2); g.fill();
        }
        t.needsUpdate = true;
    }
    function starField() {
        const out = [];
        let s = 7;
        const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
        for (let i = 0; i < 70; i++) out.push({ x: rnd() * 256, y: rnd() * 160, r: 0.5 + rnd() * 1.3, p: rnd() * 6.28 });
        return out;
    }
    function drawStars(cv, stars, k, t) {
        const g = cv.g;
        const grd = g.createLinearGradient(0, 0, 256, 160);
        grd.addColorStop(0, '#060a24'); grd.addColorStop(1, '#1a1040');
        g.fillStyle = grd;
        g.fillRect(0, 0, 256, 160);
        g.fillStyle = 'rgba(120,90,200,0.25)';
        g.beginPath(); g.arc(250, 170, 60, 0, Math.PI * 2); g.fill();
        for (const st of stars) {
            g.globalAlpha = 0.6 + 0.4 * Math.sin(k * 1.3 + st.p);
            g.fillStyle = '#ffffff';
            g.beginPath(); g.arc(st.x, st.y, st.r, 0, Math.PI * 2); g.fill();
        }
        // the star that winks
        const wink = (k % 5) < 0.35 ? 0.15 : 1;
        g.globalAlpha = 1;
        g.fillStyle = '#fff6c8';
        g.beginPath(); g.ellipse(170, 58, 4.5, 4.5 * wink, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,246,200,0.3)';
        g.beginPath(); g.arc(170, 58, 9, 0, Math.PI * 2); g.fill();
        t.needsUpdate = true;
    }

    // --- the room -------------------------------------------------------------------------------------------------------

    /**
     * Build a room's scene (any built before is let go). o: { tid, def (data/rooms.js), look (the place's look:
     * fallbacks for the room's own), contrast, calm, item(id) (the picture of an item, its art id after the theme),
     * visit (js/game/walkin.js: what each wall is now), outside (the colour seen through the doorway) }. The scene.
     */
    /** The room's textures: its own (data/rooms.js look), else the place's (o.look). */
    function lookOf(o) {
        const lk = o.def.look || {}, kitL = (o.look && o.look.kit) || {};
        return {
            wall: lk.wall || (kitL.room && kitL.room.wall) || (kitL.wall && kitL.wall.mat),
            floor: lk.floor || (kitL.floor && kitL.floor.mat), ceil: lk.ceil || (kitL.room && kitL.room.ceil) || (kitL.ceiling && kitL.ceiling.mat),
            dust: !!lk.dust
        };
    }
    /** A room being built (R): o as build; h its height. */
    function context(o, h) {
        const lk = o.def.look || {}, light = new THREE.Color(lk.light || '#ffc27a');
        return {
            tid: o.tid, def: o.def, contrast: !!o.contrast, calm: !!o.calm, h: h, root: new THREE.Group(),
            lampKind: lk.lamp || 'lantern', lightHex: '#' + light.getHexString(),
            lamp: { x: 0, y: h - (lk.lamp === 'panel' ? 0.3 : 0.7), z: -0.4, k: 1.7, c: [light.r, light.g, light.b] },
            fill: [0.2, 0.19, 0.2], outside: o.outside || '#3a2c20',
            item: id => (o.item ? o.item(id) : null),
            walls: {}, anim: [], faces: [], glow: null, guide: null, shaking: 0
        };
    }
    /** What is on each wall, as it is now (o.visit: shut, taken, someone helped). */
    function onWalls(o) {
        for (const side of ['left', 'front', 'right']) {
            const w = o.def.walls[side], s = w && (w.show || (w.who ? { kind: 'who' } : null));
            const now = o.visit ? o.visit.wall(side) : null;
            if (!w || !s || !BUILD[s.kind]) continue;
            const part = BUILD[s.kind](Object.assign({}, w, { side: side, shut: !!(now && now.shut), helped: !!(now && now.who && !now.waiting) }), s) || {};
            R.walls[side] = part;
            if (now && now.took) took(side, true);
        }
    }

    function build(o) {
        THREE = window.THREE;
        if (!THREE) return null;
        dispose();
        const lk = o.def.look || {};
        scene = new THREE.Scene();
        // (as high as the room the maze shows through its doorway, o.h, so it is the same room)
        R = context(o, o.h || lk.h || 2.8);
        bakes.length = 0;
        scene.add(R.root);
        scene.background = new THREE.Color('#000000');
        shell(lookOf(o));
        onWalls(o);
        scene.updateMatrixWorld(true);
        for (const m of bakes) bake(m);
        bakes.length = 0;
        // the glows: the scan's highlight, and Guided's on what you came for
        R.glow = halo(0, 1, 0, 1.0, '#ffffff', 0);
        R.guide = halo(0, 1, 0, 0.8, '#ffd84a', 0);
        time = 0;
        for (const a of R.anim) a.draw(0);
        return scene;
    }

    /**
     * A walk-in room's furnishings on their own, for the maze to stand in the room it shows through the room's doorway
     * (js/render/kit.js), so what you see from the path is what you walk into: what is on its walls as it is now
     * (o.visit: shut, taken, someone helped), its skirting, cornice, beams and cobwebs. No walls, floor, ceiling, door
     * or lamp: the maze builds those itself, in the room's own textures. o: as build, with w, d, h: the size of the
     * maze's room inside. { group: a THREE.Group in the room's frame (x across, + right as you look in; z toward the
     * doorway; its floor at y 0), lit as the room is; parts: each piece's box [x0, x1, z0, z1, y0, y1] } or null. The
     * room being walked in, if any, is left as it was.
     */
    function furnish(o) {
        THREE = window.THREE;
        if (!THREE || !o || !o.def) return null;
        const was = { R: R, W: W, D: D, FAR: FAR, VIEW: VIEW, bakes: bakes.splice(0) };
        try {
            W = o.w; D = o.d; FAR = -D / 2; VIEW = D / 2 + 1.5;          // (pictures turn toward the path outside)
            R = context(o, o.h);
            trims(lookOf(o));
            onWalls(o);
            R.root.updateMatrixWorld(true);
            for (const m of bakes) bake(m);
            // (the sea, the stars, the blinking light: tick moves them on, as inside)
            for (const a of R.anim) a.draw(0);
            R.root.userData.anim = R.anim;
            R.root.userData.time = 0;
            const parts = [], b = new THREE.Box3();
            for (const c of R.root.children) {
                b.setFromObject(c);
                if (!b.isEmpty()) parts.push([b.min.x, b.max.x, b.min.z, b.max.z, b.min.y, b.max.y]);
            }
            return { group: R.root, parts: parts };
        } finally {
            bakes.length = 0;
            for (const m of was.bakes) bakes.push(m);
            R = was.R; W = was.W; D = was.D; FAR = was.FAR; VIEW = was.VIEW;
        }
    }
    /** A furnish group's moving things, moved on dt seconds (the sea past a porthole, the stars, a blinking light). */
    function tick(g, dt) {
        const A = g && g.userData.anim;
        if (!A) return;
        g.userData.time += dt;
        for (const a of A) {
            a.t += dt;
            if (a.every && a.t < a.every) continue;
            a.t = 0;
            a.draw(g.userData.time);
        }
    }
    /** Let a furnish group go (its own drawn textures and shapes). */
    function unfurnish(g) {
        if (!g) return;
        if (g.parent) g.parent.remove(g);
        g.traverse(n => {
            if (n.geometry) n.geometry.dispose();
            const ms = n.material ? (Array.isArray(n.material) ? n.material : [n.material]) : [];
            for (const m of ms) { if (m.map && m.map.userData && m.map.userData.own) m.map.dispose(); m.dispose(); }
        });
    }

    /** Let the room go (its own drawn textures and shapes; the shared pictures stay loaded). */
    function dispose() {
        if (!scene) return;
        scene.traverse(n => {
            if (n.geometry) n.geometry.dispose();
            const ms = n.material ? (Array.isArray(n.material) ? n.material : [n.material]) : [];
            for (const m of ms) { if (m.map && m.map.userData && m.map.userData.own) m.map.dispose(); m.dispose(); }
        });
        scene = null;
        R = null;
    }

    /** A wall's thing was taken: its picture goes, and what is left shows (crumbs, a note). */
    function took(side, now) {
        const p = R && R.walls[side];
        if (!p) return;
        if (p.thing) p.thing.visible = false;
        if (p.empty) p.empty.visible = true;
        if (now && p.door) { p.door.to = -1.95; p.door.g.rotation.y = -1.95; }
    }
    /** A shut wall opens (the locker's door swings open). */
    function open(side) {
        const p = R && R.walls[side];
        if (p && p.door) { p.door.to = -1.95; if (R.calm) p.door.g.rotation.y = p.door.to; }
    }
    /** Something rattles (the old range, when it is chosen or its sound plays); someone standing there gives a little hop. */
    function rattle(side) {
        const p = R && R.walls[side];
        if (!p || R.calm) return;
        if (p.shake) p.shaking = 1.1;
        if (p.person) p.person.hop = 0.5;
    }
    /** Someone you have just helped: their happy picture, and a hop for joy (no hop in Calm Motion). */
    function cheer(side) {
        const p = R && R.walls[side];
        if (!p || !p.person) return;
        person(p.person, true);
        if (!R.calm) p.person.hop = 1;
    }
    /** Where a wall's thing is (the view's target, the flight's start). */
    function at(side) { const p = R && R.walls[side]; return p && p.at ? p.at.clone() : null; }

    /**
     * Each frame: what moves (the sea, the stars, a blinking light, a swinging door, a rattle) and the glows. hl: the
     * highlighted wall's side (or null) and its colour; guide: the side Guided points to (or null).
     */
    function update(dt, camera, hl, hlColor, guide) {
        if (!R) return;
        time += dt;
        for (const a of R.anim) {
            a.t += dt;
            if (a.every && a.t < a.every) continue;
            a.t = 0;
            a.draw(time);
        }
        for (const side in R.walls) {
            const p = R.walls[side];
            if (p.door) { const d = p.door.to - p.door.g.rotation.y; p.door.g.rotation.y += Math.abs(d) < 0.002 ? d : d * Math.min(1, dt * 5); }
            if (p.shake) {
                if (p.shaking > 0) { p.shaking -= dt; p.shake.position.set((Math.random() - 0.5) * 0.012, Math.abs(Math.sin(time * 40)) * 0.008, (Math.random() - 0.5) * 0.012); }
                else p.shake.position.set(0, 0, 0);
            }
            // (someone standing there breathes, and hops: two little hops for joy, one when chosen again)
            const q = p.person;
            if (q && q.mesh) {
                if (q.hop > 0) q.hop = Math.max(0, q.hop - dt);
                q.mesh.position.y = q.hop > 0 ? Math.abs(Math.sin(q.hop * Math.PI * 2)) * 0.14 : 0;
                q.mesh.scale.y = R.calm ? 1 : 1 + 0.012 * Math.sin(time * 2.1 + q.x);
            }
        }
        const glowAt = (g, side, op, s) => {
            if (!g) return;
            const a = side ? at(side) : null;
            g.visible = !!a;
            if (!a) return;
            g.position.copy(a);
            g.material.opacity = op;
            g.scale.setScalar(s);
        };
        if (R.glow && hlColor) R.glow.material.color.set(hlColor);
        glowAt(R.glow, hl, 0.35 + 0.1 * Math.sin(time * 4), 1.1);
        glowAt(R.guide, guide && guide !== hl ? guide : null, 0.3 + 0.2 * Math.sin(time * 2.2), 0.9 + 0.08 * Math.sin(time * 2.2));
        if (camera) for (const f of R.faces) f.quaternion.copy(camera.quaternion);
    }

    /**
     * Put the camera in the room: looking `yaw` from the far wall (+ right), tilted `tilt`, `walk` of the way out to the
     * doorway (0: standing in the room; 1: just outside its door), stepping as it walks.
     */
    function pose(camera, yaw, tilt, walk) {
        if (!camera) return;
        const k = Math.max(0, Math.min(1, walk || 0));
        const z = STAND + k * (D / 2 + OUT * 0.6 - STAND);
        const bob = R && !R.calm && k > 0 && k < 1 ? Math.sin(k * 14) * 0.02 : 0;
        camera.position.set(0, EYE + bob, z);
        camera.rotation.set(tilt || 0, -(yaw || 0), 0, 'YXZ');
        camera.updateMatrixWorld();
    }

    return {
        build: build, dispose: dispose, update: update, pose: pose, open: open, took: took, rattle: rattle, cheer: cheer, at: at,
        furnish: furnish, unfurnish: unfurnish, tick: tick,
        /** The room built now (null: none). */
        scene: () => scene,
        /** For tests: what was built on each wall. */
        walls: () => (R ? Object.keys(R.walls) : []),
        W: W, D: D, EYE: EYE, STAND: STAND
    };
})();
