import * as THREE from "three";

// Small surface textures for the inside of the car, drawn in code so there's nothing to download.
// They're near-white greyscale, so the material colour still decides the colour and they only add
// surface: weave, grain, pile. Kept clean on purpose: no stains, rips or scuffs.

export type TextureKind =
  | "fabric" // seat cloth: fine weave
  | "fabricInsert" // seat centre panels: a ribbed weave
  | "plastic" // trim: soft, nearly smooth
  | "vinyl" // dashboard: pebbled vinyl, a visible leather-like grain
  | "felt" // roof lining: soft felt with tiny holes
  | "carpet" // floor
  | "grille" // speaker covers: a dot grid
  | "rubber"; // floor mats: small diamond pattern

// Same pattern every time the game loads.
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth random blobs, size cells across, for grain that isn't just pixel noise.
function blobs(size: number, cells: number, rand: () => number) {
  const grid = Array.from({ length: cells * cells }, () => rand());
  const at = (x: number, y: number) => grid[((y + cells) % cells) * cells + ((x + cells) % cells)];
  return (px: number, py: number) => {
    const fx = (px / size) * cells;
    const fy = (py / size) * cells;
    const x = Math.floor(fx), y = Math.floor(fy);
    const tx = fx - x, ty = fy - y;
    const top = at(x, y) * (1 - tx) + at(x + 1, y) * tx;
    const bottom = at(x, y + 1) * (1 - tx) + at(x + 1, y + 1) * tx;
    return top * (1 - ty) + bottom * ty;
  };
}

function draw(kind: TextureKind): HTMLCanvasElement {
  // Real car materials read as smooth up close: the light falling across them does the work.
  // So these stay faint, and are filtered smoothly rather than as blocky pixels.
  const size = kind === "vinyl" ? 128 : 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const rand = seeded(kind.length * 977);
  const soft = blobs(size, 4, rand);

  // Pebbled vinyl is a grid of rounded bumps with thin grooves between them: one random point per
  // cell, and every pixel measures how far it is from the nearest two points. Where those two are
  // almost equally far, we're on a groove. The pattern wraps, so the tiles join up.
  const cells = 8;
  const cellPx = size / cells;
  const points: [number, number][] = [];
  if (kind === "vinyl") {
    for (let j = 0; j < cells; j++) {
      for (let i = 0; i < cells; i++) points.push([(i + 0.15 + rand() * 0.7) * cellPx, (j + 0.15 + rand() * 0.7) * cellPx]);
    }
  }
  const nearestTwo = (x: number, y: number) => {
    let first = 1e9, second = 1e9;
    const cx = Math.floor(x / cellPx), cy = Math.floor(y / cellPx);
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const [px, py] = points[(((cy + j) % cells) + cells) % cells * cells + (((cx + i) % cells) + cells) % cells];
        const d = Math.hypot(px + Math.floor((cx + i) / cells) * size - x, py + Math.floor((cy + j) / cells) * size - y);
        if (d < first) { second = first; first = d; } else if (d < second) second = d;
      }
    }
    return [first, second];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = rand() - 0.5; // per-pixel noise
      const mottle = (soft(x, y) - 0.5) * 2; // slow variation, -1 to 1
      let v = 240;
      switch (kind) {
        case "fabric": // fine cloth weave
          v = 236 + ((x + y) % 2 === 0 ? 5 : -5) + n * 8 + mottle * 4;
          break;
        case "fabricInsert": // soft vertical ribs
          v = 234 + Math.sin((x / size) * Math.PI * 16) * 9 + n * 6;
          break;
        case "plastic": // smooth, with a barely-there variation
          v = 242 + mottle * 6 + n * 3;
          break;
        case "vinyl": {
          const [first, second] = nearestTwo(x, y);
          const groove = Math.pow(Math.max(0, 1 - (second - first) / cellPx / 0.32), 1.6); // 1 in the groove, 0 on the bump
          const dome = Math.max(0, 1 - first / (cellPx * 0.55)); // a little lighter at the middle of each bump
          v = 232 - groove * 85 + dome * 14 + n * 5 + mottle * 4;
          break;
        }
        case "felt":
          v = 242 + mottle * 4 + n * 5;
          break;
        case "carpet":
          v = 228 + n * 30 + mottle * 6;
          break;
        case "grille": {
          const dot = x % 4 === 1 && y % 4 === 1;
          v = dot ? 150 : 240;
          break;
        }
        case "rubber": {
          const d = (x + y) % 8 === 0 || (x - y + 64) % 8 === 0;
          v = d ? 215 : 242 + n * 4;
          break;
        }
      }
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.max(0, Math.min(255, v));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

const canvases = new Map<TextureKind, HTMLCanvasElement>();

// A new texture of this kind. tilesPerMetre: how many times it repeats per metre of surface.
export function makeTexture(kind: TextureKind, tilesPerMetre: number): THREE.Texture {
  if (!canvases.has(kind)) canvases.set(kind, draw(kind));
  const tex = new THREE.CanvasTexture(canvases.get(kind)!);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  tex.repeat.set(tilesPerMetre, tilesPerMetre);
  return tex;
}

// A tiny canvas you draw on yourself, for labels like a radio display or a sticker.
export function makeLabel(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d")!);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}
