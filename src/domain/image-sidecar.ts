import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { imageSidecarSchema, type ImageSidecar } from "@/domain/schemas";

export type LoadedImageSidecar = {
  sidecar: ImageSidecar;
  bytes: Buffer;
  sha256: string;
};

export function sha256Bytes(bytes: Buffer | Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function decodeImageSidecar(input: unknown, maxBytes: number): LoadedImageSidecar {
  const sidecar = imageSidecarSchema.parse(input);
  const bytes = Buffer.from(sidecar.data, "base64");

  if (bytes.byteLength > maxBytes) {
    throw new Error(`image_asset_too_large:${bytes.byteLength}`);
  }

  if (sidecar.byte_size !== bytes.byteLength) {
    throw new Error(`image_asset_size_mismatch:${sidecar.byte_size}:${bytes.byteLength}`);
  }

  const actualHash = sha256Bytes(bytes);

  if (actualHash !== sidecar.sha256) {
    throw new Error(`image_asset_hash_mismatch:${sidecar.sha256}:${actualHash}`);
  }

  return {
    sidecar,
    bytes,
    sha256: actualHash
  };
}

export async function loadImageSidecarFile(path: string, maxBytes: number): Promise<LoadedImageSidecar> {
  const raw = await readFile(path, "utf8");
  return decodeImageSidecar(JSON.parse(raw), maxBytes);
}
