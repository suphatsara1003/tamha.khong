import { pipeline, env } from "@huggingface/transformers";

// ปิดการโหลดโมเดลจากเครื่อง (บังคับให้เบราว์เซอร์ดาวน์โหลดจาก Hugging Face)
env.allowLocalModels = false;

let captionerPromise: Promise<any> | null = null;

export async function analyzeImageInBrowser(
  file: File,
  onStatus?: (status: string) => void
): Promise<string> {
  if (!captionerPromise) {
    onStatus?.("กำลังดาวน์โหลดโมเดล AI (ครั้งแรกอาจรอสักครู่)...");
    captionerPromise = pipeline(
      "image-to-text",
      "Xenova/vit-gpt2-image-captioning"
    );
  }

  const captioner = await captionerPromise;

  onStatus?.("กำลังวิเคราะห์รูปภาพ...");
  const imageUrl = URL.createObjectURL(file);

  try {
    const output = await captioner(imageUrl);
    if (Array.isArray(output) && output[0]?.generated_text) {
      return output[0].generated_text.trim();
    }
    throw new Error("ไม่สามารถอ่านผลลัพธ์จาก AI ได้");
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export type ParsedAiResult = {
  name: string;
  category: string;
  color: string;
  description: string;
};

export function parseEnglishCaptionToThai(caption: string): ParsedAiResult {
  const lower = caption.toLowerCase();

  // แยกสี
  const colorMap: Record<string, string> = {
    white: "ขาว",
    black: "ดำ",
    red: "แดง",
    blue: "น้ำเงิน",
    green: "เขียว",
    yellow: "เหลือง",
    pink: "ชมพู",
    purple: "ม่วง",
    orange: "ส้ม",
    brown: "น้ำตาล",
    gray: "เทา",
    grey: "เทา",
    silver: "เงิน",
    gold: "ทอง",
  };

  let color = "";
  for (const [en, th] of Object.entries(colorMap)) {
    if (new RegExp(`\\b${en}\\b`).test(lower)) {
      color = th;
      break;
    }
  }

  // แยกสิ่งของและหมวดหมู่ (ตรงกับตัวเลือกใน <select>)
  const itemMap: { keywords: string[]; name: string; category: string }[] = [
    {
      keywords: ["computer mouse", "mouse"],
      name: "เมาส์คอมพิวเตอร์",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    },
    {
      keywords: ["cell phone", "phone", "smartphone", "iphone"],
      name: "โทรศัพท์มือถือ",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    },
    {
      keywords: ["laptop", "notebook", "macbook"],
      name: "โน้ตบุ๊ก / แล็ปท็อป",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    },
    {
      keywords: ["keyboard"],
      name: "คีย์บอร์ด",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    },
    {
      keywords: ["headphone", "earphone", "airpods", "headset"],
      name: "หูฟัง",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    },
    {
      keywords: ["wallet", "purse"],
      name: "กระเป๋าสตางค์",
      category: "กระเป๋าและเครื่องแต่งกาย",
    },
    {
      keywords: ["backpack", "bag", "handbag"],
      name: "กระเป๋า",
      category: "กระเป๋าและเครื่องแต่งกาย",
    },
    {
      keywords: ["key", "keys"],
      name: "กุญแจ",
      category: "กุญแจ",
    },
    {
      keywords: ["watch"],
      name: "นาฬิกา",
      category: "เครื่องประดับ",
    },
    {
      keywords: ["glasses", "sunglasses"],
      name: "แว่นตา",
      category: "ของใช้ส่วนตัว",
    },
    {
      keywords: ["bottle", "water bottle", "cup", "mug"],
      name: "ขวดน้ำ / แก้วน้ำ",
      category: "ของใช้ส่วนตัว",
    },
    {
      keywords: ["umbrella"],
      name: "ร่ม",
      category: "ของใช้ส่วนตัว",
    },
    {
      keywords: ["card", "id card", "passport"],
      name: "บัตร / เอกสาร",
      category: "เอกสารและบัตร",
    },
  ];

  let name = "";
  let category = "";
  for (const item of itemMap) {
    if (item.keywords.some((kw) => lower.includes(kw))) {
      name = item.name;
      category = item.category;
      break;
    }
  }

  // สร้างคำอธิบายภาษาไทย
  const descriptionParts: string[] = [];
  if (name) {
    descriptionParts.push(`ลักษณะจากภาพ: ${name}${color ? `สี${color}` : ""}`);
  } else {
    descriptionParts.push("ลักษณะจากภาพ: ไม่สามารถระบุชื่อสิ่งของได้ชัดเจน");
  }
  descriptionParts.push(`(AI ตรวจพบ: ${caption})`);

  return {
    name,
    category,
    color,
    description: descriptionParts.join(" "),
  };
}