import { createHash, randomUUID } from 'node:crypto';
import { env } from '../../config/env.js';
import { AppError } from '../../common/errors/app-error.js';

export interface ImageInfo {
  mimeType: string;
  bytes: number;
  width?: number;
  height?: number;
  deliveryUrl: string;
}

export interface ImageProvider {
  authorize(id: string): Promise<Record<string, string | number>>;
  inspect(
    id: string,
    content?: Buffer,
    mime?: string
  ): Promise<ImageInfo>;
  remove(id: string): Promise<void>;
}

function actualMime(b: Buffer) {
  if (b.subarray(0, 3).equals(
    Buffer.from([0xff, 0xd8, 0xff])
  )) return 'image/jpeg';

  if (b.subarray(0, 8).equals(
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  )) return 'image/png';

  if (b.subarray(0, 4).toString() === 'GIF8') {
    return 'image/gif';
  }

  if (
    b.subarray(0, 4).toString() === 'RIFF' &&
    b.subarray(8, 12).toString() === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

function validateContent(
  content?: Buffer,
  mime?: string
) {
  if (!content || content.length === 0) {
    throw new AppError(
      400,
      'Image content required',
      'IMAGE_CONTENT_REQUIRED'
    );
  }

  if (content.length > 10 * 1024 * 1024) {
    throw new AppError(
      413,
      'Image exceeds 10 MB',
      'IMAGE_TOO_LARGE'
    );
  }

  const detected = actualMime(content);

  if (!detected || detected !== mime) {
    throw new AppError(
      400,
      'Invalid image content or MIME type',
      'INVALID_IMAGE_CONTENT'
    );
  }

  return detected;
}

class DevelopmentProvider implements ImageProvider {
  async authorize(id: string) {
    return {
      uploadUrl: 'development://image-upload',
      publicId: id,
    };
  }

  async inspect(
    id: string,
    content?: Buffer,
    mime?: string
  ) {
    const detected = validateContent(content, mime);

    return {
      mimeType: detected,
      bytes: content!.length,
      deliveryUrl: `development://images/${id}`,
    };
  }

  async remove() {}
}

interface CloudinaryResult {
  public_id?: string;
  secure_url?: string;
  format?: string;
  bytes?: number;
  width?: number;
  height?: number;
  result?: string;
}

class CloudinaryProvider implements ImageProvider {
  private sign(params: Record<string, string>) {
    const value = Object.entries(params)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join('&');

    return createHash('sha1')
      .update(value + env.CLOUDINARY_API_SECRET)
      .digest('hex');
  }

  private endpoint(action: string) {
    return `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/${action}`;
  }

  private validateId(id: string) {
    if (
      !/^shops\/[a-fA-F0-9]{24}\/[a-fA-F0-9-]{36}$/.test(id)
    ) {
      throw new AppError(
        400,
        'Invalid media provider ID',
        'INVALID_MEDIA_PROVIDER_ID'
      );
    }
  }

  async authorize(id: string) {
    this.validateId(id);

    return {
      uploadUrl: 'server://image-upload',
      publicId: id,
    };
  }

  async inspect(
    id: string,
    content?: Buffer,
    mime?: string
  ): Promise<ImageInfo> {
    this.validateId(id);

    const detected = validateContent(content, mime);

    const params = {
      public_id: id,
      timestamp: String(Math.floor(Date.now() / 1000)),
      overwrite: 'false',
    };

    const body = new URLSearchParams({
      ...params,
      file: `data:${detected};base64,${content!.toString('base64')}`,
      api_key: env.CLOUDINARY_API_KEY!,
      signature: this.sign(params),
    });

    const response = await fetch(
      this.endpoint('upload'),
      {
        method: 'POST',
        body,
        signal: AbortSignal.timeout(60_000),
      }
    );

    if (!response.ok) {
      throw new AppError(
        502,
        'Cloudinary image upload failed',
        'MEDIA_PROVIDER_ERROR'
      );
    }

    const result =
      await response.json() as CloudinaryResult;

    if (
      result.public_id !== id ||
      !result.secure_url ||
      typeof result.bytes !== 'number' ||
      result.bytes <= 0 ||
      result.bytes > 10 * 1024 * 1024 ||
      !result.format ||
      !['jpg', 'jpeg', 'png', 'gif', 'webp']
        .includes(result.format)
    ) {
      throw new AppError(
        502,
        'Invalid Cloudinary upload response',
        'INVALID_MEDIA_RESPONSE'
      );
    }

    return {
      mimeType: `image/${
        result.format === 'jpg'
          ? 'jpeg'
          : result.format
      }`,
      bytes: result.bytes,
      deliveryUrl: result.secure_url,
      ...(typeof result.width === 'number'
        ? { width: result.width }
        : {}),
      ...(typeof result.height === 'number'
        ? { height: result.height }
        : {}),
    };
  }

  async remove(id: string): Promise<void> {
    this.validateId(id);

    const params = {
      public_id: id,
      timestamp: String(Math.floor(Date.now() / 1000)),
      invalidate: 'true',
    };

    const body = new URLSearchParams({
      ...params,
      api_key: env.CLOUDINARY_API_KEY!,
      signature: this.sign(params),
    });

    const response = await fetch(
      this.endpoint('destroy'),
      {
        method: 'POST',
        body,
        signal: AbortSignal.timeout(15_000),
      }
    );

    if (!response.ok) {
      throw new Error(
        `Cloudinary deletion failed: ${response.status}`
      );
    }

    const result =
      await response.json() as CloudinaryResult;

    if (
      result.result !== 'ok' &&
      result.result !== 'not found'
    ) {
      throw new Error(
        'Cloudinary did not confirm image deletion'
      );
    }
  }
}

export const imageProvider: ImageProvider =
  env.MEDIA_PROVIDER === 'cloudinary'
    ? new CloudinaryProvider()
    : new DevelopmentProvider();

export function newProviderId(shopId: string) {
  return `shops/${shopId}/${randomUUID()}`;
}