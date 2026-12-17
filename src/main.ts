import * as THREE from "three";
import { CONFIG } from "./drive/config";
import { Road } from "./drive/road";
import { Car } from "./drive/car";
import { Input } from "./drive/input";

const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(CONFIG.render.pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const baseFog = new THREE.Color(CONFIG.fog.color);
const glareFog = new THREE.Color(CONFIG.highBeamGlare.fogColor);
const fog = new THREE.Fog(baseFog.clone(), CONFIG.fog.near, CONFIG.fog.far);
scene.fog = fog;
scene.background = fog.color;

scene.add(new THREE.HemisphereLight(0x8090a0, 0x202020, CONFIG.ambientLight));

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

// Click to grab the mouse
const startEl = document.getElementById("start")!;
startEl.addEventListener("click", () => renderer.domElement.requestPointerLock());
document.addEventListener("pointerlockchange", () => {
  startEl.style.display = document.pointerLockElement ? "none" : "flex";
});

const glareEl = document.getElementById("glare")!;
const hudEl = document.getElementById("hud")!;
let glare = 0;

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

if (import.meta.env.DEV) Object.assign(window, { __car: car });

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);

  car.update(dt, input);
  road.update(car.group.position.z);

  // High beam glare fades in and out
  const g = CONFIG.highBeamGlare;
  const target = car.highBeam ? 1 : 0;
  glare += (target - glare) * Math.min(1, g.fadeSpeed * dt);
  fog.color.copy(baseFog).lerp(glareFog, glare);
  fog.far = CONFIG.fog.far * (1 - (1 - g.visibilityFactor) * glare);
  glareEl.style.opacity = String(glare * g.overlayOpacity);

  hudEl.textContent = `${Math.round(car.speedKmh)} km/h · ${car.highBeam ? "HIGH" : "low"} beam · visibility ~${Math.round(fog.far)} m`;

  renderer.render(scene, camera);
});
