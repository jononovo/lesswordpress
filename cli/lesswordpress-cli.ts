import { parseArgs } from "node:util";
import { publishSiteFolder } from "./publish-site-command";
import { serveSiteFolderLocally } from "./serve-site-command";

const LESSWORDPRESS_CLI_USAGE = `Usage:
  npm run lesswordpress -- serve <site folder> [--port <port>]
  npm run lesswordpress -- preview <site folder> [--domain <hostname>]
  npm run lesswordpress -- publish <site folder> [--domain <hostname>]

  serve     Build the site and run it on this computer, forms included, at http://localhost:8787.
  preview   Upload the site as a new version and print its preview link. The live site doesn't change.
  publish   Upload the site and make it live.
  --domain  Attach a hostname to the site. Its domain must be on your Cloudflare account.

preview and publish read their settings from .env (see .env.example).
Run npm run build after changing LessWordPress itself.`;

async function runLesswordpressCli(cliArguments: string[]): Promise<void> {
  const { positionals, values } = parseArgs({
    args: cliArguments,
    allowPositionals: true,
    options: { domain: { type: "string" }, port: { type: "string" }, help: { type: "boolean" } },
  });
  const [cliCommand, siteFolderPath] = positionals;
  if (!values.help && siteFolderPath) {
    if (cliCommand === "serve") return serveSiteFolderLocally(siteFolderPath, Number(values.port ?? 8787));
    if (cliCommand === "preview" || cliCommand === "publish") {
      return publishSiteFolder(siteFolderPath, { makeLive: cliCommand === "publish", siteHostname: values.domain });
    }
  }
  console.log(LESSWORDPRESS_CLI_USAGE);
  process.exitCode = values.help ? 0 : 1;
}

runLesswordpressCli(process.argv.slice(2)).catch((cliError: unknown) => {
  console.error(cliError instanceof Error ? cliError.message : cliError);
  process.exitCode = 1;
});
