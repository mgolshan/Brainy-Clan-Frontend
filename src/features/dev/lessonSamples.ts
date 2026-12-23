import type {
  AnswerBody,
  Lesson,
  LessonAnswerResult,
  LessonCategory,
  LessonDetail,
  LessonScene,
  LessonSession,
  LessonSessionPayload,
  MemberLessonEntry,
  SceneMotion,
  SessionItem,
} from '@/api/types';
import type { LessonSource } from '@/features/lessons/api';

/**
 * Dev-only lesson fixtures for `/dev/lessons`: three short lessons with pictures drawn as inline
 * SVG (data URIs, nothing from the network), no narration (captions are timed by `duration_ms`),
 * and their questions answered locally. Sample content only.
 */

const svg = (body: string, sky: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720"><rect width="1280" height="720" fill="${sky}"/>${body}</svg>`,
  )}`;

const PICTURES = {
  smile: svg(
    '<circle cx="640" cy="360" r="230" fill="#FFD36E"/><circle cx="560" cy="300" r="26" fill="#3B2F2F"/><circle cx="720" cy="300" r="26" fill="#3B2F2F"/><path d="M520 410 Q640 520 760 410 Z" fill="#FFFFFF" stroke="#3B2F2F" stroke-width="10"/><rect x="596" y="410" width="40" height="34" fill="#FFFFFF" stroke="#D9D9D9" stroke-width="3"/><rect x="644" y="410" width="40" height="34" fill="#FFFFFF" stroke="#D9D9D9" stroke-width="3"/>',
    '#BDE3F5',
  ),
  germs: svg(
    '<circle cx="380" cy="320" r="90" fill="#8BD17C"/><circle cx="350" cy="300" r="12" fill="#22401C"/><circle cx="410" cy="300" r="12" fill="#22401C"/><circle cx="840" cy="420" r="120" fill="#B48BE0"/><circle cx="800" cy="390" r="14" fill="#2E1F45"/><circle cx="880" cy="390" r="14" fill="#2E1F45"/><circle cx="640" cy="180" r="60" fill="#F59BB0"/><rect x="0" y="600" width="1280" height="120" fill="#F3E3C3"/>',
    '#FFF4D6',
  ),
  brush: svg(
    '<rect x="260" y="330" width="640" height="60" rx="30" fill="#4C9BE8"/><rect x="860" y="270" width="160" height="70" rx="14" fill="#FFFFFF" stroke="#4C9BE8" stroke-width="10"/><g fill="#7FD3F7"><rect x="880" y="220" width="14" height="50"/><rect x="910" y="220" width="14" height="50"/><rect x="940" y="220" width="14" height="50"/><rect x="970" y="220" width="14" height="50"/></g><circle cx="300" cy="200" r="60" fill="#FFE38A"/>',
    '#DFF5E1',
  ),
  clock: svg(
    '<circle cx="640" cy="360" r="240" fill="#FFFFFF" stroke="#E8736B" stroke-width="24"/><line x1="640" y1="360" x2="640" y2="200" stroke="#3B2F2F" stroke-width="18" stroke-linecap="round"/><line x1="640" y1="360" x2="760" y2="420" stroke="#3B2F2F" stroke-width="14" stroke-linecap="round"/><circle cx="640" cy="360" r="18" fill="#E8736B"/>',
    '#FCE1DC',
  ),
  hive: svg(
    '<g fill="#F7C548" stroke="#C98B12" stroke-width="8"><polygon points="520,250 580,215 640,250 640,320 580,355 520,320"/><polygon points="640,250 700,215 760,250 760,320 700,355 640,320"/><polygon points="580,355 640,320 700,355 700,425 640,460 580,425"/></g><ellipse cx="900" cy="250" rx="60" ry="40" fill="#3B2F2F"/><ellipse cx="900" cy="250" rx="40" ry="40" fill="#F7C548"/><ellipse cx="880" cy="200" rx="34" ry="22" fill="#FFFFFF" opacity="0.8"/>',
    '#E6F4FF',
  ),
  flower: svg(
    '<rect x="630" y="380" width="20" height="300" fill="#4F9D4A"/><g fill="#F28DB2"><circle cx="640" cy="290" r="60"/><circle cx="560" cy="350" r="60"/><circle cx="720" cy="350" r="60"/><circle cx="590" cy="440" r="60"/><circle cx="690" cy="440" r="60"/></g><circle cx="640" cy="375" r="48" fill="#FFD36E"/><rect x="0" y="640" width="1280" height="80" fill="#9ED37C"/>',
    '#E8F8FF',
  ),
  moon: svg(
    '<g fill="#FFFFFF"><circle cx="200" cy="140" r="4"/><circle cx="1050" cy="120" r="5"/><circle cx="980" cy="560" r="3"/><circle cx="300" cy="600" r="4"/></g><circle cx="640" cy="360" r="200" fill="#F2F0E6"/><circle cx="580" cy="300" r="34" fill="#DCD8C8"/><circle cx="700" cy="420" r="24" fill="#DCD8C8"/>',
    '#1D2547',
  ),
  phases: svg(
    '<g fill="#F2F0E6"><circle cx="240" cy="360" r="90"/><circle cx="500" cy="360" r="90"/><circle cx="780" cy="360" r="90"/><circle cx="1040" cy="360" r="90"/></g><g fill="#1D2547"><circle cx="300" cy="360" r="90"/><circle cx="540" cy="360" r="70"/><circle cx="1000" cy="360" r="90"/></g>',
    '#1D2547',
  ),
  sun: svg(
    '<circle cx="250" cy="360" r="150" fill="#FFC94A"/><circle cx="820" cy="360" r="70" fill="#5DA9E9"/><circle cx="1080" cy="360" r="34" fill="#F2F0E6"/><path d="M400 360 L740 360" stroke="#FFE7A0" stroke-width="10" stroke-dasharray="30 20"/>',
    '#141B3A',
  ),
};

/** A picture that can't load (dev `fail=1`: the caption shows on a themed background). */
const BROKEN_PICTURE = 'https://invalid.example/missing-picture.webp';

const scene = (
  position: number,
  image: string,
  caption: string,
  alt: string,
  motion: SceneMotion,
  durationMs = 5200,
): LessonScene => ({
  position,
  image_url: image,
  image_alt: alt,
  caption,
  audio_url: null,
  duration_ms: durationMs,
  motion,
});

interface SampleQuestion {
  question: string;
  choices: string[];
  correct: number;
  explanation: string;
}

interface Sample {
  lesson: Lesson;
  scenes: LessonScene[];
  questions: SampleQuestion[];
}

const lesson = (over: Partial<Lesson> & Pick<Lesson, 'id' | 'title'>): Lesson => ({
  slug: `sample-${over.id}`,
  category_id: 901,
  summary: null,
  duration_seconds: 0,
  thumbnail_url: null,
  question_count: 0,
  is_locked: false,
  completed: false,
  best_score: null,
  ...over,
});

const SAMPLES: Sample[] = [
  {
    lesson: lesson({
      id: 9001,
      title: 'Why we brush our teeth',
      summary: 'Germs, sugar and a two-minute habit.',
      thumbnail_url: PICTURES.smile,
    }),
    scenes: [
      scene(
        1,
        PICTURES.smile,
        'This is Sam. Sam has a big, bright smile.',
        'A smiling face with white teeth',
        'zoom_in',
      ),
      scene(
        2,
        PICTURES.germs,
        'Tiny germs live in our mouths. They love the sugar left on our teeth.',
        'Friendly cartoon germs',
        'pan_right',
      ),
      scene(
        3,
        PICTURES.brush,
        'Brushing sweeps the germs and the sugar away.',
        'A toothbrush with toothpaste',
        'pan_left',
      ),
      scene(
        4,
        PICTURES.clock,
        'Brush for two minutes, in the morning and before bed.',
        'A clock',
        'zoom_out',
      ),
    ],
    questions: [
      {
        question: 'What do the germs in our mouths love?',
        choices: ['Water', 'Sugar', 'Toothpaste', 'Milk'],
        correct: 1,
        explanation: 'Germs feed on the sugar left on our teeth.',
      },
      {
        question: 'How long should you brush your teeth?',
        choices: ['Ten seconds', 'Two minutes', 'One hour', 'Five minutes'],
        correct: 1,
        explanation: 'Two minutes is enough to clean every tooth.',
      },
      {
        question: 'When should you brush?',
        choices: ['Only at lunch', 'Morning and before bed', 'Once a week', 'Never'],
        correct: 1,
        explanation: 'Brushing twice a day keeps teeth clean.',
      },
    ],
  },
  {
    lesson: lesson({
      id: 9002,
      title: 'How bees make honey',
      summary: 'From flower to honeycomb.',
      thumbnail_url: PICTURES.hive,
      completed: true,
      best_score: 2,
    }),
    scenes: [
      scene(
        1,
        PICTURES.flower,
        'A bee visits a flower and drinks its sweet nectar.',
        'A pink flower',
        'zoom_in',
      ),
      scene(
        2,
        PICTURES.hive,
        'Back at the hive, the bees store the nectar in wax cells.',
        'A honeycomb and a bee',
        'pan_left',
      ),
      scene(
        3,
        PICTURES.hive,
        'They fan it with their wings until it turns thick: that is honey!',
        'Honeycomb cells',
        'zoom_out',
      ),
    ],
    questions: [
      {
        question: 'What do bees drink from flowers?',
        choices: ['Nectar', 'Juice', 'Rain', 'Sap'],
        correct: 0,
        explanation: 'Nectar is the sweet liquid inside flowers.',
      },
      {
        question: 'Where do bees store the nectar?',
        choices: ['In the ground', 'In wax cells', 'In leaves', 'In rivers'],
        correct: 1,
        explanation: 'Honeycomb cells are made of beeswax.',
      },
    ],
  },
  {
    lesson: lesson({
      id: 9003,
      category_id: 902,
      title: 'Why the Moon changes shape',
      summary: 'Sunlight, shadows and a monthly trip.',
      thumbnail_url: PICTURES.moon,
    }),
    scenes: [
      scene(
        1,
        PICTURES.moon,
        'The Moon does not make its own light. It reflects light from the Sun.',
        'The Moon in a starry sky',
        'zoom_in',
        6000,
      ),
      scene(
        2,
        PICTURES.sun,
        'The Moon travels around the Earth about once a month.',
        'The Sun, the Earth and the Moon',
        'pan_right',
        6000,
      ),
      scene(
        3,
        PICTURES.phases,
        'As it moves, we see more or less of its sunny side. Those are the phases.',
        'Four phases of the Moon',
        'still',
        6000,
      ),
    ],
    questions: [
      {
        question: 'Where does moonlight come from?',
        choices: ['The Moon itself', 'The Sun', 'The stars', 'Street lights'],
        correct: 1,
        explanation: 'The Moon reflects sunlight.',
      },
      {
        question: 'About how long does the Moon take to go around the Earth?',
        choices: ['A day', 'A week', 'A month', 'A year'],
        correct: 2,
        explanation: 'One trip takes about 29 days.',
      },
    ],
  },
];

for (const s of SAMPLES) {
  s.lesson.question_count = s.questions.length;
  s.lesson.duration_seconds = Math.round(
    s.scenes.reduce((sum, x) => sum + x.duration_ms, 0) / 1000,
  );
}

export const SAMPLE_CATEGORIES: LessonCategory[] = [
  {
    id: 901,
    slug: 'health-body',
    name: 'Health & body',
    icon: 'heart',
    sort: 1,
    lesson_count: 2,
    completed_count: 1,
    is_locked: false,
  },
  {
    id: 902,
    slug: 'space',
    name: 'Space',
    icon: 'rocket',
    sort: 2,
    lesson_count: 1,
    completed_count: 0,
    is_locked: false,
  },
  {
    id: 903,
    slug: 'animals',
    name: 'Animals',
    icon: 'paw',
    sort: 3,
    lesson_count: 5,
    completed_count: 0,
    is_locked: true,
  },
];

export const SAMPLE_LOCKED_LESSON: Lesson = lesson({
  id: 9009,
  title: 'How whales sleep',
  summary: 'Half awake, half asleep.',
  thumbnail_url: PICTURES.moon,
  is_locked: true,
  question_count: 3,
  duration_seconds: 110,
});

export function sampleLessons(categoryId: number): Lesson[] {
  const list = SAMPLES.map((s) => s.lesson).filter((l) => l.category_id === categoryId);
  return categoryId === 901 ? [...list, SAMPLE_LOCKED_LESSON] : list;
}

export const SAMPLE_FEATURED: Lesson = SAMPLES[0].lesson;

export const SAMPLE_HISTORY: MemberLessonEntry[] = [
  {
    lesson: SAMPLES[1].lesson,
    completed_at: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    best_score: 2,
    question_count: 2,
  },
];

export function sampleDetail(id: number, failPicture = false): LessonDetail {
  const s = SAMPLES.find((x) => x.lesson.id === id) ?? SAMPLES[0];
  const scenes = failPicture
    ? s.scenes.map((sc, i) => (i === 1 ? { ...sc, image_url: BROKEN_PICTURE } : sc))
    : s.scenes;
  return { lesson: s.lesson, scenes };
}

/** Local "server": start, score and practice runs (points only on the first completion). */
export function createSampleSource(failPicture = false): LessonSource {
  const completed = new Set<number>(
    SAMPLES.filter((s) => s.lesson.completed).map((s) => s.lesson.id),
  );
  let nextSession = 70_000;
  const sessions = new Map<
    number,
    { session: LessonSession; sample: Sample; answered: Set<number> }
  >();
  return {
    live: false,
    detail: async (id) => sampleDetail(id, failPicture),
    start: async (id): Promise<LessonSessionPayload> => {
      const sample = SAMPLES.find((x) => x.lesson.id === id) ?? SAMPLES[0];
      const sessionId = nextSession++;
      const session: LessonSession = {
        id: sessionId,
        category_id: sample.lesson.category_id,
        status: 'active',
        target_points: sample.questions.length,
        blunder_cap: null,
        mistakes: 0,
        points: 0,
        answered: 0,
        second_chances_used: 0,
        second_chance: {
          free_remaining_today: 0,
          ad_available: false,
          redemption_available: false,
        },
        started_at: new Date().toISOString(),
        completed_at: null,
        mode: 'lesson',
        lesson_id: id,
        practice: completed.has(id),
      };
      const items: SessionItem[] = sample.questions.map((q, i) => ({
        id: sessionId * 10 + i,
        position: i + 1,
        type: 'multiple_choice',
        is_redemption: false,
        points: 1,
        answered: false,
        payload: {
          question: q.question,
          choices: q.choices.map((text, c) => ({ id: String.fromCharCode(97 + c), text })),
          image_url: null,
        },
      }));
      sessions.set(sessionId, { session, sample, answered: new Set() });
      return { session, items };
    },
    answer: async (sessionId: number, body: AnswerBody): Promise<LessonAnswerResult> => {
      const run = sessions.get(sessionId);
      if (!run) throw new Error('Unknown sample session');
      const index = body.session_item_id - sessionId * 10;
      const q = run.sample.questions[index];
      const correctId = String.fromCharCode(97 + q.correct);
      const choice = (body.response as { choice_id?: string } | null)?.choice_id;
      const isCorrect = choice === correctId;
      run.answered.add(index);
      const practice = run.session.practice === true;
      const points = isCorrect && !practice ? 1 : 0;
      const done = run.answered.size >= run.sample.questions.length;
      run.session = {
        ...run.session,
        answered: run.answered.size,
        points: run.session.points + points,
        mistakes: run.session.mistakes + (isCorrect ? 0 : 1),
        status: done ? 'completed' : 'active',
        completed_at: done ? new Date().toISOString() : null,
      };
      if (done) completed.add(run.sample.lesson.id);
      return {
        is_correct: isCorrect,
        correct_response: { choice_id: correctId },
        explanation: q.explanation,
        points_awarded: points,
        session: run.session,
      };
    },
  };
}
