// MONSOON POST — campaign orchestration: sorties, stages, decisions, refits,
// scoring, feats, and the deterministic screenshot states (?shot=cover|title|win|loss|decision).
import { W, H, COL, TUNING } from './config.js';
import { SORTIES, REFITS, RADIO, EVENTS } from './campaign.js';
import { mulberry, clamp, fmtTime } from './rng.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { stepFlight } from './flight.js';
import { initWorld3D, resizeWorld3D, renderWorld3D, thump3D, worldStats } from './world3d.js';
import { drawHud } from './hud.js';
import { drawTitle, drawDecision, drawRefit, drawEnd } from './screens.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
initWorld3D(document.getElementById('gl'));
const input = new Input(canvas);
const sound = new Sound();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

function fit(){
  const scale = Math.min(innerWidth / W, innerHeight / H);
  const wpx = Math.floor(W * scale), hpx = Math.floor(H * scale);
  canvas.style.width = wpx + 'px'; canvas.style.height = hpx + 'px';
  const wrap = document.getElementById('wrap');
  wrap.style.width = wpx + 'px'; wrap.style.height = hpx + 'px';
  const gl = document.getElementById('gl');
  gl.style.width = wpx + 'px'; gl.style.height = hpx + 'px';
  resizeWorld3D(W, H);
}
addEventListener('resize', fit); fit();

const S = {
  mode: 'title', sortie: 0, stage: 0, score: 0, medals: 0,
  best: Number(localStorage.getItem('monsoon-post-best') || 0),
  feats: new Set(), landings: [], ringsTotal: 0, ringsDone: 0, ringsMissed: 0,
  x: 0, alt: 420, speed: 112, throttle: .62, pitch: 0, bank: 0, heading: 42,
  vspeed: 0, fuel: 100, airframe: 100, storm: 160, stormTotal: 160, stormFrac: 0,
  wind: 6, gustNow: 0, distance: 0, paused: false, cockpit: false, stalling: false,
  mods: null, rings: [], zone: null, lane: null, crate: null, particles: [],
  objective: '', radio: '', flash: '', flashT: 0, flashGood: true,
  event: null, eventDone: false, refitChoices: [], usedRefits: new Set(),
  landingGrade: '', lossTitle: '', lossBody: '', goArounds: 0, dropped: false,
  get sortieData(){ return SORTIES[this.sortie]; },
  get band(){ return this.sortieData.band; },
};
function freshMods(){
  return { fuelCap:100, climb:1, burn:1, hull:100, stall:0, stormBonus:0,
           gust:1, topSpeed:0, sight:0, steady:1, score:1 };
}
S.mods = freshMods();
window.__game = S; window.__sound = sound; window.__worldStats = worldStats; // playtest hooks

function addScore(n){ S.score += Math.round(n * S.mods.score); }
function feat(i){ if (!S.feats.has(i)){ S.feats.add(i); flash('Feat — ' + ['',''][0] + featName(i), true); } }
const FEAT_NAMES = ['First ring threaded','Clean sweep: 3 rings','Bullseye drop','Feather landing',
  'Threaded at band centre','Landed in a crosswind','Sortie with fuel to spare','Pressed on, hurt',
  'Diverted and lived','Rescue pickup made','Night sortie flown','Squall line crossed',
  'No ring missed all day','Half the strait done','Landed under 70 kt','Storm beaten by 30s+',
  'Airframe untouched','The last mail delivered'];
function featName(i){ return FEAT_NAMES[i]; }
function flash(text, good=true){ S.flash = text; S.flashGood = good; S.flashT = 2.4; }

