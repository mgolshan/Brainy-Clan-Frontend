import type { MultipleChoicePayload, SessionItem, WisdomCardPayload } from '@/api/types';
import { BRAIN_GAME_SAMPLES } from '@/features/dev/brainGameSamples';
import { CHALLENGE_SAMPLES } from '@/features/dev/challengeSamples';

/**
 * Worst-case question items for the dev play-layout preview (`/dev/play`): the longest launch
 * questions of the backend question bank (question + answers, en and fr) and its longest quotes,
 * plus every board/brain game sample. Used to check that a question fits a small phone without
 * scrolling.
 */

export interface PlayLayoutSample {
  key: string;
  item: SessionItem;
  /** Feedback-phase explanation (the longest one in the bank is ~120 characters). */
  explanation?: string;
}

function mc(id: number, question: string, answers: string[]): SessionItem<MultipleChoicePayload> {
  return {
    id,
    position: -id,
    type: 'multiple_choice',
    is_redemption: false,
    answered: false,
    points: 1,
    payload: {
      question,
      image_url: null,
      choices: answers.map((text, i) => ({ id: `c${i}`, text })),
    },
  };
}

function wisdom(
  id: number,
  question: string,
  text: string,
  author: string,
  answers: string[],
): SessionItem<WisdomCardPayload> {
  return {
    id,
    position: -id,
    type: 'wisdom_card',
    is_redemption: false,
    answered: false,
    points: 1,
    payload: {
      card: { text, author, source: null },
      question,
      choices: answers.map((t, i) => ({ id: `c${i}`, text: t })),
    },
  } as SessionItem<WisdomCardPayload>;
}

const TEXT_SAMPLES: PlayLayoutSample[] = [
  {
    // online-safety-037 (en): the longest question + answers of the bank.
    key: 'mc-en',
    item: mc(
      -101,
      "An email seems to come from your bank or school. Why check the sender's full address?",
      [
        'Scammers copy real names to trick you',
        'To see what time it was sent',
        "To find out the sender's age",
        'To count the letters in it',
      ],
    ),
    explanation:
      'A miser only ever looked at his buried gold; when it was stolen, a neighbour said the empty hole was just as useful.',
  },
  {
    // brain-teasers-035 (en): the longest question text.
    key: 'mc-en-2',
    item: mc(
      -102,
      'Boxes labelled Apples, Oranges and Mixed all have the wrong label. Which box do you take one fruit from to fix them all?',
      [
        'The box labelled Mixed',
        'The box labelled Apples',
        'The box labelled Oranges',
        'Any box works',
      ],
    ),
  },
  {
    // online-safety-037 (fr): the longest French item.
    key: 'mc-fr',
    item: mc(
      -103,
      "Un courriel semble venir de ta banque ou de ton école. Pourquoi vérifier l'adresse complète de l'expéditeur ?",
      [
        'Les fraudeurs imitent de vrais noms',
        "Pour voir l'heure d'envoi",
        "Pour connaître l'âge de l'expéditeur",
        'Pour compter ses lettres',
      ],
    ),
    explanation:
      'Un avare ne faisait que regarder son or enterré ; quand on le lui vola, un voisin dit que le trou vide servait autant.',
  },
  {
    // first-aid-037 (fr): long question with long answers.
    key: 'mc-fr-2',
    item: mc(
      -104,
      'Une personne ne réagit pas, mais respire normalement. Pourquoi la mettre en position latérale de sécurité ?',
      [
        'Pour garder les voies aériennes libres',
        'Pour chercher des fractures',
        "Pour l'aider à s'endormir",
        'Pour lui réchauffer les mains',
      ],
    ),
  },
  {
    // Short question, short answers (two-column candidate).
    key: 'mc-short',
    item: mc(-105, 'What is 7 × 8?', ['54', '56', '63', '48']),
  },
  {
    // stoicism-011 (en): the longest quote.
    key: 'wisdom-en',
    item: wisdom(
      -106,
      'What is the main idea?',
      'Whatever any one does or says, I must be good; just as if the gold, or the emerald, or the purple, were always saying this. Whatever any one does or says, I must be emerald and keep my colour.',
      'Marcus Aurelius',
      [
        'Stay good no matter what others do',
        'Treat others the way they treat you',
        'Precious stones matter more than people',
      ],
    ),
  },
  {
    // money-basics-009 (fr): the longest French quote.
    key: 'wisdom-fr',
    item: wisdom(
      -107,
      "Quelle est l'idée principale ?",
      'Revenu annuel vingt livres, dépenses annuelles dix-neuf livres dix-neuf shillings et six pence : bonheur. Revenu annuel vingt livres, dépenses annuelles vingt livres et six pence : misère.',
      'Charles Dickens',
      [
        "Dépenser moins qu'on ne gagne",
        "Vingt livres, c'est beaucoup d'argent",
        'Gagner plus règle tous les problèmes',
      ],
    ),
  },
];

function slug(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export const PLAY_LAYOUT_SAMPLES: PlayLayoutSample[] = [
  ...TEXT_SAMPLES,
  ...CHALLENGE_SAMPLES.map((item) => ({
    key: `${item.type}${item.id}`.replace('-', '_'),
    item,
  })),
  ...BRAIN_GAME_SAMPLES.map((s) => ({ key: slug(s.label), item: s.item })),
];
