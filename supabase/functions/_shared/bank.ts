// The exam domains, as `src/content/domains.ts` names them; `bank.test.ts` pins the two together.
export const bankDomains = ['medications', 'federal', 'safety', 'orderEntry'] as const;
export type BankDomain = (typeof bankDomains)[number];

export const domainNames: Record<BankDomain, string> = {
  medications: 'Medications',
  federal: 'Federal Requirements',
  safety: 'Patient Safety and Quality Assurance',
  orderEntry: 'Order Entry and Processing',
};

// What each domain covers, in our own words, from the PTCE content outline effective 2026-01-06: the same
// edition as the weights in `src/content/domains.ts`. A new outline changes both.
export const domainAsks: Record<BankDomain, string> = {
  medications:
    'generic names, brand names and drug classes; therapeutic duplication; common or life-threatening interactions and contraindications (with another drug, a supplement, a lab test, food or a disease); strengths, doses, dosage forms, routes, special handling, directions for use and how long a therapy lasts; common or severe side effects, adverse effects and allergies; what a drug is used for; stability (such as oral suspensions, insulins, reconstituted products, injectables and vaccines); proper storage (temperature, light, restricted access)',
  federal:
    'federal rules for storing, handling and disposing of hazardous and non-hazardous drugs and waste; controlled substance prescriptions (new, refill, transfer) and the DEA schedules; receiving, storing, ordering, labelling, dispensing, returning, taking back, destroying and reporting the loss or theft of controlled substances; restricted drug programs such as pseudoephedrine limits and REMS; FDA recall requirements; tracking, tracing and quarantining products under the Drug Supply Chain Security Act',
  safety:
    'high-alert and look-alike, sound-alike drugs; error prevention such as matching the order to the right patient, tall man lettering, separating stock, leading and trailing zeros, barcodes and limiting error-prone abbreviations; situations a technician must hand to the pharmacist (drug utilisation review, adverse events, over-the-counter advice, therapeutic substitution, misuse, adherence, care after a vaccination, allergies, interactions); reporting errors, adverse effects and near misses (such as MedWatch, VAERS, root cause analysis and quality improvement); kinds of prescription error (wrong dose, quantity, patient, drug or route); infection prevention and cleaning (handwashing, protective equipment, cleaning trays, counters and equipment)',
  orderEntry:
    'calculations (days supply, quantity, dose, concentration, dilution, ratios, proportions, conversions); sig codes, abbreviations, Roman numerals, symbols and medical terms; equipment and supplies for giving a drug (such as diabetic supplies, spacers, oral and injectable syringes, nebulisers and vaccination supplies); what lot numbers, expiry dates and NDC numbers are for and how they are read; identifying and returning dispensable, undispensable and expired stock (credit returns, return to stock, reverse distribution)',
};

// A question the bank already holds: its stem and the text of its answer.
export type Known = { stem: string; answer: string };

// The most questions one source may hold: all of them are shown to the same-fact check, so past this none is added.
export const SOURCE_LIMIT = 200;
// The most a domain may hold, whatever the setting: every one of them is shown to that check too.
export const DOMAIN_LIMIT = 1000;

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
  // A calculation question's arithmetic, such as "20 * 15 / 3". Checked, then left behind: the bank does not store it.
  sum?: string;
};

export type Usage = { inputTokens: number; outputTokens: number };

export const noUsage: Usage = { inputTokens: 0, outputTokens: 0 };

export function addUsage(a: Usage, b: Usage): Usage {
  return { inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens };
}