function startCampaign(){
  S.score = 0; S.medals = 0; S.feats = new Set(); S.landings = [];
  S.ringsTotal = 0; S.ringsMissed = 0; S.mods = freshMods(); S.usedRefits = new Set();
  S.airframe = 100;
  startSortie(0);
}
function startSortie(i){
  S.sortie = i; S.stage = 0; S.ringsDone = 0; S.landingGrade = '';
  S.eventDone = false; S.goArounds = 0; S.dropped = false; S.crate = null;
  const d = S.sortieData, r = mulberry(7700 + i * 131);
  S.x = 0; S.alt = 430; S.speed = 112; S.throttle = .62; S.pitch = 0; S.bank = 0;
  S.heading = 38 + i * 7; S.vspeed = 0;
  S.fuel = S.mods.fuelCap;
  S.storm = S.stormTotal = d.storm + S.mods.stormBonus;
  S.wind = (r() < .5 ? -1 : 1) * d.wind;
  // rings offset laterally and vertically — never on the centre line twice
  S.rings = [0,1,2].map(k => ({
    x: (r()*2-1) * (.55 + i*.05), alt: 240 + r()*430, z: 760 + k*820, done:false
  }));
  S.zone = { x:(r()*2-1)*.5, z: 1250 };
  S.lane = { x:(r()*2-1)*.45, z: 2950 };
  S.radio = RADIO[i];
  S.objective = 'Thread the ring at ' + d.band[0] + '–' + d.band[1] + ' kt';
  S.mode = 'fly'; S.paused = false;
  flash('Sortie ' + (i+1) + ' — ' + d.name, true);
}

function lose(title, body){
  S.mode = 'loss'; S.lossTitle = title; S.lossBody = body;
  sound.lose(); sound.setEngine(0, false);
  if (S.score > S.best){ S.best = S.score; localStorage.setItem('monsoon-post-best', String(S.best)); }
}
function win(){
  S.mode = 'win'; feat(17); sound.win(); sound.setEngine(0, false);
  if (S.ringsMissed === 0) feat(12);
  if (S.airframe >= S.mods.hull - 1) feat(16);
  if (S.score > S.best){ S.best = S.score; localStorage.setItem('monsoon-post-best', String(S.best)); }
  for (let i=0;i<130;i++) S.particles.push({
    x: Math.random()*W, y: -20-Math.random()*300, vx:(Math.random()-.5)*40,
    vy: 60+Math.random()*110, c:['#ffd166','#ff6b4a','#39d0c4','#fff3d6'][i%4], r:3+Math.random()*4, a:Math.random()*7
  });
}

function burst(x, y, colour, n=22){
  for (let i=0;i<n;i++) S.particles.push({
    x, y, vx:(Math.random()-.5)*260, vy:-Math.random()*190-30,
    c:colour, r:2+Math.random()*3.5, a:Math.random()*7, grav:520, life:1.1
  });
}

function maybeEvent(){
  if (S.eventDone || S.sortie === 0 || Math.random() > .62) return;
  S.eventDone = true;
  S.event = EVENTS[Math.floor(Math.random()*EVENTS.length)];
  S.mode = 'decision'; sound.alarm();
}

function judgeRing(ring){
  const dx = Math.abs(S.x - ring.x), dalt = Math.abs(S.alt - ring.alt);
  const tolX = TUNING.ringRadiusX - S.sortie*.008, tolAlt = TUNING.ringRadiusAlt - S.sortie*4;
  const inBand = S.speed >= S.band[0] && S.speed <= S.band[1];
  if (dx <= tolX && dalt <= tolAlt){
    ring.done = true; S.ringsDone++; S.ringsTotal++;
    const centre = 1 - (dx/tolX + dalt/tolAlt)/2;
    const pts = Math.round(300 + centre*500 + (inBand ? 350 : 0));
    addScore(pts);
    const perfect = centre > .72 && inBand;
    flash(perfect ? 'Dead centre, in the band +' + pts : inBand ? 'Threaded +' + pts : 'Threaded — outside the speed band +' + pts, true);
    sound.ring(perfect); burst(W/2 + S.x*46, 430, '#ffd166');
    feat(0);
    if (perfect) feat(4);
    if (S.ringsDone === 3) feat(1);
  } else {
    S.ringsMissed++;
    flash(dx > tolX ? 'Ring missed — off the line' : 'Ring missed — wrong height', false);
    sound.miss();
  }
  if (S.rings.every(r => r.z <= 0)){
    S.stage = 1;
    S.objective = S.sortieData.rescue
      ? 'Swoop low & slow over the raft — under 120 ft, under 108 kt'
      : 'Line up the jetty, then Space to drop — low helps';
    S.radio = RADIO[S.sortie];
    maybeEvent();
  }
}

