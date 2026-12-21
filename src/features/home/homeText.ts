import type { FamilyTier } from '@/api/types';
import { isClassroom } from '@/features/chat/modes';

/**
 * Home's section texts: a Classroom talks about the class ("Class goal", "This week's class
 * ranking"), every other plan about the family. `teacherIntent`: signed up through the teacher
 * door and still before Classroom (`teacherIntentPending`), so the class words already apply.
 */
export function homeTextKeys(tier: FamilyTier | null | undefined, teacherIntent = false) {
  return teacherIntent || isClassroom(tier)
    ? ({
        goal: 'home.familyGoalClassroom',
        noGoalTitle: 'home.noGoalTitleClassroom',
        noGoalBody: 'home.noGoalBodyClassroom',
        leaderboard: 'home.leaderboardClassroom',
        noScoresBody: 'home.noScoresBodyClassroom',
      } as const)
    : ({
        goal: 'home.familyGoal',
        noGoalTitle: 'home.noGoalTitle',
        noGoalBody: 'home.noGoalBody',
        leaderboard: 'home.leaderboard',
        noScoresBody: 'home.noScoresBody',
      } as const);
}
