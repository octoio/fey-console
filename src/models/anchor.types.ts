import { Color, EntityReference, EntityType, Metadata, Transform } from "./common.types";
import { RarityWeights } from "./drop.types";
import { CharacterTeam } from "./effect.types";
import { AnchorBinding } from "./generator.types";
import { QualityType } from "./quality.types";

// Anchor entity (anchor.atd): gameplay markers owned by a stage.
// Transforms are relative to the stage's StageOrigin.
export enum AnchorType {
  Zone = "Zone",
  SpawnPoint = "SpawnPoint",
  Portal = "Portal",
  QuestBoard = "QuestBoard",
  LampPost = "LampPost",
  HealingShrine = "HealingShrine",
  SacrificeShrine = "SacrificeShrine",
  Lever = "Lever",
  Merchant = "Merchant",
  Chest = "Chest",
}

export interface AnchorBase {
  type: AnchorType;
  metadata: Metadata;
  transform: Transform;
}

// Every kind but the quest board and the merchant (village only) can stand on a generated stage
export interface AnchorBound extends AnchorBase {
  binding?: AnchorBinding; // on a generated stage: which generated slot this anchor is
}

export const completionCues = ["YardBell", "SilkPuff"] as const;

export interface AnchorZone extends AnchorBound {
  completion_cue?: typeof completionCues[number] | null;
  type: AnchorType.Zone;
  radius: number; // min 0.1
  color: Color;
  models?: string[]; // keys of the pack props the zone can stand as; absent = a bare disc
  body?: number; // radius of its solid foot (min 0.1); absent = not solid
}

export interface AnchorSpawnPoint extends AnchorBound {
  type: AnchorType.SpawnPoint;
  team?: CharacterTeam; // Ally marks where the party appears on entering the stage
  radius?: number; // the monsters' area around the anchor (min 0.5); absent = a point
}

export interface AnchorPortal extends AnchorBound {
  type: AnchorType.Portal;
}

export interface AnchorQuestBoard extends AnchorBase {
  type: AnchorType.QuestBoard;
  model: string; // key of the pack prop that stands there (min length 1)
  body?: number; // radius of its solid foot (min 0.1); absent = not solid
}

export interface AnchorLampPost extends AnchorBound {
  type: AnchorType.LampPost;
  model: string; // key of the pack prop that stands there (min length 1)
  body?: number; // radius of the post's solid foot (min 0.1); absent = not solid
}

export interface AnchorHealingShrine extends AnchorBound {
  type: AnchorType.HealingShrine;
  model: string; // key of the pack prop that stands there (min length 1)
  price: number; // gold each living player of the party pays for one use (min 1); fixed, never grows with level or tier
  body?: number; // radius of its solid foot (min 0.1); absent = not solid
}

// The Whispering Shrine (#541): a player gives a price (Health, gold or an item) for an answer.
// The price and the chances live in the Global balance's `delirium.shrine` block.
export interface AnchorSacrificeShrine extends AnchorBound {
  type: AnchorType.SacrificeShrine;
  model: string; // key of the pack prop that stands there (min length 1)
  body?: number; // radius of the shrine's solid foot (min 0.1); absent = not solid
}

export interface AnchorLever extends AnchorBound {
  type: AnchorType.Lever;
  model: string; // key of the pack prop that stands there (min length 1)
  body?: number; // radius of its solid foot (min 0.1); absent = not solid
}

/** A guarded chest in the generated Treasure room: each member of the party gets one piece when it is opened. */
export interface AnchorChest extends AnchorBound {
  type: AnchorType.Chest;
  model: string; // key of the pack prop that stands there (min length 1)
  min_quality: QualityType; // the floor of each piece (Uncommon..Epic)
  guard: EntityReference; // the SpawnPoint anchor of the same stage whose monsters guard it
  body?: number; // radius of its solid foot (min 0.1); absent = not solid
}

/** The gold the merchant asks for a piece of each rarity (a bare item counts as Common). */
export type RarityPrices = {
  common: number; // min 1
  uncommon: number;
  rare: number;
  epic: number;
  legendary: number;
};

/** Relative weights of equipment and weapons on her shelf (only the sum must be positive). */
export type MerchantKindWeights = {
  equipment: number; // min 0
  weapon: number; // min 0
};

export type MerchantStock = {
  size: number; // pieces rolled at the run start and at each return to the village (min 1)
  rarity: RarityWeights;
  kinds: MerchantKindWeights;
};

