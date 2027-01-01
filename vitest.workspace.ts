import { defineWorkspace } from "vitest/config";

// The integration project only collects tests when KIRAK_INTEGRATION=1; otherwise
// its include pattern matches nothing so `npm run test:integration` is a fast no-op.
const runIntegration = process.env.KIRAK_INTEGRATION === "1";

export default defineWorkspace([
  {
    test: {
      name: "unit",
      include: ["packages/*/test/**/*.test.{ts,tsx}"],
      exclude: ["**/*.integration.test.ts", "**/node_modules/**", "**/dist/**"],
    },
  },
  {
    test: {
      name: "integration",
      include: runIntegration ? ["test/integration/**/*.integration.test.{ts,tsx}"] : ["__disabled__/**"],
      globalSetup: runIntegration ? ["./test/harness/globalSetup.ts"] : [],
      testTimeout: 30_000,
      hookTimeout: 180_000,
      // The .test.ts integration files run in Node (no CORS enforcement - only browsers
      // apply the Same-Origin Policy). The .tsx ones opt into happy-dom (a simulated
      // browser) to render real hooks, which DOES enforce it - so happy-dom's page
      // origin has to be one test-app/kirak.json's cors.origins actually allows, or every
      // request 400s as cross-origin before it ever reaches Kirak.
      environmentOptions: {
        happyDOM: { url: "http://127.0.0.1:5173" },
      },
    },
  },
]);
