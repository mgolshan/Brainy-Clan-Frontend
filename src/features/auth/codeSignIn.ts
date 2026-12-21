import { deviceNoun } from '@/features/sharedDevice/hooks';

/**
 * Texts of the "Sign in with a code" screen. On a class device the student types the code from
 * their sign-in card (valid for days, made by the teacher), so the family texts ("ask your
 * parent", "works for 15 minutes") would be wrong there.
 */
export function codeSignInText(args: { onSharedDevice: boolean; tier: string | null | undefined }) {
  const classDevice = args.onSharedDevice && deviceNoun(args.tier) === 'class';
  return classDevice
    ? ({ subtitle: 'codeSignIn.subtitleClassDevice', help: 'codeSignIn.helpClassDevice' } as const)
    : ({ subtitle: 'codeSignIn.subtitle', help: 'codeSignIn.help' } as const);
}