export type MerchantShowcase = {
  rarity: RarityWeights; // the one piece kept until it is bought
};

/** What he gives a run that won the escort of his keeper (fey-rs#675). */
export type MerchantGrateful = {
  extra_stock: number; // more pieces at each stocking of the shelf (min 0)
  discount: number; // 0..1: the share taken off every price he asks
};

/** The village merchant: sells and buys equipment and weapons, takes commissions (fey-rs docs/systems/loot.md). */
export interface AnchorMerchant extends AnchorBase {
  type: AnchorType.Merchant;
  model: string; // key of the pack prop that stands there (min length 1)
  body?: number; // radius of its solid foot (min 0.1); absent = not solid
  keeper: EntityReference; // the Character who keeps the shop: the village figure is him, and the shop is shut while he is away or lost (fey-rs#675)
  prices: RarityPrices;
  sell_fraction: number; // 0..1: the share of the price she pays for a piece
  commission_price: number; // gold for one random piece of a slot (min 1)
  stock: MerchantStock;
  showcase: MerchantShowcase;
  grateful: MerchantGrateful;
}

export type Anchor =
  | AnchorZone
  | AnchorSpawnPoint
  | AnchorPortal
  | AnchorQuestBoard
  | AnchorLampPost
  | AnchorHealingShrine
  | AnchorSacrificeShrine
  | AnchorLever
  | AnchorMerchant
  | AnchorChest;

export type BoundAnchor = Exclude<Anchor, AnchorQuestBoard | AnchorMerchant>;

export const canBind = (anchor: Anchor): anchor is BoundAnchor =>
  anchor.type !== AnchorType.QuestBoard && anchor.type !== AnchorType.Merchant;

export type AnchorEntityDefinition = {
  id: string;
  owner: string;
  type: string;
  key: string;
  version: number;
  entity: Anchor;
};

export const ALL_ANCHOR_TYPES: AnchorType[] = Object.values(AnchorType);

const defaultTransform = (): Transform => ({
  position: { x: 0, y: 0, z: 0 },
  rotation: { x: 0, y: 0, z: 0 },
  scale: { x: 1, y: 1, z: 1 },
});

export const createDefaultAnchor = (type: AnchorType): Anchor => {
  const base = {
    metadata: { title: "", description: "" },
    transform: defaultTransform(),
  };
  switch (type) {
    case AnchorType.Zone:
      return {
        ...base,
        type: AnchorType.Zone,
        radius: 1,
        color: { r: 1, g: 1, b: 1, a: 1 },
      };
    case AnchorType.SpawnPoint:
      return { ...base, type: AnchorType.SpawnPoint };
    case AnchorType.Portal:
      return { ...base, type: AnchorType.Portal };
    case AnchorType.QuestBoard:
      return { ...base, type: AnchorType.QuestBoard, model: "" };
    case AnchorType.LampPost:
      return { ...base, type: AnchorType.LampPost, model: "" };
    case AnchorType.HealingShrine:
      return { ...base, type: AnchorType.HealingShrine, model: "", price: 1 };
    case AnchorType.SacrificeShrine:
      return { ...base, type: AnchorType.SacrificeShrine, model: "" };
    case AnchorType.Lever:
      return { ...base, type: AnchorType.Lever, model: "" };
    case AnchorType.Chest:
      return {
        ...base,
        type: AnchorType.Chest,
        model: "",
        min_quality: QualityType.Uncommon,
        guard: { id: "", key: "", owner: "Octoio", type: EntityType.Anchor, version: 1 },
      };
    case AnchorType.Merchant:
      return {
        ...base,
        type: AnchorType.Merchant,
        model: "",
        keeper: { id: "", key: "", owner: "Octoio", type: EntityType.Character, version: 1 },
        prices: { common: 1, uncommon: 1, rare: 1, epic: 1, legendary: 1 },
        sell_fraction: 0.2,
        commission_price: 1,
        stock: {
          size: 1,
          rarity: { common: 1, uncommon: 0, rare: 0, epic: 0, legendary: 0 },
          kinds: { equipment: 1, weapon: 1 },
        },
        showcase: {
          rarity: { common: 1, uncommon: 0, rare: 0, epic: 0, legendary: 0 },
        },
        grateful: { extra_stock: 0, discount: 0 },
      };
  }
};
