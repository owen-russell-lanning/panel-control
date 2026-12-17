import * as fs from "node:fs/promises";
import * as path from "node:path";
import { readText } from "../../../../shared/utils/fs.util";
import { VdfParser } from "./vdf-parser";

const STEAM_ID64_BASE = 76561197960265728n;
const MAX_STEAM_AVATAR_BYTES = 2 * 1024 * 1024;
const STEAM_AVATAR_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const vdfParser = new VdfParser();

export interface SteamUserProfile {
  name?: string;
  avatar?: string;
}

export function extractAppIdFromFilename(filename: string): string | undefined {
  const match = /^appmanifest_(\d+)\.acf$/i.exec(filename);
  return match ? match[1] : undefined;
}

export function parseInstallDirectoryFromPath(
  installDirectory: string
): string | undefined {
  const parts = installDirectory.split("/");
  if (parts.length === 2 && parts[1].startsWith("SteamAppId_")) {
    return parts[1];
  }
  return installDirectory || undefined;
}

export async function readSteamUserProfiles(
  steamPaths: string[]
): Promise<Map<string, SteamUserProfile>> {
  const profiles = new Map<string, SteamUserProfile>();

  for (const steamPath of steamPaths) {
    const loginUsers = await readText(
      path.join(steamPath, "config", "loginusers.vdf")
    );
    if (!loginUsers) continue;

    let users;
    try {
      users = vdfParser.findNode(vdfParser.parse(loginUsers), ["users"])
        ?.children;
    } catch {
      continue;
    }

    for (const user of users ?? []) {
      if (!/^\d+$/.test(user.key)) continue;
      const accountId = BigInt(user.key) - STEAM_ID64_BASE;
      if (accountId <= 0n) continue;

      const name = user.children.find(
        (node) => node.key.toLowerCase() === "personaname"
      )?.value;
      const avatar = await readSteamUserAvatar(steamPath, user.key);
      if (name || avatar) {
        profiles.set(accountId.toString(), { name, avatar });
      }
    }
  }

  return profiles;
}

async function readSteamUserAvatar(
  steamPath: string,
  steamId64: string
): Promise<string | undefined> {
  const avatarDirectory = path.join(steamPath, "config", "avatarcache");
  const entries = await fs
    .readdir(avatarDirectory, { withFileTypes: true })
    .catch(() => []);

  const avatarFiles = entries
    .filter((entry) => {
      if (!entry.isFile()) return false;
      const name = entry.name.toLowerCase();
      const extension = path.extname(name);
      return (
        (name.startsWith(`${steamId64}.`) ||
          name.startsWith(`${steamId64}_`)) &&
        STEAM_AVATAR_EXTENSIONS.has(extension)
      );
    })
    .sort((left, right) => left.name.localeCompare(right.name));

  for (const entry of avatarFiles) {
    let image: Buffer;
    try {
      image = await fs.readFile(path.join(avatarDirectory, entry.name));
    } catch {
      continue;
    }
    if (image.length === 0 || image.length > MAX_STEAM_AVATAR_BYTES) continue;

    const extension = path.extname(entry.name).toLowerCase();
    const contentType =
      extension === ".png"
        ? "image/png"
        : extension === ".webp"
          ? "image/webp"
          : "image/jpeg";
    return `data:${contentType};base64,${image.toString("base64")}`;
  }

  return undefined;
}
