export const DEFAULT_HIGHLIGHT_COLOR = "#0d6efd";

export function hexToRgbTriplet(hex: string): string {
  const normalized = hex.replace("#", "");
  const full =
    normalized.length === 3
      ? normalized
          .split("")
          .map((c) => c + c)
          .join("")
      : normalized;
  const value = parseInt(full, 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `${r}, ${g}, ${b}`;
}

export function getImageHighlightColor(imageSource: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    if (imageSource.startsWith("panel-background:")) {
      image.crossOrigin = "anonymous";
    }
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const sampleSize = 48;
        canvas.width = sampleSize;
        canvas.height = sampleSize;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) {
          throw new Error("Unable to create image sampling context");
        }
        context.drawImage(image, 0, 0, sampleSize, sampleSize);
        const { data } = context.getImageData(0, 0, sampleSize, sampleSize);
        const buckets = new Map<
          string,
          { count: number; red: number; green: number; blue: number }
        >();
        let sampledPixelCount = 0;
        for (let index = 0; index < data.length; index += 4) {
          const red = data[index];
          const green = data[index + 1];
          const blue = data[index + 2];
          const alpha = data[index + 3];
          if (alpha < 200) {
            continue;
          }
          sampledPixelCount += 1;
          const key = `${red >> 4},${green >> 4},${blue >> 4}`;
          const bucket = buckets.get(key) ?? {
            count: 0,
            red: 0,
            green: 0,
            blue: 0,
          };
          bucket.count += 1;
          bucket.red += red;
          bucket.green += green;
          bucket.blue += blue;
          buckets.set(key, bucket);
        }

        let bestColor: string | undefined;
        let bestScore = -1;
        const minimumBucketCount = Math.max(
          3,
          Math.ceil(sampledPixelCount * 0.001)
        );
        for (const bucket of buckets.values()) {
          if (bucket.count < minimumBucketCount) {
            continue;
          }
          const red = bucket.red / bucket.count;
          const green = bucket.green / bucket.count;
          const blue = bucket.blue / bucket.count;
          const maximum = Math.max(red, green, blue);
          const minimum = Math.min(red, green, blue);
          const saturation = (maximum - minimum) / 255;
          const brightness = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
          if (saturation < 0.2 || brightness < 0.16 || brightness > 0.88) {
            continue;
          }
          const brightnessScore = 1 - Math.abs(brightness - 0.68);
          const score =
            Math.pow(bucket.count, 0.35) *
            Math.pow(saturation, 2) *
            brightnessScore;
          if (score > bestScore) {
            bestScore = score;
            bestColor = `#${[red, green, blue]
              .map((channel) =>
                Math.round(channel).toString(16).padStart(2, "0")
              )
              .join("")}`;
          }
        }
        resolve(bestColor ?? DEFAULT_HIGHLIGHT_COLOR);
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = () => reject(new Error("Unable to load background image"));
    image.src = imageSource;
  });
}
