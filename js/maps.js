/* BREACH POINT — mission data
   Legend: # wall  ~ exterior  . concrete  , tile  _ wood  : carpet
           D door  c crate  t desk/table  s sofa  p planter  R server rack
           o operator spawn  e gunman  E heavy  h hostage  i intel */
(function (global) {
  'use strict';

  const W = 7 + 1 + 7 + 1 + 6; // 22 interior columns

  function line(l, s1, c, s2, r) {
    if (l.length !== 7 || c.length !== 7 || r.length !== 6) {
      throw new Error('Bad interior block: ' + [l, s1, c, s2, r].join('|'));
    }
    return l + s1 + c + s2 + r;
  }

  function build(interiors, name) {
    if (interiors.length !== 12) throw new Error(name + ': expected 12 interior rows');
    for (const row of interiors) {
      if (row.length !== W) throw new Error(name + ': row width ' + row.length + ' :: ' + row);
    }
    const ext = '~'.repeat(28);
    const wall = '~~' + '#'.repeat(24) + '~~';
    return [ext, ext, wall, ...interiors.map(r => '~~#' + r + '#~~'), wall, ext, ext];
  }

  const M1 = build([
    line('.......', '#', '.......', '#', '......'),
    line('.c...c.', '#', '..e....', '#', '..e...'),
    line('.......', '#', '.......', 'D', '....c.'),
    line('..h....', 'D', '...c...', '#', '......'),
    line('###D###', '#', '.......', '#', '######'),
    line('._..t..', '#', '...c...', '#', '##D###'),
    line('.......', '#', '..e....', '#', '.t...t'),
    line('s....i.', 'D', '.c.....', '#', '......'),
    line('._..h..', '#', '...c...', 'D', '..e...'),
    line('._.e...', '#', '.c...e.', '#', '.t..t.'),
    line('._.....', '#', '..c....', '#', '......'),
    line('._.....', '#', '..oooo.', '#', '...i..')
  ], 'M1');

  const M2 = build([
    line('_______', '#', ',,,,,,,', '#', 'R.R.R.'),
    line('_h.....', '#', ',,,,,,,', 'D', '......'),
    line('_ttt___', 'D', ',,e,,,,', '#', '..e...'),
    line('_______', '#', ',,,,,,,', '#', 'R.eR..'),
    line('##D####', '#', ',,c,,,,', '#', '#D####'),
    line(',cE..c,', '#', ',,p,,,,', '#', '______'),
    line(',c.i.c,', '#', ',tt,,e,', '#', '_ttt__'),
    line(',.e....', '#', ',p,,,c,', '#', '_h____'),
    line(',c...c,', 'D', ',,p,,,,', '#', '..e...'),
    line(',..h..,', '#', ',tt,,,,', 'D', '_..e__'),
    line(',c...c,', '#', ',,e,,,,', '#', '_..i__'),
    line(',......', '#', ',,oooo,', '#', '______')
  ], 'M2');

  const M3 = build([
    line('_t.t.t_', '#', ',,p,,,,', '#', ',c,e,,'),
    line('_s.E.s_', '#', ',,,e,,,', '#', ',,,,,,'),
    line('_s...h_', 'D', ',,c,,,,', 'D', ',,e,,,'),
    line('_ttt___', '#', ',p,,p,,', '#', 'c..e.c'),
    line('_.e....', '#', ',p,,,,,', '#', '##D###'),
    line('###D###', '#', ',,c,,,,', '#', '::::::'),
    line('.c...c.', '#', ',,e,,,,', '#', ':t.e.:'),
    line('.c...c.', '#', ',ss,,,,', '#', ':h...:'),
    line('.i.....', 'D', ',,,E,,,', '#', ':..i.:'),
    line('.c...c.', '#', ',,e,,,,', '#', ':..t.:'),
    line('.c.h.c.', '#', ',c...c,', '#', ':..E.:'),
    line('.......', '#', ',,oooo,', '#', ':....:')
  ], 'M3');

  const WEAPONS = {
    rifle:   { name: 'M4A1 CARBINE', short: 'CARBINE', dmg: 17, interval: 0.125, mag: 30, reload: 1.9, spread: 2.3, pellets: 1, range: 11, sound: 'rifle' },
    shotgun: { name: 'M1014 BREACHER', short: 'SHOTGUN', dmg: 10, interval: 0.8, mag: 7, reload: 2.4, spread: 8.5, pellets: 7, range: 5.6, sound: 'shotgun' },
    smg:     { name: 'MP5K SUPPRESSED', short: 'SMG', dmg: 10, interval: 0.072, mag: 30, reload: 1.65, spread: 3.3, pellets: 1, range: 8.2, sound: 'smg' },
    dmr:     { name: 'M14 EBR MARKSMAN', short: 'DMR', dmg: 48, interval: 0.62, mag: 10, reload: 2.2, spread: 0.75, pellets: 1, range: 15, sound: 'dmr' }
  };

  const SQUAD = [
    { id: 0, code: 'A1', name: 'HAVOC', role: 'POINT MAN', weapon: 'rifle', hp: 100, speed: 2.55, color: '#49c9ff', dim: '#1c6d95' },
    { id: 1, code: 'B2', name: 'BULLDOG', role: 'BREACHER', weapon: 'shotgun', hp: 120, speed: 2.4, color: '#ffb347', dim: '#8a5a1f' },
    { id: 2, code: 'C3', name: 'VIPER', role: 'CQB SPECIALIST', weapon: 'smg', hp: 95, speed: 2.85, color: '#7be37b', dim: '#357a3b' },
    { id: 3, code: 'D4', name: 'LONGSHOT', role: 'OVERWATCH', weapon: 'dmr', hp: 95, speed: 2.32, color: '#c69bff', dim: '#5f438b' }
  ];

  const MAPS = [
    {
      code: 'OP 01',
      name: 'DOCKSIDE HAUL',
      place: 'Pier 9 · Contraband Warehouse',
      brief: 'An arms broker is moving crates through a quiet dockside depot. Two workers are being held inside. Go in clean, recover the ledgers, and shut the operation down.',
      difficulty: 1,
      threat: 'LOW',
      flashbangs: 2,
      grid: M1,
      labels: [
        { x: 6.3, y: 5.85, text: 'STORAGE B' },
        { x: 14.2, y: 10.85, text: 'LOADING BAY' },
        { x: 21.5, y: 7.5, text: 'COLD STORAGE' },
        { x: 6.0, y: 9.85, text: 'OFFICE' },
        { x: 21.4, y: 14.45, text: 'ARMORY' }
      ],
      lights: [
        { x: 6, y: 4.5, r: 5.5, color: '255,196,120', a: 0.16 },
        { x: 6.5, y: 11.5, r: 5.5, color: '255,190,110', a: 0.18 },
        { x: 14.5, y: 6.5, r: 7, color: '150,210,255', a: 0.12 },
        { x: 14.5, y: 12.5, r: 6, color: '255,180,110', a: 0.13 },
        { x: 22, y: 5.5, r: 5.5, color: '130,220,255', a: 0.16 },
        { x: 22, y: 12, r: 5.5, color: '255,190,120', a: 0.12 }
      ],
      trees: [[38, 34], [1290, 40], [60, 838], [1288, 828], [34, 420], [1308, 470]],
      van: { x: 8.6 * 48, y: 16.62 * 48 }
    },
    {
      code: 'OP 02',
      name: 'BLACKWOOD LOCKDOWN',
      place: 'Blackwood Tower · Floor 14',
      brief: 'Armed men have seized the executive floor of a financial firm. Three employees are unaccounted for and sensitive files are being wiped. Breach, rescue, and preserve the evidence.',
      difficulty: 2,
      threat: 'ELEVATED',
      flashbangs: 2,
      grid: M2,
      labels: [
        { x: 5.6, y: 6.8, text: 'CONFERENCE' },
        { x: 5.2, y: 13.7, text: 'VAULT' },
        { x: 14.1, y: 11.6, text: 'TRADING FLOOR' },
        { x: 21.2, y: 5.8, text: 'SERVER' },
        { x: 21.2, y: 13.8, text: 'EXECUTIVE' }
      ],
      lights: [
        { x: 6, y: 5, r: 5.5, color: '255,205,135', a: 0.19 },
        { x: 6, y: 11.5, r: 5.5, color: '150,205,255', a: 0.12 },
        { x: 14.5, y: 7, r: 7, color: '255,214,160', a: 0.15 },
        { x: 14.5, y: 12.5, r: 6.5, color: '130,205,255', a: 0.12 },
        { x: 22, y: 5, r: 5.5, color: '100,230,255', a: 0.2 },
        { x: 22, y: 11.5, r: 5.8, color: '255,196,125', a: 0.18 }
      ],
      trees: [[36, 38], [1292, 36], [42, 836], [1284, 832], [30, 410], [1310, 480]],
      van: { x: 9.2 * 48, y: 16.62 * 48 }
    },
    {
      code: 'OP 03',
      name: 'IRONVEIL',
      place: 'Club Vault · Cartel Safehouse',
      brief: 'The Ironveil syndicate runs its western operations from a converted nightclub. Three captives, two encrypted drives, and a building full of hardened shooters. This is the one they warned you about.',
      difficulty: 3,
      threat: 'SEVERE',
      flashbangs: 3,
      grid: M3,
      labels: [
        { x: 4.4, y: 4.4, text: 'LOUNGE' },
        { x: 5.0, y: 13.7, text: 'ARMORY' },
        { x: 13.2, y: 9.7, text: 'MAIN HALL' },
        { x: 21.0, y: 6.2, text: 'KITCHEN' },
        { x: 21.2, y: 14.4, text: 'SAFE ROOM' }
      ],
      lights: [
        { x: 5.5, y: 5.3, r: 5.8, color: '255,95,170', a: 0.16 },
        { x: 5.5, y: 11.5, r: 5.5, color: '255,190,120', a: 0.14 },
        { x: 14.5, y: 5.5, r: 6.5, color: '120,110,255', a: 0.16 },
        { x: 14.5, y: 10.5, r: 6.5, color: '255,80,175', a: 0.13 },
        { x: 14.5, y: 14, r: 6, color: '110,200,255', a: 0.12 },
        { x: 22, y: 5.2, r: 5.2, color: '150,220,255', a: 0.16 },
        { x: 22, y: 11.5, r: 5.5, color: '255,185,120', a: 0.17 }
      ],
      trees: [[36, 34], [1294, 40], [44, 834], [1288, 832], [28, 440], [1312, 440]],
      van: { x: 9.0 * 48, y: 16.62 * 48 }
    }
  ];

  const TIPS = [
    'TACTICAL PAUSE lets you stack orders before the door opens.',
    'Closed doors block line of sight. Stack up before you breach.',
    'Flashbangs stun everyone in the blast — even heavies.',
    'Shotgun pellets shred at close range. Keep Bulldog up front.',
    'Downed officers are out of the fight until the operation ends.'
  ];

  global.BP_DATA = { MAPS, WEAPONS, SQUAD, TIPS };
})(typeof window !== 'undefined' ? window : globalThis);
