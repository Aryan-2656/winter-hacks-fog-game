import * as THREE from "three";
import { CONFIG } from "./config";

// The inside of the car, built from simple boxes.
// Coordinates are relative to the car: x right, y up, -z forward.
// The car's centre line is x = 0. The driver sits at x = seatOffsetX (right-hand drive).
export function buildInterior(): THREE.Group {
  const g = new THREE.Group();
  const { seatOffsetX: dx } = CONFIG.driver;
  const c = CONFIG.interior.colors;

  const mat = (color: number) =>
    new THREE.MeshLambertMaterial({
      color,
      emissive: color,
      emissiveIntensity: CONFIG.interior.selfLight,
      fog: false,
    });
  const dash = mat(c.dashboard);
  const trim = mat(c.trim);
  const headliner = mat(c.headliner);
  const door = mat(c.door);
  const seat = mat(c.seat);
  const wheelMat = mat(c.steeringWheel);
  const paint = mat(c.bodyPaint);

  const box = (
    w: number, h: number, d: number,
    m: THREE.Material,
    x: number, y: number, z: number,
    rx = 0, ry = 0, rz = 0,
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    g.add(mesh);
    return mesh;
  };

  // Windshield: bottom edge at (y 0.80, z -1.00), top edge at (y 1.45, z -0.35).
  const wsBottom = new THREE.Vector2(0.8, -1.0); // (y, z)
  const wsTop = new THREE.Vector2(1.45, -0.35);
  const wsLen = wsBottom.distanceTo(wsTop);
  const wsTilt = Math.atan2(wsTop.y - wsBottom.y, wsTop.x - wsBottom.x); // leans back

  // ── Bonnet, seen through the windshield
  box(1.6, 0.06, 1.3, paint, 0, 0.78, -1.7, -0.06);

  // ── Dashboard
  box(1.76, 0.32, 0.45, dash, 0, 0.62, -0.85);
  // Dashboard top, slightly lighter, sloping up to the windshield
  box(1.76, 0.04, 0.42, trim, 0, 0.79, -0.86, 0.08);
  // Hood over the instrument cluster (the cluster itself sits at y 0.84, z -0.62).
  // The cluster has to stay above the top of the steering wheel from the driver's eyes,
  // or the rim hides the speed. If you move one, move the other.
  box(0.42, 0.04, 0.16, dash, dx, 0.95, -0.66, 0.15);
  box(0.04, 0.14, 0.16, dash, dx - 0.21, 0.88, -0.66);
  box(0.04, 0.14, 0.16, dash, dx + 0.21, 0.88, -0.66);
  // Centre air vents
  box(0.3, 0.06, 0.02, trim, 0, 0.7, -0.62);
  box(0.3, 0.06, 0.02, trim, 0, 0.6, -0.62);
  // Glovebox line on the passenger side
  box(0.4, 0.01, 0.02, trim, -dx, 0.55, -0.62);

  // ── Steering wheel and column
  const wheel = new THREE.Group();
  wheel.position.set(dx, 0.64, -0.42);
  wheel.rotation.x = -0.35; // top of the wheel tilts away from the driver
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 6, 20), wheelMat);
  wheel.add(rim);
  const hub = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.05), wheelMat);
  hub.position.y = -0.02;
  wheel.add(hub);
  for (const [w, h, x, y, rz] of [
    [0.15, 0.03, -0.1, -0.01, 0.15],
    [0.15, 0.03, 0.1, -0.01, -0.15],
    [0.03, 0.13, 0, -0.1, 0],
  ] as const) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), wheelMat);
    spoke.position.set(x, y, 0);
    spoke.rotation.z = rz;
    wheel.add(spoke);
  }
  g.add(wheel);
  box(0.06, 0.06, 0.3, wheelMat, dx, 0.54, -0.58, -0.35);

  // ── A-pillars, along the sides of the windshield
  for (const side of [-1, 1]) {
    box(0.07, wsLen, 0.08, headliner, side * 0.84, (wsBottom.x + wsTop.x) / 2, (wsBottom.y + wsTop.y) / 2, wsTilt);
  }

  // ── Roof and headliner
  box(1.8, 0.06, 1.9, headliner, 0, 1.5, 0.55);
  // Thick edge where the roof meets the windshield
  box(1.7, 0.08, 0.12, headliner, 0, 1.45, -0.36);
  // Sun visors, folded up
  box(0.5, 0.02, 0.2, trim, dx, 1.45, -0.22, -0.15);
  box(0.5, 0.02, 0.2, trim, -dx, 1.45, -0.22, -0.15);
  // Rear-view mirror
  box(0.02, 0.06, 0.02, trim, 0, 1.42, -0.42);
  box(0.2, 0.06, 0.03, trim, 0, 1.38, -0.44);

  // ── Front and rear doors, pillars and roof rails on both sides
  for (const side of [-1, 1]) {
    const x = side * 0.88;
    // Door panels below the windows, running to the back of the car
    box(0.06, 0.6, 3.05, door, x, 0.66, 0.525);
    // Gap between the front and rear door
    box(0.07, 0.6, 0.02, trim, x, 0.66, 0.5);
    // Window sill
    box(0.12, 0.04, 2.85, trim, x - side * 0.03, 0.97, 0.425);
    // Armrests, front and rear
    box(0.1, 0.05, 0.4, trim, x - side * 0.07, 0.8, 0.05);
    box(0.1, 0.05, 0.35, trim, x - side * 0.07, 0.8, 1.0);
    // B-pillar between the doors
    box(0.08, 0.55, 0.12, headliner, x, 1.22, 0.5);
    // C-pillar, sloping down beside the rear window
    box(0.2, 0.72, 0.26, headliner, side * 0.81, 1.22, 1.66, -0.8);
    // Roof rail above the side windows
    box(0.08, 0.06, 2.4, headliner, x, 1.47, 0.3);
    // Side mirror, outside the window
    box(0.05, 0.1, 0.16, paint, side * 1.0, 1.0, -0.62);
  }

  // ── Passenger seat. No driver's seat on purpose: its headrest blocks the view when you look back.
  box(0.5, 0.12, 0.5, seat, -dx, 0.44, 0.1); // cushion
  box(0.5, 0.65, 0.12, seat, -dx, 0.78, 0.38, 0.12); // backrest, leans back towards +z
  box(0.28, 0.18, 0.1, seat, -dx, 1.18, 0.45, 0.12); // headrest

  // ── Back seat
  box(1.6, 0.14, 0.5, seat, 0, 0.45, 1.2); // cushion
  box(1.6, 0.58, 0.12, seat, 0, 0.74, 1.48, 0.2); // backrest
  for (const x of [-0.27, 0.27]) {
    // Stitching between the three places
    box(0.015, 0.15, 0.51, dash, x, 0.45, 1.2);
    box(0.015, 0.57, 0.13, dash, x, 0.74, 1.48, 0.2);
  }
  for (const x of [-0.53, 0.53]) box(0.26, 0.17, 0.1, seat, x, 1.1, 1.56, 0.2); // headrests

  // ── Floor, rear window and boot
  box(1.76, 0.04, 3.1, door, 0, 0.36, 0.5); // floor
  box(1.76, 0.14, 0.04, dash, 0, 0.42, -1.03); // closes the gap under the dashboard
  box(1.7, 0.08, 0.12, headliner, 0, 1.45, 1.48); // top of the rear window
  box(1.7, 0.04, 0.5, trim, 0, 0.99, 1.78); // parcel shelf
  box(1.76, 0.6, 0.06, door, 0, 0.66, 2.03); // wall behind the back seat
  box(1.7, 0.06, 0.6, paint, 0, 0.97, 2.35); // boot lid, seen through the rear window
  // Demister lines, so the rear window reads as glass
  for (let i = 1; i <= 4; i++) {
    const t = i / 5;
    box(1.4, 0.008, 0.008, trim, 0, 1.41 - t * 0.4, 1.52 + t * 0.42);
  }

  // ── Centre console and gear stick
  box(0.22, 0.25, 0.8, dash, 0, 0.38, -0.25);
  box(0.03, 0.15, 0.03, trim, 0, 0.57, -0.3, 0.2);
  box(0.06, 0.05, 0.06, trim, 0, 0.65, -0.32);

  return g;
}
