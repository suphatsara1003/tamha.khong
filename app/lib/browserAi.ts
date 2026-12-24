import { pipeline, env } from "@huggingface/transformers";

// ปิดการโหลดโมเดลจากเครื่อง (บังคับให้เบราว์เซอร์ดาวน์โหลดจาก Hugging Face)
env.allowLocalModels = false;

let classifierPromise: Promise<any> | null = null;

// ฟังก์ชันย่อรูปภาพด้วย Canvas เหลือ 224x224 เพื่อลดการใช้ RAM บนมือถือ/iPad
async function resizeImageToDataUrl(file: File, size = 224): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("เบราว์เซอร์ไม่รองรับการย่อรูปภาพ"));
        return;
      }

      ctx.drawImage(img, 0, 0, size, size);
      URL.revokeObjectURL(objectUrl);
      resolve(canvas.toDataURL("image/jpeg", 0.8));
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพได้"));
    };

    img.src = objectUrl;
  });
}

// ฟังก์ชันวิเคราะห์รูปภาพด้วย MobileNet (เบาที่สุด รันบนมือถือ/iPad ได้)
export async function analyzeImageInBrowser(
  file: File,
  onStatus?: (status: string) => void
): Promise<string> {
  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(
      () =>
        reject(
          new Error(
            "อุปกรณ์นี้ใช้เวลาประมวลผลนานเกินไป กรุณากรอกรายละเอียดสิ่งของด้วยตนเอง"
          )
        ),
      90000 // <-- เปลี่ยนจาก 25000 เป็น 90000 (90 วินาที)
    )
  );

  const runAnalysis = async (): Promise<string> => {
    if (!classifierPromise) {
      onStatus?.("กำลังดาวน์โหลดโมเดล AI (ครั้งแรกอาจใช้เวลา 30-60 วินาที)...");
      classifierPromise = pipeline(
        "image-classification",
        "Xenova/vit-base-patch16-224",
        { dtype: "q8" } // <-- เพิ่มบรรทัดนี้เพื่อใช้ไฟล์ขนาดย่อที่โหลดไวขึ้น
      );
    }

    const classifier = await classifierPromise;

    onStatus?.("กำลังย่อรูปภาพและวิเคราะห์...");
    const resizedDataUrl = await resizeImageToDataUrl(file, 224);

    // ดึงคำทำนายที่มั่นใจที่สุด 3 อันดับแรก
    const output = await classifier(resizedDataUrl, { topk: 3 });

    if (Array.isArray(output) && output.length > 0) {
      // นำ label เช่น "coffee mug, cup" มารวมกันเพื่อให้ parseEnglishCaptionToThai จับคู่ได้แม่นขึ้น
      const labels = output
        .map((item: any) => String(item.label || "").trim())
        .filter(Boolean)
        .join(", ");
      return labels;
    }

    throw new Error("ไม่สามารถอ่านผลลัพธ์จาก AI ได้");
  };

  return Promise.race([runAnalysis(), timeoutPromise]);
}

export type ParsedAiResult = {
  name: string;
  category: string;
  color: string;
  description: string;
};

export function parseEnglishCaptionToThai(caption: string): ParsedAiResult {
  const lower = caption.toLowerCase();

  // แยกสี (MobileNet เน้นบอกชนิดสิ่งของ อาจไม่ระบุสีบ่อยเหมือน GPT-2 แต่เก็บไว้รองรับได้)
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

  // แยกสิ่งของและหมวดหมู่ (เพิ่มคำศัพท์ที่ MobileNet ชอบตอบ เช่น mug, cellular telephone, computer mouse)
  const itemMap: { keywords: string[]; name: string; category: string }[] = [
    {
      keywords: ["mouse", "computer mouse"],
      name: "เมาส์คอมพิวเตอร์",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    },
    {
      keywords: ["cellular telephone", "cell phone", "phone", "smartphone", "iphone", "ipod"],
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
      keywords: ["wallet", "purse", "billfold"],
      name: "กระเป๋าสตางค์",
      category: "กระเป๋าและเครื่องแต่งกาย",
    },
    {
      keywords: ["backpack", "bag", "handbag", "mailbag", "tote"],
      name: "กระเป๋า",
      category: "กระเป๋าและเครื่องแต่งกาย",
    },
    {
      keywords: ["key", "keys", "padlock"],
      name: "กุญแจ",
      category: "กุญแจ",
    },
    {
      keywords: ["watch", "digital watch", "analog clock"],
      name: "นาฬิกา",
      category: "เครื่องประดับ",
    },
    {
      keywords: ["glasses", "sunglasses", "sunglass"],
      name: "แว่นตา",
      category: "ของใช้ส่วนตัว",
    },
    {
      keywords: ["coffee mug", "mug", "cup", "water bottle", "bottle", "water jug", "thermos"],
      name: "ขวดน้ำ / แก้วน้ำ",
      category: "ของใช้ส่วนตัว",
    },
    {
      keywords: ["umbrella"],
      name: "ร่ม",
      category: "ของใช้ส่วนตัว",
    },
    {
      keywords: ["card", "id card", "passport", "envelope"],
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