# Security

## Reporting a problem

Please do not open a public issue for a security problem. Report it privately through
[GitHub's private vulnerability reporting](https://github.com/AkashR348/SigSprint/security/advisories/new),
with what you found and how to see it. You will get an answer there.

## What is in scope

- The app in this repository and the question bank's backend under `supabase/`.
- The app has no accounts and sends nothing about its user anywhere. Progress is kept on the phone;
  the phone's own backup (Android's, to the owner's Google account) may copy it, as it does any app's data.
- The Supabase address and publishable key in `src/lib/bankConfig.ts` are public by design: that
  key can read published questions and nothing else. A way to read or change anything more with it
  is a finding.

How the project is kept safe, and what has been checked, is in `docs/security.md`.
