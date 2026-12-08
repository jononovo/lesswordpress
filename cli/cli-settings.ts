/** A setting from the environment (`.env`, which `npm run lesswordpress` loads), or why the command can't run without it. */
export function requiredSetting(settingName: string): string {
  const settingValue = process.env[settingName];
  if (!settingValue) throw new Error(`${settingName} isn't set. Add it to .env (see .env.example).`);
  return settingValue;
}

export function optionalSetting(settingName: string): string | undefined {
  return process.env[settingName] || undefined;
}