function judgeDrop(){
  const zone = S.zone;
  const dx = Math.abs(S.x - zone.x);
  const timing = Math.abs(zone.z - 60);
  if (dx < .5 && timing < 260 && S.alt < 460){
    const q = clamp(1 - (dx/.5)*.5 - (timing/260)*.5, 0, 1);
    const pts = Math.round(400 + q*900);
    addScore(pts);
    flash(q > .8 ? 'Bullseye — sacks on the jetty +' + pts : 'Cargo away, on the jetty +' + pts, true);
    if (q > .8) feat(2);
    sound.splash();
  } else {
    flash(S.alt >= 460 ? 'Too high — the sacks burst on the rocks' : 'Cargo in the sea. The village will fish it out.', false);
    sound.splash();
  }
  S.stage = 2;
  S.objective = 'Land the lit lane: centred, under ' + (96 + S.mods.stall) + ' kt, gentle sink';
}
function judgePickup(){
  addScore(1100); feat(9);
  flash('Both fishers aboard — wrapped in mail sacks +1100', true);
  sound.ring(true); S.stage = 2;
  S.objective = 'Land the lit lane: centred, under ' + (96 + S.mods.stall) + ' kt, gentle sink';
}

function judgeLanding(){
  const dx = Math.abs(S.x - S.lane.x);
  const sink = -S.vspeed;
  if (S.speed > 142 || sink > 1150 || dx > .74){
    S.airframe -= 46; sound.thud(true); burst(W/2, 600, '#e8f4f4', 34);
    if (S.airframe <= 0) return lose('BROKE UP ON THE WATER', 'Too fast, too steep, or off the lane — the floats folded.');
    flash('Heavy arrival — airframe ' + Math.round(S.airframe) + '. Go around!', false);
    S.alt = 190; S.speed = Math.max(S.speed, 96); S.lane.z = 2450; S.goArounds++;
    return;
  }
  let grade, pts;
  if (dx < .16 && S.speed < 84 && sink < 340){ grade = 'S'; pts = 1600; S.medals++; feat(3); }
  else if (dx < .30 && S.speed < 96 && sink < 560){ grade = 'A'; pts = 1150; S.medals++; }
  else if (dx < .45 && S.speed < 110){ grade = 'B'; pts = 750; }
  else { grade = 'C'; pts = 420; S.airframe -= 12; }
  S.landingGrade = grade; S.landings.push(grade);
  addScore(pts);
  if (Math.abs(S.wind) >= 15) feat(5);
  if (S.speed < 70) feat(14);
  if (S.fuel > S.mods.fuelCap*.35) feat(6);
  if (S.storm > 30) feat(15);
  if (S.sortie === 4) feat(10);
  if (S.sortie === 6) feat(11);
  if (S.sortie === 3) feat(13);
  sound.splash(); sound.thud(false);
  flash('Down safe — grade ' + grade + ' +' + pts, true);
  S.stage = 3;
  if (S.sortie === 7) return win();
  // refit choice: three not yet taken
  const pool = REFITS.filter(r => !S.usedRefits.has(r.id));
  const r = mulberry(Date.now() % 100000);
  S.refitChoices = [];
  while (S.refitChoices.length < 3 && pool.length){
    S.refitChoices.push(pool.splice(Math.floor(r()*pool.length), 1)[0]);
  }
  S.mode = 'refit';
}

