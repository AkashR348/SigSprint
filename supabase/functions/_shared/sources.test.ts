import { drugCards } from '../../../src/content/drugCards.ts';
import {
  docsFor,
  ecfrSections,
  labelPage,
  alikeUrls,
  earlierUrls,
  labels,
  labelXml,
  loadPassages,
  pages,
  plain,
  rulePage,
  ruleTitle,
  rules,
  ruleXml,
  splSections,
  splVersion,
  TITLES_URL,
  webSections,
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
// An FDA part, with the sections the bank may read and one it may not.
const fdaPartFor = (part: string, codes: readonly string[]) => `<?xml version="1.0"?><DIV5 N="${part}" TYPE="PART"><HEAD>PART ${part}</HEAD>
<DIV8 N="${part}.0" TYPE="SECTION"><HEAD>§ ${part}.0 Scope.</HEAD><P>${filler('The plumbing of a manufacturing plant is described here.')}</P></DIV8>
${codes.map((code) => `<DIV8 N="${code}" TYPE="SECTION"><HEAD>§ ${code} Allowed.</HEAD><P>Section ${code} says this. ${filler('The drug product shall bear an expiration date.')}</P></DIV8>`).join('\n')}</DIV5>`;
const ecfr = ecfrFor('1306');

const titles = JSON.stringify({
  titles: [
    { number: 16, up_to_date_as_of: '2026-11-20' },
    { number: 20, up_to_date_as_of: '2026-11-01' },
    { number: 21, up_to_date_as_of: '2026-11-27' },
    { number: 29, up_to_date_as_of: '2026-11-24' },
    { number: 40, up_to_date_as_of: '2026-11-25' },
  ],
});
const ruleDate = (rule: { title?: number }) => ({ 16: '2026-11-20', 29: '2026-11-24', 40: '2026-11-25' })[rule.title ?? 21] ?? '2026-11-27';
const safetyPages = pages.filter((p) => p.domain === 'safety');

function serving(pages: Record<string, string>) {
  return jest.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const body = pages[String(input)];
    return body === undefined ? new Response('gone', { status: 404 }) : new Response(body);
  });
}

