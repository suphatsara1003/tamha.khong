
"use client";

import { ChangeEvent, useEffect, useRef, useState } from "react";

type TransformersModule = typeof import("@huggingface/transformers");

type FlorenceModel = Awaited<
  ReturnType<
    TransformersModule["Florence2ForConditionalGeneration"]["from_pretrained"]
  >
>;

type FlorenceProcessor = Awaited<
  ReturnType<TransformersModule["AutoProcessor"]["from_pretrained"]>
>;

type FlorenceTokenizer = Awaited<
  ReturnType<TransformersModule["AutoTokenizer"]["from_pretrained"]>
>;

type TaskResult = Record<string, unknown>;

type FlorenceProcessorWithTasks = FlorenceProcessor & {
  construct_prompts(task: string): string[];
  post_process_generation(
    text: string,
    task: string,
    imageSize: [number, number],
  ): TaskResult;
};

type ItemForm = {
  name: string;
  category: string;
  color: string;
  brand: string;
  description: string;
  features: string;
};

const MODEL_ID = "florence2";

const EMPTY_FORM: ItemForm = {
  name: "",
  category: "",
  color: "",
  brand: "",
  description: "",
  features: "",
};

function asText(value: unknown): string {
  if (typeof value === "string") return value.trim();

  if (Array.isArray(value)) {
    return value.map(asText).filter(Boolean).join(", ");
  }

  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;

    if (Array.isArray(obj.labels)) {
      return obj.labels.map(asText).filter(Boolean).join(", ");
    }

    if (typeof obj.text === "string") return obj.text.trim();
    if (typeof obj.label === "string") return obj.label.trim();
  }

  return "";
}

