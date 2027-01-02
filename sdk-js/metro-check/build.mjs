// Bundles entry.js with Metro for both phone platforms and fails if the SDK pulls in a Node module.
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const Metro = require("metro");
const { getDefaultConfig, mergeConfig } = require("@react-native/metro-config");

const here = path.dirname(fileURLToPath(import.meta.url));
const sdk = path.dirname(here);
const out = await mkdtemp(path.join(tmpdir(), "custd-metro-"));
const config = mergeConfig(getDefaultConfig(here), {
  watchFolders: [sdk],
  resolver: {
    extraNodeModules: { "@haakco/custd-sdk": sdk },
    nodeModulesPaths: [path.join(here, "node_modules")],
  },
  // The check is of the SDK's imports, so React Native's own start-up modules are left out.
  serializer: { getModulesRunBeforeMainModule: () => [] },
  reporter: { update() {} },
});

try {
  for (const platform of ["ios", "android"]) {
    const bundle = path.join(out, `${platform}.js`);
    await Metro.runBuild(config, {
      entry: "entry.js",
      platform,
      dev: false,
      minify: false,
      out: bundle,
    });
    const text = await readFile(bundle, "utf8");
    for (const name of ["AppSignIn", "AppEventTracker", "AppPushChannel", "MobileErrorCaptureClient"]) {
      if (!text.includes(name)) throw new Error(`${platform}: the bundle has no ${name}`);
    }
    console.log(`${platform}: bundled ${Math.round(text.length / 1024)} KiB`);
  }
} finally {
  await rm(out, { recursive: true, force: true });
}
