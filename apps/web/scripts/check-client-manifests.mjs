/**
 * Runs after `next build` and fails it when a page uses a client component
 * that its client manifest does not list.
 *
 * Such a build succeeds, deploys, and then answers "server-side exception" on
 * that page for everyone. It happened to /projects/[id] in December 2026 with
 * code that builds correctly elsewhere, so nothing but the output shows it.
 */
import fs from "node:fs";
import path from "node:path";

const app = path.resolve(process.argv[2] ?? ".next/server/app");
const SUFFIX = "_client-reference-manifest.js";
// Up to "#export", or to the backslash that ends a path quoted in a message.
const fromSrc = (p) => p.slice(p.lastIndexOf("/src/") + 1).split(/[#\\]/)[0];

let refs = 0;
const missing = [];
for (const file of fs.readdirSync(app, { recursive: true })) {
  if (!file.endsWith(SUFFIX)) continue;
  const page = path.join(app, file.replace(SUFFIX, ".js"));
  if (!fs.existsSync(page)) continue;

  const scope = {};
  new Function("globalThis", fs.readFileSync(path.join(app, file), "utf8"))(
    scope
  );
  const [manifest] = Object.values(scope.__RSC_MANIFEST);
  const listed = new Set(Object.keys(manifest.clientModules).map(fromSrc));

  const used = fs
    .readFileSync(page, "utf8")
    .matchAll(/registerClientReference\)?\([\s\S]{0,400}?"([^"]*\/src\/[^"]+)"/g);
  for (const component of new Set([...used].map((m) => fromSrc(m[1])))) {
    refs++;
    if (!listed.has(component)) {
      missing.push(`${file.replace(SUFFIX, "")}: ${component}`);
    }
  }
}

if (refs === 0) {
  console.error("Client manifest check found no client components to check.");
  process.exit(1);
}
if (missing.length > 0) {
  console.error(
    `These pages would crash, rebuild without the cache:\n${missing.join("\n")}`
  );
  process.exit(1);
}
console.log(`Client manifests complete (${refs} references).`);
