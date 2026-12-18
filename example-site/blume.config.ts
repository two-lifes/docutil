import { createRequire } from "node:module";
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
  title: "doc-util",
  description: "Как создать сайт документации на Blume, поручить агенту работу с исходниками и проверить результат.",
  i18n: {
    defaultLocale: "ru",
    locales: [{ code: "ru", label: "Русский" }],
  },
  logo: { text: "doc-util Docs", href: "/" },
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
        { label: "Введение", icon: "book-open", items: ["/","/guide","/architecture"] },
        { label: "Работа с проектом", icon: "terminal", items: ["/cli/overview","/cli/agents"] },
        { label: "Справочник", icon: "library", items: ["/reference/commands","/reference/troubleshooting"] },
      ],
    },
  },
  search: {
    popular: [
      { label: "Что такое doc-util", href: "/" },
      { label: "Путеводитель с нуля", href: "/guide" },
      { label: "Структура репозитория", href: "/architecture" },
      { label: "Команда init", href: "/cli/overview" },
      { label: "Работа с агентом", href: "/cli/agents" },
      { label: "Команды и проверки", href: "/reference/commands" },
      { label: "Решение проблем", href: "/reference/troubleshooting" },
    ],
  },
  agents: { llmsTxt: true, api: true, agentReadability: true },
  feedback: false,
});
