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
  expect(chunks.flatMap((chunk) => chunk.moduleIds).filter((id) => id.includes("/tracing"))).toEqual([]);
  expect(chunks.flatMap((chunk) => [...chunk.imports, ...chunk.dynamicImports])).toEqual([]);
});

it("cannot put tracing in a browser, because its key is a server secret", async () => {
  const entry = fileURLToPath(new URL("./app.js", import.meta.url));
  const bundle = build({
    root: fileURLToPath(new URL("../", import.meta.url)),
    configFile: false,
    logLevel: "silent",
    plugins: [
      {
        name: "app",
        resolveId: (id) => (id === entry ? id : undefined),
        load: (id) =>
          id === entry
            ? 'import { createTracing } from "@haakco/custd-sdk/tracing"; createTracing({ serviceName: "app" });'
            : undefined,
      },
    ],
    build: { write: false, rollupOptions: { input: entry } },
  });

  await expect(bundle).rejects.toThrow(/createTracing.+is not exported/su);
});
