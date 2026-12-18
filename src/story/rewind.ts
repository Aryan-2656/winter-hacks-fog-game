// The words and timings of the crash, the rewind and the second drive. Change them freely.
export const REWIND = {
  // Shown on black before each new try. The first is the one that matters.
  // Try number 1 uses the first line, 2 the second, and any later try uses the last.
  retryLines: ["Let's try that again.", "Once more.", "Again."],

  // The crash, seconds
  detailAfter: 1.0, // black, then the line saying how fast you were going
  tryAgain: "try again", // the button on the crash screen

  // The rewind. It plays the drive backwards at this many times normal speed, but never shorter or
  // longer than these, so a short drive isn't a blink and a long one doesn't drag.
  speedUp: 16,
  minSeconds: 1.4,
  maxSeconds: 3,
  label: "REW",

  // The caption, seconds
  captionFadeIn: 0.7,
  captionHold: 1.5,
  captionFadeOut: 1.1, // the black lifting as the new drive starts

  volume: 0.2, // of the tape whirr, 0 to 1
};
