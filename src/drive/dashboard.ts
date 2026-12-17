import * as THREE from "three";
import { CONFIG } from "./config";

// The instrument cluster behind the steering wheel: an analogue speedometer,
// a digital speed readout, and low/high beam indicator lights.
// It's drawn on a small canvas and shown as a texture.
export class Dashboard {
  mesh: THREE.Mesh;
  private ctx: CanvasRenderingContext2D;
  private texture: THREE.CanvasTexture;
  private lastKmh = -1;
  private lastHigh: boolean | null = null;

  constructor() {
    const { textureWidth: w, textureHeight: h } = CONFIG.dashboard;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    this.ctx = canvas.getContext("2d")!;

    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;

    const width = 0.34;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, (width * h) / w),
      new THREE.MeshBasicMaterial({ map: this.texture, fog: false, toneMapped: false }),
    );
  }

  update(speedKmh: number, highBeam: boolean) {
    const kmh = Math.round(speedKmh);
    if (kmh === this.lastKmh && highBeam === this.lastHigh) return;
    this.lastKmh = kmh;
    this.lastHigh = highBeam;
    this.draw(speedKmh, highBeam);
    this.texture.needsUpdate = true;
  }

  private draw(speedKmh: number, highBeam: boolean) {
    const ctx = this.ctx;
    const { textureWidth: w, textureHeight: h, maxKmh } = CONFIG.dashboard;
    const amber = "#ffb070";
    const dimAmber = "#5a3a1e";

    ctx.fillStyle = "#070707";
    ctx.fillRect(0, 0, w, h);

    // ── Analogue speedometer on the left
    const cx = 54, cy = 52, r = 40;
    const start = Math.PI * 0.75; // bottom-left
    const sweep = Math.PI * 1.5; // to bottom-right
    const angleFor = (kmh: number) => start + (Math.min(kmh, maxKmh) / maxKmh) * sweep;

    ctx.strokeStyle = dimAmber;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, start + sweep);
    ctx.stroke();

    ctx.font = "bold 9px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let k = 0; k <= maxKmh; k += 10) {
      const a = angleFor(k);
      const major = k % 20 === 0;
      const inner = r - (major ? 8 : 4);
      ctx.strokeStyle = major ? amber : dimAmber;
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
      if (major) {
        ctx.fillStyle = amber;
        ctx.fillText(String(k), cx + Math.cos(a) * (r - 16), cy + Math.sin(a) * (r - 16));
      }
    }

    // Needle
    const a = angleFor(speedKmh);
    ctx.strokeStyle = "#ff3b1f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
    ctx.stroke();
    ctx.fillStyle = "#222";
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();

    // ── Digital speed in the middle
    ctx.fillStyle = amber;
    ctx.font = "bold 34px monospace";
    ctx.textAlign = "right";
    ctx.fillText(String(Math.round(speedKmh)), 172, 44);
    ctx.font = "bold 11px monospace";
    ctx.fillText("km/h", 172, 70);

    // ── Beam indicators on the right
    drawBeamIcon(ctx, 222, 30, false, highBeam ? "#14301a" : "#3cff5a");
    drawBeamIcon(ctx, 222, 66, true, highBeam ? "#3a8cff" : "#10213a");
  }
}

// The standard headlight symbol: a lamp with rays on the left.
// Low beam rays point down, high beam rays are straight.
function drawBeamIcon(ctx: CanvasRenderingContext2D, x: number, y: number, high: boolean, color: string) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;

  ctx.beginPath();
  ctx.moveTo(x + 4, y - 10);
  ctx.bezierCurveTo(x + 22, y - 10, x + 22, y + 10, x + 4, y + 10);
  ctx.closePath();
  ctx.fill();

  for (const dy of [-8, -3, 2, 7]) {
    ctx.beginPath();
    ctx.moveTo(x, y + dy);
    ctx.lineTo(x - 16, y + dy + (high ? 0 : 5));
    ctx.stroke();
  }
}
