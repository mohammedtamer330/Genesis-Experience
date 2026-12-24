// shared art, levels and icons
const ART={b0:'/assets/badge0.webp',b1:'/assets/badge1.webp',b2:'/assets/badge2.webp',b4:'/assets/badge4.webp',crate:'/assets/crate.webp',flag0:'/assets/flag0.webp',flag1:'/assets/flag1.webp',flag2:'/assets/flag2.webp',flag3:'/assets/flag3.webp',flag4:'/assets/flag4.webp',flag5:'/assets/flag5.webp',dusk:'/assets/dusk.jpg',cardbg:'/assets/cardbg.jpg',badge0:'/assets/badge0.webp',badge1:'/assets/badge1.webp',badge2:'/assets/badge2.webp',badge3:'/assets/badge3.webp',badge4:'/assets/badge4.webp',banner:'/assets/banner.jpg',hero:'/assets/hero.jpg',chart:'/assets/chart.jpg',boat:'/assets/boat.webp',hull:'/assets/hull.webp',bell:'/assets/bell.webp',bottle:'/assets/bottle.webp',chest:'/assets/chest.webp',wheel:'/assets/wheel.webp',anchor:'/assets/anchor.webp',trophy:'/assets/trophy.webp'};
// side view of a shipping container, one colour per point source
const disc=(f,i)=>`<circle cx="31" cy="18" r="14" fill="${f}" stroke="#fcfbf8" stroke-width="2.5"/>${i}`;
const STICKER={
 arrive:disc('#f0b928','<g fill="none" stroke="#101a36" stroke-width="2.4" stroke-linecap="round"><circle cx="31" cy="11" r="2.4"/><path d="M31 14V27M26 17H36M23 21C24 30 38 30 39 21"/></g>'),
 quiz:disc('#fcfbf8','<path d="M26 14c0-7 11-7 10-1c-.6 3.5-5 3.5-5 8" fill="none" stroke="#c23a2c" stroke-width="4" stroke-linecap="round"/><circle cx="31" cy="27" r="2.6" fill="#c23a2c"/>'),
 star:'<path d="M31 2l4.6 10 10.9 1.3-8 7.5 2.2 10.8L31 26.2l-9.7 5.4 2.2-10.8-8-7.5L26.4 12z" fill="#c23a2c" stroke="#fcfbf8" stroke-width="2.5" stroke-linejoin="round"/>',
 jfdi:'<rect x="11" y="8" width="40" height="20" rx="4" fill="#fcfbf8" stroke="#101a36" stroke-width="1.5"/><text x="31" y="23.5" text-anchor="middle" font-family="Impact,Arial Black,sans-serif" font-weight="900" font-size="15" fill="#101a36">JFDI</text>',
 side:disc('#1d3c8f','<path d="M31 6l3.4 8.6L43 18l-8.6 3.4L31 30l-3.4-8.6L19 18l8.6-3.4z" fill="#f0b928"/><circle cx="31" cy="18" r="2.4" fill="#fcfbf8"/>')};
const paren=u=>u.replace(/\(/g,'%28').replace(/\)/g,'%29'); // safe inside css url()
const box=(c,d,k)=>'data:image/svg+xml,'+paren(encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 62 36" preserveAspectRatio="none"><rect x="1" y="1" width="60" height="34" fill="${c}" stroke="#101a36" stroke-width="2"/><path d="M9 6V30M16 6V30M23 6V30M30 6V30M37 6V30M44 6V30M51 6V30" stroke="${d}" stroke-width="3"/><path d="M2 4H60M2 32H60" stroke="#101a36" stroke-width="1.5"/><path d="M2 2h4v4H2zM56 2h4v4h-4zM2 30h4v4H2zM56 30h4v4h-4z" fill="#101a36"/><path d="M3 5.5H59" stroke="#fff" stroke-opacity=".35"/><g transform="rotate(-8 31 18)">${STICKER[k]}</g></svg>`));
STICKER.game=disc('#23806f','<path d="M25 9V28M25 10H40L35 15L40 20H25" fill="#fcfbf8" stroke="#fcfbf8" stroke-width="2"/>');
Object.assign(ART,{crate_game:box('#6b3f8f','#4d2c69','game'),crate_arrive:box('#24479e','#1a3476','arrive'),crate_quiz:box('#c23a2c','#972c22','quiz'),crate_star:box('#eab02a','#bd8a12','star'),crate_jfdi:box('#23806f','#185b4f','jfdi'),crate_side:box('#e4ddcd','#c2b9a4','side')});
Object.assign(ART,{crate_vote:box('#f0b928','#bd8a12','vote'),crate_crew:box('#1e6480','#123a5c','crew'),crate_fix:box('#56607a','#3c445a','fix')});
const LINE=[[198,0],[195,12],[197,24],[199,36],[200,48],[195,60],[184,72],[184,84],[188,96],[195,108],[194,120],[186,132],[181,144],[179,156],[180,168],[180,180],[178,192],[177,204],[178,216],[181,228],[188,240],[195,252],[203,264],[211,276],[218,288],[225,300],[233,312],[240,324],[245,336],[248,348],[249,360],[247,372],[243,384],[239,396],[234,408],[229,420],[220,432],[211,444],[202,456],[194,468],[189,480],[184,492],[181,504],[177,516],[174,528],[172,540],[174,552],[179,564],[187,576],[194,588],[200,600],[202,612],[206,624],[212,636],[216,648],[215,660],[209,672],[204,684],[204,696],[204,708],[204,710]];
const LEVELS=[['Cadet',0],['Sailor',100],['Bosun',250],['Officer',450],['Captain',700]];
const AVATAR='<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="#cfdcf0"/><circle cx="50" cy="44" r="19" fill="#101a36"/><path d="M14 100c2-24 18-34 36-34s34 10 36 34z" fill="#101a36"/><path d="M28 30c4-18 40-18 44 0z" fill="#fcfbf8"/><rect x="27" y="29" width="46" height="6" fill="#1d3c8f"/></svg>';
const ico=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const NAV={Today:ico('M12 8a4 4 0 100 8 4 4 0 000-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2'),
 Agenda:ico('M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1'),
 Play:ico('M13 2L5 14h6l-1 8 9-13h-6z'),
 Ranks:ico('M4 21v-8h4v8M10 21V4h4v17M16 21v-11h4v11M2 21h20'),
 Team:ico('M9 11a3 3 0 100-6 3 3 0 000 6M3 20c0-8 12-8 12 0M16 11a3 3 0 100-6M17 14c3 0 4 3 4 6'),
 Me:ico('M12 12a4 4 0 100-8 4 4 0 000 8M4 21c0-9 16-9 16 0')};
