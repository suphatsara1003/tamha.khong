export type MatchableItem = {
  id: string;
  reference_id: string;
  name: string;
  category: string;
  color: string | null;
  brand: string | null;
  description: string | null;
  image_url: string | null;
  ai_analysis: {
    features?: string[];
    description?: string;
    name?: string;
    category?: string;
    color?: string | null;
  } | null;
};

const ITEM_TYPES: { type: string; patterns: RegExp[] }[] = [
  {
    type: "mouse",
    patterns: [/เมาส์|เม้าส์|mouse|wireless\s*mouse|gaming\s*mouse/i],
  },
  {
    type: "keyboard",
    patterns: [/คีย์บอร์ด|แป้นพิมพ์|keyboard/i],
  },
  {
    type: "flash_drive",
    patterns: [/แฟลชไดรฟ์|แฟลชไดร์ฟ|ธัมป์ไดรฟ์|flash\s*drive|usb\s*drive/i],
  },
  {
    type: "umbrella",
    patterns: [/ร่ม|umbrella/i],
  },
  {
    type: "drinkware",
    patterns: [
      /แก้ว(?!ตา)|ถ้วย|ขวดน้ำ|กระบอกน้ำ|ขวดเก็บความเย็น|กระบอกเก็บความเย็น|แก้วน้ำ|tumbler|water\s*bottle|thermos|mug|cup|drinkware/i,
    ],
  },
  {
    type: "power_bank",
    patterns: [/พาวเวอร์แบงค์|พาวเวอร์แบงก์|แบตสำรอง|power\s*bank/i],
  },
  {
    type: "phone",
    patterns: [
      /โทรศัพท์|โทรสัพ|โทรศัพ|มือถือ|สมาร์ตโฟน|smartphone|iphone|android/i,
    ],
  },
  {
    type: "tablet",
    patterns: [/แท็บเล็ต|tablet|ipad/i],
  },
  {
    type: "laptop",
    patterns: [/โน้ตบุ๊ก|โน๊ตบุ๊ค|แล็ปท็อป|laptop|macbook/i],
  },
  {
    type: "charger",
    patterns: [/ที่ชาร์จ|หัวชาร์จ|สายชาร์จ|charger|charging cable/i],
  },
  {
    type: "earphones",
    patterns: [/หูฟัง|earphone|headphone|airpods/i],
  },
  {
    type: "watch",
    patterns: [/นาฬิกา|smartwatch|apple watch/i],
  },
  {
    type: "camera",
    patterns: [/กล้องถ่ายรูป|กล้องดิจิทัล|camera/i],
  },
  {
    type: "wallet",
    patterns: [/กระเป๋าสตางค์|กระเป๋าเงิน|wallet/i],
  },
  {
    type: "bag",
    patterns: [/กระเป๋(?!าสตางค์|าเงิน)|backpack|handbag/i],
  },
  {
    type: "keys",
    patterns: [/กุญแจ|พวงกุญแจ|keychain/i],
  },
  {
    type: "document",
    patterns: [
      /บัตรประชาชน|บัตรนักศึกษา|บัตรเครดิต|บัตรเดบิต|เอกสาร|หนังสือเดินทาง|passport/i,
    ],
  },
  {
    type: "glasses",
    patterns: [/แว่นตา|แว่นสายตา|แว่นกันแดด|glasses|sunglasses/i],
  },
  {
    type: "clothing",
    patterns: [
      /เสื้อ|กางเกง|กระโปรง|ชุดเดรส|เสื้อคลุม|รองเท้า|clothing|shoes/i,
    ],
  },
  {
    type: "jewelry",
    patterns: [
      /สร้อยคอ|สร้อยข้อมือ|แหวน|ต่างหู|กำไล|เครื่องประดับ|jewelry/i,
    ],
  },
];

const COLOR_PATTERNS: { color: string; patterns: RegExp[] }[] = [
  { color: "white", patterns: [/ขาว|white/i] },
  { color: "black", patterns: [/ดำ|black/i] },
  { color: "pink", patterns: [/ชมพู|pink/i] },
  { color: "red", patterns: [/แดง|red/i] },
  { color: "blue", patterns: [/น้ำเงิน|ฟ้า|blue|navy/i] },
  { color: "green", patterns: [/เขียว|green/i] },
  { color: "yellow", patterns: [/เหลือง|yellow/i] },
  { color: "orange", patterns: [/ส้ม|orange/i] },
  { color: "purple", patterns: [/ม่วง|purple/i] },
  { color: "brown", patterns: [/น้ำตาล|brown/i] },
  { color: "gray", patterns: [/เทา|grey|gray/i] },
];

