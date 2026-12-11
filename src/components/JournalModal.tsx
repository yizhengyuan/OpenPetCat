import { Award, RotateCcw, Sparkles, X } from "lucide-react";
import type { CatPack } from "../engine/types";
import { ALL_EGG_IDS, computeBond } from "../data/quests";
import { MESSAGES, type Locale } from "../data/i18n";
import type { JournalStats } from "../store/persistence";

interface JournalModalProps {
  open: boolean;
  locale: Locale;
  stats: JournalStats;
  cats: CatPack[];
  onClose: () => void;
  onReset: () => void;
  onSelectCat: (id: string) => void;
}

export function JournalModal({
  open,
  locale,
  stats,
  cats,
  onClose,
  onReset,
  onSelectCat,
}: JournalModalProps) {
  if (!open) return null;
  const t = MESSAGES[locale];

  const statItems = [
    { label: t.statStrokes, value: stats.totalStrokes },
    { label: t.statBestCombo, value: `${stats.bestCombo}×` },
    { label: t.statButtPats, value: stats.buttPats },
    { label: t.statPounces, value: stats.pounces },
    { label: t.statTreatsFed, value: stats.treatsFed },
    { label: t.statQuests, value: stats.questsCompleted },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[86vh] overflow-y-auto rounded-3xl p-6 shadow-2xl space-y-5"
        style={{ background: "var(--bg-card)", border: "1px solid var(--border-soft)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">{t.journalTitle}</h2>
            <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
              {t.journalDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer hover:opacity-80"
            style={{ background: "var(--bg-page)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary KPI grid */}
        <div className="grid grid-cols-3 gap-2.5">
          {statItems.map((item) => (
            <div
              key={item.label}
              className="rounded-2xl p-3 text-center"
              style={{ background: "var(--bg-page)", border: "1px solid var(--border-soft)" }}
            >
              <div className="text-xl font-extrabold" style={{ color: "var(--accent)" }}>
                {item.value}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                {item.label}
              </div>
            </div>
          ))}
        </div>

        {/* Cat Collection */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wide mb-2.5 flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
            {t.collectedCats} ({stats.unlockedCats.length}/{cats.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {cats.map((c) => {
              const unlocked = stats.unlockedCats.includes(c.id);
              const strokes = stats.perCatStrokes[c.id] ?? 0;
              const bond = computeBond(stats.perCatXp[c.id] ?? 0);
              const name = locale === "zh" ? c.nameZh : c.nameEn;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onSelectCat(c.id);
                    onClose();
                  }}
                  className="rounded-2xl p-3 flex items-center gap-3 text-left cursor-pointer hover:opacity-90 transition"
                  style={{
                    background: "var(--bg-page)",
                    border: unlocked
                      ? "1.5px solid var(--accent)"
                      : "1px solid var(--border-soft)",
                    opacity: unlocked ? 1 : 0.72,
                  }}
                >
                  <img
                    src={c.swatchUrl}
                    alt={name}
                    className="w-12 h-12 rounded-xl object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{name}</div>
                    <div className="text-[11px]" style={{ color: "var(--accent)" }}>
                      Lv.{bond.level} · {t.bonds[bond.rankIdx]}
                    </div>
                    <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                      {strokes} {locale === "zh" ? "次抚摸" : "strokes"}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Secret Discoveries */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wide mb-2.5 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
            {t.discoveries} ({stats.unlockedEggs.length}/{ALL_EGG_IDS.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {ALL_EGG_IDS.map((egg) => {
              const found = stats.unlockedEggs.includes(egg);
              return (
                <span
                  key={egg}
                  className="px-3 py-1.5 rounded-full text-xs font-medium"
                  style={
                    found
                      ? { background: "var(--accent-soft)", color: "var(--accent)" }
                      : {
                          background: "var(--bg-page)",
                          color: "var(--text-muted)",
                          opacity: 0.6,
                        }
                  }
                >
                  {found ? "✦ " : "？ "}
                  {found ? t.eggs[egg] : locale === "zh" ? "未发现彩蛋" : "Undiscovered"}
                </span>
              );
            })}
          </div>
        </div>

        <div className="pt-2 border-t flex justify-end" style={{ borderColor: "var(--border-soft)" }}>
          <button
            type="button"
            onClick={onReset}
            className="text-xs px-3 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer hover:opacity-80"
            style={{ color: "var(--text-muted)", border: "1px solid var(--border-soft)" }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t.resetProgress}
          </button>
        </div>
      </div>
    </div>
  );
}
