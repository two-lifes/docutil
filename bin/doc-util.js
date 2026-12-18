#!/usr/bin/env node
import { parseArgs } from "node:util";
import pkg from "../package.json" with { type: "json" };
import { init } from "../src/init.js";

const help = `${pkg.name} ${pkg.version} — сайт документации на Blume

  npx github:two-lifes/docutil init [путь-к-проекту] [параметры]

По умолчанию проектом служит текущая папка. Команда создаёт отдельный
сайт в docs-site и устанавливает его зависимости через npm.

  --title <текст>        Заголовок сайта (по умолчанию имя пакета или папки)
  --description <текст>  Короткое описание проекта
  --type <типы>          auto, web, api, cli, library, hardware, mobile,
                         monorepo или generic. Пример сочетания — web,api
  --dir <имя>            Имя дочерней папки сайта
  --link-agents          Добавить ссылку на правила сайта в корневой AGENTS.md
  --no-install           Создать файлы без установки зависимостей
  --dry-run              Показать план без изменений
  --json                 Вывести результат в формате JSON
  -h, --help             Показать справку
  -v, --version          Показать версию

  npx github:two-lifes/docutil init --dry-run --json
  npx github:two-lifes/docutil init --type hardware,web --title "Мой проект" --link-agents`;

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
      title: { type: "string" },
      description: { type: "string" },
      type: { type: "string", default: "auto" },
      dir: { type: "string", default: "docs-site" },
      "link-agents": { type: "boolean" },
      "dry-run": { type: "boolean" },
      "no-install": { type: "boolean" },
      json: { type: "boolean" },
    },
  });
  if (values.version) return console.log(pkg.version);
  if (values.help || !process.argv.slice(2).length) return console.log(help);
  const [command, root = "."] = positionals;
  if (command !== "init" || positionals.length > 2) {
    throw new Error("Ожидается doc-util init [путь-к-проекту]. См. doc-util --help.");
  }

  const result = init(root, values);
  if (values.json) return console.log(JSON.stringify(result, null, 2));
  for (const warning of result.warnings) console.warn(warning);
  const { dryRun, target, types, files, title, install, linkAgents } = result;
  console.log(`\n${dryRun ? "План" : "Готово"} · ${title} · ${types.join(", ")}\n${target}`);
  if (linkAgents) console.log(`Корневой AGENTS.md ${dryRun ? "будет дополнен" : "дополнен"}.`);
  if (dryRun) {
    console.log(files.map((file) => "  " + file).join("\n"));
    console.log(install ? "Будет выполнен npm ci в папке сайта." : "Без установки зависимостей.");
    return;
  }
  console.log("\nВ папке сайта выполните");
  if (!install) console.log("  npm ci --prefix . --workspaces=false --ignore-scripts");
  console.log("  npm run dev\n  npm run verify");
  console.log(`\nЗадание агенту в корне проекта — «Выполни ${values.dir}/PROMPT.md».`);
}

try {
  main();
} catch (error) {
  if (process.argv.includes("--json")) console.log(JSON.stringify({ error: error.message }));
  else console.error(`doc-util · ${error.message}`);
  process.exitCode = 1;
}
