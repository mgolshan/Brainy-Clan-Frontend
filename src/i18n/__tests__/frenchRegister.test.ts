import fr from '@/i18n/locales/fr.json';

type Tree = { [key: string]: string | Tree };

/** All `a.b.c` → string pairs under the given key prefixes. */
function strings(prefixes: string[]): [string, string][] {
  const out: [string, string][] = [];
  const walk = (tree: Tree, path: string) => {
    for (const [key, value] of Object.entries(tree)) {
      const next = path ? `${path}.${key}` : key;
      if (typeof value === 'string') {
        if (prefixes.some((p) => next === p || next.startsWith(`${p}.`))) out.push([next, value]);
      } else walk(value, next);
    }
  };
  walk(fr as Tree, '');
  return out;
}

const VOUS = /(^|[^\p{L}])(vous|votre|vos)(?![\p{L}])/iu;
const TU = /(^|[^\p{L}])(tu|ton|ta|tes|toi|te)(?![\p{L}])|(^|[^\p{L}])t['’](?=\p{L})/iu;

/**
 * French register (Canadian French): screens a player uses say "tu"; account, settings, admin and
 * parent tools say "vous". Live check 2026-12-21: "Reprendre votre partie" sat above "Choisis une
 * catégorie" on Play.
 */
describe('French register', () => {
  it('player screens address the member with "tu"', () => {
    const player = strings([
      'play',
      'challenge',
      'worlds',
      'round',
      'picker',
      'unlock',
      'pin',
      'home',
      'lessons',
      'onboarding.tips',
      'onboarding.warmup',
      'chat.emptyBody',
      'chat.emptyTitle',
      'chat.emptyTitleClassroom',
      'chat.emptyBodyClassroom',
      'chat.disabledTitle',
      'chat.disabledBody',
      'chat.reportBody',
      'chat.reportSent',
      'chat.reportOwn',
      'chat.reportRateLimited',
    ]);
    expect(player.filter(([, v]) => VOUS.test(v))).toEqual([]);
  });

  it('account, settings and admin texts address the reader with "vous"', () => {
    const admin = strings([
      'billing',
      'deletion',
      'support',
      'legal',
      'register',
      'login',
      'createFamily',
      'family',
      'invite',
      'password',
      'notifications',
      'lessonHistory',
      'sharedDevice.family.intro',
      'sharedDevice.class.intro',
      'sharedDevice.family.signInNote',
      'sharedDevice.class.signInNote',
      'sharedDevice.nameHint',
      'sharedDevice.limitBody_one',
      'sharedDevice.limitBody_other',
      'sharedDevice.limitBodyNoCount',
    ]);
    expect(admin.filter(([, v]) => TU.test(v))).toEqual([]);
  });
});
