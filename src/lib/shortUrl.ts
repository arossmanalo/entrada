/** A link as people read it out or type it, without the https:// in front. */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, '');
}
