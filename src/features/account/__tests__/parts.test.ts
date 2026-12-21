import type { TFunction } from 'i18next';

import { storeCancelText } from '@/features/account/parts';

const t = ((key: string) => key) as unknown as TFunction;

describe('storeCancelText', () => {
  it('names the class in a Classroom when the store is unknown', () => {
    expect(storeCancelText(t, null, 'classroom')).toBe('deletion.cancelStoreGenericClassroom');
    expect(storeCancelText(t, null, 'family')).toBe('deletion.cancelStoreGeneric');
    expect(storeCancelText(t, null)).toBe('deletion.cancelStoreGeneric');
  });

  it('keeps the store-specific texts (they never say family)', () => {
    expect(storeCancelText(t, 'app_store', 'classroom')).toBe('deletion.cancelAppStore');
    expect(storeCancelText(t, 'play_store', 'classroom')).toBe('deletion.cancelPlayStore');
  });
});
