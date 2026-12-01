// The exam domains, as `src/content/domains.ts` names them; `bank.test.ts` pins the two together.
export const bankDomains = ['medications', 'federal', 'safety', 'orderEntry'] as const;
export type BankDomain = (typeof bankDomains)[number];

export const domainNames: Record<BankDomain, string> = {
  medications: 'Medications',
  federal: 'Federal Requirements',
  safety: 'Patient Safety and Quality Assurance',
  orderEntry: 'Order Entry and Processing',
};

// One stretch of a primary source, exactly as the model is shown it.
export type Passage = {
  domain: BankDomain;
  sourceTitle: string;
  sourceUrl: string;
  // Which edition was fetched, so a reader can find the same text if the page has since changed.
  sourceVersion: string | null;
  heading: string;
  text: string;
};

// A question as the writer returns it, before any check.
export type Draft = {
  stem: string;
  choices: string[];
  answer: number;
  explanation: string;
  quote: string;
};

export type Usage = { inputTokens: number; outputTokens: number };

export const noUsage: Usage = { inputTokens: 0, outputTokens: 0 };

export function addUsage(a: Usage, b: Usage): Usage {
  return { inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens };
}
