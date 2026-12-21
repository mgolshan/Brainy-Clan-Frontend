import { homeTextKeys } from '@/features/home/homeText';
import en from '@/i18n/locales/en.json';

describe('homeTextKeys', () => {
  it('uses the class texts in a Classroom (live QA: Home said "family" and "pizza night")', () => {
    const keys = homeTextKeys('classroom');
    expect(Object.values(keys).every((k) => k.endsWith('Classroom'))).toBe(true);
    const home = en.home as unknown as Record<string, string>;
    for (const key of Object.values(keys)) {
      const text = home[key.replace('home.', '')];
      expect(text).toBeDefined();
      expect(text).not.toMatch(/family|pizza/i);
    }
  });

  it('keeps the family texts on the other plans', () => {
    for (const tier of ['free', 'family', 'big_clan', undefined] as const) {
      expect(homeTextKeys(tier).goal).toBe('home.familyGoal');
      expect(homeTextKeys(tier).leaderboard).toBe('home.leaderboard');
    }
  });
});

describe('homeTextKeys with the teacher-door intent (class still on Free)', () => {
  it('uses the class texts before the upgrade', () => {
    expect(homeTextKeys('free', true).goal).toBe('home.familyGoalClassroom');
    expect(homeTextKeys('free', true).leaderboard).toBe('home.leaderboardClassroom');
    expect(homeTextKeys('free', false).goal).toBe('home.familyGoal');
  });
});
