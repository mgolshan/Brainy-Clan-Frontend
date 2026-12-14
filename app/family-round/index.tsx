import { useLocalSearchParams } from 'expo-router';

import { parsePreset } from '@/features/familyRound/model';
import { RoundSetupScreen } from '@/features/familyRound/screens/RoundSetupScreen';

/** Family round setup. "Play again" passes players, turns, category and `again=1`. */
export default function FamilyRoundSetupRoute() {
  const params = useLocalSearchParams<{
    players?: string;
    turns?: string;
    category?: string;
    again?: string;
  }>();
  return <RoundSetupScreen preset={parsePreset(params)} autoStart={params.again === '1'} />;
}
