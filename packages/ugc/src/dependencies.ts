import type { UgcHeader } from "./types.js";

export type UgcDependency = {
  role: "bgm" | "jacket" | "background" | "fieldImage" | "metaBackground" | "wall";
  reference: string;
  wallWidth?: "normal" | "wide";
  wallId?: number;
};

// PenguinTools 4.0.1 only treats escaped newlines as separators when followed
// by another #meta outside quotes. Backslashes inside paths are literal.
function commentLines(comments: string[]) {
  let quoted = false;
  return comments
    .join("\n")
    .replace(/"|\\(?:r\\n|r|n)(?=\s*#meta)/g, (match) => {
      if (match === '"') quoted = !quoted;
      else if (!quoted) return "\n";
      return match;
    })
    .split(/[\r\n]/);
}

function parseWall(reference: string, args: string[]): UgcDependency | undefined {
  if (!reference.trim()) return;
  const width = args[0]?.toLowerCase();
  const wallWidth = width === "normal" || width === "wide" ? width : "wide";
  if (width === "normal" || width === "wide") args.shift();
  if (args.length > 1) return;
  const wall: UgcDependency = { role: "wall", reference, wallWidth };
  if (args.length) {
    const value = args[0].trim();
    if (!/^[+-]?\d+$/.test(value) || Number(value) < 0 || Number(value) > 2147483647) return;
    wall.wallId = Number(value);
  }
  return wall;
}

/** Effective declarations per source. A player can prefer metaBackground while
 * retaining the standard BGIMG for other engines. This never rewrites the UGC. */
export function ugcDependencies(header: UgcHeader): UgcDependency[] {
  const dependencies: UgcDependency[] = [];
  for (const [role, reference] of [
    ["bgm", header.bgm],
    ["jacket", header.jacket],
    ["background", header.bgImg],
    ["fieldImage", header.fldImg],
  ] as const) {
    if (reference?.trim()) dependencies.push({ role, reference });
  }
  let background: string | undefined;
  let wall: UgcDependency | undefined;
  for (const line of commentLines(header.comments ?? [])) {
    const text = line.trim();
    if (!text.startsWith("#")) continue;
    const [tag, name, reference, ...args] = (text.slice(1).match(/[^\s"]+|"[^"]*"/g) ?? []).map(
      (token) => (token.startsWith('"') ? token.slice(1, -1) : token),
    );
    if (tag !== "meta" || reference === undefined) continue;
    if (name === "bg" && args.length === 0) background = reference;
    if (name === "wall") wall = parseWall(reference, args) ?? wall;
  }
  if (background?.trim()) dependencies.push({ role: "metaBackground", reference: background });
  if (wall) dependencies.push(wall);
  return dependencies;
}
