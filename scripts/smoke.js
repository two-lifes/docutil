import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import pkg from "../package.json" with { type: "json" };

const repo = fileURLToPath(new URL("../", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "doc-util-smoke-"));
const site = join(root, "docs-site");

function run(cmd, args, cwd, capture = false) {
  return execFileSync(cmd, args, {
    cwd,
    shell: process.platform === "win32",
    stdio: ["ignore", capture ? "pipe" : "inherit", "inherit"],
    encoding: "utf8",
    env: { ...process.env, ASTRO_TELEMETRY_DISABLED: "1" },
  });
}

try {
  const [pack] = JSON.parse(run("npm", ["pack", "--json", "--pack-destination", root], repo, true));
  for (const { path } of pack.files) {
    assert.match(path, /^(bin\/|src\/|templates\/|README\.md$|package\.json$|LICENSE$)/);
  }
  const manifest = JSON.stringify({
    name: "smoke-test", private: true, workspaces: ["*"], scripts: { test: "echo ok" },
  });
  writeFileSync(join(root, "package.json"), manifest);
  run("npm", ["install", "--offline", "--ignore-scripts", "--workspaces=false", "--no-audit",
    "--no-save", "--no-package-lock", "./" + pack.filename], root);

  assert.equal(run("npx", ["--no", "--", "doc-util", "--version"], root, true).trim(), pkg.version);
  const plan = JSON.parse(run("npx", [
    "--no", "--", pkg.name, "init", "--json", "--link-agents",
    "--type", "web,api,cli,library,hardware,mobile,monorepo",
  ], root, true));
  assert.equal(plan.types.length, 7);
  assert.equal(readFileSync(join(root, "package.json"), "utf8"), manifest);
  assert.ok(!existsSync(join(root, "package-lock.json")));
  for (const file of ["AGENTS.md", "docs-site/.gitignore", "docs-site/package-lock.json",
    "docs-site/node_modules/blume/package.json", "docs-site/PROMPT.md"]) {
    assert.ok(existsSync(join(root, file)), file);
  }
  run("npm", ["run", "verify"], site);
  run("npm", ["run", "build"], site);
  const output = (path) => readFileSync(join(site, "dist", path), "utf8");
  for (const file of ["llms.txt", "llms-full.txt", "api/docs/pages.json", "index.md", "font-licenses.txt",
    "guide.md", "index.html", "agent-readability.json", "blume-search.json"]) {
    assert.ok(output(file).length, file);
  }
  assert.match(output("llms.txt"), /\/hardware\/overview/);
  assert.match(output("index.html"), /lang="ru"/);
  assert.match(output("index.html"), /font-weight:100 900/);
  assert.doesNotMatch(output("index.html"), /fonts\.(?:gstatic|googleapis)\.com/);
  assert.match(output("index.html"), /Путеводитель с нуля/);
  assert.doesNotMatch(output("llms-full.txt"), /Задание для агента|Как вести документацию/);
  console.log(`Проверен архив ${pack.filename}, установка через npx и обе сборки Blume.`);
} finally {
  rmSync(root, { recursive: true, force: true });
}
