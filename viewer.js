// Draws a circuit board in 3D from boards.js. Units are millimeters.
window.boardViewer = function (el, data, opt) {
  const T = THREE, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!opt.keep });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.LinearToneMapping; r.toneMappingExposure = 1;
  el.appendChild(r.domElement);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 10, 2000), rig = new T.Group(); scene.add(rig);
  // A small room of soft light panels gives the solder and plastic something to reflect
  { const room = new T.Scene(); room.background = new T.Color(0x24202c);
    [[0, 60, 40, 70, 24, 9], [-70, 10, 40, 14, 70, 5], [70, -10, 40, 14, 60, 3], [0, -60, 30, 60, 10, 1.5]].forEach(([x, y, z, w, h, i]) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(i, i, i), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); });
    const g = new T.PMREMGenerator(r); scene.environment = g.fromScene(room, .04).texture; }
  const key = new T.DirectionalLight(0xffffff, 1.0); key.position.set(-80, 140, 200); scene.add(key, new T.AmbientLight(0xffffff, .22));
  const mat = (c, rough = .5, metal = 0, x = {}) => new T.MeshStandardMaterial({ color: new T.Color(c).convertSRGBToLinear(), roughness: rough, metalness: metal, envMapIntensity: metal > .5 ? .6 : .12, ...x });

  // Board: outline with real drill holes, textured front and back
  const sh = new T.Shape(data.outline.map(p => new T.Vector2(...p)));
  data.holes.forEach(([x, y, q]) => { const h = new T.Path(); h.absarc(x, y, q, 0, Math.PI * 2, true); sh.holes.push(h); });
  const tex = u => { const t = new T.TextureLoader().load(u, () => dirty = true); t.encoding = T.sRGBEncoding; t.anisotropy = r.capabilities.getMaxAnisotropy(); return t; };
  const face = (z, img, flip) => { const g = new T.ShapeGeometry(sh, 10), p = g.attributes.position, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / data.w + .5, p.getY(i) / data.h + .5);
    const m = new T.Mesh(g, new T.MeshLambertMaterial({ map: tex(img), side: flip ? T.BackSide : T.FrontSide })); m.position.z = z; rig.add(m); };
  const edge = new T.ExtrudeGeometry(sh, { depth: 1.6, bevelEnabled: false, curveSegments: 10 });
  rig.add(new T.Mesh(edge, [new T.MeshBasicMaterial({ visible: false }), mat(opt.edge, .7)]));
  face(1.62, data.name + '-front.webp', false); face(-.02, data.name + '-back.webp', true);

  // Parts
  const parts = new T.Group(); parts.position.z = 1.62; rig.add(parts); const items = [];
  const gold = mat('#e8c48a', .28, 1), dark = mat('#17151c', .45), steel = mat('#cfd2d8', .3, 1);
  const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z + d / 2); return o; };
  const cyl = (a, b, d, m, x = 0, y = 0, z = 0, n = 40) => { const o = new T.Mesh(new T.CylinderGeometry(a, b, d, n), m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z + d / 2); return o; };
  const label = (s, ink, bg) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 128, 128);
    g.fillStyle = ink; g.font = '600 82px Saira,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 64, 70); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; };
  const glyph = { A: 'A', B: 'B', X: 'X', Y: 'Y', Up: '↑', Down: '↓', Left: '←', Right: '→', 'Back button': '−', MenuButton: '+' };
  data.parts.forEach(p => {
    const g = new T.Group(), f = p.fp, horiz = p.w >= p.h; g.position.set(p.x, p.y, 0); let move = null, own = null;
    if (/^Push/.test(f)) { own = mat('#f3ecff', .32); g.add(box(11, 11, 4, dark)); move = new T.Group();
      const top = new T.Mesh(new T.CircleGeometry(4.9, 40), mat('#fff', .35, 0, { map: label(glyph[p.val] || '', '#2a0c63', '#f3ecff') })); top.position.z = 8.02;
      move.add(cyl(5.2, 5.6, 4, own, 0, 0, 4), top); g.add(move); own = [own, top.material]; }
    else if (/SKHH/.test(f)) { own = mat('#f3ecff', .32); g.add(box(7.4, 6.4, 7, dark, 0, -1.4)); move = new T.Group(); const c = box(10, 3.4, 6, own, 0, 4.6, .6); move.add(c); g.add(move); own = [own]; }
    else if (f === 'Joystick') { g.position.set(p.o[0], p.o[1], 0); own = mat('#2a2633', .6); g.add(box(16, 16, 11, steel), box(5, 11, 9, dark, -10.5, 0), box(11, 5, 9, dark, 0, -10.5)); move = new T.Group();
      const dome = new T.Mesh(new T.SphereGeometry(8, 32, 16, 0, 6.3, 0, 1.4), dark); dome.rotation.x = Math.PI / 2; dome.position.z = 8;
      const rim = new T.Mesh(new T.TorusGeometry(8.4, 1.5, 16, 48), own); rim.position.z = 21.4; move.add(dome, cyl(3, 3.4, 8, dark, 0, 0, 13), cyl(8.6, 7.4, 2.8, own, 0, 0, 19), rim); g.add(move); own = [own]; }
    else if (/^LED_D5/.test(f)) { const l = mat('#ff5a4a', .2, 0, { emissive: 0x991100 }); const c = new T.Mesh(new T.CylinderGeometry(2.5, 2.5, 7, 32), l), d = new T.Mesh(new T.SphereGeometry(2.5, 24, 16), l); c.position.set(0, -6, 3); d.position.set(0, -9.5, 3); g.add(c, d); }
    else if (/^LED|^XDCR/.test(f)) { const l = /^LED/.test(f) ? mat('#cfe4ff', .12) : mat('#1b1622', .2); own = [l]; const c = cyl(2.5, 2.5, 6, l, 0, 0, 1), d = new T.Mesh(new T.SphereGeometry(2.5, 24, 16), l); d.position.z = 7; g.add(c, d, cyl(2.9, 2.9, 1, l)); }
    else if (/^R_Axial/.test(f)) { const L = Math.max(p.w, p.h), big = L > 20, q = big ? 1.8 : 1.25, n = big ? 9.9 : 6.3, a = new T.Group();
      const b = new T.Mesh(new T.CylinderGeometry(q, q, n, 24), mat('#7fb2d6', .5)), w = new T.Mesh(new T.CylinderGeometry(.3, .3, L, 8), steel); a.add(b, w);
      ['#6b3a1e', '#1a1a1a', '#d8762b', '#c9a24a'].forEach((c, i) => { const k = new T.Mesh(new T.CylinderGeometry(q + .06, q + .06, n * .08, 24), mat(c)); k.position.y = n * (.3 - i * .18); a.add(k); });
      if (horiz) a.rotation.z = Math.PI / 2; a.position.z = q + .2; g.add(a); }
    else if (/^CP_/.test(f)) { const q = /D8/.test(f) ? 4 : 2.5, h = /D8/.test(f) ? 11 : 10; own = [mat('#1f2a52', .4)]; g.add(cyl(q, q, h, own[0]), cyl(q * .86, q * .86, .1, steel, 0, 0, h)); }
    else if (/^C_Rect/.test(f)) g.add(horiz ? box(4, 2.5, 4.5, mat('#d99a3c', .5)) : box(2.5, 4, 4.5, mat('#d99a3c', .5)));
    else if (/^TO-92/.test(f)) g.add(cyl(2.4, 2.4, 5, dark, 0, 0, 2.5));
    else if (/^TO-220/.test(f)) { own = [dark.clone()]; g.add(box(4.4, 10, 9, own[0], .4, 0, 3), box(1.3, 10, 15.5, steel, 2.6, 0, 3)); }
    else if (/^DIP/.test(f)) { own = [dark.clone()]; g.add(box(20, 6.6, 3.6, own[0], 0, 0, .6)); for (let i = 0; i < 8; i++) for (const s of [-1, 1]) g.add(box(1, .4, 2.6, steel, -8.89 + i * 2.54, s * 3.9)); }
    else if (/^PinSocket/.test(f)) { own = [dark.clone()]; const w = p.w + 2.54, h = p.h + 2.54; g.add(box(w, h, 8.5, own[0]));
      const nx = Math.round(w / 2.54), ny = Math.round(h / 2.54), im = new T.InstancedMesh(new T.PlaneGeometry(.9, .9), gold, nx * ny), M = new T.Matrix4(); let k = 0;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) im.setMatrixAt(k++, M.makeTranslation((i - (nx - 1) / 2) * 2.54, (j - (ny - 1) / 2) * 2.54, 8.53)); g.add(im); }
    else if (/^PinHeader/.test(f)) { g.add(box(2.5, 30.5, 2.5, dark, 2.8, 0)); for (let i = 0; i < 12; i++) g.add(box(9.6, .64, .64, gold, 4.8, 13.97 - i * 2.54, .95)); }
    else if (/^SW_1218/.test(f)) { own = [steel.clone()]; g.add(box(11.6, 4, 5, own[0]), box(2, 2, 4, dark, -2, 0, 5)); }
    else if (/^CONN2/.test(f)) { own = [mat('#f2ede2', .5)]; g.add(box(6, 4.8, 6, own[0])); }
    else return;
    parts.add(g); const it = { p, g, move, own: own || [], press: 0, want: 0, base: 0 }; g.traverse(o => o.userData.it = it); items.push(it);
  });

  let W = 0, H = 0, dirty = true, seen = true, rx = opt.rx, ry = opt.ry, tx = rx, ty = ry, t0 = performance.now(), touched = false, lift = still ? 0 : 60, liftTo = 0, active = null;
  const size = () => { W = el.clientWidth; H = el.clientHeight; if (!W || !H) return; r.setSize(W, H); cam.aspect = W / H; const f = Math.tan(cam.fov * Math.PI / 360);
    cam.position.z = Math.max(data.h * opt.fit / 2 / f, data.w * opt.fit / 2 / f / cam.aspect) + 20; cam.updateProjectionMatrix(); dirty = true; };
  const ro = new ResizeObserver(size); ro.observe(el); size();
  const io = new IntersectionObserver(e => { seen = e[0].isIntersecting; dirty = true; }); io.observe(el);
  const c = r.domElement; let down = null, moved = 0;
  const hit = e => { const b = c.getBoundingClientRect(), ray = new T.Raycaster(); if (!parts.visible) return null;
    ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam);
    const h = ray.intersectObjects(parts.children, true)[0]; return h ? h.object.userData.it : null; };
  c.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY, tx, ty]; moved = 0; touched = true; });
  addEventListener('pointermove', e => { if (!down) { if (e.target === c && opt.pick && e.pointerType === 'mouse') { const h = hit(e); c.style.cursor = h && h.move ? 'pointer' : 'grab'; } return; }
    const dx = e.clientX - down[0], dy = e.clientY - down[1]; moved = Math.max(moved, Math.abs(dx) + Math.abs(dy)); ty = down[3] + dx * .008; if (e.pointerType === 'mouse') tx = Math.max(-1.4, Math.min(.9, down[2] + dy * .006)); });
  addEventListener('pointerup', e => { if (down && moved < 6 && e.target === c && opt.pick) { const h = hit(e); if (h && h.move) opt.pick(h.p); } down = null; });
  addEventListener('pointercancel', () => down = null);
  const api = { items,
    parts(on) { liftTo = on ? 0 : 60; if (still) lift = liftTo; dirty = true; },
    press(ref) { active = ref; items.forEach(i => { i.want = i.p.ref === ref ? 1 : 0; }); dirty = true; if (!still) setTimeout(() => { items.forEach(i => { if (i.p.ref === ref) i.want = .35; }); }, 260); },
    group(re) { items.forEach(i => i.base = re && re.test(i.p.ref) ? 1 : 0); dirty = true; },
    turn(x, y) { tx = x; ty = y; touched = true; }, canvas: c, draw: () => frame(performance.now(), true), snap() { lift = liftTo = 0; items.forEach(i => i.press = i.want); } };
  const glow = new T.Color(opt.glow).convertSRGBToLinear();
  function frame(t, once) {
    if (!once) requestAnimationFrame(frame); if (!seen && !once) return;
    const sway = still || touched ? 0 : Math.sin((t - t0) / 2600) * .16; let live = Math.abs(rx - tx) + Math.abs(ry - ty - sway) > .0005 || sway;
    rx += (tx - rx) * .12; ry += (ty + sway - ry) * .12; if (Math.abs(lift - liftTo) > .05) { lift += (liftTo - lift) * .09; live = true; } else lift = liftTo;
    items.forEach((i, n) => { const s = Math.max(i.want, i.base); if (Math.abs(s - i.press) > .003) { i.press += (s - i.press) * .25; live = true; }
      i.g.position.z = lift * (1 + (n % 5) * .25); if (i.move) { if (/^RV/.test(i.p.ref)) i.move.rotation.set(-i.press * .28, i.press * .2, 0); else if (/^SW(2|3|12|13)$/.test(i.p.ref)) i.move.position.y = -i.press * 1.2; else i.move.position.z = -i.press * 1.8; }
      i.own.forEach(m => { if (m.emissive) { m.emissive.copy(glow); m.emissiveIntensity = i.press * .75; } }); });
    parts.visible = lift < 57; if (!live && !dirty && !once) return; dirty = false; rig.rotation.set(rx, ry, opt.rz || 0); r.render(scene, cam);
  }
  requestAnimationFrame(frame); return api;
};
