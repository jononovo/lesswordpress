import { parseArgs } from "node:util";
import { builderApiErrorMessage } from "../builder-app/builder-api/builder-api-error-message";
import { BUILDER_FILE_COMMANDS } from "./builder-file-commands";
import { BUILDER_SITE_COMMANDS } from "./builder-site-commands";
import { BUILDER_ZIP_COMMANDS } from "./builder-zip-commands";
import { connectToBuilder } from "./builder-connection";
import type { CliCommand } from "./cli-command";
import { MODULE_COMMANDS } from "./module-commands";
import { publishSiteFolder } from "./publish-site-command";
import { serveSiteFolderLocally } from "./serve-site-command";

/** Step 3's commands: a site folder on this computer, published with the Cloudflare token in .env. */
const SITE_FOLDER_COMMANDS: Record<string, CliCommand> = {
  serve: {
    usage: "serve <site folder> [--port <port>]",
    summary: "Build the site and run it on this computer, forms included, at http://localhost:8787.",
    requiredArgumentCount: 1,
    run: ([siteFolderPath], cliOptions) => serveSiteFolderLocally(siteFolderPath!, Number(cliOptions.port ?? 8787)),
  },
  preview: {
    usage: "preview <site folder> [--domain <hostname>]",
    summary: "Upload the site as a new version and print its preview link. The live site doesn't change.",
    requiredArgumentCount: 1,
    run: ([siteFolderPath], cliOptions) => publishSiteFolder(siteFolderPath!, { makeLive: false, siteHostname: cliOptions.domain }),
  },
  publish: {
    usage: "publish <site folder> [--domain <hostname>]",
    summary: "Upload the site and make it live. --domain attaches a hostname on your Cloudflare account.",
    requiredArgumentCount: 1,
    run: ([siteFolderPath], cliOptions) => publishSiteFolder(siteFolderPath!, { makeLive: true, siteHostname: cliOptions.domain }),
  },
};

/** The builder's commands, as hosted's CLI has them, signed in with the Access service token in .env. */
const BUILDER_COMMANDS: Record<string, CliCommand> = { ...BUILDER_SITE_COMMANDS, ...BUILDER_FILE_COMMANDS, ...BUILDER_ZIP_COMMANDS };

const COMMAND_GROUPS = [
  { heading: "A site folder on this computer (CLOUDFLARE_* settings in .env):", commands: SITE_FOLDER_COMMANDS, usesBuilder: false },
  { heading: "The builder (LESSWORDPRESS_BUILDER_URL and the Access service token in .env):", commands: BUILDER_COMMANDS, usesBuilder: true },
  { heading: "Modules, from this repo:", commands: MODULE_COMMANDS, usesBuilder: false },
];

function cliUsage(): string {
  const commandLines = COMMAND_GROUPS.map(
    ({ heading, commands }) => `${heading}\n${Object.values(commands).map((command) => `  ${command.usage}\n      ${command.summary}`).join("\n")}`,
  );
  return `Usage: npm run lesswordpress -- <command>\n\n${commandLines.join("\n\n")}\n\nAdd --json for an answer a program reads. Run npm run build after changing LessWordPress itself.`;
}

/** The command the words name: two words (`files cat`) or one (`whoami`), and the arguments after them. */
function findCommand(positionals: string[]) {
  for (const { commands, usesBuilder } of COMMAND_GROUPS) {
    const twoWordCommand = commands[`${positionals[0]} ${positionals[1]}`];
    if (twoWordCommand) return { cliCommand: twoWordCommand, commandArguments: positionals.slice(2), usesBuilder };
    const oneWordCommand = commands[positionals[0] ?? ""];
    if (oneWordCommand) return { cliCommand: oneWordCommand, commandArguments: positionals.slice(1), usesBuilder };
  }
  return null;
}

async function runLesswordpressCli(cliArguments: string[]): Promise<void> {
  const { positionals, values: cliOptions } = parseArgs({
    args: cliArguments,
    allowPositionals: true,
    options: {
      help: { type: "boolean" },
      json: { type: "boolean" },
      port: { type: "string" },
      domain: { type: "string" },
      site: { type: "string" },
      name: { type: "string" },
      find: { type: "string" },
      replace: { type: "string" },
      all: { type: "boolean" },
      body: { type: "string" },
      out: { type: "string", short: "o" },
      zip: { type: "string" },
      images: { type: "boolean" },
      general: { type: "boolean" },
    },
  });
  const foundCommand = cliOptions.help ? null : findCommand(positionals);
  if (!foundCommand || foundCommand.commandArguments.length < foundCommand.cliCommand.requiredArgumentCount) {
    console.log(foundCommand ? `Usage: npm run lesswordpress -- ${foundCommand.cliCommand.usage}` : cliUsage());
    process.exitCode = cliOptions.help ? 0 : 1;
    return;
  }
  if (foundCommand.usesBuilder) connectToBuilder();
  await foundCommand.cliCommand.run(foundCommand.commandArguments, cliOptions);
}

runLesswordpressCli(process.argv.slice(2)).catch((cliError: unknown) => {
  console.error(builderApiErrorMessage(cliError));
  process.exitCode = 1;
});
