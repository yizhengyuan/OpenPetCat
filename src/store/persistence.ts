import { createQuestAt, type ActiveQuest, type EggId } from "../data/quests";
import type { AppearanceSettings, HandStyleId } from "../engine/types";
import type { Locale } from "../data/i18n";

export interface JournalStats {
  totalStrokes: number;
  bestCombo: number;
  buttPats: number;
  pounces: number;
  treats: number;
  treatsFed: number;
  questsCompleted: number;
  unlockedCats: string[];
  perCatStrokes: Record<string, number>;
  perCatXp: Record<string, number>;
  unlockedEggs: EggId[];
  activeQuest: ActiveQuest;
}

export interface SavedPrefs {
  catId: string;
  roomId: string;
  customRoomDataUrl: string | null;
  locale: Locale;
  appearance: AppearanceSettings;
}

const STATS_KEY = "openpetcat.stats.v1";
const PREFS_KEY = "openpetcat.prefs.v1";

export const HAND_STYLE_URLS: Record<HandStyleId, { open: string; grip: string }> = {
  slim: {
    open: "./assets/hands/hand-open.webp?v=4",
    grip: "./assets/hands/hand-grip.webp?v=4",
  },
  woman: {
    open: "./assets/hands/hand-woman-open.webp?v=4",
    grip: "./assets/hands/hand-woman-grip.webp?v=4",
  },
};

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  sizeScale: 1.0,
  widthScale: 1.0,
  handStyle: "slim",
  handTone: 50,
  accessory: "none",
  moonlit: false,
};

export function createEmptyStats(): JournalStats {
  return {
    totalStrokes: 0,
    bestCombo: 0,
    buttPats: 0,
    pounces: 0,
    treats: 4,
    treatsFed: 0,
    questsCompleted: 0,
    unlockedCats: [],
    perCatStrokes: {},
    perCatXp: {},
    unlockedEggs: [],
    activeQuest: createQuestAt(0),
  };
}

export function loadStats(): JournalStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return createEmptyStats();
    const parsed = JSON.parse(raw) as Partial<JournalStats>;
    return {
      ...createEmptyStats(),
      ...parsed,
      perCatStrokes: parsed.perCatStrokes ?? {},
      perCatXp: parsed.perCatXp ?? {},
      unlockedCats: Array.isArray(parsed.unlockedCats) ? parsed.unlockedCats : [],
      unlockedEggs: Array.isArray(parsed.unlockedEggs) ? parsed.unlockedEggs : [],
      activeQuest: parsed.activeQuest?.id ? parsed.activeQuest : createQuestAt(0),
    };
  } catch {
    return createEmptyStats();
  }
}

export function saveStats(stats: JournalStats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore quota errors
  }
}

export function loadPrefs(): SavedPrefs {
  const defaultLocale: Locale =
    typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("zh")
      ? "zh"
      : "en";
  const fallback: SavedPrefs = {
    catId: "kuro",
    roomId: "sunlit-cushion",
    customRoomDataUrl: null,
    locale: defaultLocale,
    appearance: { ...DEFAULT_APPEARANCE },
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedPrefs>;
    return {
      ...fallback,
      ...parsed,
      appearance: { ...DEFAULT_APPEARANCE, ...(parsed.appearance ?? {}) },
    };
  } catch {
    return fallback;
  }
}

export function savePrefs(prefs: SavedPrefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors (e.g. very large custom data URL)
  }
}
