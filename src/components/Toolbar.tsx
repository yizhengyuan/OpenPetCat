import { useState, useRef, useEffect } from "react";
import {
  Cat,
  Crosshair,
  Feather,
  Fish,
  Hand,
  Maximize2,
  Minimize2,
  PawPrint,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  StretchHorizontal,
} from "lucide-react";
import type { AccessoryId, AppearanceSettings, CatPack, ToolId } from "../engine/types";
import { MESSAGES, type Locale } from "../data/i18n";

interface ToolbarProps {
  locale: Locale;
  tool: ToolId;
  treats: number;
  isFullscreen: boolean;
  appearance: AppearanceSettings;
  cats: CatPack[];
  selectedCatId: string;
  unlockedCats: string[];
  onSelectTool: (tool: ToolId) => void;
  onFeedTreat: () => void;
  onBigStretch: () => void;
  onUpdateAppearance: (patch: Partial<AppearanceSettings>) => void;
  onResetAppearance: () => void;
  onToggleFullscreen: () => void;
  onSelectCat: (id: string) => void;
}

const ACCESSORIES: Array<{ id: AccessoryId; emoji: string }> = [
  { id: "none", emoji: "✕" },
  { id: "mikan", emoji: "🍊" },
  { id: "crown", emoji: "👑" },
  { id: "sunglasses", emoji: "🕶️" },
  { id: "bell", emoji: "🔔" },
  { id: "bow", emoji: "🎀" },
  { id: "hachimaki", emoji: "🎌" },
  { id: "sakura", emoji: "🌸" },
];

