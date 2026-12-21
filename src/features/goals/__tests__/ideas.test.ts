import en from '@/i18n/locales/en.json';
import fr from '@/i18n/locales/fr.json';

import {
  CLASS_NAME_IDEAS,
  CLASS_REWARD_IDEAS,
  ideaKeys,
  ideaPage,
  IDEAS_PER_PAGE,
  NAME_IDEAS,
  REWARD_IDEAS,
} from '../ideas';

const lookup = (json: unknown, key: string): unknown =>
  key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], json);

describe('goal ideas', () => {
  it('has a translation for every idea in English and French', () => {
    for (const key of [
      ...NAME_IDEAS,
      ...REWARD_IDEAS,
      ...CLASS_NAME_IDEAS,
      ...CLASS_REWARD_IDEAS,
    ]) {
      expect(typeof lookup(en, key)).toBe('string');
      expect(typeof lookup(fr, key)).toBe('string');
    }
  });

  it('keeps every idea within the form limits (name 60, reward 120) and unique', () => {
    for (const json of [en, fr]) {
      const names = [...NAME_IDEAS, ...CLASS_NAME_IDEAS].map((k) => lookup(json, k) as string);
      const rewards = [...REWARD_IDEAS, ...CLASS_REWARD_IDEAS].map(
        (k) => lookup(json, k) as string,
      );
      names.forEach((n) => expect(n.length).toBeLessThanOrEqual(60));
      rewards.forEach((r) => expect(r.length).toBeLessThanOrEqual(120));
      expect(new Set(names).size).toBe(names.length);
      expect(new Set(rewards).size).toBe(rewards.length);
    }
  });

  it('picks family or classroom ideas', () => {
    expect(ideaKeys('name', false)).toBe(NAME_IDEAS);
    expect(ideaKeys('name', true)).toBe(CLASS_NAME_IDEAS);
    expect(ideaKeys('reward', false)).toBe(REWARD_IDEAS);
    expect(ideaKeys('reward', true)).toBe(CLASS_REWARD_IDEAS);
  });

  it('pages through the ideas, always full, wrapping at the end', () => {
    const first = ideaPage(NAME_IDEAS, 0);
    expect(first).toEqual(NAME_IDEAS.slice(0, IDEAS_PER_PAGE));
    expect(first[0]).toBe('goals.ideas.name1');
    const third = ideaPage(NAME_IDEAS, 2);
    expect(third).toHaveLength(IDEAS_PER_PAGE);
    expect(third[0]).toBe(NAME_IDEAS[12]);
    expect(third[2]).toBe(NAME_IDEAS[0]);
    expect(new Set(third).size).toBe(IDEAS_PER_PAGE);
  });

  it('shows a short list as is', () => {
    expect(ideaPage(['a', 'b'], 3)).toEqual(['a', 'b']);
  });
});
