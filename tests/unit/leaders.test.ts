import { describe, expect, it } from 'vitest';
import { mergeTop, topThree } from '../../src/lib/leaders';

const s = (id: string, totalPoints: number) => ({ id, displayName: id.toUpperCase(), totalPoints });

describe('topThree', () => {
  it('keeps the three highest scorers, best first', () => {
    const top = topThree([s('a', 10), s('b', 50), s('c', 30), s('d', 40), s('e', 5)]);
    expect(top.map((t) => t.id)).toEqual(['b', 'd', 'c']);
    expect(top[0]).toEqual({ id: 'b', name: 'B', points: 50 });
  });

  it('shows however many students exist when there are fewer than three', () => {
    expect(topThree([s('a', 0)])).toHaveLength(1);
    expect(topThree([])).toEqual([]);
  });

  it('breaks ties by name so the order is stable', () => {
    expect(topThree([s('zed', 10), s('amy', 10)]).map((t) => t.id)).toEqual(['amy', 'zed']);
  });
});

describe('mergeTop', () => {
  const top = [
    { id: 'a', name: 'A', points: 100 },
    { id: 'b', name: 'B', points: 80 },
    { id: 'c', name: 'C', points: 60 },
  ];

  it('replaces a student already listed instead of duplicating them', () => {
    const next = mergeTop(top, { id: 'c', name: 'C', points: 90 });
    expect(next.map((t) => [t.id, t.points])).toEqual([['a', 100], ['c', 90], ['b', 80]]);
  });

  it('lets a newcomer push the third place out', () => {
    expect(mergeTop(top, { id: 'd', name: 'D', points: 70 }).map((t) => t.id)).toEqual(['a', 'b', 'd']);
  });

  it('ignores a newcomer below third place', () => {
    expect(mergeTop(top, { id: 'e', name: 'E', points: 10 }).map((t) => t.id)).toEqual(['a', 'b', 'c']);
  });

  it('starts a list from nothing', () => {
    expect(mergeTop(undefined, { id: 'a', name: 'A', points: 5 })).toHaveLength(1);
  });
});
