import { drugCards } from '../../../src/content/drugCards.ts';
import {
  docsFor,
  ecfrSections,
  labelPage,
  labels,
  labelXml,
  loadPassages,
  plain,
  rules,
  ruleXml,
  splSections,
  splVersion,
  TITLES_URL,
  windows,
} from './sources.ts';

const filler = (words: string) => Array.from({ length: 12 }, () => words).join(' ');

// The shape of a DailyMed SPL file: a header with its version, sections in components, subsections nested inside.
const splFor = (brand: string) => `<?xml version="1.0" encoding="UTF-8"?>
<document xmlns="urn:hl7-org:v3"><id root="x"/><effectiveTime value="20240415"/><setId root="y"/><versionNumber value="8"/>
<component><structuredBody>
<component><section ID="s0"><id root="a"/><code code="48780-1" codeSystem="2.16.840.1.113883.6.1" displayName="SPL product data elements section"/></section></component>
<component><section ID="s1"><id root="b"/><code code="34067-9" codeSystem="2.16.840.1.113883.6.1" displayName="INDICATIONS &amp; USAGE SECTION"/>
<title>1 INDICATIONS AND USAGE</title><text><paragraph>${brand} is indicated to reduce the risk of myocardial infarction &amp; stroke. ${filler('It is an adjunct to diet.')}</paragraph></text>
<component><section ID="s1.1"><id root="c"/><code code="42229-5" codeSystem="2.16.840.1.113883.6.1"/><title>1.1 Limits</title><text><paragraph>Not studied in Fredrickson Types I and V dyslipidemias.</paragraph></text></section></component>
</section></component>
<component><section ID="s2"><id root="d"/><code code="34068-7" codeSystem="2.16.840.1.113883.6.1" displayName="DOSAGE &amp; ADMINISTRATION SECTION"/>
<title>2 DOSAGE AND ADMINISTRATION</title><text><paragraph>The recommended starting dosage of ${brand} is 10&#160;mg to 20 mg once daily. ${filler('Take at any time of day.')}</paragraph></text></section></component>
</structuredBody></component></document>`;
const spl = splFor('LIPITOR');

// The shape of the eCFR's XML for one part.
const ecfrFor = (part: string) => `<?xml version="1.0"?><DIV5 N="${part}" TYPE="PART"><HEAD>PART ${part}</HEAD>
<DIV8 N="${part}.12" TYPE="SECTION"><HEAD>§ ${part}.12 Refilling prescriptions; issuance of multiple prescriptions.</HEAD>
<P>(a) The refilling of a prescription for a controlled substance listed in Schedule II is prohibited. ${filler('Each separate prescription is issued for a legitimate medical purpose.')}</P></DIV8>
<DIV8 N="${part}.16" TYPE="SECTION"><HEAD>§ ${part}.16 [Reserved]</HEAD></DIV8></DIV5>`;
const ecfr = ecfrFor('1306');

const titles = JSON.stringify({ titles: [{ number: 20, up_to_date_as_of: '2026-11-01' }, { number: 21, up_to_date_as_of: '2026-11-27' }] });

function serving(pages: Record<string, string>) {
  return jest.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const body = pages[String(input)];
    return body === undefined ? new Response('gone', { status: 404 }) : new Response(body);
  });
}

test('markup reads as the plain text a person sees, with a hard space as a space', () => {
  expect(plain('<P>5&#160;mg &amp; 10 mg&#x2014;<I>daily</I></P>')).toBe('5 mg & 10 mg— daily');
});

test('a label gives its top-level sections, each with its subsections', () => {
  const sections = splSections(spl);
  expect(sections.map((s) => [s.code, s.heading])).toEqual([
    ['34067-9', '1 INDICATIONS AND USAGE'],
    ['34068-7', '2 DOSAGE AND ADMINISTRATION'],
  ]);
  expect(sections[0].text).toContain('myocardial infarction & stroke');
  expect(sections[0].text).toContain('Not studied in Fredrickson Types I and V');
  expect(sections[0].text).not.toContain('starting dosage');
});

test('a part of the eCFR gives each section with its heading', () => {
  const sections = ecfrSections(ecfr);
  expect(sections.map((s) => s.code)).toEqual(['1306.12', '1306.16']);
  expect(sections[0].heading).toBe('§ 1306.12 Refilling prescriptions; issuance of multiple prescriptions.');
  expect(sections[0].text).toContain('listed in Schedule II is prohibited');
});

