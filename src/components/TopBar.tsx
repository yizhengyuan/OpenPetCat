import { BookOpen, Camera, Globe, Image as ImageIcon, Moon, Sparkles, Sun } from "lucide-react";
import { MESSAGES, type Locale } from "../data/i18n";

interface TopBarProps {
  locale: Locale;
  moonlit: boolean;
  unlockedCount: number;
  totalCats: number;
  onToggleLocale: () => void;
  onToggleMoonlit: () => void;
  onOpenJournal: () => void;
  onOpenRooms: () => void;
  onOpenPostcard: () => void;
}

export function TopBar({
  locale,
  moonlit,
  unlockedCount,
  totalCats,
  onToggleLocale,
  onToggleMoonlit,
  onOpenJournal,
  onOpenRooms,
  onOpenPostcard,
}: TopBarProps) {
  const t = MESSAGES[locale];

  return (
    <header className="w-full max-w-[1260px] mx-auto px-4 pt-3 pb-2 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center shadow-sm shrink-0"
          style={{ background: "var(--accent)" }}
        >
          <img src="./favicon.svg" alt="" className="w-7 h-7" />
        </div>
        <div className="leading-tight">
          <div className="flex items-center gap-2">
            <h1 className="text-[17px] font-bold tracking-tight">{t.brand}</h1>
            <a
              href="https://github.com/yizhengyuan/OpenPetCat"
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full hover:opacity-85 transition"
              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
            >
              <Sparkles className="w-3 h-3" />
              {t.openSource} · GitHub
            </a>
          </div>
          <p className="text-xs hidden sm:block" style={{ color: "var(--text-muted)" }}>
            {t.tagline}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onOpenJournal}
          title={t.journal}
          aria-label={t.journal}
          className="glass-pill h-9 px-3 rounded-full flex items-center gap-1.5 text-xs font-semibold cursor-pointer hover:opacity-90 transition"
        >
          <BookOpen className="w-4 h-4" style={{ color: "var(--accent)" }} />
          <span>
            {unlockedCount}/{totalCats}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleMoonlit}
          title={moonlit ? t.daylight : t.moonlight}
          aria-label={moonlit ? t.daylight : t.moonlight}
          className="glass-pill w-9 h-9 rounded-full flex items-center justify-center cursor-pointer hover:opacity-90 transition"
        >
          {moonlit ? (
            <Sun className="w-4 h-4 text-amber-300" />
          ) : (
            <Moon className="w-4 h-4" style={{ color: "var(--text-main)" }} />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenRooms}
          title={t.changeRoom}
          aria-label={t.changeRoom}
          className="glass-pill w-9 h-9 rounded-full flex items-center justify-center cursor-pointer hover:opacity-90 transition"
        >
          <ImageIcon className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenPostcard}
          title={t.postcard}
          aria-label={t.postcard}
          className="glass-pill w-9 h-9 rounded-full flex items-center justify-center cursor-pointer hover:opacity-90 transition"
        >
          <Camera className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onToggleLocale}
          title="Switch Language"
          className="glass-pill h-9 px-2.5 rounded-full flex items-center gap-1 text-xs font-medium cursor-pointer hover:opacity-90 transition"
        >
          <Globe className="w-3.5 h-3.5" />
          <span>{locale === "zh" ? "中文" : "EN"}</span>
        </button>
      </div>
    </header>
  );
}
