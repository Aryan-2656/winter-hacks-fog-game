import { defineConfig } from "vitest/config";

// Two pages: the game (index.html) and the planner (plan.html).
export default defineConfig({
  build: {
    rollupOptions: {
      input: { main: "index.html", plan: "plan.html" },
    },
  },
  test: {
    // backend/ has its own tests on Node's runner: run them with `cd backend && npm test`
    exclude: ["backend/**", "node_modules/**", "dist/**", ".claude/**"],
  },
});
