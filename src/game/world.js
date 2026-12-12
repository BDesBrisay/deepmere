// Deepmere: world data and rules.
// Bearings are degrees clockwise from north. North is -Z in the 3D scenes, east is +X.

export const DIRS = {
  n: { bearing: 0, name: 'north' },
  ne: { bearing: 45, name: 'northeast' },
  e: { bearing: 90, name: 'east' },
  se: { bearing: 135, name: 'southeast' },
  s: { bearing: 180, name: 'south' },
  sw: { bearing: 225, name: 'southwest' },
  w: { bearing: 270, name: 'west' },
  nw: { bearing: 315, name: 'northwest' },
  u: { bearing: null, name: 'up' },
  d: { bearing: null, name: 'down' },
};

export const TREASURES = ['moth', 'pearl', 'bell', 'crown', 'astrolabe'];
export const MAX_SCORE = 100;

const lit = (s) => s.loc.lantern === 'inv' && s.flags.lanternLit;
const basinCount = (s) => TREASURES.filter((t) => s.loc[t] === 'basin').length;

// ---------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------
export const ROOMS = {
  shore: {
    name: 'Shore of the Mere',
    arrive: 'You stand where the mountain meets the water.',
    desc: (s) =>
      `Dusk is settling over the Mere, a black mountain lake so still it holds the first stars like coins at the bottom of a well. ` +
      `A cairn of lichen-dark stones squats at the waterline${s.flags.hatch ? ', its iron hatch thrown open on a throat of darkness' : ', capped by an iron hatch'}. ` +
      `Beside it leans a weathered stele. To the east, an old boathouse sags on its pilings.`,
    exits: {
      e: { to: 'boathouse' },
      d: {
        to: 'stair',
        when: (s) => s.flags.hatch,
        no: 'The hatch is rusted shut. Something under the cairn is breathing out cold air through the seams.',
      },
    },
  },
  boathouse: {
    name: 'The Boathouse',
    desc: (s) =>
      `Gray light falls through gaps in the planking. A rowboat lies keel-up on the trestles with a hole in it you could put your head through. ` +
      `There is a workbench against the north wall with a single drawer${s.flags.drawer ? ', now hanging open' : ''}. ` +
      (s.loc.moth === null ? 'High in the rafters something small and silver catches the last of the light.' : 'The rafters are bare except for old nets.'),
    exits: { w: { to: 'shore' } },
  },
  stair: {
    name: 'The Long Stair',
    dark: true,
    desc: () =>
      `A stair spirals down around a hollow core, cut from the living rock by people who expected to come back. ` +
      `Every hundredth step bears a carved lantern. Your light reaches a few turns down and then gives up.`,
    exits: { u: { to: 'shore' }, d: { to: 'gatehall' } },
  },
  gatehall: {
    name: 'The Hall of the Gate',
    desc: (s) => {
      const n = basinCount(s);
      return (
        `The stair opens into a hall so large the far wall is a rumor. Pillars thick as old oaks march away into the dark. ` +
        `At the center stands a stone basin with five cups${n ? `, ${n} of them glowing softly` : ', all of them dark'}. ` +
        `To the north rises the Great Gate, ${s.flags.gate ? 'its bronze leaves now standing open' : 'two leaves of black bronze sealed fast'}. ` +
        `Passages lead east, where water drips, and west, where something glows green.`
      );
    },
    exits: {
      u: { to: 'stair' },
      e: { to: 'chapel' },
      w: { to: 'grotto' },
      n: {
        to: 'bridge',
        when: (s) => s.flags.gate,
        no: 'The Great Gate does not move. In its bronze is a relief of a lantern with five flames. Two of them look as if they want filling.',
      },
    },
  },
  grotto: {
    name: 'The Glowing Grotto',
    desc: () =>
      `Mushrooms taller than a man crowd this cavern, their caps breathing a slow green light. ` +
      `Spores hang in the air like dust in a sunbeam. In a clearing between the stalks, smaller mushrooms grow in a perfect ring around a still black pool.`,
    exits: { e: { to: 'gatehall' }, s: { to: 'sluice' } },
  },
  sluice: {
    name: 'The Sluice Works',
    dark: true,
    desc: (s) =>
      `Great iron pipes come out of the rock here and go back into it, sweating rust. At the center of the chamber is a wheel taller than you, ` +
      `connected by gears to the pipework. A brass gauge on the wall reads ${s.flags.drained ? 'LOW' : 'HIGH'}.`,
    exits: { n: { to: 'grotto' } },
  },
  chapel: {
    name: 'The Drowned Chapel',
    desc: (s) =>
      s.flags.drained
        ? `The water has drained away, leaving the chapel floor glistening with silt. Rows of stone pews lead to an altar shaped like an open clam. ` +
          `Light from a high window of green glass ripples across everything. A doorway to the north, freshly uncovered, still drips.`
        : `Black water fills this chapel to the height of a man, so still that the pews beneath it look like a second chapel turned upside down. ` +
          `Only the tops of pillars and a high window of green glass break the surface. At the far end, beneath the water, something pale gleams on the altar.`,
    exits: {
      w: { to: 'gatehall' },
      n: {
        to: 'bellhall',
        when: (s) => s.flags.drained,
        no: 'A doorway on the north side is completely under water. You would need to drain the chapel first.',
      },
    },
  },
  bellhall: {
    name: 'The Hall of Silent Bells',
    desc: (s) =>
      `A shaft rises out of sight, and from it hang great bronze bells, dozens of them, every clapper wrapped in rotted cloth. ` +
      `Beneath them stands a lectern with a hymnal open on it${s.loc.bell === 'bellhall' ? ', and on the hymnal rests a small silver hand bell' : ''}.`,
    exits: { s: { to: 'chapel' } },
  },
  bridge: {
    name: 'The Bridge of Echoes',
    desc: (s) =>
      `A stone bridge without rails leaps a chasm whose bottom is only a sound of moving water. Your footsteps come back to you three times. ` +
      (s.flags.eft
        ? 'The way north is clear now.'
        : 'Across the middle of the bridge, filling it from edge to edge, sleeps an enormous pale salamander. It is blind and older than the Gate, and its breathing stirs the dust.'),
    exits: {
      s: { to: 'gatehall' },
      n: {
        to: 'observatory',
        when: (s) => s.flags.eft,
        no: 'The Old Eft fills the bridge from edge to edge. You are not going over it, and you are certainly not going under it.',
      },
    },
  },
  observatory: {
    name: 'The Undercrown Observatory',
    desc: (s) =>
      `A dome of beaten copper, pricked with thousands of tiny holes, arches overhead. Lamplight leaking through them from somewhere above makes a false sky. ` +
      `At the center stands a great brass astrolabe on a pedestal${s.flags.aligned ? ', its rings now locked in place, and beside it a spiral stair descends through an opening in the floor' : ''}. ` +
      `A mural covers the southern wall. An archway leads west, where the air is hot and smells of cinders.`,
    exits: {
      s: { to: 'bridge' },
      w: { to: 'forge' },
      d: {
        to: 'heart',
        when: (s) => s.flags.aligned,
        no: 'The floor is solid stone, although there is a seam in it shaped like a closed eye.',
      },
    },
  },
  forge: {
    name: 'The Cold Forge',
    dark: true,
    desc: (s) =>
      `The Lanternwrights made their glass and brass here. The great hearth is cold, but the stones still hold a ghost of warmth. ` +
      `An anvil stands before it, and against the wall is an iron-bound chest${s.flags.chest ? ', its lid thrown back' : ''}.`,
    exits: { e: { to: 'observatory' } },
  },
  heart: {
    name: 'The Heart of Deepmere',
    desc: (s) =>
      s.flags.won
        ? 'The Great Lamp blazes. Every channel in the floor runs with light, and somewhere far above, a city is waking.'
        : `You stand at the bottom of the world. Before you hangs the Great Lamp, a sphere of glass as tall as a house, dark and cold. ` +
          `Five channels cut in the floor run toward it from the darkness, ${basinCount(s) >= 5 ? 'and each of them now shimmers with a faint light' : 'though most are dry'}.`,
    exits: { u: { to: 'observatory' } },
  },
};

