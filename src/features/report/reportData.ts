import { getBingoHostState, loadBingoGames } from '../../api/bingo';
import { listDraws } from '../../api/draws';
import { getEvent } from '../../api/events';
import { listGuests } from '../../api/guests';
import { loadPolls, type PollsResult } from '../../api/polls';
import { listPrizes } from '../../api/prizes';
import { loadQuestions } from '../../api/questions';
import { getHostState, loadQuizzes, type QuizResult } from '../../api/quiz';
import { loadSurvey, type SurveyQuestionResult } from '../../api/survey';
import type { EventRow, GuestRow } from '../../api/types';
import { tallyVotes } from '../../lib/polls';

export interface VoteResult {
  question: string;
  total: number;
  options: { label: string; votes: number }[];
}

export interface ReportData {
  event: EventRow;
  guests: GuestRow[];
  winners: { prize: string; name: string; status: string }[];
  polls: VoteResult[];
  awards: VoteResult[];
  quizzes: { title: string; top: QuizResult[] }[];
  bingo: { title: string; winners: string[] }[];
  questions: { asked: number; answered: number } | null;
  survey: SurveyQuestionResult[] | null;
}

function voteResults(result: PollsResult): VoteResult[] {
  if (result.kind !== 'ok') return [];
  return result.data.polls
    .filter((poll) => poll.status !== 'draft')
    .map((poll) => {
      const { tallies, total } = tallyVotes(
        poll.options.map((option) => option.id),
        result.data.votes.filter((vote) => vote.pollId === poll.id),
      );
      return {
        question: poll.question,
        total,
        options: poll.options.map((option, index) => ({ label: option.label, votes: tallies[index]?.votes ?? 0 })),
      };
    });
}

/** Everything the report shows. Features whose database update hasn't run are left out. */
export async function loadReport(eventId: string): Promise<ReportData> {
  const [event, guests, draws, prizes, polls, awards, quizzes, questions, bingo, survey] = await Promise.all([
    getEvent(eventId),
    listGuests(eventId),
    listDraws(eventId),
    listPrizes(eventId),
    loadPolls(eventId, 'poll'),
    loadPolls(eventId, 'award'),
    loadQuizzes(eventId),
    loadQuestions(eventId),
    loadBingoGames(eventId),
    loadSurvey(eventId),
  ]);

  const names = new Map(guests.map((guest) => [guest.id, guest.fullName]));
  const prizeNames = new Map(prizes.map((prize) => [prize.id, prize.name]));
  const finishedQuizzes = quizzes.kind === 'ok' ? quizzes.data.quizzes.filter((quiz) => quiz.status === 'finished') : [];
  const playedBingo = bingo.kind === 'ok' ? bingo.games.filter((game) => game.status !== 'draft') : [];
  const [quizTops, bingoWins] = await Promise.all([
    Promise.all(finishedQuizzes.map(async (quiz) => ({ title: quiz.title, top: (await getHostState(quiz.id)).results.slice(0, 10) }))),
    Promise.all(
      playedBingo.map(async (game) => ({
        title: game.title,
        winners: (await getBingoHostState(game.id)).winners.map((winner) => winner.name),
      })),
    ),
  ]);

  return {
    event,
    guests,
    winners: draws
      .filter((draw) => draw.status !== 'forfeited')
      .map((draw) => ({
        prize: prizeNames.get(draw.prizeId) ?? 'Removed prize',
        name: names.get(draw.guestId) ?? 'Removed guest',
        status: draw.status === 'claimed' ? 'Claimed' : 'Not yet claimed',
      })),
    polls: voteResults(polls),
    awards: voteResults(awards),
    quizzes: quizTops,
    bingo: bingoWins,
    questions:
      questions.kind === 'ok'
        ? {
            asked: questions.data.questions.length,
            answered: questions.data.questions.filter((question) => question.status === 'answered').length,
          }
        : null,
    survey: survey.kind === 'ok' ? survey.data.questions : null,
  };
}