test('a long text is cut at sentences and loses nothing', () => {
  const text = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} ends here.`).join(' ');
  const parts = windows(text, 200);
  expect(parts.length).toBeGreaterThan(1);
  // A sentence ending exactly at the limit is not let one character past it.
  expect(windows(`${'a'.repeat(99)}. ${'b'.repeat(50)}.`, 100).map((p) => p.length)).toEqual([100, 51]);
  for (const part of parts) {
    expect(part.length).toBeLessThanOrEqual(200);
    expect(part.endsWith('.')).toBe(true);
  }
  expect(parts.join(' ')).toBe(text);
});

test('every source is a primary site, and every label is a drug card’s own label', () => {
  const cardUrls = drugCards.map((c) => c.source.url);
  for (const label of labels) expect(cardUrls).toContain(labelPage(label.setid));
  const hosts = (['medications', 'federal', 'safety', 'orderEntry'] as const).flatMap((d) => docsFor(d).map((doc) => new URL(doc.sourceUrl).host));
  expect(new Set(hosts)).toEqual(new Set(['dailymed.nlm.nih.gov', 'www.ecfr.gov']));
});

test('a label passage is its own drug\u2019s text, from the sections its domain is written from', async () => {
  const fetcher = serving(Object.fromEntries(labels.map((l) => [labelXml(l.setid), splFor(l.brand)])));
  const { passages, unavailable } = await loadPassages('orderEntry', 3, fetcher, () => 0);
  expect(unavailable).toBe(0);
  expect(passages).toHaveLength(3);
  expect(new Set(passages.map((p) => p.sourceUrl)).size).toBe(3);
  for (const p of passages) {
    const label = labels.find((l) => labelPage(l.setid) === p.sourceUrl);
    expect(p).toMatchObject({
      domain: 'orderEntry',
      sourceTitle: `${label?.brand} label, DailyMed`,
      sourceVersion: 'label version 8, 2024-04-15',
      heading: '2 DOSAGE AND ADMINISTRATION',
    });
    expect(p.text).toContain(`starting dosage of ${label?.brand} is 10 mg to 20 mg once daily`);
  }
  expect(fetcher.mock.calls.map((c) => String(c[0])).sort()).toEqual(passages.map((p) => labelXml(p.sourceUrl.split('setid=')[1])).sort());
  // Every fetch carries a time limit, so a source that hangs is given up on.
  for (const call of fetcher.mock.calls) expect(call[1]?.signal).toBeInstanceOf(AbortSignal);
});

test('a label that states no version has none, not a made-up one', () => {
  expect(splVersion(spl)).toBe('label version 8, 2024-04-15');
  expect(splVersion('<document><versionNumber value="8"/></document>')).toBeNull();
});

test('a federal passage is its own part\u2019s text, at the date the eCFR says title 21 is current to, asked for once', async () => {
  const fetcher = serving({ [TITLES_URL]: titles, ...Object.fromEntries(rules.map((r) => [ruleXml('2026-11-27', r.part), ecfrFor(r.part)])) });
  const { passages, unavailable } = await loadPassages('federal', 4, fetcher, () => 0);
  expect(unavailable).toBe(0);
  expect(passages.map((p) => p.sourceUrl).sort()).toEqual(rules.map((r) => `https://www.ecfr.gov/current/title-21/chapter-II/part-${r.part}`).sort());
  for (const p of passages) {
    const rule = rules.find((r) => p.sourceUrl.endsWith(r.part));
    expect(p).toMatchObject({
      domain: 'federal',
      sourceTitle: `21 CFR Part ${rule?.part}, ${rule?.name} (DEA)`,
      sourceVersion: 'eCFR as of 2026-11-27',
      heading: `§ ${rule?.part}.12 Refilling prescriptions; issuance of multiple prescriptions.`,
    });
  }
  const asked = fetcher.mock.calls.map((c) => String(c[0]));
  expect(asked.filter((url) => url === TITLES_URL)).toHaveLength(1);
  expect(asked.sort()).toEqual([TITLES_URL, ...rules.map((r) => ruleXml('2026-11-27', r.part))].sort());
});

test('a federal passage is not read when the eCFR gives no date for title 21', async () => {
  const fetcher = serving({ [TITLES_URL]: JSON.stringify({ titles: [{ number: 20, up_to_date_as_of: '2026-11-01' }] }) });
  expect(await loadPassages('federal', 2, fetcher, () => 0)).toEqual({ passages: [], unavailable: 2 });
});

test('a source that cannot be read is counted and not replaced', async () => {
  const { passages, unavailable } = await loadPassages('medications', 3, serving({}), () => 0);
  expect(passages).toEqual([]);
  expect(unavailable).toBe(3);
});