// ---------------------------------------------------------------------------
// Objects. Items have item: true and are tracked in state.loc.
// Fixtures have a fixed room.
// ---------------------------------------------------------------------------
export const OBJECTS = {
  // --- Shore -------------------------------------------------------------
  hatch: {
    name: 'iron hatch',
    room: 'shore',
    examine: (s) =>
      s.flags.hatch
        ? 'The hatch hangs open. Below, the first steps of a stair turn down into the dark.'
        : 'A round iron hatch set into the top of the cairn, with a ring for a handle. Rust has fused the lid to its frame. A cold draft whistles through the seam.',
    verbs: {
      open: {
        label: 'Open',
        run: (s) =>
          s.flags.hatch
            ? 'It is already open.'
            : 'You heave on the ring until your shoulders ache. The rust holds. You would need something to lever it with.',
      },
    },
    use: {
      hook: (s, api) => {
        if (s.flags.hatch) return 'The hatch is already open.';
        s.flags.hatch = true;
        api.score('hatch', 3);
        api.event('hatch');
        return 'You wedge the boat hook under the lip and lean on it with all your weight. With a shriek of iron the hatch swings up. Cold air sighs out of the dark, smelling of wet stone and very old smoke.';
      },
    },
  },
  stele: {
    name: 'weathered stele',
    room: 'shore',
    examine: () =>
      'A standing stone, worn smooth by weather. Words are carved down its face in a looping old hand. Most of them are still legible.',
    verbs: {
      read: {
        label: 'Read',
        run: () =>
          '“HERE THE LANTERNWRIGHTS WENT DOWN, CARRYING THE SUN IN GLASS. WHEN THE GREAT LAMP GUTTERS, FILL THE BASIN WITH WHAT WE TREASURED, AND KINDLE THE HEART.”',
      },
    },
  },
  mere: {
    name: 'the Mere',
    room: 'shore',
    examine: () =>
      'The lake is perfectly still. Locals say there was a city under these mountains once, and that on certain nights its light came up through the water. Nobody has seen that light in a hundred years.',
  },

  // --- Boathouse ----------------------------------------------------------
  lantern: {
    name: 'brass lantern',
    item: true,
    start: 'boathouse',
    examine: (s) =>
      s.flags.lanternLit
        ? 'A brass storm lantern, burning steady and warm.'
        : 'A brass storm lantern with a good wick and a full reservoir. It is not lit.',
    verbs: {
      light: {
        label: 'Light',
        when: (s) => s.loc.lantern === 'inv' && !s.flags.lanternLit,
        run: (s, api) => {
          if (s.loc.matches !== 'inv') return 'You have nothing to light it with.';
          s.flags.lanternLit = true;
          api.score('light', 0);
          api.event('lantern');
          return 'You strike a match. It flares, sputters, and catches the wick. Warm light fills the glass, and the shadows step back.';
        },
      },
    },
    use: {
      matches: (s, api) => OBJECTS.lantern.verbs.light.run(s, api),
    },
  },
  matches: {
    name: 'tin of matches',
    item: true,
    start: null, // revealed by the drawer
    examine: () => 'A dented tin of strike-anywhere matches. Plenty left.',
  },
  hook: {
    name: 'boat hook',
    item: true,
    start: 'boathouse',
    examine: () => 'A long ash pole with an iron hook at one end. Sturdy enough to pull a boat in, or to lever something open.',
  },
  drawer: {
    name: 'workbench drawer',
    room: 'boathouse',
    examine: (s) => (s.flags.drawer ? 'The drawer hangs open.' : 'A shallow drawer under the workbench, swollen with damp.'),
    verbs: {
      open: {
        label: 'Open',
        run: (s, api) => {
          if (s.flags.drawer) return 'It is already open.';
          s.flags.drawer = true;
          s.loc.matches = 'boathouse';
          api.event('drawer');
          return 'The drawer sticks, then jerks free. Inside, among fishhooks and twine, is a tin of matches.';
        },
      },
    },
  },
  rafters: {
    name: 'rafters',
    room: 'boathouse',
    examine: (s) =>
      s.loc.moth === null
        ? 'Up among the nets and cobwebs, something small and silver glints: a moth made of metal, wings spread. It is well out of reach.'
        : 'Old nets and cobwebs.',
    use: {
      hook: (s, api) => {
        if (s.loc.moth !== null) return 'You poke at the nets. Dust comes down, and nothing else.';
        s.loc.moth = 'boathouse';
        api.event('moth');
        return 'You reach up with the boat hook and tease the silver thing out of the nets. It tumbles down, flutters as if alive, and lands at your feet: a moth of silver filigree, light as breath.';
      },
    },
  },
  rowboat: {
    name: 'rowboat',
    room: 'boathouse',
    examine: () => 'Somebody put a fist-sized hole in the hull from the inside. Whoever went out on the Mere in this, they did not mean to come back by boat.',
  },
  moth: {
    name: 'silver moth',
    item: true,
    treasure: true,
    start: null,
    examine: () => 'A moth of silver filigree, light as breath. The Lanternwrights made these to keep their lamps company. When you breathe on it, its wings stir.',
  },

  // --- Stair ----------------------------------------------------------------
  carvings: {
    name: 'carved lanterns',
    room: 'stair',
    examine: () =>
      'Each carving shows a lantern held up in a hand. As you go down, the hands get older: smooth, then lined, then knotted. The last one you can see is held up by a skeleton, and it is still lit.',
  },

  // --- Gate hall -------------------------------------------------------------
  basin: {
    name: 'stone basin',
    room: 'gatehall',
    examine: (s) => {
      const held = TREASURES.filter((t) => s.loc[t] === 'basin').map((t) => OBJECTS[t].name);
      return (
        'A wide basin of pale stone with five cups around its rim. Fine channels run from each cup across the floor toward the Gate. ' +
        (held.length ? `Resting in the cups, glowing softly: ${listify(held)}.` : 'All five cups are empty and dark.')
      );
    },
    use: {}, // filled in below for each treasure
  },
  gate: {
    name: 'Great Gate',
    room: 'gatehall',
    examine: (s) =>
      s.flags.gate
        ? 'The Gate stands open. Beyond it, a bridge runs out into the dark.'
        : `Two leaves of black bronze, each three times your height. The relief shows a lantern with five flames. ${Math.min(basinCount(s), 2)} of 2 marked flames glow.`,
    verbs: {
      open: {
        label: 'Push',
        run: (s) => (s.flags.gate ? 'It is already open.' : 'You might as well push the mountain. The Gate waits for something else.'),
      },
    },
  },
  statue: {
    name: 'Lanternwright statue',
    room: 'gatehall',
    examine: () =>
      'A robed figure carved from the same pale stone as the basin. One hand is raised, holding a lantern. The other points down at the basin. Its face has been worn away by centuries of hands touching it for luck.',
  },

  // --- Grotto -------------------------------------------------------------
  mushrooms: {
    name: 'giant mushrooms',
    room: 'grotto',
    examine: () => 'Their caps pulse slowly, like something breathing in its sleep. When you touch a stalk it is warm, and the light brightens under your hand.',
  },
  ring: {
    name: 'ring of mushrooms',
    room: 'grotto',
    examine: (s) =>
      s.loc.key === null && !s.flags.keyFound
        ? 'A perfect circle of small white mushrooms around a black pool. Half sunk in the moss at the edge of the pool lies an old iron key.'
        : 'A perfect circle of small white mushrooms around a black pool.',
    after: (s) => {
      if (!s.flags.keyFound) {
        s.flags.keyFound = true;
        if (s.loc.key === null) s.loc.key = 'grotto';
      }
    },
  },
  key: {
    name: 'iron key',
    item: true,
    start: null,
    examine: () => 'A heavy iron key, its bow shaped like an anvil.',
  },

  // --- Sluice -------------------------------------------------------------
  wheel: {
    name: 'iron wheel',
    room: 'sluice',
    examine: (s) =>
      s.flags.drained
        ? 'The wheel has been turned as far as it will go.'
        : 'An iron wheel taller than you, linked by gears to the pipes. Cast into the rim: CHAPEL. An arrow points to the right.',
    verbs: {
      turn: {
        label: 'Turn',
        run: (s, api) => {
          if (s.flags.drained) return 'It will not turn any further.';
          s.flags.drained = true;
          api.score('drain', 3);
          api.event('drain');
          return 'You throw your whole weight against a spoke. Nothing, then a groan, then the wheel turns, faster, until it spins on its own. Somewhere east of here, a great deal of water begins to go somewhere else. The gauge needle swings down to LOW.';
        },
      },
    },
  },
  gauge: {
    name: 'brass gauge',
    room: 'sluice',
    examine: (s) => `A brass dial under cracked glass, labelled CHAPEL. The needle points to ${s.flags.drained ? 'LOW' : 'HIGH'}.`,
  },

  // --- Chapel -------------------------------------------------------------
  altar: {
    name: 'clamshell altar',
    room: 'chapel',
    examine: (s) =>
      s.flags.drained
        ? `A stone altar carved as an open clam. ${s.loc.pearl === 'chapel' ? 'In its heart sits a pearl the size of a plum.' : 'Its heart is empty.'}`
        : 'Under the black water, the altar is shaped like an open clam. Something pale and round gleams at its center. The water is very cold and much deeper than it looks.',
  },
  pearl: {
    name: 'Pearl of the Mere',
    item: true,
    treasure: true,
    start: 'chapel',
    examine: () => 'A pearl the size of a plum. Inside it, faintly, moves a light like the moon on water.',
    canTake: (s) => (s.flags.drained ? true : 'You reach toward the water, and the cold bites to the bone. The pearl is far below. If only the water were gone.'),
  },
  window: {
    name: 'green window',
    room: 'chapel',
    examine: () => 'A tall window of green glass showing fish swimming up toward a lantern. Light seeps through from somewhere; you can not tell where.',
  },

  // --- Bell hall ----------------------------------------------------------
  bell: {
    name: 'silver hand bell',
    item: true,
    treasure: true,
    start: 'bellhall',
    examine: () => 'A small hand bell of silver, the only bell in this place without its tongue wrapped. Its handle is worn by use.',
    verbs: {
      ring: {
        label: 'Ring',
        when: (s) => s.loc.bell === 'inv',
        run: (s, api) => {
          api.event('bell');
          if (s.room === 'bridge' && !s.flags.eft) {
            s.flags.eft = true;
            api.score('eft', 4);
            api.event('eft');
            return 'The bell sings, a high clean note that comes back off the chasm walls a hundred times. The Old Eft stirs. Its blind head lifts, turns toward the sound, and with a long sigh like a bellows emptying, it slides off the bridge and pours itself down into the dark. Far below, something splashes.';
          }
          if (s.room === 'bellhall') return 'The bell rings out, and high above, the great muffled bells shiver in sympathy. Dust sifts down.';
          return 'The bell rings, high and clean. Somewhere far off, an echo answers.';
        },
      },
    },
  },
  hymnal: {
    name: 'hymnal',
    room: 'bellhall',
    examine: () => 'A great book on the lectern, open to a hymn. One verse is underlined.',
    verbs: {
      read: {
        label: 'Read',
        run: () => '“The Old One sleeps upon the span / and dreams of when the world began. / Wake him not with hand or flame, / but silver tongue, and he goes as he came.”',
      },
    },
  },
  bells: {
    name: 'great bells',
    room: 'bellhall',
    examine: () => 'Dozens of bronze bells, some as large as a cottage, hanging in the dark. Every clapper has been wrapped in cloth and tied. Somebody wanted it very quiet down here.',
  },

  // --- Bridge -------------------------------------------------------------
  eft: {
    name: 'Old Eft',
    room: 'bridge',
    visible: (s) => !s.flags.eft,
    examine: () =>
      'A salamander the size of a barge, pale as a peeled root, with eyes that have long since grown over. It is asleep. Its breath smells of wet stone. Prodding it seems like a very poor idea.',
    verbs: {
      wake: {
        label: 'Prod',
        run: () => 'You put out a hand. The Old Eft’s skin twitches like a horse’s, and a low sound comes out of it that you feel in your teeth. You take your hand back.',
      },
    },
    use: {
      lantern: () => 'You hold the lantern close. The Eft cannot see it, and the heat only makes it settle more comfortably.',
      hook: () => 'You prod it with the boat hook. The Eft rumbles in its sleep and rolls a little more firmly onto the bridge.',
      bell: (s, api) => OBJECTS.bell.verbs.ring.run(s, api),
    },
  },
  chasm: {
    name: 'chasm',
    room: 'bridge',
    examine: () => 'You can not see the bottom. You can hear it: a river, a long way down, talking to itself.',
  },

  // --- Observatory --------------------------------------------------------
  pedestal: {
    name: 'great astrolabe',
    room: 'observatory',
    examine: (s) =>
      s.flags.aligned
        ? 'The rings are locked in place. The golden center disc has come free.'
        : 'Brass rings within rings, engraved with stars, turning on a pedestal. Around the base runs an inscription: “TURN YOUR FACE TO THE WATERS WHENCE WE CAME, AND SET THE STARS.”',
    verbs: {
      turn: {
        label: 'Set the stars',
        run: (s, api, ctx) => {
          if (s.flags.aligned) return 'The rings are locked in place.';
          const facing = ctx && typeof ctx.facing === 'number' ? ctx.facing : 0;
          const off = Math.abs(((facing - 180 + 540) % 360) - 180);
          if (off > 35) {
            api.event('clunk');
            return 'You spin the rings. They whirl, slow, and settle with a dull clack, pointing at nothing you can see. Maybe you need to be facing somewhere in particular.';
          }
          s.flags.aligned = true;
          s.loc.astrolabe = 'observatory';
          api.score('align', 4);
          api.event('align');
          return 'Facing the mural of the Mere, you turn the rings until the engraved stars line up with the pinholes of the false sky. Click. Click. Click. The rings lock. The golden center disc lifts free of its setting, and with a grinding sigh, the eye-shaped seam in the floor opens onto a spiral stair going down.';
        },
      },
    },
  },
  astrolabe: {
    name: 'star astrolabe',
    item: true,
    treasure: true,
    start: null,
    examine: () => 'A disc of gold engraved with the stars as they stood over the Mere the night the Lanternwrights went down. It is warm to the touch.',
  },
  mural: {
    name: 'mural',
    room: 'observatory',
    examine: () => 'A mosaic of a mountain lake at dusk, with a line of tiny figures carrying lanterns down into a cairn. The Mere. This wall faces south.',
  },

  // --- Forge ---------------------------------------------------------------
  chest: {
    name: 'iron-bound chest',
    room: 'forge',
    examine: (s) =>
      s.flags.chest
        ? `The chest stands open. ${s.loc.crown === 'forge' ? 'Inside, on a cushion of ash-gray velvet, rests a crown.' : 'It is empty.'}`
        : 'A chest of black oak bound in iron, with a heavy lock shaped like an anvil.',
    verbs: {
      open: {
        label: 'Open',
        run: (s) => (s.flags.chest ? 'It is already open.' : 'Locked. The keyhole is shaped like a tiny anvil.'),
      },
    },
    use: {
      key: (s, api) => {
        if (s.flags.chest) return 'It is already open.';
        s.flags.chest = true;
        s.loc.crown = 'forge';
        api.event('chest');
        return 'The key turns with a sound like a knuckle cracking. You lift the lid. Inside, on ash-gray velvet, lies a crown of dark iron set with stones that glow like coals.';
      },
    },
  },
  crown: {
    name: 'Ember Crown',
    item: true,
    treasure: true,
    start: null,
    examine: () => 'A crown of dark iron set with seven stones that glow like coals. It is warm, and gets warmer the longer you hold it.',
  },
  anvil: {
    name: 'anvil',
    room: 'forge',
    examine: () => 'An anvil worn into a shallow saddle by generations of hammering. Someone scratched a line of tally marks into its side and gave up at four hundred and twelve.',
  },

  // --- Heart ----------------------------------------------------------------
  lamp: {
    name: 'Great Lamp',
    room: 'heart',
    examine: (s) =>
      s.flags.won
        ? 'It burns like a captured sun.'
        : 'A sphere of glass as tall as a house, with a wick inside it as thick as your arm. It is dark. Five channels in the floor run up to its base.',
    verbs: {
      light: {
        label: 'Kindle',
        run: (s, api) => kindle(s, api),
      },
    },
    use: {
      lantern: (s, api) => kindle(s, api),
      matches: (s, api) => kindle(s, api, true),
    },
  },
};

