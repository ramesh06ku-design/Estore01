type ImageType =
  | "shop_logo"
  | "shop_banner"
  | "product"
  | "category";

const profiles = {
  shop_logo: {
    width: 512,
    height: 512,
    targetKB: 100,
  },
  shop_banner: {
    width: 1920,
    height: 720,
    targetKB: 300,
  },
  product: {
    width: 1200,
    height: 1200,
    targetKB: 250,
  },
  category: {
    width: 800,
    height: 800,
    targetKB: 150,
  },
};

const allowedTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

function canvasToBlob(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Image optimization failed."));
          return;
        }

        resolve(blob);
      },
      "image/webp",
      quality
    );
  });
}

export async function optimizeImage(
  file: File,
  type: ImageType
): Promise<File> {
  if (!allowedTypes.has(file.type)) {
    throw new Error("Unsupported image format.");
  }

  if (
    file.size === 0 ||
    file.size > 10 * 1024 * 1024
  ) {
    throw new Error(
      "Please select an image smaller than 10 MB."
    );
  }

  // Preserve animated GIF images.
  if (file.type === "image/gif") {
    return file;
  }

  const profile = profiles[type];
  const image = await createImageBitmap(file);

  try {
    const scale = Math.min(
      profile.width / image.width,
      profile.height / image.height,
      1
    );

    const width = Math.max(
      1,
      Math.round(image.width * scale)
    );

    const height = Math.max(
      1,
      Math.round(image.height * scale)
    );

    const canvas = document.createElement("canvas");

    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error(
        "Image processing is unavailable."
      );
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";

    context.drawImage(
      image,
      0,
      0,
      width,
      height
    );

    let quality = 0.9;
    let blob = await canvasToBlob(canvas, quality);

    const targetBytes = profile.targetKB * 1024;

    while (
      blob.size > targetBytes &&
      quality > 0.5
    ) {
      quality = Math.max(0.5, quality - 0.1);

      blob = await canvasToBlob(
        canvas,
        quality
      );
    }

    // Avoid increasing the original file size
    // when resizing is not necessary.
    if (
      scale === 1 &&
      blob.size >= file.size
    ) {
      return file;
    }

    const extension =
      blob.type === "image/webp"
        ? "webp"
        : blob.type === "image/jpeg"
          ? "jpg"
          : "png";

    const name =
      file.name.replace(/\.[^.]+$/, "") +
      "." +
      extension;

    return new File(
      [blob],
      name,
      {
        type: blob.type,
        lastModified: Date.now(),
      }
    );
  } finally {
    image.close();
  }
}