import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { profiles } from "./profiles.js";

// Never traverse the repository or evaluate its configs. Only these entries can
// appear on the public map. The trailing slash denotes a directory.
const landmarks = {
  "README.md": "Назначение проекта, примеры и условия запуска",
  "README.rst": "Описание проекта и примеры",
  "package.json": "Метаданные пакета, зависимости и команды",
  "pnpm-workspace.yaml": "Состав рабочего пространства pnpm",
  "pyproject.toml": "Настройки Python-проекта и его инструментов",
  "requirements.txt": "Зависимости Python",
  "Cargo.toml": "Пакеты и зависимости Rust",
  "go.mod": "Имя модуля Go и его зависимости",
  "pom.xml": "Зависимости и настройки Maven",
  "build.gradle": "Настройки сборки Gradle",
  "build.gradle.kts": "Настройки сборки Gradle",
  "composer.json": "Манифест Composer для PHP",
  "Gemfile": "Зависимости Ruby",
  "pubspec.yaml": "Манифест и зависимости Dart",
  "Makefile": "Цели и правила сборки",
  "Dockerfile": "Сборка образа контейнера",
  "compose.yaml": "Описание сервисов и их связей",
  "docker-compose.yml": "Описание сервисов и их связей",
  "openapi.json": "Описание API в формате OpenAPI",
  "openapi.yaml": "Описание API в формате OpenAPI",
  "openapi.yml": "Описание API в формате OpenAPI",
  "swagger.json": "Описание интерфейса сервиса",
  "schema.graphql": "Схема GraphQL",
  "platformio.ini": "Профили сборки PlatformIO",
  "sdkconfig": "Настройки сборки ESP-IDF",
  "CMakeLists.txt": "Цели проекта CMake",
  "src/": "Исходный код",
  "app/": "Код приложения",
  "apps/": "Приложения",
  "packages/": "Пакеты проекта",
  "lib/": "Библиотечные модули",
  "bin/": "Точки входа программ",
  "cmd/": "Точки входа команд",
  "api/": "Интерфейсы приложения",
  "server/": "Серверная часть",
  "backend/": "Серверная часть",
  "frontend/": "Клиентская часть",
  "web/": "Веб-приложение",
  "pages/": "Страницы",
  "components/": "Компоненты",
  "android/": "Часть проекта для Android",
  "ios/": "Часть проекта для iOS",
  "hardware/": "Материалы по устройству",
  "firmware/": "Исходники прошивки",
  "tools/": "Вспомогательные инструменты",
  "scripts/": "Сценарии автоматизации",
  "examples/": "Примеры использования",
  "test/": "Тесты и контрольные данные",
  "tests/": "Тесты и контрольные данные",
  "docs/": "Документация проекта",
};

const detectors = {
  monorepo: {
    paths: ["pnpm-workspace.yaml", "lerna.json", "nx.json", "turbo.json", "packages/"],
    match: (pkg) => pkg.workspaces,
  },
  hardware: {
    paths: ["hardware/", "firmware/", "platformio.ini", "sdkconfig", "arduino-cli.yaml"],
    extension: /\.(ino|kicad_pro|kicad_sch|kicad_pcb)$/i,
  },
  mobile: {
    paths: ["android/", "ios/", "AndroidManifest.xml"],
    dependencies: ["react-native", "expo", "@capacitor/core"],
    extension: /\.xcodeproj\/$/,
  },
  web: {
    paths: ["web/", "frontend/", "index.html", "angular.json", "next.config.js", "next.config.ts", "vite.config.ts", "vite.config.js"],
    dependencies: ["next", "react-dom", "vue", "nuxt", "svelte", "@angular/core", "astro", "@sveltejs/kit", "vite"],
  },
  api: {
    paths: ["api/", "backend/", "server/", "openapi.json", "openapi.yaml", "openapi.yml", "swagger.json", "schema.graphql"],
    dependencies: ["express", "fastify", "@nestjs/core", "hono", "koa", "@apollo/server"],
  },
  cli: {
    paths: ["cmd/", "bin/"],
    dependencies: ["commander", "yargs", "citty", "@oclif/core"],
    match: (pkg) => pkg.bin,
  },
  library: {
    match: (pkg) => !pkg.private && (pkg.exports || pkg.types || pkg.module),
  },
};

