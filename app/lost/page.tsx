"use client";

import { useState } from "react";
import Link from "next/link";
import {
  analyzeImageInBrowser,
  parseEnglishCaptionToThai,
} from "@/app/lib/browserAi";

type ItemAnalysis = {
  name: string;
  category: string;
  color: string | null;
  brand: string | null;
  description: string;
  features: string[];
};

type PreviewMatch = {
  id: string;
  reference_id: string;
  name: string;
  category: string;
  color: string | null;
  brand: string | null;
  description: string | null;
  date: string;
  location: string;
  image_url: string | null;
  score: number;
  image_score: number | null;
  text_score: number;
  reasons: string[];
  type: "lost" | "found";
};

export default function LostPage() {
  const [form, setForm] = useState({
    name: "",
    category: "",
    color: "",
    brand: "",
    description: "",
    date: "",
    location: "",
    contact: "",
    pin: "",
    confirmPin: "",
  });

  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [imageInputKey, setImageInputKey] = useState(0);

  const [analysis, setAnalysis] = useState<ItemAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiStatus, setAiStatus] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [referenceId, setReferenceId] = useState("");
  const [matchResultMessage, setMatchResultMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const [matching, setMatching] = useState(false);
  const [previewMessage, setPreviewMessage] = useState("");
  const [previewMatches, setPreviewMatches] = useState<PreviewMatch[]>([]);
  const [previewChecked, setPreviewChecked] = useState(false);
  const [contactedMatch, setContactedMatch] = useState("");
  const [visibleContacts, setVisibleContacts] = useState<
    Record<string, string>
  >({});
  const [dismissedMatches, setDismissedMatches] = useState<string[]>([]);

  const inputClass =
    "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const labelClass = "block text-sm font-semibold text-slate-700";

  function resetPreview() {
    setPreviewMatches([]);
    setPreviewChecked(false);
    setContactedMatch("");
    setVisibleContacts({});
    setDismissedMatches([]);
    setPreviewMessage("");
  }

  function clearItemDetails() {
    setForm((previous) => ({
      ...previous,
      name: "",
      category: "",
      color: "",
      brand: "",
      description: "",
    }));
  }

  function updateField(
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >
  ) {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    if (
      [
        "name",
        "category",
        "color",
        "brand",
        "description",
        "date",
        "location",
      ].includes(name)
    ) {
      resetPreview();
    }
  }

  async function handleImageChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const selectedFile = e.target.files?.[0];

    if (!selectedFile) return;

    resetPreview();
    setErrorMessage("");
    setAnalysis(null);

    if (
      !["image/jpeg", "image/png", "image/webp"].includes(
        selectedFile.type
      )
    ) {
      setErrorMessage("รองรับเฉพาะ JPG, PNG และ WEBP");
      e.target.value = "";
      return;
    }

    if (selectedFile.size > 5 * 1024 * 1024) {
      setErrorMessage("รูปภาพต้องมีขนาดไม่เกิน 5 MB");
      e.target.value = "";
      return;
    }

    if (preview) {
      URL.revokeObjectURL(preview);
    }

    setImage(selectedFile);

    const imagePreview = URL.createObjectURL(selectedFile);
    setPreview(imagePreview);

    clearItemDetails();
    setAnalyzing(true);
    setAiStatus("กำลังเตรียมโมเดล AI...");

    try {
      const rawCaption = await analyzeImageInBrowser(
        selectedFile,
        (status) => setAiStatus(status)
      );

      const parsed = parseEnglishCaptionToThai(rawCaption);

      const ai: ItemAnalysis = {
        name: parsed.name || "ไม่สามารถระบุได้",
        category: parsed.category || "อื่น ๆ",
        color: parsed.color || null,
        brand: null,
        description: parsed.description,
        features: [],
      };

      setAnalysis(ai);

      setForm((previous) => ({
        ...previous,
        name: parsed.name || previous.name,
        category: parsed.category || previous.category,
        color: parsed.color || previous.color,
        description: parsed.description,
      }));
      setAiStatus("");
    } catch (error) {
      console.error("In-browser AI error:", error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "ไม่สามารถวิเคราะห์รูปภาพได้"
      );
      setAiStatus("");
    } finally {
      setAnalyzing(false);
    }
  }

  async function runPreviewMatching() {
    if (analyzing) {
      setErrorMessage("กรุณารอให้ AI วิเคราะห์รูปภาพเสร็จก่อน");
      return;
    }

    if (!form.name.trim() || !form.category.trim()) {
      setErrorMessage("กรุณากรอกชื่อสิ่งของและหมวดหมู่ก่อนตรวจสอบ");
      return;
    }

    if (!form.location.trim()) {
      setErrorMessage("กรุณากรอกสถานที่ทำหายก่อนตรวจสอบ");
      return;
    }

    setMatching(true);
    setErrorMessage("");
    setPreviewMessage("กำลังค้นหารายการแจ้งพบที่อาจตรงกัน...");
    resetPreview();

    try {
      const formData = new FormData();

      formData.append("itemType", "lost");
      formData.append("name", form.name);
      formData.append("category", form.category);
      formData.append("color", form.color);
      formData.append("brand", form.brand);
      formData.append("description", form.description);
      formData.append("date", form.date);
      formData.append("location", form.location);

      if (image) {
        formData.append("image", image);
      }

      if (analysis) {
        formData.append("ai_analysis", JSON.stringify(analysis));
      }

      const response = await fetch("/api/match/preview", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "ไม่สามารถตรวจสอบรายการได้"
        );
      }

      const matches: PreviewMatch[] = result.matches || [];

      setPreviewMatches(matches);
      setPreviewChecked(true);

      if (matches.length > 0) {
        setPreviewMessage(
          `พบรายการแจ้งพบที่อาจตรงกัน ${matches.length} รายการ กรุณาตรวจสอบก่อนบันทึก`
        );
      } else {
        setPreviewMessage(
          "ไม่พบรายการแจ้งพบที่อาจตรงกัน สามารถบันทึกประกาศได้"
        );
      }
    } catch (error) {
      setPreviewChecked(false);
      setPreviewMatches([]);

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "เกิดข้อผิดพลาดในการตรวจสอบรายการ"
      );

      setPreviewMessage("");
    } finally {
      setMatching(false);
    }
  }

  async function handleContactPreview(match: PreviewMatch) {
    setErrorMessage("");
    setContactedMatch(match.id);

    try {
      const response = await fetch(
        `/api/items/${encodeURIComponent(match.id)}`,
        {
          method: "POST",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success || !result.contact) {
        throw new Error(
          result.message || "ไม่สามารถแสดงข้อมูลติดต่อได้"
        );
      }

      setVisibleContacts((previous) => ({
        ...previous,
        [match.id]: result.contact,
      }));
    } catch (error) {
      setContactedMatch("");

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "ไม่สามารถแสดงข้อมูลติดต่อได้"
      );
    }
  }

  function dismissPreviewMatch(id: string) {
    setPreviewMatches((previous) =>
      previous.filter((match) => match.id !== id)
    );

    setDismissedMatches((previous) => [...previous, id]);
  }

  async function handleSubmit(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (!previewChecked) {
      setErrorMessage(
        "กรุณาตรวจสอบรายการที่อาจตรงกันก่อนบันทึกประกาศ"
      );
      return;
    }

    if (contactedMatch) {
      setErrorMessage(
        "คุณเลือกติดต่อรายการที่อาจตรงกันแล้ว ระบบจึงไม่บันทึกประกาศซ้ำ"
      );
      return;
    }

    if (previewMatches.length > 0) {
      setErrorMessage(
        "กรุณาตรวจสอบรายการที่แสดง หากไม่ใช่ของคุณให้กดไม่ใช่ของฉันก่อนบันทึก"
      );
      return;
    }

    if (!/^\d{6}$/.test(form.pin)) {
      setErrorMessage("กรุณาตั้ง PIN เป็นตัวเลข 6 หลัก");
      return;
    }

    if (!/^0[0-9]{9}$/.test(form.contact)) {
      setErrorMessage(
        "กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลัก เช่น 0812345678"
      );
      return;
    }

    if (form.pin !== form.confirmPin) {
      setErrorMessage("PIN ทั้งสองช่องไม่ตรงกัน");
      return;
    }

    setSubmitting(true);
    setErrorMessage("");
    setReferenceId("");

    try {
      const formData = new FormData();

      Object.entries(form).forEach(([key, value]) => {
        if (key === "confirmPin") {
          return;
        }

        formData.append(key, value);
      });

      if (image) {
        formData.append("image", image);
      }

      if (analysis) {
        formData.append(
          "ai_analysis",
          JSON.stringify(analysis)
        );
      }

      const response = await fetch("/api/lost", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "ไม่สามารถบันทึกประกาศได้"
        );
      }

      setReferenceId(result.referenceId);

      setMatchResultMessage("กำลังค้นหาและจับคู่รายการที่เกี่ยวข้อง...");

      try {
        const matchResponse = await fetch("/api/match", {
          method: "POST",
        });

        const matchData = await matchResponse.json();

        if (!matchResponse.ok || !matchData.success) {
          setMatchResultMessage(
            "บันทึกประกาศสำเร็จ แต่ระบบจับคู่อัตโนมัติไม่สำเร็จ กรุณาลองใหม่ภายหลัง"
          );
        } else if (matchData.total > 0) {
          setMatchResultMessage(
            `จับคู่รายการที่อาจตรงกันได้ ${matchData.total} รายการ`
          );
        } else {
          setMatchResultMessage(
            "บันทึกสำเร็จ ยังไม่พบรายการที่ตรงกันในขณะนี้"
          );
        }
      } catch (matchError) {
        console.error("Automatic matching error:", matchError);
        setMatchResultMessage(
          "บันทึกประกาศสำเร็จ แต่ไม่สามารถเชื่อมต่อระบบจับคู่ได้"
        );
      }

      setForm({
        name: "",
        category: "",
        color: "",
        brand: "",
        description: "",
        date: "",
        location: "",
        contact: "",
        pin: "",
        confirmPin: "",
      });

      if (preview) {
        URL.revokeObjectURL(preview);
      }

      setImage(null);
      setPreview("");
      setImageInputKey((previous) => previous + 1);

      setAnalysis(null);
      resetPreview();
      setErrorMessage("");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "เกิดข้อผิดพลาด กรุณาลองใหม่"
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-2xl text-white">
              ค
            </div>

            <div>
              <h1 className="text-xl font-bold text-blue-700">
                ตามหาของ
              </h1>
              <p className="text-xs text-slate-500">
                Lost & Found
              </p>
            </div>
          </Link>

          <Link
            href="/"
            className="text-sm text-slate-500 hover:text-blue-600"
          >
            กลับหน้าหลัก
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-3xl px-5 py-10">
        <div className="mb-7">
          <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-700">
            แจ้งสิ่งของสูญหาย
          </span>

          <h2 className="mt-4 text-3xl font-bold">
            แจ้งของหาย
          </h2>

          <p className="mt-2 text-sm leading-6 text-slate-500">
            เลือกรูปสิ่งของที่ทำหาย ให้ AI ช่วยวิเคราะห์รายละเอียด
            แล้วตรวจสอบรายการแจ้งพบที่อาจตรงกันก่อนบันทึกประกาศ
            หากไม่มีรูปภาพก็สามารถแจ้งของหายได้
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
            <h3 className="mb-4 font-bold">
              1. รูปภาพสิ่งของ (ไม่บังคับ)
            </h3>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center hover:border-blue-400">
              {preview ? (
                <img
                  src={preview}
                  alt="ตัวอย่างรูปสิ่งของ"
                  className="max-h-64 rounded-xl object-contain"
                />
              ) : (
                <span className="text-4xl">📷</span>
              )}

              <span className="mt-3 text-sm font-semibold text-blue-700">
                เลือกรูปภาพสิ่งของ
              </span>

              <span className="mt-1 text-xs text-slate-500">
                JPG, PNG หรือ WEBP ขนาดไม่เกิน 5 MB
                หรือข้ามขั้นตอนนี้ได้หากไม่มีรูป
              </span>

              <input
                key={imageInputKey}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleImageChange}
              />
            </label>

            {preview && (
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(preview);
                  setImage(null);
                  setPreview("");
                  setAnalysis(null);
                  setAiStatus("");
                  setImageInputKey((previous) => previous + 1);
                  clearItemDetails();
                  resetPreview();
                  setErrorMessage("");
                }}
                className="mt-3 text-sm font-medium text-red-600 hover:text-red-700"
              >
                ลบรูปภาพ
              </button>
            )}

            {analyzing && (
              <p className="mt-4 text-sm font-medium text-blue-600">
                {aiStatus || "กำลังให้ AI วิเคราะห์รูปภาพ กรุณารอสักครู่..."}
              </p>
            )}

            {analysis && (
              <div className="mt-4 rounded-xl bg-green-50 p-4 text-sm text-green-800">
                <p className="font-bold">
                  AI วิเคราะห์ภาพสำเร็จ
                </p>
                <p className="mt-1">
                  ระบบเติมชื่อ หมวดหมู่ สี และรายละเอียดจากภาพให้แล้ว กรุณาตรวจสอบและแก้ไขให้ถูกต้องก่อนบันทึกครับ
                </p>
              </div>
            )}
          </section>

          <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
            <h3 className="mb-5 font-bold">
              2. รายละเอียดสิ่งของ
            </h3>

            <div className="space-y-5">
              <div>
                <label className={labelClass}>
                  ชื่อสิ่งของ *
                </label>
                <input
                  required
                  name="name"
                  maxLength={150}
                  value={form.name}
                  onChange={updateField}
                  placeholder="ชื่อสิ่งของ"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>
                  หมวดหมู่ *
                </label>
                <select
                  required
                  name="category"
                  value={form.category}
                  onChange={updateField}
                  className={inputClass}
                >
                  <option value="">เลือกหมวดหมู่</option>
                  <option value="อุปกรณ์อิเล็กทรอนิกส์">
                    อุปกรณ์อิเล็กทรอนิกส์
                  </option>
                  <option value="กระเป๋าและเครื่องแต่งกาย">
                    กระเป๋าและเครื่องแต่งกาย
                  </option>
                  <option value="เอกสารและบัตร">
                    เอกสารและบัตร
                  </option>
                  <option value="กุญแจ">กุญแจ</option>
                  <option value="เครื่องประดับ">
                    เครื่องประดับ
                  </option>
                  <option value="ของใช้ส่วนตัว">
                    ของใช้ส่วนตัว
                  </option>
                  <option value="อื่น ๆ">อื่น ๆ</option>
                </select>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>สี</label>
                  <input
                    name="color"
                    maxLength={100}
                    value={form.color}
                    onChange={updateField}
                    placeholder="สีของสิ่งของ"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>
                    ยี่ห้อ / รุ่น
                  </label>
                  <input
                    name="brand"
                    maxLength={100}
                    value={form.brand}
                    onChange={updateField}
                    placeholder="ถ้าทราบ"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>
                  รายละเอียดเพิ่มเติม
                </label>
                <textarea
                  name="description"
                  maxLength={2000}
                  value={form.description}
                  onChange={updateField}
                  rows={4}
                  placeholder="รายละเอียดหรือลักษณะเฉพาะของสิ่งของ"
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
            <h3 className="mb-5 font-bold">
              3. สถานที่และวันที่ทำหาย
            </h3>

            <div className="space-y-5">
              <div>
                <label className={labelClass}>
                  วันที่ทำหาย *
                </label>
                <input
                  required
                  type="date"
                  name="date"
                  value={form.date}
                  onChange={updateField}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>
                  สถานที่ทำหาย *
                </label>
                <input
                  required
                  name="location"
                  maxLength={300}
                  value={form.location}
                  onChange={updateField}
                  placeholder="ระบุสถานที่ที่คาดว่าทำหาย"
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
            <h3 className="mb-5 font-bold">
              4. ช่องทางติดต่อ
            </h3>

            <label className={labelClass}>
              เบอร์โทรศัพท์ *
            </label>

            <input
              required
              type="tel"
              inputMode="numeric"
              maxLength={10}
              pattern="0[0-9]{9}"
              name="contact"
              value={form.contact}
              onChange={updateField}
              placeholder="0812345678"
              className={inputClass}
            />

            <p className="mt-2 text-xs text-slate-500">
              กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลัก
            </p>
          </section>

          <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
            <h3 className="mb-2 font-bold">
              5. ตั้งรหัส PIN
            </h3>

            <p className="mb-5 text-sm text-slate-500">
              ตั้ง PIN 6 หลักเพื่อใช้ตรวจสอบและจัดการประกาศภายหลัง
            </p>

            <div className="space-y-5">
              <div>
                <label className={labelClass}>
                  PIN 6 หลัก *
                </label>
                <input
                  required
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  name="pin"
                  value={form.pin}
                  onChange={updateField}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>
                  ยืนยัน PIN อีกครั้ง *
                </label>
                <input
                  required
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  name="confirmPin"
                  value={form.confirmPin}
                  onChange={updateField}
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          <div className="space-y-2 rounded-xl bg-blue-50 p-4 text-sm text-blue-800">
            <p>
              กรุณาจดจำ PIN ของคุณ และอย่าเปิดเผยให้ผู้อื่นทราบ
            </p>

            <p>
              <strong>เกี่ยวกับข้อมูลติดต่อ:</strong>{" "}
              เบอร์โทรศัพท์ที่ระบุจะปรากฏให้ผู้เข้าชมประกาศเห็น
              เพื่อใช้ติดต่อเกี่ยวกับสิ่งของที่สูญหาย
              กรุณาใช้เบอร์ที่สะดวกรับการติดต่อ
            </p>
          </div>

          <section className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm sm:p-7">
            <h3 className="font-bold text-slate-800">
              6. ตรวจสอบรายการที่อาจตรงกัน
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              ระบบจะค้นหาประกาศแจ้งพบที่อาจเป็นสิ่งของของคุณ
              โดยตรวจสอบจากรายละเอียดและรูปภาพ
              คุณสามารถตรวจสอบรายการก่อนตัดสินใจบันทึกประกาศ
            </p>

            <button
              type="button"
              onClick={runPreviewMatching}
              disabled={matching || analyzing || submitting}
              className="mt-5 w-full rounded-xl bg-blue-600 px-5 py-3.5 font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {matching
                ? "กำลังตรวจสอบรายการ..."
                : "ตรวจสอบรายการที่อาจตรงกัน"}
            </button>

            {matching && (
              <p className="mt-3 text-center text-sm text-blue-600">
                กำลังค้นหาและเปรียบเทียบรายการ กรุณารอสักครู่...
              </p>
            )}

            {previewChecked && previewMessage && (
              <div
                className={`mt-4 rounded-xl p-4 text-sm ${
                  previewMatches.length > 0
                    ? "bg-orange-50 text-orange-800"
                    : "bg-green-50 text-green-800"
                }`}
              >
                {previewMessage}
              </div>
            )}

            {previewMatches.length > 0 && (
              <div className="mt-5 space-y-4">
                <h4 className="font-bold text-slate-800">
                  รายการแจ้งพบที่อาจตรงกับของของคุณ
                </h4>

                {previewMatches.map((match) => (
                  <article
                    key={match.id}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                  >
                    <div className="p-4">
                      <div className="flex flex-col gap-4 sm:flex-row">
                        {match.image_url ? (
                          <img
                            src={match.image_url}
                            alt={match.name}
                            className="h-40 w-full rounded-lg border bg-white object-contain sm:w-40"
                          />
                        ) : (
                          <div className="flex h-40 w-full items-center justify-center rounded-lg border bg-white text-4xl sm:w-40">
                            📦
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-700">
                              อาจเป็นสิ่งของของคุณ
                            </span>

                            <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-700">
                              {match.score}% ใกล้เคียง
                            </span>
                          </div>

                          <h5 className="mt-3 text-lg font-bold text-slate-800">
                            {match.name}
                          </h5>

                          <p className="mt-1 text-xs text-slate-500">
                            รหัสประกาศ: {match.reference_id}
                          </p>

                          <div className="mt-3 space-y-1 text-sm text-slate-600">
                            <p>
                              <strong>หมวดหมู่:</strong>{" "}
                              {match.category}
                            </p>

                            {match.color && (
                              <p>
                                <strong>สี:</strong> {match.color}
                              </p>
                            )}

                            {match.brand && (
                              <p>
                                <strong>ยี่ห้อ / รุ่น:</strong>{" "}
                                {match.brand}
                              </p>
                            )}

                            {match.description && (
                              <p>
                                <strong>รายละเอียด:</strong>{" "}
                                {match.description}
                              </p>
                            )}

                            <p>
                              <strong>วันที่พบ:</strong>{" "}
                              {match.date}
                            </p>

                            <p>
                              <strong>สถานที่พบ:</strong>{" "}
                              {match.location}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 rounded-lg bg-white p-3">
                        <p className="text-sm font-semibold text-slate-700">
                          เหตุผลที่ AI แนะนำรายการนี้
                        </p>

                        {match.reasons?.length > 0 ? (
                          <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-600">
                            {match.reasons.map((reason, index) => (
                              <li key={index}>{reason}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-sm text-slate-500">
                            รายละเอียดและรูปภาพมีลักษณะใกล้เคียงกัน
                          </p>
                        )}

                        {match.image_score !== null && (
                          <p className="mt-2 text-xs text-slate-500">
                            คะแนนรูปภาพ: {match.image_score}%
                          </p>
                        )}

                        <p className="mt-1 text-xs text-slate-500">
                          คะแนนรายละเอียด: {match.text_score}%
                        </p>
                      </div>

                      {visibleContacts[match.id] ? (
                        <div className="mt-4 rounded-lg border border-green-200 bg-green-50 p-4">
                          <p className="font-bold text-green-800">
                            ข้อมูลติดต่อ
                          </p>

                          <a
                            href={`tel:${visibleContacts[match.id]}`}
                            className="mt-2 inline-block text-lg font-bold text-blue-700 underline"
                          >
                            {visibleContacts[match.id]}
                          </a>

                          <p className="mt-2 text-xs text-green-700">
                            คุณเลือกติดต่อรายการนี้แล้ว
                            ระบบจะไม่บันทึกประกาศของหายซ้ำ
                          </p>
                        </div>
                      ) : (
                        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                          <button
                            type="button"
                            onClick={() => handleContactPreview(match)}
                            disabled={!!contactedMatch}
                            className="flex-1 rounded-lg bg-green-600 px-4 py-3 text-sm font-bold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            ติดต่อเจ้าของประกาศ
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              dismissPreviewMatch(match.id)
                            }
                            disabled={!!contactedMatch}
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            ไม่ใช่ของฉัน
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                ))}

                <p className="text-xs leading-5 text-slate-500">
                  การกด “ไม่ใช่ของฉัน” จะซ่อนเฉพาะรายการแนะนำนี้
                  ไม่ได้ลบประกาศแจ้งพบของบุคคลอื่น
                </p>
              </div>
            )}

            {previewChecked &&
              previewMatches.length === 0 &&
              dismissedMatches.length > 0 && (
                <p className="mt-4 text-sm text-slate-600">
                  คุณซ่อนรายการที่แนะนำทั้งหมดแล้ว สามารถบันทึกประกาศแจ้งของหายได้ครับ
                </p>
              )}
          </section>

          {errorMessage && (
            <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
              {errorMessage}
            </div>
          )}

          {referenceId && (
            <div className="space-y-4">
              <div className="rounded-xl border border-green-200 bg-green-50 p-5 text-center">
                <p className="font-bold text-green-700">
                  บันทึกประกาศแจ้งของหายสำเร็จ!
                </p>

                <p className="mt-2 text-sm text-slate-600">
                  รหัสอ้างอิงของคุณ
                </p>

                <p className="mt-1 text-xl font-bold text-green-700">
                  {referenceId}
                </p>

                <p className="mt-2 text-xs text-slate-500">
                  กรุณาจดรหัสนี้ไว้สำหรับตรวจสอบประกาศ
                </p>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50 p-5 text-center">
                <p className="font-bold text-blue-800">
                  ผลการจับคู่รายการ
                </p>

                <p className="mt-2 text-sm text-blue-700">
                  {matchResultMessage}
                </p>

                <Link
                  href="/matches"
                  className="mt-4 inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  ดูรายการที่จับคู่ได้
                </Link>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={
              submitting ||
              analyzing ||
              matching ||
              !previewChecked ||
              previewMatches.length > 0 ||
              !!contactedMatch
            }
            className="w-full rounded-xl bg-blue-600 px-6 py-4 font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting
              ? "กำลังบันทึกข้อมูล..."
              : analyzing
                ? "กำลังวิเคราะห์รูปภาพ..."
                : "บันทึกประกาศแจ้งของหาย"}
          </button>
        </form>
      </section>

      <footer className="border-t bg-white px-5 py-6 text-center text-xs text-slate-400">
        © 2026 ตามหาของ
      </footer>
    </main>
  );
}