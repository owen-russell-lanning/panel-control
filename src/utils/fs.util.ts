import * as fs from "node:fs/promises";

export const readText = async (
  path: string
): Promise<string | undefined> => {
  try {
    return (await fs.readFile(path, "utf8")).trim() || undefined;
  } catch {
    return undefined;
  }
};
