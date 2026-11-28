import { join } from "node:path";

import { runDevApp } from "./dev-packages";
import { root } from "./packages";

const app = process.argv[2] ?? "web";

if (app !== "web" && app !== "worker") {
  throw new Error("Usage: bun scripts/dev.ts <web|worker>");
}

const command = app === "web" ? ["x", "vite"] : ["run", "dev"];
process.exitCode = await runDevApp(
  [process.execPath, ...command, ...process.argv.slice(3)],
  join(root, "apps", app),
);
