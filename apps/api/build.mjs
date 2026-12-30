// Bundles the server, migrations, staging seed and the Cloud declaration tools, with every dependency, so the
// production image needs neither node_modules nor a TypeScript loader.
// `dist/db/migrate-cli.js` finds the migrations at `../../drizzle`, as the source does.
import { build } from "esbuild";

await build({
  entryPoints: [
    "src/server.ts",
    "src/db/migrate-cli.ts",
    "src/db/seed-cli.ts",
    "src/verifactu/declare-cli.ts",
    "src/verifactu/renew-cli.ts",
  ],
  outdir: process.argv[2] ?? "dist",
  outbase: "src",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: true,
  logLevel: "warning",
  // Some dependencies are CommonJS and use __dirname (libheif's WebAssembly loader) or call require().
  define: { __dirname: "import.meta.dirname", __filename: "import.meta.filename" },
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
});
