import { isMissingSchema } from './errors';
import { DataShapeError, arr, bool, num, obj, oneOf, str } from './parse';
import { numOrNull } from './quiz';
import { supabase, unwrap } from './supabase';

export type SurveyStatus = 'off' | 'open' | 'closed';

export interface SurveyQuestionResult {
  id: string;
  kind: 'rating' | 'text';
  prompt: string;
  responses: number;
  average: number | null;
  counts: number[] | null;
  comments: string[] | null;
}

export interface SurveyData {
  status: SurveyStatus;
  certificatesEnabled: boolean;
  questions: SurveyQuestionResult[];
}

export type SurveyResult = { kind: 'ok'; data: SurveyData } | { kind: 'unavailable' };

export async function loadSurvey(eventId: string): Promise<SurveyResult> {
  const [results, event] = await Promise.all([
    supabase.rpc('admin_survey_results', { p_event_id: eventId }),
    supabase.from('events').select('survey_status, certificates_enabled').eq('id', eventId).single(),
  ]);
  if ([results.error, event.error].some((error) => error && isMissingSchema(error))) return { kind: 'unavailable' };
  const eventRow = obj(unwrap(event), 'survey settings');
  return {
    kind: 'ok',
    data: {
      status: oneOf(eventRow, 'survey_status', ['off', 'open', 'closed'] as const),
      certificatesEnabled: bool(eventRow, 'certificates_enabled'),
      questions: arr(unwrap(results), 'survey results').map((row) => {
        const o = obj(row, 'survey result');
        // Postgres sends the average as a number; guard against a string from older drivers.
        const average = typeof o.average === 'string' ? Number(o.average) : numOrNull(o, 'average');
        return {
          id: str(o, 'id'),
          kind: oneOf(o, 'kind', ['rating', 'text'] as const),
          prompt: str(o, 'prompt'),
          responses: num(o, 'responses'),
          average,
          counts:
            o.counts === null
              ? null
              : arr(o.counts, 'rating counts').map((n) => {
                  if (typeof n !== 'number') throw new DataShapeError('rating count is not a number');
                  return n;
                }),
          comments:
            o.comments === null
              ? null
              : arr(o.comments, 'comments').map((c) => {
                  if (typeof c !== 'string') throw new DataShapeError('comment is not text');
                  return c;
                }),
        };
      }),
    },
  };
}

export async function addSurveyQuestion(eventId: string, kind: 'rating' | 'text', prompt: string, sortOrder: number): Promise<void> {
  unwrap(await supabase.from('survey_questions').insert({ event_id: eventId, kind, prompt, sort_order: sortOrder }));
}

export async function deleteSurveyQuestion(id: string): Promise<void> {
  unwrap(await supabase.from('survey_questions').delete().eq('id', id));
}

export async function setSurveySettings(eventId: string, patch: { survey_status?: SurveyStatus; certificates_enabled?: boolean }): Promise<void> {
  unwrap(await supabase.from('events').update(patch).eq('id', eventId));
}
