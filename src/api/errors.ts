/** Messages for the exceptions our database functions raise, in words an organiser can act on. */
const MESSAGES: Record<string, string> = {
  name_invalid: 'Enter your full name (at least 2 letters).',
  email_invalid: 'That email address doesn’t look right. Check it or leave it blank.',
  event_not_found: 'This event link isn’t active. Check the link or ask the organiser.',
  checkin_closed: 'Check-in for this event is closed. Please see the host at the entrance.',
  checkin_code_invalid: 'This check-in link is out of date. Scan the QR code at the venue again.',
  device_already_used:
    'This phone has already checked in another guest. If someone with you has no phone, ask the host at the entrance to check them in.',
  guest_duplicate:
    'That name is already on the guest list, so find it there to check them in. If this is someone else with the same name, add a middle name or initial.',
  rate_limited: 'Lots of people are checking in right now. Wait a minute and try again.',
  not_admin: 'This account isn’t set up as an Entrada admin. Add it to app_admins in Supabase.',
  prize_not_found: 'That prize no longer exists. Reload the page.',
  prize_exhausted: 'Every unit of this prize has been drawn. Pick the next prize.',
  pool_empty: 'Nobody is left to draw for this prize. Check the group filter or the winners rule.',
  draw_not_forfeitable: 'That draw was already claimed or forfeited.',
  animation_invalid: 'That animation isn’t available. Pick another.',
  not_checked_in: 'Check in first, then you can join in.',
  poll_closed: 'Voting on this poll has closed.',
  option_invalid: 'That answer is no longer on the poll. Refresh and try again.',
  qna_closed: 'Questions are closed right now.',
  question_invalid: 'Write a question between 3 and 280 characters.',
  question_too_soon: 'Wait a few seconds before sending another question.',
  question_limit: 'You’ve sent the most questions allowed for this event.',
  question_unavailable: 'That question isn’t open for votes any more.',
  quiz_invalid: 'Each question needs text, 2 to 4 answers, one marked correct, and 5 to 120 seconds.',
  quiz_not_draft: 'This quiz has already been played. Run it again from the start to edit it.',
  quiz_not_found: 'That quiz no longer exists. Reload the page.',
  quiz_already_live: 'Another quiz is running. Finish it before starting this one.',
  quiz_step_changed: 'The quiz moved on in another window. The screen has been refreshed.',
  quiz_no_more_questions: 'That was the last question. Finish the quiz to show the leaderboard.',
  quiz_question_open: 'Show the answer first, then go back.',
  quiz_no_previous: 'This is the first question.',
  quiz_question_closed: 'This question is closed.',
  quiz_time_up: 'Time’s up for this question.',
  quiz_choice_invalid: 'That answer isn’t one of the choices.',
  trivia_invalid: 'Each question needs its text and an answer: 2 to 4 choices with one marked correct, or the answer you listen for.',
  trivia_not_draft: 'This trivia has already been played. Run it again from the start to edit it.',
  trivia_not_found: 'That trivia no longer exists. Reload the page.',
  trivia_already_live: 'Another trivia is running. Finish it before starting this one.',
  trivia_step_changed: 'Things moved on before that tap arrived. The screen has been refreshed.',
  trivia_nobody_answering: 'Nobody has pressed the button for this question.',
  trivia_mark_first: 'Mark the answer correct or incorrect first.',
  trivia_no_more_questions: 'That was the last question. Finish the trivia to show who got the most right.',
  trivia_already_tried: 'You’ve had your go on this question.',
  trivia_turn_over: 'Your turn on this question is over.',
  award_not_found: 'That award no longer exists. Reload the page.',
  award_not_voted: 'Open voting on this award before revealing a winner.',
};

function messageOf(error: unknown): string | null {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null) {
    const message: unknown = Reflect.get(error, 'message');
    if (typeof message === 'string') return message;
  }
  return null;
}

/** True when the server refused with this exception code (e.g. 'checkin_closed'). */
export function isErrorCode(error: unknown, code: string): boolean {
  return messageOf(error)?.trim() === code;
}

export function errorMessage(error: unknown): string {
  const raw = messageOf(error);
  if (raw === null) return 'Something went wrong. Try again.';
  const known = MESSAGES[raw.trim()];
  if (known) return known;
  if (/failed to fetch|network/i.test(raw)) {
    return 'Can’t reach the server. Check the internet connection and try again.';
  }
  if (/duplicate key value.*events_slug_key/i.test(raw)) {
    return 'Another event already uses that link name. Choose a different one.';
  }
  return raw;
}

/**
 * True when the database hasn't had a newer migration run yet (function, table or column
 * missing), so the feature that needs it should show as unavailable rather than broken.
 */
export function isMissingSchema(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const code: unknown = Reflect.get(error, 'code');
  return typeof code === 'string' && ['PGRST202', 'PGRST204', 'PGRST205', '42P01', '42703', '42883'].includes(code);
}
