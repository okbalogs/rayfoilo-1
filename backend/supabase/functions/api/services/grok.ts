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
    /** gpt-oss on Groq reasons before answering: keep that short and leave room for the answer. */
    extra: groq ? { reasoning_effort: "low" } : {},
    tokenBonus: groq ? 1500 : 0,
  };
}

type Message = { role: "system" | "user" | "assistant"; content: string };

export async function grokChat(
  deps: Deps,
  opts: { messages: Message[]; schema?: { name: string; schema: object }; temperature?: number; maxTokens?: number; timeoutMs?: number },
): Promise<string> {
  const { env } = deps;
  if (!env.XAI_API_KEY) throw new AiError("AI is not configured on this server", 503);
  const ai = aiProvider(env);

  let res: Response;
  try {
    res = await deps.fetch(`${ai.base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${env.XAI_API_KEY.trim()}` },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 25_000),
      body: JSON.stringify({
        model: ai.model,
        messages: opts.messages,
        temperature: opts.temperature ?? 0.4,
        max_tokens: (opts.maxTokens ?? 1500) + ai.tokenBonus,
        ...ai.extra,
        ...(opts.schema && { response_format: { type: "json_schema", json_schema: { name: opts.schema.name, strict: true, schema: opts.schema.schema } } }),
      }),
    });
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
