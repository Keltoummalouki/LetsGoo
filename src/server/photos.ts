import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { AwsClient } from "aws4fetch";
import { env } from "./env";
import { AppError, notFound } from "./errors";

// Hosts such as Vercel refuse request bodies over 4.5 MB.
export const maxPhotoBytes = 4 * 1024 * 1024;
const types = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;
type Extension = keyof typeof types;

const fileName = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

// Trusts the bytes, not the name or type the browser claims.
function photoType(bytes: Uint8Array): Extension | null {
  const starts = (at: number, ...expected: number[]) =>
    expected.every((byte, i) => bytes[at + i] === byte);
  if (starts(0, 0xff, 0xd8, 0xff)) return "jpg";
  if (starts(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  // RIFF....WEBP
  if (starts(0, 0x52, 0x49, 0x46, 0x46) && starts(8, 0x57, 0x45, 0x42, 0x50)) return "webp";
  return null;
}
// Only photos sent through savePhoto.
export function isUpload(src: string) {
  const at = src.lastIndexOf("/");
  const photos = env().NEXT_PUBLIC_PHOTOS_URL?.replace(/\/$/, "");
  return ["/uploads", photos].includes(src.slice(0, at)) && fileName.test(src.slice(at + 1));
}
const folder = () => process.env.UPLOADS_DIR || join(process.cwd(), ".uploads");
// Only known when the site runs. Without these comments, the build packs the whole project.
const fileAt = (name: string) => join(/* turbopackIgnore: true */ folder(), name);

export async function savePhoto(request: Request) {
  const tooLarge = new AppError(413, "too_large", "Choose a photo smaller than 4 MB.");
  if (Number(request.headers.get("content-length")) > maxPhotoBytes) throw tooLarge;
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > maxPhotoBytes) throw tooLarge;
  const extension = photoType(bytes);
  if (!extension) throw new AppError(415, "not_a_photo", "Choose a JPG, PNG, or WebP photo.");
  const name = `${randomUUID()}.${extension}`;
  const {
    S3_ENDPOINT,
    S3_BUCKET,
    S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY,
    S3_REGION,
    NEXT_PUBLIC_PHOTOS_URL,
  } = env();
  if (!S3_ENDPOINT || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) {
    // Online hosts lose local files at every deployment.
    if (process.env.NODE_ENV === "production" && !process.env.UPLOADS_DIR)
      throw new AppError(
        503,
        "no_storage",
        "Photo storage isn’t set up yet. Use an image URL instead.",
      );
    await mkdir(folder(), { recursive: true });
    await writeFile(/* turbopackIgnore: true */ fileAt(name), bytes);
    return { url: `/uploads/${name}` };
  }
  const client = new AwsClient({
    accessKeyId: S3_ACCESS_KEY_ID,
    secretAccessKey: S3_SECRET_ACCESS_KEY,
    service: "s3",
    region: S3_REGION ?? "auto",
  });
  const reply = await client.fetch(`${S3_ENDPOINT.replace(/\/$/, "")}/${S3_BUCKET}/${name}`, {
    method: "PUT",
    body: bytes,
    headers: {
      "Content-Type": types[extension],
      "Cache-Control": "public, max-age=31536000, immutable",
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (!reply.ok) throw new Error(`Photo storage answered ${reply.status}.`);
  return { url: `${NEXT_PUBLIC_PHOTOS_URL!.replace(/\/$/, "")}/${name}` };
}
// Photos kept on this computer during development.
export async function readPhoto(name: string) {
  const extension = name.match(fileName)?.[1] as Extension | undefined;
  const bytes =
    extension && (await readFile(/* turbopackIgnore: true */ fileAt(name)).catch(() => null));
  if (!bytes) throw notFound("Photo");
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": types[extension],
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
