export type ItemAnalysis = {
  name: string;
  category: string;
  color: string | null;
  brand: string | null;
  description: string;
  features: string[];
};

const OLLAMA_BASE_URL =
  process.env.OLLAMA_BASE_URL?.replace(/\/$/, "") || "http://localhost:11434";

const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "gemma4:e4b";

function parseJsonFromResponse(rawText: string): Partial<ItemAnalysis> {
  const cleaned = rawText
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("ไม่สามารถแปลงผลลัพธ์จาก Ollama เป็น JSON ได้");
  }
}

export async function analyzeItemImage(
  imageBuffer: Buffer,
  _mimeType: string
): Promise<ItemAnalysis> {
  const base64Image = imageBuffer.toString("base64");

  const prompt = `วิเคราะห์สิ่งของที่เห็นชัดในภาพ ตอบเป็น JSON ภาษาไทยเท่านั้น:
{
  "name": "ชื่อสิ่งของ (ถ้ามีหลายชิ้นให้ใส่ทั้งหมดคั่นด้วย , เช่น แก้วน้ำ 1, แก้วน้ำ 2)",
  "category": "ประเภทสิ่งของ",
  "color": "สีหลัก หรือ null",
  "brand": null,
  "description": "รายละเอียดสั้นๆ ที่เห็นในภาพ",
  "features": ["ลักษณะเด่น 1", "ลักษณะเด่น 2"]
}
ห้ามเดายี่ห้อ หากไม่แน่ใจชื่อให้ใส่ "ไม่สามารถระบุได้"`;

  const response = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      stream: false,
      format: "json",
      keep_alive: "30m",
      options: {
        num_ctx: 2048,
      },
      messages: [
        {
          role: "user",
          content: prompt,
          images: [base64Image],
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(
      `เรียกใช้งาน Ollama ไม่สำเร็จ (${response.status}): ${errorText || "ตรวจสอบว่าเปิด Ollama อยู่หรือไม่"}`
    );
  }

  const data = await response.json();
  const resultText: string | undefined = data?.message?.content;

  if (!resultText) {
    throw new Error("Ollama ไม่ได้ส่งผลวิเคราะห์กลับมา");
  }

  const result = parseJsonFromResponse(resultText);

  return {
    name: String(result.name || "ไม่สามารถระบุได้").trim(),
    category: String(result.category || "อื่น ๆ").trim(),
    color: result.color ? String(result.color).trim() : null,
    brand: result.brand ? String(result.brand).trim() : null,
    description: String(result.description || "").trim(),
    features: Array.isArray(result.features)
      ? result.features.map((f) => String(f).trim()).filter(Boolean)
      : [],
  };
}

export async function generateJsonFromText(prompt: string): Promise<string> {
  const response = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      stream: false,
      format: "json",
      keep_alive: "30m",
      options: {
        num_ctx: 2048,
      },
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(
      `เรียกใช้งาน Ollama ไม่สำเร็จ (${response.status}): ${errorText || "ตรวจสอบว่าเปิด Ollama อยู่หรือไม่"}`
    );
  }

  const data = await response.json();
  const resultText: string | undefined = data?.message?.content;

  if (!resultText) {
    throw new Error("Ollama ไม่ได้ส่งผลวิเคราะห์กลับมา");
  }

  return resultText;
}