const vendorPrefix = /^(advanced micro devices[,.]?\s+|amd[,.]?\s+|nvidia(?: corporation)?[,.]?\s+)/i;
const atiToken = /^\s*\[amd\/ati\]\s*/i;
const incToken = /^inc\.\s*/i;

export function formatGpuLabel(label: string | undefined | null): string {
  if (!label) {
    return "GPU";
  }

  // Prefer the bracketed marketing name, e.g. [Radeon RX 9070 XT]
  const bracket = label.match(/\[([^\]]+)\]\s*$/);
  let name = bracket ? bracket[1] : label;

  name = name.replace(vendorPrefix, "").replace(incToken, "").replace(atiToken, "").trim();

  return name || label;
}
