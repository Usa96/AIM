// One question to Claude that comes back as JSON in the shape of `schema`.
const URL_ = 'https://api.anthropic.com/v1/messages';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class ClaudeError extends Error {}

const reason = (status, data) => {
  const said = String(data?.error?.message || '').slice(0, 200);
  if (status === 401) return 'Claude refused the API key. Check ANTHROPIC_API_KEY in Vercel.';
  if (/credit|billing/i.test(said)) return `No API credit left: ${said}`;
  return `Claude answered with an error (${status}). ${said}`.trim();
};

export async function askClaude({ env, fetch, pause = wait }, { system, content, schema, effort = 'medium', ms = 120000 }) {
  const body = JSON.stringify({
    model: env.LESSON_MODEL || 'claude-opus-5-6', max_tokens: 16000, system,
    messages: [{ role: 'user', content }],
    output_config: { effort, format: { type: 'json_schema', schema } },
  });
  for (let go = 1; ; go += 1) {
    let r;
    try {
      r = await fetch(URL_, {
        method: 'POST', signal: AbortSignal.timeout(ms), body,
        headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2026-10-21' },
      });
    } catch (e) {
      throw new ClaudeError(e.name === 'TimeoutError' ? 'Claude took too long to answer.' : 'Claude could not be reached.');
    }
    const data = await r.json().catch(() => null);
    if (!r.ok) {
      if (go === 1 && (r.status === 429 || r.status >= 500)) { await pause(5000); continue; }
      throw new ClaudeError(reason(r.status, data));
    }
    if (data?.stop_reason !== 'end_turn') throw new ClaudeError(`Claude stopped early (${data?.stop_reason}).`);
    const text = data.content?.filter((b) => b.type === 'text').map((b) => b.text).join('');
    try {
      return { value: JSON.parse(text), used: { in: data.usage?.input_tokens || 0, out: data.usage?.output_tokens || 0 } };
    } catch {
      throw new ClaudeError('Claude sent an answer that could not be read.');
    }
  }
}
