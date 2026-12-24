
import { pipeline, env } from "@huggingface/transformers";

// ======================================================
// 1. ตั้งค่า Local AI ทำงานภายใน Browser
// ======================================================

// ดาวน์โหลดไฟล์โมเดลจาก Hugging Face
// แต่การประมวลผลภาพจะเกิดขึ้นภายในอุปกรณ์ของผู้ใช้
env.allowLocalModels = false;
env.allowRemoteModels = true;

const MODEL_ID = "Xenova/vit-gpt2-image-captioning";

type Captioner = (
  image: string,
  options?: Record<string, unknown>
) => Promise<any>;

let captionerPromise: Promise<Captioner> | null = null;

// ======================================================
// 2. โหลดโมเดล AI
// ======================================================

async function getCaptioner(
  onStatus?: (status: string) => void
): Promise<Captioner> {
  if (!captionerPromise) {
    onStatus?.("กำลังโหลดโมเดล AI ครั้งแรก...");

    captionerPromise = pipeline(
      "image-to-text",
      MODEL_ID,
      {
        dtype: "q8",
        progress_callback: (progress: any) => {
          if (progress.status === "progress_total") {
            const percent = Math.round(progress.progress || 0);
            onStatus?.(`กำลังดาวน์โหลดโมเดล AI ${percent}%`);
          }

          if (progress.status === "ready") {
            onStatus?.("เตรียมโมเดล AI สำเร็จ");
          }
        },
      }
    ) as Promise<Captioner>;

    captionerPromise.catch(() => {
      captionerPromise = null;
    });
  }

  return await captionerPromise;
}

// ======================================================
// 3. วิเคราะห์รูปภาพด้วย Vit-GPT2
// ======================================================

export async function analyzeImageInBrowser(
  file: File,
  onStatus?: (status: string) => void
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("กรุณาเลือกไฟล์รูปภาพ");
  }

  let imageUrl: string | null = null;

  try {
    onStatus?.("กำลังเตรียมโมเดล AI...");

    const captioner = await getCaptioner(onStatus);

    onStatus?.("กำลังเตรียมรูปภาพ...");

    imageUrl = URL.createObjectURL(file);

    onStatus?.("AI กำลังวิเคราะห์รูปภาพ...");

    const output = await captioner(imageUrl);

    const caption = Array.isArray(output)
      ? String(output[0]?.generated_text || "").trim()
      : String(output?.generated_text || "").trim();

    if (!caption) {
      throw new Error("AI ไม่สามารถสร้างคำบรรยายภาพได้");
    }

    onStatus?.("วิเคราะห์ภาพสำเร็จ");

    return caption;
  } catch (error) {
    console.error("Vit-GPT2 browser AI error:", error);

    throw new Error(
      error instanceof Error
        ? error.message
        : "ไม่สามารถวิเคราะห์รูปภาพได้ กรุณากรอกรายละเอียดด้วยตนเอง"
    );
  } finally {
    if (imageUrl) {
      URL.revokeObjectURL(imageUrl);
    }
  }
}

// ======================================================
// 4. รูปแบบข้อมูลที่ส่งกลับไปยังหน้าเว็บ
// ======================================================

export type ParsedAiResult = {
  name: string;
  category: string;
  color: string;
  description: string;
};

// ======================================================
// 5. พจนานุกรมภาษาอังกฤษ -> ภาษาไทย
// ======================================================

const TRANSLATION_MAP: Record<string, string> = {
  // สิ่งของ
  "cellular telephone": "โทรศัพท์มือถือ",
  "cell phone": "โทรศัพท์มือถือ",
  "mobile phone": "โทรศัพท์มือถือ",
  smartphone: "โทรศัพท์มือถือ",
  iphone: "โทรศัพท์มือถือ",
  telephone: "โทรศัพท์",
  phone: "โทรศัพท์มือถือ",

  laptop: "โน้ตบุ๊ก",
  notebook: "โน้ตบุ๊ก",
  computer: "คอมพิวเตอร์",
  keyboard: "คีย์บอร์ด",
  mouse: "เมาส์คอมพิวเตอร์",
  monitor: "จอคอมพิวเตอร์",

  headphones: "หูฟัง",
  headphone: "หูฟัง",
  earphones: "หูฟัง",
  earphone: "หูฟัง",
  headset: "หูฟัง",

  wallet: "กระเป๋าสตางค์",
  purse: "กระเป๋าถือ",
  backpack: "กระเป๋าเป้",
  handbag: "กระเป๋าถือ",
  bag: "กระเป๋า",

  watch: "นาฬิกา",
  clock: "นาฬิกา",
  glasses: "แว่นตา",
  sunglasses: "แว่นกันแดด",

  bottle: "ขวดน้ำ",
  "water bottle": "ขวดน้ำ",
  mug: "แก้วกาแฟ",
  "coffee mug": "แก้วกาแฟ",
  cup: "แก้วน้ำ",
  umbrella: "ร่ม",
  keys: "กุญแจ",
  key: "กุญแจ",

  card: "บัตร",
  passport: "หนังสือเดินทาง",
  book: "หนังสือ",
  pen: "ปากกา",
  pencil: "ดินสอ",

  // สี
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

  // ลักษณะ
  small: "ขนาดเล็ก",
  large: "ขนาดใหญ่",
  big: "ขนาดใหญ่",
  new: "ใหม่",
  old: "เก่า",
  round: "ทรงกลม",
  rectangular: "ทรงสี่เหลี่ยม",
  square: "ทรงสี่เหลี่ยม",
  wooden: "ทำจากไม้",
  plastic: "ทำจากพลาสติก",
  leather: "ทำจากหนัง",
  metal: "ทำจากโลหะ",

  // คำเชื่อมและตำแหน่ง
  on: "บน",
  in: "ใน",
  with: "พร้อม",
  and: "และ",
  near: "ใกล้",
  beside: "ข้าง",
  table: "โต๊ะ",
  desk: "โต๊ะทำงาน",
  floor: "พื้น",
  hand: "มือ",
};