// วิเคราะห์ชื่อและประเภทจากคำที่ Florence-2 ส่งกลับมา
function detectCategory(text: string): {
  name: string;
  category: string;
} {
  const value = text.toLowerCase();

  // อุปกรณ์อิเล็กทรอนิกส์
  if (/\b(tablet|ipad|tablet computer)\b/.test(value)) {
    return {
      name: "แท็บเล็ต",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    };
  }

  if (/\b(laptop|notebook computer)\b/.test(value)) {
    return {
      name: "แล็ปท็อป",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    };
  }

  if (/\b(mobile phone|cell phone|smartphone|phone)\b/.test(value)) {
    return {
      name: "โทรศัพท์มือถือ",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    };
  }

  if (/\b(headphones|earphones|headset|earbuds)\b/.test(value)) {
    return {
      name: "หูฟัง",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    };
  }

  if (/\b(camera|digital camera)\b/.test(value)) {
    return {
      name: "กล้องถ่ายรูป",
      category: "อุปกรณ์อิเล็กทรอนิกส์",
    };
  }

  // ภาชนะและเครื่องใช้
  if (/\b(water bottle|bottle|flask)\b/.test(value)) {
    return {
      name: "ขวดน้ำ",
      category: "ภาชนะใส่น้ำ",
    };
  }

  if (/\b(mug|coffee cup|cup)\b/.test(value)) {
    return {
      name: "แก้วน้ำ",
      category: "ภาชนะใส่น้ำ",
    };
  }

  if (/\b(drinking glass|glass tumbler|tumbler)\b/.test(value)) {
    return {
      name: "แก้วน้ำ",
      category: "ภาชนะใส่น้ำ",
    };
  }

  if (/\b(plate|dish)\b/.test(value)) {
    return {
      name: "จาน",
      category: "ภาชนะใส่อาหาร",
    };
  }

  if (/\b(bowl)\b/.test(value)) {
    return {
      name: "ชาม",
      category: "ภาชนะใส่อาหาร",
    };
  }

  // กระเป๋าและของใช้ส่วนตัว
  if (/\b(wallet|purse)\b/.test(value)) {
    return {
      name: "กระเป๋าสตางค์",
      category: "กระเป๋าและเครื่องใช้ส่วนตัว",
    };
  }

  if (/\b(backpack|handbag|bag)\b/.test(value)) {
    return {
      name: "กระเป๋า",
      category: "กระเป๋าและเครื่องใช้ส่วนตัว",
    };
  }

  if (/\b(keychain|keys|key)\b/.test(value)) {
    return {
      name: "กุญแจ",
      category: "ของใช้ส่วนตัว",
    };
  }

  if (/\b(watch|wristwatch)\b/.test(value)) {
    return {
      name: "นาฬิกา",
      category: "เครื่องประดับและอุปกรณ์สวมใส่",
    };
  }

  if (/\b(shoes|sneakers|boots)\b/.test(value)) {
    return {
      name: "รองเท้า",
      category: "เครื่องแต่งกาย",
    };
  }

  if (/\b(umbrella)\b/.test(value)) {
    return {
      name: "ร่ม",
      category: "ของใช้ส่วนตัว",
    };
  }

  if (/\b(book|notebook)\b/.test(value)) {
    return {
      name: "หนังสือ",
      category: "เครื่องเขียนและเอกสาร",
    };
  }

  if (/\b(eyeglasses|glasses|sunglasses)\b/.test(value)) {
    return {
      name: "แว่นตา",
      category: "เครื่องประดับและอุปกรณ์สวมใส่",
    };
  }

  return {
    name: "",
    category: "",
  };
}
// เลือกชื่อวัตถุหลักจากวัตถุที่ Florence-2 ตรวจพบ
// ใช้พื้นที่ BBOX ภายในโปรแกรมเท่านั้น ไม่แสดงกรอบบนภาพ
function getPrimaryDetectedLabel(value: unknown): string {
  if (!value || typeof value !== "object") {
    return "";
  }

  const result = value as {
    labels?: unknown;
    bboxes?: unknown;
  };

  if (
    !Array.isArray(result.labels) ||
    !Array.isArray(result.bboxes)
  ) {
    return "";
  }

  let selectedLabel = "";
  let largestArea = 0;

  for (let i = 0; i < result.labels.length; i++) {
    const label = result.labels[i];
    const bbox = result.bboxes[i];

    if (
      typeof label !== "string" ||
      !Array.isArray(bbox) ||
      bbox.length < 4
    ) {
      continue;
    }

    const [x1, y1, x2, y2] = bbox;

    if (
      typeof x1 !== "number" ||
      typeof y1 !== "number" ||
      typeof x2 !== "number" ||
      typeof y2 !== "number" ||
      ![x1, y1, x2, y2].every(Number.isFinite)
    ) {
      continue;
    }

    const width = Math.abs(x2 - x1);
    const height = Math.abs(y2 - y1);
    const area = width * height;

    if (area > largestArea) {
      largestArea = area;
      selectedLabel = label;
    }
  }

  return selectedLabel;
}
// ตรวจจับสีจากคำบรรยายภาพ โดยเลือกเพียงสีเดียว
function detectColor(text: string): string {
  const value = text.toLowerCase();

  const colors: Array<[RegExp, string]> = [
    [/\bpink\b/, "ชมพู"],
    [/\bred\b/, "แดง"],
    [/\bblue\b/, "น้ำเงิน/ฟ้า"],
    [/\bblack\b/, "ดำ"],
    [/\bwhite\b/, "ขาว"],
    [/\bpurple\b/, "ม่วง"],
    [/\byellow\b/, "เหลือง"],
    [/\bgreen\b/, "เขียว"],
    [/\bgray\b|\bgrey\b/, "เทา"],
    [/\bbrown\b/, "น้ำตาล"],
    [/\bgold\b/, "ทอง"],
    [/\bsilver\b/, "เงิน"],
    [/\borange\b/, "ส้ม"],
  ];

  const foundColors = colors
    .map(([pattern, color]) => {
      const match = pattern.exec(value);

      if (!match || match.index === undefined) {
        return null;
      }

      return {
        color,
        position: match.index,
      };
    })
    .filter(
      (
        item,
      ): item is {
        color: string;
        position: number;
      } => item !== null,
    )
    .sort((a, b) => a.position - b.position);

  return foundColors[0]?.color ?? "";
}

