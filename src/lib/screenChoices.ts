/** Something the host can put on the main screen. */
export type ScreenTarget =
  | { mode: 'welcome' }
  | { mode: 'poll'; pollId: string }
  | { mode: 'questions' }
  | { mode: 'quiz'; quizId: string }
  | { mode: 'trivia'; triviaId: string }
  | { mode: 'bingo' }
  | { mode: 'teams'; splitId: string }
  | { mode: 'pick' }
  | { mode: 'timer' }
  | { mode: 'photos' }
  | { mode: 'raffle'; prizeId: string };

/** What the event row says the main screen shows. */
export interface ScreenNow {
  mode: string;
  pollId: string | null;
  quizId: string | null;
  triviaId: string | null;
  splitId: string | null;
  prizeId: string | null;
}

export interface ScreenData {
  now: ScreenNow;
  qnaOn: boolean;
  photosOn: boolean;
  polls: { id: string; question: string; kind: 'poll' | 'award'; status: string }[];
  quizzes: { id: string; title: string; status: string }[];
  trivias: { id: string; title: string; status: string }[];
  bingo: { title: string; status: string } | null;
  splits: { id: string; name: string }[];
  prizes: { id: string; name: string }[];
}

export interface ScreenItem {
  key: string;
  label: string;
  detail: string | null;
  target: ScreenTarget;
}

export interface ScreenGroup {
  title: string;
  items: ScreenItem[];
}

export function isOnScreen(target: ScreenTarget, now: ScreenNow, firstPrizeId: string | null): boolean {
  if (target.mode !== now.mode) return false;
  switch (target.mode) {
    case 'poll':
      return target.pollId === now.pollId;
    case 'quiz':
      return target.quizId === now.quizId;
    case 'trivia':
      return target.triviaId === now.triviaId;
    case 'teams':
      return target.splitId === now.splitId;
    case 'raffle':
      // The raffle shows the first prize until the host picks one.
      return target.prizeId === (now.prizeId ?? firstPrizeId);
    default:
      return true;
  }
}

/** The columns to save on the event to put `target` on the main screen. */
export function screenPatch(target: ScreenTarget): Record<string, string> {
  switch (target.mode) {
    case 'poll':
      return { wall_mode: 'poll', wall_poll_id: target.pollId };
    case 'quiz':
      return { wall_mode: 'quiz', wall_quiz_id: target.quizId };
    case 'trivia':
      return { wall_mode: 'trivia', wall_trivia_id: target.triviaId };
    case 'teams':
      return { wall_mode: 'teams', wall_split_id: target.splitId };
    case 'raffle':
      return { wall_mode: 'raffle', wall_prize_id: target.prizeId };
    default:
      return { wall_mode: target.mode };
  }
}

const STATUS_WORDS: Record<string, string> = {
  draft: 'Draft',
  open: 'Voting open',
  closed: 'Voting closed',
  live: 'Running',
  finished: 'Finished',
};

/**
 * Everything the screen can show, in the order an evening usually runs. Only items that
 * would show something are listed: draft polls and quizzes are left out, for example.
 */
