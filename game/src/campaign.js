// The campaign: eight mail runs up the strait as the monsoon wall closes in.
// Each sortie is three stages — thread the rings, make the drop (or pickup), land.
export const SORTIES = [
  { name:'First Light over Tembaga',  place:'Tembaga village',  wind:6,  gust:.55, band:[92,128],  storm:165, cargo:'seed rice & letters' },
  { name:'The Lighthouse Letters',    place:'Karang Api light', wind:9,  gust:.7,  band:[96,130],  storm:158, cargo:'lamp oil, two drums' },
  { name:'Clinic Run to Pulau Sagu',  place:'Sagu clinic',      wind:12, gust:.85, band:[100,132], storm:152, cargo:'medicine, keep dry' },
  { name:'Rescue off Batu Layar',     place:'Batu Layar reef',  wind:15, gust:1.0, band:[102,134], storm:146, cargo:'pickup: two fishers', rescue:true },
  { name:'Night Post, No Moon',       place:'Muara Hitam',      wind:18, gust:1.15,band:[104,136], storm:140, cargo:'payroll & radio valves' },
  { name:'The Strait Narrows',        place:'Selat Sempit',     wind:22, gust:1.3, band:[106,138], storm:134, cargo:'generator parts' },
  { name:'Squall Line',               place:'Tanjung Ribut',    wind:26, gust:1.5, band:[108,140], storm:128, cargo:'storm warnings, urgent' },
  { name:'Last Mail Before the Wall', place:'Kuala Monsoon',    wind:30, gust:1.75,band:[110,142], storm:122, cargo:'every letter left', rescue:true },
];
export const REFITS = [
  { id:'tanks',  name:'Long-range tanks',   desc:'+35% fuel each sortie',        apply:s=>{ s.mods.fuelCap *= 1.35; } },
  { id:'props',  name:'Coarse-pitch prop',  desc:'climbs harder, sips less',     apply:s=>{ s.mods.climb *= 1.3; s.mods.burn *= .85; } },
  { id:'hull',   name:'Reinforced hull',    desc:'+40 airframe, softer landings',apply:s=>{ s.mods.hull += 40; s.airframe = Math.min(s.mods.hull, s.airframe + 40); } },
  { id:'flaps',  name:'Big barn-door flaps',desc:'land 12 kt slower, safely',    apply:s=>{ s.mods.stall -= 12; } },
  { id:'radio',  name:'Crystal radio set',  desc:'storm timer +18s a sortie',    apply:s=>{ s.mods.stormBonus += 18; } },
  { id:'skis',   name:'Spray rails & skis', desc:'crosswind bites half as hard', apply:s=>{ s.mods.gust *= .55; } },
  { id:'engine', name:'Overhauled engine',  desc:'+14 kt top speed',             apply:s=>{ s.mods.topSpeed += 14; } },
  { id:'patch',  name:'Full patch & paint', desc:'airframe restored to full',    apply:s=>{ s.airframe = s.mods.hull; } },
  { id:'compass',name:'Gyro compass',       desc:'rings glow from farther out',  apply:s=>{ s.mods.sight += 1; } },
  { id:'ballast',name:'Trim ballast',       desc:'steadier in gusts',            apply:s=>{ s.mods.steady *= .6; } },
  { id:'pump',   name:'Aux fuel pump',      desc:'burn 20% less at full power',  apply:s=>{ s.mods.burn *= .8; } },
  { id:'charm',  name:'Brass monsoon charm',desc:'+8% score, for luck',          apply:s=>{ s.mods.score *= 1.08; } },
];
export const FEATS = [
  'First ring threaded','Clean sweep: 3 rings','Bullseye drop','Feather landing',
  'Threaded at band centre','Landed in a crosswind','Sortie with fuel to spare',
  'Pressed on, hurt','Diverted and lived','Rescue pickup made','Night sortie flown',
  'Squall line crossed','No ring missed all day','Half the strait done',
  'Landed under 70 kt','Storm beaten by 30s+','Airframe untouched','The last mail delivered'
];
export const RADIO = [
  'Kuala tower: wall is moving, keep your speed up.',
  'Tembaga: lamps are lit on the jetty, we see you.',
  'Karang Api: wind backing north-west, mind the reef.',
  'Sagu clinic: fever is down, thank you, thank you.',
  'Batu Layar: two souls on the hull, hurry please.',
  'Muara Hitam: no moon tonight, trust the gauges.',
  'Selat Sempit: the gap is closing, thread it clean.',
  'Tanjung Ribut: squalls either side of the lane.',
  'Kuala Monsoon: bring the last mail home.'
];
export const EVENTS = [
  { title:'Oil pressure falling', body:'The gauge is sagging and the engine note has roughened. Press on and she may hold — or divert to the sheltered lagoon and lose time and fuel.' },
  { title:'Float strut cracked', body:'A hard slap off a wave has split a strut. Press on and landings get rough — or divert to the repair raft and give the storm your minutes.' },
  { title:'Radio mast snapped', body:'The aerial is gone; no more wind calls. Press on blind to the gusts — or divert to the signal station and re-rig it.' },
];
