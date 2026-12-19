// MONSOON POST — shared tuning. One place for every number the flight model uses.
export const W = 1280, H = 800;
export const TITLE = 'MONSOON POST';
export const TAGLINE = '8 sorties · 24 stages · 12 refits · 18 feats';
export const COL = {
  ink:'#10222b', panel:'rgba(8,30,38,.78)', panelEdge:'rgba(255,214,150,.35)',
  cream:'#fff3d6', amber:'#ffb84d', coral:'#ff6b4a', teal:'#39d0c4', good:'#7ee08a',
  bad:'#ff5d5d', dim:'#b9cdd2', gold:'#ffd166'
};
export const TUNING = {
  minSpeed: 62, maxSpeed: 168, cruise: 112, // knots
  minAlt: 0, maxAlt: 900,                   // feet above the strait
  ringRadiusX: 0.24, ringRadiusAlt: 84,    // threading tolerance (tightens per sortie)
  fuelBurn: 0.72,                           // %/s at cruise, scaled by throttle^2
  stormBase: 150,                           // seconds per sortie, shrinks later
  gustBase: 0.21
};
export const KEYS_HELP = [
  ['W / S or ↑ ↓','pitch'], ['A / D or ← →','bank & turn'], ['R / F','throttle up / down'],
  ['Space','drop cargo'], ['C','cockpit / chase'], ['P','pause'], ['M','mute'], ['1 · 2 · 3','decisions & refits']
];
