import type { GpuInfo } from "../../../../shared/types/gpu-info";

export interface LspciEntry {
  name: string;
  subsystem: string | null;
}

export const sortGpus = (gpus: GpuInfo[]): GpuInfo[] => {
  return gpus.sort((left, right) => left.label.localeCompare(right.label));
};

export const subsystemModel = (subsystem: string): string | null => {
  const modelPart = subsystem.split(" / ").pop() ?? subsystem;
  let cleaned = modelPart
    .replace(
      /^(?:PowerColor|Sapphire|XFX|ASUS|MSI|Gigabyte|EVGA|Zotac|Palit|Gainward|Inno3D|Colorful|PNY|Leadtek|Tul Corporation|AMD|NVIDIA)\s+/i,
      ""
    )
    .trim();
  cleaned = cleaned.replace(/\s+\d+GB\s*$/g, "").trim();
  if (!cleaned || cleaned.toLowerCase().includes("device ")) {
    return null;
  }
  return cleaned;
};

export const getVendorName = (vendor: string | undefined): string => {
  if (vendor === "0x1002") return "AMD";
  if (vendor === "0x10de") return "NVIDIA";
  if (vendor === "0x8086") return "Intel";
  return "GPU";
};

export const buildLabel = ({
  pciEntry,
  productName,
  pciAddress,
  vendorName,
}: {
  pciEntry: LspciEntry | undefined;
  productName: string | undefined;
  pciAddress: string | undefined;
  vendorName: string;
}): string => {
  if (pciEntry?.subsystem) {
    return subsystemModel(pciEntry.subsystem) ?? productName ?? vendorName;
  }
  if (pciEntry?.name) {
    return pciEntry.name
      .replace(
        /^(?:Advanced Micro Devices, Inc\. \[AMD\/ATI\]|Inc\. \[AMD\/ATI\]|NVIDIA Corporation|Intel Corporation)\s+/i,
        ""
      )
      .trim();
  }
  if (pciAddress) {
    return `${vendorName} GPU (${pciAddress})`;
  }
  return `${vendorName} GPU`;
};

export const parseUsage = (text: string): number | null => {
  const value = parseFloat(text);
  if (!Number.isFinite(value) || value < 0 || value > 100) return null;
  return value;
};