// ======================================================
// 6. แปลงคำบรรยายภาษาอังกฤษเป็นภาษาไทย
// ======================================================

function translateCaptionToThai(caption: string): string {
  let result = caption.toLowerCase();

  const words = Object.keys(TRANSLATION_MAP).sort(
    (a, b) => b.length - a.length
  );

  for (const word of words) {
    const translated = TRANSLATION_MAP[word];

    const regex = new RegExp(
      `\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
      "gi"
    );

    result = result.replace(regex, translated);
  }

  return result
    .replace(/\b(a|an|the)\b/gi, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.])/g, "$1")
    .replace(/^[,. ]+|[,. ]+$/g, "")
    .trim();
}

// ======================================================
// 7. แยกชื่อสิ่งของและหมวดหมู่
// ======================================================

export function parseEnglishCaptionToThai(
  caption: string
): ParsedAiResult {
  const lower = caption.toLowerCase();

  const itemMap: {
    keywords: string[];
    name: string;
    category: string;
  }[] = [
    {
      keywords: [
        "cellular telephone",
        "cell phone",
        "mobile phone",
        "smartphone",
        "iphone",
        "telephone",
        "phone",
      ],
      name: "โทรศัพท์มือถือ",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    },
    {
      keywords: ["laptop", "notebook"],
      name: "โน้ตบุ๊ก",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    },
    {
      keywords: ["computer", "monitor"],
      name: "คอมพิวเตอร์",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    },
    {
      keywords: ["mouse"],
      name: "เมาส์คอมพิวเตอร์",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    },
    {
      keywords: ["keyboard"],
      name: "คีย์บอร์ด",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    },
    {
      keywords: ["headphone", "earphone", "headset"],
      name: "หูฟัง",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    },
    {
      keywords: ["wallet", "purse", "billfold"],
      name: "กระเป๋าสตางค์",
      category: "กระเป๋าและเครื่องแต่งกาย",
    },
    {
      keywords: ["backpack"],
      name: "กระเป๋าเป้",
      category: "กระเป๋าและเครื่องแต่งกาย",
    },
    {
      keywords: ["handbag", "bag", "tote"],
      name: "กระเป๋า",
      category: "กระเป๋าและเครื่องแต่งกาย",
    },
    {
      keywords: ["key", "keys"],
      name: "กุญแจ",
      category: "กุญแจ",
    },
    {
      keywords: ["watch", "clock"],
      name: "นาฬิกา",
      category: "เครื่องประดับ",
    },
    {
      keywords: ["sunglasses"],
      name: "แว่นกันแดด",
      category: "ของใช้ส่วนตัว",
    },
    {
      keywords: ["glasses"],
      name: "แว่นตา",
      category: "ของใช้ส่วนตัว",
    },
    {
      keywords: ["coffee mug", "mug", "cup", "water bottle", "bottle"],
      name: "แก้วน้ำ / ขวดน้ำ",
      category: "ของใช้ส่วนตัว",
    },
    {
      keywords: ["umbrella"],
      name: "ร่ม",
      category: "ของใช้ส่วนตัว",
    },
    {
      keywords: ["passport", "card"],
      name: "บัตร / เอกสาร",
      category: "เอกสารและบัตร",
    },
    {
      keywords: ["book"],
      name: "หนังสือ",
      category: "เอกสารและบัตร",
    },
    {
      keywords: ["pen", "pencil"],
      name: "เครื่องเขียน",
      category: "ของใช้ส่วนตัว",
    },
  ];

  let name = "";
  let category = "";

  for (const item of itemMap) {
    if (item.keywords.some((keyword) => lower.includes(keyword))) {
      name = item.name;
      category = item.category;
      break;
    }
  }

  // ตรวจจับสี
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
    if (new RegExp(`\\b${en}\\b`, "i").test(lower)) {
      color = th;
      break;
    }
  }

  // แปลงคำบรรยายทั้งหมดเป็นภาษาไทย
  const thaiCaption = translateCaptionToThai(caption);

  const description = thaiCaption
    ? `รายละเอียดจากภาพ: ${thaiCaption}`
    : "ไม่สามารถสร้างรายละเอียดจากภาพได้ กรุณากรอกข้อมูลเพิ่มเติม";

  return {
    name,
    category,
    color,
    description,
  };
}
