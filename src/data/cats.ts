import type { CatPack } from "../engine/types";
import { CAT_RIGS } from "./catRigs.generated";

/**
 * Built-in CatPack registry.
 * Community contributors can add a new breed by placing body.webp, tail.webp, swatch.webp
 * in `public/assets/cats/<id>/` and adding an entry below (see CONTRIBUTING.md).
 */
export const CAT_PACKS: CatPack[] = [
  {
    id: "kuro",
    nameZh: "煤球黑猫",
    nameEn: "Black Cat",
    subtitleZh: "丝滑短毛 · 酷酷但粘人",
    subtitleEn: "Silky short coat · Cool yet affectionate",
    coat: "short",
    accent: "#4e4947",
    bodyUrl: "./assets/cats/kuro/body.avif",
    tailUrl: "./assets/cats/kuro/tail.avif",
    swatchUrl: "./assets/cats/kuro/swatch.avif",
    personality: {
      playfulness: 1.2,
      appetite: 1.0,
      patLove: 1.05,
      sass: 1.15,
      wanderFreq: 1.1,
    },
    rig: CAT_RIGS.kuro,
  },
  {
    id: "ginger",
    nameZh: "大橘猫",
    nameEn: "Orange Tabby",
    subtitleZh: "干饭冠军 · 最爱拍屁屁",
    subtitleEn: "Treat lover · Bongo butt-pat champion",
    coat: "short",
    accent: "#d97a2b",
    bodyUrl: "./assets/cats/ginger/body.avif",
    tailUrl: "./assets/cats/ginger/tail.avif",
    swatchUrl: "./assets/cats/ginger/swatch.avif",
    personality: {
      playfulness: 1.0,
      appetite: 1.5,
      patLove: 1.45,
      sass: 0.65,
      wanderFreq: 0.85,
    },
    rig: CAT_RIGS.ginger,
  },
  {
    id: "ragdoll",
    nameZh: "仙女布偶",
    nameEn: "Seal-Point Ragdoll",
    subtitleZh: "蓬松长毛 · 软绵好脾气",
    subtitleEn: "Plush long coat · Gentle cloud companion",
    coat: "long",
    accent: "#9b8573",
    bodyUrl: "./assets/cats/ragdoll/body.avif",
    tailUrl: "./assets/cats/ragdoll/tail.avif",
    swatchUrl: "./assets/cats/ragdoll/swatch.avif",
    personality: {
      playfulness: 0.9,
      appetite: 1.1,
      patLove: 1.3,
      sass: 0.55,
      wanderFreq: 0.75,
    },
    rig: CAT_RIGS.ragdoll,
  },
];

export function getCatById(id: string): CatPack {
  return CAT_PACKS.find((c) => c.id === id) ?? CAT_PACKS[0];
}
