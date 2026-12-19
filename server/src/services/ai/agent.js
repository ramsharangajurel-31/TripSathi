// The tool loop for the trip assistant. The model may ask for tools; this code
// decides what actually runs. The model never gets more than the tools it was
// given, never runs more than MAX_TOOL_CALLS of them, and tool errors are
// returned to it as plain text, not thrown.
//
//   runAgent({ system, messages, tools, executeTool, step })
//     step(  { system, messages, tools } )  -> { text, toolCalls }   (callModelStep, or a fake in tests)
//     executeTool(name, args)               -> any JSON-able result, or throws ToolError
//
// Resolves to { text, toolsUsed: [name], truncated }.

export const MAX_TOOL_CALLS = 3;
export const MAX_TOOL_RESULT_CHARS = 6000;

export class ToolError extends Error {
  constructor(message) {
    super(message);
    this.name = "ToolError";
  }
}

const asText = (value) => {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > MAX_TOOL_RESULT_CHARS ? `${text.slice(0, MAX_TOOL_RESULT_CHARS)}…[shortened]` : text;
};

export async function runAgent({ system, messages, tools, executeTool, step, maxToolCalls = MAX_TOOL_CALLS }) {
  const known = new Set(tools.map((tool) => tool.name));
  const conversation = [...messages];
  const toolsUsed = [];
  let used = 0;

  for (;;) {
    const allowTools = used < maxToolCalls;
    const answer = await step({ system, messages: conversation, tools: allowTools ? tools : [] });

    if (!answer.toolCalls?.length || !allowTools) {
      return { text: answer.text || "", toolsUsed, truncated: Boolean(answer.toolCalls?.length) && !allowTools };
    }

    // Only as many calls as the budget allows; the rest are ignored.
    const calls = answer.toolCalls.slice(0, maxToolCalls - used);
    conversation.push({ role: "assistant", content: answer.text, toolCalls: calls });

    for (const call of calls) {
      used += 1;
      let content;
      if (!known.has(call.name)) {
        content = "Error: that tool does not exist.";
      } else {
        try {
          content = asText(await executeTool(call.name, call.args ?? {}));
          toolsUsed.push(call.name);
        } catch (error) {
          content = `Error: ${error instanceof ToolError ? error.message : "that information is not available right now."}`;
        }
      }
      conversation.push({ role: "tool", toolCallId: call.id, name: call.name, content });
    }
  }
}
