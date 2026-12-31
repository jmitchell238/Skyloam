// ---------------------------------------------------------------- the player seen from outside: the figure, how it moves, and the camera behind or in front of it
// View.mode is what the player picked: 0 through their eyes, 1 from behind, 2 from the front. View.on is what is drawn now: with no room for the camera it goes back to the eyes for a moment.
const View = { mode: 0, on: 0, d: 0, side: 0, up: 0, fade: 0, DIST: 4, SIDE: .7, UP: .45, R: .22 };
function setView(m) { View.mode = m; View.d = View.side = View.up = 0; document.body.classList.toggle('front', m === 2); R.needReset = 1; Snd.play('click'); }
const nextView = () => setView((View.mode + 1) % 3);
// How far something the size of the camera can go from o along d before it touches a block. Leaves, slabs and stairs count, plants do not.
function roomFor(o, d, max, r = View.R) { const n = Math.ceil(max / .1); for (let i = 1; i <= n; i++) { const t = Math.min(max, i * .1), x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t; if (!free(x, y - r, z, r, r * 2)) return Math.max(0, t - .1); } return max; }
const eyeAt = () => { const p = G.p; return [p.x, p.y + p.eye, p.z]; }, rightOf = yaw => [Math.cos(yaw), 0, Math.sin(yaw)];
const pivotAt = () => { const o = eyeAt(), r = rightOf(G.p.yaw); return [o[0] + r[0] * View.side, o[1] + View.up, o[2] + r[2] * View.side]; };   // over the shoulder, so the figure never covers the crosshair
function placeCamera(dt, c) {
  const p = G.p, was = View.on; if (!View.mode) { View.on = 0; return; } { const h = .09 * Math.tan(c.fov * Math.PI / 360), w = h * R.W / R.H; View.R = clamp(Math.hypot(h, w, .09) + .03, .2, .32); }   /* as big as the corners of what is drawn nearest */ const back = View.mode === 1, o = eyeAt(), ease = (v, to, k) => to < v ? to : v + (to - v) * Math.min(1, dt * k);
  View.up = ease(View.up, roomFor(o, [0, 1, 0], back ? View.UP : .12), 8); const top = [o[0], o[1] + View.up, o[2]], side = back ? roomFor(top, rightOf(p.yaw), View.SIDE) : 0; View.side = ease(View.side, side, 8);
  const f = dirVec(), a = pivotAt(), s = back ? -1 : 1, room = roomFor(a, f.map(v => v * s), View.DIST); View.d = ease(View.d, room, 9); View.on = View.d > (was ? .7 : .95) ? View.mode : 0; if (!!was !== !!View.on) R.needReset = 1;
  View.fade = View.on === 1 ? 1 - smooth(.15, .4, Math.max(View.side, View.up)) : 0; if (!View.on) return;                          // squeezed in a tunnel the figure turns see-through instead
  const t = View.d * s; c.x = a[0] + f[0] * t; c.y = a[1] + f[1] * t + (p.stepY || 0); c.z = a[2] + f[2] * t; c.roll = 0; if (!back) { c.yaw = p.yaw + Math.PI; c.pitch = -p.pitch; }
}
// What the crosshair or finger is on, from the camera, turned into what the player can reach from their own eyes. Nothing is hit through a wall, and reach never grows.
function aimFrom(o, d) {                                                     // direction from the eyes, and the block the camera sees there
  if (!View.on || (View.on === 2 && !IN.ray)) return { d };
  const from = IN.ray ? [R.cam.x, R.cam.y, R.cam.z] : pivotAt(); const wet = ['bucket', 'fishingrod'].includes(heldKey()); let far = 70, seen = raycast(from, d, far, wet); if (seen) far = seen.t; for (const m of G.mobs) { if (m.dead) continue; const b = rayBox(from, d, m.x - m.w - .1, m.y, m.z - m.w - .1, m.x + m.w + .1, m.y + m.h + .1, m.z + m.w + .1); if (b && b.t < far) { far = b.t; seen = null; } }
  const at = seen ? seen.p.slice() : from.map((v, i) => v + d[i] * far), v = at.map((q, i) => q - o[i]), l = Math.hypot(...v) || 1; return { d: v.map(q => q / l), seen: seen && FLUID[seen.id] ? undefined : seen, touch: !!IN.ray };
}
function reached(h, a) {                                                     // keeps the side of the block that the camera sees
  if (a.seen === undefined || !h) return h; if (!a.seen) return null; const s = a.seen; if (s.x === h.x && s.y === h.y && s.z === h.z) return Object.assign({}, s, { t: h.t }); return a.touch ? null : h;
}

