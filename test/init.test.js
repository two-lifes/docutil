import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { inspectProject } from "../src/project.js";
import { profiles } from "../src/profiles.js";
import { scaffold } from "../src/scaffold.js";
import pkg from "../package.json" with { type: "json" };

const cli = fileURLToPath(new URL("../bin/doc-util.js", import.meta.url));

function temp(t) {
  const root = mkdtempSync(join(tmpdir(), "doc-util тест "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function run(root, ...args) {
  const child = spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: "utf8" });
  if (child.error) throw child.error;
  return child;
}

function init(root, ...args) {
  const result = run(root, "init", "--no-install", "--json", ...args);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  return JSON.parse(result.stdout);
}

const read = (dir, path) => readFileSync(join(dir, path), "utf8");

test("help, version and invalid commands do not write files", (t) => {
  const root = temp(t);
  assert.match(run(root, "--help").stdout, /--link-agents/);
  assert.equal(run(root, "-v").stdout.trim(), pkg.version);
  for (const args of [["other"], ["init", "--wrong"], ["init", "--type", "api,foo"], ["init", "--title", "a\nb"]]) {
    assert.equal(run(root, ...args).status, 1);
  }
  assert.deepEqual(readdirSync(root), []);
});

test("dry run detects a composite project without changing files", (t) => {
  const root = temp(t);
  mkdirSync(join(root, "hardware"));
  mkdirSync(join(root, "firmware"));
  writeFileSync(join(root, "package.json"), JSON.stringify({
    name: "@team/board", dependencies: { next: "1", fastify: "1" },
  }));
  const before = readdirSync(root);
  const plan = init(root, "--dry-run", "--link-agents");
  assert.deepEqual(plan.types, ["hardware", "web", "api"]);
  assert.equal(plan.title, "board");
  assert.equal(plan.dryRun, true);
  assert.ok(plan.files.includes("docs/hardware/overview.mdx"));
  assert.deepEqual(readdirSync(root), before);
});

test("empty non-Node projects get Russian pages, a private package and an agent task", (t) => {
  const root = temp(t);
  const { target, types } = init(root, "--title", "Маяк", "--description", "Справочник по работе с маяком.");
  assert.deepEqual(types, ["generic"]);
  assert.deepEqual(readdirSync(root), ["docs-site"]);
  const manifest = JSON.parse(read(target, "package.json"));
  const lock = JSON.parse(read(target, "package-lock.json"));
  assert.equal(lock.name, manifest.name);
  assert.equal(lock.packages[""].name, manifest.name);
  assert.deepEqual(lock.packages[""].dependencies, manifest.dependencies);
  assert.equal(manifest.private, true);
  assert.ok(manifest.dependencies.blume);
  assert.match(manifest.scripts.verify, /build --isolated/);
  assert.match(read(target, "docs/index.mdx"), /О проекте Маяк/);
  assert.match(read(target, "docs/guide.mdx"), /<Steps>/);
  assert.match(read(target, "PROMPT.md"), /docs-site\/AGENTS.md/);
  assert.match(read(target, "AGENTS.md"), /npm run verify/);
  assert.ok(existsSync(join(target, "public/assets")));
  assert.ok(!existsSync(join(target, "node_modules")));
  assert.ok(!existsSync(join(target, "docs/reference/commands.mdx")));
});

test("profile override, custom directory and opt-in AGENTS.md link preserve user files", (t) => {
  const root = temp(t);
  const original = "# Existing\r\n\r\nRules\r\n";
  writeFileSync(join(root, "AGENTS.md"), original);
  writeFileSync(join(root, "README.md"), "# Tests");
  const { target, types } = init(root, "--dir", "manual", "--type", "api,cli,api", "--link-agents");
  assert.deepEqual(types, ["api", "cli"]);
  assert.equal(read(root, "README.md"), "# Tests");
  const instructions = read(root, "AGENTS.md");
  assert.ok(instructions.startsWith(original));
  assert.match(instructions, /manual\/AGENTS.md/);
  assert.match(read(target, "PROMPT.md"), /--prefix manual/);
  writeFileSync(join(target, "docs/index.mdx"), "edited");
  const again = run(root, "init", "--dir", "manual", "--link-agents");
  assert.equal(again.status, 1);
  assert.match(again.stderr, /занят/);
  assert.equal(read(target, "docs/index.mdx"), "edited");
  assert.equal(read(root, "AGENTS.md"), instructions);
});

test("preserves unrelated docs and never embeds raw script bodies, .env or README", (t) => {
  const root = temp(t);
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs/index.md"), "untouched");
  writeFileSync(join(root, "README.md"), "DO_NOT_PUBLISH");
  writeFileSync(join(root, ".env"), "DO_NOT_PUBLISH");
  const manifest = JSON.stringify({
    name: "kit", packageManager: "pnpm@9", exports: "./index.js",
    scripts: { dev: "DO_NOT_PUBLISH", test: "DO_NOT_PUBLISH", "DO_NOT_PUBLISH": "x" },
  });
  writeFileSync(join(root, "package.json"), manifest);
  const { target, types, files } = init(root);
  assert.deepEqual(types, ["library"]);
  assert.equal(read(root, "docs/index.md"), "untouched");
  assert.equal(read(root, "package.json"), manifest);
  assert.match(read(target, "docs/reference/commands.mdx"), /pnpm run dev/);
  for (const file of files.filter((p) => !p.endsWith("/"))) {
    assert.doesNotMatch(read(target, file), /DO_NOT_PUBLISH/);
  }
});

test("handles malformed manifests and serializes quotes as data", (t) => {
  const root = temp(t);
  writeFileSync(join(root, "package.json"), "{bad");
  const title = 'Пример "кавычки" {a: 1}';
  const { target, warnings } = init(root, "--title", title);
  assert.equal(warnings.length, 1);
  assert.ok(read(target, "blume.config.ts").includes(`title: ${JSON.stringify(title)},`));
  assert.ok(read(target, "docs/index.mdx").includes(JSON.stringify("О проекте " + title)));
});

test("rejects escaping paths and symlinks before writing", (t) => {
  const root = temp(t);
  for (const dir of ["..", ".", "../other", "/tmp", "a/b", "a\\\\b", "node_modules", ".git", "docs;echo"]) {
    assert.equal(run(root, "init", "--no-install", "--dir", dir).status, 1, dir);
  }
  assert.deepEqual(readdirSync(root), []);
  if (process.platform === "win32") return;
  const other = temp(t);
  symlinkSync(other, join(root, "docs-site"));
  symlinkSync(join(other, "file"), join(root, "AGENTS.md"));
  assert.equal(run(root, "init", "--no-install").status, 1);
  assert.equal(run(root, "init", "--no-install", "--dir", "manual", "--link-agents").status, 1);
  assert.ok(!existsSync(join(root, "manual")));
  assert.deepEqual(readdirSync(other), []);
});

test("each profile has complete navigation and resolvable local links", (t) => {
  const root = temp(t);
  for (const type of Object.keys(profiles)) {
    const files = scaffold(inspectProject(root, { type, dir: "docs-site" }), "docs-site");
    const pages = Object.keys(files).filter((file) => file.endsWith(".mdx"));
    assert.ok(pages.includes(`docs/${type}/overview.mdx`));
    for (const page of pages) {
      const route = page === "docs/index.mdx" ? "/" : page.slice(4, -4);
      assert.ok(files["blume.config.ts"].includes(JSON.stringify(route)), page);
      for (const [, target] of files[page].matchAll(/(?:href="|\]\()(\/[\w/-]*)/g)) {
        assert.ok(files[`docs${target}.mdx`] || target === "/", `${page} -> ${target}`);
      }
    }
  }
});
