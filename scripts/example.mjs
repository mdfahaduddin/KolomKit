// Installs the packed package into the Next.js example, so the example uses exactly what npm users get.
import { execSync } from "node:child_process";
import { renameSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const example = `${root}examples/next`;
const run = (command, cwd) => execSync(command, { cwd, stdio: "inherit" });

run("npm run build", root);
run("npm pack --pack-destination examples/next", root);
renameSync(`${example}/kolomkit-${process.env.npm_package_version}.tgz`, `${example}/kolomkit.tgz`);
rmSync(`${example}/package-lock.json`, { force: true });
rmSync(`${example}/node_modules/kolomkit`, { recursive: true, force: true });
run("npm install --no-package-lock --no-audit --no-fund --fetch-retries 5", example);
run("npm run build", example);
