import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CliError } from "./error.js";

const ENV_FILE = ".env.local";
const ENV_FILES = [ENV_FILE, ".env", ".env.development", ".env.development.local"];
const CLIENT_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs"];
const SCRIPT = "kirak:types";
const SECTION_START = "<!-- kirak:start -->";
const SECTION_END = "<!-- kirak:end -->";
const ASYNC_STORAGE = "@react-native-async-storage/async-storage";

interface Framework {
  dependency: string;
  envName: string;
  /** The variable as the client file reads it. */
  envValue: string;
}

// The first match counts: an Expo app can have another one's packages for its web build.
const FRAMEWORKS: Framework[] = [
  { dependency: "expo", envName: "EXPO_PUBLIC_KIRAK_URL", envValue: "process.env.EXPO_PUBLIC_KIRAK_URL" },
  { dependency: "next", envName: "NEXT_PUBLIC_KIRAK_URL", envValue: "process.env.NEXT_PUBLIC_KIRAK_URL" },
  { dependency: "vite", envName: "VITE_KIRAK_URL", envValue: "import.meta.env.VITE_KIRAK_URL" },
];

interface PackageJson {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

export interface Frontend {
  root: string;
  framework: Framework;
  packageText: string;
  packageJson: PackageJson;
  typescript: boolean;
  /** "src/" or "": where the app's own code is. */
  source: string;
}

function read(path: string): string {
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

function endOfLine(text: string): string {
  return text.includes("\r\n") ? "\r\n" : "\n";
}

export function readFrontend(root: string): Frontend {
  const packageText = read(join(root, "package.json"));
  if (!packageText) {
    throw new CliError("There is no package.json here. Run this in your frontend's folder.");
  }
  let packageJson: PackageJson;
  try {
    packageJson = JSON.parse(packageText.replace(/^\uFEFF/, ""));
  } catch {
    throw new CliError("package.json is not valid JSON.");
  }
  const installed = { ...packageJson.dependencies, ...packageJson.devDependencies };
  const framework = FRAMEWORKS.find(({ dependency }) => dependency in installed);
  if (!framework) {
    throw new CliError(
      "This is not a Vite, Next.js or Expo app. Write the types with: kirak types <folder or URL> --out <file>",
    );
  }
  return {
    root,
    framework,
    packageText,
    packageJson,
    typescript: existsSync(join(root, "tsconfig.json")),
    source: existsSync(join(root, "src")) ? "src/" : "",
  };
}

const quoted = (value: string) => (/^[\w./:@-]+$/.test(value) ? value : `"${value}"`);

export function typesCommand(backend: string, out: string): string {
  return `kirak types ${quoted(backend)} --out ${quoted(out)}`;
}

/** The backend and file an earlier setup saved in the script, if it was not rewritten since. */
export function savedTypes({ packageJson }: Frontend): { backend: string; out: string } | null {
  const match = /^kirak types ("[^"]+"|\S+) --out ("[^"]+"|\S+)$/.exec(packageJson.scripts?.[SCRIPT] ?? "");
  return match && { backend: match[1]!.replaceAll('"', ""), out: match[2]!.replaceAll('"', "") };
}

function write(root: string, name: string, text: string): string {
  const path = join(root, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return `wrote   ${name}`;
}

export function clientName({ root, source, typescript }: Frontend): string {
  const base = `${source}lib/kirak`;
  const existing = CLIENT_EXTENSIONS.find((extension) => existsSync(join(root, base + extension)));
  return base + (existing ?? (typescript ? ".ts" : ".js"));
}

/** The shared client. One that is there is the developer's: it is never changed. */
export function addClient(frontend: Frontend, crudPrefix: string): string {
  const name = clientName(frontend);
  if (existsSync(join(frontend.root, name))) {
    return `kept    ${name}`;
  }
  const { framework, typescript } = frontend;
  const lines = ['import { createClient } from "kirak";'];
  const options = crudPrefix ? [`prefix: ${JSON.stringify(crudPrefix)}`] : [];
  if (framework.dependency === "expo") {
    lines.push(`import AsyncStorage from "${ASYNC_STORAGE}";`);
    options.push("auth: { storage: AsyncStorage }");
  }
  lines.push("");
  if (framework.dependency === "next") {
    lines.push("// For client components. In server code, create a client per request, so users never share a session.");
  }
  // process.env values can be undefined to TypeScript; import.meta.env is loose
  const url = framework.envValue + (typescript && framework.envValue.startsWith("process") ? "!" : "");
  lines.push(`export const kirak = createClient(${url}${options.length ? `, { ${options.join(", ")} }` : ""});`, "");
  return write(frontend.root, name, lines.join("\n"));
}

export function addEnv({ root, framework: { envName } }: Frontend, url: string): string {
  const isSet = new RegExp(`^\\s*(export\\s+)?${envName}\\s*=`, "m");
  const holder = ENV_FILES.find((name) => isSet.test(read(join(root, name))));
  if (holder) {
    return `kept    ${envName} in ${holder}`;
  }
  const text = read(join(root, ENV_FILE));
  const eol = endOfLine(text);
  const gap = text && !text.endsWith("\n") ? eol : "";
  return `${write(root, ENV_FILE, `${text}${gap}${envName}=${url}${eol}`)} (${envName})`;
}

export function addScript(frontend: Frontend, command: string): string {
  const { packageText, packageJson, root } = frontend;
  const current = packageJson.scripts?.[SCRIPT];
  if (current === command || (current !== undefined && !savedTypes(frontend))) {
    return `kept    the ${SCRIPT} script`;
  }
  const indent = /^([ \t]+)"/m.exec(packageText)?.[1] ?? "  ";
  const eol = endOfLine(packageText);
  const changed = { ...packageJson, scripts: { ...packageJson.scripts, [SCRIPT]: command } };
  const body = JSON.stringify(changed, null, indent).replaceAll("\n", eol) + (packageText.endsWith("\n") ? eol : "");
  return `${write(root, "package.json", (packageText.startsWith("\uFEFF") ? "\uFEFF" : "") + body)} (${SCRIPT} script)`;
}

/** A section for coding agents. One that is there may have been edited: it is never changed. */
export function addAgentNotes(frontend: Frontend, out: string): string {
  const name = "AGENTS.md";
  const text = read(join(frontend.root, name));
  if (text.includes(SECTION_START)) {
    return `kept    ${name}`;
  }
  const eol = endOfLine(text);
  const section = [
    SECTION_START,
    "## Kirak backend",
    "",
    `- Call the API with \`kirak\` from \`${clientName(frontend)}\`: \`await kirak.api("posts.fetch", { ... })\`. The name is the URL path with \`.\` for \`/\`. It answers \`{ data, error }\` and does not throw when a request fails.`,
    `- \`${out}\` has the type of every operation and model. Do not edit it. After a change to the backend, run \`npm run ${SCRIPT}\`.`,
    '- Outside a model\'s own operations, a GET has to say so: `kirak.api("auth.me", undefined, { method: "GET" })`.',
    `- The API's URL is in \`${frontend.framework.envName}\`. Never put an API key (\`kirak_...\`) in frontend code or its env files.`,
    SECTION_END,
    "",
  ].join(eol);
  const gap = !text ? "" : text.endsWith("\n") ? eol : eol + eol;
  return write(frontend.root, name, text + gap + section);
}

/** The packages the app still needs, as the command that installs them. */
export function installCommand({ root, framework, packageJson }: Frontend): string | null {
  const wanted = ["kirak", ...("react" in (packageJson.dependencies ?? {}) ? ["kirak-react"] : [])];
  if (framework.dependency === "expo") {
    wanted.push(ASYNC_STORAGE);
  }
  const missing = wanted.filter((name) => !(name in { ...packageJson.dependencies, ...packageJson.devDependencies }));
  if (missing.length === 0) {
    return null;
  }
  // expo install picks the versions that fit the app's SDK
  const managers: [string, string][] = [
    ["pnpm-lock.yaml", "pnpm add"],
    ["yarn.lock", "yarn add"],
    ["bun.lock", "bun add"],
    ["bun.lockb", "bun add"],
  ];
  const manager = managers.find(([lock]) => existsSync(join(root, lock)))?.[1] ?? "npm install";
  return `${framework.dependency === "expo" ? "npx expo install" : manager} ${missing.join(" ")}`;
}