// ลดจาก 65 เป็น 50 เพื่อให้จับคู่ของประเภทเดียวกันที่คล้ายกันได้ แม้ไม่ระบุยี่ห้อ
const DETAIL_MATCH_THRESHOLD = 50;

function normalize(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

export function getItemType(item: MatchableItem): string | null {
  const text = [
    item.name,
    item.category,
    item.description,
    item.ai_analysis?.name,
    item.ai_analysis?.category,
    item.ai_analysis?.description,
    ...(item.ai_analysis?.features ?? []),
  ].join(" ");

  for (const entry of ITEM_TYPES) {
    if (entry.patterns.some((pattern) => pattern.test(text))) {
      return entry.type;
    }
  }

  return null;
}

function getItemColor(item: MatchableItem): string | null {
  const text = `${item.color ?? ""} ${item.ai_analysis?.color ?? ""}`;

  for (const entry of COLOR_PATTERNS) {
    if (entry.patterns.some((pattern) => pattern.test(text))) {
      return entry.color;
    }
  }

  return null;
}

function getTextDetails(item: MatchableItem): string {
  return normalize(
    [
      item.name,
      item.category,
      item.color,
      item.brand,
      item.description,
      item.ai_analysis?.name,
      item.ai_analysis?.category,
      item.ai_analysis?.color,
      item.ai_analysis?.description,
      ...(item.ai_analysis?.features ?? []),
    ].join(" ")
  );
}

function getCharacterNgrams(value: string): Set<string> {
  const characters = Array.from(value);
  const result = new Set<string>();

  if (characters.length === 1) {
    result.add(characters[0]);
    return result;
  }

  for (let i = 0; i < characters.length - 1; i++) {
    result.add(characters[i] + characters[i + 1]);
  }

  return result;
}

function getTextSimilarity(text1: string, text2: string): number {
  if (!text1 || !text2) return 0;

  const set1 = getCharacterNgrams(text1);
  const set2 = getCharacterNgrams(text2);

  const common = [...set1].filter((value) => set2.has(value));
  const union = new Set([...set1, ...set2]);

  return union.size > 0 ? common.length / union.size : 0;
}

export function getDetailScore(
  lost: MatchableItem,
  found: MatchableItem
): number {
  let score = 0;

  const lostType = getItemType(lost);
  const foundType = getItemType(found);

  if (lostType && foundType && lostType === foundType) {
    score += 35;
  } else if (!lostType || !foundType) {
    score += 15;
  }

  const lostName = normalize(lost.name);
  const foundName = normalize(found.name);

  if (lostName && foundName && lostName === foundName) {
    score += 15;
  } else if (
    lostName &&
    foundName &&
    (lostName.includes(foundName) || foundName.includes(lostName))
  ) {
    // กรณีชื่อคล้ายกัน เช่น "เมาส์" กับ "เมาส์ไร้สาย"
    score += 12;
  } else if (lostType && foundType && lostType === foundType) {
    score += 8;
  }

  const lostCategory = normalize(lost.category);
  const foundCategory = normalize(found.category);

  if (lostCategory && foundCategory && lostCategory === foundCategory) {
    score += 10;
  }

  const lostColor = getItemColor(lost);
  const foundColor = getItemColor(found);

  if (lostColor && foundColor && lostColor === foundColor) {
    score += 10;
  }

  const lostBrand = normalize(lost.brand);
  const foundBrand = normalize(found.brand);

  if (lostBrand && foundBrand && lostBrand === foundBrand) {
    score += 20;
  }

  const similarity = getTextSimilarity(
    getTextDetails(lost),
    getTextDetails(found)
  );

  score += Math.round(similarity * 15);

  return Math.min(score, 100);
}

// ตัดทิ้งเฉพาะกรณีที่จำแนกประเภทสิ่งของได้ชัดเจนว่าเป็นคนละประเภท
export function hasConflictingDetails(
  lost: MatchableItem,
  found: MatchableItem
): boolean {
  const lostType = getItemType(lost);
  const foundType = getItemType(found);

  return Boolean(lostType && foundType && lostType !== foundType);
}

export type MatchEvaluation = {
  matched: boolean;
  image_score: number | null;
  detail_score: number;
  total_score: number;
  matching_method: "image" | "detail" | "detail_fallback";
};

export async function evaluateMatch(
  lost: MatchableItem,
  found: MatchableItem
): Promise<MatchEvaluation> {
  const detailScore = getDetailScore(lost, found);

  if (hasConflictingDetails(lost, found)) {
    return {
      matched: false,
      image_score: null,
      detail_score: detailScore,
      total_score: 0,
      matching_method: "detail",
    };
  }

  return {
    matched: detailScore >= DETAIL_MATCH_THRESHOLD,
    image_score: null,
    detail_score: detailScore,
    total_score: detailScore,
    matching_method: "detail",
  };
}