export default function FlorenceTestPage() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");

  const [loadingModel, setLoadingModel] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);

  const [status, setStatus] = useState(
    "เลือกรูปภาพเพื่อเริ่มทดสอบ",
  );

  const [form, setForm] = useState<ItemForm>(EMPTY_FORM);

  const [caption, setCaption] = useState("");
  const [detection, setDetection] = useState("");

  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  const moduleRef = useRef<TransformersModule | null>(null);
  const modelRef = useRef<FlorenceModel | null>(null);
  const processorRef = useRef<FlorenceProcessor | null>(null);
  const tokenizerRef = useRef<FlorenceTokenizer | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function updateField(field: keyof ItemForm, value: string) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));

    setConfirmed(false);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;

    setError("");
    setCaption("");
    setDetection("");
    setForm(EMPTY_FORM);
    setConfirmed(false);

    if (!selected) {
      setFile(null);
      setPreviewUrl("");
      return;
    }

    if (
      !["image/jpeg", "image/png", "image/webp"].includes(
        selected.type,
      )
    ) {
      setError("กรุณาเลือกไฟล์ JPG, PNG หรือ WEBP เท่านั้น");
      event.target.value = "";
      return;
    }

    if (selected.size > 5 * 1024 * 1024) {
      setError("รูปภาพต้องมีขนาดไม่เกิน 5 MB");
      event.target.value = "";
      return;
    }

    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
    setStatus("เลือกรูปภาพแล้ว พร้อมโหลดโมเดล");
  }

  async function loadFlorence() {
    if (
      modelRef.current &&
      processorRef.current &&
      tokenizerRef.current
    ) {
      setStatus("Florence-2 พร้อมใช้งานแล้ว");
      return;
    }

    setLoadingModel(true);
    setError("");

    setStatus(
      "กำลังโหลด Florence-2 จากไฟล์ภายใน public/models/florence2 ...",
    );

    try {
      const transformers = await import("@huggingface/transformers");

      moduleRef.current = transformers;

      transformers.env.allowRemoteModels = false;
      transformers.env.allowLocalModels = true;
      transformers.env.localModelPath = "/models/";

      if (
        !(
          typeof navigator !== "undefined" &&
          "gpu" in navigator
        )
      ) {
        throw new Error(
          "เบราว์เซอร์นี้ยังไม่รองรับ WebGPU กรุณาใช้ Chrome หรือ Edge รุ่นใหม่บนคอมพิวเตอร์",
        );
      }

      const [model, processor, tokenizer] = await Promise.all([
        transformers.Florence2ForConditionalGeneration.from_pretrained(
          MODEL_ID,
          {
            device: "webgpu",
            dtype: {
              embed_tokens: "fp16",
              vision_encoder: "fp16",
              encoder_model: "q4",
              decoder_model_merged: "q4",
            },
          },
        ),

        transformers.AutoProcessor.from_pretrained(MODEL_ID),

        transformers.AutoTokenizer.from_pretrained(MODEL_ID),
      ]);

      modelRef.current = model;
      processorRef.current = processor;
      tokenizerRef.current = tokenizer;

      setStatus("โหลด Florence-2 สำเร็จ พร้อมวิเคราะห์ภาพ");
    } catch (loadError) {
      console.error("Florence-2 load error:", loadError);

      setError(
        `โหลดโมเดลไม่สำเร็จ: ${
          loadError instanceof Error
            ? loadError.message
            : "ไม่ทราบสาเหตุ"
        }`,
      );

      setStatus("โหลดโมเดลไม่สำเร็จ");
    } finally {
      setLoadingModel(false);
    }
  }

  async function runTask(
    image: InstanceType<TransformersModule["RawImage"]>,
    task: string,
    maxNewTokens: number,
  ): Promise<TaskResult> {
    const model = modelRef.current;
    const processor = processorRef.current;
    const tokenizer = tokenizerRef.current;

    if (!model || !processor || !tokenizer) {
      throw new Error("Florence-2 ยังไม่พร้อม");
    }

    const florenceProcessor =
      processor as FlorenceProcessorWithTasks;

    const prompts = florenceProcessor.construct_prompts(task);

    const visionInputs = await processor(image);
    const textInputs = tokenizer(prompts);

    const generatedIds = await model.generate({
      ...textInputs,
      ...visionInputs,
      max_new_tokens: maxNewTokens,
    });

    const generatedText = tokenizer.batch_decode(
      generatedIds as Parameters<
        typeof tokenizer.batch_decode
      >[0],
      {
        skip_special_tokens: false,
      },
    )[0];

    if (!generatedText) {
      throw new Error(
        "Florence-2 ไม่สามารถสร้างข้อความได้",
      );
    }

    return florenceProcessor.post_process_generation(
      generatedText,
      task,
      image.size,
    );
  }

  async function analyzeImage() {
    if (!file) {
      setError("กรุณาเลือกรูปภาพก่อน");
      return;
    }

    if (
      !modelRef.current ||
      !processorRef.current ||
      !tokenizerRef.current
    ) {
      await loadFlorence();
    }

    if (
      !modelRef.current ||
      !processorRef.current ||
      !tokenizerRef.current ||
      !moduleRef.current
    ) {
      setError(
        "โมเดลยังไม่พร้อม กรุณากดโหลดโมเดลอีกครั้ง",
      );
      return;
    }

    setAnalyzing(true);
    setError("");
    setForm(EMPTY_FORM);
    setConfirmed(false);

    setStatus(
      "กำลังวิเคราะห์ชื่อ ประเภท และสีด้วย Florence-2...",
    );

    try {
      const image =
        await moduleRef.current.RawImage.fromBlob(file);
        console.log("ORIGINAL IMAGE SIZE:", image.size);

      // งานที่ 1: สร้างคำบรรยายภาพ
      const captionResult = await runTask(
        image,
        "<MORE_DETAILED_CAPTION>",
        128,
      );

      // งานที่ 2: ตรวจจับวัตถุในภาพ
const detectionResult = await runTask(
  image,
  "<OD>",
  128,
);

// แสดงผลตรวจจับวัตถุดิบทั้งหมดจาก Florence-2
const odData = detectionResult["<OD>"];

console.log("========== OD JSON START ==========");
console.log(JSON.stringify(odData, null, 2));
console.log("========== OD JSON END ==========");
      

      // อ่านคำบรรยายภาพ
const captionText = asText(
  captionResult["<MORE_DETAILED_CAPTION>"],
);

// อ่านผลตรวจจับวัตถุ
const odResult = detectionResult["<OD>"];

const detectionText = asText(odResult);

// เลือกวัตถุหลักจากกรอบที่มีพื้นที่ใหญ่ที่สุด
const primaryLabel = getPrimaryDetectedLabel(odResult);

// แสดงผลใน Console สำหรับตรวจสอบ
console.log("FLORENCE CAPTION:", captionText);
console.log("FLORENCE ALL OBJECTS:", detectionText);
console.log("FLORENCE PRIMARY OBJECT:", primaryLabel);

// ตรวจสอบว่ามีผลวิเคราะห์หรือไม่
if (!captionText && !detectionText) {
  throw new Error(
    "โมเดลไม่ส่งผลวิเคราะห์กลับมา กรุณาลองรูปอื่น",
  );
}

// ใช้ชื่อวัตถุหลักจาก OD ก่อน
let identified = detectCategory(primaryLabel);

// ถ้าไม่รู้จักชื่อจาก OD ให้ลองใช้คำบรรยายภาพ
if (!identified.name) {
  identified = detectCategory(captionText);
}

// ตรวจจับสีจากคำบรรยายภาพ
const color = detectColor(captionText);

// แสดงผลวิเคราะห์บนหน้าเว็บ
setCaption(captionText);
setDetection(detectionText);

// เติมข้อมูลลงแบบฟอร์ม
setForm({
  name: identified.name,
  category: identified.category,
  color,

  // ให้ผู้ใช้กรอกเอง
  brand: "",
  description: "",
  features: "",
});
    } catch (analysisError) {
      console.error("Florence-2 analysis error:", analysisError);

      setError(
        analysisError instanceof Error
          ? analysisError.message
          : "เกิดข้อผิดพลาดระหว่างวิเคราะห์ภาพ",
      );

      setStatus("วิเคราะห์ภาพไม่สำเร็จ");
    } finally {
      setAnalyzing(false);
    }
  }

  function confirmForm() {
    if (!form.name.trim() || !form.category.trim()) {
      setError(
        "กรุณากรอกชื่อสิ่งของและประเภทสิ่งของก่อนยืนยัน",
      );
      return;
    }

    setError("");
    setConfirmed(true);

    setStatus(
      "ยืนยันข้อมูลสำหรับการทดสอบแล้ว (ยังไม่ได้บันทึกลงฐานข้อมูล)",
    );
  }

  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const labelClass =
    "mb-1 block text-sm font-medium text-gray-700";

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-5 sm:p-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold text-blue-700">
          LOCAL AI TEST
        </p>

        <h1 className="text-2xl font-bold">
          ทดสอบ Florence-2 – วิเคราะห์ข้อมูลสิ่งของ
        </h1>

        <p className="text-sm text-gray-600">
          ใช้ Florence-2 โมเดลเดียวช่วยวิเคราะห์ชื่อสิ่งของ
          ประเภท และสี ส่วนรายละเอียดอื่นให้ผู้ใช้กรอกเอง
        </p>
      </header>

      <section className="space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">
          1. เลือกรูปภาพสิ่งของ
        </h2>

        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          capture="environment"
          onChange={handleFileChange}
          disabled={loadingModel || analyzing}
          className="block w-full text-sm"
        />

        <p className="text-xs text-gray-500">
          รองรับ JPG, PNG, WEBP ขนาดไม่เกิน 5 MB
        </p>

        {previewUrl && (
          <div className="rounded-lg bg-gray-50 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="รูปภาพที่เลือก"
              className="mx-auto max-h-80 max-w-full rounded-lg object-contain"
            />

            <p className="mt-2 text-center text-xs text-gray-500">
              {file?.name}
            </p>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">
          2. โหลดและวิเคราะห์ด้วย Local AI
        </h2>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadFlorence}
            disabled={loadingModel || analyzing}
            className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {loadingModel
              ? "กำลังโหลดโมเดล..."
              : "โหลด Florence-2"}
          </button>

          <button
            type="button"
            onClick={analyzeImage}
            disabled={!file || loadingModel || analyzing}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {analyzing
              ? "กำลังวิเคราะห์..."
              : "วิเคราะห์ชื่อ ประเภท และสี"}
          </button>
        </div>

        <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">
          สถานะ: {status}
        </p>

        {error && (
          <pre className="whitespace-pre-wrap rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </pre>
        )}
      </section>

      {(caption || detection) && (
        <section className="space-y-4 rounded-xl border border-green-200 p-4">
          <div>
            <h2 className="font-semibold text-green-800">
              3. ข้อมูลสิ่งของที่แยกจากผลวิเคราะห์
            </h2>

            <p className="mt-1 text-xs text-gray-500">
              Florence-2 ช่วยเติมเฉพาะชื่อ ประเภท และสี
              ผู้ใช้สามารถตรวจสอบและแก้ไขได้
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass}>
                ชื่อสิ่งของ *
              </label>

              <input
                className={inputClass}
                value={form.name}
                onChange={(e) =>
                  updateField("name", e.target.value)
                }
                placeholder="เช่น แก้วน้ำ"
              />
            </div>

            <div>
              <label className={labelClass}>
                ประเภทสิ่งของ *
              </label>

              <input
                className={inputClass}
                value={form.category}
                onChange={(e) =>
                  updateField("category", e.target.value)
                }
                placeholder="เช่น ภาชนะใส่น้ำ"
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass}>สี</label>

              <input
                className={inputClass}
                value={form.color}
                onChange={(e) =>
                  updateField("color", e.target.value)
                }
                placeholder="เช่น ขาว"
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass}>
                ยี่ห้อ / รุ่น
              </label>

              <input
                className={inputClass}
                value={form.brand}
                onChange={(e) =>
                  updateField("brand", e.target.value)
                }
                placeholder="ผู้ใช้กรอกเอง"
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>
              รายละเอียด
            </label>

            <textarea
              className={inputClass}
              rows={3}
              value={form.description}
              onChange={(e) =>
                updateField("description", e.target.value)
              }
              placeholder="ผู้ใช้กรอกรายละเอียดของสิ่งของเอง"
            />
          </div>

          <div>
            <label className={labelClass}>
              ลักษณะเด่น / จุดสังเกต
            </label>

            <textarea
              className={inputClass}
              rows={3}
              value={form.features}
              onChange={(e) =>
                updateField("features", e.target.value)
              }
              placeholder="เช่น มีรอยขีดข่วน มีสติกเกอร์ หรือมีตำหนิตรงมุม"
            />
          </div>

          <button
            type="button"
            onClick={confirmForm}
            disabled={analyzing}
            className="rounded-lg bg-green-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            ยืนยันข้อมูลที่แก้ไขแล้ว
          </button>

          {confirmed && (
            <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
              ยืนยันข้อมูลแล้วสำหรับการทดสอบ
              แต่ยังไม่ได้บันทึกลงฐานข้อมูล
            </p>
          )}
        </section>
      )}

      {(caption || detection) && (
        <details className="rounded-xl border p-4">
          <summary className="cursor-pointer font-semibold">
            ดูผลดิบจาก Florence-2 (สำหรับตรวจสอบความแม่นยำ)
          </summary>

          <div className="mt-3 space-y-3 text-sm">
            <div>
              <p className="font-medium">
                คำบรรยายภาพ
              </p>

              <p className="whitespace-pre-wrap text-gray-700">
                {caption || "ไม่พบ"}
              </p>
            </div>

            <div>
              <p className="font-medium">
                วัตถุที่ตรวจจับได้
              </p>

              <p className="whitespace-pre-wrap text-gray-700">
                {detection || "ไม่พบ"}
              </p>
            </div>
          </div>
        </details>
      )}

      <section className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-semibold">หมายเหตุ</p>

        <p className="mt-1">
          หน้านี้เป็นหน้าทดสอบเท่านั้น ยังไม่เชื่อมฐานข้อมูลหรือระบบจับคู่
          Florence-2 เป็น Local AI ที่ช่วยวิเคราะห์ภาพ
          โดยระบบใช้กฎ TypeScript แปลงผลที่โมเดลส่งกลับมาเป็นชื่อ
          ประเภท และสี ส่วนยี่ห้อ รุ่น รายละเอียด
          และลักษณะเด่นให้ผู้ใช้กรอกเอง
          ผลวิเคราะห์อาจไม่ถูกต้องทั้งหมด
          โดยเฉพาะสีและประเภทของสิ่งของ
          จึงควรตรวจสอบกับภาพจริงก่อนยืนยัน
        </p>
      </section>
    </main>
  );
}
