"use client";

import { useEffect, useState } from "react";

type Result = { label: string; score: number };
type Classifier = (image: Blob, labels: string[]) => Promise<Result[]>;

type FeatureOption = { prompt: string; thai: string };
type FeatureGroup = {
  id: string;
  title: string;
  options: FeatureOption[];
};
type Subtype = {
  prompt: string;
  thai: string;
  // กำหนดคำบรรยายเฉพาะสำหรับสิ่งของที่แยกจากกันยาก
  promptVariants?: string[];
};
type Category = {
  prompt: string;
  thai: string;
  subtypes: Subtype[];
};
type Candidate = { category: Category; subtype: Subtype };
type ScoredSubtype = {
  category: Category;
  subtype: Subtype;
  score: number;
};
type ScoredFeature = {
  group: FeatureGroup;
  results: { option: FeatureOption; score: number }[];
};

let classifierPromise: Promise<Classifier> | null = null;

async function getClassifier(): Promise<Classifier> {
  if (!classifierPromise) {
    classifierPromise = (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");

      env.allowLocalModels = true;
      env.localModelPath = "/models/";
      env.allowRemoteModels = false;

      const model = await pipeline(
        "zero-shot-image-classification",
        "tinyclip",
        {
          dtype: "q8",
          device: "wasm",
        }
      );

      return model as unknown as Classifier;
    })();
  }

  try {
    return await classifierPromise;
  } catch (error) {
    classifierPromise = null;
    throw error;
  }
}

/*
 * รายการสิ่งของทั้งหมดที่ TinyCLIP ใช้เปรียบเทียบ
 * เพิ่มสิ่งของใหม่ได้โดยเพิ่ม { prompt, thai } ในหมวดที่เหมาะสม
 * prompt ใช้ภาษาอังกฤษเพื่อให้สอดคล้องกับข้อความที่โมเดลใช้เปรียบเทียบ
 */
