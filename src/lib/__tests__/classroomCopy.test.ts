import { classCopy, CLASSROOM_COPY_KEYS } from '@/lib/classroomCopy';
import en from '@/i18n/locales/en.json';
import fr from '@/i18n/locales/fr.json';

const get = (tree: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], tree);

describe('classCopy', () => {
  it('picks the class version only on the Classroom tier', () => {
    expect(classCopy('goals.title', 'classroom')).toBe('goals.titleClassroom');
    for (const tier of ['free', 'family', 'big_clan', null, undefined] as const) {
      expect(classCopy('goals.title', tier)).toBe('goals.title');
    }
  });

  it.each(CLASSROOM_COPY_KEYS)(
    '%s has a class version in en and fr without family words (live QA)',
    (key) => {
      // Plural keys keep their forms under the class key (`…Classroom_one` / `_other`).
      const enText = get(en, `${key}Classroom`) ?? get(en, `${key}Classroom_other`);
      const frText = get(fr, `${key}Classroom`) ?? get(fr, `${key}Classroom_other`);
      expect(typeof enText).toBe('string');
      expect(typeof frText).toBe('string');
      expect(enText).not.toMatch(/famil/i);
      expect(frText).not.toMatch(/famil/i);
    },
  );
});

describe('shared-device limit in a Classroom', () => {
  it('points to the Class tab', () => {
    expect(classCopy('sharedDevice.limitBody', 'classroom')).toBe(
      'sharedDevice.limitBodyClassroom',
    );
    expect(en.sharedDevice.limitBodyClassroom_other).toMatch(/Class tab/);
    expect(en.sharedDevice.limitBodyNoCountClassroom).toMatch(/Class tab/);
    expect(fr.sharedDevice.limitBodyNoCountClassroom).toMatch(/onglet Classe/);
  });
});
