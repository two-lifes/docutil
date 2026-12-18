import { readFileSync } from "node:fs";
import { makeSections } from "./pages.js";
import { profiles } from "./profiles.js";

const template = (file) => readFileSync(new URL(`../templates/${file}`, import.meta.url), "utf8");
const json = JSON.stringify;

function config(project, sections) {
  const groups = sections.map(({ label, icon, pages }) =>
    `        { label: ${json(label)}, icon: ${json(icon)}, items: ${json(pages.map((p) => p.route))} },`);
  const popular = sections.flatMap(({ pages }) => pages).map(({ title, route }) =>
    `      { label: ${json(title)}, href: ${json(route)} },`);
  return `import { createRequire } from "node:module";
import { defineConfig } from "blume";

// Сборка использует шрифты из npm и не обращается к Google Fonts.
const { resolve } = createRequire(import.meta.url);
const subsets = ["latin", "cyrillic"];
const inter = {
  name: "Inter",
  variants: subsets.map((subset) => ({
    src: resolve("@fontsource-variable/inter/files/inter-" + subset + "-wght-normal.woff2"),
  })),
};
const mono = {
  name: "IBM Plex Mono",
  variants: subsets.flatMap((subset) => [400, 500, 600].map((weight) => ({
    src: resolve("@fontsource/ibm-plex-mono/files/ibm-plex-mono-" + subset + "-" + weight + "-normal.woff2"),
    weight,
  }))),
};

export default defineConfig({
  title: ${json(project.title)},
  description: ${json(project.description)},
  i18n: {
    defaultLocale: "ru",
    locales: [{ code: "ru", label: "Русский" }],
  },
  logo: { text: ${json(project.title + " Docs")}, href: "/" },
  theme: {
    mode: "dark",
    toggle: true,
    radius: "md",
    fonts: { body: inter, display: inter, mono },
    background: { dark: "#09090b", light: "#ffffff" },
    accent: { dark: "#e01b24", light: "#a50f19" },
  },
  navigation: {
    // Прямые ссылки сохраняют полное боковое меню на всех страницах.
    actions: [
      { label: "Начать", href: "/guide" },
      { label: "Структура", href: "/architecture" },
      { label: "Помощь", href: "/reference/troubleshooting" },
    ],
    sidebar: {
      display: "flat",
      items: [
${groups.join("\n")}
      ],
    },
  },
  search: {
    popular: [
${popular.join("\n")}
    ],
  },
  agents: { llmsTxt: true, api: true, agentReadability: true },
  feedback: false,
});
`;
}

function prompt(project, dir) {
  const sources = project.paths.map(([path]) => `\`${path}\``);
  return `# Задание для агента

Подготовь полноценную русскоязычную документацию проекта в \`${dir}/\`. Работай из корня репозитория. Прочитай \`${dir}/AGENTS.md\`, изучи исходники и сразу внеси изменения в MDX и конфигурацию сайта. Сохрани ручные правки и сложившийся стиль.

${sources.length ? `Начни с этих путей, найденных при создании сайта — ${sources.join(", ")}. Проверь их актуальность.` : "Определи назначение проекта по доступным материалам. Если репозиторий пуст, запроси у автора исходники или описание первого сценария."}

## Что проверить по проекту

${project.types.map((type) => `- ${profiles[type].assignment}`).join("\n")}

## Что должно получиться

1. На главной объясни назначение проекта на конкретном примере. Сделай путеводитель от нуля до первого результата, карту репозитория, предметный справочник и диагностику по симптомам.
2. Перепиши общие стартовые советы по реальным сценариям. Удали нерелевантные страницы, актуализируй меню, популярные запросы и перекрёстные ссылки. Неподтверждённые сведения вынеси в отчёт.
3. Выполни \`npm --prefix ${dir} run verify\`. Проверь ключевые переходы и поисковые запросы. Если сервер разработки свободен, собери сайт командой \`npm --prefix ${dir} run build\` и проверь Markdown для агентов. Сообщи, что проверено и где нужна информация автора.
`;
}

function sitePackages(title) {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const lock = JSON.parse(template("site-lock.json"));
  const name = slug ? `${slug}-docs` : "docs-site";
  lock.name = lock.packages[""].name = name;
  const manifest = {
    name,
    version: lock.version,
    private: true,
    scripts: {
      dev: "blume dev",
      build: "blume build",
      preview: "blume preview",
      doctor: "blume doctor",
      validate: "blume validate --strict",
      verify: "blume doctor && blume validate --strict && blume build --isolated",
    },
    dependencies: lock.packages[""].dependencies,
  };
  return {
    "package.json": json(manifest, null, 2) + "\n",
    "package-lock.json": json(lock, null, 2) + "\n",
  };
}

export function scaffold(project, dir) {
  const sections = makeSections(project);
  const files = {
    ...sitePackages(project.title),
    ".gitignore": "node_modules/\n.blume/\n.blume-verify/\ndist/\n.env\n.env.local\n",
    "blume.config.ts": config(project, sections),
    "theme.css": template("theme.css"),
    "public/font-licenses.txt": template("font-licenses.txt"),
    "README.md": template("README.md"),
    "AGENTS.md": template("AGENTS.md"),
    "PROMPT.md": prompt(project, dir),
  };
  for (const { pages } of sections) {
    for (const page of pages) {
      files[`docs${page.route === "/" ? "/index" : page.route}.mdx`] = page.mdx;
    }
  }
  return files;
}
