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
  })
  .refine((env) => !env.GOOGLE_CLIENT_ID === !env.GOOGLE_CLIENT_SECRET, {
    path: ["GOOGLE_CLIENT_SECRET"],
    error: "Set both Google values, or neither.",
  })
  .refine((env) => !env.RESEND_API_KEY === !env.EMAIL_FROM, {
    path: ["EMAIL_FROM"],
    error: "Set both email values, or neither.",
  });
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
