import type { BankDomain, Passage } from './bank.ts';
import { UNSEEN } from './check.ts';

// Rule 7: every source is a primary one. `sources.test.ts` pins each label to its drug card, or to
// the list approved without one (`card: false`).
// Glucophage and Flomax are not here: DailyMed serves no XML for the brand's own label of either.
// `was`: set ids the label was filed under before; the bank still holds questions that cite their pages.
export const labels: readonly { brand: string; setid: string; was?: readonly string[]; card?: false }[] = [
  { brand: 'Zestril', setid: '838c2d78-d2d8-4981-9ec9-e50ef9e1a5d8' },
  { brand: 'Cozaar', setid: '9949448f-c3b9-44ee-94ed-c1aca8c90f39' },
  { brand: 'Norvasc', setid: 'abd6a2ca-40c2-485c-bc53-db1c652505ed' },
  { brand: 'Toprol-XL', setid: '991fe00b-498b-400e-9e5b-921cb07d9b2c' },
  { brand: 'Lasix', setid: '2c9b4d8f-0770-482d-a9e6-9c616a440b1a' },
  { brand: 'Lipitor', setid: 'a60cc18b-0631-4cf0-b021-9f52224ece65' },
  { brand: 'Crestor', setid: '325a5d0e-9a72-4015-9fcd-1655fb504cee' },
  { brand: 'Plavix', setid: 'de8b0b67-eb25-4684-83b5-7ad785314227', was: ['01b14603-8f29-4fa3-8d7e-9d523f802e0b'] },
  { brand: 'Eliquis', setid: 'e9481622-7cc6-418a-acb6-c5450daae9b0' },
  { brand: 'Januvia', setid: 'f85a48d0-0407-4c50-b0fa-7673a160bf01' },
  { brand: 'Lantus', setid: 'd5e07a0c-7e14-4756-9152-9fea485d654a' },
  { brand: 'Synthroid', setid: '1e11ad30-1041-4520-10b0-8f9d30d30fcc' },
  { brand: 'Prilosec', setid: 'b6761f84-53ac-4745-a8c8-1e5427d7e179' },
  { brand: 'Protonix', setid: '08098cb2-c048-4640-f387-6beec4a38936' },
  { brand: 'Zoloft', setid: 'fda754f6-d0f3-4dce-a17a-927d64f912f7' },
  { brand: 'Lexapro', setid: '13bb8267-1cab-43e5-acae-55a4d957630a' },
  { brand: 'Xanax', setid: 'bb5cf72e-3a41-41a8-9a38-80f974eca33f' },
  { brand: 'Ambien', setid: '747949c5-2c91-4909-8a07-71b6826f8e97', was: ['c36cadf4-65a4-4466-b409-c82020b42452'] },
  { brand: 'Zithromax', setid: 'db52b91e-79f7-4cc1-9564-f2eee8e31c45' },
  { brand: 'Singulair', setid: '482dcc92-b47f-4ea6-854a-f5ac2aea7842' },
  { brand: 'Ventolin HFA', setid: 'd92c5d6b-ff10-4087-36a2-1cfc464cb967' },
  { brand: 'Celebrex', setid: '2d6675e4-5859-4be2-8037-a20ce9f707aa' },
  // Read for questions though the app has no drug card for them yet. Each is its brand holder's own label.
  { brand: 'Zocor', setid: '8f55d5de-5a4f-4a39-8c84-c53976dd6af9', card: false },
  { brand: 'Diovan', setid: '5ddba454-f3e6-43c2-a7a6-58365d297213', card: false },
  { brand: 'Aldactone', setid: '0fed2822-3a03-4b64-9857-c682fcd462bc', card: false },
  { brand: 'Xarelto', setid: '10db92f9-2300-4a80-836b-673e1ae91610', card: false },
  { brand: 'Jantoven', setid: '19a69a72-ac5d-45d5-a94d-a5aaecbe4730', card: false },
  { brand: 'Glucotrol XL', setid: 'eed99b60-d043-4249-9b2a-f05e46fb588d', card: false },
  { brand: 'Jardiance', setid: 'faf3dd6a-9cd0-39c2-0d2e-232cb3f67565', card: false },
  { brand: 'Farxiga', setid: '72ad22ae-efe6-4cd6-a302-98aaee423d69', card: false },
  { brand: 'Ozempic', setid: 'adec4fd2-6858-4c99-91d4-531f5f2a2d79', card: false },
  { brand: 'Trulicity', setid: '463050bd-2b1c-40f5-b3c3-0a04bb433309', card: false },
  { brand: 'Humalog', setid: 'c8ecbd7a-0e22-4fc7-a503-faa58c1b6f3f', card: false },
  { brand: 'Basaglar', setid: '0ad21db3-2b1c-4ed9-a687-bdd6a74d0aae', card: false },
  { brand: 'Prozac', setid: 'c88f33ed-6dfb-4c5e-bc01-d8e36dd97299', card: false },
  { brand: 'Celexa', setid: '4259d9b1-de34-43a4-85a8-41dd214e9177', card: false },
  { brand: 'Effexor XR', setid: 'c848a5d8-ba94-4c84-80e3-0bf35fb8e32e', card: false },
  { brand: 'Wellbutrin XL', setid: 'a435da9d-f6e8-4ddc-897d-8cd2bf777b21', card: false },
  { brand: 'Neurontin', setid: '97935fd9-1d4a-43b6-a5d9-de994591187b', card: false },
  { brand: 'Lyrica', setid: 'd4734e7d-5079-455e-8ff5-8f4539c998a9', card: false },
  { brand: 'Lamictal', setid: 'd7e3572d-56fe-4727-2bb4-013ccca22678', card: false },
  { brand: 'Keppra', setid: '3ca9df05-a506-4ec8-a4fe-320f1219ab21', card: false },
  { brand: 'Topamax', setid: '21628112-0c47-11df-95b3-498d55d89593', card: false },
  { brand: 'Abilify', setid: 'c040bd1d-45b7-49f2-93ea-aed7220b30ac', card: false },
  { brand: 'Concerta', setid: '1a88218c-5b18-4220-8f56-526de1a276cd', card: false },
  { brand: 'Vyvanse', setid: '704e4378-ca83-445c-8b45-3cfa51c1ecad', card: false },
  { brand: 'Cipro', setid: '888dc7f9-ad9c-4c00-8d50-8ddfd9bd27c0', card: false },
  { brand: 'Valtrex', setid: 'f8e0d8f8-cb73-4206-a484-88f5c4fbd719', card: false },
  { brand: 'Advair Diskus', setid: '4eeb5f6a-593f-4a9e-9692-adefa2caf8fc', card: false },
  { brand: 'Symbicort', setid: 'fafa4cf1-99c2-43d5-73ad-51f256de3be0', card: false },
  { brand: 'Spiriva HandiHaler', setid: '820839ef-e53d-47e8-a3b9-d911ff92e6a9', card: false },
  { brand: 'Pepcid', setid: 'a06502d9-7903-4f37-833e-e5763d502def', card: false },
  { brand: 'Nexium', setid: 'f4853677-1622-4037-688b-fdf533a11d96', card: false },
  { brand: 'Fosamax', setid: '14e931fd-2c5f-4d90-b7db-5980706f4a56', card: false },
  { brand: 'Proscar', setid: '6f988153-fc74-4ca4-b29a-111f750c4a4b', card: false },
  { brand: 'Premarin', setid: '258e1602-a3cf-4ccc-ca80-73dbbfb812ff', card: false },
  { brand: 'Viagra', setid: '0b0be196-0c62-461c-94f4-9a35339b4501', card: false },
];

