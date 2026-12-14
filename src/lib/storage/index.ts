import { isProduction, env } from "@/config/env";
import { randomToken } from "@/lib/utils/crypto";
import { LocalStorageDriver } from "@/lib/storage/local";
import { S3StorageDriver } from "@/lib/storage/s3";
import type { StorageDriver } from "@/lib/storage/types";
import { EncryptedStorageDriver } from "@/lib/storage/encrypted";
import { privateCrypto } from "@/lib/privacy/server";

export type { StorageDriver, StoredObject, PutObjectInput } from "@/lib/storage/types";
export { IMAGE_UPLOAD, validateImageUpload } from "@/lib/storage/image-rules";

function createDriver(): StorageDriver {
  switch (env.STORAGE_DRIVER) {
    case "s3":
      return new S3StorageDriver();
    case "local":
    default:
      return new LocalStorageDriver();
  }
}

const globalForStorage = globalThis as unknown as { storage?: StorageDriver };

export const storage: StorageDriver = globalForStorage.storage ?? new EncryptedStorageDriver(createDriver(), privateCrypto);

if (!isProduction) globalForStorage.storage = storage;

function safeName(filename: string): string {
  const dot = filename.lastIndexOf(".");
  const ext = (dot > 0 ? filename.slice(dot + 1) : "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 8);
  return `${randomToken(24)}.${ext || "bin"}`;
}

/**
 * Extensionless base key for one uploaded photo. Its variants hang off this base
 * (`<base>.webp`, `<base>.display.webp`, `<base>.thumb.webp`), so they all sit under the same
 * `couples/<id>/` prefix the `/media` route authorizes against, and the random token makes any
 * of them unguessable.
 */
export function buildDatePhotoBaseKey(
  coupleId: string,
  dateId: string,
  _filename: string,
): string {
  return `couples/${coupleId}/dates/${dateId}/photos/${randomToken(24)}`;
}

export type PhotoVariant = "original" | "display" | "thumb";

/** Resolve one variant's storage key from a photo's base key. */
export function datePhotoVariantKey(
  baseKey: string,
  variant: PhotoVariant,
  ext: string,
): string {
  return variant === "original" ? `${baseKey}.${ext}` : `${baseKey}.${variant}.${ext}`;
}

export function buildUserAvatarKey(userId: string, filename: string): string {
  return `users/${userId}/avatar/${safeName(filename)}`;
}

export function buildCoupleCoverKey(coupleId: string, filename: string): string {
  return `couples/${coupleId}/cover/${safeName(filename)}`;
}

export function coupleIdFromKey(key: string): string | null {
  const match = /^couples\/([a-z0-9_-]+)\//i.exec(key.replace(/^\//, ""));
  return match ? match[1] : null;
}

export function userIdFromKey(key: string): string | null {
  const match = /^users\/([a-z0-9_-]+)\//i.exec(key.replace(/^\//, ""));
  return match ? match[1] : null;
}