function update(dt, t){
  S.flashT = Math.max(0, S.flashT - dt);
  for (const p of S.particles){
    p.x += p.vx*dt; p.y += p.vy*dt; p.a += dt*3;
    if (p.grav) p.vy += p.grav*dt;
    if (p.life !== undefined) p.life -= dt;
  }
  S.particles = S.particles.filter(p => p.y < H+30 && (p.life === undefined || p.life > 0));

  if (input.hit('m')){ sound.muted = !sound.muted; flash(sound.muted ? 'Sound off' : 'Sound on', true); }
  if (input.hit('c') && S.mode === 'fly') S.cockpit = !S.cockpit;
  if (input.hit('p') && S.mode === 'fly') S.paused = !S.paused;

  if (S.mode === 'title'){
    S.x = Math.sin(t*.24)*.22; S.bank = Math.sin(t*.24+.6)*.14; S.pitch = Math.sin(t*.5)*.08;
    S.alt = 430; S.speed = 112; S.throttle = .62; S.stormFrac = .30; S.sortie = 1;
    S.heading = 46 + Math.sin(t*.1)*8;
    if (input.hit('enter','click')){ sound.ensure(); sound.click(); startCampaign(); }
    return;
  }
  if (S.mode === 'win' || S.mode === 'loss'){
    if (input.hit('enter')){ sound.ensure(); startCampaign(); }
    return;
  }
  if (S.mode === 'decision'){
    if (input.hit('1')){
      S.airframe -= 16; S.mods.burn *= 1.18; feat(7);
      flash('Pressing on — she\'ll hold. Probably.', true);
      S.mode = 'fly'; sound.click();
      if (S.airframe <= 0) lose('THE FAULT WON', 'Pressed on once too often; the engine quit over the reef.');
    } else if (input.hit('2')){
      S.storm -= 35; S.fuel = Math.max(0, S.fuel - 12);
      S.airframe = Math.min(S.mods.hull, S.airframe + 14); feat(8);
      flash('Diverted, patched, back in the air', true);
      S.mode = 'fly'; sound.click();
    }
    return;
  }
  if (S.mode === 'refit'){
    for (let i=0;i<3;i++) if (input.hit(String(i+1)) && S.refitChoices[i]){
      const choice = S.refitChoices[i];
      S.usedRefits.add(choice.id); choice.apply(S);
      sound.click();
      startSortie(S.sortie + 1);
      flash('Refit fitted: ' + choice.name, true);
    }
    return;
  }
  if (S.paused) return;

  // ---- flying
  sound.ensure();
  stepFlight(S, input, dt, t);
  sound.setEngine(S.throttle, true);
  const dz = S.speed * dt * 2.05;

  if (S.stage === 0){
    for (const ring of S.rings){
      if (ring.z > 0){ ring.z -= dz; if (ring.z <= 0) judgeRing(ring); }
    }
    const next = S.rings.find(r => r.z > 0);
    if (next) S.objective = 'Ring ' + (S.ringsDone + S.ringsMissed + 1) + ' of 3 · ' +
      Math.round(next.z) + ' m · hold ' + S.band[0] + '–' + S.band[1] + ' kt';
  } else if (S.stage === 1){
    S.zone.z -= dz;
    if (S.crate){ S.crate.y += dt*260; S.crate.x += dt*30; }
    if (S.sortieData.rescue){
      if (S.zone.z <= 40 && S.zone.z > -140 && S.alt < 125 && S.speed < 110 && Math.abs(S.x - S.zone.x) < .42){
        judgePickup();
      } else if (S.zone.z <= -160){
        flash('Too high or too fast — the raft slips astern', false); sound.miss();
        S.stage = 2; S.objective = 'Land the lit lane: centred, slow, gentle sink';
      }
    } else if (input.hit('space') && !S.dropped){
      S.dropped = true; sound.drop();
      S.crate = { x: W/2 + S.x*46, y: 560 };
      setTimeout(()=>{}, 0);
      judgeDrop();
    } else if (S.zone.z <= -220 && !S.dropped){
      flash('Jetty astern — cargo still aboard', false); sound.miss();
      S.stage = 2; S.objective = 'Land the lit lane: centred, slow, gentle sink';
    }
  } else if (S.stage === 2){
    S.lane.z -= dz;
    if (S.alt <= 16 && S.lane.z < 760) judgeLanding();
    else if (S.lane.z <= -650){
      if (S.goArounds >= 1) return lose('OVERSHOT INTO THE SQUALL', 'Two passes missed; the lane lights vanished in rain.');
      S.goArounds++; S.lane.z = 2450; S.storm -= 12;
      flash('Overshot — going around, storm closer', false); sound.alarm();
    }
  }

  // water contact outside the landing stage
  if (S.alt <= 3 && S.stage < 2){
    if (S.vspeed < -430 || S.speed > 140)
      return lose('DITCHED HARD', 'The floats dug in and the strait took the mail plane.');
    S.airframe -= 9*dt*10; S.alt = 26; S.vspeed = 120;
    flash('Skimming the swell — climb!', false); sound.splash();
    if (S.airframe <= 0) return lose('HULL GONE', 'One skim too many; she settled and would not rise.');
  }
  if (S.stalling && Math.random() < dt*2) sound.alarm();
  if (S.storm <= 0) return lose('THE WALL CAUGHT YOU', 'Rain, then nothing. The strait closed with the mail still aboard.');
  if (S.fuel <= 0 && S.alt <= 8) return lose('TANKS DRY', 'The engine coughed its last over dark water.');
  if (S.airframe <= 0) return lose('AIRFRAME GONE', 'Too many hard knocks for one old seaplane.');
}

