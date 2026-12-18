export interface Tally {
  optionId: string;
  votes: number;
}

/** Votes per option in option order, including options nobody picked. */
export function tallyVotes(
  optionIds: readonly string[],
  votes: readonly { optionId: string }[],
): { tallies: Tally[]; total: number } {
  const counts = new Map(optionIds.map((id) => [id, 0]));
  let total = 0;
  for (const vote of votes) {
    const current = counts.get(vote.optionId);
    if (current === undefined) continue;
    counts.set(vote.optionId, current + 1);
    total += 1;
  }
  return { tallies: optionIds.map((optionId) => ({ optionId, votes: counts.get(optionId) ?? 0 })), total };
}

export const MAX_POLL_OPTIONS = 8;
export const MAX_QUESTION_LENGTH = 200;
export const MAX_OPTION_LENGTH = 100;

/** Trimmed, non-empty, de-duplicated (case-insensitive) answer labels. */
export function cleanOptions(labels: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const label of labels) {
    const text = label.trim().replace(/\s+/g, ' ');
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    result.push(text);
  }
  return result;
}

/** Why a poll can't be saved yet, or null when it can. */
export function pollProblem(question: string, options: readonly string[]): string | null {
  const text = question.trim();
  if (!text) return 'Write the question.';
  if (text.length > MAX_QUESTION_LENGTH) return `Keep the question under ${MAX_QUESTION_LENGTH} characters.`;
  if (options.length < 2) return 'Add at least two different answers.';
  if (options.length > MAX_POLL_OPTIONS) return `Use at most ${MAX_POLL_OPTIONS} answers.`;
  if (options.some((option) => option.length > MAX_OPTION_LENGTH)) {
    return `Keep each answer under ${MAX_OPTION_LENGTH} characters.`;
  }
  return null;
}
