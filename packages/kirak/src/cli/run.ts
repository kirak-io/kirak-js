import { resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  allowsOrigins,
  type Backend,
  backendUrl,
  type CliContext,
  crudPrefix,
  findBackend,
  parseBackend,
  readTypes,
  writeTypes,
} from "./backend.js";
import { CliError } from "./error.js";
import {
  addAgentNotes,
  addClient,
  addEnv,
  addScript,
  installCommand,
  readFrontend,
  savedTypes,
  typesCommand,
} from "./frontend.js";

const FAILED = 1;
const USAGE = 2;

const HELP = `kirak - connect a frontend to a Kirak backend

  kirak setup [backend] [--out FILE]   Set up a Vite, Next.js or Expo app: types, client, env variable, script
  kirak types <backend> --out FILE     Write the types again, after the backend changed

backend is the folder of a Kirak project or the URL of a running app. setup finds a project next to
the frontend by itself. For an app that hides its API, set KIRAK_API_KEY.`;

class UsageError extends CliError {}

async function types(backendName: string | undefined, out: string | undefined, context: CliContext): Promise<void> {
  if (!backendName || !out) {
    throw new UsageError("Usage: kirak types <folder or URL> --out FILE");
  }
  const text = await readTypes(parseBackend(backendName, context.cwd), context);
  context.print(writeTypes(resolve(context.cwd, out), text) ? `wrote   ${out}` : `current ${out}`);
}

function nextSteps(backend: Backend, install: string | null, out: string): string[] {
  const steps = install ? [`Install the packages: ${install}`] : [];
  if (backend.kind === "project") {
    steps.push(`Start the backend: kirak run (in ${backend.name})`);
    if (!allowsOrigins(backend.root)) {
      steps.push('Let the frontend call it: add its address to "cors": { "origins": [...] } in the backend\'s kirak.json');
    }
  }
  return [...steps, `When the backend changes: npm run kirak:types (updates ${out})`];
}

async function setup(backendName: string | undefined, outName: string | undefined, context: CliContext): Promise<void> {
  const { cwd, print } = context;
  const frontend = readFrontend(cwd);
  const saved = savedTypes(frontend);
  const name = backendName ?? saved?.backend;
  const backend = name ? parseBackend(name, cwd) : findBackend(cwd);
  const out = (outName ?? saved?.out ?? `${frontend.source}kirak.gen.d.ts`).replaceAll("\\", "/");

  // Everything that can fail comes before the first file
  const text = await readTypes(backend, context);
  const prefix = await crudPrefix(backend, context);
  print(`Backend: ${backend.name}`);
  print(writeTypes(resolve(cwd, out), text) ? `wrote   ${out}` : `current ${out}`);
  print(addClient(frontend, prefix));
  print(addEnv(frontend, backendUrl(backend)));
  print(addScript(frontend, typesCommand(backend.name, out)));
  print(addAgentNotes(frontend, out));
  print("\nNext:");
  nextSteps(backend, installCommand(frontend), out).forEach((step, index) => print(`  ${index + 1}. ${step}`));
}

/** Run the command; the exit code. */
export async function run(argv: string[], context: CliContext): Promise<number> {
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: { out: { type: "string" }, help: { type: "boolean", short: "h" } },
    });
    const [command, backend, ...rest] = positionals;
    if (values.help || !command) {
      context.print(HELP);
      return 0;
    }
    if (rest.length > 0) {
      throw new UsageError(`Unexpected argument: ${rest[0]}`);
    }
    if (command === "setup") {
      await setup(backend, values.out, context);
    } else if (command === "types") {
      await types(backend, values.out, context);
    } else {
      throw new UsageError(
        `Unknown command '${command}'. This is the kirak npm package, with setup and types; ` +
          "commands such as `kirak run` come with the Python package (pip install kirak).",
      );
    }
    return 0;
  } catch (error) {
    const badOption = error instanceof TypeError && (error as { code?: string }).code?.startsWith("ERR_PARSE_ARGS");
    if (!(error instanceof CliError) && !badOption) {
      throw error;
    }
    context.print(`error   ${(error as Error).message}`);
    return badOption || error instanceof UsageError ? USAGE : FAILED;
  }
}
