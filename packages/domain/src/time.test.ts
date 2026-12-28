import { describe, expect, it } from 'vitest';
import { freeLabel, isValidFreeUntil, meetupFits, overlapMinutes } from './time';

const now = new Date('2027-05-11T08:00:00+05:30');
const at = (min: number) => new Date(now.getTime() + min * 60_000);

describe('overlapMinutes', () => {
  it('uses the earlier end', () => expect(overlapMinutes(at(90), at(40), now)).toBe(40));
  it('is never negative', () => expect(overlapMinutes(at(-5), at(40), now)).toBe(0));
});

describe('freeLabel', () => {
  it.each([
    [10, 'leaving soon'],
    [19, 'leaving soon'],
    [25, '~30 min'],
    [44, '~45 min'],
    [55, '~1 h'],
    [80, '~1.5 h'],
    [150, '~2.5 h'],
  ])('%i minutes → %s', (m, label) => expect(freeLabel(at(m), now)).toBe(label));
});

describe('isValidFreeUntil', () => {
  it('rejects 10 minutes or less', () => expect(isValidFreeUntil(at(10), now)).toBe(false));
  it('accepts 3 hours', () => expect(isValidFreeUntil(at(180), now)).toBe(true));
  it('rejects more than 6 hours', () => expect(isValidFreeUntil(at(361), now)).toBe(false));
});

describe('meetupFits', () => {
  it('needs 10 minutes before the earlier boarding', () => {
    expect(meetupFits(at(50), at(60), at(120))).toBe(true);
    expect(meetupFits(at(51), at(60), at(120))).toBe(false);
  });
});