const CATEGORIES: Category[] = [
  {
    prompt: "A photo of an electronic device or electronic accessory",
    thai: "อุปกรณ์อิเล็กทรอนิกส์",
    subtypes: [
      {
        prompt: "A photo of a smartphone",
        thai: "โทรศัพท์มือถือ",
        promptVariants: [
          "A real mobile phone device viewed from the back with its camera lenses visible",
          "A bare smartphone handset, showing the actual phone body and camera module",
          "A complete mobile phone, not an empty phone cover or phone case",
        ],
      },
      {
        prompt: "A photo of a smartphone with a protective case",
        thai: "โทรศัพท์มือถือพร้อมเคส",
        promptVariants: [
          "A complete working smartphone with a protective cover fitted around the phone",
          "A mobile phone device inside its protective case, with the camera module visible",
          "A smartphone handset wearing a phone case, not a separate empty case",
        ],
      },
      {
        prompt: "A photo of an empty protective mobile phone case with no phone inside",
        thai: "เคสโทรศัพท์",
        promptVariants: [
          "An empty phone case by itself, with no smartphone inside",
          "A detached protective phone cover, not a complete mobile phone",
          "A hollow smartphone case accessory without a phone or screen",
        ],
      },
      { prompt: "A photo of a tablet computer", thai: "แท็บเล็ต" },
      { prompt: "A photo of a laptop computer", thai: "คอมพิวเตอร์โน้ตบุ๊ก" },
      { prompt: "A photo of a desktop computer monitor", thai: "จอคอมพิวเตอร์" },
      { prompt: "A photo of wireless headphones", thai: "หูฟัง" },
      { prompt: "A photo of wireless earbuds", thai: "หูฟังไร้สาย" },
      { prompt: "A photo of a smartwatch", thai: "นาฬิกาอัจฉริยะ" },
      { prompt: "A photo of a wristwatch", thai: "นาฬิกาข้อมือ" },
      { prompt: "A photo of a computer mouse", thai: "เมาส์คอมพิวเตอร์" },
      { prompt: "A photo of a computer keyboard", thai: "คีย์บอร์ด" },
      { prompt: "A photo of a power bank", thai: "พาวเวอร์แบงก์" },
      { prompt: "A photo of a phone charger", thai: "ที่ชาร์จแบตเตอรี่" },
      { prompt: "A photo of a USB cable", thai: "สาย USB" },
      { prompt: "A photo of a charging cable", thai: "สายชาร์จ" },
      { prompt: "A photo of a USB flash drive", thai: "แฟลชไดรฟ์" },
      { prompt: "A photo of a portable speaker", thai: "ลำโพงพกพา" },
      { prompt: "A photo of a digital camera", thai: "กล้องถ่ายรูป" },
      { prompt: "A photo of a game controller", thai: "จอยเกม" },
      { prompt: "A photo of an electrical adapter", thai: "อะแดปเตอร์" },
      { prompt: "A photo of a tablet protective case", thai: "เคสแท็บเล็ต" },
      { prompt: "A photo of a laptop charger", thai: "ที่ชาร์จโน้ตบุ๊ก" },
      { prompt: "A photo of a wireless earbud charging case", thai: "กล่องชาร์จหูฟังไร้สาย" },
      { prompt: "A photo of a portable game console", thai: "เครื่องเล่นเกมพกพา" },
      { prompt: "A photo of a television remote control", thai: "รีโมตโทรทัศน์" },
    ],
  },
  {
    prompt: "A photo of a bag or personal carrying case",
    thai: "กระเป๋า",
    subtypes: [
      { prompt: "A photo of a wallet", thai: "กระเป๋าสตางค์" },
      { prompt: "A photo of a handbag", thai: "กระเป๋าถือ" },
      { prompt: "A photo of a shoulder bag", thai: "กระเป๋าสะพาย" },
      { prompt: "A photo of a backpack", thai: "กระเป๋าเป้" },
      { prompt: "A photo of a school bag", thai: "กระเป๋านักเรียน" },
      { prompt: "A photo of a coin purse", thai: "กระเป๋าใส่เหรียญ" },
      { prompt: "A photo of a suitcase", thai: "กระเป๋าเดินทาง" },
      { prompt: "A photo of a laptop bag", thai: "กระเป๋าใส่โน้ตบุ๊ก" },
      { prompt: "A photo of a shopping bag", thai: "ถุงช้อปปิ้ง" },
      { prompt: "A photo of a pencil pouch", thai: "กระเป๋าดินสอ" },
      { prompt: "A photo of a card holder wallet", thai: "ซองใส่บัตร" },
      { prompt: "A photo of a drawstring bag", thai: "ถุงหูรูด" },
      { prompt: "A photo of a waist bag", thai: "กระเป๋าคาดเอว" },
    ],
  },
  {
    prompt: "A photo of jewelry or a personal accessory",
    thai: "เครื่องประดับและของใช้ส่วนตัว",
    subtypes: [
      { prompt: "A photo of a ring", thai: "แหวน" },
      { prompt: "A photo of a necklace", thai: "สร้อยคอ" },
      { prompt: "A photo of a bracelet", thai: "สร้อยข้อมือ" },
      { prompt: "A photo of earrings", thai: "ต่างหู" },
      { prompt: "A photo of eyeglasses", thai: "แว่นสายตา" },
      { prompt: "A photo of sunglasses", thai: "แว่นกันแดด" },
      { prompt: "A photo of a hair clip", thai: "กิ๊บติดผม" },
      { prompt: "A photo of a hair band", thai: "ที่คาดผม" },
      { prompt: "A photo of a hair tie", thai: "ยางรัดผม" },
      { prompt: "A photo of a watch band", thai: "สายรัดนาฬิกา" },
      { prompt: "A photo of a belt", thai: "เข็มขัด" },
      { prompt: "A photo of a keychain", thai: "พวงกุญแจ" },
    ],
  },
  {
    prompt: "A photo of stationery, books or school supplies",
    thai: "เครื่องเขียนและหนังสือ",
    subtypes: [
      { prompt: "A photo of a book", thai: "หนังสือ" },
      { prompt: "A photo of a notebook", thai: "สมุด" },
      { prompt: "A photo of a pen", thai: "ปากกา" },
      { prompt: "A photo of a pencil", thai: "ดินสอ" },
      { prompt: "A photo of a pencil case", thai: "กล่องดินสอ" },
      { prompt: "A photo of a ruler", thai: "ไม้บรรทัด" },
      { prompt: "A photo of a document folder", thai: "แฟ้มเอกสาร" },
      { prompt: "A photo of a calculator", thai: "เครื่องคิดเลข" },
      { prompt: "A photo of a stapler", thai: "เครื่องเย็บกระดาษ" },
      { prompt: "A photo of a pair of scissors", thai: "กรรไกร" },
      { prompt: "A photo of an eraser", thai: "ยางลบ" },
      { prompt: "A photo of a marker pen", thai: "ปากกาเมจิก" },
      { prompt: "A photo of a highlighter pen", thai: "ปากกาเน้นข้อความ" },
      { prompt: "A photo of a glue stick", thai: "กาวแท่ง" },
    ],
  },
  {
    prompt: "A photo of a household item or everyday object",
    thai: "ของใช้ทั่วไป",
    subtypes: [
      { prompt: "A photo of a water bottle", thai: "ขวดน้ำ" },
      { prompt: "A photo of a drinking glass", thai: "แก้วน้ำ" },
      { prompt: "A photo of a ceramic mug with a handle", thai: "แก้วมัคมีหูจับ" },
      { prompt: "A photo of a lunch box", thai: "กล่องข้าว" },
      { prompt: "A photo of an umbrella", thai: "ร่ม" },
      { prompt: "A photo of shoes", thai: "รองเท้า" },
      { prompt: "A photo of sandals", thai: "รองเท้าแตะ" },
      { prompt: "A photo of a hat", thai: "หมวก" },
      { prompt: "A photo of a shirt", thai: "เสื้อ" },
      { prompt: "A photo of a jacket", thai: "เสื้อแจ็กเก็ต" },
      { prompt: "A photo of socks", thai: "ถุงเท้า" },
      { prompt: "A photo of a towel", thai: "ผ้าเช็ดตัว" },
      { prompt: "A photo of a pillow", thai: "หมอน" },
      { prompt: "A photo of a food container", thai: "กล่องใส่อาหาร" },
      { prompt: "A photo of a reusable shopping tote", thai: "ถุงผ้า" },
      { prompt: "A photo of a hand fan", thai: "พัดลมมือถือ" },
      { prompt: "A photo of a flashlight", thai: "ไฟฉาย" },
      { prompt: "A photo of a thermos bottle", thai: "กระบอกเก็บอุณหภูมิ" },
    ],
  },
  {
    prompt: "A photo of keys or small tools",
    thai: "กุญแจและเครื่องมือ",
    subtypes: [
      { prompt: "A photo of a single metal key", thai: "กุญแจ" },
      { prompt: "A photo of a set of keys on a key ring", thai: "พวงกุญแจหลายดอก" },
      { prompt: "A photo of a small hand tool", thai: "เครื่องมือช่าง" },
      { prompt: "A photo of a screwdriver", thai: "ไขควง" },
      { prompt: "A photo of pliers", thai: "คีม" },
      { prompt: "A photo of a tape measure", thai: "ตลับเมตร" },
      { prompt: "A photo of a small flashlight", thai: "ไฟฉายขนาดเล็ก" },
      { prompt: "A photo of a wrench", thai: "ประแจ" },
    ],
  },
  {
    prompt: "A photo of cosmetics or personal care products",
    thai: "เครื่องสำอางและของใช้ส่วนตัว",
    subtypes: [
      { prompt: "A photo of a lipstick", thai: "ลิปสติก" },
      { prompt: "A photo of a makeup compact powder case", thai: "ตลับแป้ง" },
      { prompt: "A photo of a perfume bottle", thai: "น้ำหอม" },
      { prompt: "A photo of a cosmetic makeup pouch", thai: "กระเป๋าเครื่องสำอาง" },
      { prompt: "A photo of a hair comb", thai: "หวี" },
      { prompt: "A photo of a hairbrush", thai: "แปรงหวีผม" },
      { prompt: "A photo of a toothbrush", thai: "แปรงสีฟัน" },
      { prompt: "A photo of a hand mirror", thai: "กระจกพกพา" },
    ],
  },
  {
    prompt: "A photo of a card, identity document or paper document",
    thai: "บัตรและเอกสาร",
    subtypes: [
      { prompt: "A photo of an identification card", thai: "บัตรประจำตัวประชาชน" },
      { prompt: "A photo of a bank card", thai: "บัตรธนาคาร" },
      { prompt: "A photo of a student ID card", thai: "บัตรนักศึกษา" },
      { prompt: "A photo of a driver's license", thai: "ใบขับขี่" },
      { prompt: "A photo of a paper document", thai: "เอกสาร" },
      { prompt: "A photo of an envelope", thai: "ซองเอกสาร" },
    ],
  },
  {
    prompt: "A photo of a toy, game or sports item",
    thai: "ของเล่นและอุปกรณ์กีฬา",
    subtypes: [
      { prompt: "A photo of a stuffed animal toy", thai: "ตุ๊กตาผ้า" },
      { prompt: "A photo of a toy car", thai: "รถของเล่น" },
      { prompt: "A photo of a ball", thai: "ลูกบอล" },
      { prompt: "A photo of a badminton racket", thai: "ไม้แบดมินตัน" },
      { prompt: "A photo of a water sports bottle", thai: "กระบอกน้ำกีฬา" },
      { prompt: "A photo of a jump rope", thai: "เชือกกระโดด" },
    ],
  },
  {
    prompt: "A photo of kitchenware or a household utensil",
    thai: "อุปกรณ์ครัว",
    subtypes: [
      { prompt: "A photo of a spoon", thai: "ช้อน" },
      { prompt: "A photo of a fork", thai: "ส้อม" },
      { prompt: "A photo of a plate", thai: "จาน" },
      { prompt: "A photo of a bowl", thai: "ชาม" },
      { prompt: "A photo of a cooking pan", thai: "กระทะ" },
      { prompt: "A photo of a thermos flask", thai: "กระติกน้ำร้อน" },
    ],
  },
];

