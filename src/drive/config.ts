// Every number that changes how the drive looks or feels lives here.
// Units: metres, seconds, km/h where noted.

export const CONFIG = {
  render: {
    // Below 1 renders at a lower resolution and scales up, for the chunky PS1 look.
    pixelRatio: 0.5,
    fov: 70,
  },

  // The fog, once for each beam. `visibility` is the number that matters most for braking.
  fog: {
    low: {
      visibility: 42, // metres. Objects are gone by about here
      color: 0x22262b, // what things fade into
      glow: 1.2, // how much the headlights light up the fog
      beamTop: -0.02, // how high the beam reaches. Below 0 = stays under your line of sight
    },
    high: {
      visibility: 20,
      color: 0x5d6267,
      glow: 2.6,
      beamTop: 0.22, // reaches into your line of sight, hence the white wall
    },
    beamColor: 0xfff2d8,
    // Lights (like tail lights) can be seen this many times further than objects.
    lightReach: 1.4,
    wisps: 0.6, // 0 = smooth fog, 1 = very patchy
    switchSpeed: 6, // how fast the fog changes when you press L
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
    colors: {
      dashboard: 0x1c1c1e,
      trim: 0x2a2a2d,
      headliner: 0x302d29, // roof lining and pillars, a dusty beige-grey
      door: 0x1f1f22,
      seat: 0x262320,
      steeringWheel: 0x121213,
      bodyPaint: 0x1c1e22, // bonnet and side mirrors
    },
    // Faint glow from the instrument cluster onto the dashboard and wheel.
    clusterGlow: { color: 0xffb070, intensity: 0.6, distance: 1.2 },
    // How much the inside of the car glows on its own, so it isn't pitch black. 0 to 1.
    selfLight: 0.4,
  },

  dashboard: {
    maxKmh: 140,
    // Canvas resolution of the cluster. Low on purpose, for the PS1 look.
    textureWidth: 256,
    textureHeight: 96,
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

  crash: {
    volume: 0.5, // of the bang, 0 to 1
    textAfter: 1.2, // seconds of pure black before "Let's try that again."
    resetAfter: 5, // seconds until you're driving again
    messageTime: 3.5, // how long "You stopped" stays up
  },

  look: {
    sensitivity: 0.0022,
    maxYaw: 2.5, // radians, about 140 degrees each way: enough to look over your shoulder
    maxPitch: 0.6,
    // Starting view tilt. Slightly down, so both the road and the speedometer are in view.
    startPitch: -0.1,
  },
} as const;
