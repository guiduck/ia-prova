import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import test from "node:test";
import { decodeImageSidecar, sha256Bytes } from "@/domain/image-sidecar";

function sidecarFor(bytes: Buffer) {
  return {
    data_encoding: "base64",
    mime_type: "image/png",
    byte_size: bytes.byteLength,
    sha256: sha256Bytes(bytes),
    data: bytes.toString("base64")
  };
}

test("decodeImageSidecar decodes bytes and verifies sha256", () => {
  const bytes = Buffer.from("image");
  const loaded = decodeImageSidecar(sidecarFor(bytes), 50);

  assert.equal(loaded.bytes.toString("utf8"), "image");
  assert.equal(loaded.sha256, sha256Bytes(bytes));
});

test("decodeImageSidecar rejects oversized images", () => {
  const bytes = Buffer.from("image");

  assert.throws(() => decodeImageSidecar(sidecarFor(bytes), 2), /image_asset_too_large/);
});

test("decodeImageSidecar rejects hash mismatch", () => {
  const bytes = Buffer.from("image");
  const sidecar = { ...sidecarFor(bytes), sha256: "0".repeat(64) };

  assert.throws(() => decodeImageSidecar(sidecar, 50), /image_asset_hash_mismatch/);
});
