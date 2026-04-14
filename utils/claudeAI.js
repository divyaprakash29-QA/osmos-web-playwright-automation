import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

/**
 * Send a message to Claude AI and get a response.
 * @param {string} prompt - The user prompt to send.
 * @param {object} [options] - Optional settings.
 * @param {string} [options.model] - Model ID (default: claude-sonnet-4-20250514).
 * @param {number} [options.maxTokens] - Max tokens in response (default: 1024).
 * @param {string} [options.systemPrompt] - Optional system prompt.
 * @returns {Promise<string>} The text response from Claude.
 */
export async function askClaude(prompt, options = {}) {
  const {
    model = 'claude-sonnet-4-20250514',
    maxTokens = 1024,
    systemPrompt,
  } = options;

  const messageParams = {
    model,
    max_tokens: maxTokens,
    messages: [{ role: 'user', content: prompt }],
  };

  if (systemPrompt) {
    messageParams.system = systemPrompt;
  }

  const response = await client.messages.create(messageParams);
  return response.content[0].text;
}
