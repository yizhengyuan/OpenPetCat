import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Fish, Heart, PawPrint, Sparkles, X } from "lucide-react";
import { CatStageEngine } from "./engine/CatStageEngine";
import type { AppearanceSettings, EngineSnapshot, ToolId } from "./engine/types";
import { CAT_PACKS, getCatById } from "./data/cats";
import { MESSAGES } from "./data/i18n";
import { computeBond, nextQuestAfter, type EggId, type QuestId } from "./data/quests";
import { ROOM_PRESETS } from "./data/rooms";
import {
  createEmptyStats,
  DEFAULT_APPEARANCE,
  HAND_STYLE_URLS,
  loadPrefs,
  loadStats,
  savePrefs,
  saveStats,
  type JournalStats,
  type SavedPrefs,
} from "./store/persistence";
import { TopBar } from "./components/TopBar";
import { Toolbar } from "./components/Toolbar";
import { JournalModal } from "./components/JournalModal";
import { RoomPickerModal } from "./components/RoomPickerModal";
import { PostcardModal } from "./components/PostcardModal";

// 761-byte blurred sunlit cushion placeholder for instant 0ms visual feedback
const STAGE_LQIP =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA4KCw0LCQ4NDA0QDw4RFiQXFhQUFiwgIRokNC43NjMuMjI6QVNGOj1OPjIySGJJTlZYXV5dOEVmbWVabFNbXVn/2wBDAQ8QEBYTFioXFypZOzI7WVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVn/wAARCAAXACgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDXEltqF88u0kKOhq4BEo27RtrmdAumzI0n8XWt3zFxkHKmuffU2emgtza2zIfkANY89pEn3o+K1Adzg9UFLJGs0YDd+lGgXZzU8EOPuCirF9A0WeMiiqshFHR5MB61I7sodpzt70UVMdhy3NBZxtDD7uOlJ53l4I+7jpRRQAkxSWLkZBooopiP/9k=";

