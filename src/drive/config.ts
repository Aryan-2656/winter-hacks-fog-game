// Every number that changes how the drive looks or feels lives here.
// Units: metres, seconds, km/h where noted.

export const CONFIG = {
  render: {
    // Below 1 renders at a lower resolution and scales up, for the chunky PS1 look.
    pixelRatio: 0.5,
    fov: 70,
  },

  fog: {
    // Colour of the fog at night under low beam.
    color: 0x2a2d30,
    // Linear fog: objects start fading at `near` and are fully hidden at `far`.
    // `far` is roughly "how far you can see". 20 to 40 is thick fog, 100 is light fog.
    near: 3,
    far: 35,
  },

  highBeamGlare: {
    // High beam lights up the fog in front of you and turns it into a white wall.
    fogColor: 0x9a9ea2,
    // Multiplies fog.far: high beam makes you see LESS, not more.
    visibilityFactor: 0.6,
    // White overlay over the whole screen, 0 to 1.
    overlayOpacity: 0.28,
    // How fast the glare fades in and out (per second).
    fadeSpeed: 6,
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

  look: {
    sensitivity: 0.0022,
    maxYaw: 1.5, // radians, about 85 degrees each way
    maxPitch: 0.6,
  },
} as const;
