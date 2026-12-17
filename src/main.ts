import * as THREE from "three";
import { CONFIG } from "./drive/config";
import { Road } from "./drive/road";
import { Car } from "./drive/car";
import { Input } from "./drive/input";
import { FogRenderer } from "./drive/fog";
import { Encounter } from "./drive/encounter";
import { Menu } from "./ui/menu";

const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(CONFIG.render.pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const fog = new FogRenderer(renderer);

const ambient = new THREE.HemisphereLight(0x8090a0, 0x202020, CONFIG.ambientLight);
ambient.layers.enableAll();
scene.add(ambient);

const camera = new THREE.PerspectiveCamera(
  CONFIG.render.fov,
  window.innerWidth / window.innerHeight,
  0.05,
  500,
);

const road = new Road();
scene.add(road.group);

const car = new Car(camera);
scene.add(car.group);

const input = new Input(renderer.domElement, () => car.toggleBeam());
const encounter = new Encounter(scene, car);

const menu = new Menu(renderer.domElement);

const hudEl = document.getElementById("hud")!;

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

if (import.meta.env.DEV) {
  Object.assign(window, { __car: car, __input: input, __encounter: encounter, __menu: menu });
}

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const frame = Math.min(clock.getDelta(), 0.1);
  // Nothing moves while the menu is up.
  const dt = menu.playing ? frame : 0;

  car.update(dt, input);
  encounter.update(dt);
  road.update(car.group.position.z);
  fog.update(frame, car.highBeam);

  hudEl.textContent = `${Math.round(car.speedKmh)} km/h · ${car.highBeam ? "HIGH" : "low"} beam · visibility ~${Math.round(fog.visibility)} m`;

  fog.render(scene, camera, car.group);
});