const PHONE_FEATURE_GROUPS: FeatureGroup[] = [
  {
    id: "case-color",
    title: "สีของเคสโทรศัพท์",
    options: [
      { prompt: "The protective phone case is black", thai: "เคสสีดำ" },
      { prompt: "The protective phone case is white", thai: "เคสสีขาว" },
      { prompt: "The protective phone case is pink", thai: "เคสสีชมพู" },
      { prompt: "The protective phone case is blue", thai: "เคสสีฟ้าหรือสีน้ำเงิน" },
      { prompt: "The protective phone case is red", thai: "เคสสีแดง" },
      { prompt: "The protective phone case is purple", thai: "เคสสีม่วง" },
      { prompt: "The protective phone case is green", thai: "เคสสีเขียว" },
      { prompt: "The protective phone case is transparent", thai: "เคสใส" },
      { prompt: "The protective phone case has multiple colors", thai: "เคสหลายสี" },
    ],
  },
  {
    id: "case-edge",
    title: "สีขอบเคสโทรศัพท์",
    options: [
      { prompt: "The phone case has pink edges", thai: "ขอบเคสสีชมพู" },
      { prompt: "The phone case has black edges", thai: "ขอบเคสสีดำ" },
      { prompt: "The phone case has white edges", thai: "ขอบเคสสีขาว" },
      { prompt: "The phone case has transparent edges", thai: "ขอบเคสใส" },
      { prompt: "The phone case has blue edges", thai: "ขอบเคสสีน้ำเงิน" },
      { prompt: "The phone case has the same color edges as its back", thai: "ขอบสีเดียวกับด้านหลัง" },
    ],
  },
  {
    id: "case-back",
    title: "ลักษณะด้านหลังเคส",
    options: [
      { prompt: "The back of the phone case has a circular ring holder", thai: "มีวงแหวนสำหรับจับด้านหลัง" },
      { prompt: "The back of the phone case has a circular magnetic ring", thai: "มีวงแหวนแม่เหล็กด้านหลัง" },
      { prompt: "The back of the phone case has a pop socket grip", thai: "มีที่จับแบบ PopSocket" },
      { prompt: "The back of the phone case has a printed pattern", thai: "มีลวดลายด้านหลัง" },
      { prompt: "The back of the phone case is plain without accessories", thai: "ด้านหลังเรียบ ไม่มีอุปกรณ์เสริม" },
      { prompt: "The back of the phone case has a decorative design", thai: "มีลวดลายตกแต่ง" },
    ],
  },
];

