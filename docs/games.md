# Games

Two games on the Games tab (`src/app/(tabs)/games.tsx`): Match (`src/app/match/setup.tsx`,
`src/app/match/run.tsx`) and the Speed round (`src/app/speed/run.tsx`). The logic is in
`src/lib/matchGame.ts` and `src/lib/speedRound.ts`, the wording in `src/lib/gameText.ts`, and the
best scores in `src/lib/gameSave.ts`.

## Where the facts come from

Nothing in a game is written for it. Match pairs and speed round statements are built from:

- the 24 drug cards (`src/content/drugCards.ts`): brand and generic, generic and class;
- the boxed warning cards and the list of labels checked and found to have none
  (`src/content/boxedWarnings.ts`); furosemide is left out, because its warning is not coded as boxed;
- the 16 sig codes in `src/content/sigCodes.ts`, each with the meaning its MedlinePlus or ISMP page
  gives and the Order Entry questions quote. `sigCodes.test.ts` checks each against those questions.

## Match

- Three decks, chosen on the setup screen: brand and generic, drug and class, sig code and meaning.
  4, 6 or 8 pairs. A board never holds two pairs with the same answer (two statins, say), so each
  tile has exactly one match. OD and QD never share a board either: ISMP also lists OD as "once
  daily", which would fit QD's "every day".
- The clock counts up from the first screen and stops when the board is clear. Pause hides the
  board and stops the clock; leaving the app or Android's back button pauses.
- Two tiles of one pair are a match: +10. Two of different pairs are a miss: −5, and the miss names
  the pair the first tile belongs to. Tapping a picked tile again puts it down and scores nothing.
- The fastest clear is kept for each size. The result lists every pair with its source, and for a
  code ISMP lists as error-prone, ISMP's advice in its own words ("Use daily").
- Tiles sit three to a row, or two when the text is large or a name is long.

## Speed round

- A rules screen, then 60 seconds. Each round states every fact once, in a new order, each true or
  false at random (boxed warning statements are true or false by the label).
- A false statement swaps in a near neighbour, so it is never obviously wrong: another drug of the
  same class where there is one, else one from the same small group in `speedRound.ts` (blood
  pressure drugs, diabetes drugs and so on); a sig code takes the meaning of a code it is mixed up
  with (eye and ear codes, frequencies, routes). The groups are pinned by `speedRound.test.ts`;
  changing one is a content change.
- A fact with no near neighbour is left out, true and false alike, so nothing is only ever true:
  levothyroxine, azithromycin and celecoxib have no name or class statement, the statins and PPIs
  no class statement, and U appears only in Match.
- Swipe right for true and left for false, or tap the buttons. A wrong answer shows the true fact for
  2 seconds with the clock stopped. Pause works as in Match.
- The most right answers in one round is kept; a round with none right sets no best. The result
  lists the misses with their sources and ISMP's advice.
- A screen reader hears each new statement as it appears.

## Points and saving

Every answer is saved as it is given, like practice: +10 right, −5 wrong, the total never below 0,
and each answer counts toward today's goal and the streak. Leaving mid-game keeps the answers
already saved; only a finished game can set a best score. Points show once they are saved.
