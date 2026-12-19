// Tips that show up just before something happens, saying what to do and which key to press.
// [X] marks a key: it's drawn in amber. Change the words freely.
export const TIPS = {
  enabled: true,
  onSecondDrive: true, // false: the second drive is on the player, with no tips

  // Urgent: shown for as long as it applies
  brakeNow: "Brake lights! Press [S] to brake.",
  oncomingNow: "Car coming the other way! Press [A] to get back in your lane.",
  stopped: "Stopped on the road. Press [H] for hazard lights so cars behind can see you.",

  // Once a drive, when it first comes up
  truckAhead: "Tail lights ahead. In fog they're closer than they look. Let go of [W] and keep your distance.",
  slowTruck: "A slow truck ahead. Ease off with [S] and stay behind it: it turns off the road soon.",
  overtaking: "Only overtake if you can see far down the road. Press [A] to get back in your lane.",
  fogLamps: "Fog lamps light the road edge without glare. Press [F] to turn them on.",

  // Whenever it applies again, at most every so often
  tooFast: "Too fast for this fog: you couldn't stop inside what you can see ({safe} km/h is safe). Let go of [W] or brake with [S].",
  highBeam: "High beam lights up the fog and you see less. Press [L] for low beam.",
  mist: "The windscreen is misting up. Press [C] for the demister.",

  showFor: 5, // seconds a tip stays up
  minShow: 3.5, // seconds before another (non-urgent) tip can replace it
  repeatAfter: 20, // seconds before a repeating tip can show again
};
