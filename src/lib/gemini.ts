import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

export async function runAiAssistant(params: {
  prompt: string;
  mode: 'explain' | 'debug' | 'summarize' | 'resources' | 'improve_question' | 'chat';
  code?: string;
  history?: { role: 'user' | 'assistant'; text: string }[];
  communityContext?: string;
}): Promise<string> {
  const modeInstructions: Record<string, string> = {
    explain: 'Explain the programming concept clearly with concise code examples, trade-offs, and mental models.',
    debug: 'Analyze the provided code snippet, identify root causes or edge cases, explain the bug clearly, and return the corrected code.',
    summarize: 'Summarize the technical discussion into crisp bullet points: Core Problem, Key Approaches, and Actionable Takeaways.',
    resources: 'Recommend structured, high-signal learning resources, official docs, and a step-by-step practice plan.',
    improve_question: 'Rewrite and polish the user question so it is clear, reproducible, well-structured, and includes suggested technical tags.',
    chat: 'Act as a senior software engineer mentor helping a developer learn and ship clean code.',
  };

  const systemInstruction = `You are the TECHNOVA AI Engineering Mentor inside the TECHNOVA Developer Community Platform.
Task focus: ${modeInstructions[params.mode] || modeInstructions.chat}
Format cleanly in plain Markdown with fenced code blocks where helpful. Keep explanations practical, accurate, and concise.
${params.communityContext ? `\nRelevant community discussions:\n${params.communityContext}` : ''}`;

  const promptParts: string[] = [params.prompt];
  if (params.code && params.code.trim()) {
    promptParts.push(`\n\`\`\`\n${params.code.trim()}\n\`\`\``);
  }
  const userMessage = promptParts.join('\n');

  const input =
    params.history && params.history.length > 0
      ? [
          ...params.history.slice(-8).map((h) => ({
            type: 'user_input' as const,
            content: [{ type: 'text' as const, text: `${h.role === 'assistant' ? '[Assistant previous reply]: ' : ''}${h.text}` }],
          })),
          { type: 'user_input' as const, content: [{ type: 'text' as const, text: userMessage }] },
        ]
      : userMessage;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input,
    system_instruction: systemInstruction,
    store: false,
  });

  return interaction.output_text || 'I could not generate a response for that request. Please try rephrasing.';
}