type Rule = {
  // The title of the CFR the part is in; 21 where none is given.
  title?: 16 | 29 | 40;
  part: string;
  // The one subpart read from a part whose other subparts are about something else.
  subpart?: string;
  // The one section read, asked for alone and linked to: its part is too large to fetch whole, or
  // is another domain's source under its own link.
  section?: string;
  name: string;
  chapter: 'I' | 'II' | 'XVII';
  // In the link for titles 16, 29 and 40 only: title 21's links stay short, since stored questions cite them.
  subtitle?: string;
  subchapter?: string;
  agency: 'FDA' | 'DEA' | 'CPSC' | 'EPA' | 'OSHA';
  domain: BankDomain;
  // The only sections read from a part that is mostly about something else.
  only?: readonly string[];
};

// Title 21: the DEA's rules are chapter II, the FDA's chapter I. The CPSC's are title 16, chapter II;
// the EPA's title 40, chapter I; OSHA's title 29, subtitle B, chapter XVII.
export const rules: readonly Rule[] = [
  { part: '1304', name: 'Records and Reports of Registrants', chapter: 'II', agency: 'DEA', domain: 'federal' },
  { part: '1305', name: 'Orders for Schedule I and II Controlled Substances', chapter: 'II', agency: 'DEA', domain: 'federal' },
  { part: '1306', name: 'Prescriptions', chapter: 'II', agency: 'DEA', domain: 'federal' },
  { part: '1317', name: 'Disposal', chapter: 'II', agency: 'DEA', domain: 'federal' },
  { part: '1300', name: 'Definitions', chapter: 'II', agency: 'DEA', domain: 'federal', only: ['1300.01'] },
  {
    part: '1301',
    name: 'Registration of Manufacturers, Distributors, and Dispensers of Controlled Substances',
    chapter: 'II',
    agency: 'DEA',
    domain: 'federal',
    only: ['1301.11', '1301.12', '1301.75', '1301.76', '1301.90', '1301.91', '1301.92', '1301.93'],
  },
  {
    part: '1308',
    name: 'Schedules of Controlled Substances',
    chapter: 'II',
    agency: 'DEA',
    domain: 'federal',
    only: ['1308.12', '1308.13', '1308.14', '1308.15'],
  },
  {
    part: '1311',
    name: 'Requirements for Electronic Orders and Prescriptions',
    chapter: 'II',
    agency: 'DEA',
    domain: 'federal',
    only: ['1311.100', '1311.200'],
  },
  {
    part: '1314',
    name: 'Retail Sale of Scheduled Listed Chemical Products',
    chapter: 'II',
    agency: 'DEA',
    domain: 'federal',
    only: ['1314.05', '1314.20', '1314.25', '1314.30', '1314.35'],
  },
  { part: '7', name: 'Enforcement Policy', chapter: 'I', agency: 'FDA', domain: 'federal', only: ['7.3', '7.40', '7.42', '7.49', '7.50'] },
  { part: '290', name: 'Controlled Drugs', chapter: 'I', agency: 'FDA', domain: 'federal' },
  {
    title: 16,
    part: '1700',
    name: 'Poison Prevention Packaging',
    chapter: 'II',
    subchapter: 'E',
    agency: 'CPSC',
    domain: 'federal',
    only: ['1700.1', '1700.14', '1700.15'],
  },
  {
    title: 40,
    part: '266',
    subpart: 'P',
    name: 'Hazardous Waste Pharmaceuticals',
    chapter: 'I',
    subchapter: 'I',
    agency: 'EPA',
    domain: 'federal',
    only: ['266.500', '266.505', '266.506', '266.507'],
  },
  { part: '208', name: 'Medication Guides for Prescription Drug Products', chapter: 'I', agency: 'FDA', domain: 'safety' },
  // Asked for alone so that it has a link of its own: Order Entry's questions cite part 201's.
  {
    part: '201',
    section: '201.66',
    name: 'Format and Content Requirements for Over-the-Counter (OTC) Drug Product Labeling',
    chapter: 'I',
    agency: 'FDA',
    domain: 'safety',
  },
  {
    title: 29,
    part: '1910',
    section: '1910.1030',
    name: 'Bloodborne Pathogens',
    chapter: 'XVII',
    subtitle: 'B',
    agency: 'OSHA',
    domain: 'safety',
  },
  {
    part: '207',
    name: 'Drug Listing and the National Drug Code',
    chapter: 'I',
    agency: 'FDA',
    domain: 'orderEntry',
    only: ['207.33', '207.35', '207.37'],
  },
  { part: '210', name: 'Current Good Manufacturing Practice, General', chapter: 'I', agency: 'FDA', domain: 'orderEntry', only: ['210.3'] },
  {
    part: '211',
    name: 'Current Good Manufacturing Practice for Finished Pharmaceuticals',
    chapter: 'I',
    agency: 'FDA',
    domain: 'orderEntry',
    only: ['211.130', '211.137', '211.150', '211.204'],
  },
  { part: '201', name: 'Labeling', chapter: 'I', agency: 'FDA', domain: 'orderEntry', only: ['201.2', '201.17', '201.18', '201.25'] },
  { part: '206', name: 'Imprinting of Solid Oral Dosage Form Drug Products for Human Use', chapter: 'I', agency: 'FDA', domain: 'orderEntry' },
];

