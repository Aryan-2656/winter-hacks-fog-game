import * as THREE from "three";
import { CONFIG } from "./config";

// A placeholder truck made of boxes, until we put a real model in.
// Its origin is the middle of its back end, at road level. It faces -z.
export class Truck {
  group = new THREE.Group();
  private lampMaterial = new THREE.MeshBasicMaterial();
  private lamps: THREE.Mesh[] = [];
  private glow: THREE.PointLight;

  constructor() {
    const mat = (color: number) => new THREE.MeshLambertMaterial({ color });
    const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      return mesh;
    };

    box(2.45, 2.4, 5.6, mat(0x5a4a2e), 0, 2.1, -2.8); // cargo
    box(2.35, 2.2, 1.8, mat(0x2f3d3b), 0, 1.75, -6.6); // cab
    box(2.0, 0.3, 7.4, mat(0x161616), 0, 0.75, -3.8); // chassis
    box(2.45, 0.22, 0.12, mat(0x26231e), 0, 0.72, -0.02); // bumper

    const tyre = mat(0x0c0c0c);
    const wheelGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.35, 8);
    for (const z of [-1.4, -6.4]) {
      for (const x of [-1.05, 1.05]) {
        const wheel = new THREE.Mesh(wheelGeo, tyre);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.5, z);
        this.group.add(wheel);
      }
    }

    for (const x of [-0.98, 0.98]) {
      this.lamps.push(box(0.26, 0.17, 0.08, this.lampMaterial, x, 0.72, 0.06));
    }

    this.group.add(this.makeSign());

    this.glow = new THREE.PointLight(0xff2010, 1, 9, 1);
    this.glow.layers.enableAll();
    this.glow.position.set(0, 0.9, 0.7);
    this.group.add(this.glow);

    this.setBraking(false);
    this.hide();
  }

  place(x: number, z: number) {
    this.group.position.set(x, 0, z);
  }

  // Moved out of the way instead of `visible = false`, which would switch off its
  // light and make three.js recompile every shader (a stutter) when it comes back.
  hide() {
    this.group.position.y = -1000;
  }

  setBraking(on: boolean) {
    const { idle, braking } = CONFIG.truck.tailLight;
    const [r, g, b] = on ? braking : idle;
    this.lampMaterial.color.setRGB(r, g, b);
    for (const lamp of this.lamps) lamp.scale.setScalar(on ? 1.4 : 1);
    this.glow.intensity = on ? 10 : 1.5;
  }

  private makeSign() {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 48;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#8a7a4a";
    ctx.fillRect(0, 0, 128, 48);
    ctx.fillStyle = "#1c2a28";
    ctx.font = "bold 17px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("HORN", 64, 14);
    ctx.fillText("OK PLEASE", 64, 34);

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = THREE.NearestFilter;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.7), new THREE.MeshLambertMaterial({ map }));
    sign.position.set(0, 1.5, 0.01);
    return sign;
  }
}
