// The guided drive: after the rewind, the same road again, one task at a time.
// `label` is the short line in the task list (top left). `text` is the instruction in the middle of the
// screen. [X] marks a key: it's drawn in amber. {safe} is the safe speed for the fog right now.
// Change the words freely. The order and the checks are in src/drive/guide.ts.
export const GUIDE = {
  guidedFromTry: 2, // the drive after the first rewind is the guided one

  intro: "Same road. This time, one thing at a time.",
  listTitle: "this drive",
  doneMark: "+", // drawn before a finished task in the list
  finished: "You got home. Low beam, slow, a long gap, and patience.",
  cleanFirstDrive: "You made it. Now the same road, done step by step.",

  stages: {
    slow: { label: "slow down", text: "You're too fast to stop inside what you can see. Slow down to {safe} km/h: let go of [W], brake with [S]." },
    lowBeam: { label: "low beam", text: "High beam lights up the fog in front of you. Switch to low beam with [L]." },
    fogLamps: { label: "fog lamps", text: "Fog lamps light the road edge without glare. Turn them on with [F]." },
    demist: { label: "clear the windscreen", text: "The windscreen is misting up. Turn on the demister with [C]." },
    steady: { label: "steady speed", text: "Hold a steady speed under {safe} km/h and stay in your lane. Follow the road edge." },
    distance: { label: "keep your distance", text: "Tail lights ahead. They're closer than they look. Let go of [W] and stay well back." },
    brake: { label: "brake in time", text: "Brake lights! Press [S] to brake." },
    hazards: { label: "hazards when stopped", text: "You're stopped on the road. Press [H] for hazard lights so cars behind can see you." },
    pullAway: { label: "pull away", text: "The road is clear. Pull away gently with [W], then turn the hazards off with [H]." },
    patch: { label: "fog patch", text: "The fog is thinning. Don't speed up: it can close in again without warning." },
    patchWall: { label: "fog patch", text: "Thick fog again. Keep it under {safe} km/h." },
    slowTruck: { label: "don't overtake", text: "A slow truck. Stay behind it: never overtake in fog. It turns off soon." },
  },

  // Shown over the task while it applies
  tooFastWall: "Too fast for this fog. Brake with [S].",
  backInLane: "Get back in your lane with [A]. You can't see what's coming.",
};
