import { z } from "zod";

/*
 * Configuration. SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are
 * provided by Supabase automatically; set the rest with `supabase secrets set`.
 * A missing XAI or Paystack key turns that feature off (the app falls back).
 */
const list = z
  .string()
  .optional()
  .transform((s) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : []));

const schema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  /** The website: Paystack returns customers to $APP_URL/billing; allowed by CORS. */
  APP_URL: z.string().url().default("http://localhost:3000"),
  /** Extra browser origins, comma-separated. The Capacitor app's origins are always allowed. */
  CORS_ORIGINS: list,

  XAI_API_KEY: z.string().optional(),
  /** Optional overrides. Defaults depend on the key: xAI Grok, or Groq for gsk_ keys (services/grok.ts). */
  XAI_MODEL: z.string().optional(),
  XAI_API_BASE: z.string().url().optional(),

  PAYSTACK_SECRET_KEY: z.string().optional(),
  PAYSTACK_API_BASE: z.string().url().default("https://api.paystack.co"),
  PAYSTACK_PLAN_SENIOR: z.string().optional(),
  PAYSTACK_PLAN_MANAGER: z.string().optional(),
  PAYSTACK_PLAN_PARTNER: z.string().optional(),

  FX_RATES_URL: z.string().url().default("https://open.er-api.com/v6/latest/USD"),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: Record<string, string | undefined>): Env {
  // Treat empty strings as unset (secrets can't always be deleted).
  const clean = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== undefined && v !== ""));
  const parsed = schema.safeParse(clean);
  if (!parsed.success) throw new Error(`Invalid environment:\n${parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  return parsed.data;
}