// The label sections a domain is written from, by their LOINC section codes. Patient Safety has none:
// a label's warnings are adverse effects, which the outline puts under Medications. Order Entry has
// none either: a label's dosing text read as fact is a Medications question, so it is read for sums alone.
export const labelSections: Partial<Record<BankDomain, readonly string[]>> = {
  // Indications, contraindications, adverse reactions, drug interactions.
  medications: ['34067-9', '34070-3', '34084-4', '34073-7'],
};

// A calculation question is written from a label's doses alone: Dosage and Administration.
export const SUM_SECTIONS: readonly string[] = ['34068-7'];

type Page = {
  url: string;
  name: string;
  // NIOSH is part of the CDC, on its site.
  site: 'FDA' | 'CDC';
  domain: BankDomain;
  // The only headings read from a page that is mostly about something else.
  only?: readonly string[];
};

// Government pages read as HTML, for what no label or rule states.
export const pages: readonly Page[] = [
  {
    url: 'https://www.fda.gov/drugs/medication-errors-related-cder-regulated-drug-products/fda-name-differentiation-project',
    name: 'Name Differentiation Project, tall man lettering',
    site: 'FDA',
    domain: 'safety',
  },
  {
    url: 'https://www.fda.gov/safety/medwatch-fda-safety-information-and-adverse-event-reporting-program/reporting-serious-problems-fda',
    name: 'Reporting Serious Problems to FDA, MedWatch',
    site: 'FDA',
    domain: 'safety',
  },
  {
    url: 'https://www.fda.gov/safety/reporting-serious-problems-fda/what-serious-adverse-event',
    name: 'What is a Serious Adverse Event?',
    site: 'FDA',
    domain: 'safety',
  },
  {
    url: 'https://www.fda.gov/drugs/drug-safety-and-availability/medication-errors-related-cder-regulated-drug-products',
    name: 'Medication Errors Related to CDER-Regulated Drug Products',
    site: 'FDA',
    domain: 'safety',
  },
  {
    url: 'https://www.cdc.gov/clean-hands/hcp/clinical-safety/index.html',
    name: 'Hand Hygiene for Healthcare Workers',
    site: 'CDC',
    domain: 'safety',
  },
  {
    url: 'https://www.cdc.gov/vaccine-safety-systems/vaers/index.html',
    name: 'About the Vaccine Adverse Event Reporting System, VAERS',
    site: 'CDC',
    domain: 'safety',
  },
  {
    url: 'https://www.fda.gov/drugs/drug-safety-and-availability/risk-evaluation-and-mitigation-strategies-rems',
    name: 'Risk Evaluation and Mitigation Strategies | REMS',
    site: 'FDA',
    domain: 'federal',
  },
  {
    url: 'https://www.fda.gov/drugs/risk-evaluation-and-mitigation-strategies-rems/whats-rems',
    name: "What's in a REMS?",
    site: 'FDA',
    domain: 'federal',
  },
  {
    url: 'https://www.fda.gov/drugs/risk-evaluation-and-mitigation-strategies-rems/frequently-asked-questions-faqs-about-rems',
    name: 'Frequently Asked Questions (FAQs) about REMS',
    site: 'FDA',
    domain: 'federal',
  },
  {
    url: 'https://www.fda.gov/drugs/drug-supply-chain-security-act-dscsa/pharmacists-utilize-dscsa-requirements-protect-your-patients',
    name: 'Pharmacists: Utilize DSCSA Requirements to Protect Your Patients',
    site: 'FDA',
    domain: 'federal',
  },
  {
    url: 'https://www.cdc.gov/injection-safety/hcp/clinical-safety/index.html',
    name: 'Preventing Unsafe Injection Practices',
    site: 'CDC',
    domain: 'safety',
  },
  {
    url: 'https://www.cdc.gov/vaccines/hcp/administration/during.html',
    name: 'Vaccine Administration: During Vaccination',
    site: 'CDC',
    domain: 'safety',
    // The rest is routes, sites and needle charts.
    only: [
      'Vaccine Preparation',
      'Single-dose Vial (SDV)',
      'Manufacturer-Filled Syringe (MFS)',
      'Multidose Vial (MDV)',
      'Filling Syringes',
      'Remember to label each syringe with:',
    ],
  },
  {
    url: 'https://www.cdc.gov/vaccines/hcp/administration/after.html',
    name: 'Vaccine Administration: After Giving Vaccine',
    site: 'CDC',
    domain: 'safety',
  },
  {
    url: 'https://www.fda.gov/safety/reporting-serious-problems-fda/product-problems',
    name: 'Product Problems',
    site: 'FDA',
    domain: 'safety',
  },
  {
    url: 'https://www.fda.gov/drugs/drug-recalls/understanding-drug-recalls-what-know-and-what-do',
    name: 'Understanding Drug Recalls: What to Know and What to Do',
    site: 'FDA',
    domain: 'safety',
  },
  {
    url: 'https://www.fda.gov/drugs/understanding-over-counter-medicines/over-counter-drug-facts-label',
    name: 'The Over-the-Counter Drug Facts Label',
    site: 'FDA',
    domain: 'safety',
  },
  {
    url: 'https://www.cdc.gov/pinkbook/hcp/table-of-contents/chapter-5-vaccine-storage-and-handling.html',
    name: 'Chapter 5: Vaccine Storage and Handling',
    site: 'CDC',
    domain: 'safety',
    // The rest is equipment and temperatures, which the outline puts under Medications.
    only: [
      'Storing Vaccine',
      'Temperature Excursions (Out-of-Range Temperatures)',
      'Vaccine and Equipment Disposal',
      'Predrawing Vaccines',
    ],
  },
  {
    url: 'https://www.cdc.gov/pinkbook/hcp/table-of-contents/chapter-6-vaccine-administration.html',
    name: 'Chapter 6: Vaccine Administration',
    site: 'CDC',
    domain: 'safety',
    // The rest is assessment, injection technique and references.
    only: [
      'Infection Control',
      'Choose the Correct Vaccine',
      'Check the Expiration Date of the Vaccine or Diluent',
      'Reconstitute Lyophilized Vaccine',
      'Choose the Correct Supplies to Administer Vaccines by Injection',
      'Filling Syringes',
      'Vaccine and Supply Disposal',
      'Managing Acute Reactions after Vaccination',
      'Reporting an Adverse Event',
      'Vaccine Administration Errors',
    ],
  },
  {
    url: 'https://www.cdc.gov/injection-safety/hcp/infection-control/index.html',
    name: 'Considerations for Blood Glucose Monitoring and Insulin Administration',
    site: 'CDC',
    domain: 'safety',
  },
  {
    url: 'https://www.cdc.gov/niosh/healthcare/risk-factors/bloodborne-infectious-diseases.html',
    name: 'Bloodborne Infectious Disease Risk Factors',
    site: 'CDC',
    domain: 'safety',
  },
  {
    url: 'https://www.cdc.gov/infection-control/hcp/isolation-precautions/appendix-a-table-4.html',
    name: 'Appendix A: Table 4. Recommendations for Application of Standard Precautions for the Care of All Patients in All Healthcare Settings',
    site: 'CDC',
    domain: 'safety',
  },
  {
    url: 'https://www.cdc.gov/niosh/healthcare/risk-factors/chemical-hazards.html',
    name: 'Chemical Hazards Risk Factors',
    site: 'CDC',
    domain: 'safety',
    // The rest is operating rooms and sterilising.
    only: ['Aerosolized medications', 'Antineoplastic drugs'],
  },
  {
    url: 'https://www.cdc.gov/niosh/healthcare/hazardous-drugs/antineoplastic-agents.html',
    name: 'Antineoplastic Agents',
    site: 'CDC',
    domain: 'safety',
  },
];