export function buildScreenGroups(data: ScreenData): ScreenGroup[] {
  const polls = data.polls.filter((poll) => poll.status !== 'draft');
  const groups: ScreenGroup[] = [
    {
      title: 'Welcome',
      items: [{ key: 'welcome', label: 'Arrivals', detail: 'Guest count, new arrivals and the check-in QR', target: { mode: 'welcome' } }],
    },
    {
      title: 'Polls',
      items: polls
        .filter((poll) => poll.kind === 'poll')
        .map((poll) => ({
          key: `poll:${poll.id}`,
          label: poll.question,
          detail: STATUS_WORDS[poll.status] ?? null,
          target: { mode: 'poll', pollId: poll.id },
        })),
    },
    {
      title: 'Awards',
      items: polls
        .filter((poll) => poll.kind === 'award')
        .map((poll) => ({
          key: `award:${poll.id}`,
          label: poll.question,
          detail: STATUS_WORDS[poll.status] ?? null,
          target: { mode: 'poll', pollId: poll.id },
        })),
    },
    {
      title: 'Q&A',
      items: data.qnaOn
        ? [{ key: 'questions', label: 'Top questions', detail: 'Approved questions, without names', target: { mode: 'questions' } }]
        : [],
    },
    {
      title: 'Quiz',
      items: data.quizzes
        .filter((quiz) => quiz.status !== 'draft')
        .map((quiz) => ({
          key: `quiz:${quiz.id}`,
          label: quiz.title,
          detail: STATUS_WORDS[quiz.status] ?? null,
          target: { mode: 'quiz', quizId: quiz.id },
        })),
    },
    {
      title: 'Trivia',
      items: data.trivias
        .filter((trivia) => trivia.status !== 'draft')
        .map((trivia) => ({
          key: `trivia:${trivia.id}`,
          label: trivia.title,
          detail: STATUS_WORDS[trivia.status] ?? null,
          target: { mode: 'trivia', triviaId: trivia.id },
        })),
    },
    {
      title: 'Games and tools',
      items: [
        ...(data.bingo && data.bingo.status !== 'draft'
          ? [{ key: 'bingo', label: `Bingo: ${data.bingo.title}`, detail: STATUS_WORDS[data.bingo.status] ?? null, target: { mode: 'bingo' } as const }]
          : []),
        ...data.splits.map((split) => ({
          key: `teams:${split.id}`,
          label: `Teams: ${split.name}`,
          detail: null,
          target: { mode: 'teams', splitId: split.id } as const,
        })),
        { key: 'timer', label: 'Timer', detail: 'Start it in Host tools', target: { mode: 'timer' } },
        { key: 'pick', label: 'Picker', detail: 'The last person picked in Host tools', target: { mode: 'pick' } },
      ],
    },
    {
      title: 'Photos',
      items: data.photosOn
        ? [{ key: 'photos', label: 'Photo wall', detail: 'Every approved photo, drifting across the screen', target: { mode: 'photos' } }]
        : [],
    },
    {
      title: 'Raffle',
      items: data.prizes.map((prize) => ({
        key: `raffle:${prize.id}`,
        label: prize.name,
        detail: null,
        target: { mode: 'raffle', prizeId: prize.id },
      })),
    },
  ];
  return groups.filter((group) => group.items.length > 0);
}

/** The sets of controls the Main screen tab can open, one per kind of activity. */
export const SCREEN_ACTIVITIES = [
  { id: 'overview', label: 'Everything' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'trivia', label: 'Trivia' },
  { id: 'polls', label: 'Polls' },
  { id: 'awards', label: 'Awards' },
  { id: 'questions', label: 'Q&A' },
  { id: 'bingo', label: 'Bingo' },
  { id: 'raffle', label: 'Raffle' },
  { id: 'tools', label: 'Teams, timer, picker' },
  { id: 'photos', label: 'Photos' },
] as const;

export type ScreenActivity = (typeof SCREEN_ACTIVITIES)[number]['id'];

/** Which controls to open for what's on screen; the arrivals have none of their own. */
export function activityOnScreen(now: ScreenNow, polls: ScreenData['polls']): ScreenActivity {
  switch (now.mode) {
    case 'quiz':
      return 'quiz';
    case 'trivia':
      return 'trivia';
    case 'poll':
      return polls.find((poll) => poll.id === now.pollId)?.kind === 'award' ? 'awards' : 'polls';
    case 'questions':
      return 'questions';
    case 'bingo':
      return 'bingo';
    case 'raffle':
      return 'raffle';
    case 'teams':
    case 'timer':
    case 'pick':
      return 'tools';
    case 'photos':
      return 'photos';
    default:
      return 'overview';
  }
}