function kindle(s, api, matchesOnly) {
  if (s.flags.won) return 'It already burns.';
  if (!lit(s) && !matchesOnly) return 'You have no flame to give it.';
  const n = basinCount(s);
  if (n < 5) {
    api.event('clunk');
    return `You hold up your flame. The great wick drinks it, glows for a moment, and goes dark. Of the five channels running to the lamp, ${n === 0 ? 'none hold' : n === 1 ? 'only one holds' : `only ${n} hold`} any light. The basin far above is not yet full.`;
  }
  s.flags.won = true;
  api.score('win', 6);
  api.event('win');
  return 'You raise your lantern to the wick. For a moment nothing happens. Then light runs down the five channels like water poured into a mold, climbs the Great Lamp, and the wick takes the flame with a sound like a held breath let go. Light floods the chamber, the shaft above, the observatory, the bridge, the hall. Far overhead, on the surface of the Mere, for the first time in a hundred years, the water begins to glow.';
}

// Every treasure can be placed in the basin.
for (const t of TREASURES) {
  OBJECTS.basin.use[t] = (s, api) => placeTreasure(s, api, t);
  OBJECTS[t].verbs = OBJECTS[t].verbs || {};
  OBJECTS[t].verbs.place = {
    label: 'Place in basin',
    when: (s) => s.room === 'gatehall' && s.loc[t] === 'inv',
    run: (s, api) => placeTreasure(s, api, t),
  };
}

function placeTreasure(s, api, t) {
  if (t === 'bell' && !s.flags.eft) {
    return 'You lower the bell toward a cup, but the cup stays dark and cold, and your hand will not let go. It seems the bell still has work to do.';
  }
  s.loc[t] = 'basin';
  api.score('place-' + t, 6);
  api.event('basin');
  const n = basinCount(s);
  let text = `You set the ${OBJECTS[t].name} into a cup. Light wells up from beneath it and runs along the channel toward the Gate.`;
  if (n >= 2 && !s.flags.gate) {
    s.flags.gate = true;
    api.event('gate');
    text += ' Two flames on the Gate’s relief blaze up, and with a long, low groan, the bronze leaves swing inward. Beyond them, cold air and the sound of falling water.';
  }
  if (n === 5) text += ' All five cups now glow. A deep hum rises from the floor, and the channels race away into the dark, far below.';
  return text;
}

export function listify(arr) {
  if (arr.length <= 1) return arr.join('');
  return arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
}

export { lit, basinCount };
