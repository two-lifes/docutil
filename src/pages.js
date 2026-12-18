import { profiles } from "./profiles.js";

function page(route, title, description, keywords, body) {
  // Serialize metadata as YAML-compatible JSON. Repository names never enter JSX.
  const mdx = `---
title: ${JSON.stringify(title)}
description: ${JSON.stringify(description)}
search:
  keywords: ${JSON.stringify(keywords)}
---

${body.trim()}
`;
  return { route, title, description, mdx };
}

const steps = (items) => `<Steps>
${items.map(([heading, text]) => `  <Step title="${heading}">
    ${text}
  </Step>`).join("\n")}
</Steps>`;

const card = (target, icon) => `  <Card title="${target.title}" icon="${icon}" href="${target.route}">
    ${target.description}
  </Card>`;

function projectMap({ paths }) {
  const table = paths.length
    ? `| В корне проекта | Что здесь искать |
| --- | --- |
${paths.map(([path, label]) => `| \`${path}\` | ${label} |`).join("\n")}`
    : "В корне пока нет известных манифестов или каталогов исходного кода. Начните с примера входных данных и ожидаемого результата в [путеводителе](/guide).";
  return page("/architecture", "Структура репозитория",
    "Где искать исходники, настройки и примеры.", ["файлы", "исходники", "структура", "репозиторий"], `
## Карта проекта

${table}

## Как проследить одно изменение

Начните с наблюдаемого результата. Найдите его текст, имя команды или поле ответа в исходниках. Проследите вызовы до места, где формируется значение. Затем найдите тест с тем же входом и сравните ожидаемый результат.

Если пример и код расходятся, проверьте, относятся ли они к одной версии. [Разобрать расхождение →](/reference/troubleshooting)
`);
}

function commandReference(commands) {
  return page("/reference/commands", "Команды проекта",
    "Какие задачи объявлены в корневом package.json и как их вызвать.", ["команды", "скрипты", "сборка", "запуск"], `
## Запуск из корня

| Задача | Команда |
| --- | --- |
${commands.map(({ label, command }) => `| ${label} | \`${command}\` |`).join("\n")}

Назначение в таблице следует из имени скрипта. Точные действия, включая подготовительные и завершающие шаги, определены в поле \`scripts\` файла \`package.json\`. Просмотрите их перед первым запуском.

[Где искать настройки проекта →](/architecture)
`);
}

function guide({ paths, commands }, firstTopic) {
  const readme = paths.find(([path]) => path.startsWith("README."))?.[0];
  const check = commands.find(({ name }) => ["test", "check", "verify", "validate"].includes(name));
  const items = [
    ["Определите исходные условия", readme
      ? `Откройте \`${readme}\` в корне проекта. Сверьте версию, требования к окружению и пример использования с вашей копией.`
      : "Выберите одну задачу и определите, что должно измениться после её выполнения. Подготовьте тестовые данные, которые можно использовать повторно."],
    ["Найдите точку входа", `Откройте [карту проекта](/architecture). ${paths.length ? `Начните с \`${paths.find(([path]) => !path.startsWith("README."))?.[0] ?? readme}\`. ` : ""}Сопоставьте пример с файлами вашей версии.`],
  ];
  if (commands.length) items.push(["Проверьте окружение", `Откройте [команды проекта](/reference/commands) и сверьте их с корневым \`package.json\`. Убедитесь, что зависимости установлены тем же менеджером пакетов, который использует проект.`]);
  items.push(
    ["Пройдите один сценарий", `Используйте раздел [${firstTopic.title}](${firstTopic.route}). Сохраните исходные данные и первый результат, чтобы их можно было сравнить при повторном запуске.`],
    ["Сверьте результат", check
      ? `В корневом \`package.json\` есть проверка \`${check.command}\`. Уточните, что она запускает, и сопоставьте вывод с ожиданиями тестов. При ошибке откройте [диагностику](/reference/troubleshooting).`
      : "Сравните полученный результат с примером. Если он отличается, найдите первый шаг с расхождением и откройте [диагностику](/reference/troubleshooting)."],
  );
  return page("/guide", "Путеводитель с нуля",
    "Как подготовиться, пройти первый сценарий и проверить результат.", ["старт", "пошагово", "установка", "с чего начать"], `
\`\`\`mermaid
flowchart LR
  A["Подготовка"] --> B["Первый сценарий"]
  B --> C["Проверка"]
  C -->|Есть расхождение| D["Диагностика"]
\`\`\`

## От подготовки до проверки

${steps(items)}
`);
}

function topic(type) {
  const profile = profiles[type];
  return page(`/${type}/overview`, profile.title, profile.summary, profile.keywords, `
## Что проверить

${steps(profile.steps.map((text, index) => [["Подготовка", "Действие", "Результат"][index], text]))}

## Если что-то пошло не так

[${profile.symptom} →](/reference/troubleshooting)
`);
}

function help({ types, commands }) {
  const cases = types.map((type) => {
    const { symptom, diagnosis, title } = profiles[type];
    return `## ${symptom}

${diagnosis}

[Вернуться к разделу «${title}»](/${type}/overview)`;
  });
  if (commands.length) cases.push(`## Менеджер пакетов не видит скрипт

Сверьте рабочую папку с [картой репозитория](/architecture). Откройте корневой \`package.json\` и сравните имя в \`scripts\` с [таблицей команд](/reference/commands). У вложенных пакетов может быть свой набор команд.`);
  return page("/reference/troubleshooting", "Решение проблем",
    "Как найти причину по симптому и проверить исправление.", ["диагностика", "ошибки", "помощь", "не работает"], `
${cases.join("\n\n")}

## Ошибка повторяется

Запишите версию проекта, рабочую папку, исходные данные и первый шаг, где результат отличается от ожидаемого. Меняйте одно условие за раз и повторяйте тот же сценарий. Перед отправкой журнала удалите пароли, ключи и персональные данные.
`);
}

export function makeSections(project) {
  const topics = project.types.map(topic);
  const start = guide(project, topics[0]);
  const map = projectMap(project);
  const troubleshooting = help(project);
  const reference = project.commands.length ? [commandReference(project.commands), troubleshooting] : [troubleshooting];
  const index = page("/", `О проекте ${project.title}`, project.description,
    ["введение", "обзор", "начало", project.title], `
<Callout type="note" title="Впервые в проекте?">
  Начните с [пошагового путеводителя](/guide). Если вы уже пробовали запустить проект, откройте [решение проблем](/reference/troubleshooting).
</Callout>

## С чего начать

<CardGroup cols={2}>
${card(start, "compass")}
${card(map, "folder-tree")}
${topics.map((item, index) => card(item, profiles[project.types[index]].icon)).join("\n")}
${reference.map((item) => card(item, item === troubleshooting ? "life-buoy" : "terminal")).join("\n")}
</CardGroup>
`);
  return [
    { label: "Введение", icon: "book-open", pages: [index, start, map] },
    { label: "Работа с проектом", icon: profiles[project.types[0]].icon, pages: topics },
    { label: "Справочник", icon: "library", pages: reference },
  ];
}
