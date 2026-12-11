import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { MESSAGES, type Locale } from "../data/i18n";

interface PostcardModalProps {
  open: boolean;
  locale: Locale;
  catName: string;
  bondText: string;
  stageCanvas: HTMLCanvasElement | null;
  onClose: () => void;
}

export function PostcardModal({
  open,
  locale,
  catName,
  bondText,
  stageCanvas,
  onClose,
}: PostcardModalProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const t = MESSAGES[locale];

  useEffect(() => {
    if (!open || !stageCanvas) return;
    const pad = 42;
    const footerH = 104;
    const w = 1200;
    const photoW = w - pad * 2;
    const photoH = Math.round((photoW * stageCanvas.height) / Math.max(1, stageCanvas.width));
    const h = pad + photoH + footerH;

    const card = document.createElement("canvas");
    card.width = w;
    card.height = h;
    const ctx = card.getContext("2d")!;

    // Warm parchment postcard frame
    ctx.fillStyle = "#fbf6ef";
    ctx.fillRect(0, 0, w, h);

    // Rounded photo window
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, photoW, photoH, 22);
    ctx.clip();
    ctx.drawImage(stageCanvas, pad, pad, photoW, photoH);
    ctx.restore();

    // Subtle border
    ctx.strokeStyle = "rgba(124, 88, 60, 0.18)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pad, pad, photoW, photoH, 22);
    ctx.stroke();

    // Footer typography
    const textY = pad + photoH + 54;
    ctx.fillStyle = "#2f231b";
    ctx.font = "700 28px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
    ctx.fillText(`${catName}  ·  ${bondText}`, pad + 6, textY);

    ctx.fillStyle = "#8a7260";
    ctx.font = "500 19px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
    const dateStr = new Date().toLocaleDateString(locale === "zh" ? "zh-CN" : "en-US");
    ctx.fillText(`${t.postcardCaption} · ${dateStr}`, pad + 6, textY + 32);

    ctx.textAlign = "right";
    ctx.fillStyle = "#a64a32";
    ctx.font = "700 20px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("OpenPetCat", w - pad - 6, textY + 14);

    setDataUrl(card.toDataURL("image/png"));
  }, [open, stageCanvas, catName, bondText, locale, t.postcardCaption]);

  if (!open) return null;

  const handleDownload = () => {
    if (!dataUrl) return;
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `openpetcat-${Date.now()}.png`;
    a.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-3xl p-5 shadow-2xl space-y-4"
        style={{ background: "var(--bg-card)", border: "1px solid var(--border-soft)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">{t.postcardTitle}</h2>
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

        {dataUrl && (
          <img
            src={dataUrl}
            alt="Postcard preview"
            className="w-full rounded-2xl shadow-md border"
            style={{ borderColor: "var(--border-soft)" }}
          />
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium cursor-pointer"
            style={{ border: "1px solid var(--border-soft)" }}
          >
            {t.close}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer hover:opacity-90"
            style={{ background: "var(--accent)" }}
          >
            <Download className="w-4 h-4" />
            {t.postcardDownload}
          </button>
        </div>
      </div>
    </div>
  );
}
