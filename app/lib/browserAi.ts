
import { pipeline, env } from "@huggingface/transformers";

// ประมวลผล AI ภายในเบราว์เซอร์
// ดาวน์โหลดไฟล์โมเดลจาก Hugging Face ได้ แต่ไม่ส่งรูปไปประมวลผลบน Server
env.allowLocalModels = false;
env.allowRemoteModels = true;

// ใช้โมเดล Image-to-Text
const MODEL_ID = "Xenova/vit-gpt2-image-captioning";

type Captioner = ((
  image: string,
  options?: Record<string, unknown>
) => Promise<any>) & {
  dispose?: () => Promise<void>;
};

let captionerPromise: Promise<Captioner> | null = null;

// โหลดโมเดลเพียงครั้งเดียวต่อการเปิดหน้าเว็บ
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
          } else if (progress.status === "ready") {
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

// วิเคราะห์ภาพด้วย Vit-GPT2 ภายในเบราว์เซอร์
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

export type ParsedAiResult = {
  name: string;
  category: string;
  color: string;
  description: string;
};

export function parseEnglishCaptionToThai(
  caption: string
): ParsedAiResult {
  const lower = caption.toLowerCase();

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

  const itemMap: {
    keywords: string[];
    name: string;
    category: string;
  }[] = [
    {
      keywords: ["mobile phone", "cellular telephone", "cell phone", "smartphone", "phone", "iphone"],
      name: "โทรศัพท์มือถือ",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    },
    {
      keywords: ["laptop", "notebook", "computer"],
      name: "คอมพิวเตอร์ / โน้ตบุ๊ก",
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
      keywords: ["backpack", "handbag", "bag", "tote"],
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
      keywords: ["coffee mug", "mug", "cup", "water bottle", "bottle", "thermos"],
      name: "ขวดน้ำ / แก้วน้ำ",
      category: "ของใช้ส่วนตัว",
    },
    {
      keywords: ["umbrella"],
      name: "ร่ม",
      category: "ของใช้ส่วนตัว",
    },
    {
      keywords: ["card", "passport", "envelope"],
      name: "บัตร / เอกสาร",
      category: "เอกสารและบัตร",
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

  const description = name
    ? `ลักษณะจากภาพ: ${name}${color ? ` สี${color}` : ""} (AI ตรวจพบ: ${caption})`
    : `AI สร้างคำบรรยายภาพ: ${caption}`;

  return {
    name,
    category,
    color,
    description,
  };
}