// Long enough for a rule and its exceptions, short enough to keep a call cheap.
export const PASSAGE_CHARS = 8000;
// A source that hangs is given up on, so it cannot hold a batch to the platform's own limit.
export const SOURCE_TIMEOUT_MS = 20000;
const MIN_PASSAGE_CHARS = 200;

export const labelPage = (setid: string) => `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${setid}`;
/** The pages a label's questions were stored under before its set id changed; none for any other source. */
export function earlierUrls(sourceUrl: string): string[] {
  return (labels.find((l) => labelPage(l.setid) === sourceUrl)?.was ?? []).map(labelPage);
}
// Sources of different domains that state the same facts: a question from one is compared with the others' too.
const ALIKE: readonly (readonly string[])[] = [
  ['https://www.ecfr.gov/current/title-21/chapter-I/part-7', 'https://www.fda.gov/drugs/drug-recalls/understanding-drug-recalls-what-know-and-what-do'],
];
/** The other sources that state what this one does; none for most. */
export function alikeUrls(sourceUrl: string): string[] {
  return ALIKE.filter((group) => group.includes(sourceUrl)).flatMap((group) => group.filter((url) => url !== sourceUrl));
}
export const labelXml = (setid: string) => `https://dailymed.nlm.nih.gov/dailymed/services/v2/spls/${setid}.xml`;
type Cited = Pick<Rule, 'title' | 'part' | 'subpart' | 'section'>;
const step = (name: string, value?: string) => (value === undefined ? '' : `/${name}-${value}`);
export const rulePage = (rule: Cited & Pick<Rule, 'chapter' | 'subtitle' | 'subchapter'>) =>
  `https://www.ecfr.gov/current/title-${rule.title ?? 21}${step('subtitle', rule.subtitle)}/chapter-${rule.chapter}${step('subchapter', rule.subchapter)}/part-${rule.part}${step('subpart', rule.subpart)}${step('section', rule.section)}`;
