import { useLocalSearchParams } from 'expo-router';

import { RoundPlayScreen } from '@/features/familyRound/screens/RoundPlayScreen';

/** A family round in play (pass screen, turns, scoreboard). */
export default function FamilyRoundRoute() {
  const { round } = useLocalSearchParams<{ round: string }>();
  const id = Number(round);
  return <RoundPlayScreen key={id} roundId={id} />;
}
