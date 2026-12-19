// MONSOON POST — real 3D world (Three.js r128, vendored).
// Everything the player flies through is an object in one dusk strait:
// a procedural seaplane with true bank/pitch/yaw, karst towers, water with a
// sun-glitter path, lantern villages, torus rings, a jetty, a lit landing
// lane, rain and the monsoon wall. No painted backdrop, no sprite plane.
// Game state (S) stays the single source of truth; this module only renders.
import { mulberry, clamp } from './rng.js';

const XSCALE = 55;          // S.x -1..1  -> world units
const YSCALE = 0.09;        // altitude ft -> world units
const ZSCALE = 0.22;        // objective metres -> world units
const wx = x => x * XSCALE;
const wy = alt => Math.max(1.2, alt * YSCALE);
const wz = z => -z * ZSCALE;

let renderer, scene, camera, sun, hemi;
let plane, prop, propDisc, navL, navR, planeLight;
let water, waterTex, glitter, skyMat, wall, rain, rainPos;
let islands = [], clouds = [], lanternPts, spray, sprayPos, sprayVel;
let ringGroups = [], jetty, raft, laneGroup, crateMesh, chuteMesh;
let scroll = 0, lastT = 0, camPos = null, shake = 0;
const V = () => new THREE.Vector3();

function canvasTex(w, h, draw){
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---- sky: gradient dome with a low sun and a dark monsoon quarter
function buildSky(){
  skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { storm: { value: .3 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `
      varying vec3 vP; uniform float storm;
      void main(){
        vec3 d = normalize(vP);
        float h = clamp(d.y, -0.08, 1.0);
        vec3 horizon = mix(vec3(1.0,0.62,0.34), vec3(0.45,0.34,0.38), storm);
        vec3 mid     = mix(vec3(0.83,0.42,0.42), vec3(0.30,0.26,0.42), storm);
        vec3 zenith  = mix(vec3(0.16,0.20,0.42), vec3(0.08,0.10,0.24), storm);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.22, h));
        col = mix(col, zenith, smoothstep(0.18, 0.75, h));
        vec3 sunDir = normalize(vec3(-0.38, 0.10, -1.0));
        float s = max(dot(d, sunDir), 0.0);
        col += vec3(1.0,0.55,0.25) * pow(s, 18.0) * (1.0-storm*0.75) * 0.85;
        col += vec3(1.0,0.78,0.45) * pow(s, 220.0) * (1.0-storm*0.8) * 1.6;
        float wallSide = smoothstep(0.1, -0.7, d.x) * smoothstep(0.55, 0.05, h);
        col = mix(col, vec3(0.10,0.12,0.20), wallSide * (0.25 + storm*0.55));
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2400, 24, 16), skyMat);
  scene.add(dome);
}

// ---- water: scrolling sparkle texture + a sun glitter lane
function buildWater(){
  waterTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#14586b'; g.fillRect(0, 0, w, h);
    const r = mulberry(4242);
    for (let i = 0; i < 2600; i++){
      const y = r()*h, len = 6 + r()*46, x = r()*w;
      const warm = r() < .3;
      g.strokeStyle = warm ? 'rgba(255,170,90,' + (.05 + r()*.22) + ')'
                           : 'rgba(160,225,225,' + (.04 + r()*.16) + ')';
      g.lineWidth = 1 + r()*1.6;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (r()-.5)*3); g.stroke();
    }
    for (let i = 0; i < 130; i++){
      g.fillStyle = 'rgba(6,40,54,' + (.08 + r()*.18) + ')';
      g.beginPath(); g.ellipse(r()*w, r()*h, 20 + r()*70, 4 + r()*9, 0, 0, 7); g.fill();
    }
  });
  waterTex.repeat.set(46, 46);
  water = new THREE.Mesh(
    new THREE.PlaneGeometry(3600, 3600),
    new THREE.MeshStandardMaterial({ map: waterTex, color: 0x7fb6c0, roughness: .48, metalness: .22 })
  );
  water.rotation.x = -Math.PI/2; water.position.z = -900;
  water.receiveShadow = true;
  scene.add(water);
  // sun glitter path: additive streak plane running to the horizon
  const gTex = canvasTex(128, 512, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(255,150,60,0)');
    grad.addColorStop(.5, 'rgba(255,170,80,.55)');
    grad.addColorStop(1, 'rgba(255,150,60,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    const r = mulberry(777);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 900; i++) g.fillRect(r()*w, r()*h, 2 + r()*9, 1.5);
  });
  glitter = new THREE.Mesh(
    new THREE.PlaneGeometry(130, 2200),
    new THREE.MeshBasicMaterial({ map: gTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  glitter.rotation.x = -Math.PI/2;
  glitter.position.set(-560, .35, -1250);
  glitter.rotation.z = .16;
  scene.add(glitter);
}

// ---- karst tower: displaced lathe profile, vertex colours by height/slope
function karstGeometry(seed, height, radius){
  const r = mulberry(seed);
  const levels = 24, segs = 30;
  const prof = [];
  for (let i = 0; i <= levels; i++){
    const f = i / levels;
    prof.push(radius * (1.18 - f*.62) * (1 + Math.sin(f*9 + seed)*.13) * (f > .93 ? .35 : 1));
  }
  const pos = [], col = [], idx = [];
  const rock = new THREE.Color(0x47443f), rockWarm = new THREE.Color(0x6f5747);
  const veg = new THREE.Color(0x123c2e), vegLit = new THREE.Color(0x1f5c40);
  const sand = new THREE.Color(0xc9a86a);
  const wob = []; for (let j = 0; j < segs; j++) wob.push(.72 + r()*.55);
  for (let i = 0; i <= levels; i++){
    const f = i / levels, y = f * height - 4;
    for (let j = 0; j <= segs; j++){
      const a = j / segs * Math.PI * 2;
      const rad = prof[i] * wob[j % segs] * (1 + Math.sin(a*3 + seed + f*5)*.16);
      pos.push(Math.cos(a)*rad, y, Math.sin(a)*rad);
      let c;
      const strata = .5 + .5 * Math.sin(f*46 + Math.sin(a*2 + seed)*1.6);
      const grain = r();
      if (f < .045) c = sand.clone().lerp(rockWarm, grain*.35);
      else if (f > .5 && grain < .82) c = veg.clone().lerp(vegLit, grain*.9).multiplyScalar(.9 + strata*.14);
      else c = rock.clone().lerp(rockWarm, clamp(Math.cos(a + .7)*.5 + .5, 0, 1) * .85)
        .multiplyScalar(.86 + strata*.18 + grain*.1);
      if (f > .9) c = vegLit.clone().multiplyScalar(.85 + grain*.3);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < levels; i++) for (let j = 0; j < segs; j++){
    const a = i*(segs+1)+j, b = a+segs+1;
    idx.push(a, b, a+1, b, b+1, a+1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const karstMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .95, metalness: 0 });

function buildIslands(){
  const r = mulberry(1907);
  const lanternSpots = [];
  for (let i = 0; i < 34; i++){
    const side = i % 2 ? 1 : -1;
    const near = i < 10;
    const x = side * (near ? 95 + r()*90 : 170 + r()*330);
    const h = 34 + r()*78, rad = 26 + r()*44;
    const m = new THREE.Mesh(karstGeometry(300 + i*17, h, rad), karstMat());
    m.castShadow = true; m.receiveShadow = true;
    const baseZ = -r()*2600;
    m.position.set(x, 0, baseZ);
    m.rotation.y = r()*7;
    scene.add(m);
    islands.push({ mesh: m, baseZ, x });
    // foam collar where karst meets water — grounds the island in the sea
    const foam = new THREE.Mesh(
      new THREE.RingGeometry(rad*.98, rad*1.28, 36),
      new THREE.MeshBasicMaterial({ color: 0xdff2ee, transparent: true, opacity: .16, depthWrite: false }));
    foam.rotation.x = -Math.PI/2; foam.position.set(x, .45, baseZ);
    scene.add(foam);
    islands.push({ mesh: foam, baseZ, x });
    // a lantern village huddled at the waterline of some islands
    if (r() < .55){
      const village = new THREE.Group();
      const n = 4 + Math.floor(r()*5);
      for (let k = 0; k < n; k++){
        const hut = new THREE.Mesh(
          new THREE.BoxGeometry(4.5, 3, 4),
          new THREE.MeshStandardMaterial({ color: 0x4a3826, roughness: .9 }));
        hut.position.set((r()-.5)*26, 1.6, (r()-.5)*16);
        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(3.6, 2.2, 4),
          new THREE.MeshStandardMaterial({ color: 0x7a3b2a, roughness: .9, flatShading: true }));
        roof.position.copy(hut.position); roof.position.y += 2.6; roof.rotation.y = Math.PI/4;
        village.add(hut, roof);
        lanternSpots.push([x + hut.position.x - side*rad*.55, 3.4, baseZ + hut.position.z, i]);
      }
      village.position.set(x - side*rad*.55, 0, baseZ);
      scene.add(village);
      islands.push({ mesh: village, baseZ, x: village.position.x });
    }
  }
  // all village lanterns as one additive points cloud, recycled with islands
  const n = lanternSpots.length;
  const pos = new Float32Array(n*3);
  lanternSpots.forEach((s, i) => { pos.set([s[0], s[1], s[2]], i*3); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  lanternPts = new THREE.Points(g, new THREE.PointsMaterial({
    color: 0xffb84d, size: 3.2, sizeAttenuation: true, transparent: true,
    opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false }));
  lanternPts.userData.spots = lanternSpots;
  scene.add(lanternPts);
}

function buildCloudsAndWall(){
  const r = mulberry(555);
  // soft painted cloud puffs (sprites), sunset-lit tops, dusky bellies
  const cloudTex = canvasTex(256, 128, (g, w, h) => {
    const rr = mulberry(77);
    for (let i = 0; i < 46; i++){
      const cx = w*.14 + rr()*w*.72, cy = h*.34 + rr()*h*.34, rad = 30 + rr()*46;
      const grad = g.createRadialGradient(cx, cy - rad*.28, 0, cx, cy, rad);
      grad.addColorStop(0, 'rgba(214,128,128,.13)');
      grad.addColorStop(.45, 'rgba(96,68,102,.16)');
      grad.addColorStop(1, 'rgba(62,52,96,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.fill();
    }
  });
  for (let i = 0; i < 26; i++){
    const grp = new THREE.Group();
    const puffs = 2 + Math.floor(r()*3);
    for (let k = 0; k < puffs; k++){
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: cloudTex, transparent: true, depthWrite: false,
        opacity: .34 + r()*.3, fog: false }));
      s.position.set(k*46 - puffs*23 + (r()-.5)*22, (r()-.5)*14, (r()-.5)*26);
      s.scale.set(150 + r()*150, 40 + r()*30, 1);
      grp.add(s);
    }
    const baseZ = -r()*2600;
    grp.position.set((r()-.5)*1300, 210 + r()*150, baseZ);
    scene.add(grp);
    clouds.push({ mesh: grp, baseZ, x: grp.position.x, y: grp.position.y });
  }
  // the monsoon wall: a dark rain curtain far to port, closing with the clock
  const wallTex = canvasTex(256, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(20,24,42,.82)');
    grad.addColorStop(.75, 'rgba(26,32,52,.72)');
    grad.addColorStop(1, 'rgba(40,48,70,.25)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    const side = g.createLinearGradient(0, 0, w, 0);
    side.addColorStop(0, 'rgba(0,0,0,0)'); side.addColorStop(.16, 'rgba(0,0,0,1)');
    side.addColorStop(.84, 'rgba(0,0,0,1)'); side.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = side; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
    const rr = mulberry(31);
    for (let i = 0; i < 700; i++){
      g.strokeStyle = 'rgba(170,195,220,' + (.05 + rr()*.16) + ')';
      const x = rr()*w, y = rr()*h;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 4, y + 22 + rr()*40); g.stroke();
    }
  });
  wallTex.repeat.set(6, 1);
  // three offset rain sheets at different depths/opacities — parallax
  // depth instead of one flat curtain
  wall = new THREE.Group();
  [[0, 0, 0, .95, 2600, 620], [150, -30, -260, .55, 3000, 700], [-170, 40, 240, .4, 2300, 560]]
    .forEach(([ox, oy, oz, op, pw, ph]) => {
      const sheet = new THREE.Mesh(
        new THREE.PlaneGeometry(pw, ph),
        new THREE.MeshBasicMaterial({ map: wallTex, transparent: true, opacity: op, depthWrite: false, fog: false }));
      sheet.position.set(ox, oy, oz);
      sheet.rotation.y = Math.PI/2.6;
      wall.add(sheet);
    });
  wall.position.set(-1950, 320, -1000);
  scene.add(wall);
  // rain streaks around the camera
  const N = 900; rainPos = new Float32Array(N*3);
  for (let i = 0; i < N; i++){
    rainPos[i*3] = (Math.random()-.5)*260;
    rainPos[i*3+1] = Math.random()*170;
    rainPos[i*3+2] = -Math.random()*320 + 40;
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  rain = new THREE.Points(rg, new THREE.PointsMaterial({
    color: 0xbdd6e8, size: 1.15, transparent: true, opacity: .0, depthWrite: false }));
  scene.add(rain);
}

// ---- the seaplane: procedural model, red and cream, floats and all
function buildPlane(){
  plane = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xb8352a, roughness: .42, metalness: .18 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xf3e3c2, roughness: .5, metalness: .12 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x22303a, roughness: .6, metalness: .3 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd8e8, roughness: .12, metalness: .7 });
  const add = (geo, mat, x, y, z, rx=0, ry=0, rz=0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = true; plane.add(m); return m;
  };
  // fuselage: tapered body along -z (nose forward)
  const body = add(new THREE.CylinderGeometry(1.05, .42, 9.6, 14), cream, 0, 0, .4, Math.PI/2);
  body.scale.y = 1; // cylinder axis now z after rotation
  add(new THREE.SphereGeometry(1.05, 14, 10), red, 0, 0, -4.35).scale.set(1, .96, 1.15); // cowling
  add(new THREE.SphereGeometry(.78, 14, 10), glass, 0, .72, -2.1).scale.set(.92, .72, 1.7); // canopy
  add(new THREE.CylinderGeometry(.5, .16, 3.4, 10), red, 0, .28, 5.4, Math.PI/2 - .12); // tail cone
  // stripe
  add(new THREE.CylinderGeometry(1.07, .8, 2.6, 14, 1, true), red, 0, 0, -.6, Math.PI/2);
  // high wing with slight dihedral halves + red tips
  for (const s of [-1, 1]){
    const wing = add(new THREE.BoxGeometry(7.6, .22, 2.15), cream, s*3.85, 1.18, -1.15, 0, 0, s*.055);
    wing.geometry.translate(0, 0, 0);
    add(new THREE.BoxGeometry(1.5, .24, 2.15), red, s*7.35, 1.38, -1.15, 0, 0, s*.055);
    add(new THREE.CylinderGeometry(.07, .07, 3.4, 6), dark, s*1.7, .1, -1.3, 0, 0, s*.62); // strut
  }
  // tail feathers
  add(new THREE.BoxGeometry(.18, 2.5, 1.9), red, 0, 1.35, 6.1, -.18);
  add(new THREE.BoxGeometry(4.6, .16, 1.5), cream, 0, .55, 6.25);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(.9, .18, 1.5), red, s*2.05, .55, 6.25);
  // floats on struts
  for (const s of [-1, 1]){
    const fl = add(new THREE.CylinderGeometry(.42, .3, 7.6, 10), red, s*1.85, -2.15, -.5, Math.PI/2);
    add(new THREE.SphereGeometry(.42, 10, 8), red, s*1.85, -2.15, -4.25).scale.set(1, 1, 1.5);
    add(new THREE.CylinderGeometry(.06, .06, 1.9, 6), dark, s*1.55, -1.15, -2.6, 0, 0, s*.34);
    add(new THREE.CylinderGeometry(.06, .06, 1.9, 6), dark, s*1.55, -1.15, 1.4, 0, 0, s*.34);
  }
  // propeller: two blades + translucent disc, spins with throttle
  prop = new THREE.Group(); prop.position.set(0, 0, -5.62);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(.34, 5.6, .1),
    new THREE.MeshStandardMaterial({ color: 0x2c2118, roughness: .5 }));
  const blade2 = blade.clone(); blade2.rotation.z = Math.PI/2;
  const hub = new THREE.Mesh(new THREE.SphereGeometry(.34, 10, 8), dark);
  prop.add(blade, blade2, hub); plane.add(prop);
  propDisc = new THREE.Mesh(new THREE.CircleGeometry(2.85, 28),
    new THREE.MeshBasicMaterial({ color: 0xd8e4e4, transparent: true, opacity: .13, side: THREE.DoubleSide, depthWrite: false }));
  propDisc.position.copy(prop.position); plane.add(propDisc);
  // nav lights + a warm lantern glow so she reads against the dusk
  navL = add(new THREE.SphereGeometry(.17, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff4444 }), -8.05, 1.42, -1.15);
  navR = add(new THREE.SphereGeometry(.17, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x44ff88 }), 8.05, 1.42, -1.15);
  planeLight = new THREE.PointLight(0xffc98a, .85, 60);
  planeLight.position.set(0, 2.5, 2); plane.add(planeLight);
  plane.scale.setScalar(1.12); scene.add(plane);
  // spray behind the floats when she skims
  const N = 260; sprayPos = new Float32Array(N*3); sprayVel = new Float32Array(N*3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
  spray = new THREE.Points(g, new THREE.PointsMaterial({
    color: 0xeaf6f6, size: 1.5, transparent: true, opacity: .0, depthWrite: false }));
  scene.add(spray);
}

// ---- objectives: rings, jetty/raft, landing lane, falling crate
function buildObjectives(){
  for (let i = 0; i < 3; i++){
    const grp = new THREE.Group();
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(11, .62, 12, 44),
      new THREE.MeshStandardMaterial({ color: 0xffb84d, emissive: 0xe86a00, emissiveIntensity: .95, roughness: .35 }));
    torus.scale.y = .72; torus.castShadow = true;
    const inner = new THREE.Mesh(
      new THREE.TorusGeometry(10.1, .2, 8, 44),
      new THREE.MeshBasicMaterial({ color: 0xffe2ae, transparent: true, opacity: .85 }));
    inner.scale.y = .72;
    grp.add(torus, inner);
    const beads = new THREE.Group();
    for (let k = 0; k < 14; k++){
      const a = k / 14 * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(.4, 8, 8),
        new THREE.MeshBasicMaterial({ color: k % 2 ? 0xffd166 : 0xff9a3c }));
      b.position.set(Math.cos(a)*11, Math.sin(a)*11*.72, 0);
      beads.add(b);
    }
    grp.add(beads);
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 5.5, 130, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffb84d, transparent: true, opacity: .07,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    pillar.position.y = -58;
    grp.add(pillar);
    grp.userData = { torus, inner, beads, pillar };
    scene.add(grp); ringGroups.push(grp);
  }
  // jetty: planks, posts into the water, hut, lanterns, target ring
  jetty = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x5d4430, roughness: .95 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(30, 1, 9), wood);
  deck.position.y = 2.2; deck.castShadow = deck.receiveShadow = true; jetty.add(deck);
  for (let i = 0; i < 8; i++){
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, 5, 7), wood);
    post.position.set(-13 + i*3.7, 0, i % 2 ? 3.6 : -3.6); jetty.add(post);
  }
  const hut = new THREE.Mesh(new THREE.BoxGeometry(7, 4.4, 6),
    new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: .9 }));
  hut.position.set(-9, 4.9, 0); hut.castShadow = true; jetty.add(hut);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 3, 4),
    new THREE.MeshStandardMaterial({ color: 0x8a4030, roughness: .9, flatShading: true }));
  roof.position.set(-9, 8.6, 0); roof.rotation.y = Math.PI/4; jetty.add(roof);
  for (let i = 0; i < 6; i++){
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.55, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffc266 }));
    lamp.position.set(-14 + i*5.6, 4.6, 3.8); jetty.add(lamp);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 2.2, 5), wood);
    pole.position.set(lamp.position.x, 3.4, 3.8); jetty.add(pole);
  }
  const target = new THREE.Mesh(new THREE.RingGeometry(9, 11.4, 36),
    new THREE.MeshBasicMaterial({ color: 0xffb84d, transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false }));
  target.rotation.x = -Math.PI/2; target.position.y = .5; jetty.add(target);
  jetty.userData.target = target;
  const jettyLight = new THREE.PointLight(0xffb84d, 1.1, 90);
  jettyLight.position.set(0, 9, 0); jetty.add(jettyLight);
  scene.add(jetty);
  // rescue raft
  raft = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(9, 1.6, 4.4),
    new THREE.MeshStandardMaterial({ color: 0x74522f, roughness: .9 }));
  hull.position.y = .8; hull.castShadow = true; raft.add(hull);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, 8, 6), wood);
  mast.position.y = 5; raft.add(mast);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(.7, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffd166 }));
  beacon.position.y = 9.2; raft.add(beacon);
  raft.userData.beacon = beacon;
  const raftTarget = target.clone(); raft.add(raftTarget);
  scene.add(raft);
  // landing lane: dark strip on the water, buoy rows, threshold lights
  laneGroup = new THREE.Group();
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(34, 300),
    new THREE.MeshStandardMaterial({ color: 0x082f42, roughness: .3, metalness: .3, transparent: true, opacity: .96 }));
  strip.rotation.x = -Math.PI/2; strip.position.set(0, .42, -120);
  strip.receiveShadow = true; laneGroup.add(strip);
  const buoyGeo = new THREE.SphereGeometry(.85, 9, 9);
  const buoyMat = new THREE.MeshBasicMaterial({ color: 0xffc266 });
  const buoys = new THREE.InstancedMesh(buoyGeo, buoyMat, 34);
  const m4 = new THREE.Matrix4();
  let bi = 0;
  for (let i = 0; i < 17; i++) for (const s of [-1, 1]){
    m4.makeTranslation(s*16.5, 1, 18 - i*17);
    buoys.setMatrixAt(bi++, m4);
  }
  laneGroup.add(buoys);
  for (let i = 0; i < 7; i++){
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 11),
      new THREE.MeshBasicMaterial({ color: 0xfff3d6, transparent: true, opacity: .75, depthWrite: false }));
    dash.rotation.x = -Math.PI/2; dash.position.set(0, .55, -8 - i*38);
    laneGroup.add(dash);
  }
  for (const s of [-1, 1]){
    const th = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x7ee08a }));
    th.position.set(s*16.5, 2.2, 22); laneGroup.add(th);
  }
  scene.add(laneGroup);
  // falling cargo crate with a parachute
  crateMesh = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.9, 2.4),
    new THREE.MeshStandardMaterial({ color: 0xc9a86a, roughness: .85 }));
  crateMesh.castShadow = true; crateMesh.visible = false; scene.add(crateMesh);
  chuteMesh = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.8, 12, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xfff3d6, roughness: .8, side: THREE.DoubleSide }));
  chuteMesh.visible = false; scene.add(chuteMesh);
}

export function initWorld3D(glCanvas){
  renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = !new URLSearchParams(location.search).has('lowfx');
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x584a63, .00062);
  camera = new THREE.PerspectiveCamera(62, 1280/800, .1, 5200);
  hemi = new THREE.HemisphereLight(0x8a7ab8, 0x14424e, .75);
  scene.add(hemi);
  sun = new THREE.DirectionalLight(0xff9a48, 1.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -160; sun.shadow.camera.right = 160;
  sun.shadow.camera.top = 160; sun.shadow.camera.bottom = -160;
  sun.shadow.camera.near = 10; sun.shadow.camera.far = 1400;
  sun.shadow.bias = -0.0006;
  scene.add(sun); scene.add(sun.target);
  const fill = new THREE.DirectionalLight(0x5a7ab8, .35);
  fill.position.set(300, 220, 420); scene.add(fill);
  buildSky(); buildWater(); buildIslands(); buildCloudsAndWall();
  buildPlane(); buildObjectives();
  camPos = V().set(0, 48, 34);
}
export function resizeWorld3D(w, h){
  if (!renderer) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}

function recycleZ(baseZ, span){
  let z = baseZ + (scroll % span);
  if (z > 190) z -= span;
  return z;
}

export function renderWorld3D(S, t, shot){
  if (!renderer) return;
  const dt = shot ? 0 : clamp(t - lastT, 0, .05);
  lastT = t;
  const flying = S.mode === 'fly' || S.mode === 'decision' || shot === 'cover';
  const speedWorld = flying ? S.speed * 2.05 * ZSCALE : 7;
  if (!shot) scroll += speedWorld * dt * (S.paused ? 0 : 1);
  if (shot) scroll = 640;

  const storm = clamp(S.stormFrac || 0, 0, 1);
  skyMat.uniforms.storm.value = .18 + storm*.72;
  scene.fog.color.setHSL(.78 - storm*.06, .32, .34 - storm*.13);
  scene.fog.density = .0005 + storm*.00085;
  sun.intensity = 1.35 - storm*.6;
  hemi.intensity = .75 - storm*.25;
  wall.position.x = -1950 + storm*700;
  rain.material.opacity = clamp((storm - .12) * .85 + (S.sortie > 4 ? .14 : 0), 0, .62);

  // plane pose from the flight model: real bank, pitch and yaw in the world
  const px = wx(S.x), py = wy(S.alt);
  const sinkBob = Math.sin(t*2.1) * .16 + (S.gustNow || 0) * Math.sin(t*7.3) * .3;
  plane.position.set(px, py + sinkBob, 0);
  const lossSink = S.mode === 'loss' ? 1 : 0;
  plane.rotation.set(
    -S.pitch * .52 + lossSink*.35,                 // pitch (nose up = rotate x negative)
    -S.bank * .38,                                  // yaw into the turn
    S.bank * .95 + lossSink*.5,                     // bank roll
    'YXZ'
  );
  if (S.mode === 'loss') plane.position.y = Math.max(2.2, py - 14);
  prop.rotation.z += dt * (6 + S.throttle*46) * (shot ? 0 : 1);
  if (shot) prop.rotation.z = .7;
  propDisc.material.opacity = .05 + S.throttle*.12;
  const blink = (t % 1.1) < .14;
  navL.visible = navR.visible = blink || shot;
  planeLight.intensity = .65 + Math.sin(t*9)*.12;

  // sun + shadow frustum follow the plane
  sun.position.set(px - 420, 210, -760);
  sun.target.position.set(px, 0, -160);

  // water streams past; glitter shimmers
  waterTex.offset.y = (scroll * .011) % 1;
  waterTex.offset.x = Math.sin(t*.05)*.01;
  glitter.material.opacity = .17 + Math.sin(t*2.7)*.04 - storm*.08;

  // islands and villages recycle along the strait
  for (const it of islands){
    it.mesh.position.z = recycleZ(it.baseZ, 2600);
    it.mesh.position.x = it.x;
  }
  const lp = lanternPts.geometry.attributes.position;
  lanternPts.userData.spots.forEach((s, i) => {
    lp.setXYZ(i, s[0], s[1] + Math.sin(t*3 + i)*.14, recycleZ(s[2], 2600));
  });
  lp.needsUpdate = true;
  lanternPts.material.size = 3 + Math.sin(t*4.2)*.5;
  for (const c of clouds){
    c.mesh.position.z = recycleZ(c.baseZ, 2600);
    c.mesh.position.x = c.x + Math.sin(t*.07 + c.baseZ)*16 - storm*40;
    c.mesh.position.y = c.y - storm*26;
  }

  // rain falls around the plane, slanted by speed and bank
  if (rain.material.opacity > .01 && !shot){
    const fall = (150 + S.speed*.5) * dt;
    for (let i = 0; i < rainPos.length; i += 3){
      rainPos[i+1] -= fall;
      rainPos[i] += (S.bank*26 - 9) * dt;
      rainPos[i+2] += speedWorld * dt;
      if (rainPos[i+1] < 0) rainPos[i+1] += 170;
      if (rainPos[i+2] > 45) rainPos[i+2] -= 330;
      if (rainPos[i] > px + 150) rainPos[i] -= 300;
      if (rainPos[i] < px - 150) rainPos[i] += 300;
    }
    rain.geometry.attributes.position.needsUpdate = true;
  }
  rain.position.set(0, 0, 0);

  // spray and wake when she skims the swell
  const skim = clamp(1 - S.alt / 150, 0, 1) * (flying ? 1 : 0);
  spray.material.opacity = skim * .85;
  if (skim > .02 && !shot){
    for (let i = 0; i < sprayPos.length; i += 3){
      sprayVel[i+1] -= 60*dt;
      sprayPos[i] += sprayVel[i]*dt;
      sprayPos[i+1] += sprayVel[i+1]*dt;
      sprayPos[i+2] += (sprayVel[i+2] + speedWorld) * dt;
      if (sprayPos[i+1] < 0 || sprayPos[i+2] > 60){
        const s = Math.random() < .5 ? -1 : 1;
        sprayPos[i] = px + s*1.85 + (Math.random()-.5)*1.4;
        sprayPos[i+1] = .6;
        sprayPos[i+2] = 3.5;
        sprayVel[i] = s*(4 + Math.random()*9) - S.bank*8;
        sprayVel[i+1] = 7 + Math.random()*13*skim;
        sprayVel[i+2] = 16 + Math.random()*22;
      }
    }
    spray.geometry.attributes.position.needsUpdate = true;
  }

  // rings: torus gates in the world, next one pulsing with its light pillar
  const nextRing = S.rings ? S.rings.find(r => r.z > 0) : null;
  ringGroups.forEach((grp, i) => {
    const ring = S.rings && S.rings[i];
    const show = flying && S.stage === 0 && ring && ring.z > 55;
    grp.visible = !!show;
    if (!show) return;
    grp.position.set(wx(ring.x), wy(ring.alt), wz(ring.z));
    const isNext = ring === nextRing;
    const u = grp.userData;
    u.beads.rotation.z = t * (isNext ? 1.5 : .6);
    const pulse = isNext ? 1 + Math.sin(t*5)*.045 : 1;
    grp.scale.setScalar(pulse);
    u.torus.material.emissiveIntensity = ring.done ? .25 : isNext ? 1.5 : .95;
    u.torus.material.color.set(ring.done ? 0x4fae5a : 0xd96a00);
    u.pillar.material.opacity = isNext ? .1 + Math.sin(t*5)*.035 : .035;
    u.inner.material.opacity = isNext ? .95 : .5;
  });

  // jetty or raft for the drop / rescue stage
  const showZone = flying && S.stage === 1 && S.zone;
  jetty.visible = !!showZone && !S.sortieData.rescue;
  raft.visible = !!showZone && !!S.sortieData.rescue;
  if (showZone){
    const grp = S.sortieData.rescue ? raft : jetty;
    grp.position.set(wx(S.zone.x), Math.sin(t*1.4)*.35, wz(S.zone.z));
    grp.rotation.z = Math.sin(t*1.1)*.012;
    const target = grp.userData.target;
    if (target) target.material.opacity = .55 + Math.sin(t*4.4)*.3;
    if (raft.userData.beacon) raft.userData.beacon.material.color.setHex((t % 1) < .5 ? 0xffd166 : 0xff8a3c);
  }
  // falling crate under its parachute
  const showCrate = !!(S.crate && flying);
  crateMesh.visible = chuteMesh.visible = showCrate;
  if (showCrate){
    const fall = clamp((S.crate.y - 540) / 260, 0, 1);
    crateMesh.position.set(px, Math.max(2, py - 4 - fall*(py - 6)), -26 - fall*30);
    crateMesh.rotation.y = t*1.3;
    chuteMesh.position.copy(crateMesh.position); chuteMesh.position.y += 3.4;
  }

  // landing lane
  const showLane = flying && S.stage === 2 && S.lane;
  laneGroup.visible = !!showLane;
  if (showLane) laneGroup.position.set(wx(S.lane.x), 0, wz(S.lane.z));

  // chase camera: lagged, rolls against the bank, FOV widens with speed
  shake = Math.max(0, shake - dt*2.2);
  const gustShake = (S.gustNow || 0) * .5 + shake;
  let desired, look;
  if (S.cockpit && S.mode === 'fly'){
    desired = V().set(px, py + 1.7, -2.4);
    look = V().set(px - S.bank*46, py + S.pitch*22 - 3, -190);
    camPos.copy(desired);
    plane.visible = true;
  } else {
    const back = 23 + S.speed*.04, up = 7.2 + S.alt*.01;
    desired = V().set(px - S.bank*7, py + up, back);
    const k = shot ? 1 : 1 - Math.pow(.0018, dt);
    camPos.lerp(desired, clamp(k, 0, 1));
    look = V().set(px + S.bank*10, py + 2.2 + S.pitch*7, -120);
  }
  camera.position.copy(camPos);
  camera.position.x += Math.sin(t*31)*gustShake*.22;
  camera.position.y += Math.cos(t*27)*gustShake*.2;
  camera.lookAt(look);
  camera.rotation.z += S.bank * .34;   // horizon tilts against the roll
  const targetFov = 60 + clamp((S.speed - 92) / 76, 0, 1) * 11;
  if (Math.abs(camera.fov - targetFov) > .05){
    camera.fov += (targetFov - camera.fov) * clamp(dt*3, 0, 1);
    camera.updateProjectionMatrix();
  }
  renderer.render(scene, camera);
}
export function thump3D(amount){ shake = Math.min(1.6, shake + amount); }
export function worldStats(){
  return renderer ? { calls: renderer.info.render.calls, tris: renderer.info.render.triangles } : null;
}
