import { CONFIG } from "./config";

export class Input {
  private keys = new Set<string>();
  private pressed = new Set<string>(); // keys pushed down since they were last asked about
  yaw = 0;
  pitch: number = CONFIG.look.startPitch;

  constructor(private canvas: HTMLCanvasElement, onToggleBeam: () => void) {
    window.addEventListener("keydown", (e) => {
      if (e.code === "KeyL" && !e.repeat) onToggleBeam();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.pressed.clear();
    });

    window.addEventListener("mousemove", (e) => {
      if (document.pointerLockElement !== this.canvas) return;
      const { sensitivity, maxYaw, maxPitch } = CONFIG.look;
      this.yaw = clamp(this.yaw - e.movementX * sensitivity, -maxYaw, maxYaw);
      this.pitch = clamp(this.pitch - e.movementY * sensitivity, -maxPitch, maxPitch);
    });
  }

  // True once per key press: use it for switches (F, H, C) rather than keys you hold.
  justPressed(code: string) {
    return this.pressed.delete(code);
  }

  isDown(code: string) {
    return this.keys.has(code);
  }
}

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}