const asked = (name: string, value?: string) => (value === undefined ? '' : `&${name}=${value}`);
export const ruleXml = (date: string, rule: Cited) =>
  `https://www.ecfr.gov/api/versioner/v1/full/${date}/title-${rule.title ?? 21}.xml?part=${rule.part}${asked('subpart', rule.subpart)}${asked('section', rule.section)}`;
export const ruleTitle = (rule: Cited & Pick<Rule, 'name' | 'agency'>) =>
  `${rule.title ?? 21} CFR ${rule.section ?? `Part ${rule.part}${rule.subpart === undefined ? '' : ` Subpart ${rule.subpart}`}`}, ${rule.name} (${rule.agency})`;
export const TITLES_URL = 'https://www.ecfr.gov/api/versioner/v1/titles.json';

// Names are case-sensitive (`&Prime;` is not `&prime;`), but pages do write `&NBSP;` and `&AMP;`.
const ANY_CASE = new Set(['amp', 'lt', 'gt', 'quot', 'apos', 'nbsp']);
// A Map, so a name such as `constructor` finds nothing.
const entities = new Map<string, string>([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
  ['nbsp', ' '],
  ['shy', ''],
  ['lrm', ''],
  ['rlm', ''],
  ['zwj', ''],
  ['zwnj', ''],
  ['ZeroWidthSpace', ''],
  ['ldquo', '\u201c'],
  ['rdquo', '\u201d'],
  ['lsquo', '\u2018'],
  ['rsquo', '\u2019'],
  ['ndash', '\u2013'],
  ['mdash', '\u2014'],
  ['hellip', '\u2026'],
  ['deg', '\u00b0'],
  ['micro', '\u00b5'],
  ['times', '\u00d7'],
  ['le', '\u2264'],
  ['ge', '\u2265'],
  ['frac12', '\u00bd'],
  ['frac14', '\u00bc'],
  ['frac34', '\u00be'],
  ['reg', '\u00ae'],
  ['trade', '\u2122'],
  ['copy', '\u00a9'],
]);
const named = (whole: string, name: string) => entities.get(name) ?? (ANY_CASE.has(name.toLowerCase()) ? entities.get(name.toLowerCase()) : undefined) ?? whole;
// A number that is no character stays as written.
const numbered = (whole: string, code: number) => (Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole);
// Soft hyphens, zero-width and direction marks: on the page but never seen. A question that held
// one is refused, so a passage never does.
const UNSEEN_MARKS = new RegExp(UNSEEN.source, 'g');
// A whole tag: a quoted attribute value may hold a `>`.
const TAG = /<(?:"[^"]*"|'[^']*'|[^'">])*>/g;