function draw(t){
  renderWorld3D(S, t, shot);
  ctx.clearRect(0, 0, W, H);
  for (const p of S.particles){
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
    ctx.fillStyle = p.c; ctx.fillRect(-p.r, -p.r*.6, p.r*2, p.r*1.2); ctx.restore();
  }
  if (S.mode === 'fly' || S.mode === 'decision' || shot === 'cover') drawHud(ctx, S, t);
  if (S.stalling && S.mode === 'fly' && (t*2 % 1 < .6)){
    ctx.font = '700 20px system-ui'; ctx.textAlign='center'; ctx.fillStyle = COL.bad;
    ctx.fillText('STALL — nose down, power on', W/2, 168); ctx.textAlign='left';
  }
  if (S.mode === 'title') drawTitle(ctx, S, t);
  if (S.mode === 'decision') drawDecision(ctx, S);
  if (S.mode === 'refit') drawRefit(ctx, S);
  if (S.mode === 'win') drawEnd(ctx, S, true);
  if (S.mode === 'loss') drawEnd(ctx, S, false);
  // vignette for the dusk mood
  const v = ctx.createRadialGradient(W/2, H/2, H*.42, W/2, H/2, H*.95);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(4,10,16,.38)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

// ---- deterministic screenshot states
function setupShot(name){
  S.mods = freshMods();
  if (name === 'title'){ S.mode = 'title'; S.best = 18450; S.sortie = 1; S.stormFrac = .3; }
  if (name === 'cover'){
    S.mode = 'fly'; S.sortie = 2; S.stage = 0; S.ringsDone = 2; S.ringsTotal = 8;
    S.score = 6420; S.medals = 2; S.feats = new Set([0,1,2,3,4]);
    S.x = .12; S.alt = 468; S.speed = 118; S.throttle = .66; S.bank = -.16; S.pitch = .1;
    S.heading = 57; S.vspeed = 140; S.fuel = 71; S.airframe = 88;
    S.storm = 96; S.stormTotal = 152; S.stormFrac = .37; S.wind = -12; S.gustNow = .4;
    S.rings = [{x:-.4,alt:520,z:-10,done:true},{x:.3,alt:380,z:-5,done:true},{x:.44,alt:520,z:920,done:false}];
    S.lane = { x:.18, z:1500 }; S.zone = { x:.2, z:900 };
    S.radio = RADIO[2];
    S.objective = 'Ring 3 of 3 · 920 m · hold 100–132 kt';
    S.flash = 'Threaded — in the band +940'; S.flashT = 2; S.flashGood = true;
  }
  if (name === 'decision'){
    setupShot('cover'); S.mode = 'decision'; S.event = EVENTS[0];
  }
  if (name === 'win'){
    S.mode = 'win'; S.sortie = 7; S.score = 24180; S.best = 24180; S.medals = 9;
    S.ringsTotal = 23; S.landings = ['A','S','A','B','A','S','A','S'];
    S.feats = new Set([0,1,2,3,4,5,6,7,9,10,11,13,14,15,17]);
    S.x = 0; S.alt = 380; S.bank = .1; S.stormFrac = .55; S.speed = 116; S.throttle = .6;
    for (let i=0;i<90;i++){ const r = mulberry(i*7+3);
      S.particles.push({ x:r()*W, y:r()*430, vx:0, vy:0, c:['#ffd166','#ff6b4a','#39d0c4','#fff3d6'][i%4], r:3+r()*4, a:r()*7 }); }
  }
  if (name === 'loss'){
    S.mode = 'loss'; S.sortie = 5; S.score = 9870; S.best = 18450; S.medals = 4;
    S.ringsTotal = 14; S.landings = ['A','B','A','C','B'];
    S.feats = new Set([0,1,2,5,7,10,13]);
    S.lossTitle = 'THE WALL CAUGHT YOU';
    S.lossBody = 'Rain, then nothing. The strait closed with the mail still aboard.';
    S.stormFrac = .92; S.x = -.2; S.alt = 300; S.bank = -.3;
  }
}
if (shot) setupShot(shot);

let last = performance.now();
function frame(now){
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  const t = shot ? 12.34 : now / 1000;
  if (!shot) update(dt, t);
  draw(t);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
