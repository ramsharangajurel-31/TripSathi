// Checks the AI settings in .env with one tiny request and prints what the
// provider answers. It never prints the key.
//   node scripts/testAi.js
import "dotenv/config";

const baseUrl = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
const model = process.env.AI_MODEL || "gpt-4o-mini";
const key = process.env.AI_API_KEY || "";

console.log("URL   :", `${baseUrl}/chat/completions`);
console.log("Model :", model);
console.log("Key   :", key ? `${key.length} characters, starts with "${key.slice(0, 3)}"` : "MISSING");

const listOnly = process.argv.includes("--models");

try {
  const response = listOnly ? { status: 404, text: async () => "(listing models only)" } : await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, max_tokens: 20, messages: [{ role: "user", content: "Say hello in one word." }] }),
    signal: AbortSignal.timeout(20000),
  });
  const text = await response.text();
  console.log("Status:", response.status);
  console.log("Answer:", text.slice(0, 600).replaceAll(key, "[key]"));

  if (response.status === 404) {
    // Wrong model name: ask the provider which models this key can use.
    const list = await fetch(`${baseUrl}/models`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20000) });
    if (list.ok) {
      const data = await list.json();
      const ids = (data.data || data.models || []).map((item) => String(item.id || item.name || "").replace(/^models\//, "")).filter(Boolean).sort();
      console.log("\nModels you can use (copy one into AI_MODEL):");
      const skip = /whisper|tts|guard|embed|safeguard|orpheus|playai|moderation|image|vision-preview/i;
      for (const id of ids.filter((x) => !skip.test(x))) console.log("  ", id);
    } else {
      console.log("Could not get the model list (status " + list.status + ").");
    }
  }
} catch (error) {
  console.log("Could not reach the provider:", error.message);
}
