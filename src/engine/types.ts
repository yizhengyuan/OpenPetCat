export type ToolId = "hand" | "feather" | "laser" | "pat";

export type HandStyleId = "slim" | "woman";

export type CoatType = "short" | "long";

export type AccessoryId =
  | "none"
  | "mikan"
  | "crown"
  | "sunglasses"
  | "sakura"
  | "bell"
  | "hachimaki"
  | "bow";

export type CatZone = "head" | "ears" | "back" | "rump" | "tail" | "none";

export type MoodId = "calm" | "happy" | "purring" | "playful" | "annoyed" | "sleepy";

export interface CatPersonality {
  playfulness: number;
  appetite: number;
  patLove: number;
  sass: number;
  wanderFreq: number;
}

export interface CatRigAnchors {
  /** Canonical canvas size the cat pack is normalized to */
  canvasWidth: number;
  canvasHeight: number;
  /** Normalized [0..1] head center */
  headU: number;
  headV: number;
  /** Left & right ear centers in [0..1] */
  earTopU: number;
  earTopV: number;
  earBottomU: number;
  earBottomV: number;
  /** Neck anchor for collars/bells/bows */
  neckU: number;
  neckV: number;
  /** Rump / butt-pat zone center */
  rumpU: number;
  rumpV: number;
  /** Tail root attachment on body in [0..1] */
  tailRootU: number;
  tailRootV: number;
  /** Tail sprite bounding rect in canonical cat canvas [0..1] */
  tailBox: { u: number; v: number; w: number; h: number };
  /** 9 rest centerline points of tail sprite in normalized tail-sprite coords [0..1] */
  tailRestNodes: Array<{ u: number; v: number }>;
  /** Average half-thickness of tail in normalized tail-sprite height */
  tailHalfWidth: number;
}

export interface CatPack {
  id: string;
  nameZh: string;
  nameEn: string;
  subtitleZh: string;
  subtitleEn: string;
  coat: CoatType;
  accent: string;
  bodyUrl: string;
  tailUrl: string;
  swatchUrl: string;
  personality: CatPersonality;
  rig: CatRigAnchors;
}

export interface RoomPreset {
  id: string;
  nameZh: string;
  nameEn: string;
  url: string;
  thumbTint: string;
}

export interface AppearanceSettings {
  sizeScale: number; // 0.72 ~ 1.16
  widthScale: number; // 0.84 ~ 1.38 (chonky slider!)
  handStyle: HandStyleId;
  handTone: number; // 0 (light) ~ 100 (deep)
  accessory: AccessoryId;
  moonlit: boolean;
}

export interface EngineSnapshot {
  happiness: number;
  mood: MoodId;
  combo: number;
  activeZone: CatZone;
  isStretching: boolean;
  isSleeping: boolean;
}

export interface EngineCallbacks {
  onStroke?: (info: {
    catId: string;
    zone: CatZone;
    intensity: number;
    isAgainstGrain: boolean;
  }) => void;
  onButtPat?: (info: { catId: string; combo: number; burst: number }) => void;
  onPounce?: (info: { catId: string; tool: "laser" | "feather" }) => void;
  onTreatEaten?: (info: { catId: string }) => void;
  onStretch?: (info: { catId: string }) => void;
  onTailProtest?: (info: { catId: string }) => void;
  onEarTickle?: (info: { catId: string }) => void;
  onEasterEgg?: (eggId: string) => void;
  onSnapshot?: (snapshot: EngineSnapshot) => void;
}
