// Flight model: deliberately honest. Throttle sets speed with lag, pitch trades
// speed for altitude, banking turns and drifts you sideways, gusts shove, and
// the stall is real — fly slow and heavy and she mushes toward the water.
import { TUNING } from './config.js';
import { clamp, approach } from './rng.js';

export function stepFlight(S, input, dt, t){
  const mods = S.mods;
  // throttle (R/F, or Shift/Ctrl)
  if (input.held('r','shift')) S.throttle = clamp(S.throttle + dt*.55, 0, 1);
  if (input.held('f','control')) S.throttle = clamp(S.throttle - dt*.55, 0, 1);
  // pitch & bank targets from keys, or mouse while held
  let pitchIn = 0, bankIn = 0;
  if (input.held('w','arrowup')) pitchIn += 1;
  if (input.held('s','arrowdown')) pitchIn -= 1;
  if (input.held('a','arrowleft')) bankIn -= 1;
  if (input.held('d','arrowright')) bankIn += 1;
  if (input.mouseSteer && input.mouseX !== null){
    bankIn = clamp(input.mouseX*1.6, -1, 1);
    pitchIn = clamp(-input.mouseY*1.6, -1, 1);
  }
  S.pitch = approach(S.pitch, pitchIn*.85, dt*3.4);
  S.bank = approach(S.bank, bankIn*.72, dt*3.8);

  // gusts: layered sines, strength from the sortie and the mods
  const gustAmp = TUNING.gustBase * S.sortieData.gust * mods.gust;
  S.gustNow = Math.abs(Math.sin(t*.9 + S.sortie*3) * Math.sin(t*.37)) ;
  const gustX = Math.sin(t*1.31 + S.sortie) * gustAmp * (0.4 + S.gustNow) * mods.steady;
  const gustY = Math.sin(t*1.73 + 2) * gustAmp * .8 * mods.steady;

  // airspeed: throttle pulls toward a target, pitch bleeds or gains
  const top = TUNING.maxSpeed + mods.topSpeed;
  const target = TUNING.minSpeed + S.throttle * (top - TUNING.minSpeed);
  S.speed = approach(S.speed, target, dt * (S.speed < target ? 13 : 19));
  S.speed = clamp(S.speed - S.pitch * dt * 16, 34, top + 18);

  // stall: below the (refittable) stall speed, lift goes away
  const stall = 66 + mods.stall;
  const lift = clamp((S.speed - stall) / 26, 0, 1);
  S.stalling = lift < .45;

  // vertical: pitch climbs if there's speed to pay for it; sink when slow
  const climb = S.pitch * (S.pitch > 0 ? 3000 : 2100) * mods.climb * lift;
  const sink = (1 - lift) * 1900 + (S.throttle < .18 ? 500 : 0);
  S.vspeed = approach(S.vspeed, climb - sink + gustY*1500, dt*1900);
  S.alt = clamp(S.alt + S.vspeed * dt / 60, 0, TUNING.maxAlt);

  // lateral: bank turns you; crosswind and gusts push you off the line
  const turn = Math.sin(S.bank) * 1.15;
  S.x = clamp(S.x + (turn + S.wind*.0045 + gustX) * dt, -1.65, 1.65);
  S.heading = (S.heading + Math.sin(S.bank) * dt * 14 + dt*1.2) % 360;

  // forward progress + fuel
  S.distance += S.speed * dt * .62;
  const burn = TUNING.fuelBurn * mods.burn * (0.35 + S.throttle*S.throttle*1.5);
  S.fuel = Math.max(0, S.fuel - burn * dt);
  if (S.fuel <= 0){ S.throttle = 0; }
  S.storm -= dt;
  S.stormFrac = clamp(1 - S.storm / S.stormTotal, 0, 1);
}