// ---------------------------------------------------------------- the figure. The same blue coat, cream cuffs and skin as the arm in first person. Faces -z, units are 1/16 block.
const COAT = '#2f6f8f', SKIN = '#d9a27c', CUFF = '#e6d3a8', FIG = {};
const figure = (k, make) => { if (!FIG[k]) { const m = new Model(); make(m); FIG[k] = m.build(R.gl); } return FIG[k]; };   // bones: 0 body, 1 head, 2 3 legs, 4 5 arms, left first
function figBody(m) {
  m.box(0, 16.8, 0, 8.2, 9.4, 4.8, COAT, { b: 1.2, f: .2 }); m.box(0, 11.8, 0, 8.8, 3.4, 5.4, shade(COAT, .8), { b: .9, f: .2 }); m.box(0, 13.1, 0, 8.6, 1.3, 5.2, '#5a3a22', { b: .3 }); m.box(0, 13.1, -2.7, 1.8, 1.7, .5, '#e6b84a', { r: .2, b: .2 }); m.box(0, 17.6, -2.45, 1.3, 7, .3, CUFF, { b: .1, f: .2 });
  m.box(0, 21.4, 0, 6.8, 2, 5.8, '#ffb43c', { b: .8, f: .4 }); m.box(2, 18.6, 2.8, 2, 5, .8, '#f39a2c', { b: .3, f: .4, rot: [-.12, 0, .12] }); m.box(-1.4, 15.8, 3.5, 4.6, 5, 2.2, '#8a5f38', { b: .7, f: .1 }); m.box(-1.4, 17.4, 3.7, 4.9, 2.2, 2.4, '#6b4626', { b: .5 }); m.box(-1.4, 16.2, 4.9, 1, 1, .4, '#e6b84a', { r: .2, b: .1 });
  m.box(0, 25.5, 0, 6.8, 6.6, 6.6, SKIN, { b: 1.4, r: .6, bone: 1 }); m.box(0, 28.3, .3, 7.4, 2.6, 7.2, '#4a2d1d', { b: 1, f: .8, bone: 1 }); m.box(0, 25.6, 2.7, 7.3, 5.4, 2.2, '#4a2d1d', { b: .8, f: .8, bone: 1 }); m.box(-1.2, 27.7, -3.2, 4.8, 1.6, 1, '#5b3a26', { b: .4, f: .7, bone: 1, rot: [0, 0, .1] }); m.box(0, 24.8, -3.6, 1.1, 1.3, .8, shade(SKIN, .93), { b: .3, r: .6, bone: 1 }); m.box(0, 23.2, -3.3, 2, .5, .3, '#a8644e', { b: .1, bone: 1 });
  for (const s of [-1, 1]) {
    m.box(s * 1.65, 25.6, -3.3, 1, 1.5, .3, '#1c2830', { r: .1, b: .1, bone: 1 }); m.box(s * 1.45, 26, -3.45, .35, .35, .1, '#ffffff', { b: 0, e: .2, bone: 1 }); m.box(s * 3.5, 25.2, 0, .7, 1.6, 1.4, shade(SKIN, .95), { b: .3, r: .6, bone: 1 });
    const L = s < 0 ? 2 : 3, A = s < 0 ? 4 : 5; m.box(s * 2.1, 8, 0, 3.7, 7.4, 4, '#4a4453', { b: .8, f: .15, bone: L }); m.box(s * 2.1, 2.2, 0, 4, 4.4, 4.4, '#6b4626', { b: .7, r: .6, bone: L }); m.box(s * 2.1, 4.5, 0, 4.3, 1, 4.7, '#8a5f38', { b: .3, bone: L }); m.box(s * 2.1, 1, -1.9, 3.8, 2, 2.6, '#5a3a22', { b: .7, r: .6, bone: L });
    m.box(s * 5.8, 17, 0, 3.4, 8.6, 3.8, COAT, { b: 1, f: .2, bone: A }); m.box(s * 5.8, 12.6, 0, 3.8, 1.5, 4.2, CUFF, { b: .5, f: .3, bone: A }); m.box(s * 5.8, 10.8, 0, 3, 2.6, 3.2, SKIN, { b: .9, r: .6, bone: A });
  }
}
const figArmor = [
  (m, c) => { m.box(0, 27.8, .1, 8, 4.4, 8, c, { b: 1.4, r: .25, bone: 1 }); m.box(0, 26, .1, 8.5, 1, 8.5, shade(c, .8), { b: .3, r: .3, bone: 1 }); m.box(0, 30.4, 0, 1.4, 1.6, 6.6, shade(c, 1.15), { b: .4, r: .25, bone: 1 }); for (const s of [-1, 1]) m.box(s * 3.9, 24.4, .4, .9, 4, 5, c, { b: .3, r: .25, bone: 1 }); },
  (m, c) => { m.box(0, 17.4, 0, 9.2, 8.6, 5.8, c, { b: 1.4, r: .25 }); m.box(0, 18.6, -3, 1.2, 5.6, .5, shade(c, 1.18), { b: .2, r: .25 }); m.box(0, 13.6, 0, 9.4, 1.4, 6, shade(c, .75), { b: .4, r: .3 }); for (const s of [-1, 1]) { m.box(s * 6, 20.2, 0, 4.4, 3.4, 5, c, { b: 1.2, r: .25, bone: s < 0 ? 4 : 5 }); m.box(s * 6, 18.6, 0, 4.6, .8, 5.2, shade(c, .75), { b: .2, r: .3, bone: s < 0 ? 4 : 5 }); } },
  (m, c) => { for (const s of [-1, 1]) { const L = s < 0 ? 2 : 3; m.box(s * 2.1, 2.8, 0, 4.7, 5.4, 5, c, { b: .9, r: .25, bone: L }); m.box(s * 2.1, 1.1, -2, 4.4, 2.2, 3.2, c, { b: .8, r: .25, bone: L }); m.box(s * 2.1, 5.6, 0, 5, 1, 5.3, shade(c, 1.15), { b: .3, r: .25, bone: L }); } },
];
const Fig = { yaw: null, t: 0, walk: 0, side: 0, crouch: 0, air: 0, swim: 0, glide: 0, climb: 0, dead: 0, back: 1 };
function poseFigure(dt) {                                                    // runs every frame, seen or not, so a change of view never starts from a stiff figure
  const p = G.p, q = Fig, v = Math.hypot(p.vx, p.vz), f = Math.sin(p.yaw) * p.vx - Math.cos(p.yaw) * p.vz, s = Math.cos(p.yaw) * p.vx + Math.sin(p.yaw) * p.vz, to = (k, x, r) => { q[k] += (x - q[k]) * Math.min(1, dt * r); }; if (q.yaw === null) q.yaw = p.yaw;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); let want = q.yaw; q.back = f < -.3 ? -1 : 1; if (G.glide || p.bow || p.climb) want = p.yaw; else if (v > .5) want = p.yaw + clamp(Math.atan2(s * q.back, Math.abs(f)), -.8, .8); q.yaw += wrap(want - q.yaw) * Math.min(1, dt * 10); const off = wrap(p.yaw - q.yaw); if (Math.abs(off) > .8) q.yaw = p.yaw - Math.sign(off) * .8;
  q.t += dt * v * 1.75 * q.back; const wet = p.inWater && !p.ground && !p.fly; to('walk', p.climb || G.glide || wet ? 0 : p.fly ? Math.min(.25, v / 40) : p.ground ? Math.min(1, v / 4.3) : Math.min(.5, v / 9), 9); to('crouch', p.crouch && !wet ? 1 : 0, 12); to('air', !p.ground && !p.fly && !p.inWater && !p.climb && !G.glide ? 1 : 0, 10); to('swim', wet ? clamp(v / 2.6, .15, 1) : 0, 5); to('glide', G.glide ? 1 : 0, 7); to('climb', p.climb ? 1 : 0, 10); to('lean', p.fly ? clamp(f / 24, -.3, 1) : 0, 5); q.dead = p.hp <= 0 ? Math.min(1, q.dead + dt * 2.6) : 0;
}
Fig.lean = 0;
function figureBones() {                                                     // matrices for the six bones, from the feet up
  const p = G.p, q = Fig, S = 1 / 16, T = G.time, at = (x, y, z, m) => M4.chain(M4.tr(x * S, y * S, z * S), m, M4.tr(-x * S, -y * S, -z * S)), sw = Math.sin(q.t) * .8 * q.walk, hit = p.swing > 0 ? Math.sin(Math.sqrt(1 - p.swing) * Math.PI) : 0, off = Math.atan2(Math.sin(p.yaw - q.yaw), Math.cos(p.yaw - q.yaw)), cr = q.crouch, flat = q.swim * 1.25 + q.glide * 1.15 + Math.max(0, q.lean) * .9, idle = Math.sin(T * 1.7) * .03;
  const all = M4.chain(M4.tr(0, .9 - cr * .1 - q.dead * .45, 0), M4.rz(q.dead * 1.5), M4.rx(-flat), M4.tr(0, -.9, 0)), body = M4.mul(all, M4.chain(M4.tr(0, (12 - cr * 1.2) * S + Math.abs(Math.sin(q.t)) * .03 * q.walk, cr * 2 * S), M4.rx(-cr * .5), M4.ry(hit * .25), M4.tr(0, -12 * S, 0)));
  const head = M4.mul(body, at(0, 22, 0, M4.mul(M4.ry(-off), M4.rx(clamp(p.pitch * .85 + cr * .5 + flat * .75, -1.2, 1.35))))), kick = Math.sin(T * 7) * .5 * q.swim, reach = Math.sin(T * 3.4);
  const leg = s => M4.mul(all, at(s * 2.1, 11.5, 0, M4.mul(M4.tr(0, 0, cr * 2 * S), M4.rx(s * -sw + s * kick + q.air * (s > 0 ? .55 : -.25) + q.climb * Math.sin(p.y * 5) * s * .5 + (s > 0 ? cr * .25 : -cr * .3) - q.glide * .12)))), held = heldKey();
  const arm = s => { let x = s * sw * .85 + s * idle + cr * .3 + q.air * .5 + q.climb * (2.3 + Math.sin(p.y * 5) * s * .5) + q.glide * 2.75, z = s * (.06 + q.air * .35 + Math.max(0, q.lean) * .1); if (q.swim > .05) { x += (1.7 + reach * 1.1) * q.swim; z += s * (.5 - reach * .45) * q.swim; } if (s > 0) { if (held && !p.climb && q.swim < .4 && !G.glide) x = x * .6 + .32; x += hit * 1.5 * (1 - q.glide); z -= hit * .25; if (p.eat) { x = 1.75 + Math.sin(T * 26) * .06; z = -.45; } } if (p.bow) { x = 1.5 + p.pitch * .9 + cr * .5; z = s < 0 ? .55 + p.bow * .1 : -.12; } return M4.mul(body, at(s * 5.8, 20.6, 0, M4.mul(M4.rz(z), M4.rx(x)))); };
  return [body, head, leg(-1), leg(1), arm(-1), arm(1)];
}
const Hold1 = {                                                              // how things sit in the hand
  tool: it => M4.chain(M4.rx(-1.25), M4.ry(1.57), M4.sc(it.tool === 'sword' ? .85 : .78), M4.tr(-.5, -.22, -.5)), bow: () => M4.chain(M4.rx(-1.57), M4.ry(1.57), M4.sc(.8), M4.tr(-.55, -.5, -.5)), rest: () => M4.chain(M4.tr(0, -.02, -.1), M4.rx(-1.2), M4.sc(.45), M4.tr(-.5, -.3, -.5)),
};
// put draws a model with the program in use. pass: 0 the figure and what it wears, 1 a block in its hand, which needs other programs and so comes last.
function drawFigure(put, u, c, pass, main) {
  const p = G.p; if (!View.on || G.state !== 'play' || !p) return; const base = M4.chain(M4.tr(p.x - c.x, p.y - c.y + (p.stepY || 0), p.z - c.z), M4.ry(-Fig.yaw)), bones = figureBones().map(b => M4.mul(base, b)), k = heldKey(), it = k && ITEMS[k], hand = M4.mul(bones[5], M4.tr(5.8 / 16, 10.4 / 16, -.02)), id = it && it.icon === undefined ? it.block : undefined, lv = G.lv;
  if (pass) { if (id === undefined || View.fade > .3 || p.hp <= 0) return; const flat = [SH.CROSS, SH.TORCH, SH.LANTERN, SH.CROP].includes(SHAPE[id]); drawBlock(id, M4.chain(hand, M4.tr(0, flat ? -.02 : -.1, -.2), M4.rx(flat ? -1.1 : 0), M4.ry(.78), M4.sc(flat ? .5 : .36), M4.tr(0, flat ? .2 : 0, 0)), lv, 0); return; }
  if (main) gl_fade(u, View.fade * .62); const fl = G.time - (p.hurtT || -9) < .25 && p.hp > 0 ? .45 : 0; put(figure('body', figBody), bones, lv, fl); G.w.armor.forEach((s, i) => { if (s && ITEMS[s.k]) put(figure(i + ITEMS[s.k].col, m => figArmor[i](m, ITEMS[s.k].col)), bones, lv, fl); });
  if (it && id === undefined && p.hp > 0 && it.tool !== 'glider') put(itemModel(k), [M4.mul(hand, (it.tool === 'bow' ? Hold1.bow : it.tool ? Hold1.tool : Hold1.rest)(it))], lv);
  if (Fig.glide > .1) put(itemModel('gliderfly'), [M4.chain(base, M4.tr(0, 1.32, -.25), M4.rx(p.pitch * .4), M4.sc(2.3 * Fig.glide), M4.tr(-.5, -.35, -.5))], lv); if (main) gl_fade(u, 0);
}
const gl_fade = (u, v) => { if (u.uFade) R.gl.uniform1f(u.uFade, v); };
