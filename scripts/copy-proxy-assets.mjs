// Copies the Scramjet/controller/utils/Bare browser runtime out of node_modules
// into public/, because static hosts (Vercel) have no express.static at runtime.
// Run: npm run prepare:proxy

import { cp, mkdir, rm, access, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const PUBLIC = path.join(ROOT, "public");
const require = createRequire(import.meta.url);

const packageDir = (specifier) => path.dirname(require.resolve(specifier));

const jobs = [
  [scramjetPath, "scram"],
  [packageDir("@mercuryworkshop/scramjet-controller"), "controller"],
  [path.dirname(require.resolve("@mercuryworkshop/scramjet-utils")), "utils"],
  [packageDir("@mercuryworkshop/bare-transport"), "baremod"],
];

const keep = (file) => !file.endsWith(".map") && !file.endsWith(".d.ts");

export async function copyProxyAssets({ force = true } = {}) {
  await mkdir(PUBLIC, { recursive: true });
  for (const [source, name] of jobs) {
    const dest = path.join(PUBLIC, name);
    if (!force) {
      try {
        await access(path.join(dest, path.basename(source)));
        continue;
      } catch {
        // missing, copy it below
      }
    }
    await rm(dest, { recursive: true, force: true });
    await cp(source, dest, { recursive: true, filter: keep });
  }

  // Bare's client sends `credentials: "omit"`, which fails behind auth-gated
  // preview tunnels (they reject cookie-less requests). Same-origin credentials
  // only ever attach our own domain's cookies, so this is safe on Vercel too.
  const bareIndex = path.join(PUBLIC, "baremod", "index.mjs");
  const source = await readFile(bareIndex, "utf8");
  if (source.includes('credentials: "omit"')) {
    await writeFile(bareIndex, source.replaceAll('credentials: "omit"', 'credentials: "same-origin"'));
  }
}

export async function ensureProxyAssets() {
  try {
    await access(path.join(PUBLIC, "scram", "scramjet.js"));
    await access(path.join(PUBLIC, "controller", "controller.sw.js"));
    await access(path.join(PUBLIC, "baremod", "index.mjs"));
    return false;
  } catch {
    await copyProxyAssets();
    return true;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await copyProxyAssets();
  console.log("Scramjet + Bare browser assets copied into public/");
}
