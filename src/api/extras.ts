import { isMissingSchema } from './errors';
import { DataShapeError, arr, bool, num, obj, oneOf, str, strOrNull, type Obj } from './parse';
import { numOrNull, textList } from './quiz';
import { supabase, unwrap } from './supabase';

const PHOTO_BUCKET = 'event-photos';

function numberList(value: unknown, what: string): number[] {
  return arr(value, what).map((item) => {
    if (typeof item !== 'number' || !Number.isInteger(item)) throw new DataShapeError(`${what} has a non-number`);
    return item;
  });
}

function nullableObj(value: unknown, what: string): Obj | null {
  return value === null || value === undefined ? null : obj(value, what);
}

// ---------------------------------------------------------------------------
// Guest page
// ---------------------------------------------------------------------------

export interface HubTeam {
  split: string;
  team: number;
  teammates: string[];
}

export interface HubSurveyQuestion {
  id: string;
  kind: 'rating' | 'text';
  prompt: string;
  myRating: number | null;
  myComment: string | null;
}

export interface HubSurvey {
  status: 'open' | 'closed';
  questions: HubSurveyQuestion[];
}

export interface CertificateData {
  fullName: string;
  eventName: string;
  startsAt: string | null;
  timezone: string;
  venue: string | null;
  theme: unknown;
  logoPath: string | null;
  checkedInAt: string;
}

export interface HubExtras {
  table: string | null;
  team: HubTeam | null;
  photos: { status: 'off' | 'open'; mine: { id: string; status: 'pending' | 'approved' | 'rejected' }[] };
  survey: HubSurvey | null;
  certificate: CertificateData | null;
}

export function parseCertificate(value: unknown): CertificateData {
  const o = obj(value, 'certificate');
  return {
    fullName: str(o, 'full_name'),
    eventName: str(o, 'event_name'),
    startsAt: strOrNull(o, 'starts_at'),
    timezone: str(o, 'timezone'),
    venue: strOrNull(o, 'venue'),
    theme: o.theme,
    logoPath: strOrNull(o, 'logo_path'),
    checkedInAt: str(o, 'checked_in_at'),
  };
}

function parseHubExtras(value: unknown): HubExtras {
  const o = obj(value, 'extras');
  const team = nullableObj(o.team, 'team');
  const photos = obj(o.photos, 'photos');
  const survey = nullableObj(o.survey, 'survey');
  const certificate = nullableObj(o.certificate, 'certificate');
  return {
    table: strOrNull(o, 'table'),
    team: team
      ? { split: str(team, 'split'), team: num(team, 'team'), teammates: textList(team.teammates, 'teammates') }
      : null,
    photos: {
      status: oneOf(photos, 'status', ['off', 'open'] as const),
      mine: arr(photos.mine, 'my photos').map((photo) => {
        const p = obj(photo, 'photo');
        return { id: str(p, 'id'), status: oneOf(p, 'status', ['pending', 'approved', 'rejected'] as const) };
      }),
    },
    survey: survey
      ? {
          status: oneOf(survey, 'status', ['open', 'closed'] as const),
          questions: arr(survey.questions, 'survey questions').map((question) => {
            const q = obj(question, 'survey question');
            return {
              id: str(q, 'id'),
              kind: oneOf(q, 'kind', ['rating', 'text'] as const),
              prompt: str(q, 'prompt'),
              myRating: numOrNull(q, 'my_rating'),
              myComment: strOrNull(q, 'my_comment'),
            };
          }),
        }
      : null,
    certificate: certificate ? parseCertificate(certificate) : null,
  };
}

/** Null when the ticket isn't checked in, or the database doesn't have these features yet. */
export async function getHubExtras(slug: string, token: string): Promise<HubExtras | null> {
  const result = await supabase.rpc('hub_extras', { p_slug: slug, p_token: token });
  if (result.error && isMissingSchema(result.error)) return null;
  const data: unknown = unwrap(result);
  return data === null ? null : parseHubExtras(data);
}

export interface HubBingo {
  id: string;
  title: string;
  status: 'live' | 'finished';
  /** 25 numbers row by row, 0 for the free centre; null if the guest has no card. */
  card: number[] | null;
  called: number[];
  myPlace: number | null;
  winners: string[];
}

