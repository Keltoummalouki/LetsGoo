import "server-only";
import { z } from "zod";

const optional = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined);
const schema = z
  .object({
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    // Signs sessions. Changing it signs everyone out.
    BETTER_AUTH_SECRET: z.string().min(32),
    // The address people open, such as http://localhost:3000.
    BETTER_AUTH_URL: z.url({ protocol: /^https?$/ }),
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    RESEND_API_KEY: optional,
    EMAIL_FROM: optional,
    // Lets the scheduler start the daily jobs.
    CRON_SECRET: optional,
    // Uploaded photos. Any storage that speaks S3 works, such as Cloudflare R2.
    S3_ENDPOINT: optional,
    S3_BUCKET: optional,
    S3_ACCESS_KEY_ID: optional,
    S3_SECRET_ACCESS_KEY: optional,
    S3_REGION: optional,
    // Where people see the stored photos.
    NEXT_PUBLIC_PHOTOS_URL: optional,
  })
  .refine((env) => !env.GOOGLE_CLIENT_ID === !env.GOOGLE_CLIENT_SECRET, {
    path: ["GOOGLE_CLIENT_SECRET"],
    error: "Set both Google values, or neither.",
  })
  .refine((env) => !env.CRON_SECRET || env.CRON_SECRET.length >= 16, {
    path: ["CRON_SECRET"],
    error: "Use at least 16 characters.",
  })
  .refine((env) => !env.RESEND_API_KEY === !env.EMAIL_FROM, {
    path: ["EMAIL_FROM"],
    error: "Set both email values, or neither.",
  })
  .refine(
    (env) => {
      const set = [
        env.S3_ENDPOINT,
        env.S3_BUCKET,
        env.S3_ACCESS_KEY_ID,
        env.S3_SECRET_ACCESS_KEY,
        env.NEXT_PUBLIC_PHOTOS_URL,
      ].filter(Boolean);
      return set.length === 0 || set.length === 5;
    },
    { path: ["S3_ENDPOINT"], error: "Set every photo storage value, or none." },
  );
export type Env = z.infer<typeof schema>;

export function readEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  // Names only: values are secrets.
  const problems = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  throw new Error(`The backend settings are incomplete.\n${problems.join("\n")}`);
}
// Read on first use, so the site still builds before the backend is set up.
let current: Env | undefined;
export const env = () => (current ??= readEnv(process.env));