export function Toolbar({
  locale,
  tool,
  treats,
  isFullscreen,
  appearance,
  cats,
  selectedCatId,
  unlockedCats,
  onSelectTool,
  onFeedTreat,
  onBigStretch,
  onUpdateAppearance,
  onResetAppearance,
  onToggleFullscreen,
  onSelectCat,
}: ToolbarProps) {
  const t = MESSAGES[locale];
  const [openMenu, setOpenMenu] = useState<"none" | "accessories" | "appearance">("none");
  const [appearTab, setAppearTab] = useState<"cat" | "hand">("cat");
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (openMenu === "none") return;
    const onOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setOpenMenu("none");
      }
    };
    window.addEventListener("pointerdown", onOutside);
    return () => window.removeEventListener("pointerdown", onOutside);
  }, [openMenu]);

  const tools: Array<{ id: ToolId; label: string; icon: typeof Hand }> = [
    { id: "hand", label: t.toolHand, icon: Hand },
    { id: "feather", label: t.toolFeather, icon: Feather },
    { id: "laser", label: t.toolLaser, icon: Crosshair },
    { id: "pat", label: t.toolPat, icon: PawPrint },
  ];

  return (
    <div
      ref={popoverRef}
      className="relative w-full max-w-[1260px] mx-auto px-4 pt-2.5 pb-4 flex flex-col lg:flex-row lg:items-end justify-between gap-3"
    >
      {/* Left: Petting tools & actions */}
      <div className="flex flex-col gap-1.5">
        <div
          className="flex items-center gap-1.5 text-xs font-semibold px-1"
          style={{ color: "var(--text-muted)" }}
        >
          <PawPrint className="w-3.5 h-3.5" />
          <span>{t.toolsHeading}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 4 primary interactive tools */}
          <div
            className="inline-flex items-center p-1 rounded-2xl gap-1"
            style={{ background: "var(--bg-card)", border: "1px solid var(--border-soft)" }}
            role="group"
            aria-label={t.toolsHeading}
          >
            {tools.map(({ id, label, icon: Icon }) => {
              const active = tool === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTool(id)}
                  title={label}
                  aria-label={label}
                  aria-pressed={active}
                  className="h-9 px-2.5 sm:px-3 rounded-xl flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-all"
                  style={
                    active
                      ? {
                          background: "var(--accent)",
                          color: "#fff",
                          boxShadow: "0 4px 12px rgba(166, 74, 50, 0.25)",
                        }
                      : { color: "var(--text-main)" }
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span className="hidden md:inline">{label.split("（")[0].split(" (")[0]}</span>
                </button>
              );
            })}
          </div>

          {/* Feed Fish Treat */}
          <button
            type="button"
            onClick={onFeedTreat}
            title={t.feedTreat}
            aria-label={t.feedTreat}
            className="h-11 px-3.5 rounded-2xl flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition hover:opacity-90 active:scale-95"
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-soft)",
              color: treats > 0 ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            <Fish className="w-4 h-4" />
            <span>{treats}</span>
          </button>

          {/* Accessories button + popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === "accessories" ? "none" : "accessories"))}
              title={t.accessories}
              aria-label={t.accessories}
              className="h-11 px-3 rounded-2xl flex items-center gap-1.5 text-xs font-medium cursor-pointer transition hover:opacity-90"
              style={{
                background:
                  openMenu === "accessories" || appearance.accessory !== "none"
                    ? "var(--accent-soft)"
                    : "var(--bg-card)",
                border: "1px solid var(--border-soft)",
                color:
                  appearance.accessory !== "none" ? "var(--accent)" : "var(--text-main)",
              }}
            >
              <Sparkles className="w-4 h-4" />
              <span className="hidden sm:inline">{t.accessories}</span>
            </button>

            {openMenu === "accessories" && (
              <div
                className="absolute bottom-14 left-0 z-30 w-64 p-3 rounded-2xl shadow-xl"
                style={{
                  background: "var(--bg-card)",
                  border: "1px solid var(--border-soft)",
                }}
              >
                <div className="text-xs font-bold mb-2 px-1">{t.accessories}</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {ACCESSORIES.map((acc) => {
                    const active = appearance.accessory === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          onUpdateAppearance({ accessory: acc.id });
                          setOpenMenu("none");
                        }}
                        title={t.accessoriesList[acc.id]}
                        className="flex flex-col items-center justify-center py-2 px-1 rounded-xl text-center cursor-pointer transition"
                        style={{
                          background: active ? "var(--accent-soft)" : "transparent",
                          border: active
                            ? "1.5px solid var(--accent)"
                            : "1px solid var(--border-soft)",
                        }}
                      >
                        <span className="text-lg leading-none">{acc.emoji}</span>
                        <span
                          className="text-[10px] mt-1 leading-tight truncate w-full"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {t.accessoriesList[acc.id]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Big Stretch */}
          <button
            type="button"
            onClick={onBigStretch}
            title={t.bigStretch}
            aria-label={t.bigStretch}
            className="h-11 w-11 rounded-2xl flex items-center justify-center cursor-pointer transition hover:opacity-90 active:scale-95"
            style={{ background: "var(--bg-card)", border: "1px solid var(--border-soft)" }}
          >
            <StretchHorizontal className="w-4 h-4" />
          </button>

          {/* Appearance settings button + popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === "appearance" ? "none" : "appearance"))}
              title={t.appearance}
              aria-label={t.appearance}
              className="h-11 w-11 rounded-2xl flex items-center justify-center cursor-pointer transition hover:opacity-90"
              style={{
                background:
                  openMenu === "appearance" ? "var(--accent-soft)" : "var(--bg-card)",
                border: "1px solid var(--border-soft)",
              }}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            {openMenu === "appearance" && (
              <div
                className="absolute bottom-14 right-0 sm:left-0 z-30 w-68 p-3.5 rounded-2xl shadow-xl space-y-3"
                style={{
                  background: "var(--bg-card)",
                  border: "1px solid var(--border-soft)",
                }}
              >
                <div className="flex items-center gap-1 p-1 rounded-xl" style={{ background: "var(--bg-page)" }}>
                  <button
                    type="button"
                    onClick={() => setAppearTab("cat")}
                    className="flex-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition"
                    style={
                      appearTab === "cat"
                        ? { background: "var(--bg-card)", color: "var(--accent)" }
                        : { color: "var(--text-muted)" }
                    }
                  >
                    {t.catTab}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAppearTab("hand")}
                    className="flex-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition"
                    style={
                      appearTab === "hand"
                        ? { background: "var(--bg-card)", color: "var(--accent)" }
                        : { color: "var(--text-muted)" }
                    }
                  >
                    {t.handTab}
                  </button>
                </div>

                {appearTab === "cat" ? (
                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span>{t.catSize}</span>
                        <span style={{ color: "var(--text-muted)" }}>
                          {Math.round(appearance.sizeScale * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.72}
                        max={1.15}
                        step={0.01}
                        value={appearance.sizeScale}
                        onChange={(e) =>
                          onUpdateAppearance({ sizeScale: Number(e.target.value) })
                        }
                        className="cat-slider w-full"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span>{t.catChonk}</span>
                        <span style={{ color: "var(--text-muted)" }}>
                          {Math.round(appearance.widthScale * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.84}
                        max={1.36}
                        step={0.01}
                        value={appearance.widthScale}
                        onChange={(e) =>
                          onUpdateAppearance({ widthScale: Number(e.target.value) })
                        }
                        className="cat-slider w-full"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <div className="text-xs mb-1.5">{t.handStyle}</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: "slim", label: t.handStyleSlim },
                            { id: "woman", label: t.handStyleWoman },
                          ] as const
                        ).map((opt) => {
                          const active = appearance.handStyle === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => onUpdateAppearance({ handStyle: opt.id })}
                              className="py-2 px-2.5 rounded-xl text-xs font-semibold cursor-pointer transition"
                              style={{
                                background: active ? "var(--accent-soft)" : "var(--bg-page)",
                                color: active ? "var(--accent)" : "var(--text-main)",
                                border: active
                                  ? "1.5px solid var(--accent)"
                                  : "1px solid var(--border-soft)",
                              }}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between text-xs">
                        <span>{t.handTone}</span>
                        <span style={{ color: "var(--text-muted)" }}>{appearance.handTone}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={appearance.handTone}
                        onChange={(e) =>
                          onUpdateAppearance({ handTone: Number(e.target.value) })
                        }
                        className="cat-slider w-full"
                      />
                      <div className="flex justify-between text-[11px]" style={{ color: "var(--text-muted)" }}>
                        <span>{t.handLight}</span>
                        <span>{t.handMedium}</span>
                        <span>{t.handDeep}</span>
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onResetAppearance}
                  className="w-full py-1.5 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-85 transition"
                  style={{ border: "1px solid var(--border-soft)", color: "var(--text-muted)" }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t.resetAppearance}
                </button>
              </div>
            )}
          </div>

          {/* Quick 1-click Hand Gender Toggle (Men's / Women's) */}
          <div
            className="inline-flex items-center p-1 rounded-2xl gap-0.5"
            style={{ background: "var(--bg-card)", border: "1px solid var(--border-soft)" }}
            role="group"
            aria-label={t.handStyle}
          >
            {(
              [
                { id: "slim", label: t.handStyleSlim },
                { id: "woman", label: t.handStyleWoman },
              ] as const
            ).map((opt) => {
              const active = appearance.handStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateAppearance({ handStyle: opt.id })}
                  aria-pressed={active}
                  className="h-9 px-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-all"
                  style={
                    active
                      ? { background: "var(--accent-soft)", color: "var(--accent)" }
                      : { color: "var(--text-muted)" }
                  }
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Fullscreen */}
          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? t.exitFullscreen : t.fullscreen}
            aria-label={isFullscreen ? t.exitFullscreen : t.fullscreen}
            className="h-11 w-11 rounded-2xl flex items-center justify-center cursor-pointer transition hover:opacity-90"
            style={{ background: "var(--bg-card)", border: "1px solid var(--border-soft)" }}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Right: Choose a Cat swatches */}
      <div className="flex flex-col gap-1.5">
        <div
          className="flex items-center gap-1.5 text-xs font-semibold px-1"
          style={{ color: "var(--text-muted)" }}
        >
          <Cat className="w-3.5 h-3.5" />
          <span>{t.catsHeading}</span>
        </div>

        <div className="flex items-center gap-2">
          {cats.map((c) => {
            const active = c.id === selectedCatId;
            const unlocked = unlockedCats.includes(c.id);
            const name = locale === "zh" ? c.nameZh : c.nameEn;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectCat(c.id)}
                title={name}
                aria-label={name}
                aria-pressed={active}
                className="relative group flex items-center gap-2 pr-3 pl-1.5 py-1.5 rounded-2xl cursor-pointer transition-all"
                style={{
                  background: active ? "var(--accent-soft)" : "var(--bg-card)",
                  border: active
                    ? "2px solid var(--accent)"
                    : "1px solid var(--border-soft)",
                }}
              >
                <div className="relative w-9 h-9 rounded-xl overflow-hidden shrink-0">
                  <img
                    src={c.swatchUrl}
                    alt={name}
                    className="w-full h-full object-cover"
                  />
                  {unlocked && (
                    <span
                      className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center text-[9px] text-white"
                      style={{ background: "var(--accent)" }}
                    >
                      ✓
                    </span>
                  )}
                </div>
                <div className="text-left leading-tight">
                  <div className="text-xs font-bold">{name}</div>
                  <div
                    className="text-[10px] hidden sm:block"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {c.coat === "long"
                      ? locale === "zh"
                        ? "长毛"
                        : "Long coat"
                      : locale === "zh"
                        ? "短毛"
                        : "Short coat"}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