function detectTypes(entries, pkg) {
  const deps = new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]);
  const types = Object.entries(detectors)
    .filter(([, rule]) => rule.match?.(pkg)
      || rule.paths?.some((path) => entries.has(path))
      || rule.dependencies?.some((dep) => deps.has(dep))
      || (rule.extension && [...entries].some((entry) => rule.extension.test(entry))))
    .map(([type]) => type);
  if (!types.length && (pkg.main || entries.has("lib/"))) types.push("library");
  return types.length ? types : ["generic"];
}

function readPackage(root, entries, warnings) {
  if (!entries.has("package.json")) return {};
  const path = join(root, "package.json");
  if (lstatSync(path).size <= 1024 * 1024) {
    try {
      const pkg = JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
      if (pkg && typeof pkg === "object" && !Array.isArray(pkg)) return pkg;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  warnings.push("Не удалось разобрать package.json (ожидается объект JSON до 1 МБ). Использованы имена файлов.");
  return {};
}

const scriptNames = {
  dev: "Разработка", start: "Запуск", build: "Сборка", preview: "Предпросмотр",
  test: "Тесты", "test:unit": "Модульные тесты", "test:e2e": "Сквозные тесты",
  "test:smoke": "Базовая проверка", lint: "Проверка стиля", typecheck: "Проверка типов",
  check: "Проверка проекта", validate: "Валидация", verify: "Проверка проекта",
};

function projectCommands(pkg, entries) {
  const manager = /^(npm|pnpm|yarn|bun)@/.exec(pkg.packageManager)?.[1]
    ?? (entries.has("pnpm-lock.yaml") ? "pnpm" : entries.has("yarn.lock") ? "yarn"
      : entries.has("bun.lock") || entries.has("bun.lockb") ? "bun" : "npm");
  // Only print known command names, never the (possibly sensitive) script bodies.
  return Object.entries(scriptNames)
    .filter(([name]) => typeof pkg.scripts?.[name] === "string" && pkg.scripts[name].trim()
      && !pkg.scripts[name].includes("Error: no test specified"))
    .map(([name, label]) => ({ name, label, command: `${manager} run ${name}` }));
}

function singleLine(value, flag, max) {
  const text = value?.trim();
  if (!text || text.length > max || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text)) {
    throw new Error(`${flag} должен содержать одну строку длиной до ${max} символов.`);
  }
  return text;
}

export function inspectProject(root, options) {
  const entries = new Set(readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isFile() || entry.isDirectory())
    .map((entry) => entry.name + (entry.isDirectory() ? "/" : "")));
  entries.delete(options.dir + "/");
  const warnings = [];
  const pkg = readPackage(root, entries, warnings);
  const types = options.type === "auto"
    ? detectTypes(entries, pkg)
    : [...new Set(options.type.split(",").map((name) => name.trim()))];
  if (types.some((type) => !Object.hasOwn(profiles, type)) || (types.length > 1 && types.includes("generic"))) {
    throw new Error(`Укажите --type auto, generic или список через запятую из ${Object.keys(detectors).join(", ")}.`);
  }
  const packageName = typeof pkg.name === "string" && /^(?:@[\w.-]+\/)?[\w.-]{1,100}$/.test(pkg.name)
    ? pkg.name.split("/").at(-1) : null;
  const title = singleLine(options.title ?? packageName ?? (basename(root) || "Проект"), "--title", 120);
  const description = singleLine(options.description ?? `Документация проекта ${title}. Путеводитель, карта репозитория и решение проблем.`, "--description", 500);
  return {
    title, description, types, warnings,
    paths: Object.entries(landmarks).filter(([path]) => entries.has(path)),
    commands: projectCommands(pkg, entries),
  };
}
