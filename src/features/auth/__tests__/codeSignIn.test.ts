import { codeSignInText } from '@/features/auth/codeSignIn';

describe('codeSignInText', () => {
  it('uses the sign-in card texts on a class device', () => {
    expect(codeSignInText({ onSharedDevice: true, tier: 'classroom' })).toEqual({
      subtitle: 'codeSignIn.subtitleClassDevice',
      help: 'codeSignIn.helpClassDevice',
    });
  });

  it('keeps the family texts on a family device and on a personal device', () => {
    const family = { subtitle: 'codeSignIn.subtitle', help: 'codeSignIn.help' };
    expect(codeSignInText({ onSharedDevice: true, tier: 'family' })).toEqual(family);
    expect(codeSignInText({ onSharedDevice: true, tier: undefined })).toEqual(family);
    expect(codeSignInText({ onSharedDevice: false, tier: 'classroom' })).toEqual(family);
  });
});
