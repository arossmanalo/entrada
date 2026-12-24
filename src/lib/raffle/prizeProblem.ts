/** What is wrong with a prize as typed, in words for the host; null when it can be saved. */
export function prizeProblem(name: string, quantity: string): string | null {
  if (!name.trim()) return 'Give the prize a name.';
  const count = Number(quantity);
  if (!Number.isInteger(count) || count < 1 || count > 1000) {
    return 'Quantity must be a whole number from 1 to 1000.';
  }
  return null;
}
