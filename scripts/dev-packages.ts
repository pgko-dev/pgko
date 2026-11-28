import { Database, SQLiteError } from "bun:sqlite";
import { existsSync } from "node:fs";
import { mkdir, realpath } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import { dependencyGroups, packageNames, root } from "./packages";

const buildPackages = packageNames.filter((name) => name !== "tsconfig");
const buildPackageNames = new Map<string, string>(
  buildPackages.map((name) => [`@pgko.dev/${name}`, name]),
);

function projectPath(name: string) {
  return join(root, "packages", name, ".cache", "dev.json");
}

async function buildProjects() {
  return Promise.all(
    buildPackages.map(async (name) => {
      const directory = join(root, "packages", name);
      const manifest = (await Bun.file(join(directory, "package.json")).json()) as Partial<
        Record<(typeof dependencyGroups)[number], Record<string, string>>
      >;
      const dependencies = new Set(
        dependencyGroups.flatMap((group) => Object.keys(manifest[group] ?? {})),
      );
      const references = [];
      for (const dependency of dependencies) {
        const project = buildPackageNames.get(dependency);
        if (project) {
          references.push({ path: projectPath(project) });
        }
      }

      const path = projectPath(name);
      const project = Bun.file(path);
      const config = JSON.stringify({
        extends: join(directory, "tsconfig.build.json"),
        compilerOptions: { composite: true, tsBuildInfoFile: "./dev.tsbuildinfo" },
        references,
      });
      if (!(await project.exists()) || (await project.text()) !== config) {
        await mkdir(dirname(path), { recursive: true });
        await Bun.write(project, config);
      }
      return path;
    }),
  );
}

function tryLock(database: Database) {
  try {
    database.run("BEGIN IMMEDIATE");
    return true;
  } catch (error) {
    if (error instanceof SQLiteError && error.code === "SQLITE_BUSY") {
      return false;
    }
    throw error;
  }
}

const state = join(root, ".cache", "dev");
const startupPath = join(state, "startup.sqlite");
const ownerPath = join(state, "watch.sqlite");

function packagesStartupError() {
  if (!existsSync(startupPath) || !existsSync(ownerPath)) {
    return "Start bun run dev:pkgs first and keep it running.";
  }

  using startup = new Database(startupPath, { create: false });
  // Give other application launch checks time to release the startup lock.
  startup.run("PRAGMA busy_timeout = 250");
  if (!tryLock(startup)) {
    return "Shared packages are still starting. Wait for dev:pkgs to report that they are ready.";
  }

  using owner = new Database(ownerPath, { create: false });
  if (tryLock(owner)) {
    return "Start bun run dev:pkgs first and keep it running.";
  }
}

function spawn(args: string[], cwd: string, signal: AbortSignal) {
  return Bun.spawn(args, {
    cwd,
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
    signal,
  });
}

async function withDevSignals(run: (signal: AbortSignal) => Promise<number>) {
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  try {
    const exitCode = await run(controller.signal);
    return controller.signal.aborted ? 0 : exitCode;
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
}

export async function runDevApp(command: string[], cwd: string, unexpectedExitCode = 0) {
  const error = packagesStartupError();
  if (error) {
    console.error(error);
    return 1;
  }

  return withDevSignals(async (signal) => {
    const exitCode = await spawn(command, cwd, signal).exited;
    return exitCode || unexpectedExitCode;
  });
}

async function watchDevPackages(signal: AbortSignal) {
  await mkdir(state, { recursive: true });

  // The startup lock covers the first build. The owner lock remains held while tsc watches.
  using startup = new Database(startupPath);
  using owner = new Database(ownerPath);
  if (!tryLock(startup) || !tryLock(owner)) {
    console.error("dev:pkgs is already running or starting in this checkout.");
    return 1;
  }

  const resolvePackage = createRequire(join(root, "packages", "config", "package.json")).resolve;
  const typescript = await realpath(resolvePackage("typescript/package.json"));
  const platformPackage = `@typescript/typescript-${process.platform}-${process.arch}`;
  const manifest = createRequire(typescript).resolve(`${platformPackage}/package.json`);
  const executable = join(
    dirname(manifest),
    "lib",
    process.platform === "win32" ? "tsc.exe" : "tsc",
  );
  const projects = await buildProjects();
  const build = [executable, "--build", "--builders", "1", "--stopBuildOnErrors", ...projects];

  if (signal.aborted) {
    return 0;
  }
  const exitCode = await spawn([...build, "--force"], root, signal).exited;
  if (exitCode !== 0 || signal.aborted) {
    return exitCode;
  }

  // Keep tsc as a direct child so it stops writing before releasing the owner lock.
  const watcher = spawn([...build, "--watch", "--preserveWatchOutput"], root, signal);
  startup.run("ROLLBACK");
  console.log("Shared packages are ready. Keep dev:pkgs running while developing.");
  return (await watcher.exited) || 1;
}

if (import.meta.main) {
  process.exitCode = await withDevSignals(watchDevPackages);
}
