import { useEffect, useRef } from 'react';
import { Check, X } from 'lucide-react';
import type { TriviaScore, WallTrivia, WallTriviaLive } from '../../api/trivia';
import { ordinal } from '../../lib/ordinal';
import { shortUrl } from '../../lib/shortUrl';
import { triviaMoment } from '../../lib/trivia';
import { useCelebration } from '../raffle/useCelebration';
import { ScriptFigure } from '../stage/script/ScriptFigure';
import { GoldWord } from '../stage/script/GoldWord';
import { StageFigure } from '../stage/StageFigure';
import { StageName } from '../stage/StageName';
import { useRayCountdown, useStageDesign, useStageLight, useStageMood } from '../stage/stageLight';
import { Question } from './Question';
import './TriviaWall.css';

const LETTERS = ['A', 'B', 'C', 'D'];
/** A choice longer than this needs smaller type to keep to its row. */
const LONG_CHOICE = 60;
/** More winners than this share a place on the board instead of the headline. */
const HEADLINE_NAMES = 3;
/** The question's box when nothing sits under it; its height is in TriviaWall.css. */
const TALL = { aspect: 2.1, maxLines: 4 };

/** The question strikes the stage with one flash of light: the button is live. */
function AskScene({ trivia, hubUrl }: { trivia: WallTriviaLive; hubUrl: string }) {
  const { flare } = useStageLight();
  useEffect(() => flare(), [flare]);
  const { choices } = trivia;
  const long = choices?.some((choice) => choice.length > LONG_CHOICE);
  return (
    <section className={choices ? 'scene' : 'scene trivia-ask--bare'} aria-live="polite">
      {choices ? <Question text={trivia.prompt} /> : <Question text={trivia.prompt} {...TALL} />}
      {choices ? (
        <ol className={long ? 'wall__choices wall__choices--long' : 'wall__choices'}>
          {choices.map((choice, index) => (
            <li key={index} className="wall__choice">
              <span className="wall__choice-letter">{LETTERS[index]}</span>
              <span className="wall__choice-text">{choice}</span>
            </li>
          ))}
        </ol>
      ) : null}
      <p className="wall__asked">
        {trivia.attempts > 0 ? 'Still open: first to press answers' : 'First to press the button answers'}
      </p>
      <p className="scene__foot">
        <span>The button is on your phone at {shortUrl(hubUrl)}</span>
      </p>
      <StageFigure
        lead="Question"
        figure={trivia.index + 1}
        caption={`of ${trivia.total}`}
        word="question"
      />
      <span className="trivia-flash" aria-hidden="true" />
    </section>
  );
}

function Correct({ answer }: { answer: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useStageMood('triumph');
  useCelebration(ref, true);
  const design = useStageDesign();
  return (
    <div ref={ref} className="trivia-verdict trivia-verdict--correct">
      {design === 'gold-script' ? <GoldWord text="correct" className="trivia-turn__script" /> : null}
      <span className="trivia-verdict__word">
        <Check aria-hidden="true" />
        Correct
      </span>
      <span className="trivia-verdict__detail">{answer}</span>
    </div>
  );
}

/** The rays go out one after another, right around the sun, or the dust settles. */
function Incorrect({ said }: { said: string | null }) {
  useRayCountdown(0);
  return (
    <div className="trivia-verdict">
      <span className="trivia-verdict__word">
        <X aria-hidden="true" />
        Incorrect
      </span>
      {said ? <span className="trivia-verdict__detail">“{said}”</span> : null}
    </div>
  );
}

/** Whoever pressed first has the stage, and stays on it to hear whether they were right. */
function TurnScene({ trivia, holder }: { trivia: WallTriviaLive; holder: string }) {
  const { flare } = useStageLight();
  useEffect(() => flare(), [flare]);
  const wrong = trivia.verdict === false;
  const design = useStageDesign();
  return (
    <section className="scene scene--centre trivia-turn" aria-live="polite">
      <p className="trivia-turn__prompt">{trivia.prompt}</p>
      <h2 className={wrong ? 'trivia-turn__name trivia-turn__name--wrong' : 'trivia-turn__name'}>
        <StageName text={holder} aspect={4} maxLines={1} />
      </h2>
      <div className="trivia-turn__foot">
        {trivia.verdict === null ? (
          <p className="trivia-turn__first">
            {design === 'gold-script' ? <GoldWord text="first" className="trivia-turn__script" /> : null}
            <span className="trivia-turn__said">Pressed first</span>
          </p>
        ) : wrong ? (
          <Incorrect said={trivia.said} />
        ) : (
          <Correct answer={trivia.answer} />
        )}
      </div>
    </section>
  );
}

function AnswerScene({ trivia }: { trivia: WallTriviaLive }) {
  return (
    <section className="scene scene--centre trivia-turn" aria-live="polite">
      <p className="trivia-turn__prompt">{trivia.prompt}</p>
      <h2 className="trivia-turn__name">
        <StageName text={trivia.answer ?? ''} aspect={4} />
      </h2>
      <div className="trivia-turn__foot">
        <p className="trivia-turn__first">The answer</p>
      </div>
    </section>
  );
}

function rightAnswers(count: number): string {
  return `${count} right ${count === 1 ? 'answer' : 'answers'}`;
}

function FinalBoard({ title, board }: { title: string; board: TriviaScore[] }) {
  const winners = board.filter((row) => row.rank === 1);
  const named = winners.length <= HEADLINE_NAMES ? winners : [];
  const listed = board.slice(named.length);
  const best = winners[0];
  return (
    <section className="scene" aria-live="polite">
      <Question text={named.length > 0 ? named.map((row) => row.name).join(' & ') : title} />
      {best ? (
        <>
          <p className="wall__asked">
            {winners.length === 1 ? 'Wins the trivia with' : `${winners.length} guests tied with`} {rightAnswers(best.correct)}
          </p>
          <ol className="wall__board">
            {listed.map((row, index) => (
              <li key={`${index}-${row.name}`}>
                <span className="wall__board-rank">{ordinal(row.rank)}</span>
                <span className="wall__board-name">{row.name}</span>
                <span className="tabular">{row.correct}</span>
              </li>
            ))}
          </ol>
          <ScriptFigure text="1" word="first" />
        </>
      ) : (
        <p className="scene__note scene__note--beside">Nobody got one right this time.</p>
      )}
      <p className="scene__foot">
        <span>{named.length > 0 ? title : ''}</span>
      </p>
    </section>
  );
}

/** Trivia on the main screen: the question, whoever pressed first, and whether they were right. */
export function TriviaWall({ trivia, hubUrl }: { trivia: WallTrivia; hubUrl: string }) {
  if (trivia.kind === 'finished') return <FinalBoard title={trivia.title} board={trivia.board} />;
  if (trivia.kind === 'ready') {
    return (
      <section className="scene trivia-ask--bare" aria-live="polite">
        <Question text={trivia.title} {...TALL} />
        <p className="wall__asked">First to press the button answers</p>
        <p className="scene__foot">
          <span>Get ready on your phone at {shortUrl(hubUrl)}</span>
        </p>
        <StageFigure
          figure={trivia.total}
          caption={trivia.total === 1 ? 'question' : 'questions'}
          word={trivia.total === 1 ? 'question' : 'questions'}
        />
      </section>
    );
  }
  const moment = triviaMoment(trivia);
  if (moment === 'answer') return <AnswerScene trivia={trivia} />;
  if (moment === 'turn' && trivia.holder !== null) return <TurnScene trivia={trivia} holder={trivia.holder} />;
  return <AskScene trivia={trivia} hubUrl={hubUrl} />;
}
