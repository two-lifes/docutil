import { spawnSync } from "node:child_process";
import {
  appendFileSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { inspectProject } from "./project.js";
import { scaffold } from "./scaffold.js";

function agentLink(root, dir) {
  const file = join(root, "AGENTS.md");
  const existing = lstatSync(file, { throwIfNoEntry: false });
  if (existing && (!existing.isFile() || existing.nlink > 1)) {
    throw new Error("Для --link-agents корневой AGENTS.md должен быть обычным файлом без ссылок.");
  }
  const text = existing ? readFileSync(file, "utf8") : "";
  const marker = `<!-- doc-util:${dir} -->`;
  if (text.includes(marker)) return null;
  const block = `${marker}
## Документация проекта

При изменении поведения проекта проверь затронутые инструкции и примеры в \`${dir}/docs/\`. Сначала прочитай [правила сайта](${dir}/AGENTS.md). Задание для первого наполнения находится в [${dir}/PROMPT.md](${dir}/PROMPT.md). Проверка из корня — \`npm --prefix ${dir} run verify\`.
`;
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const separator = !text ? "" : text.endsWith("\n") ? newline : newline.repeat(2);
  return { file, exists: Boolean(existing), body: separator + block.replaceAll("\n", newline) };
}

function install(target, json) {
  const result = spawnSync("npm", [
    "ci", "--prefix", ".", "--workspaces=false", "--ignore-scripts",
    "--no-fund", "--no-audit", "--prefer-offline",
  ], {
    cwd: target,
    shell: process.platform === "win32",
    stdio: ["ignore", json ? 2 : 1, 2],
  });
  if (result.status !== 0) {
    throw new Error(`Сайт создан в ${target}, но npm не установил зависимости (${result.error?.message ?? result.signal ?? result.status}). Из папки сайта выполните npm ci --prefix . --workspaces=false --ignore-scripts.`);
  }
}

export function init(directory, options) {
  const root = realpathSync(directory);
  const { dir } = options;
  // A single, non-hidden directory also keeps the shell examples in the
  // generated instructions safe to paste without extra quoting.
  if (!/^[\p{L}\d][\p{L}\d._-]*$/u.test(dir) || dir.endsWith(".") || /^node_modules$/i.test(dir)) {
    throw new Error("Для --dir укажите имя дочерней папки без пробелов, например docs-site.");
  }
  const target = join(root, dir);
  const existing = lstatSync(target, { throwIfNoEntry: false });
  if (existing && (!existing.isDirectory() || readdirSync(target).length)) {
    throw new Error(`Путь ${target} занят. Ничего не изменено. Для нового сайта выберите другую папку через --dir.`);
  }

  const project = inspectProject(root, options);
  const files = scaffold(project, dir);
  const link = options["link-agents"] && agentLink(root, dir);
  const dryRun = Boolean(options["dry-run"]);
  const shouldInstall = !options["no-install"];
  const plan = {
    dryRun, target, title: project.title, types: project.types, warnings: project.warnings,
    files: [...Object.keys(files), "public/assets/"], linkAgents: Boolean(link),
    install: shouldInstall,
  };
  if (dryRun) return plan;

  if (!existing) mkdirSync(target);
  for (const [file, contents] of Object.entries(files)) {
    const path = join(target, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents, { flag: "wx" });
  }
  mkdirSync(join(target, "public", "assets"), { recursive: true });
  if (link) {
    if (link.exists) appendFileSync(link.file, link.body);
    else writeFileSync(link.file, link.body, { flag: "wx" });
  }
  if (shouldInstall) {
    if (!options.json) console.log(`Устанавливаю Blume в ${target}…`);
    install(target, options.json);
  }
  return plan;
}
