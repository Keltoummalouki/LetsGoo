import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import * as photosRoute from "@/app/api/admin/photos/route";
import * as uploadsRoute from "@/app/uploads/[name]/route";
import { maxPhotoBytes, savePhoto } from "@/server/photos";
import { member, site, type Member } from "./helpers";

const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
let folder: string;
let admin: Member;
beforeAll(async () => {
  folder = process.env.UPLOADS_DIR = await mkdtemp(join(tmpdir(), "letsgoo-photos-"));
  admin = await member({ admin: true });
});
afterAll(() => rm(folder, { recursive: true, force: true }));

const upload = async (body: Uint8Array, as?: Member) => {
  const response = await photosRoute.POST(
    new Request(`${site}/api/admin/photos`, {
      method: "POST",
      headers: { origin: site, host: "localhost:3000", cookie: as?.cookie ?? "", "content-type": "image/png" },
      body: new Blob([new Uint8Array(body)]),
    }),
    { params: Promise.resolve({}) },
  );
  return { status: response.status, data: await response.json() };
};
const read = (name: string) =>
  uploadsRoute.GET(new Request(`${site}/uploads/${name}`), { params: Promise.resolve({ name }) });

test("only administrators upload, and only real photos", async () => {
  expect((await upload(png)).status).toBe(401);
  expect((await upload(png, await member())).status).toBe(403);
  const page = new TextEncoder().encode("<svg onload=alert(1)>");
  expect((await upload(page, admin)).status).toBe(415);
  expect((await upload(new Uint8Array(maxPhotoBytes + 1), admin)).status).toBe(413);
  expect(await readdir(folder)).toEqual([]);
});

test("an uploaded photo can be seen, and nothing else on the disk", async () => {
  const { status, data } = await upload(png, admin);
  expect(status).toBe(200);
  const photo = await read(data.url.replace("/uploads/", ""));
  expect(photo.headers.get("content-type")).toBe("image/png");
  expect(new Uint8Array(await photo.arrayBuffer())).toEqual(png);
  for (const name of ["../package.json", "..%2F.env", `${crypto.randomUUID()}.png`, "a.png"])
    expect((await read(name)).status).toBe(404);
});

test("with storage set up, photos go there with a signed request", async () => {
  vi.resetModules();
  Object.assign(process.env, {
    S3_ENDPOINT: "https://storage.test/",
    S3_BUCKET: "photos",
    S3_ACCESS_KEY_ID: "id",
    S3_SECRET_ACCESS_KEY: "secret",
    NEXT_PUBLIC_PHOTOS_URL: "https://photos.example.com",
  });
  const { savePhoto: save } = await import("@/server/photos");
  const sent: Request[] = [];
  vi.stubGlobal("fetch", async (input: Request, init?: RequestInit) => {
    sent.push(new Request(input, init));
    return new Response("");
  });
  const { url } = await save(new Request(site, { method: "POST", body: new Blob([png]) }));
  vi.unstubAllGlobals();
  expect(url).toMatch(/^https:\/\/photos\.example\.com\/[0-9a-f-]{36}\.png$/);
  expect(sent[0].method).toBe("PUT");
  expect(sent[0].url).toMatch(/^https:\/\/storage\.test\/photos\//);
  expect(sent[0].headers.get("authorization")).toContain("Credential=id/");
  expect(sent[0].headers.get("authorization")).not.toContain("secret");
});

test("a live site without storage says so instead of losing photos", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("UPLOADS_DIR", "");
  const request = new Request(site, { method: "POST", body: new Blob([png]) });
  await expect(savePhoto(request)).rejects.toMatchObject({ status: 503 });
  vi.unstubAllEnvs();
});
