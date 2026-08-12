export const aiProviders = {
  openai: {
    label: "OpenAI",
    url: "https://api.openai.com/v1/chat/completions",
    defaultModel: "gpt-4.1-mini",
    supportsJsonSchema: true,
  },
  deepseek: {
    label: "DeepSeek",
    url: "https://api.deepseek.com/chat/completions",
    defaultModel: "deepseek-chat",
    supportsJsonSchema: false,
  },
  kimi: {
    label: "Kimi",
    url: "https://api.moonshot.cn/v1/chat/completions",
    defaultModel: "kimi-k3",
    supportsJsonSchema: true,
  },
} as const;

export type AIProvider = keyof typeof aiProviders;

export function getProvider(value: string | null) {
  const id: AIProvider =
    value && value in aiProviders ? (value as AIProvider) : "openai";
  return { id, ...aiProviders[id] };
}
