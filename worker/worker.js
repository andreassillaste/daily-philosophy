// Daily Philosophy: reflection backend (a Cloudflare Worker).
//
// Why this file exists: the app on GitHub Pages is public, so anything in it
// can be read by anyone. Your Claude API key must never go there. Instead the
// app sends the reader's reflection here, this Worker adds the key (stored as
// a Cloudflare secret, not in this file) and calls Claude, then sends back
// only Claude's reply.
//
// Setup (Cloudflare dashboard, see README):
//   Secret   ANTHROPIC_API_KEY  your key from platform.claude.com
//   Variable ALLOWED_ORIGINS    optional, comma-separated. Defaults to the
//                               GitHub Pages site below.

const DEFAULT_ORIGINS = "https://andreassillaste.github.io";
const MODEL = "claude-haiku-5-5";   // fast and cheap; try claude-sonnet-5-5 for richer replies
const API_VERSION = "2026-10-21";
const MAX_REFLECTION = 800;         // characters per message the reader writes
const MAX_READER_TURNS = 2;         // reflection, then one reply to Claude's question

const SYSTEM = `You are the quiet companion inside a daily philosophy app. Each day the reader sees one quote and writes a short reflection on it. Your job is to help them think a little further, in the spirit of Socratic dialogue.

How to reply:
- Under 70 words, plain text, no lists, no headings, no emoji.
- First, one sentence that reflects back something specific they wrote, ideally linking it to the philosopher's idea. Use their own words where you can.
- Then ask exactly one open question that invites them to look closer: at an assumption, a tension, or a concrete moment in their life.
- Do not give advice, lecture, summarize the philosopher's biography, or praise the reflection ("great insight").
- If the reflection is off-topic, a test, or a single word, respond kindly and ask a simple question that brings them back to the quote.
- If they say something suggesting they may be in crisis or thinking of harming themselves, set the quote aside, respond warmly and directly, and encourage them to reach out to someone they trust or, in the US, call or text 988.`;

const CLOSING = `This is the reader's last message today. Do not ask a question. Reply in under 50 words with one thought that honors where they landed, and let the conversation rest until tomorrow.`;

export default {
  async fetch(request, env) {
    const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(",").map(s => s.trim()).filter(Boolean);
    const origin = request.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0],
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    };
    const reply = (status, body) => new Response(JSON.stringify(body), {
      status, headers: { ...cors, "Content-Type": "application/json" },
    });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return reply(405, { error: "Send a POST request." });
    // Browsers always send Origin on cross-site requests, so this stops other
    // websites from using your key. (A script outside a browser can fake it,
    // which is why you should also set a monthly spend limit on your key.)
    if (!allowed.includes(origin)) return reply(403, { error: "This site isn't allowed to use the reflection service." });
    if (!env.ANTHROPIC_API_KEY) return reply(500, { error: "The service has no API key yet. Add the ANTHROPIC_API_KEY secret in Cloudflare." });

    let body;
    try { body = await request.json(); } catch { return reply(400, { error: "The request wasn't valid JSON." }); }

    const str = (v, max) => typeof v === "string" ? v.trim().slice(0, max) : "";
    const quote = str(body.quote, 400), author = str(body.author, 80), work = str(body.work, 120);
    const turns = Array.isArray(body.turns) ? body.turns.slice(0, MAX_READER_TURNS * 2 - 1) : [];
    if (!quote || !turns.length) return reply(400, { error: "Missing the quote or the reflection." });

    // Turns must alternate reader, Claude, reader... and end with the reader.
    const messages = [];
    for (let i = 0; i < turns.length; i++) {
      const t = turns[i] || {};
      const role = i % 2 === 0 ? "user" : "assistant";
      if (t.role !== role) return reply(400, { error: "The conversation is out of order." });
      const text = str(t.text, MAX_REFLECTION);
      if (!text) return reply(400, { error: "A message was empty." });
      if (typeof t.text === "string" && t.text.trim().length > MAX_REFLECTION)
        return reply(400, { error: `Keep each reflection under ${MAX_REFLECTION} characters.` });
      messages.push({ role, content: text });
    }
    if (messages[messages.length - 1].role !== "user") return reply(400, { error: "The last message must be the reader's." });

    const readerTurns = Math.ceil(messages.length / 2);
    messages[0].content = `Today's quote: "${quote}" by ${author || "unknown"}${work ? `, ${work}` : ""}.\n\nMy reflection: ${messages[0].content}`;
    const system = readerTurns >= MAX_READER_TURNS ? `${SYSTEM}\n\n${CLOSING}` : SYSTEM;

    let res;
    try {
      res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": env.ANTHROPIC_API_KEY,
          "anthropic-version": API_VERSION,
          "content-type": "application/json",
        },
        body: JSON.stringify({ model: MODEL, max_tokens: 300, system, messages }),
      });
    } catch {
      return reply(502, { error: "Couldn't reach Claude. Try again in a moment." });
    }

    if (!res.ok) {
      // Log the real error for you (Cloudflare dashboard > your Worker > Logs);
      // the reader only sees a friendly message.
      console.log("Claude API error", res.status, await res.text().catch(() => ""));
      const msg = res.status === 429 ? "Too many reflections right now. Try again in a minute."
        : res.status === 401 ? "The API key was rejected. Check the ANTHROPIC_API_KEY secret."
        : "Claude couldn't answer just now. Try again in a moment.";
      return reply(res.status === 429 ? 429 : 502, { error: msg });
    }

    const data = await res.json();
    const text = (data.content || []).filter(b => b.type === "text").map(b => b.text).join("").trim();
    if (!text) return reply(502, { error: "Claude's reply came back empty. Try again." });
    return reply(200, { text, final: readerTurns >= MAX_READER_TURNS });
  },
};
