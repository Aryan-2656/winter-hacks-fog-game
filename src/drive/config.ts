// Every number that changes how the drive looks or feels lives here.
// Units: metres, seconds, km/h where noted.

export const CONFIG = {
  render: {
    // Below 1 renders at a lower resolution and scales up. Lower = chunkier and faster,
    // higher = sharper but heavier, because the fog is worked out for every pixel.
    // This is the best the game will ever look: the automatic adjustment below only goes down from it.
    pixelRatio: 0.75,
    // Lowers the resolution when the game can't keep up, and raises it again when it can.
    auto: {
      enabled: true,
      min: 0.4, // never go below this
      step: 0.05, // how much to change at a time
      slowFps: 40, // below this frame rate, lower the resolution
      fastFps: 56, // above this for a while, raise it again
      checkSeconds: 1.5, // how long to watch the frame rate before deciding
      checksBeforeRaise: 3, // how many fast checks in a row before raising
      // A level that was too slow gets another try after this long running smoothly without it,
      // in case it was only a one-off hitch. If it's still too slow, it drops back again.
      retrySeconds: 45,
      warmupSeconds: 2, // ignore the start, while the game loads and shaders compile
    },
    // Scale the picture up smoothly (true) or as hard blocky pixels (false).
    smooth: true,
    fov: 70,
  },

  // The fog, once for each beam. `visibility` is the number that matters most for braking.
  fog: {
    low: {
      visibility: 42, // metres. Objects are gone by about here
      color: 0x22262b, // what things fade into
      glow: 1.2, // how much the headlights light up the fog
      beamTop: -0.02, // how high the beam reaches. Below 0 = stays under your line of sight
      beamAim: -0.06, // which way the beam points up or down: metres of height per metre ahead
      beamRise: 0.14, // how fast the lit fog thickens up and down with distance
      beamWidth: 0.3, // how fast each lamp's lit fog widens with distance: sideways metres per metre ahead
    },
    high: {
      visibility: 20,
      color: 0x5d6267,
      glow: 3.0,
      beamTop: 0.22, // reaches into your line of sight, hence the white wall
      beamAim: -0.01, // nearly level, aimed at the road far ahead
      beamRise: 0.22,
      beamWidth: 0.45, // one broad soft haze ahead, shared by both lamps
    },
    beamColor: 0xfff2d8,
    lampRadius: 1.2, // how wide the broad haze is at the lamps, in metres
    // A narrower lobe of light over each lamp, mixed into the broad haze. It's what lets you just tell
    // there are two headlamps. share: 0 = one blob, 1 = two clear beams.
    lobe: { radius: 0.5, width: 0.05, share: 0.7 },
    lampSpread: 0.8, // metres from the middle of the car to each headlamp
    // Lights (like tail lights) can be seen this many times further than objects.
    lightReach: 1.4,
    wisps: 0.6, // 0 = smooth fog, 1 = very patchy
    switchSpeed: 6, // how fast the fog changes when you press L
    // How fast the fog thickens or thins when you drive into a new stretch of the plan.
    // Low = a slow drift over a few seconds.
    planChangeSpeed: 0.4,
  },

  // Film grain over the whole screen, so it feels like a low-quality recording.
  filter: {
    grain: 0.035, // strength, 0 to 1. 0 turns it off
    grainFps: 24, // how often the grain changes, like film
    // Soft glow around bright things: the speedometer, tail lights, headlights in the fog.
    bloom: {
      threshold: 0.55, // how bright something has to be to glow. Lower = more things glow
      strength: 0.9, // how strong the glow is
      passes: 2, // more = wider, softer glow
    },
  },

  // How the trip plan maps onto the endless road.
  plan: {
    // Metres of sim road per km of real trip. 50 = an 8 km stretch lasts 400 m,
    // about 25 seconds at 60 km/h.
    metresPerKm: 50,
    // The plan's visibility is the low-beam visibility in the sim, capped here.
    // Above this, trucks would be visible the moment they appear (they spawn 80 m ahead).
    maxVisibility: 70,
  },

  car: {
    maxSpeedKmh: 110,
    accel: 2.8, // m/s² while holding W
    brakeDecel: 7.0, // m/s² while holding S
    coastDecel: 0.5, // m/s² when no key is held
    startSpeedKmh: 40,
  },

  road: {
    width: 7, // two lanes of 3.5 m
    // India drives on the left, so the car sits in the left lane.
    laneX: -1.75,
    segmentLength: 20,
    segmentCount: 14,
    dashLength: 3,
    dashPeriod: 10,
    // Distance between the white posts at the roadside.
    postSpacing: 20,
    treesPerSegment: 2,
  },

  // The driver sits on the right side of the car (right-hand drive).
  driver: {
    seatOffsetX: 0.35,
    eyeHeight: 1.15,
  },

  interior: {
    // Real-world surface colours. They look dark in the game because the cabin is dimly lit,
    // not because the colours are dark. Like a real car: grey plastic, beige roof lining.
    colors: {
      dashboard: 0x3a3a3d,
      clusterHood: 0x4a4a4f,
      mirrorGlass: 0x2a3038, // side mirror glass: dark, with a faint cool sheen
      phoneHolder: 0x5c5d63, // the phone holder: mid grey, so its clamps show against the black phone
      console: 0x44454b, // the centre stack and console, a cooler, lighter grey than the dash so it reads as its own part
      accent: 0x8e9098, // thin satin-silver trim lines: round the console, along the hood's lip, round the switch panel
      bezel: 0x101012, // near-black gloss surround behind the radio, the climate controls and the gauges
      armrestPad: 0x26252a, // the soft padded insert on top of the door armrests, darker than the door
 // the hood over the gauges, a shade lighter so it stands off the dash behind it
      trim: 0x48484c,
      headliner: 0x8a8274, // roof lining and pillars, a dusty beige
      door: 0x404044,
      seat: 0x4a443d,
      steeringWheel: 0x252527, // gear boot
      wheel: 0x2e2e31, // steering wheel: a soft mid grey, a little lighter than the dash
      pillarBlack: 0x151517, // windshield pillars and frame
      pillarTrim: 0x2c2c32, // the plastic cover clipped onto the A-pillar, lighter than the pillar so the step between them reads
      seal: 0x0b0b0c, // rubber seals round the glass and doors
      bodyPaint: 0x58606a, // bonnet and side mirrors, seen outside: a dusty blue-grey, light enough to read against the night
      seatInsert: 0x575047, // centre panels of the seats, a shade lighter than the bolsters
      carpet: 0x2e2c2a,
      floorMat: 0x252525,
    },
    // How many times the small surface textures repeat per metre. Higher = finer, smaller detail.
    texturesPerMetre: 5,
    // How many steps each rounded edge is made of. Higher = smoother curves, more polygons.
    vinylTiles: 22, // how many times the pebbled vinyl pattern repeats per metre on the dash: higher is finer
    beltLine: 0.955, // height of the bottom of the side windows: the back of the bonnet sits level with it
    bodyHalfWidth: 0.96, // half the car's outside width, at the doors and the front wings
    dashLift: 0.07, // how much higher the whole dashboard sits than it first did (dash, gauges, radio, windshield base)
    stackReach: 0.11, // how far the radio stack sticks out from the dash face into the cabin
    roundness: 3,
    // The small things in the cabin. Muted, so nothing competes with the tail lights outside.
    details: {
      ventFrame: 0x48484c,
      ventInside: 0x0b0b0c,
      knob: 0x2a2a2d,
      chrome: 0x7a7c80, // door handles, knob rings. Dull, it's a used car
      headUnit: 0x1e1e20,
      radioText: 0xffb070, // same amber as the speedometer
      radioBrightness: 0.55,
      mirrorGlass: 0x1b2129,
      // Metals are kept dark: the speedometer's amber glow already makes them catch the light.
      coinSilver: 0x5f605c,
      coinBrass: 0x55482a,
      gearKnob: 0x2e2c2a,
      bead: 0x3a2618, // rudraksha beads hanging from the mirror
      phone: 0x0c0c0d,
      phoneScreen: 0x080a0d,
      bottle: 0x8fa6b0, // plastic water bottle
      bottleCap: 0x2c4a6e,
      tissueBox: 0x3b4a4c,
      tissue: 0xb9b8b2,
      paper: 0x9c9a90, // toll receipt in the sun visor
      freshener: 0x3c5c58,
      seatbelt: 0x1d1d1f,
      domeLens: 0x5a5a56, // roof light, switched off
      sticker: 0x5f6e5a,
    },
    // The beads hanging from the mirror swing when you speed up or brake.
    beads: {
      stiffness: 28, // how fast they swing back. Higher = stiffer string
      damping: 1.6, // how quickly the swinging dies down
      sway: 0.03, // radians of gentle side-to-side sway from the road, at speed
    },
    // Faint glow from the instrument cluster onto the dashboard and wheel.
    clusterGlow: { color: 0x4fffcf, intensity: 0.12, distance: 0.8 },
    // How much the inside of the car glows on its own, so it's never pitch black. 0 to 1.
    // Keep it low: the cabin lights below should do the lighting, or everything looks flat.
    selfLight: 0.07,
    // Light inside the car. It only lights the cabin, not the road.
    lighting: {
      // Cold violet-blue moonlight through the fog, coming in through the windshield.
      // It comes from high up, so it lays across the top of the dashboard.
      fogLight: { color: 0x8a8ad2, intensity: 8, from: [0.2, 3.2, -2] },
      // Fainter, bluer light through the side windows.
      sideLight: { color: 0x4b5ea8, intensity: 2.4, from: [-3, 1.6, 0.5] },
      // Shadow gathering low in the car: footwells, under seats.
      // strength 0 = none, 1 = black at the floor. Fully lit from clearY (metres) up.
      floorShadow: { strength: 0.75, floorY: 0.38, clearY: 1.05 },
    },
  },

  dashboard: {
    maxKmh: 140,
    width: 0.39, // metres. The height follows from the canvas shape
    revSettle: 0.35, // seconds for the rev needle to settle after a gear change: higher is slower
    // Canvas resolution of the cluster.
    textureWidth: 320,
    textureHeight: 112,
  },

  headlights: {
    low: {
      intensity: 140,
      distance: 45,
      angle: 0.5,
      penumbra: 0.6,
      aimDistance: 14, // where the beam hits the road
      aimHeight: 0,
    },
    high: {
      intensity: 220,
      distance: 90,
      angle: 0.32,
      penumbra: 0.4,
      aimDistance: 60,
      aimHeight: 0.8,
    },
  },

  ambientLight: 0.25,

  // The truck that brakes in front of you. Gaps are bumper to bumper, in metres.
  truck: {
    firstWait: [5, 9], // seconds of driving before the first truck
    nextWait: [7, 14], // and before each one after that
    spawnGap: 80, // how far ahead it appears, hidden in the fog
    closingSpeed: 6, // m/s you gain on it until its tail lights show
    lockGap: 48, // from here on it drives at its own speed
    brakeGap: 32, // get this close and it brakes. Smaller = harder
    followTime: [4, 7], // if you sit behind it, it brakes anyway after this many seconds
    patience: 4, // drop back for this long and it slows down until you catch up
    brakeDecel: 7, // m/s²
    leaveAccel: 3.5, // m/s² when it drives off after you've stopped
    carFront: 2.35, // distance from your car's origin to its front
    // Red, green, blue. Above 1 makes it shine through the fog.
    tailLight: {
      idle: [2.2, 0.06, 0.03],
      braking: [8, 0.35, 0.15],
    },
  },

  // Fog lamps (F): two low, wide lamps under the bumper. With low beam they let you see a bit further.
  // They don't help on high beam, which is still the worst choice.
  fogLamps: {
    visibilityBoost: 0.3, // 0.3 = see 30% further on low beam
    intensity: 70,
    distance: 26,
    angle: 0.9,
    penumbra: 0.9,
    aimDistance: 9, // metres ahead where they hit the road
  },

  // Hazard lights (H): amber lamps at all four corners, blinking.
  hazards: {
    blinkHz: 1.5,
    colour: [5, 2.1, 0.08], // red, green, blue. Above 1 it shines through fog
  },

  // The inside of the windscreen mists up (see mist.ts). C runs the demister.
  mist: {
    riseSeconds: 75, // from clear to fully misted
    clearSeconds: 6, // with the demister on
    maxOpacity: 0.93,
  },

  // Changing lane (A and D), to overtake or to get out of the way.
  // The car steers itself towards the lane you pick: it turns, drives across at an angle, and straightens
  // up. It only moves sideways as fast as it moves forward, so at a standstill it goes nowhere.
  lane: {
    rightX: 1.75, // the other lane's centre. The oncoming traffic is in it
    steerGain: 0.2, // how hard it turns for each metre it is off its lane
    maxHeading: 0.2, // radians: the most it will angle across the road, about 11 degrees
    response: 3, // how quickly the car swings to a new heading. Higher = sharper
    fullSteerSpeed: 4, // m/s: below this it steers less, so crawling speed barely moves you sideways
  },

  // Cars coming the other way in the right lane. In fog you see their lights, then the car, late.
  traffic: {
    gap: [5, 10], // seconds between one oncoming car and the next
    speed: 15, // m/s
    spawnDistance: 130, // how far ahead one appears
    length: 3.8,
  },

  // A slow truck you can get stuck behind. It doesn't brake. It just won't go faster than this.
  overtake: {
    slowSpeed: 6.5, // m/s
    turnOffAfter: 26, // seconds behind it before it turns off the road, so waiting works
    behindWithin: 100, // metres: waiting this far back (a long gap is right in fog) still counts
    // Turning off into the side road: it signals and slows for `approach` metres, waits at the corner
    // until you are within `within` metres (so you see it go), swings round on an arc of `radius`,
    // then drives away down the side road. Speeds in m/s.
    turn: { approach: 30, within: 35, radius: 9, speed: 2.2, slowDecel: 1.2, awayAccel: 0.8, awaySpeed: 5, blinkHz: 1.4, goneAtX: -45 },
    length: 7.6,
  },

  // The ending: the camera stays on the road while the car drives on into the fog
  ending: {
    after: 4, // seconds after the last task before it starts
    kmh: 38, // the car's speed as it drives away
    cameraSide: 2.6, // metres to the right of the car's lane
    cameraHeight: 1.3,
    cameraBack: 7, // behind the car where it starts
    fov: 50,
    rise: 0.35, // metres the camera rises over the shot
    visibility: 75, // low-beam visibility for the shot, so the car takes a while to go
    textAfter: 6, // seconds into the shot before the words fade in
    againAfter: 10, // and before "drive again"
  },

  // The village road the slow truck turns into
  sideRoad: { width: 6, length: 90, flare: 3 },

  // A car that comes up behind you if you stop on the road. Hazard lights make it slow down.
  follower: {
    after: 6, // seconds stopped on the road before one comes
    speed: 13, // m/s
    spawnDistance: 110,
    seeHazardsAt: 75, // it only reacts if your hazards are on when it is this close
    brakeDecel: 6,
    waitAfterStop: 2.5, // seconds it waits behind you before going round
    carBack: 1.95, // from your car's origin to your rear bumper
  },

  // The guided drive (words and order in src/story/guide.ts)
  guide: {
    visibility: 60, // metres on low beam for the whole guided drive, so every player gets the same fog
    startKmh: 90, // the car starts too fast, on high beam, with the windscreen misting up
    startMist: 0.35,
    introSeconds: 3, // the opening line before the first task
    gapSeconds: 1.2, // pause between one task finishing and the next appearing
    slowHold: 2.5, // seconds at or under the safe speed to finish "slow down"
    mistClear: 0.1, // windscreen mist level that counts as clear
    steadySeconds: 8, // seconds of steady driving before the truck comes
    steadyMinKmh: 25,
    patchClear: 170, // metres of visibility while the fog patch thins
    patchClearSeconds: 9,
    patchWall: 35, // metres when it closes in again
    patchWallSeconds: 5,
    pullAwayKmh: 25,
    marginKmh: 3, // how far over the safe speed still counts as at it
  },

  // The reaction test before the drive.
  reaction: {
    trials: 4,
    waitMin: 1.5, // seconds before the light, picked at random between these
    waitMax: 3.5,
    tooSlow: 1.5, // seconds: slower than this counts as a miss and the trial is repeated
    marginS: 1.0, // added to the result for the drive: a key press is quicker than braking in a real car. Illustrative
  },

  // The ghost replay: the view from above, with the fog lifted.
  replay: {
    cameraHeight: 13, // metres above the road
    cameraBack: 4, // metres behind where the cars start
    lookAhead: 0.9, // aim this share of the visibility down the road
    follow: 0.45, // the camera glides forward this share of how far the cars have gone, so it ends close
    fov: 42,
    light: 2.2, // a soft light over the road so the truck and the cars can be seen from above
    tagRise: 1.3, // metres each speed label sits above the one to its left, so they don't overlap
    visibility: 400, // metres: the fog, lifted for the replay
    lanes: [-2.6, -0.87, 0.87, 2.6], // x of each ghost, left to right, slowest first
    opacity: 0.5,
  },

  crash: {
    volume: 0.5, // of the bang, 0 to 1
    messageTime: 3.5, // how long "You stopped" stays up
  },

  look: {
    sensitivity: 0.0022,
    maxYaw: 2.5, // radians, about 140 degrees each way: enough to look over your shoulder
    maxPitch: 0.6,
    // Starting view tilt. Looking down enough that the dashboard, gauges and wheel fill the lower
    // half, with the road above them.
    startPitch: -0.28,
  },
} as const;
