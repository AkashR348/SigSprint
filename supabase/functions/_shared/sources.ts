import type { BankDomain, Passage } from './bank.ts';

// Rule 7: every source is a primary one. `sources.test.ts` pins each label to its drug card.
export const labels: readonly { brand: string; setid: string }[] = [
  { brand: 'Zestril', setid: '838c2d78-d2d8-4981-9ec9-e50ef9e1a5d8' },
  { brand: 'Cozaar', setid: '9949448f-c3b9-44ee-94ed-c1aca8c90f39' },
  { brand: 'Norvasc', setid: 'abd6a2ca-40c2-485c-bc53-db1c652505ed' },
  { brand: 'Toprol-XL', setid: '991fe00b-498b-400e-9e5b-921cb07d9b2c' },
  { brand: 'Lasix', setid: '2c9b4d8f-0770-482d-a9e6-9c616a440b1a' },
  { brand: 'Lipitor', setid: 'a60cc18b-0631-4cf0-b021-9f52224ece65' },
  { brand: 'Crestor', setid: '325a5d0e-9a72-4015-9fcd-1655fb504cee' },
  { brand: 'Plavix', setid: '01b14603-8f29-4fa3-8d7e-9d523f802e0b' },
  { brand: 'Eliquis', setid: 'e9481622-7cc6-418a-acb6-c5450daae9b0' },
  { brand: 'Glucophage', setid: '4a0166c7-7097-4e4a-9036-6c9a60d08fc6' },
  { brand: 'Januvia', setid: 'f85a48d0-0407-4c50-b0fa-7673a160bf01' },
  { brand: 'Lantus', setid: 'd5e07a0c-7e14-4756-9152-9fea485d654a' },
  { brand: 'Synthroid', setid: '1e11ad30-1041-4520-10b0-8f9d30d30fcc' },
  { brand: 'Prilosec', setid: 'b6761f84-53ac-4745-a8c8-1e5427d7e179' },
  { brand: 'Protonix', setid: '08098cb2-c048-4640-f387-6beec4a38936' },
  { brand: 'Zoloft', setid: 'fda754f6-d0f3-4dce-a17a-927d64f912f7' },
  { brand: 'Lexapro', setid: '13bb8267-1cab-43e5-acae-55a4d957630a' },
  { brand: 'Xanax', setid: 'bb5cf72e-3a41-41a8-9a38-80f974eca33f' },
  { brand: 'Ambien', setid: 'c36cadf4-65a4-4466-b409-c82020b42452' },
  { brand: 'Zithromax', setid: 'db52b91e-79f7-4cc1-9564-f2eee8e31c45' },
  { brand: 'Singulair', setid: '482dcc92-b47f-4ea6-854a-f5ac2aea7842' },
  { brand: 'Ventolin HFA', setid: 'd92c5d6b-ff10-4087-36a2-1cfc464cb967' },
  { brand: 'Flomax', setid: '6771ad8e-ac92-4aec-b484-5d8350a353f8' },
  { brand: 'Celebrex', setid: '2d6675e4-5859-4be2-8037-a20ce9f707aa' },
];

// DEA rules in title 21, chapter II.
export const rules: readonly { part: string; name: string }[] = [
  { part: '1304', name: 'Records and Reports of Registrants' },
  { part: '1305', name: 'Orders for Schedule I and II Controlled Substances' },
  { part: '1306', name: 'Prescriptions' },
  { part: '1317', name: 'Disposal' },
];

// The label sections each domain is written from, by their LOINC section codes.
export const labelSections: Record<Exclude<BankDomain, 'federal'>, readonly string[]> = {
  // Indications, contraindications, adverse reactions, drug interactions.
  medications: ['34067-9', '34070-3', '34084-4', '34073-7'],
  // Boxed warning, warnings and precautions, and the older "Warnings" section.
  safety: ['34066-1', '43685-7', '34071-1'],
  // Dosage and administration, dosage forms and strengths, how supplied.
  orderEntry: ['34068-7', '43678-2', '34069-5'],
};

