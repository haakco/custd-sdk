import { fileURLToPath } from "node:url";
import { build } from "vite";
import { expect, it } from "vitest";

it("bundles the browser entry without Node modules", async () => {
  const output = await build({
    root: fileURLToPath(new URL("../", import.meta.url)),
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      lib: { entry: "src/browser.ts", formats: ["es"] },
      rollupOptions: { external: /^node:/ },
    },
  });
  const chunks = (Array.isArray(output) ? output : [output]).flatMap((bundle) =>
    "output" in bundle ? bundle.output.filter((file) => file.type === "chunk") : [],
  );

  expect(chunks.length).toBeGreaterThan(0);
  expect(chunks.flatMap((chunk) => [...chunk.imports, ...chunk.dynamicImports])).toEqual([]);
});
