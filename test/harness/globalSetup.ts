import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";
import { waitForHttp } from "./waitFor.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEST_APP = path.resolve(HERE, "../../test-app");
const COMPOSE = path.join(TEST_APP, "docker-compose.yml");

const APP_HOST = "127.0.0.1";
const APP_PORT = 8799;

const ENV: NodeJS.ProcessEnv = {
  ...process.env,
  // Every other database, storage and CORS setting is in test-app/kirak.json.
  DB_PASSWORD: "kirak_test_pw",
  KIRAK_AUTH_JWT_SECRET_KEY: "test-secret-key-must-be-at-least-32-bytes!!",
  KIRAK_AUTH_VERIFICATION_KEY: "j9gWlg5yDPtMJ-XcbchpZna0PfKhpJVvzjctWpPEOhA=",
};

const useShell = process.platform === "win32";

function run(cmd: string, args: string[], cwd = TEST_APP): void {
  const r = spawnSync(cmd, args, { cwd, env: ENV, stdio: "inherit", shell: useShell });
  if (r.status !== 0) {
    throw new Error(`${cmd} ${args.join(" ")} exited ${r.status ?? "(signal " + r.signal + ")"}`);
  }
}

// On Windows `uvicorn` runs under a cmd.exe shell wrapper, so proc.kill() only
// reaps the wrapper and orphans the Python process (which keeps stdio handles
// open and hangs the run). `taskkill /t` kills the whole tree.
function killProcessTree(proc: ChildProcess): void {
  if (!proc.pid) {
    return;
  }
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(proc.pid), "/t", "/f"], { stdio: "ignore" });
    return;
  }
  try {
    proc.kill("SIGTERM");
  } catch {
    // already exited
  }
}

let uvicorn: ChildProcess | undefined;

export default async function setup(): Promise<() => Promise<void>> {
  // Wipe any migrations a previous local run generated so `kirak db makemigrations`
  // starts clean against the fresh (tmpfs) DB.
  fs.rmSync(path.join(TEST_APP, "migrations"), { recursive: true, force: true });
  fs.rmSync(path.join(TEST_APP, "models_snapshot.json"), { force: true });
  fs.rmSync(path.join(TEST_APP, "_storage"), { recursive: true, force: true });

  // 1. Database. `--wait` blocks until the healthcheck reports healthy, i.e.
  // the datadir init has finished and the server answers a real query over TCP.
  run("docker", [
    "compose",
    "-f",
    COMPOSE,
    "up",
    "-d",
    "--wait",
    "--wait-timeout",
    "180",
  ]);

  // 2. Schema (fresh DB every run)
  run("kirak", ["db", "makemigrations", "init"]);
  run("kirak", ["db", "migrate"]);

  // 3. App
  uvicorn = spawn(
    "uvicorn",
    ["main:app", "--host", APP_HOST, "--port", String(APP_PORT), "--log-level", "warning"],
    { cwd: TEST_APP, env: ENV, stdio: "inherit", shell: useShell },
  );
  await waitForHttp(`http://${APP_HOST}:${APP_PORT}/posts/fetch`, { timeoutMs: 90_000 });

  process.env.KIRAK_TEST_URL = `http://${APP_HOST}:${APP_PORT}`;

  return async function teardown(): Promise<void> {
    if (uvicorn) {
      killProcessTree(uvicorn);
      await new Promise((r) => setTimeout(r, 500));
    }
    run("docker", ["compose", "-f", COMPOSE, "down", "-v"]);
  };
}
