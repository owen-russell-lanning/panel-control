export function collectStrings(value: unknown, strings: string[]): void {
  if (typeof value === "string") {
    strings.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, strings);
  } else if (value !== null && typeof value === "object") {
    for (const item of Object.values(value)) collectStrings(item, strings);
  }
}

export function getObjectProp(obj: Record<string, unknown>, property: string): Record<string, unknown> | undefined {
  const value = obj[property];
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
}

export function getNumberProp(obj: Record<string, unknown>, property: string): number | undefined {
  const value = obj[property];
  return typeof value === "number" ? value : undefined;
}

export function getStringProp(obj: Record<string, unknown>, property: string): string | undefined {
  const value = obj[property];
  return typeof value === "string" ? value : undefined;
}
