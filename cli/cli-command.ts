/** The options a command may be given; each command reads the ones it takes. */
export interface CliOptions {
  json?: boolean;
  port?: string;
  domain?: string;
  site?: string;
  name?: string;
  find?: string;
  replace?: string;
  all?: boolean;
  body?: string;
  out?: string;
  zip?: string;
  images?: boolean;
  general?: boolean;
}

/** A command: its usage line, what it does, how many `<…>` arguments it needs, and its run. */
export interface CliCommand {
  usage: string;
  summary: string;
  requiredArgumentCount: number;
  run: (commandArguments: string[], cliOptions: CliOptions) => Promise<void>;
}

/** Prints what a command answers: JSON with --json, for a program to read, else the text for people. */
export function printAnswer(cliOptions: CliOptions, answer: unknown, humanText: string): void {
  process.stdout.write(`${cliOptions.json ? JSON.stringify(answer, null, 2) : humanText}\n`);
}

/** Everything piped into the command, as bytes. */
export async function readStandardInput(): Promise<Uint8Array<ArrayBuffer>> {
  if (process.stdin.isTTY) throw new Error("Nothing is piped in. Pipe the content in, for example: … < page.html");
  const inputChunks: Buffer[] = [];
  for await (const inputChunk of process.stdin) inputChunks.push(inputChunk as Buffer);
  return new Uint8Array(Buffer.concat(inputChunks));
}