/** Markup as the plain text a reader sees. */
export function plain(xml: string): string {
  return xml
    .replace(TAG, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (whole, hex: string) => numbered(whole, parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (whole, dec: string) => numbered(whole, Number(dec)))
    .replace(/&([a-z][a-z0-9]*);/gi, named)
    // A line break of any kind parts two words; the other unseen marks part nothing.
    .replace(/[\u000b-\u000d\u0085\u2028\u2029]/g, ' ')
    .replace(UNSEEN_MARKS, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export type Section = { code: string; heading: string; text: string };

/** The top-level sections of a DailyMed label (SPL XML), each with the text of its subsections. */
export function splSections(xml: string): Section[] {
  const out: Section[] = [];
  const tag = /<section\b[^>]*>|<\/section>/g;
  let depth = 0;
  let start = 0;
  for (let m = tag.exec(xml); m !== null; m = tag.exec(xml)) {
    if (m[0] !== '</section>') {
      if (depth === 0) start = m.index;
      depth += 1;
      continue;
    }
    depth = Math.max(0, depth - 1);
    if (depth > 0) continue;
    const body = xml.slice(start, m.index);
    const code = /<code\b[^>]*\bcode="([^"]+)"/.exec(body)?.[1];
    const title = /<title\b[^>]*>([\s\S]*?)<\/title>/.exec(body)?.[1];
    if (code !== undefined && title !== undefined) out.push({ code, heading: plain(title), text: plain(body) });
  }
  return out;
}

/** The sections of one part of the eCFR's XML, as heading and text. */
export function ecfrSections(xml: string): Section[] {
  const out: Section[] = [];
  const div = /<DIV8\b[^>]*\bN="([^"]*)"[^>]*>([\s\S]*?)<\/DIV8>/g;
  for (let m = div.exec(xml); m !== null; m = div.exec(xml)) {
    const head = /<HEAD>([\s\S]*?)<\/HEAD>/.exec(m[2])?.[1];
    if (head !== undefined) out.push({ code: m[1], heading: plain(head), text: plain(m[2]) });
  }
  return out;
}

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
// A quoted attribute value may hold a `>`.
const ANY_TAG = /<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
// Their text is code or a fallback, never the article, and a tag written inside a script would be counted as one.
const NOT_TEXT = /<(script|style|template|noscript)\b[\s\S]*?<\/\1\s*>/gi;

type Wanted = (name: string, attributes: string) => boolean;
type Found = { open: number; inner: number; close: number; end: number };

/** Where each element a test picks begins and ends, outermost only. A `div` closes at its own `</div>`, not the first. */
function elements(html: string, wanted: Wanted): Found[] {
  const out: Found[] = [];
  let held: { name: string; open: number; inner: number; depth: number } | null = null;
  for (const m of html.matchAll(ANY_TAG)) {
    const name = m[2].toLowerCase();
    const end = m.index + m[0].length;
    if (held === null) {
      if (m[1] === '/' || !wanted(name, m[3])) continue;
      if (VOID.has(name) || m[3].endsWith('/')) out.push({ open: m.index, inner: end, close: end, end });
      else held = { name, open: m.index, inner: end, depth: 1 };
    } else if (name === held.name && !m[3].endsWith('/')) {
      held.depth += m[1] === '/' ? -1 : 1;
      if (held.depth === 0) {
        out.push({ open: held.open, inner: held.inner, close: m.index, end });
        held = null;
      }
    }
  }
  return out;
}

/** The markup without each element picked, or without those picked whose own content also passes `too`. */
function without(html: string, wanted: Wanted, too: (inner: string) => boolean = () => true): string {
  let out = '';
  let from = 0;
  for (const el of elements(html, wanted)) {
    if (!too(html.slice(el.inner, el.close))) continue;
    out += `${html.slice(from, el.open)} `;
    from = el.end;
  }
  return out + html.slice(from);
}

const ATTRIBUTE = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

/** An attribute's value, however it is quoted; '' for one with no value, undefined for one not there. */
function attribute(attributes: string, name: string): string | undefined {
  // Read one attribute at a time, so a name inside another's value is not taken for it.
  for (const m of attributes.matchAll(ATTRIBUTE)) {
    if (m[1].toLowerCase() === name) return m[2] ?? m[3] ?? m[4] ?? '';
  }
  return undefined;
}
const classes = (attributes: string) => (attribute(attributes, 'class') ?? '').split(/\s+/);

