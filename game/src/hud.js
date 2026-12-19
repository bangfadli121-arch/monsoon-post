// HUD as micro-readouts in the corners only: no panels, no gauges, no
// duplicated numbers. One amber accent, small tabular figures, soft scrims.
import { W, H, COL, TITLE } from './config.js';
import { fmtTime } from './rng.js';

function scrim(ctx, x, y, w, h, fromLeft) {
  // Corner glow fading on BOTH axes — no hard horizontal bar edge.
  const cx = fromLeft ? x : x + w, cy = y < H / 2 ? y : y + h;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(w / h, 1);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, h);
  g.addColorStop(0, 'rgba(6,16,24,.46)');
  g.addColorStop(.55, 'rgba(6,16,24,.20)');
  g.addColorStop(1, 'rgba(6,16,24,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, h, 0, 7); ctx.fill();
  ctx.restore();
}

function text(ctx, s, x, y, size, colour, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px system-ui`;
  ctx.textAlign = align;
  ctx.shadowColor = 'rgba(0,0,0,.75)';
  ctx.shadowBlur = 5;
  ctx.fillStyle = colour;
  ctx.fillText(s, x, y);
  ctx.shadowBlur = 0;
}

export function drawHud(ctx, S, t) {
  const d = S.sortieData;
  scrim(ctx, 0, 0, 620, 210, true);
  scrim(ctx, W - 620, 0, 620, 210, false);
  scrim(ctx, 0, H - 200, 640, 200, true);
  scrim(ctx, W - 640, H - 200, 640, 200, false);

  // top-left: sortie + objective, two quiet lines
  text(ctx, TITLE + '  ·  Sortie ' + (S.sortie + 1) + ' of 8 — ' + d.name, 26, 36, 16, COL.cream, 'left', 700);
  text(ctx, S.objective, 26, 62, 15, COL.amber);

  // top-right: storm clock and score
  const stormCol = S.storm < 30 ? '#ff7a5c' : COL.cream;
  text(ctx, 'Storm ' + fmtTime(Math.max(0, S.storm)), W - 26, 36, 19, stormCol, 'right', 700);
  text(ctx, 'Score ' + S.score.toLocaleString('en-US') + '   ·   Medals ' + S.medals + '   ·   Feats ' + S.feats.size + '/18',
    W - 26, 62, 14, COL.dim, 'right');

  // bottom-left: the four flight numbers, once
  const fuelCol = S.fuel < 22 ? '#ff7a5c' : COL.cream;
  text(ctx,
    Math.round(S.speed) + ' kt   ·   ' + Math.round(S.alt) + ' ft   ·   ' +
    String(Math.round(S.heading) % 360).padStart(3, '0') + '°',
    26, H - 48, 19, COL.cream, 'left', 700);
  text(ctx, 'fuel ' + Math.round(S.fuel) + '%   ·   airframe ' + Math.round(S.airframe) +
    '   ·   throttle ' + Math.round(S.throttle * 100) + '%',
    26, H - 22, 14, fuelCol);

  // bottom-right: wind and controls hint
  text(ctx, 'wind ' + Math.abs(S.wind) + ' kt ' + (S.wind < 0 ? '←' : '→') +
    '   ·   gusts ' + (S.gustNow > .66 ? 'strong' : S.gustNow > .33 ? 'moderate' : 'light'),
    W - 26, H - 48, 15, COL.cream, 'right');
  text(ctx, 'W/S pitch · A/D bank · R/F throttle · Space drop · C view · M mute',
    W - 26, H - 22, 12.5, COL.dim, 'right', 500);

  // flash: one amber line under the objective zone, fades out
  if (S.flashT > 0 && S.flash) {
    ctx.globalAlpha = Math.min(1, S.flashT / .8);
    text(ctx, S.flash, W / 2, 118, 21, S.flashGood ? COL.amber : '#ff8a6a', 'center', 700);
    ctx.globalAlpha = 1;
  }
  // radio as a subtitle, no box
  if (S.radio && S.mode === 'fly') {
    text(ctx, S.radio, W / 2, H - 104, 14.5, 'rgba(255,243,214,.88)', 'center', 500);
  }
  if (S.paused) {
    ctx.fillStyle = 'rgba(6,14,22,.45)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'PAUSED — P to fly on', W / 2, H / 2, 30, COL.cream, 'center', 700);
  }
}