export async function getHubBingo(slug: string, token: string): Promise<HubBingo | null> {
  const result = await supabase.rpc('hub_bingo', { p_slug: slug, p_token: token });
  if (result.error && isMissingSchema(result.error)) return null;
  const data: unknown = unwrap(result);
  if (data === null) return null;
  const o = obj(data, 'bingo');
  return {
    id: str(o, 'id'),
    title: str(o, 'title'),
    status: oneOf(o, 'status', ['live', 'finished'] as const),
    card: o.card === null ? null : numberList(o.card, 'bingo card'),
    called: numberList(o.called, 'called numbers'),
    myPlace: numOrNull(o, 'my_place'),
    winners: textList(o.winners, 'bingo winners'),
  };
}

export async function claimBingo(slug: string, token: string, gameId: string): Promise<number> {
  const o = obj(unwrap(await supabase.rpc('claim_bingo', { p_slug: slug, p_token: token, p_game_id: gameId })), 'claim');
  return num(o, 'place');
}

/** Ask for a path, upload the (already resized) file to it, then confirm it for review. */
export async function uploadGuestPhoto(slug: string, token: string, file: Blob, caption: string): Promise<void> {
  const requested = obj(
    unwrap(await supabase.rpc('request_photo_upload', { p_slug: slug, p_token: token, p_caption: caption, p_extension: 'jpg' })),
    'photo upload',
  );
  const path = str(requested, 'path');
  unwrap(await supabase.storage.from(PHOTO_BUCKET).upload(path, file, { contentType: 'image/jpeg', upsert: false }));
  unwrap(await supabase.rpc('confirm_photo', { p_slug: slug, p_token: token, p_photo_id: str(requested, 'id') }));
}

export function photoUrl(path: string): string {
  return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

export interface SurveyAnswer {
  questionId: string;
  rating: number | null;
  comment: string | null;
}

export async function submitSurvey(slug: string, token: string, answers: readonly SurveyAnswer[]): Promise<void> {
  unwrap(
    await supabase.rpc('submit_survey', {
      p_slug: slug,
      p_token: token,
      p_answers: answers.map((a) => ({ question_id: a.questionId, rating: a.rating, comment: a.comment })),
    }),
  );
}

// ---------------------------------------------------------------------------
// Welcome wall
// ---------------------------------------------------------------------------

export const EXTRA_WALL_MODES = ['bingo', 'teams', 'pick', 'timer', 'photos'] as const;
export type ExtraWallMode = (typeof EXTRA_WALL_MODES)[number];

export type WallExtra =
  | { mode: 'bingo'; title: string; status: 'live' | 'finished'; called: number[]; winners: string[] }
  | { mode: 'teams'; name: string; teams: string[][] }
  | { mode: 'pick'; label: string | null; fullName: string; pickedAt: string; sampleNames: string[] }
  | { mode: 'timer'; label: string | null; seconds: number; running: boolean; secondsLeft: number }
  | { mode: 'photos'; photos: { path: string; caption: string | null }[] };

export function parseWallExtra(mode: ExtraWallMode, value: unknown): WallExtra {
  switch (mode) {
    case 'bingo': {
      const o = obj(value, 'wall bingo');
      return {
        mode,
        title: str(o, 'title'),
        status: oneOf(o, 'status', ['live', 'finished'] as const),
        called: numberList(o.called, 'called numbers'),
        winners: textList(o.winners, 'bingo winners'),
      };
    }
    case 'teams': {
      const o = obj(value, 'wall teams');
      return { mode, name: str(o, 'name'), teams: arr(o.teams, 'teams').map((team) => textList(team, 'team')) };
    }
    case 'pick': {
      const o = obj(value, 'wall pick');
      return {
        mode,
        label: strOrNull(o, 'label'),
        fullName: str(o, 'full_name'),
        pickedAt: str(o, 'picked_at'),
        sampleNames: textList(o.sample_names, 'names'),
      };
    }
    case 'timer': {
      const o = obj(value, 'wall timer');
      return {
        mode,
        label: strOrNull(o, 'label'),
        seconds: num(o, 'seconds'),
        running: bool(o, 'running'),
        secondsLeft: num(o, 'seconds_left'),
      };
    }
    case 'photos':
      return {
        mode,
        photos: arr(value, 'wall photos').map((photo) => {
          const p = obj(photo, 'wall photo');
          return { path: str(p, 'path'), caption: strOrNull(p, 'caption') };
        }),
      };
  }
}
