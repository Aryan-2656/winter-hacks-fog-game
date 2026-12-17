import { CONFIG } from "./config";

export class Input {
  private keys = new Set<string>();
  yaw = 0;
  pitch: number = CONFIG.look.startPitch;

  constructor(private canvas: HTMLCanvasElement, onToggleBeam: () => void) {
    window.addEventListener("keydown", (e) => {
      if (e.code === "KeyL" && !e.repeat) onToggleBeam();
      this.keys.add(e.code);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => this.keys.clear());

    window.addEventListener("mousemove", (e) => {
      if (document.pointerLockElement !== this.canvas) return;
      const { sensitivity, maxYaw, maxPitch } = CONFIG.look;
      this.yaw = clamp(this.yaw - e.movementX * sensitivity, -maxYaw, maxYaw);
      this.pitch = clamp(this.pitch - e.movementY * sensitivity, -maxPitch, maxPitch);
    });
  }

  isDown(code: string) {
    return this.keys.has(code);
  }
}

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}