// Never article text, whatever the page.
const CUT_TAGS = new Set(['nav', 'aside', 'form', 'footer', 'iframe', 'figure']);
// Blocks around the article on the two sites: dates, share links, reference lists, citation marks, buttons,
// and text only a screen reader is given.
const CUT_CLASSES = new Set([
  'page-content-sources',
  'cdc-page-title',
  'cdc-page-title-bar',
  'page-mobile-bar',
  'dfe-section__nav',
  'dfe-block--keep_reading',
  'related-pages',
  'cdc-references-cite',
  'aside',
  'btn',
  'visually-hidden',
  'sr-only',
]);
const notArticle: Wanted = (name, attributes) =>
  CUT_TAGS.has(name) ||
  classes(attributes).some((c) => CUT_CLASSES.has(c)) ||
  attribute(attributes, 'hidden') !== undefined ||
  attribute(attributes, 'aria-hidden') === 'true';
// A link within the page that is only a footnote number or "Back to Top"; one that is words stays in its sentence.
const inPage: Wanted = (name, attributes) => name === 'a' && (attribute(attributes, 'href') ?? '').startsWith('#');
const isMark = (inner: string) => /^(\[?\d{1,3}\]?|[*\u2020\u2021]|back to top)$/i.test(plain(inner));
// A section that is mostly the names of other pages gives a writer nothing to quote.
const MOSTLY_LINKS = 0.5;

/** A table's rows and cells kept apart once its tags are gone, so a row still reads as a row. */
const tablesAsText = (html: string) => html.replace(/<\/t[dh]>/gi, ' | ').replace(/<\/tr>/gi, ' ; ');

const DATE = /<time\b[^>]*\bdatetime\s*=\s*["']?(\d{4}-\d{2}-\d{2})/i;

export type WebPage = { version: string | null; sections: Section[] };

/** The article of an FDA or CDC page: its date, and its text under each heading. Throws when the page is not the one expected. */
export function webSections(html: string, site: Page['site']): WebPage {
  const whole = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(NOT_TEXT, ' ');
  const main = elements(whole, (_, attributes) => attribute(attributes, 'role')?.toLowerCase() === 'main');
  if (main.length !== 1) throw new Error('the page has no single article');
  // The title and the date sit beside the article on the FDA's pages, so they are looked for in the
  // page's <main>, never in its header or navigation.
  const frame = elements(whole, (name) => name === 'main')[0] ?? main[0];
  const around = whole.slice(Math.min(frame.open, main[0].open), Math.max(frame.end, main[0].end));
  const h1 = elements(around, (name) => name === 'h1')[0];
  if (h1 === undefined) throw new Error('the page has no title');
  const title = plain(around.slice(h1.inner, h1.close));
  // The FDA dates its content in one box; any other <time> there is something else.
  const dated = site === 'FDA' ? elements(around, (_, attributes) => classes(attributes).includes('node-current-date'))[0] : { inner: 0, close: around.length };
  const date = dated === undefined ? undefined : DATE.exec(around.slice(dated.inner, dated.close))?.[1];
  const version = date === undefined ? null : site === 'FDA' ? `content current as of ${date}` : `page dated ${date}`;

  const article = without(without(whole.slice(main[0].inner, main[0].close), notArticle), inPage, isMark);
  // A raised link is a footnote mark; a raised figure, as in "mg/m2", is part of the sentence.
  const body = tablesAsText(dropMarks(article));
  const sections: Section[] = [];
  const add = (heading: string, part: string) => {
    const text = plain(part);
    const linked = elements(part, (name) => name === 'a').reduce((sum, a) => sum + plain(part.slice(a.inner, a.close)).length, 0);
    if (text.length > 0 && linked / text.length < MOSTLY_LINKS) sections.push({ code: '', heading, text });
  };
  // Deeper headings stay inside their section: an h4 list is one topic.
  const headings = elements(body, (name) => name === 'h2' || name === 'h3');
  add(title, body.slice(0, headings[0]?.open ?? body.length));
  headings.forEach((h, i) => add(plain(body.slice(h.inner, h.close)), body.slice(h.end, headings[i + 1]?.open ?? body.length)));
  return { version, sections };
}

/** Without each <sup> that holds a link; a raised or lowered figure left joins its word, as on the page. */
const dropMarks = (html: string) => without(html, (name) => name === 'sup', (inner) => /<a\b/i.test(inner)).replace(/<\/?su[pb]\b[^>]*>/gi, '');

/** A long text as stretches of at most `size`, each ending at a sentence where one is near. */
export function windows(text: string, size: number = PASSAGE_CHARS): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > size) {
    const stop = rest.lastIndexOf('. ', size - 1);
    const cut = stop > size / 2 ? stop + 1 : size;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest.length > 0) out.push(rest);
  return out;
}

type Doc = { kind: 'rule' | 'page' | 'label'; sourceTitle: string; sourceUrl: string; load: (get: Get) => Promise<{ version: string | null; sections: Section[] }> };
// `exact` refuses an answer from any other address: a page that has moved is not the page listed.
type Get = (url: string, exact?: boolean) => Promise<string>;

async function latestRuleDate(get: Get, title: number): Promise<string> {
  const titles: unknown = JSON.parse(await get(TITLES_URL));
  const list = (titles as { titles?: { number?: number; up_to_date_as_of?: string }[] }).titles ?? [];
  const date = list.find((t) => t.number === title)?.up_to_date_as_of;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`eCFR gave no date for title ${title}`);
  return date;
}