const GENERAL_COLOR_GROUP: FeatureGroup = {
  id: "main-color",
  title: "สีหลักของสิ่งของ",
  options: [
    { prompt: "The main object is predominantly black", thai: "สีดำ" },
    { prompt: "The main object is predominantly white", thai: "สีขาว" },
    { prompt: "The main object is predominantly pink", thai: "สีชมพู" },
    { prompt: "The main object is predominantly blue", thai: "สีฟ้าหรือสีน้ำเงิน" },
    { prompt: "The main object is predominantly red", thai: "สีแดง" },
    { prompt: "The main object is predominantly green", thai: "สีเขียว" },
    { prompt: "The main object is predominantly purple", thai: "สีม่วง" },
    { prompt: "The main object is predominantly yellow", thai: "สีเหลือง" },
    { prompt: "The main object is predominantly brown", thai: "สีน้ำตาล" },
    { prompt: "The main object is predominantly gray", thai: "สีเทา" },
    { prompt: "The main object has multiple colors", thai: "หลายสี" },
  ],
};

function getFeatureGroups(subtype: Subtype): FeatureGroup[] {
  // วิเคราะห์สีเคสและลักษณะด้านหลังเฉพาะเมื่อเป็นเคสจริงหรือโทรศัพท์ที่ใส่เคส
  // หากเป็นโทรศัพท์เปล่า ไม่ควรถามสี/ลวดลายของเคส เพราะจะทำให้ผลสับสน
  if (
    subtype.thai === "โทรศัพท์มือถือพร้อมเคส" ||
    subtype.thai === "เคสโทรศัพท์"
  ) {
    return [GENERAL_COLOR_GROUP, ...PHONE_FEATURE_GROUPS];
  }
  return [GENERAL_COLOR_GROUP];
}

/*
 * สร้างคำบรรยาย 4 รูปแบบต่อสิ่งของ เพื่อให้โมเดลไม่ได้ตัดสินจากประโยคเดียว
 * ทุกสิ่งของได้จำนวน prompt เท่ากัน เพื่อไม่ให้รายการใดได้เปรียบจากจำนวนข้อความ
 * หมายเหตุ: prompt ที่หลากหลายช่วยทดสอบมุมมองต่างกัน แต่ไม่ได้รับประกันความถูกต้อง
 */
