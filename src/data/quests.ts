export type QuestId =
  | "pet-head"
  | "butt-pat"
  | "laser-pounce"
  | "ear-tickle"
  | "chubby-pet"
  | "breed-tour"
  | "moonlight-chill"
  | "feed-treat";

export interface QuestDef {
  id: QuestId;
  target: number;
  reward: number;
}

export interface ActiveQuest {
  id: QuestId;
  progress: number;
  target: number;
  reward: number;
}

export const QUEST_POOL: QuestDef[] = [
  { id: "pet-head", target: 6, reward: 2 },
  { id: "butt-pat", target: 8, reward: 3 },
  { id: "laser-pounce", target: 2, reward: 3 },
  { id: "ear-tickle", target: 1, reward: 3 },
  { id: "feed-treat", target: 1, reward: 2 },
  { id: "moonlight-chill", target: 6, reward: 3 },
  { id: "chubby-pet", target: 5, reward: 2 },
  { id: "breed-tour", target: 3, reward: 4 },
];

export const ALL_EGG_IDS = [
  "big-stretch",
  "butt-pat-mania",
  "laser-pounce",
  "ear-tickle",
  "tail-protest",
  "purr-bliss",
  "midnight-nap",
  "treat-fed",
] as const;

export type EggId = (typeof ALL_EGG_IDS)[number];

const BOND_THRESHOLDS = [0, 30, 85, 175, 300];

export function computeBond(xp: number): { level: number; pct: number; rankIdx: number } {
  let level = 1;
  for (let i = 1; i < BOND_THRESHOLDS.length; i++) {
    if (xp >= BOND_THRESHOLDS[i]) level = i + 1;
  }
  if (level >= BOND_THRESHOLDS.length) {
    return { level, pct: 100, rankIdx: BOND_THRESHOLDS.length - 1 };
  }
  const cur = BOND_THRESHOLDS[level - 1];
  const next = BOND_THRESHOLDS[level];
  return {
    level,
    pct: Math.min(100, Math.round(((xp - cur) / (next - cur)) * 100)),
    rankIdx: level - 1,
  };
}

export function createQuestAt(index: number): ActiveQuest {
  const def = QUEST_POOL[((index % QUEST_POOL.length) + QUEST_POOL.length) % QUEST_POOL.length];
  return { id: def.id, progress: 0, target: def.target, reward: def.reward };
}

export function nextQuestAfter(currentId: QuestId): ActiveQuest {
  const idx = QUEST_POOL.findIndex((q) => q.id === currentId);
  return createQuestAt(idx + 1);
}