// Long enough for a rule and its exceptions, short enough to keep a call cheap.
export const PASSAGE_CHARS = 8000;
// A source that hangs is given up on, so it cannot hold a batch to the platform's own limit.
export const SOURCE_TIMEOUT_MS = 20000;
const MIN_PASSAGE_CHARS = 200;

export const labelPage = (setid: string) => `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${setid}`;
export const labelXml = (setid: string) => `https://dailymed.nlm.nih.gov/dailymed/services/v2/spls/${setid}.xml`;
export const rulePage = (part: string) => `https://www.ecfr.gov/current/title-21/chapter-II/part-${part}`;
export const ruleXml = (date: string, part: string) =>
  `https://www.ecfr.gov/api/versioner/v1/full/${date}/title-21.xml?part=${part}`;
export const TITLES_URL = 'https://www.ecfr.gov/api/versioner/v1/titles.json';

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Markup as the plain text a reader sees. */
export function plain(xml: string): string {
  return xml
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&([a-z]+);/gi, (whole, name: string) => entities[name.toLowerCase()] ?? whole)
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

type Doc = { sourceTitle: string; sourceUrl: string; load: (get: Get) => Promise<{ version: string | null; sections: Section[] }> };
type Get = (url: string) => Promise<string>;

async function latestRuleDate(get: Get): Promise<string> {
  const titles: unknown = JSON.parse(await get(TITLES_URL));
  const list = (titles as { titles?: { number?: number; up_to_date_as_of?: string }[] }).titles ?? [];
  const date = list.find((t) => t.number === 21)?.up_to_date_as_of;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('eCFR gave no date for title 21');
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
export function docsFor(domain: BankDomain): Doc[] {
  if (domain === 'federal') {
    return rules.map((rule) => ({
      sourceTitle: `21 CFR Part ${rule.part}, ${rule.name} (DEA)`,
      sourceUrl: rulePage(rule.part),
      load: async (get) => {
        const date = await latestRuleDate(get);
        return { version: `eCFR as of ${date}`, sections: ecfrSections(await get(ruleXml(date, rule.part))) };
      },
    }));
  }
  const codes = labelSections[domain];
  return labels.map((label) => ({
    sourceTitle: `${label.brand} label, DailyMed`,
    sourceUrl: labelPage(label.setid),
    load: async (get) => {
      const xml = await get(labelXml(label.setid));
      return { version: splVersion(xml), sections: splSections(xml).filter((s) => codes.includes(s.code)) };
    },
  }));
}

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

export type Loaded = { passages: Passage[]; unavailable: number };

/** Up to `count` passages for a domain, each from a different document. A source that fails is counted, not replaced. */
export async function loadPassages(
  domain: BankDomain,
  count: number,
  fetcher: typeof fetch,
  random: () => number,
): Promise<Loaded> {
  // Each address is fetched once a batch: every rule asks the eCFR for the same date.
  const fetched = new Map<string, Promise<string>>();
  const get: Get = (url) => {
    const read = async () => {
      const response = await fetcher(url, { headers: { Accept: 'application/xml, application/json' }, signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS) });
      if (!response.ok) throw new Error(`${url} answered ${response.status}`);
      return response.text();
    };
    const known = fetched.get(url) ?? read();
    fetched.set(url, known);
    return known;
  };
  const left = [...docsFor(domain)];
  const chosen: Doc[] = [];
  while (chosen.length < count && left.length > 0) {
    chosen.push(...left.splice(Math.min(left.length - 1, Math.floor(random() * left.length)), 1));
  }
  const loaded = await Promise.all(
    chosen.map(async (doc): Promise<Passage | null> => {
      try {
        const { version, sections } = await doc.load(get);
        const stretches = sections.flatMap((section) =>
          windows(section.text)
            .filter((text) => text.length >= MIN_PASSAGE_CHARS)
            .map((text) => ({ heading: section.heading, text })),
        );
        if (stretches.length === 0) return null;
        return { domain, sourceTitle: doc.sourceTitle, sourceUrl: doc.sourceUrl, sourceVersion: version, ...pick(stretches, random) };
      } catch {
        return null;
      }
    }),
  );
  const passages = loaded.filter((p): p is Passage => p !== null);
  return { passages, unavailable: chosen.length - passages.length };
}
