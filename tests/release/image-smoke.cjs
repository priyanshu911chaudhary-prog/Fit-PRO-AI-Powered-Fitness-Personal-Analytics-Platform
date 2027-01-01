// Run inside the final image using node - (stdin), without secrets or network.
const assert = require("node:assert/strict");
const fs = require("node:fs");
assert.notEqual(process.getuid(), 0);
fs.accessSync("/tmp", fs.constants.W_OK | fs.constants.X_OK);
fs.accessSync("/etc/ssl/certs/ca-certificates.crt", fs.constants.R_OK);
assert.equal(process.versions.node.split(".")[0], "24");
for (const path of ["/usr/local/lib/node_modules/npm", "/usr/local/bin/npm", "/bin/sh"]) {
  assert.equal(fs.existsSync(path), false, path + " should be absent from the runtime");
}
for (const path of ["server.js", "render-start.mjs", "dist/worker.cjs", "dist/bootstrap-catalogs.cjs"]) {
  fs.accessSync(path, fs.constants.R_OK);
}
require("sharp")({ create: { width: 2, height: 2, channels: 3, background: "white" } })
  .webp().toBuffer().then(buffer => assert.ok(buffer.length > 0))
  .catch(error => { console.error(error); process.exitCode = 1; });
