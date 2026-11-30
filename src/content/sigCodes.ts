import type { Source } from './questions';

// MedlinePlus: a code's meaning only. ISMP: that, and how a dose is written. Never a drug or legal fact.
export const abbreviations: Source = { title: 'MedlinePlus, Appendix B: Some Common Abbreviations', url: 'https://medlineplus.gov/appendixb.html' };
export const errorProne: Source = {
  title: 'ISMP, List of Error-Prone Abbreviations, Symbols, and Dose Designations',
  url: 'https://online.ecri.org/hubfs/ISMP/Resources/ISMP_ErrorProneAbbreviation_List.pdf',
};

// Codes that are mistaken for one another share a group, so a game's wrong meaning is a near miss.
// `group` null: no close neighbour, so the code is matched but never stated falsely.
export type SigGroup = 'when' | 'where' | 'route';
export type SigCode = { id: string; code: string; meaning: string; group: SigGroup | null; source: Source };

// Each meaning is the one its source gives, as the Order Entry questions quote it.
export const sigCodes: readonly SigCode[] = [
  { id: 'sig-prn', code: 'PRN', meaning: 'as needed', group: 'when', source: abbreviations },
  { id: 'sig-bid', code: 'BID', meaning: 'twice a day', group: 'when', source: abbreviations },
  { id: 'sig-tid', code: 'TID', meaning: 'three times a day', group: 'when', source: abbreviations },
  { id: 'sig-qid', code: 'QID', meaning: 'four times a day', group: 'when', source: abbreviations },
  { id: 'sig-qd', code: 'QD', meaning: 'every day', group: 'when', source: errorProne },
  { id: 'sig-qod', code: 'QOD', meaning: 'every other day', group: 'when', source: errorProne },
  { id: 'sig-qhs', code: 'QHS', meaning: 'nightly at bedtime', group: 'when', source: errorProne },
  { id: 'sig-od', code: 'OD', meaning: 'right eye', group: 'where', source: errorProne },
  { id: 'sig-os', code: 'OS', meaning: 'left eye', group: 'where', source: errorProne },
  { id: 'sig-ou', code: 'OU', meaning: 'each eye', group: 'where', source: errorProne },
  { id: 'sig-ad', code: 'AD', meaning: 'right ear', group: 'where', source: errorProne },
  { id: 'sig-as', code: 'AS', meaning: 'left ear', group: 'where', source: errorProne },
  { id: 'sig-au', code: 'AU', meaning: 'each ear', group: 'where', source: errorProne },
  { id: 'sig-im', code: 'IM', meaning: 'intramuscular', group: 'route', source: abbreviations },
  { id: 'sig-sc', code: 'SC', meaning: 'subcutaneous', group: 'route', source: errorProne },
  { id: 'sig-u', code: 'U', meaning: 'units', group: null, source: errorProne },
];
