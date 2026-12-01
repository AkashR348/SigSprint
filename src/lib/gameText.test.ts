import { pointsNote, gameLeaveNotice, matchBestLine, matchDeckIntro, matchTile, pointsShort, pointsSum, pointsWords, speedTile, timeSpoken } from './gameText';

test('the points rule and sums use the practice points', () => {
  expect(pointsSum(6, 1)).toBe('6 × 10, minus 1 × 5');
  expect(pointsSum(3, 0)).toBe('3 × 10');
  expect(pointsShort(55)).toBe('+55');
  expect(pointsShort(-5)).toBe('−5');
  expect(pointsShort(0)).toBe('+0');
  expect(pointsWords(-5)).toBe('Minus 5 points');
  expect(pointsWords(10)).toBe('Plus 10 points');
});

test('a best time is shown only from a save that was read', () => {
  expect(matchBestLine('loading', undefined, 6)).toBeNull();
  expect(matchBestLine('unavailable', undefined, 6)).toBeNull();
  expect(matchBestLine('ready', undefined, 6)).toBe('No best time for 6 pairs yet.');
  expect(matchBestLine('ready', 41, 6)).toBe('Your best for 6 pairs: 0:41');
  expect(matchTile(null).best).toBeNull();
  expect(matchTile(undefined).best).toBeNull();
  expect(matchTile(41).best).toBe('6 pairs: 0:41');
  expect(speedTile(14).best).toBe('Best 14 right');
  expect(speedTile(null).best).toBeNull();
});

test('decks, times and leaving are said in words', () => {
  expect(matchDeckIntro('sig', 16)).toBe('16 codes, each with its meaning from MedlinePlus or ISMP.');
  expect(timeSpoken(61)).toBe('1 minute 1 second');
  expect(timeSpoken(38)).toBe('38 seconds');
  expect(gameLeaveNotice(0, false)).toMatch(/still count toward today/);
  expect(gameLeaveNotice(2, false)).toBe("2 answers couldn't be saved, so they aren't counted.");
  expect(gameLeaveNotice(0, true)).toBe('Your last answer is still being saved.');
});

test('the points line gives the sum, and says so when a total at 0 took less than the sum', () => {
  expect(pointsNote(4, 1, 35, false, 0)).toBe('4 × 10, minus 1 × 5.');
  expect(pointsNote(4, 1, 35, true, 0)).toBe('4 × 10, minus 1 × 5. Points show once they are saved.');
  expect(pointsNote(4, 5, 30, false, 0)).toBe('4 × 10, minus 5 × 5, but your total never drops below 0, so it moved by +30.');
  expect(pointsNote(4, 1, 25, false, 1)).toBe('4 × 10, minus 1 × 5.');
});
