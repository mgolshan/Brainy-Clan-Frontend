import { memberLimitText } from '@/features/family/memberLimit';
import en from '@/i18n/locales/en.json';

describe('memberLimitText', () => {
  it('says the class is full on Classroom, with the policy numbers (no bigger plan)', () => {
    const text = memberLimitText('classroom', { max_members: 37, max_adults: 2 });
    expect(text).toEqual({
      title: 'family.limitTitleClassroom',
      body: 'family.limitBodyClassroom',
      params: { max: 37, maxAdults: 2 },
      contactSupport: true,
    });
    expect(en.family.limitBodyClassroom).not.toMatch(/bigger plan/i);
    expect(en.family.limitBodyClassroom).toMatch(/remove a student|contact support/i);
  });

  it('falls back to a body without teachers when the policy has no adult limit', () => {
    expect(memberLimitText('classroom', { max_members: 37, max_adults: null }).body).toBe(
      'family.limitBodyClassroomNoAdults',
    );
  });

  it('keeps the "bigger plan" text on the other plans', () => {
    const text = memberLimitText('family', { max_members: 6, max_adults: null });
    expect(text.body).toBe('family.limitBody');
    expect(text.params.max).toBe(6);
    expect(text.contactSupport).toBe(false);
  });
});
