import { CONFIG } from "../../drive/config";
import { Encounter } from "../../drive/encounter";
import { Coach } from "../../drive/coach";
import { MOCK_PLAN } from "../../drive/mockPlan";
import { segmentAt } from "../../drive/plan";
import type { GameScene, SceneContext } from "../types";

// The fog drive: the plan sets how thick the fog is on each stretch,
// and a truck brakes in front of you every so often.
// It never ends on its own yet. Later scenes will decide when it's over.
export function createFogScene({ scene, car, fog }: SceneContext): GameScene {
  const encounter = new Encounter(scene, car);
  const coach = new Coach(car, encounter);
  const startZ = car.group.position.z;
  const plan = MOCK_PLAN; // swap for the real plan once the planner exists
  let segment = segmentAt(plan, 0);

  return {
    // Over once you have got past the truck on a retry (see src/story/drives.ts)
    get done() {
      return encounter.finished;
    },

    get view() {
      return encounter.view;
    },

    update(dt) {
      encounter.visibilityM = Math.min(segment.visibilityM, CONFIG.plan.maxVisibility);
      encounter.update(dt);
      const driven = startZ - car.group.position.z; // forward is -z
      segment = segmentAt(plan, driven);
      fog.setLowBeamVisibility(Math.min(segment.visibilityM, CONFIG.plan.maxVisibility));
      fog.setFogLampBoost(car.fogLamps ? CONFIG.fogLamps.visibilityBoost : 0);
      fog.setReplay(encounter.view !== null);
      coach.update(dt, Math.min(segment.visibilityM, CONFIG.plan.maxVisibility) + (car.fogLamps ? CONFIG.fogLamps.visibilityBoost : 0));
    },

    dispose() {
      encounter.dispose();
      coach.dispose();
    },

    status() {
      return `drive ${encounter.attempt} · km ${segment.km} · plan ${segment.visibilityM} m, safe ${segment.safeSpeedKmh} km/h`;
    },
  };
}
