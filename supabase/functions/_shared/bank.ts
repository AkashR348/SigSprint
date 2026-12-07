// The exam domains, as `src/content/domains.ts` names them; `bank.test.ts` pins the two together.
export const bankDomains = ['medications', 'federal', 'safety', 'orderEntry'] as const;
export type BankDomain = (typeof bankDomains)[number];

export const domainNames: Record<BankDomain, string> = {
  medications: 'Medications',
  federal: 'Federal Requirements',
  safety: 'Patient Safety and Quality Assurance',
  orderEntry: 'Order Entry and Processing',
};

// What the PTCB's content outline lists under each domain: what a question there may test.
export const domainAsks: Record<BankDomain, string> = {
  medications:
    'generic and brand names and drug classes; therapeutic equivalence; common and serious interactions and contraindications; strengths, doses, dosage forms, routes and directions for use; common and severe side effects and allergies; what a drug is used for; stability, storage and special handling; narrow therapeutic index drugs; incompatibilities when reconstituting or compounding non-sterile products',
  federal:
    'handling and disposal of hazardous and non-hazardous drugs and waste; controlled substance prescriptions (new, refill, transfer) and the DEA schedules; receiving, storing, ordering, labelling, dispensing, returning, taking back and reporting the loss or theft of controlled substances; restricted drug programs such as pseudoephedrine limits and REMS; FDA recall classes and requirements',
  safety:
    'high-alert and look-alike, sound-alike drugs; error prevention such as tall man lettering, leading and trailing zeros, separating stock, barcodes and avoiding error-prone abbreviations; situations a technician must hand to the pharmacist (drug utilisation review, adverse events, allergies, interactions, misuse, adherence, over-the-counter advice, therapeutic substitution); reporting errors and near misses (such as MedWatch and root cause analysis); kinds of prescription error; hygiene and cleaning standards',
  orderEntry:
    'compounding non-sterile products; calculations (days supply, quantity, dose, concentration, dilution, ratios, proportions, alligation, conversions); sig codes, abbreviations, symbols and medical terms; equipment and supplies for giving a drug (such as spacers, oral syringes, pen needles); what lot numbers, expiry dates and the parts of an NDC are for; identifying and returning expired, recalled or undispensable stock',
};

// A question the bank already holds from the same source: its stem and the text of its answer.
export type Known = { stem: string; answer: string };

// The most questions one source may hold: all of them are shown to the same-fact check, so past this none is added.
export const SOURCE_LIMIT = 200;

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
