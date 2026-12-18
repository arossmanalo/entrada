export interface TeamCandidate {
  id: string;
  group: string | null;
}

/**
 * Splits people into `count` teams whose sizes differ by at most one. With `balanceGroups`,
 * each group is dealt round-robin so every team gets a fair share of it. `random` returns
 * [0, 1) and is passed in so tests can be repeatable.
 */
export function splitTeams<T extends TeamCandidate>(
  people: readonly T[],
  count: number,
  balanceGroups: boolean,
  random: () => number,
): T[][] {
  const teams: T[][] = Array.from({ length: Math.max(1, Math.floor(count)) }, () => []);
  const shuffled = shuffle(people, random);
  const ordered = balanceGroups ? byGroup(shuffled, random) : shuffled;
  // Deal each person to the smallest team, starting from a random team so team 1 isn't always biggest.
  let start = Math.floor(random() * teams.length);
  for (const person of ordered) {
    let target = start;
    for (let i = 0; i < teams.length; i += 1) {
      const candidate = (start + i) % teams.length;
      if ((teams[candidate]?.length ?? 0) < (teams[target]?.length ?? 0)) target = candidate;
    }
    teams[target]?.push(person);
    start = (target + 1) % teams.length;
  }
  return teams;
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = copy[i];
    const b = copy[j];
    if (a === undefined || b === undefined) continue;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

/** Biggest groups first, so their members spread across all teams before smaller ones fill gaps. */
function byGroup<T extends TeamCandidate>(people: readonly T[], random: () => number): T[] {
  const groups = new Map<string, T[]>();
  for (const person of people) {
    const key = person.group ?? '';
    groups.set(key, [...(groups.get(key) ?? []), person]);
  }
  return [...groups.values()]
    .map((members) => ({ members, tie: random() }))
    .sort((a, b) => b.members.length - a.members.length || a.tie - b.tie)
    .flatMap(({ members }) => members);
}
