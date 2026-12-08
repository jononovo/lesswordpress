import { printAnswer, type CliCommand } from "./cli-command";

const MODULE_DOCS_PAGES = import.meta.glob<string>("../docs/pages/modules/*.md", { query: "?raw", import: "default", eager: true });

/** Each module's docs page, by the module's name: its file name in `docs/pages/modules/`. Every module ships in the repo. */
const MODULE_DOCS_BY_NAME = new Map(
  Object.entries(MODULE_DOCS_PAGES)
    .map(([importPath, docsPage]) => [importPath.slice(importPath.lastIndexOf("/") + 1, -".md".length), docsPage] as const)
    .filter(([moduleName]) => moduleName !== "index"),
);

/** Hosted's `modules` commands, from the repo's own docs, so they need no builder. */
export const MODULE_COMMANDS: Record<string, CliCommand> = {
  "modules ls": {
    usage: "modules ls",
    summary: "List the modules a page can place with <div data-module=\"…\">.",
    requiredArgumentCount: 0,
    run: async (_commandArguments, cliOptions) => {
      const modules = [...MODULE_DOCS_BY_NAME].map(([moduleName, docsPage]) => ({
        name: moduleName,
        description: /^description:\s*(.+)$/m.exec(docsPage)?.[1] ?? "",
      }));
      printAnswer(cliOptions, modules, modules.map((module) => `${module.name}  ${module.description}`).join("\n"));
    },
  },
  "modules cat": {
    usage: "modules cat <module>",
    summary: "Print a module's docs page: its attributes and an example.",
    requiredArgumentCount: 1,
    run: async ([moduleName], cliOptions) => {
      const docsPage = MODULE_DOCS_BY_NAME.get(moduleName!);
      if (!docsPage) throw new Error(`There's no module called ${moduleName}. modules ls lists them.`);
      printAnswer(cliOptions, { name: moduleName, docs: docsPage }, docsPage);
    },
  },
};
