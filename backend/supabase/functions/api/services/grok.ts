import type { Deps } from "../context.ts";

/*
 * xAI Grok through its OpenAI-compatible Chat Completions API.
 * The key stays on this server; the app never sees it.
 */
export class AiError extends Error {
  constructor(
    message: string,
    public status = 502,
  ) {
    super(message);
  }
}

/**
 * Which AI service the key belongs to. xAI keys start with "xai-"; Groq keys (a different
 * company with OpenAI-compatible endpoints) start with "gsk_". Both take the same request.
 */
export function aiProvider(env: Deps["env"]) {
  const groq = (env.XAI_API_KEY ?? "").trim().startsWith("gsk_");
  return {
    name: groq ? "Groq" : "Grok",
    base: (env.XAI_API_BASE ?? (groq ? "https://api.groq.com/openai/v1" : "https://api.x.ai/v1")).replace(/\/$/, ""),
    model: env.XAI_MODEL ?? (groq ? "openai/gpt-oss-120b" : "grok-4-1-fast-non-reasoning"),
    /** Groq rate-limits each model separately: when the main one is busy, a smaller one answers. */
    fallbackModel: groq && !env.XAI_MODEL ? "openai/gpt-oss-20b" : null,
    /** gpt-oss on Groq reasons before answering: keep that short and leave room for the answer. */
    extra: groq ? { reasoning_effort: "low" } : {},
    tokenBonus: groq ? 1500 : 0,
  };
}

type Message = { role: "system" | "user" | "assistant"; content: string };

export async function grokChat(
  deps: Deps,
  opts: { messages: Message[]; schema?: { name: string; schema: object }; temperature?: number; maxTokens?: number; timeoutMs?: number; reasoning?: "low" | "medium" },
): Promise<string> {
  const { env } = deps;
  const key = env.XAI_API_KEY?.trim();
  if (!key) throw new AiError("AI is not configured on this server", 503);
  const ai = aiProvider(env);

  let messages = opts.messages;
  let model = ai.model;
  const call = (responseFormat: object | undefined) =>
    deps.fetch(`${ai.base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 25_000),
      body: JSON.stringify({
        model,
        messages,
        temperature: opts.temperature ?? 0.4,
        max_tokens: (opts.maxTokens ?? 1500) + ai.tokenBonus,
        ...ai.extra,
        ...(opts.reasoning && "reasoning_effort" in ai.extra && { reasoning_effort: opts.reasoning }),
        ...(responseFormat && { response_format: responseFormat }),
      }),
    });
  const strict = opts.schema && { type: "json_schema", json_schema: { name: opts.schema.name, strict: true, schema: opts.schema.schema } };

  let res: Response;
  try {
    res = await call(strict);
    // Rate-limited: try the fallback model once, or wait briefly if the provider says it's short.
    if (res.status === 429) {
      const wait = Number(res.headers.get("retry-after"));
      if (ai.fallbackModel) {
        console.warn(`${ai.name}: ${model} is rate-limited, using ${ai.fallbackModel}`);
        model = ai.fallbackModel;
        res = await call(strict);
      } else if (wait > 0 && wait <= 4) {
        await new Promise((r) => setTimeout(r, wait * 1000));
        res = await call(strict);
      }
    }
    // The model wrote JSON that didn't fit the schema exactly: ask once more in plain JSON mode,
    // with the schema spelled out. Our own validation runs on the answer either way.
    if (strict && res.status === 400) {
      const detail = await res.clone().text().catch(() => "");
      if (detail.includes("json_validate_failed")) {
        console.warn(`${ai.name}: schema validation failed, retrying in JSON mode`);
        messages = [...messages, { role: "system", content: `Answer with one JSON object that matches this JSON schema exactly:\n${JSON.stringify(opts.schema!.schema)}` }];
        res = await call({ type: "json_object" });
      }
    }
  } catch (e) {
    throw new AiError(e instanceof Error && e.name === "TimeoutError" ? `${ai.name} took too long to answer` : `Could not reach ${ai.name}`, 504);
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error(`${ai.name} error`, res.status, detail.slice(0, 2000));
    let reason = "";
    try {
      reason = String((JSON.parse(detail) as { error?: { message?: string; code?: string } }).error?.code ?? "");
    } catch {
      /* not JSON */
    }
    throw new AiError(res.status === 429 ? `${ai.name} is busy right now` : `${ai.name} returned ${res.status}${reason ? ` (${reason.slice(0, 60)})` : ""}`, res.status === 429 ? 503 : 502);
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string | null; refusal?: string | null } }[] };
  const msg = data.choices?.[0]?.message;
  if (msg?.refusal) throw new AiError(`${ai.name} declined this request`);
  const text = msg?.content?.trim();
  if (!text) throw new AiError(`${ai.name} returned an empty answer`);
  return text;
}
