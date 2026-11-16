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