/** A label's version and date as its file states them, or null if it states neither. */
export function splVersion(xml: string): string | null {
  const version = /<versionNumber\s+value="(\d+)"/.exec(xml)?.[1];
  const date = /<effectiveTime\s+value="(\d{4})(\d{2})(\d{2})/.exec(xml);
  if (version === undefined || date === null) return null;
  return `label version ${version}, ${date[1]}-${date[2]}-${date[3]}`;
}

/** The documents a domain is written from. */
export function docsFor(domain: BankDomain, sums = false): Doc[] {
  const fromRules: Doc[] = rules
    .filter((rule) => rule.domain === domain)
    .map((rule) => ({
      kind: 'rule',
      sourceTitle: ruleTitle(rule),
      sourceUrl: rulePage(rule),
      load: async (get) => {
        const date = await latestRuleDate(get, rule.title ?? 21);
        const sections = ecfrSections(await get(ruleXml(date, rule)));
        const wanted = rule.only ?? (rule.section === undefined ? undefined : [rule.section]);
        return { version: `eCFR as of ${date}`, sections: sections.filter((s) => wanted?.includes(s.code) ?? true) };
      },
    }));
  const codes = sums ? SUM_SECTIONS : (labelSections[domain] ?? []);
  const fromLabels: Doc[] = (codes.length === 0 ? [] : labels).map((label) => ({
    kind: 'label',
    sourceTitle: `${label.brand} label, DailyMed`,
    sourceUrl: labelPage(label.setid),
    load: async (get) => {
      const xml = await get(labelXml(label.setid));
      return { version: splVersion(xml), sections: splSections(xml).filter((s) => codes.includes(s.code)) };
    },
  }));
  const fromPages: Doc[] = pages
    .filter((page) => page.domain === domain)
    .map((page) => ({
      kind: 'page',
      sourceTitle: `${page.name} (${page.site})`,
      sourceUrl: page.url,
      load: async (get) => {
        const { version, sections } = webSections(await get(page.url, true), page.site);
        return { version, sections: sections.filter((s) => page.only?.includes(s.heading) ?? true) };
      },
    }));
  return sums ? fromLabels : [...fromLabels, ...fromRules, ...fromPages];
}

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

// A source that gave no passage: its title and what went wrong. An address or a status, never a key.
export type Failed = { source: string; why: string };
export type Loaded = { passages: Passage[]; unavailable: number; failed: Failed[] };

/** Up to `count` passages for a domain, each from a different document. A source that fails is counted, not replaced. */
export async function loadPassages(
  domain: BankDomain,
  count: number,
  fetcher: typeof fetch,
  random: () => number,
  sums = false,
): Promise<Loaded> {
  // Each address is fetched once a batch: every rule asks the eCFR for the same date.
  const fetched = new Map<string, Promise<string>>();
  const get: Get = (url, exact = false) => {
    const read = async () => {
      const response = await fetcher(url, {
        headers: { Accept: 'application/xml, application/json, text/html' },
        signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`${url} answered ${response.status}`);
      if (exact && (response.redirected || (response.url !== '' && response.url !== url))) throw new Error(`${url} has moved`);
      return response.text();
    };
    const known = fetched.get(url) ?? read();
    fetched.set(url, known);
    return known;
  };
  // Rules and pages are one pool, so each is drawn as often as any other and a few pages never
  // crowd out many rules; labels take turns with that pool from a random start.
  const docs = docsFor(domain, sums);
  const left = [docs.filter((doc) => doc.kind !== 'label'), docs.filter((doc) => doc.kind === 'label')].filter((group) => group.length > 0);
  const chosen: Doc[] = [];
  const start = Math.min(left.length - 1, Math.floor(random() * left.length));
  for (let turn = start; chosen.length < count && left.some((group) => group.length > 0); turn += 1) {
    const group = left[turn % left.length];
    if (group.length > 0) chosen.push(...group.splice(Math.min(group.length - 1, Math.floor(random() * group.length)), 1));
  }
  const loaded = await Promise.all(
    chosen.map(async (doc): Promise<Passage | Failed> => {
      try {
        const { version, sections } = await doc.load(get);
        const stretches = sections.flatMap((section) =>
          windows(section.text)
            .filter((text) => text.length >= MIN_PASSAGE_CHARS)
            .map((text) => ({ heading: section.heading, text })),
        );
        if (stretches.length === 0) return { source: doc.sourceTitle, why: `no stretch of ${MIN_PASSAGE_CHARS} characters in ${sections.length} sections` };
        return { domain, sourceTitle: doc.sourceTitle, sourceUrl: doc.sourceUrl, sourceVersion: version, ...pick(stretches, random) };
      } catch (error) {
        return { source: doc.sourceTitle, why: error instanceof Error ? error.message.slice(0, 200) : 'unknown' };
      }
    }),
  );
  const passages = loaded.filter((p): p is Passage => 'text' in p);
  const failed = loaded.filter((p): p is Failed => 'why' in p);
  return { passages, unavailable: failed.length, failed };
}
