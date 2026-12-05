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

type Message = { role: "system" | "user" | "assistant"; content: string };

export async function grokChat(
  deps: Deps,
  opts: { messages: Message[]; schema?: { name: string; schema: object }; temperature?: number; maxTokens?: number; timeoutMs?: number },
): Promise<string> {
  const { env } = deps;
  if (!env.XAI_API_KEY) throw new AiError("Grok is not configured on this server", 503);

  let res: Response;
  try {
    res = await deps.fetch(`${env.XAI_API_BASE.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${env.XAI_API_KEY}` },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 25_000),
      body: JSON.stringify({
        model: env.XAI_MODEL,
        messages: opts.messages,
        temperature: opts.temperature ?? 0.4,
        max_tokens: opts.maxTokens ?? 1500,
        ...(opts.schema && { response_format: { type: "json_schema", json_schema: { name: opts.schema.name, strict: true, schema: opts.schema.schema } } }),
      }),
    });
  } catch (e) {
    throw new AiError(e instanceof Error && e.name === "TimeoutError" ? "Grok took too long to answer" : "Could not reach Grok", 504);
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("Grok error", res.status, detail.slice(0, 500));
    throw new AiError(res.status === 429 ? "Grok is busy right now" : `Grok returned ${res.status}`, res.status === 429 ? 503 : 502);
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string | null; refusal?: string | null } }[] };
  const msg = data.choices?.[0]?.message;
  if (msg?.refusal) throw new AiError("Grok declined this request");
  const text = msg?.content?.trim();
  if (!text) throw new AiError("Grok returned an empty answer");
  return text;
}
