// Run with node --env-file=.env.local scripts/check-client-secrets.mjs after next build.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const names = ["GEMINI_API_KEY", "SUPABASE_SERVICE_ROLE_KEY"];
const values = names.map((name) => {
  const value = process.env[name];
  if (!value) throw Error("Cannot verify an unset variable: " + name);
  return value;
});
let scanned = 0;
function scan(dir, staticAssets) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      scan(path, staticAssets);
      continue;
    }
    if (!staticAssets && !/\.(?:html|rsc|body)$/.test(path)) continue;
    const bytes = readFileSync(path);
    if ([...names, ...values].some((value) => bytes.includes(value)))
      throw Error("Possible server secret in " + path);
    scanned++;
  }
}
scan(".next/static", true);
scan(".next/server/app", false);
if (!scanned) throw Error("No client assets found");
console.log(
  "Checked both server keys across " +
    scanned +
    " client assets and prerendered responses.",
);