test('markup reads as the plain text a person sees, with a hard space as a space', () => {
  expect(plain('<P>5&#160;mg &amp; 10 mg&#x2014;<I>daily</I></P>')).toBe('5 mg & 10 mg— daily');
  // CDC writes its quotes and dashes as names; left as names, a quote from the page would never match.
  expect(plain('Anyone &mdash; patients &ndash; or &ldquo;topping off&rdquo; a provider&rsquo;s dispenser')).toBe(
    'Anyone \u2014 patients \u2013 or \u201ctopping off\u201d a provider\u2019s dispenser',
  );
  expect(plain('&unknown; stays')).toBe('&unknown; stays');
  // A name in another case is another character, except the few every page writes either way.
  expect(plain('5&NBSP;mg &AMP; &Mdash; &Micro;')).toBe('5 mg & &Mdash; &Micro;');
  expect(plain('2&frac12; tablets')).toBe('2\u00bd tablets');
  // A name every object has is not an entity, and a number that is no character stays as written.
  expect(plain('&constructor; &toString; &#x110000; &#99999999;')).toBe('&constructor; &toString; &#x110000; &#99999999;');
  // Marks nobody sees are not handed on, or a quote would carry them.
  expect(plain('hydro&shy;chloro&#8203;thiazide\u00ad \u200c25\ufeff mg&lrm;&rlm;\u200e\u200f\u2060\u2064')).toBe('hydrochlorothiazide 25 mg');
  expect(plain('once\rdaily\u2028with\u2029food\u000cnow\u0085then')).toBe('once daily with food now then');
  // A `>` inside a quoted value does not end the tag.
  expect(plain('<a data-x="a>b" title=\'c>d\'>link</a> text')).toBe('link text');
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

// The FDA's page template: the h1 and the date box sit outside the one element with role="main".
const fdaPage = (body: string) => `<!DOCTYPE html><html><body><nav><h2 class="lcds-primary-nav__group-heading">Products</h2></nav>
<main><article id="main-content" class="article main-content container-fluid" role="article">
<header class="row content-header"><h1 class="content-title text-center">FDA Name Differentiation Project</h1></header>
<aside class="col-md-2" role="complementary"><ul><li><a href="/drugs">Drugs</a></li></ul></aside>
<div class="col-md-8" role="main">
${body}
<!--BEGIN QUALTRICS WEBSITE FEEDBACK SNIPPET--><div id="ZN_1"><!--DO NOT REMOVE-CONTENTS PLACED HERE--></div><!--END WEBSITE FEEDBACK SNIPPET-->
</div>
<aside class="col-md-2" role="complementary"><section id="block-entityviewcontent-4"><div class="region region-">
  <aside class="lcds-card lcds-card--border-top" ><ul role="menu" class="lcds-description-list">
  <li role="menuitem" class="node-current-date lcds-description-list__item"><div>
      <h2 class="lcds-description-list__item-heading">Content current as of:</h2>
      <p class="lcds-description-list__item-text"><time datetime="2026-06-12T11:24:00Z">06/12/2026</time>
</p></div></li></ul></aside></div></section></aside>
</article></main><footer>FDA footer</footer></body></html>`;

const tallMan = fdaPage(`<h2 class="text-align-center">FDA List of Established Drug Names Recommended to Use Tall Man Lettering (TML)</h2>
<p>Tall man lettering (TML) is a technique that uses uppercase lettering to help differentiate look-alike drug names.&nbsp; Starting on the left side of a drug name, TML highlights the differences between similar drug names by capitalizing dissimilar letters (e.g., vinBLAStine versus vinCRIStine and CISplatin versus CARBOplatin).<a href="#1"><sup><font size="2">1</font></sup></a>&nbsp; TML can be used along with color or bolding.</p>
<div class="inset-column"><div class="table-responsive">
<table border="1" cellpadding="0" cellspacing="0" class="table table-bordered table-striped" summary="Established drug names recommended to use tall man lettering " width="100%">
	<tbody>
		<tr>
			<th scope="col">Established Name</th>
			<th scope="col">Recommended Name</th>
		</tr>
		<tr>
			<td scope="row">Bupropion<br />
			Buspirone</td>
			<td scope="row">buPROPion<br />
			busPIRone</td>
		</tr>
	</tbody>
</table></div></div>
<p><a href="#top">Back to Top</a></p>`);

// A page with no h2: its text comes before any heading, and what follows is lists of links.
const errorsPage = fdaPage(`<p><a class="btn btn-default btn-sm" href="/fda-en-espanol/x" title="¿Qué es?">Español</a></p><p>The <a href="https://www.nccmerp.org/about-medication-errors">National Coordinating Council for Medication Error Prevention and Analysis</a> (NCC MERP) defines a medication error as any preventable event that may cause or lead to inappropriate medication use or patient harm while the medication is in the control of a healthcare provider, patient, or consumer.&nbsp;A medication error may or may not result in an adverse event.</p><div class="aside"><a href="/files/Form3500_0.jpg"><img loading="lazy" src="/files/Form3500_0.jpg" alt="Form 3500"></a><a class="btn btn-link" href="/form">Form 3500</a></div><div class="embed-responsive embed-responsive-16by9"><iframe allowfullscreen frameborder="0" height="315" src="https://www.youtube.com/embed/6QGBHQfg52Y"></iframe></div><hr><h3>FDA Guidance for Industry</h3><p>We update guidances periodically.</p><p><a href="/media/72144/download?attachment" title="Contents of a Complete Submission">FDA guidance for industry, Contents of a Complete Submission for the Evaluation of Proprietary Names</a></p><p><a href="/media/2">FDA guidance for industry, Safety Considerations for Container Labels and Carton Labeling Design to Minimize Medication Errors</a></p><h3>Resources For You</h3><ul><li><a href="/a">Medication Errors: Technical Series on Safer Primary Care</a></li></ul>`);

// The CDC's template: everything is inside <main role="main">, the article among title bars, rails and a sources block.
const cdcPage = `<!DOCTYPE html><html><head><style>.x{}</style></head><body>
<main  class="container cdc-main" role="main" aria-label="Main Content Area">
<div class="cdc-page-title cdc-page-offset syndicate"><h1>Clinical Safety: Hand Hygiene for Healthcare Workers</h1></div>
<section class="cdc-page-title-bar cdc-page-offset noindex cdc-page-title-bar--audience">
		<div class="cdc-page-title-bar__item cdc-page-title-bar__item--audience">
			For Health Care Providers		</div>
	<div class="cdc-page-title-bar__content">
					<time class="cdc-page-title-bar__item cdc-page-title-bar__item--date" datetime="2026-12-04 05:00:00">
				Dec. 4, 2026			</time>
			</div>
</section>
<div class="cdc-dfe-body "><div class="cdc-dfe-body__center ">
<div class="dfe-section__nav hide" id="dfe-section__nav"></div>
<h2 class="editor-block--title" id="heading-2b__ymzdkq">Key points</h2>
<p>Cleaning your hands reduces the spread of germs &mdash; including those resistant to antibiotics.</p>
<a class="onThisPageAnchor" id="x-recommendations" name="Recommendations" title="Recommendations"><!-- --></a>
<h2 class="editor-block--title" id="heading-r">Recommendations</h2>
					<h3 class="accordion-header">
						<button aria-controls="accordion-panel-TzivzZT51G" aria-expanded="false" class="accordion-button collapsed" data-bs-target="#accordion-panel-TzivzZT51G" data-bs-toggle="collapse" type="button">
							<span>Know how to use alcohol-based hand sanitizer (ABHS)</span>
						</button>
					</h3>
					<div class="accordion-collapse collapse" id="accordion-panel-TzivzZT51G">
						<div class="accordion-body">
							<ol class="nested-list nested-list--letters ">
<li class="level-1">Put product on hands and rub hands together.</li>
<li class="level-1">Cover all surfaces and rub until hands feel dry.<ol>
<li class="level-2">This should take around 20 seconds.</li>
</ol>
</li>
<li class="level-1"><strong><strong>Pay attention to the areas providers frequently miss</strong></strong><span class="cdc-references-cite"><a class="cdc-references-cite__link" href="#cdcreference_3" aria-label="Reference link 3">3</a></span><strong>:</strong><ol>
<li class="level-2">Thumbs</li>
</ol></li></ol></div></div>
					<h3 class="accordion-header"><button class="accordion-button collapsed" type="button"><span>Know the safety risks of refilling or &ldquo;topping off&rdquo; soap</span></button></h3>
					<div class="accordion-collapse collapse"><div class="accordion-body"><p>Do not add soap to a partially empty dispenser; a provider&rsquo;s hands can be contaminated.</p></div></div>
<div class="dfe-block dfe-block--keep_reading" data-metric-block="keep-reading"><h3>Keep Reading</h3><a href="/x">About Hand Hygiene</a></div>
</div><div class="cdc-dfe-body__right page-right-rail"><aside class="page-right-rail__static noindex" role="complementary"><h2 class="on-this-page__heading">On This Page</h2><ul><li>Key points</li></ul></aside></div></div>
<section class="container page-mobile-bar"><time class="page-mobile-bar__item page-mobile-bar__item--date" datetime="2026-12-04 00:00:00">Dec. 4, 2026</time></section>
<div class="page-content-sources noindex"><h2>Sources and Page Info</h2><div class="updated-date"><span>Updated:</span> February 27, 2024</div><ol id="page_references"><li>Boyce JM. Guideline for hand hygiene.</li></ol></div>
</main><footer>CDC footer</footer><script>var a = "<h2>not a heading</h2>";</script></body></html>`;

test('an FDA page gives its article alone, with its date, a table read row by row and nothing from around it', () => {
  const { version, sections } = webSections(tallMan, 'FDA');
  expect(version).toBe('content current as of 2026-06-12');
  expect(sections.map((s) => s.heading)).toEqual(['FDA List of Established Drug Names Recommended to Use Tall Man Lettering (TML)']);
  const text = sections[0].text;
  expect(text).toContain('by capitalizing dissimilar letters (e.g., vinBLAStine versus vinCRIStine and CISplatin versus CARBOplatin). TML can be used');
  expect(text).toContain('Established Name | Recommended Name | ; Bupropion Buspirone | buPROPion busPIRone | ;');
  for (const stray of ['Content current as of', 'Products', 'Drugs', 'QUALTRICS', 'footer', 'CARBOplatin). 1']) expect(text).not.toContain(stray);
});

test('text before any heading is a section under the page\u2019s own title, and a list of links is not a section', () => {
  const { sections } = webSections(errorsPage, 'FDA');
  expect(sections.map((s) => s.heading)).toEqual(['FDA Name Differentiation Project']);
  expect(sections[0].text).toMatch(/^The National Coordinating Council .* may or may not result in an adverse event\.$/);
  for (const stray of ['Español', 'Form 3500', 'Guidance']) expect(sections[0].text).not.toContain(stray);
});

test('a CDC page is split at its headings, with its button headings read and its rails, marks and sources left out', () => {
  const { version, sections } = webSections(cdcPage, 'CDC');
  expect(version).toBe('page dated 2026-12-04');
  expect(sections.map((s) => s.heading)).toEqual([
    'Key points',
    'Know how to use alcohol-based hand sanitizer (ABHS)',
    'Know the safety risks of refilling or \u201ctopping off\u201d soap',
  ]);
  expect(sections[0].text).toBe('Cleaning your hands reduces the spread of germs \u2014 including those resistant to antibiotics.');
  expect(sections[1].text).toContain('This should take around 20 seconds.');
  expect(sections[1].text).toContain('frequently miss :');
  expect(sections[2].text).toContain('a provider\u2019s hands');
  const all = sections.map((s) => s.text).join(' ');
  for (const stray of ['For Health Care Providers', 'Keep Reading', 'On This Page', 'Updated:', 'Boyce', 'not a heading']) expect(all).not.toContain(stray);
});

test('a page that is not the article expected is refused, and one without a date has no version', () => {
  expect(() => webSections('<html><body><h1>Moved</h1><p>See our new site.</p></body></html>', 'FDA')).toThrow();
  expect(() => webSections('<html><body><div role="main"><p>No title.</p></div></body></html>', 'CDC')).toThrow();
  expect(() => webSections('<h1>Site name</h1><div role="main"><p>The title is outside the page\u2019s main part.</p></div>', 'CDC')).toThrow();
  expect(webSections('<main><h1>Title</h1><div role="main"><div><p>Some text.</p></div><p>More.</p></div></main>', 'CDC')).toEqual({
    version: null,
    sections: [{ code: '', heading: 'Title', text: 'Some text. More.' }],
  });
});

test('code, hidden text and a site\u2019s own header never pass for the article', () => {
  const page = `<html><head><script>var a = '</main><div role="main">';</script></head><body>
<header><h1 class='logo'>U.S. Food and Drug Administration</h1><time datetime="2001-01-01">old news</time></header>
<main><header><h1>Reporting Serious Problems to FDA</h1></header>
<div class='col-md-8' role='main'>
<script>document.write('<div>');</script><noscript>Enable JavaScript.</noscript><style>.a > .b { color: red }</style>
<p>MedWatch is the program for reporting serious reactions.<a href='#1'><sup>1</sup></a> A dose of 2 mg/m<sup>2</sup> is given.<sup><a href="/notes">2</a></sup></p>
<a class='btn btn-default' href="/es" title="a > b">Español</a><span class="sr-only">Skip to main content</span><span aria-hidden="true">icon text</span><div hidden>Hidden panel</div>
<p><a href="#top">Back to Top</a></p>
</div>
<aside><ul><li class="node-current-date"><h2>Content current as of:</h2><p><time datetime='2025-09-26T11:37:00Z'>09/26/2025</time></p></li></ul></aside>
</main></body></html>`;
  expect(webSections(page, 'FDA')).toEqual({
    version: 'content current as of 2025-09-26',
    sections: [
      {
        code: '',
        heading: 'Reporting Serious Problems to FDA',
        text: 'MedWatch is the program for reporting serious reactions. A dose of 2 mg/m2 is given.',
      },
    ],
  });
  // A link within the page that is words stays in its sentence, and a name inside another attribute's value is not that attribute.
  const worded = `<main><h1>Title</h1><div role="main" aria-label="the role of main"><p class="a hidden b" title="show hidden text">See the <a href="#dose">dosing table</a> below.<a href="#fn2">[2]</a> <a href='#top'>Back to top</a></p></div></main>`;
  expect(webSections(worded, 'CDC').sections).toEqual([{ code: '', heading: 'Title', text: 'See the dosing table below.' }]);
  // With no date box, an FDA page has no version: another <time> on it is not its date.
  expect(webSections(page.replace('node-current-date', 'other'), 'FDA').version).toBeNull();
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

test('every source is a primary site, and every label is a drug card’s own label or one approved without a card', () => {
  const cardUrls = drugCards.map((c) => c.source.url);
  for (const label of labels) expect(cardUrls.includes(labelPage(label.setid))).toBe(label.card !== false);
  // The labels read with no card are these, each at its approved set id; a new one is approved first.
  expect(labels.filter((l) => l.card === false).map((l) => [l.brand, l.setid])).toEqual([
    ['Zocor', '8f55d5de-5a4f-4a39-8c84-c53976dd6af9'],
    ['Diovan', '5ddba454-f3e6-43c2-a7a6-58365d297213'],
    ['Aldactone', '0fed2822-3a03-4b64-9857-c682fcd462bc'],
    ['Xarelto', '10db92f9-2300-4a80-836b-673e1ae91610'],
    ['Jantoven', '19a69a72-ac5d-45d5-a94d-a5aaecbe4730'],
    ['Glucotrol XL', 'eed99b60-d043-4249-9b2a-f05e46fb588d'],
    ['Jardiance', 'faf3dd6a-9cd0-39c2-0d2e-232cb3f67565'],
    ['Farxiga', '72ad22ae-efe6-4cd6-a302-98aaee423d69'],
    ['Ozempic', 'adec4fd2-6858-4c99-91d4-531f5f2a2d79'],
    ['Trulicity', '463050bd-2b1c-40f5-b3c3-0a04bb433309'],
    ['Humalog', 'c8ecbd7a-0e22-4fc7-a503-faa58c1b6f3f'],
    ['Basaglar', '0ad21db3-2b1c-4ed9-a687-bdd6a74d0aae'],
    ['Prozac', 'c88f33ed-6dfb-4c5e-bc01-d8e36dd97299'],
    ['Celexa', '4259d9b1-de34-43a4-85a8-41dd214e9177'],
    ['Effexor XR', 'c848a5d8-ba94-4c84-80e3-0bf35fb8e32e'],
    ['Wellbutrin XL', 'a435da9d-f6e8-4ddc-897d-8cd2bf777b21'],
    ['Neurontin', '97935fd9-1d4a-43b6-a5d9-de994591187b'],
    ['Lyrica', 'd4734e7d-5079-455e-8ff5-8f4539c998a9'],
    ['Lamictal', 'd7e3572d-56fe-4727-2bb4-013ccca22678'],
    ['Keppra', '3ca9df05-a506-4ec8-a4fe-320f1219ab21'],
    ['Topamax', '21628112-0c47-11df-95b3-498d55d89593'],
    ['Abilify', 'c040bd1d-45b7-49f2-93ea-aed7220b30ac'],
    ['Concerta', '1a88218c-5b18-4220-8f56-526de1a276cd'],
    ['Vyvanse', '704e4378-ca83-445c-8b45-3cfa51c1ecad'],
    ['Cipro', '888dc7f9-ad9c-4c00-8d50-8ddfd9bd27c0'],
    ['Valtrex', 'f8e0d8f8-cb73-4206-a484-88f5c4fbd719'],
    ['Advair Diskus', '4eeb5f6a-593f-4a9e-9692-adefa2caf8fc'],
    ['Symbicort', 'fafa4cf1-99c2-43d5-73ad-51f256de3be0'],
    ['Spiriva HandiHaler', '820839ef-e53d-47e8-a3b9-d911ff92e6a9'],
    ['Pepcid', 'a06502d9-7903-4f37-833e-e5763d502def'],
    ['Nexium', 'f4853677-1622-4037-688b-fdf533a11d96'],
    ['Fosamax', '14e931fd-2c5f-4d90-b7db-5980706f4a56'],
    ['Proscar', '6f988153-fc74-4ca4-b29a-111f750c4a4b'],
    ['Premarin', '258e1602-a3cf-4ccc-ca80-73dbbfb812ff'],
    ['Viagra', '0b0be196-0c62-461c-94f4-9a35339b4501'],
  ]);
  expect(new Set(labels.map((l) => l.setid)).size).toBe(labels.length);
  for (const label of labels) expect(label.setid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  // The writer reads every card's label but the two DailyMed serves no XML for.
  const read = labels.map((l) => l.brand);
  expect(drugCards.map((c) => c.brand).filter((brand) => !read.includes(brand)).sort()).toEqual(['Flomax', 'Glucophage']);
  const hosts = (['medications', 'federal', 'safety', 'orderEntry'] as const).flatMap((d) => docsFor(d).map((doc) => new URL(doc.sourceUrl).host));
  expect(new Set(hosts)).toEqual(new Set(['dailymed.nlm.nih.gov', 'www.ecfr.gov', 'www.fda.gov', 'www.cdc.gov']));
  for (const page of pages) expect(page.url).toMatch(page.site === 'FDA' ? /^https:\/\/www\.fda\.gov\// : /^https:\/\/www\.cdc\.gov\//);
});

test('each domain is written from the sources approved for it', () => {
  const kinds = (domain: Parameters<typeof docsFor>[0]) => new Set(docsFor(domain).map((doc) => new URL(doc.sourceUrl).host));
  expect(kinds('medications')).toEqual(new Set(['dailymed.nlm.nih.gov']));
  expect(kinds('federal')).toEqual(new Set(['www.ecfr.gov', 'www.fda.gov']));
  // No label: a label's warnings are adverse effects, which the outline puts under Medications.
  expect(kinds('safety')).toEqual(new Set(['www.ecfr.gov', 'www.fda.gov', 'www.cdc.gov']));
  // A label's dosing text read as fact is a Medications question, so Order Entry reads labels for sums alone.
  expect(kinds('orderEntry')).toEqual(new Set(['www.ecfr.gov']));
  expect(docsFor('orderEntry').map((d) => d.sourceTitle)).toEqual(rules.filter((r) => r.domain === 'orderEntry').map(ruleTitle));
  expect(new Set(docsFor('orderEntry', true).map((doc) => new URL(doc.sourceUrl).host))).toEqual(new Set(['dailymed.nlm.nih.gov']));
  expect(docsFor('federal').map((d) => d.sourceTitle)).toEqual([
    ...rules.filter((r) => r.domain === 'federal').map(ruleTitle),
    ...pages.filter((p) => p.domain === 'federal').map((p) => `${p.name} (FDA)`),
  ]);
  // Only Federal Requirements reads a CPSC or EPA rule; only Patient Safety an OSHA rule or a CDC page.
  expect(rules.filter((r) => r.agency !== 'FDA' && r.agency !== 'DEA').map((r) => [r.domain, ruleTitle(r)])).toEqual([
    ['federal', '16 CFR Part 1700, Poison Prevention Packaging (CPSC)'],
    ['federal', '40 CFR Part 266 Subpart P, Hazardous Waste Pharmaceuticals (EPA)'],
    ['safety', '29 CFR 1910.1030, Bloodborne Pathogens (OSHA)'],
  ]);
  expect(rules.filter((r) => r.agency === 'DEA').every((r) => r.domain === 'federal')).toBe(true);
  expect(pages.filter((p) => p.site === 'CDC').every((p) => p.domain === 'safety')).toBe(true);
  expect(docsFor('safety').map((d) => d.sourceTitle)).toEqual([
    '21 CFR Part 208, Medication Guides for Prescription Drug Products (FDA)',
    '21 CFR 201.66, Format and Content Requirements for Over-the-Counter (OTC) Drug Product Labeling (FDA)',
    '29 CFR 1910.1030, Bloodborne Pathogens (OSHA)',
    ...safetyPages.map((p) => `${p.name} (${p.site})`),
  ]);
  // The pages approved for Patient Safety; one fewer or one more is a change to approve.
  expect(safetyPages.map((p) => p.url.replace(/^https:\/\/www\.(fda|cdc)\.gov\//, '$1: '))).toEqual([
    'fda: drugs/medication-errors-related-cder-regulated-drug-products/fda-name-differentiation-project',
    'fda: safety/medwatch-fda-safety-information-and-adverse-event-reporting-program/reporting-serious-problems-fda',
    'fda: safety/reporting-serious-problems-fda/what-serious-adverse-event',
    'fda: drugs/drug-safety-and-availability/medication-errors-related-cder-regulated-drug-products',
    'cdc: clean-hands/hcp/clinical-safety/index.html',
    'cdc: vaccine-safety-systems/vaers/index.html',
    'cdc: injection-safety/hcp/clinical-safety/index.html',
    'cdc: vaccines/hcp/administration/during.html',
    'cdc: vaccines/hcp/administration/after.html',
    'fda: safety/reporting-serious-problems-fda/product-problems',
    'fda: drugs/drug-recalls/understanding-drug-recalls-what-know-and-what-do',
    'fda: drugs/understanding-over-counter-medicines/over-counter-drug-facts-label',
    'cdc: pinkbook/hcp/table-of-contents/chapter-5-vaccine-storage-and-handling.html',
    'cdc: pinkbook/hcp/table-of-contents/chapter-6-vaccine-administration.html',
    'cdc: injection-safety/hcp/infection-control/index.html',
    'cdc: niosh/healthcare/risk-factors/bloodborne-infectious-diseases.html',
    'cdc: infection-control/hcp/isolation-precautions/appendix-a-table-4.html',
    'cdc: niosh/healthcare/risk-factors/chemical-hazards.html',
    'cdc: niosh/healthcare/hazardous-drugs/antineoplastic-agents.html',
  ]);
});

test('a rule’s link names its own chapter, and a part read in part names only its own sections', () => {
  expect(rulePage({ part: '1306', chapter: 'II' })).toBe('https://www.ecfr.gov/current/title-21/chapter-II/part-1306');
  expect(rulePage({ part: '207', chapter: 'I' })).toBe('https://www.ecfr.gov/current/title-21/chapter-I/part-207');
  // Titles 16 and 40 are linked with their subchapter and title 29 with its subtitle, as the eCFR addresses them.
  const linkOf = (agency: string) => rulePage(rules.find((r) => r.agency === agency)!);
  expect(linkOf('CPSC')).toBe('https://www.ecfr.gov/current/title-16/chapter-II/subchapter-E/part-1700');
  expect(linkOf('EPA')).toBe('https://www.ecfr.gov/current/title-40/chapter-I/subchapter-I/part-266/subpart-P');
  expect(linkOf('OSHA')).toBe('https://www.ecfr.gov/current/title-29/subtitle-B/chapter-XVII/part-1910/section-1910.1030');
  expect(rules.filter((r) => r.subchapter !== undefined).map((r) => r.agency)).toEqual(['CPSC', 'EPA']);
  expect(rules.filter((r) => r.subtitle !== undefined).map((r) => r.agency)).toEqual(['OSHA']);
  // A section's link is its own, so its questions are held and counted apart from the rest of its part.
  expect(rulePage(rules.find((r) => r.section === '201.66')!)).toBe('https://www.ecfr.gov/current/title-21/chapter-I/part-201/section-201.66');
  expect(new Set(rules.map(rulePage)).size).toBe(rules.length);
  expect(ruleXml('2026-11-27', { part: '1306' })).toBe('https://www.ecfr.gov/api/versioner/v1/full/2026-11-27/title-21.xml?part=1306');
  expect(ruleXml('2026-11-25', { title: 40, part: '266', subpart: 'P' })).toBe('https://www.ecfr.gov/api/versioner/v1/full/2026-11-25/title-40.xml?part=266&subpart=P');
  // A section asked for alone.
  expect(ruleXml('2026-11-24', rules.find((r) => r.agency === 'OSHA')!)).toBe('https://www.ecfr.gov/api/versioner/v1/full/2026-11-24/title-29.xml?part=1910&section=1910.1030');
  for (const rule of rules) {
    expect(rule.chapter).toBe({ FDA: 'I', DEA: 'II', CPSC: 'II', EPA: 'I', OSHA: 'XVII' }[rule.agency]);
    expect(rule.title).toBe({ FDA: undefined, DEA: undefined, CPSC: 16, EPA: 40, OSHA: 29 }[rule.agency]);
    for (const code of [...(rule.only ?? []), ...(rule.section === undefined ? [] : [rule.section])]) expect(code.startsWith(`${rule.part}.`)).toBe(true);
    // One or the other: a section asked for alone has nothing left to pick from.
    expect(rule.section !== undefined && rule.only !== undefined).toBe(false);
  }
  // The sections approved of each part read in part; one fewer or one more is a change to approve.
  expect(rules.filter((r) => r.only !== undefined).map((r) => [r.part, r.only])).toEqual([
    ['1300', ['1300.01']],
    ['1301', ['1301.11', '1301.12', '1301.75', '1301.76', '1301.90', '1301.91', '1301.92', '1301.93']],
    ['1308', ['1308.12', '1308.13', '1308.14', '1308.15']],
    ['1311', ['1311.100', '1311.200']],
    ['1314', ['1314.05', '1314.20', '1314.25', '1314.30', '1314.35']],
    ['7', ['7.3', '7.40', '7.42', '7.49', '7.50']],
    ['1700', ['1700.1', '1700.14', '1700.15']],
    ['266', ['266.500', '266.505', '266.506', '266.507']],
    ['207', ['207.33', '207.35', '207.37']],
    ['210', ['210.3']],
    ['211', ['211.130', '211.137', '211.150', '211.204']],
    ['201', ['201.2', '201.17', '201.18', '201.25']],
  ]);
  // A part read whole is one that is all about what its domain asks.
  expect(rules.filter((r) => r.only === undefined && r.section === undefined).map((r) => r.part)).toEqual(['1304', '1305', '1306', '1317', '290', '208', '206']);
  expect(rules.filter((r) => r.section !== undefined).map((r) => [r.domain, r.part, r.section])).toEqual([
    ['safety', '201', '201.66'],
    ['safety', '1910', '1910.1030'],
  ]);
});

test('an FDA part gives only the sections approved, never the rest of the part', async () => {
  const fda = rules.filter((r) => r.domain === 'orderEntry');
  const fetcher = serving({ [TITLES_URL]: titles, ...Object.fromEntries(fda.map((r) => [ruleXml('2026-11-27', r), fdaPartFor(r.part, r.only ?? [`${r.part}.3`])])) });
  // Asked for more than there are, the rules are all it reads: no label is fetched.
  const { passages, unavailable } = await loadPassages('orderEntry', 2 * fda.length, fetcher, () => 0);
  expect(unavailable).toBe(0);
  for (const call of fetcher.mock.calls) expect(String(call[0])).toContain('www.ecfr.gov');
  expect(passages.map((p) => p.sourceUrl)).toEqual(fda.map((r) => rulePage(r)));
  for (const p of passages) {
    const rule = fda.find((r) => p.sourceUrl === rulePage(r));
    expect(p).toMatchObject({ domain: 'orderEntry', sourceTitle: `21 CFR Part ${rule?.part}, ${rule?.name} (FDA)`, sourceVersion: 'eCFR as of 2026-11-27' });
    // A part read whole gives any of its sections; one read in part, only those approved.
    if (rule?.only !== undefined) {
      expect(rule.only.map((code) => `§ ${code} Allowed.`)).toContain(p.heading);
      expect(p.text).not.toContain('plumbing');
    }
  }
  // Whichever stretch is drawn, it is from an approved section.
  for (const spin of [0.5, 0.99]) {
    const again = await loadPassages('orderEntry', 40, fetcher, () => spin);
    expect(again.passages).toHaveLength(fda.length);
    for (const p of again.passages.filter((q) => fda.find((r) => q.sourceUrl === rulePage(r))?.only !== undefined)) expect(p.heading).toMatch(/Allowed\.$/);
  }
});

test('a batch of one passage starts with any kind of source, not always a rule', async () => {
  const fetcher = serving({
    [TITLES_URL]: titles,
    [ruleXml('2026-11-27', { part: '208' })]: fdaPartFor('208', ['208.20']),
    ...Object.fromEntries(pages.map((page) => [page.url, page.site === 'FDA' ? tallMan : cdcPage.replace('reduces the spread of germs', `reduces the spread of germs. ${filler('Clean hands before touching a patient.')}`)])),
  });
  const hostOf = async (spin: number) => new URL((await loadPassages('safety', 1, fetcher, () => spin)).passages[0].sourceUrl).host;
  expect(await hostOf(0)).toBe('www.ecfr.gov');
  expect(await hostOf(0.99)).toMatch(/^www\.(fda|cdc)\.gov$/);
});

test('a Patient Safety passage comes from an approved page, read as the article it is', async () => {
  const fetcher = serving({ [pages[0].url]: tallMan, [pages[4].url]: cdcPage.replace('reduces the spread of germs', `reduces the spread of germs. ${filler('Clean hands before touching a patient.')}`) });
  const all = docsFor('safety').length;
  const { passages, unavailable } = await loadPassages('safety', all, fetcher, () => 0);
  // The rules and the pages not served are counted, not replaced.
  expect(unavailable).toBe(all - 2);
  expect(passages.map((p) => [p.sourceTitle, p.sourceUrl, p.sourceVersion, p.heading])).toEqual([
    ['Name Differentiation Project, tall man lettering (FDA)', pages[0].url, 'content current as of 2026-06-12', 'FDA List of Established Drug Names Recommended to Use Tall Man Lettering (TML)'],
    ['Hand Hygiene for Healthcare Workers (CDC)', pages[4].url, 'page dated 2026-12-04', 'Key points'],
  ]);
  expect(fetcher.mock.calls[0][1]).toMatchObject({ headers: { Accept: 'application/xml, application/json, text/html' } });
});

test('Patient Safety reads one section of each of its two other rules, each asked for alone at its own title\u2019s date', async () => {
  const osha = rules.find((r) => r.agency === 'OSHA')!;
  // As the eCFR answers for one section: the section is the root, with no part around it.
  const alone = `<?xml version="1.0" encoding="UTF-8"?>
<DIV8 N="1910.1030" TYPE="SECTION" hierarchy_metadata="{&quot;path&quot;:&quot;/on/_SUBSTITUTE_DATE_/title-29/section-1910.1030&quot;,&quot;citation&quot;:&quot;29 CFR 1910.1030&quot;}">
<HEAD>\u00a7 1910.1030 Bloodborne pathogens.</HEAD>
<P>(a) <I>Scope and Application.</I> This section applies to all occupational exposure to blood. ${filler('Contaminated needles shall not be bent or recapped.')}</P></DIV8>`;
  const fetcher = serving({
    [TITLES_URL]: titles,
    [ruleXml('2026-11-27', { part: '208' })]: fdaPartFor('208', ['208.20']),
    [ruleXml('2026-11-27', { part: '201', section: '201.66' })]: alone.replace(/1910\.1030/g, '201.66').replace('title-29', 'title-21').replace('Bloodborne pathogens', 'Format and content requirements'),
    [ruleXml('2026-11-24', osha)]: alone,
  });
  // Drawn first, the three rules are all read.
  const { passages } = await loadPassages('safety', 3, fetcher, () => 0);
  expect(passages.map((p) => [p.sourceTitle, p.heading, p.sourceUrl, p.sourceVersion])).toEqual([
    ['21 CFR Part 208, Medication Guides for Prescription Drug Products (FDA)', '\u00a7 208.0 Scope.', 'https://www.ecfr.gov/current/title-21/chapter-I/part-208', 'eCFR as of 2026-11-27'],
    [
      '21 CFR 201.66, Format and Content Requirements for Over-the-Counter (OTC) Drug Product Labeling (FDA)',
      '\u00a7 201.66 Format and content requirements.',
      'https://www.ecfr.gov/current/title-21/chapter-I/part-201/section-201.66',
      'eCFR as of 2026-11-27',
    ],
    [
      '29 CFR 1910.1030, Bloodborne Pathogens (OSHA)',
      '\u00a7 1910.1030 Bloodborne pathogens.',
      'https://www.ecfr.gov/current/title-29/subtitle-B/chapter-XVII/part-1910/section-1910.1030',
      'eCFR as of 2026-11-24',
    ],
  ]);
  expect(passages[2].text).toContain('shall not be bent or recapped');
  // Neither part is asked for whole.
  expect(fetcher.mock.calls.map((call) => String(call[0])).filter((url) => url.includes('part=201'))).toEqual([
    'https://www.ecfr.gov/api/versioner/v1/full/2026-11-27/title-21.xml?part=201&section=201.66',
  ]);
  const asked = fetcher.mock.calls.map((call) => String(call[0]));
  expect(asked.filter((url) => url.includes('title-29.xml'))).toEqual(['https://www.ecfr.gov/api/versioner/v1/full/2026-11-24/title-29.xml?part=1910&section=1910.1030']);
});

test('the recall rule and the recalls page are compared with each other, and no other source is', () => {
  const rule = rulePage(rules.find((r) => r.part === '7')!);
  const page = pages.find((p) => p.name.startsWith('Understanding Drug Recalls'))!.url;
  expect(alikeUrls(rule)).toEqual([page]);
  expect(alikeUrls(page)).toEqual([rule]);
  const all = (['medications', 'federal', 'safety', 'orderEntry'] as const).flatMap((d) => docsFor(d).map((doc) => doc.sourceUrl));
  expect(all.filter((url) => alikeUrls(url).length > 0).sort()).toEqual([rule, page].sort());
});

test('a page read in part gives only the headings approved', async () => {
  // One heading fewer or more is a change to approve.
  expect(pages.filter((p) => p.only !== undefined).map((p) => [p.name, p.only])).toEqual([
    ['Vaccine Administration: During Vaccination', ['Vaccine Preparation', 'Single-dose Vial (SDV)', 'Manufacturer-Filled Syringe (MFS)', 'Multidose Vial (MDV)', 'Filling Syringes', 'Remember to label each syringe with:']],
    ['Chapter 5: Vaccine Storage and Handling', ['Storing Vaccine', 'Temperature Excursions (Out-of-Range Temperatures)', 'Vaccine and Equipment Disposal', 'Predrawing Vaccines']],
    ['Chapter 6: Vaccine Administration', ['Infection Control', 'Choose the Correct Vaccine', 'Check the Expiration Date of the Vaccine or Diluent', 'Reconstitute Lyophilized Vaccine', 'Choose the Correct Supplies to Administer Vaccines by Injection', 'Filling Syringes', 'Vaccine and Supply Disposal', 'Managing Acute Reactions after Vaccination', 'Reporting an Adverse Event', 'Vaccine Administration Errors']],
    ['Chemical Hazards Risk Factors', ['Aerosolized medications', 'Antineoplastic drugs']],
  ]);
  const page = pages.find((p) => p.name === 'Chemical Hazards Risk Factors')!;
  const long = cdcPage.replace('reduces the spread of germs', `reduces the spread of germs. ${filler('Clean hands before touching a patient.')}`);
  const fetcher = serving({ [page.url]: long.replace('>Key points<', '>Antineoplastic drugs<') });
  const doc = docsFor('safety').find((d) => d.sourceUrl === page.url)!;
  expect(webSections(long, 'CDC').sections.length).toBeGreaterThan(1);
  const { sections } = await doc.load(async (url) => (await fetcher(url)).text());
  expect(sections.map((s) => s.heading)).toEqual(['Antineoplastic drugs']);
  // With neither heading, the page gives nothing rather than its other sections.
  expect((await doc.load(async () => long)).sections).toEqual([]);
});

test('a page that has moved is counted as unavailable, not read from wherever it went', async () => {
  const moved = (url: string) => {
    const response = new Response(tallMan);
    Object.defineProperty(response, 'url', { value: url });
    return response;
  };
  const elsewhere = jest.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => moved('https://www.fda.gov/somewhere-else'));
  const gone = await loadPassages('safety', 7, elsewhere, () => 0);
  expect(gone).toMatchObject({ passages: [], unavailable: 7 });
  // Each is named with its reason, so a person can tell a moved page from a rule with no date.
  expect(gone.failed).toHaveLength(7);
  expect(gone.failed).toContainEqual({ source: `${pages[0].name} (${pages[0].site})`, why: `${pages[0].url} has moved` });
  const redirected = jest.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const response = moved(String(input));
    Object.defineProperty(response, 'redirected', { value: true });
    return response;
  });
  expect((await loadPassages('safety', 7, redirected, () => 0)).passages).toEqual([]);
  // The same page answering from its own address is read.
  const inPlace = jest.fn(async (input: RequestInfo | URL, _init?: RequestInit) => (String(input) === pages[0].url ? moved(pages[0].url) : new Response('gone', { status: 404 })));
  expect((await loadPassages('safety', 7, inPlace, () => 0)).passages.map((p) => p.sourceUrl)).toEqual([pages[0].url]);
});

test('a label passage is its own drug\u2019s text, from the sections its domain is written from', async () => {
  const fetcher = serving(Object.fromEntries(labels.map((l) => [labelXml(l.setid), splFor(l.brand)])));
  const { passages, unavailable } = await loadPassages('medications', 3, fetcher, () => 0);
  expect(unavailable).toBe(0);
  expect(passages).toHaveLength(3);
  expect(new Set(passages.map((p) => p.sourceUrl)).size).toBe(3);
  for (const p of passages) {
    const label = labels.find((l) => labelPage(l.setid) === p.sourceUrl);
    expect(p).toMatchObject({
      domain: 'medications',
      sourceTitle: `${label?.brand} label, DailyMed`,
      sourceVersion: 'label version 8, 2024-04-15',
      heading: '1 INDICATIONS AND USAGE',
    });
    expect(p.text).toContain(`${label?.brand} is indicated to reduce the risk of myocardial infarction & stroke`);
    expect(p.text).not.toContain('starting dosage');
  }
  expect(fetcher.mock.calls.map((c) => String(c[0])).sort()).toEqual(passages.map((p) => labelXml(p.sourceUrl.split('setid=')[1])).sort());
  // Every fetch carries a time limit, so a source that hangs is given up on.
  for (const call of fetcher.mock.calls) expect(call[1]?.signal).toBeInstanceOf(AbortSignal);
});

test('a calculation passage is a label\u2019s dosing section, never a rule or another section', async () => {
  expect(docsFor('orderEntry', true).map((d) => d.kind)).toEqual(labels.map(() => 'label'));
  const fetcher = serving(Object.fromEntries(labels.map((l) => [labelXml(l.setid), splFor(l.brand)])));
  const { passages, unavailable } = await loadPassages('orderEntry', 3, fetcher, () => 0, true);
  expect(unavailable).toBe(0);
  expect(passages.map((p) => p.heading)).toEqual(Array.from({ length: 3 }, () => '2 DOSAGE AND ADMINISTRATION'));
  for (const p of passages) {
    expect(p.text).toContain('starting dosage');
    expect(p.text).not.toContain('is indicated to reduce the risk');
  }
  for (const call of fetcher.mock.calls) expect(String(call[0])).toContain('dailymed.nlm.nih.gov');
});

test('a label that states no version has none, not a made-up one', () => {
  expect(splVersion(spl)).toBe('label version 8, 2024-04-15');
  expect(splVersion('<document><versionNumber value="8"/></document>')).toBeNull();
});

test('a federal passage is its own part\u2019s text, at the date the eCFR gives for that part\u2019s title, asked for once', async () => {
  const federal = rules.filter((r) => r.domain === 'federal');
  const federalPages = pages.filter((p) => p.domain === 'federal');
  const fetcher = serving({
    [TITLES_URL]: titles,
    ...Object.fromEntries(federal.map((r) => [ruleXml(ruleDate(r), r), fdaPartFor(r.part, r.only ?? [`${r.part}.12`])])),
    ...Object.fromEntries(federalPages.map((p) => [p.url, tallMan])),
  });
  const { passages, unavailable } = await loadPassages('federal', 100, fetcher, () => 0);
  expect(unavailable).toBe(0);
  expect(passages.map((p) => p.sourceUrl).sort()).toEqual([...federal.map((r) => rulePage(r)), ...federalPages.map((p) => p.url)].sort());
  for (const rule of federal) {
    const p = passages.find((q) => q.sourceUrl === rulePage(rule));
    expect(p).toMatchObject({ domain: 'federal', sourceTitle: ruleTitle(rule), sourceVersion: `eCFR as of ${ruleDate(rule)}` });
    // Only an approved section of a part read in part, never its scope section.
    if (rule.only !== undefined) expect(rule.only.map((code) => `\u00a7 ${code} Allowed.`)).toContain(p?.heading);
  }
  // Titles 16 and 40 are read at their own dates, and a subpart is asked for by its letter.
  expect(rulePage(federal.find((r) => r.title === 40)!)).toBe('https://www.ecfr.gov/current/title-40/chapter-I/subchapter-I/part-266/subpart-P');
  const asked = fetcher.mock.calls.map((c) => String(c[0]));
  expect(asked.filter((url) => url === TITLES_URL)).toHaveLength(1);
  expect(asked.sort()).toEqual([TITLES_URL, ...federal.map((r) => ruleXml(ruleDate(r), r)), ...federalPages.map((p) => p.url)].sort());
  expect(asked).toContain('https://www.ecfr.gov/api/versioner/v1/full/2026-11-20/title-16.xml?part=1700');
  expect(asked).toContain('https://www.ecfr.gov/api/versioner/v1/full/2026-11-25/title-40.xml?part=266&subpart=P');
});

test('a rule is not read when the eCFR gives no date for its title, and the pages still are', async () => {
  const federal = rules.filter((r) => r.domain === 'federal');
  const federalPages = pages.filter((p) => p.domain === 'federal');
  const fetcher = serving({
    [TITLES_URL]: JSON.stringify({ titles: [{ number: 20, up_to_date_as_of: '2026-11-01' }] }),
    ...Object.fromEntries(federalPages.map((p) => [p.url, tallMan])),
  });
  const { passages, failed } = await loadPassages('federal', 100, fetcher, () => 0);
  expect(passages.map((p) => p.sourceUrl).sort()).toEqual(federalPages.map((p) => p.url).sort());
  // Each rule is refused for its own title's missing date, never read at another title's.
  expect(failed.map((f) => [f.source, f.why]).sort()).toEqual(
    federal.map((r) => [ruleTitle(r), `eCFR gave no date for title ${r.title ?? 21}`]).sort(),
  );
});

test('each Federal rule and page is as likely as any other, so its few pages are not drawn as often as its rules', async () => {
  const federal = docsFor('federal');
  const federalPages = pages.filter((p) => p.domain === 'federal');
  const fetcher = serving({
    [TITLES_URL]: titles,
    ...Object.fromEntries(rules.filter((r) => r.domain === 'federal').map((r) => [ruleXml(ruleDate(r), r), fdaPartFor(r.part, r.only ?? [`${r.part}.12`])])),
    ...Object.fromEntries(federalPages.map((p) => [p.url, tallMan])),
  });
  // One even step through the draw for each document: every one comes up once.
  const drawn: string[] = [];
  for (let i = 0; i < federal.length; i += 1) {
    drawn.push((await loadPassages('federal', 1, fetcher, () => (i + 0.5) / federal.length)).passages[0].sourceUrl);
  }
  expect([...drawn].sort()).toEqual(federal.map((d) => d.sourceUrl).sort());
  expect(drawn.filter((url) => new URL(url).host === 'www.fda.gov')).toHaveLength(federalPages.length);
  expect(federalPages.length / federal.length).toBeLessThan(0.3);
});

test('a source that cannot be read is counted and not replaced', async () => {
  const { passages, unavailable } = await loadPassages('medications', 3, serving({}), () => 0);
  expect(passages).toEqual([]);
  expect(unavailable).toBe(3);
});

test("a label whose set id changed still answers for the page its questions were stored under", () => {
  const plavix = labels.find((l) => l.brand === 'Plavix')!;
  expect(earlierUrls(labelPage(plavix.setid))).toEqual(['https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=01b14603-8f29-4fa3-8d7e-9d523f802e0b']);
  const ambien = labels.find((l) => l.brand === 'Ambien')!;
  expect(earlierUrls(labelPage(ambien.setid))).toEqual(['https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=c36cadf4-65a4-4466-b409-c82020b42452']);
  // A label never moved, a rule and an unknown address have none.
  expect(earlierUrls(labelPage(labels.find((l) => l.brand === 'Lasix')!.setid))).toEqual([]);
  expect(earlierUrls('https://www.ecfr.gov/current/title-21/chapter-II/part-1306')).toEqual([]);
  // No old set id is still read, or is another label's.
  const old = labels.flatMap((l) => l.was ?? []);
  expect(labels.filter((l) => old.includes(l.setid))).toEqual([]);
});
