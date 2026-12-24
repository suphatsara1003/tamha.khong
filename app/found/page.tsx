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

export default function FoundPage() {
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
  const [errorMessage, setErrorMessage] = useState("");

  const [matching, setMatching] = useState(false);
  const [matchingMessage, setMatchingMessage] = useState("");

  const inputClass =
    "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const labelClass = "block text-sm font-semibold text-slate-700";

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
    setForm((previous) => ({
      ...previous,
      [e.target.name]: e.target.value,
    }));
  }

  async function handleImageChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const selectedFile = e.target.files?.[0];

    if (!selectedFile) return;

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

    setImage(selectedFile);

    if (preview) {
      URL.revokeObjectURL(preview);
    }

    setPreview(URL.createObjectURL(selectedFile));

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

  async function runAutomaticMatching() {
    setMatching(true);
    setMatchingMessage(
      "กำลังค้นหารายการของหายที่อาจตรงกัน..."
    );

    try {
      const matchResponse = await fetch("/api/match", {
        method: "POST",
      });

      const matchResult = await matchResponse.json();

      if (!matchResponse.ok || !matchResult.success) {
        throw new Error(
          matchResult.message || "จับคู่รายการไม่สำเร็จ"
        );
      }

      const total = matchResult.total ?? 0;

      setMatchingMessage(
        total > 0
          ? `ตรวจสอบเสร็จแล้ว พบรายการที่อาจตรงกัน ${total} คู่`
          : "ตรวจสอบเสร็จแล้ว ขณะนี้ยังไม่พบรายการที่ตรงกัน"
      );
    } catch (error) {
      console.error("Automatic matching error:", error);

      setMatchingMessage(
        "บันทึกประกาศสำเร็จแล้ว แต่ระบบจับคู่อัตโนมัติไม่สำเร็จ กรุณาลองใหม่ภายหลัง"
      );
    } finally {
      setMatching(false);
    }
  }

  async function handleSubmit(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (!image) {
      setErrorMessage("กรุณาเลือกรูปภาพสิ่งของที่พบ");
      return;
    }

    if (!/^0[0-9]{9}$/.test(form.contact)) {
      setErrorMessage(
        "กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลัก เช่น 0812345678"
      );
      return;
    }

    if (!/^\d{6}$/.test(form.pin)) {
      setErrorMessage("กรุณาตั้ง PIN เป็นตัวเลข 6 หลัก");
      return;
    }

    if (form.pin !== form.confirmPin) {
      setErrorMessage("PIN ทั้งสองช่องไม่ตรงกัน");
      return;
    }

    if (analyzing) {
      setErrorMessage("กรุณารอให้ AI วิเคราะห์ภาพเสร็จก่อน");
      return;
    }

    setSubmitting(true);
    setErrorMessage("");
    setReferenceId("");
    setMatchingMessage("");

    try {
      const formData = new FormData();

      Object.entries(form).forEach(([key, value]) => {
        if (key === "confirmPin") {
          return;
        }

        formData.append(key, value);
      });

      formData.append("image", image);

      if (analysis) {
        formData.append(
          "ai_analysis",
          JSON.stringify(analysis)
        );
      }

      const response = await fetch("/api/found", {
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
      void runAutomaticMatching();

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
          <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
            แจ้งพบสิ่งของ
          </span>

          <h2 className="mt-4 text-3xl font-bold">
            แจ้งพบของ
          </h2>

          <p className="mt-2 text-sm leading-6 text-slate-500">
            ถ่ายหรือเลือกรูปสิ่งของที่พบ ให้ AI ช่วยวิเคราะห์
            แล้วตรวจสอบข้อมูลก่อนบันทึกประกาศ
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
            <h3 className="mb-4 font-bold">
              1. รูปภาพสิ่งของที่พบ *
            </h3>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center hover:border-blue-400">
              {preview ? (
                <img
                  src={preview}
                  alt="ตัวอย่างรูปสิ่งของที่พบ"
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
              3. สถานที่และวันที่พบ
            </h3>

            <div className="space-y-5">
              <div>
                <label className={labelClass}>
                  วันที่พบ *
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
                  สถานที่พบ *
                </label>

                <input
                  required
                  name="location"
                  maxLength={300}
                  value={form.location}
                  onChange={updateField}
                  placeholder="ระบุสถานที่ที่พบสิ่งของ"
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
              เพื่อใช้ติดต่อเกี่ยวกับสิ่งของที่พบ
              กรุณาใช้เบอร์ที่สะดวกรับการติดต่อ
            </p>
          </div>

          {errorMessage && (
            <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
              {errorMessage}
            </div>
          )}

          {referenceId && (
            <div className="space-y-4">
              <div className="rounded-xl border border-green-200 bg-green-50 p-5 text-center">
                <p className="font-bold text-green-700">
                  บันทึกประกาศพบของสำเร็จ!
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
                  {matchingMessage}
                </p>

                {matching && (
                  <div className="mt-3 text-sm font-medium text-blue-600">
                    กำลังประมวลผล กรุณารอสักครู่...
                  </div>
                )}

                {!matching && (
                  <Link
                    href="/matches"
                    className="mt-4 inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    ดูรายการที่จับคู่ได้
                  </Link>
                )}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || analyzing}
            className="w-full rounded-xl bg-blue-600 px-6 py-4 font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting
              ? "กำลังบันทึกข้อมูล..."
              : analyzing
                ? "กำลังวิเคราะห์รูปภาพ..."
                : "บันทึกประกาศพบของ"}
          </button>
        </form>
      </section>

      <footer className="border-t bg-white px-5 py-6 text-center text-xs text-slate-400">
        © 2026 ตามหาของ
      </footer>
    </main>
  );
}