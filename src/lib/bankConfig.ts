// Both ship in the app by design: this key can read published questions and nothing else (rule 13).
// null: no key yet, so the app never calls the bank and says nothing about checking it.
export const bankConfig: { url: string; publishableKey: string | null } = {
  url: 'https://gvuzennmgwcqqnghwiul.supabase.co',
  publishableKey: null,
};
