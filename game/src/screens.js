// Title, decision, refit, win and loss over the living painted strait.
// Type carries the screens; panels stay thin, dark and out of the centre art.
import { W, H, COL, TITLE, TAGLINE } from './config.js';
import { SORTIES } from './campaign.js';

function text(ctx, s, x, y, size, colour, align = 'center', weight = 600, font = 'system-ui') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.shadowColor = 'rgba(0,0,0,.8)';
  ctx.shadowBlur = 7;
  ctx.fillStyle = colour;
  ctx.fillText(s, x, y);
  ctx.shadowBlur = 0;
}

function veil(ctx, a = .34) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `rgba(8,12,28,${a + .18})`);
  g.addColorStop(.45, `rgba(8,12,28,${a * .35})`);
  g.addColorStop(1, `rgba(6,16,24,${a + .22})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

export function drawTitle(ctx, S, t) {
  veil(ctx, .30);
  text(ctx, TITLE, W / 2, 128, 84, COL.cream, 'center', 700, 'Georgia, serif');
  text(ctx, 'Fly the last mail seaplane through the karst islands', W / 2, 172, 23, COL.cream, 'center', 500, 'Georgia, serif');
  text(ctx, 'before the monsoon wall closes the strait.', W / 2, 202, 23, COL.cream, 'center', 500, 'Georgia, serif');
  text(ctx, TAGLINE, W / 2, 238, 16, COL.amber, 'center', 700);

  // the eight sorties as a quiet manifest, bottom-left
  text(ctx, 'THE EIGHT SORTIES', 44, 486, 13, COL.amber, 'left', 700);
  SORTIES.forEach((s, i) => {
    text(ctx, (i + 1) + '  ' + s.name, 44, 514 + i * 27, 15.5, 'rgba(255,243,214,.92)', 'left', 500);
    text(ctx, 'wind ' + s.wind + ' kt', 330, 514 + i * 27, 13, COL.dim, 'right', 500);
  });

  // how a sortie runs, bottom-right
  const rx = W - 44;
  text(ctx, 'EACH SORTIE', rx, 486, 13, COL.amber, 'right', 700);
  ['1 · Thread 3 rings inside the speed band',
   '2 · Drop the cargo — or pick up survivors',
   '3 · Land the lit lane in a crosswind, graded',
   '',
   'Fuel burns. Gusts shove. The wall is coming.',
   'Between sorties, pick 1 of 3 refits.'].forEach((line, i) => {
    if (line) text(ctx, line, rx, 514 + i * 27, 15.5, 'rgba(255,243,214,.92)', 'right', 500);
  });

  const pulse = .72 + Math.sin(t * 2.6) * .28;
  ctx.globalAlpha = pulse;
  text(ctx, 'Press Enter — wheels up, floats wet', W / 2, 724, 27, COL.amber, 'center', 700, 'Georgia, serif');
  ctx.globalAlpha = 1;
  text(ctx, 'Best score so far: ' + S.best.toLocaleString('en-US') +
    '   ·   W/S pitch · A/D bank · R/F throttle · Space drop · C view · M mute',
    W / 2, 758, 14, COL.dim, 'center', 500);
}

function card(ctx, x, y, w, h, title, lines, key) {
  ctx.fillStyle = 'rgba(8,20,28,.82)';
  ctx.strokeStyle = 'rgba(255,184,77,.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.stroke();
  text(ctx, title, x + w / 2, y + 42, 20, COL.cream, 'center', 700, 'Georgia, serif');
  lines.forEach((line, i) => {
    text(ctx, line, x + w / 2, y + 78 + i * 25, 15, COL.dim, 'center', 500);
  });
  text(ctx, 'Press ' + key, x + w / 2, y + h - 22, 15, COL.amber, 'center', 700);
}

export function drawDecision(ctx, S) {
  veil(ctx, .42);
  const e = S.event;
  if (!e) return;
  text(ctx, e.title, W / 2, 240, 40, COL.cream, 'center', 700, 'Georgia, serif');
  const words = e.body.split(' '); let line = '', ly = 284;
  for (const w of words) { if ((line + ' ' + w).length > 78) { text(ctx, line, W / 2, ly, 18, COL.cream, 'center', 500); ly += 27; line = w; } else line = line ? line + ' ' + w : w; }
  if (line) text(ctx, line, W / 2, ly, 18, COL.cream, 'center', 500);
  card(ctx, W / 2 - 430, 340, 400, 210, 'Press on', ['Airframe −16, burn +18%.', 'The mail does not wait.'], '1');
  card(ctx, W / 2 + 30, 340, 400, 210, 'Divert & patch', ['Storm −35s, fuel −12,', 'airframe +14. Safer, slower.'], '2');
}

export function drawRefit(ctx, S) {
  veil(ctx, .42);
  text(ctx, 'Down safe — grade ' + S.landingGrade, W / 2, 220, 42, COL.cream, 'center', 700, 'Georgia, serif');
  text(ctx, 'The village mechanics offer one refit before the next sortie.', W / 2, 262, 18, COL.cream, 'center', 500);
  S.refitChoices.forEach((r, i) => {
    card(ctx, W / 2 - 510 + i * 350, 330, 320, 220, r.name, [r.desc], String(i + 1));
  });
}

export function drawEnd(ctx, S, won) {
  veil(ctx, won ? .30 : .52);
  text(ctx, won ? 'THE LAST MAIL IS HOME' : S.lossTitle, W / 2, 150, 58, won ? COL.amber : COL.cream,
    'center', 700, 'Georgia, serif');
  text(ctx, won
    ? 'Eight sorties flown, the strait closed behind you, every letter delivered.'
    : S.lossBody, W / 2, 192, 19, COL.cream, 'center', 500, 'Georgia, serif');

  const rows = [
    ['Final score', S.score.toLocaleString('en-US')],
    ['Sorties delivered', S.landings.length + ' of 8'],
    ['Rings threaded', S.ringsTotal + ' of 24'],
    ['Landings graded', S.landings.join(' ') || '—'],
    ['Medals', String(S.medals)],
    ['Feats earned', S.feats.size + ' of 18'],
    ['Best score', S.best.toLocaleString('en-US')]
  ];
  const x0 = W / 2 - 260, x1 = W / 2 + 260;
  rows.forEach(([k, v], i) => {
    const y = 262 + i * 44;
    text(ctx, k, x0, y, 17, COL.dim, 'left', 500);
    text(ctx, v, x1, y, 19, COL.cream, 'right', 700);
    if (i < rows.length - 1) {
      ctx.strokeStyle = 'rgba(255,243,214,.14)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x0, y + 16); ctx.lineTo(x1, y + 16); ctx.stroke();
    }
  });
  const pulse = .75 + Math.sin(performance.now() / 380) * .25;
  ctx.globalAlpha = pulse;
  text(ctx, 'Press Enter to fly the strait again', W / 2, 640, 25, COL.amber, 'center', 700, 'Georgia, serif');
  ctx.globalAlpha = 1;
}