function getPrompts(subtype: Subtype): string[] {
  // ใช้ prompt ที่เขียนเฉพาะสำหรับโทรศัพท์/เคส เพื่อแยกตัวเครื่องออกจากอุปกรณ์เสริม
  if (subtype.promptVariants?.length) {
    return [subtype.prompt, ...subtype.promptVariants];
  }

  const objectName = subtype.prompt.replace(/^A photo of /i, "");
  return [
    subtype.prompt,
    `A clear photo of ${objectName}`,
    `A close-up photo of ${objectName}`,
    `A single ${objectName} shown clearly in a photo`,
  ];
}

/*
 * ใช้ค่าเฉลี่ยของ 2 prompt ที่ได้คะแนนสูงสุด แทนการใช้คะแนนสูงสุดเพียงประโยคเดียว
 * ช่วยลดผลกระทบจาก prompt บางประโยคที่บังเอิญได้คะแนนสูงผิดปกติ
 */
function averageTopTwo(values: number[]): number {
  const top = [...values].sort((a, b) => b - a).slice(0, 2);
  if (top.length === 0) return 0;
  return top.reduce((sum, value) => sum + value, 0) / top.length;
}

export default function AITestPage() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");

  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [subtypeResults, setSubtypeResults] = useState<ScoredSubtype[]>([]);
  const [selectedSubtype, setSelectedSubtype] = useState<Subtype | null>(null);
  const [manualOther, setManualOther] = useState(false);

  const [featureResults, setFeatureResults] = useState<ScoredFeature[]>([]);
  const [selectedFeatures, setSelectedFeatures] = useState<Record<string, string>>({});
  const [itemName, setItemName] = useState("");
  const [extraDetails, setExtraDetails] = useState("");

  const [confirmed, setConfirmed] = useState(false);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function runFeatureAnalysis(imageFile: File, subtype: Subtype) {
    const classifier = await getClassifier();
    const groups = getFeatureGroups(subtype);
    const results: ScoredFeature[] = [];
    const selections: Record<string, string> = {};

    for (let i = 0; i < groups.length; i++) {
      const group = groups[i];
      setStatus(`กำลังวิเคราะห์${group.title} (${i + 1}/${groups.length})`);

      const output = await classifier(
        imageFile,
        group.options.map((option) => option.prompt)
      );

      const sorted = output
        .map((result) => ({
          option: group.options.find((option) => option.prompt === result.label),
          score: result.score,
        }))
        .filter(
          (item): item is { option: FeatureOption; score: number } =>
            Boolean(item.option)
        )
        .sort((a, b) => b.score - a.score);

      if (sorted.length > 0) {
        results.push({ group, results: sorted });
        selections[group.id] = sorted[0].option.thai;
      }
    }

    setFeatureResults(results);
    setSelectedFeatures(selections);
  }

  async function runAllObjectClassification(imageFile: File) {
    const classifier = await getClassifier();
    const candidates: Candidate[] = CATEGORIES.flatMap((category) =>
      category.subtypes.map((subtype) => ({ category, subtype }))
    );

    const promptToCandidate = new Map<string, Candidate>();
    const allPrompts: string[] = [];

    for (const candidate of candidates) {
      for (const prompt of getPrompts(candidate.subtype)) {
        promptToCandidate.set(prompt, candidate);
        allPrompts.push(prompt);
      }
    }

    setStatus(`กำลังเปรียบเทียบภาพกับสิ่งของทั้งหมด ${candidates.length} ชนิด...`);
    const output = await classifier(imageFile, allPrompts);

    const scoresBySubtype = new Map<string, {
      candidate: Candidate;
      scores: number[];
    }>();

    for (const result of output) {
      const candidate = promptToCandidate.get(result.label);
      if (!candidate) continue;

      const key = candidate.subtype.prompt;
      const current = scoresBySubtype.get(key) ?? {
        candidate,
        scores: [],
      };
      current.scores.push(result.score);
      scoresBySubtype.set(key, current);
    }

    const ranked: ScoredSubtype[] = Array.from(scoresBySubtype.values())
      .map(({ candidate, scores }) => ({
        category: candidate.category,
        subtype: candidate.subtype,
        score: averageTopTwo(scores),
      }))
      .sort((a, b) => b.score - a.score);

    if (ranked.length === 0) {
      throw new Error("TinyCLIP ไม่สามารถจัดอันดับชื่อสิ่งของได้");
    }

    setSubtypeResults(ranked);

    const best = ranked[0];
    setSelectedCategory(best.category);
    setSelectedSubtype(best.subtype);
    setManualOther(false);
    setItemName(best.subtype.thai);

    await runFeatureAnalysis(imageFile, best.subtype);
    setStatus("วิเคราะห์เสร็จแล้ว กรุณาตรวจสอบและแก้ไขข้อมูลให้ตรงกับสิ่งของจริง");
  }

  async function handleImageChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) return;

    if (!selectedFile.type.startsWith("image/")) {
      setStatus("กรุณาเลือกไฟล์รูปภาพ");
      return;
    }
    if (selectedFile.size > 5 * 1024 * 1024) {
      setStatus("รูปภาพต้องมีขนาดไม่เกิน 5 MB");
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const newUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(newUrl);
    setFile(selectedFile);

    setSelectedCategory(null);
    setSubtypeResults([]);
    setSelectedSubtype(null);
    setManualOther(false);
    setFeatureResults([]);
    setSelectedFeatures({});
    setItemName("");
    setExtraDetails("");
    setConfirmed(false);
    setLoading(true);

    try {
      setStatus("กำลังโหลด TinyCLIP Local AI...");
      await runAllObjectClassification(selectedFile);
    } catch (error) {
      console.error(error);
      setStatus(
        error instanceof Error
          ? `เกิดข้อผิดพลาด: ${error.message}`
          : "เกิดข้อผิดพลาดในการวิเคราะห์"
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSubtypeChange(item: ScoredSubtype) {
    if (!file || loading) return;

    setSelectedCategory(item.category);
    setSelectedSubtype(item.subtype);
    setManualOther(false);
    setItemName(item.subtype.thai);
    setFeatureResults([]);
    setSelectedFeatures({});
    setConfirmed(false);
    setLoading(true);

    try {
      await runFeatureAnalysis(file, item.subtype);
      setStatus("วิเคราะห์ลักษณะเฉพาะเสร็จแล้ว");
    } catch (error) {
      console.error(error);
      setStatus(error instanceof Error ? error.message : "วิเคราะห์ไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }

  function chooseOther() {
    setSelectedCategory(null);
    setSelectedSubtype(null);
    setManualOther(true);
    setItemName("");
    setFeatureResults([]);
    setSelectedFeatures({});
    setConfirmed(false);
    setStatus("เลือกอื่น ๆ แล้ว กรุณาพิมพ์ชื่อสิ่งของด้วยตนเอง");
  }

  async function analyzeManualOther() {
    if (!file || !itemName.trim() || loading) return;
    setLoading(true);
    setConfirmed(false);
    try {
      /*
       * กรณีชื่อไม่อยู่ในรายการ เราไม่ให้โมเดลเดาชื่อขึ้นมาเอง
       * แต่ให้ผู้ใช้ระบุชื่อ แล้ววิเคราะห์สีทั่วไปจากภาพ
       */
      await runFeatureAnalysis(file, {
        prompt: "A photo of an object",
        thai: "สิ่งของอื่น ๆ",
      });
      setStatus("วิเคราะห์สีแล้ว กรุณาตรวจสอบชื่อและรายละเอียดด้วยตนเอง");
    } catch (error) {
      console.error(error);
      setStatus(error instanceof Error ? error.message : "วิเคราะห์ไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }

  function confirmResult() {
    if (!itemName.trim()) {
      setStatus("กรุณาระบุชื่อสิ่งของก่อนยืนยัน");
      return;
    }
    if (featureResults.length === 0) {
      setStatus("กรุณารอให้การวิเคราะห์ลักษณะเฉพาะเสร็จก่อน");
      return;
    }
    setConfirmed(true);
    setStatus("ยืนยันผลการวิเคราะห์แล้ว");
  }

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-bold">ทดสอบ Local AI - ตามหาของ</h1>
        <p className="mt-2 text-sm text-gray-600">
          วิเคราะห์ด้วย TinyCLIP ที่จัดเก็บในโปรเจกต์ ผู้ใช้ตรวจสอบและแก้ไขผลก่อนยืนยันได้
        </p>
      </header>

      <section className="rounded-xl border p-4">
        <h2 className="mb-3 font-semibold">1. ถ่ายหรือเลือกรูปภาพ</h2>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleImageChange}
          disabled={loading}
          className="block w-full text-sm"
        />
        <div className="mt-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">
          <p className="font-semibold">คำแนะนำเพื่อช่วยให้ผลดีขึ้น</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>ถ่ายสิ่งของที่ต้องการแจ้งเพียง 1 ชิ้น</li>
            <li>ให้เห็นสิ่งของชัดเจนและครบทั้งชิ้น</li>
            <li>ใช้แสงสว่างเพียงพอ ไม่ย้อนแสง</li>
            <li>วางสิ่งของบนพื้นหลังเรียบ ลดสิ่งรบกวน</li>
            <li>ถ้าเป็นโทรศัพท์ ให้ถ่ายตัวเครื่องด้านหลัง โดยให้เห็นเลนส์กล้องและขอบตัวเครื่องชัดเจน</li>
            <li>ถ้าไม่ได้ใส่เคส ให้ถ่ายตัวเครื่องเปล่า และอย่าวางเคสแยกอยู่ในภาพเดียวกัน</li>
          </ul>
        </div>
      </section>

      {previewUrl && (
        <section className="rounded-xl border p-4">
          <h2 className="mb-3 font-semibold">2. รูปภาพที่เลือก</h2>
          <img
            src={previewUrl}
            alt="รูปภาพสิ่งของ"
            className="mx-auto max-h-80 w-auto max-w-full rounded-lg object-contain"
          />
          <p className="mt-2 text-center text-xs text-gray-500">{file?.name}</p>
        </section>
      )}

      {loading && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
          <p className="font-medium text-blue-800">กำลังวิเคราะห์ด้วย TinyCLIP</p>
          <p className="mt-1 text-sm text-blue-700">{status}</p>
          <p className="mt-2 text-xs text-blue-600">กรุณารอสักครู่ อย่าปิดหน้านี้</p>
        </div>
      )}
      {!loading && status && (
        <p className="break-words rounded-lg bg-gray-100 p-3 text-sm">{status}</p>
      )}

      {subtypeResults.length > 0 && (
        <section className="space-y-3 rounded-xl border p-4">
          <h2 className="font-semibold">3. ชื่อสิ่งของที่ TinyCLIP คิดว่าใกล้เคียง</h2>
          <p className="text-xs text-gray-500">
            ระบบเปรียบเทียบภาพกับคำบรรยายของสิ่งของ โดยใช้คำบรรยายเฉพาะเพื่อแยกโทรศัพท์ทั้งเครื่องออกจากเคสเปล่า
            และแสดง 5 อันดับแรก คุณสามารถเลือกชื่อที่ตรงที่สุดหรือพิมพ์ชื่อใหม่ได้
            คะแนนเป็นความคล้ายคลึงเมื่อเทียบกับตัวเลือกชุดนี้ ไม่ใช่เปอร์เซ็นต์ความถูกต้อง
          </p>
          {subtypeResults.slice(0, 5).map((item) => (
            <label
              key={item.subtype.prompt}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3 ${
                selectedSubtype?.prompt === item.subtype.prompt && !manualOther
                  ? "border-blue-500 bg-blue-50"
                  : ""
              }`}
            >
              <span className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="subtype"
                  checked={
                    selectedSubtype?.prompt === item.subtype.prompt && !manualOther
                  }
                  disabled={loading}
                  onChange={() => handleSubtypeChange(item)}
                />
                <span>
                  <span className="block font-medium">{item.subtype.thai}</span>
                  <span className="block text-xs text-gray-500">{item.category.thai}</span>
                </span>
              </span>
              <strong className="text-sm tabular-nums">
                {(item.score * 100).toFixed(2)}%
              </strong>
            </label>
          ))}

          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed p-3 text-sm">
            <input
              type="radio"
              name="subtype"
              checked={manualOther}
              disabled={loading}
              onChange={chooseOther}
            />
            ไม่พบชื่อสิ่งของที่ตรง / เป็นสิ่งของอื่น ๆ
          </label>

          <div className="space-y-2">
            <label className="block text-sm font-medium">ชื่อสิ่งของที่ถูกต้อง</label>
            <input
              type="text"
              value={itemName}
              onChange={(event) => {
                setItemName(event.target.value);
                setConfirmed(false);
              }}
              placeholder="เช่น โทรศัพท์มือถือ กระเป๋าสตางค์ ตุ๊กตา"
              disabled={loading}
              className="w-full rounded-lg border p-3 text-sm"
            />
            {manualOther && (
              <button
                type="button"
                onClick={analyzeManualOther}
                disabled={loading || !itemName.trim()}
                className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50"
              >
                วิเคราะห์สีของสิ่งของนี้
              </button>
            )}
            <p className="text-xs text-gray-500">
              ชื่อที่ AI แนะนำเป็นเพียงตัวเลือก ผู้ใช้สามารถแก้ไขให้ตรงกับของจริงได้
            </p>
          </div>
        </section>
      )}

      {featureResults.length > 0 && (
        <section className="space-y-4 rounded-xl border p-4">
          <h2 className="font-semibold">4. สีและลักษณะเฉพาะ</h2>
          <p className="text-xs text-gray-500">
            คะแนนเป็นค่าความเข้ากันได้ระหว่างภาพกับข้อความตัวเลือก ไม่ใช่เปอร์เซ็นต์ความแม่นยำ
          </p>
          {featureResults.map((groupResult) => (
            <div key={groupResult.group.id} className="space-y-2">
              <h3 className="font-medium">{groupResult.group.title}</h3>
              {groupResult.results.slice(0, 5).map((item) => (
                <label
                  key={item.option.prompt}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3 ${
                    selectedFeatures[groupResult.group.id] === item.option.thai
                      ? "border-blue-500 bg-blue-50"
                      : ""
                  }`}
                >
                  <span className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name={groupResult.group.id}
                      checked={selectedFeatures[groupResult.group.id] === item.option.thai}
                      disabled={loading}
                      onChange={() => {
                        setSelectedFeatures((previous) => ({
                          ...previous,
                          [groupResult.group.id]: item.option.thai,
                        }));
                        setConfirmed(false);
                      }}
                    />
                    {item.option.thai}
                  </span>
                  <strong className="text-sm tabular-nums">
                    {(item.score * 100).toFixed(2)}%
                  </strong>
                </label>
              ))}
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed p-3 text-sm">
                <input
                  type="radio"
                  name={groupResult.group.id}
                  checked={selectedFeatures[groupResult.group.id] === "ไม่แน่ใจ"}
                  disabled={loading}
                  onChange={() => {
                    setSelectedFeatures((previous) => ({
                      ...previous,
                      [groupResult.group.id]: "ไม่แน่ใจ",
                    }));
                    setConfirmed(false);
                  }}
                />
                ไม่แน่ใจ / มองไม่เห็นลักษณะนี้
              </label>
            </div>
          ))}

          <div className="space-y-2">
            <label className="block text-sm font-medium">รายละเอียดเพิ่มเติม</label>
            <textarea
              value={extraDetails}
              onChange={(event) => {
                setExtraDetails(event.target.value);
                setConfirmed(false);
              }}
              rows={4}
              placeholder="เช่น เคสสีดำ ขอบสีชมพู มีวงแหวนด้านหลัง หรือมีรอยขีดข่วนบริเวณมุมเครื่อง"
              disabled={loading}
              className="w-full rounded-lg border p-3 text-sm"
            />
            <p className="text-xs text-gray-500">
              ระบุรายละเอียดที่ AI มองไม่เห็นหรือแยกได้ไม่ชัดจากภาพ
            </p>
          </div>
        </section>
      )}

      {featureResults.length > 0 && (
        <section className="rounded-xl border p-4">
          <h2 className="mb-3 font-semibold">5. ตรวจสอบข้อมูลก่อนยืนยัน</h2>
          <div className="space-y-2 rounded-lg bg-gray-50 p-3 text-sm">
            <p><strong>ประเภท:</strong> {selectedCategory?.thai || "อื่น ๆ / ผู้ใช้ระบุเอง"}</p>
            <p><strong>ชื่อสิ่งของ:</strong> {itemName || "-"}</p>
            <div>
              <strong>ลักษณะเฉพาะ:</strong>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {featureResults.map((result) => (
                  <li key={result.group.id}>
                    {result.group.title}: {selectedFeatures[result.group.id] || "ไม่แน่ใจ"}
                  </li>
                ))}
              </ul>
            </div>
            <p><strong>รายละเอียดเพิ่มเติม:</strong> {extraDetails.trim() || "ไม่มี"}</p>
          </div>
          <button
            type="button"
            onClick={confirmResult}
            disabled={loading || !itemName.trim()}
            className="mt-4 w-full rounded-lg bg-green-600 px-5 py-3 font-medium text-white disabled:opacity-50"
          >
            ยืนยันผลการวิเคราะห์
          </button>
        </section>
      )}

      {confirmed && (
        <section className="space-y-2 rounded-xl border border-green-500 bg-green-50 p-4">
          <h2 className="font-semibold text-green-800">ยืนยันผลการวิเคราะห์แล้ว</h2>
          <p className="text-sm text-green-900">
            ประเภท: {selectedCategory?.thai || "อื่น ๆ / ผู้ใช้ระบุเอง"}
          </p>
          <p className="text-sm text-green-900">ชื่อสิ่งของ: {itemName}</p>
          <p className="text-sm text-green-900">
            รายละเอียดเพิ่มเติม: {extraDetails.trim() || "ไม่มี"}
          </p>
          <div className="text-sm text-green-900">
            ลักษณะเฉพาะ:
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {featureResults.map((result) => (
                <li key={result.group.id}>
                  {result.group.title}: {selectedFeatures[result.group.id] || "ไม่แน่ใจ"}
                </li>
              ))}
            </ul>
          </div>
          <p className="pt-2 text-xs text-green-800">
            ผลนี้ยังไม่ได้บันทึกลงฐานข้อมูล เป็นเพียงผลทดสอบ Local AI
          </p>
        </section>
      )}
    </main>
  );
}
