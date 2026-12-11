import { useRef } from "react";
import { Check, Upload, X } from "lucide-react";
import type { RoomPreset } from "../engine/types";
import { MESSAGES, type Locale } from "../data/i18n";

interface RoomPickerModalProps {
  open: boolean;
  locale: Locale;
  rooms: RoomPreset[];
  activeRoomId: string;
  customRoomDataUrl: string | null;
  onSelectRoom: (id: string) => void;
  onUploadCustomRoom: (dataUrl: string) => void;
  onClose: () => void;
}

export function RoomPickerModal({
  open,
  locale,
  rooms,
  activeRoomId,
  customRoomDataUrl,
  onSelectRoom,
  onUploadCustomRoom,
  onClose,
}: RoomPickerModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  if (!open) return null;
  const t = MESSAGES[locale];

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onUploadCustomRoom(reader.result);
        onClose();
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl p-6 shadow-2xl space-y-4"
        style={{ background: "var(--bg-card)", border: "1px solid var(--border-soft)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{t.roomModalTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
            style={{ background: "var(--bg-page)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {rooms.map((r) => {
            const active = activeRoomId === r.id;
            const name = locale === "zh" ? r.nameZh : r.nameEn;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  onSelectRoom(r.id);
                  onClose();
                }}
                className="relative group rounded-2xl overflow-hidden text-left cursor-pointer transition"
                style={{
                  border: active
                    ? "2.5px solid var(--accent)"
                    : "1px solid var(--border-soft)",
                }}
              >
                <div className="aspect-video w-full overflow-hidden" style={{ background: r.thumbTint }}>
                  <img
                    src={r.url}
                    alt={name}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                </div>
                <div className="px-3 py-2 text-xs font-semibold flex items-center justify-between">
                  <span>{name}</span>
                  {active && <Check className="w-4 h-4" style={{ color: "var(--accent)" }} />}
                </div>
              </button>
            );
          })}
        </div>

        <div
          className="rounded-2xl p-3.5 flex items-center justify-between gap-3"
          style={{ background: "var(--bg-page)", border: "1px dashed var(--border-soft)" }}
        >
          <div className="flex items-center gap-3 min-w-0">
            {customRoomDataUrl && (
              <img
                src={customRoomDataUrl}
                alt="Custom"
                className="w-12 h-9 rounded-lg object-cover shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="text-xs font-bold">{t.roomUploadBtn}</div>
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {t.roomUploadHint}
              </div>
            </div>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 text-white cursor-pointer shrink-0 hover:opacity-90"
            style={{ background: "var(--accent)" }}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{locale === "zh" ? "选择图片" : "Upload"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
