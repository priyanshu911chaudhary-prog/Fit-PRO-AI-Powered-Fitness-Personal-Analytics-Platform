import { spawn } from "node:child_process";

export function bootstrapCatalogs(env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["dist/bootstrap-catalogs.cjs"], {
      env,
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`Catalog bootstrap exited with ${signal ?? code}`));
    });
  });
}

if (process.argv[1]?.endsWith("catalog-start.mjs")) {
  await bootstrapCatalogs();
  await import("./server.js");
}
