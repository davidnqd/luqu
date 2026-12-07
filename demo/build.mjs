// Bundles the demo into one file, demo/bundle.js, for the page and for the jsdom test. Plain esbuild,
// no config: the library and the demo are the whole program.

import esbuild from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

// The browser floor is set by RegExp.escape, which wildcard queries use: esbuild's target governs
// syntax only and adds no missing built-ins.
export const BROWSERS = ["chrome136", "edge136", "firefox134", "safari18.2"];

/** Builds the demo and returns its JavaScript; writes nothing. */
export async function buildDemo() {
  // liqe and moo are BSD-3-Clause and carry no license comment of their own, so the bundle ends
  // with the whole LICENSES file, which lists every bundled dependency.
  const licenses = await readFile(path.join(here, "..", "LICENSES"), "utf8");
  const result = await esbuild.build({
    entryPoints: [path.join(here, "main.js")],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: BROWSERS,
    minify: true,
    legalComments: "none",
    footer: { js: `/*!\n${licenses.replaceAll("*/", "* /")}\n*/` },
    write: false,
    metafile: true,
  });
  return { js: result.outputFiles[0].text, metafile: result.metafile };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { js } = await buildDemo();
  const out = path.join(here, "bundle.js");
  await writeFile(out, js);
  console.log(`demo bundle: ${out} (${js.length} bytes)`);
}
