import { run } from "./run.js";

process.exitCode = await run(process.argv.slice(2), {
  cwd: process.cwd(),
  env: process.env,
  fetch,
  print: (line) => process.stdout.write(`${line}\n`),
});