export function App() {
  const [prefs, setPrefs] = useState<SavedPrefs>(() => loadPrefs());
  const [stats, setStats] = useState<JournalStats>(() => loadStats());
  const [tool, setTool] = useState<ToolId>("hand");
  const [showGuide, setShowGuide] = useState(true);
  const [showWish, setShowWish] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [journalOpen, setJournalOpen] = useState(false);
  const [roomsOpen, setRoomsOpen] = useState(false);
  const [postcardOpen, setPostcardOpen] = useState(false);
  const [postcardCanvas, setPostcardCanvas] = useState<HTMLCanvasElement | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<EngineSnapshot>({
    happiness: 18,
    mood: "calm",
    combo: 0,
    activeZone: "none",
    isStretching: false,
    isSleeping: false,
  });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageShellRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<CatStageEngine | null>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const toastTimerRef = useRef<number | null>(null);

  const t = MESSAGES[prefs.locale];
  const currentCat = useMemo(() => getCatById(prefs.catId), [prefs.catId]);
  const bond = useMemo(
    () => computeBond(stats.perCatXp[currentCat.id] ?? 0),
    [stats.perCatXp, currentCat.id]
  );

  const showToast = useCallback((msg: string) => {
    setToastText(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastText(null), 2600);
  }, []);

  // Sync theme attribute on <html>
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.appearance.moonlit ? "moon" : "day";
  }, [prefs.appearance.moonlit]);

  // Persist prefs & stats
  useEffect(() => savePrefs(prefs), [prefs]);
  useEffect(() => saveStats(stats), [stats]);

  const advanceQuest = useCallback(
    (questId: QuestId, delta: number, draft: JournalStats): JournalStats => {
      if (draft.activeQuest.id !== questId) return draft;
      const nextProgress = draft.activeQuest.progress + delta;
      if (nextProgress >= draft.activeQuest.target) {
        const reward = draft.activeQuest.reward;
        const loc = prefsRef.current.locale;
        showToast(
          loc === "zh"
            ? `✨ 心愿达成！获得 +${reward} 条小鱼干`
            : `✨ Wish granted! +${reward} fish treats`
        );
        return {
          ...draft,
          treats: draft.treats + reward,
          questsCompleted: draft.questsCompleted + 1,
          activeQuest: nextQuestAfter(questId),
        };
      }
      return {
        ...draft,
        activeQuest: { ...draft.activeQuest, progress: nextProgress },
      };
    },
    [showToast]
  );

  const unlockEgg = useCallback(
    (eggId: string) => {
      const id = eggId as EggId;
      setStats((prev) => {
        if (prev.unlockedEggs.includes(id)) return prev;
        const loc = prefsRef.current.locale;
        const label = MESSAGES[loc].eggs[id] ?? eggId;
        showToast(loc === "zh" ? `🎉 发现彩蛋：${label}` : `🎉 Discovered: ${label}`);
        return { ...prev, unlockedEggs: [...prev.unlockedEggs, id] };
      });
    },
    [showToast]
  );

  // Mount CatStageEngine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new CatStageEngine(
      canvas,
      {
        onStroke: ({ catId, zone }) => {
          setStats((prev) => {
            const unlocked = prev.unlockedCats.includes(catId)
              ? prev.unlockedCats
              : [...prev.unlockedCats, catId];
            let next: JournalStats = {
              ...prev,
              totalStrokes: prev.totalStrokes + 1,
              unlockedCats: unlocked,
              perCatStrokes: {
                ...prev.perCatStrokes,
                [catId]: (prev.perCatStrokes[catId] ?? 0) + 1,
              },
              perCatXp: {
                ...prev.perCatXp,
                [catId]: (prev.perCatXp[catId] ?? 0) + (zone === "head" || zone === "ears" ? 4 : 3),
              },
            };
            if (zone === "head") next = advanceQuest("pet-head", 1, next);
            if (prefsRef.current.appearance.moonlit) next = advanceQuest("moonlight-chill", 1, next);
            if (prefsRef.current.appearance.widthScale >= 1.15) {
              next = advanceQuest("chubby-pet", 1, next);
            }
            if (next.activeQuest.id === "breed-tour") {
              next = {
                ...next,
                activeQuest: { ...next.activeQuest, progress: unlocked.length },
              };
              if (unlocked.length >= next.activeQuest.target) {
                next = advanceQuest("breed-tour", 1, next);
              }
            }
            return next;
          });
        },
        onButtPat: ({ catId, combo }) => {
          setStats((prev) => {
            const unlocked = prev.unlockedCats.includes(catId)
              ? prev.unlockedCats
              : [...prev.unlockedCats, catId];
            let next: JournalStats = {
              ...prev,
              buttPats: prev.buttPats + 1,
              totalStrokes: prev.totalStrokes + 1,
              bestCombo: Math.max(prev.bestCombo, combo),
              unlockedCats: unlocked,
              perCatStrokes: {
                ...prev.perCatStrokes,
                [catId]: (prev.perCatStrokes[catId] ?? 0) + 1,
              },
              perCatXp: {
                ...prev.perCatXp,
                [catId]: (prev.perCatXp[catId] ?? 0) + 3,
              },
            };
            next = advanceQuest("butt-pat", 1, next);
            return next;
          });
        },
        onPounce: ({ catId }) => {
          setStats((prev) => {
            let next: JournalStats = {
              ...prev,
              pounces: prev.pounces + 1,
              perCatXp: {
                ...prev.perCatXp,
                [catId]: (prev.perCatXp[catId] ?? 0) + 6,
              },
            };
            next = advanceQuest("laser-pounce", 1, next);
            return next;
          });
        },
        onEarTickle: () => {
          setStats((prev) => advanceQuest("ear-tickle", 1, prev));
        },
        onTreatEaten: ({ catId }) => {
          setStats((prev) => {
            let next: JournalStats = {
              ...prev,
              treatsFed: prev.treatsFed + 1,
              perCatXp: {
                ...prev.perCatXp,
                [catId]: (prev.perCatXp[catId] ?? 0) + 12,
              },
            };
            next = advanceQuest("feed-treat", 1, next);
            return next;
          });
        },
        onEasterEgg: unlockEgg,
        onSnapshot: (snap) => setSnapshot(snap),
      }
    );

    engineRef.current = engine;
    const initCat = getCatById(prefs.catId);
    const initRoomUrl =
      prefs.roomId === "custom" && prefs.customRoomDataUrl
        ? prefs.customRoomDataUrl
        : ROOM_PRESETS.find((r) => r.id === prefs.roomId)?.url ?? ROOM_PRESETS[0].url;

    const handUrls = HAND_STYLE_URLS[prefs.appearance.handStyle] ?? HAND_STYLE_URLS.slim;
    engine.setAppearance(prefs.appearance);
    void engine
      .init(initCat, initRoomUrl, handUrls.open, handUrls.grip, prefs.appearance.handStyle)
      .then(() => {
        // Quietly warm up remaining cats & alternate hand in background for 0ms instant switching
        const altStyle = prefs.appearance.handStyle === "woman" ? "slim" : "woman";
        const schedule =
          typeof window !== "undefined" && "requestIdleCallback" in window
            ? (cb: () => void) =>
                (window as unknown as { requestIdleCallback: (fn: () => void, o?: { timeout: number }) => number }).requestIdleCallback(cb, { timeout: 1500 })
            : (cb: () => void) => window.setTimeout(cb, 650);
        schedule(() => {
          engine.prefetchSecondary(CAT_PACKS, [
            { style: altStyle, ...HAND_STYLE_URLS[altStyle] },
          ]);
        });
      });

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync fullscreen state
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const handleSelectTool = (nextTool: ToolId) => {
    setTool(nextTool);
    engineRef.current?.setTool(nextTool);
  };

  const handleSelectCat = (id: string) => {
    setPrefs((p) => ({ ...p, catId: id }));
    void engineRef.current?.setCat(getCatById(id));
  };

  const handleUpdateAppearance = (patch: Partial<AppearanceSettings>) => {
    setPrefs((p) => {
      const next = { ...p.appearance, ...patch };
      engineRef.current?.setAppearance(next);
      if (patch.handStyle && patch.handStyle !== p.appearance.handStyle) {
        const urls = HAND_STYLE_URLS[patch.handStyle];
        void engineRef.current?.setHandSprites(urls.open, urls.grip, patch.handStyle);
      }
      return { ...p, appearance: next };
    });
  };

  const handleResetAppearance = () => {
    setPrefs((p) => {
      const next = { ...DEFAULT_APPEARANCE, moonlit: p.appearance.moonlit };
      engineRef.current?.setAppearance(next);
      if (p.appearance.handStyle !== next.handStyle) {
        const urls = HAND_STYLE_URLS[next.handStyle];
        void engineRef.current?.setHandSprites(urls.open, urls.grip, next.handStyle);
      }
      return { ...p, appearance: next };
    });
  };

  const handleFeedTreat = () => {
    if (stats.treats <= 0) {
      showToast(t.noTreats);
      return;
    }
    setStats((prev) => ({ ...prev, treats: Math.max(0, prev.treats - 1) }));
    engineRef.current?.feedTreat();
  };

  const handleBigStretch = () => {
    engineRef.current?.triggerBigStretch();
  };

  const handleToggleFullscreen = () => {
    const el = stageShellRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleSelectRoom = (id: string) => {
    const room = ROOM_PRESETS.find((r) => r.id === id);
    if (!room) return;
    setPrefs((p) => ({ ...p, roomId: id }));
    void engineRef.current?.setRoomUrl(room.url);
  };

  const handleUploadCustomRoom = (dataUrl: string) => {
    setPrefs((p) => ({ ...p, roomId: "custom", customRoomDataUrl: dataUrl }));
    void engineRef.current?.setRoomUrl(dataUrl);
  };

  const handleOpenPostcard = () => {
    const snap = engineRef.current?.captureStageImage() ?? null;
    setPostcardCanvas(snap);
    setPostcardOpen(true);
  };

  const catDisplayName = prefs.locale === "zh" ? currentCat.nameZh : currentCat.nameEn;
  const bondRankText = `${t.bondLevel.replace("{level}", String(bond.level))} · ${t.bonds[bond.rankIdx]}`;

  return (
    <div className="min-h-full flex flex-col justify-between">
      <TopBar
        locale={prefs.locale}
        moonlit={prefs.appearance.moonlit}
        unlockedCount={stats.unlockedCats.length}
        totalCats={CAT_PACKS.length}
        onToggleLocale={() =>
          setPrefs((p) => ({ ...p, locale: p.locale === "zh" ? "en" : "zh" }))
        }
        onToggleMoonlit={() =>
          handleUpdateAppearance({ moonlit: !prefs.appearance.moonlit })
        }
        onOpenJournal={() => setJournalOpen(true)}
        onOpenRooms={() => setRoomsOpen(true)}
        onOpenPostcard={handleOpenPostcard}
      />

      {/* Interactive Stage Container */}
      <main className="flex-1 w-full max-w-[1260px] mx-auto px-4 flex flex-col justify-center">
        <div
          ref={stageShellRef}
          className="relative w-full aspect-[16/10] max-h-[72vh] rounded-[28px] overflow-hidden"
          style={{
            boxShadow: "var(--shadow-stage)",
            border: "1px solid var(--border-soft)",
            backgroundColor: "var(--bg-card)",
            backgroundImage: `url("${STAGE_LQIP}")`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <canvas
            ref={canvasRef}
            className="stage-canvas hide-cursor w-full h-full block"
            role="application"
            aria-label={`${catDisplayName} — OpenPetCat`}
          />

          {/* Top-Left HUD: Cat identity + Bond bar + Mood */}
          <div className="pointer-events-none absolute top-3.5 left-3.5 right-3.5 flex items-start justify-between gap-2">
            <div className="flex flex-col gap-2 items-start">
              <div className="glass-pill pointer-events-auto rounded-2xl px-3.5 py-2 flex items-center gap-3 shadow-sm">
                <img
                  src={currentCat.swatchUrl}
                  alt={catDisplayName}
                  className="w-8 h-8 rounded-lg object-cover"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold leading-none">{catDisplayName}</span>
                    <span
                      className="text-[11px] font-medium px-2 py-0.5 rounded-full leading-none"
                      style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                    >
                      {t.moods[snapshot.mood]}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                      {bondRankText}
                    </span>
                    <div
                      className="w-16 h-1.5 rounded-full overflow-hidden"
                      style={{ background: "var(--border-soft)" }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(8, bond.pct)}%`,
                          background: "var(--accent)",
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* First-visit petting tips pill */}
              {showGuide && (
                <div className="glass-pill pointer-events-auto rounded-xl px-3 py-1.5 flex items-center gap-2 text-xs max-w-md shadow-xs">
                  <PawPrint className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                  <span style={{ color: "var(--text-main)" }}>{t.guideHint}</span>
                  <button
                    type="button"
                    onClick={() => setShowGuide(false)}
                    className="p-0.5 rounded-full cursor-pointer opacity-70 hover:opacity-100"
                    aria-label={t.close}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Top-Right Live Combo / Purr Meter */}
            <div className="flex flex-col items-end gap-2">
              {snapshot.combo >= 2 && (
                <div
                  className="px-3.5 py-1.5 rounded-full text-xs font-extrabold text-white shadow-md animate-bounce"
                  style={{ background: "var(--accent)" }}
                >
                  🥁 {t.combo.replace("{n}", String(snapshot.combo))}
                </div>
              )}

              {snapshot.happiness > 25 && (
                <div className="glass-pill rounded-full px-3 py-1 flex items-center gap-1.5 text-xs font-semibold">
                  <Heart
                    className="w-3.5 h-3.5 fill-current"
                    style={{ color: "#e06d63" }}
                  />
                  <span>{snapshot.happiness}%</span>
                </div>
              )}
            </div>
          </div>

          {/* Toast banner (Easter egg / Wish granted / Out of treats) */}
          {toastText && (
            <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-20">
              <div
                className="px-4 py-2 rounded-full text-xs font-bold text-white shadow-lg flex items-center gap-1.5"
                style={{ background: "var(--accent)" }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{toastText}</span>
              </div>
            </div>
          )}

          {/* Bottom-Left HUD: Rotating Cat Wish Quest */}
          {showWish && (
            <div className="absolute bottom-3.5 left-3.5 z-10">
              <div className="glass-pill rounded-2xl px-3.5 py-2 flex items-center gap-2.5 text-xs shadow-sm">
                <Heart className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                <span className="font-medium">
                  {t.quests[stats.activeQuest.id]}
                </span>
                <span className="font-bold tabular-nums" style={{ color: "var(--accent)" }}>
                  {stats.activeQuest.progress}/{stats.activeQuest.target}
                </span>
                <span
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[11px] font-semibold"
                  style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                >
                  +{stats.activeQuest.reward}
                  <Fish className="w-3 h-3" />
                </span>
                <button
                  type="button"
                  onClick={() => setShowWish(false)}
                  aria-label={t.dismissWish}
                  className="opacity-60 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      <Toolbar
        locale={prefs.locale}
        tool={tool}
        treats={stats.treats}
        isFullscreen={isFullscreen}
        appearance={prefs.appearance}
        cats={CAT_PACKS}
        selectedCatId={prefs.catId}
        unlockedCats={stats.unlockedCats}
        onSelectTool={handleSelectTool}
        onFeedTreat={handleFeedTreat}
        onBigStretch={handleBigStretch}
        onUpdateAppearance={handleUpdateAppearance}
        onResetAppearance={handleResetAppearance}
        onToggleFullscreen={handleToggleFullscreen}
        onSelectCat={handleSelectCat}
      />

      <JournalModal
        open={journalOpen}
        locale={prefs.locale}
        stats={stats}
        cats={CAT_PACKS}
        onClose={() => setJournalOpen(false)}
        onReset={() => setStats(createEmptyStats())}
        onSelectCat={handleSelectCat}
      />

      <RoomPickerModal
        open={roomsOpen}
        locale={prefs.locale}
        rooms={ROOM_PRESETS}
        activeRoomId={prefs.roomId}
        customRoomDataUrl={prefs.customRoomDataUrl}
        onSelectRoom={handleSelectRoom}
        onUploadCustomRoom={handleUploadCustomRoom}
        onClose={() => setRoomsOpen(false)}
      />

      <PostcardModal
        open={postcardOpen}
        locale={prefs.locale}
        catName={catDisplayName}
        bondText={bondRankText}
        stageCanvas={postcardCanvas}
        onClose={() => setPostcardOpen(false)}
      />
    </div>
  );
}
