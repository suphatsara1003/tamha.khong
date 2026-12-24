
"use client";

import { Suspense, useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type Item = {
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
  status: string;
  created_at: string;
  type: "lost" | "found";
};

function ItemDetailContent() {
  const params = useParams();
  const id = params.id as string;

  const [item, setItem] = useState<Item | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // แบบฟอร์มแจ้งพบด้วยประกาศเดิม
  const [showReportForm, setShowReportForm] = useState(false);
  const [foundReferenceId, setFoundReferenceId] = useState("");
  const [foundPin, setFoundPin] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [reportError, setReportError] = useState("");

  // แบบฟอร์มแจ้งพบด้วยการสร้างประกาศใหม่
  const [showNewFoundForm, setShowNewFoundForm] = useState(false);
  const [newFoundName, setNewFoundName] = useState("");
  const [newFoundCategory, setNewFoundCategory] = useState("");
  const [newFoundColor, setNewFoundColor] = useState("");
  const [newFoundBrand, setNewFoundBrand] = useState("");
  const [newFoundDescription, setNewFoundDescription] = useState("");
  const [newFoundDate, setNewFoundDate] = useState("");
  const [newFoundLocation, setNewFoundLocation] = useState("");
  const [newFoundContact, setNewFoundContact] = useState("");
  const [newFoundPin, setNewFoundPin] = useState("");
  const [newFoundImage, setNewFoundImage] = useState<File | null>(null);
  const [newFoundSubmitting, setNewFoundSubmitting] = useState(false);
  const [newFoundSuccess, setNewFoundSuccess] = useState(false);
  const [newFoundReferenceId, setNewFoundReferenceId] = useState("");
  const [newFoundError, setNewFoundError] = useState("");

  // แบบฟอร์มขอรับสิ่งของคืน
  const [requesterName, setRequesterName] = useState("");
  const [requesterContact, setRequesterContact] = useState("");
  const [ownershipDetails, setOwnershipDetails] = useState("");
  const [message, setMessage] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [requestSuccess, setRequestSuccess] = useState(false);
  const [requestError, setRequestError] = useState("");

  // โหลดรายละเอียดสิ่งของ
  useEffect(() => {
    async function loadItem() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`/api/items/${id}`);
        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "ไม่พบข้อมูลสิ่งของ");
        }

        setItem(result.item);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "ไม่สามารถโหลดข้อมูลได้"
        );
      } finally {
        setLoading(false);
      }
    }

    if (id) {
      loadItem();
    }
  }, [id]);

  // เลื่อนไปยังแบบฟอร์มเมื่อเข้ามาจากปุ่มแจ้งว่าอาจเป็นของฉัน
  useEffect(() => {
    if (item && window.location.hash === "#return-request") {
      document.getElementById("return-request")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [item]);

  // ส่งการแจ้งว่าพบสิ่งของโดยใช้ประกาศพบของเดิม
  async function handleSubmitReport(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setReportSubmitting(true);
    setReportError("");
    setReportSuccess(false);

    const referenceId = foundReferenceId.trim().toUpperCase();
    const pin = foundPin.trim();

    if (!/^FOUND-[A-F0-9]{8}$/.test(referenceId)) {
      setReportError(
        "กรุณากรอกรหัสประกาศพบของให้ถูกต้อง เช่น FOUND-A1B2C3D4"
      );
      setReportSubmitting(false);
      return;
    }

    if (!/^\d{6}$/.test(pin)) {
      setReportError("กรุณากรอก PIN ให้ครบ 6 หลัก");
      setReportSubmitting(false);
      return;
    }

    try {
      const response = await fetch("/api/matches/report", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          lostItemId: item?.id,
          foundReferenceId: referenceId,
          pin,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "ไม่สามารถแจ้งพบสิ่งของได้"
        );
      }

      setReportSuccess(true);
      setFoundReferenceId("");
      setFoundPin("");
    } catch (err) {
      setReportError(
        err instanceof Error
          ? err.message
          : "เกิดข้อผิดพลาด กรุณาลองใหม่"
      );
    } finally {
      setReportSubmitting(false);
    }
  }

  // เตรียมข้อมูลจากประกาศของหายเพื่อช่วยกรอกฟอร์มใหม่
  function openNewFoundForm() {
    if (!item) return;

    const today = new Date();
    const localDate = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0"),
    ].join("-");

    setNewFoundName(item.name);
    setNewFoundCategory(item.category);
    setNewFoundColor(item.color || "");
    setNewFoundBrand(item.brand || "");
    setNewFoundDescription(item.description || "");
    setNewFoundDate(localDate);
    setNewFoundLocation("");
    setNewFoundContact("");
    setNewFoundPin("");
    setNewFoundImage(null);
    setNewFoundError("");
    setNewFoundSuccess(false);
    setNewFoundReferenceId("");
    setShowNewFoundForm(true);
  }

  // ส่งประกาศพบของใหม่และเชื่อมกับประกาศของหาย
  async function handleSubmitNewFound(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!item || item.type !== "lost") return;

    setNewFoundSubmitting(true);
    setNewFoundError("");
    setNewFoundSuccess(false);

    if (!newFoundImage) {
      setNewFoundError("กรุณาแนบรูปภาพสิ่งของที่พบ");
      setNewFoundSubmitting(false);
      return;
    }

    if (!/^0[0-9]{9}$/.test(newFoundContact.trim())) {
      setNewFoundError("กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลัก");
      setNewFoundSubmitting(false);
      return;
    }

    if (!/^\d{6}$/.test(newFoundPin)) {
      setNewFoundError("กรุณากรอก PIN เป็นตัวเลข 6 หลัก");
      setNewFoundSubmitting(false);
      return;
    }

    try {
      const formData = new FormData();

      formData.append("lostItemId", item.id);
      formData.append("name", newFoundName.trim());
      formData.append("category", newFoundCategory.trim());
      formData.append("color", newFoundColor.trim());
      formData.append("brand", newFoundBrand.trim());
      formData.append("description", newFoundDescription.trim());
      formData.append("date", newFoundDate);
      formData.append("location", newFoundLocation.trim());
      formData.append("contact", newFoundContact.trim());
      formData.append("pin", newFoundPin);
      formData.append("image", newFoundImage);

      const response = await fetch("/api/found/report", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "ไม่สามารถส่งประกาศพบของได้"
        );
      }

      setNewFoundSuccess(true);
      setNewFoundReferenceId(result.referenceId || "");
      setNewFoundImage(null);
      setNewFoundPin("");
      setNewFoundContact("");
    } catch (err) {
      setNewFoundError(
        err instanceof Error
          ? err.message
          : "เกิดข้อผิดพลาด กรุณาลองใหม่"
      );
    } finally {
      setNewFoundSubmitting(false);
    }
  }

  // ส่งคำขอรับคืนสิ่งของ
  async function handleSubmitRequest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setSubmitting(true);
    setRequestError("");
    setRequestSuccess(false);

    try {
      const response = await fetch("/api/return-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          foundItemId: id,
          requesterName,
          requesterContact,
          ownershipDetails,
          message,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "ไม่สามารถส่งคำขอได้");
      }

      setRequestSuccess(true);
      setRequesterName("");
      setRequesterContact("");
      setOwnershipDetails("");
      setMessage("");
    } catch (err) {
      setRequestError(
        err instanceof Error
          ? err.message
          : "เกิดข้อผิดพลาด กรุณาลองใหม่"
      );
    } finally {
      setSubmitting(false);
    }
  }

  // ระหว่างโหลดข้อมูล
  if (loading) {
    return (
      <main className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <p className="text-gray-600">
          กำลังโหลดรายละเอียดสิ่งของ...
        </p>
      </main>
    );
  }

  // กรณีไม่พบรายการ
  if (error || !item) {
    return (
      <main className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-3xl mx-auto bg-white rounded-2xl p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-gray-800">
            ไม่พบรายการสิ่งของ
          </h1>

          <p className="text-gray-500 mt-2">{error}</p>

          <Link
            href="/"
            className="inline-block mt-6 rounded-xl bg-blue-600 px-6 py-3 text-white"
          >
            กลับหน้าหลัก
          </Link>
        </div>
      </main>
    );
  }

  const isFound = item.type === "found";

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="max-w-4xl mx-auto">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-blue-600 hover:underline mb-6"
        >
          ← กลับหน้าหลัก
        </Link>

        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          {/* รูปภาพสิ่งของ */}
          {item.image_url ? (
            <div className="bg-gray-100">
              <img
                src={item.image_url}
                alt={item.name}
                className="w-full max-h-[450px] object-contain"
              />
            </div>
          ) : (
            <div className="h-64 bg-gray-100 flex items-center justify-center text-gray-400">
              ไม่มีรูปภาพ
            </div>
          )}

          <div className="p-6 md:p-8">
            {/* ประเภทประกาศ */}
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <span
                className={`px-3 py-1 rounded-full text-sm font-medium ${
                  isFound
                    ? "bg-green-100 text-green-700"
                    : "bg-orange-100 text-orange-700"
                }`}
              >
                {isFound ? "ของที่พบ" : "ของหาย"}
              </span>

              <span className="px-3 py-1 rounded-full bg-gray-100 text-gray-600 text-sm">
                {item.category}
              </span>
            </div>

            <h1 className="text-2xl md:text-3xl font-bold text-gray-800">
              {item.name}
            </h1>

            <p className="text-sm text-gray-400 mt-2">
              รหัสประกาศ: {item.reference_id}
            </p>

            <hr className="my-6" />

            {/* รายละเอียดสิ่งของ */}
            <h2 className="text-lg font-bold text-gray-800 mb-4">
              รายละเอียดสิ่งของ
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <p className="text-sm text-gray-400">หมวดหมู่</p>
                <p className="font-medium text-gray-800">
                  {item.category}
                </p>
              </div>

              <div>
                <p className="text-sm text-gray-400">สี</p>
                <p className="font-medium text-gray-800">
                  {item.color || "-"}
                </p>
              </div>

              <div>
                <p className="text-sm text-gray-400">ยี่ห้อ</p>
                <p className="font-medium text-gray-800">
                  {item.brand || "-"}
                </p>
              </div>

              <div>
                <p className="text-sm text-gray-400">
                  วันที่{isFound ? "พบ" : "หาย"}
                </p>
                <p className="font-medium text-gray-800">
                  {item.date}
                </p>
              </div>

              <div className="sm:col-span-2">
                <p className="text-sm text-gray-400">
                  สถานที่{isFound ? "พบ" : "หาย"}
                </p>
                <p className="font-medium text-gray-800">
                  {item.location}
                </p>
              </div>

              <div className="sm:col-span-2">
                <p className="text-sm text-gray-400">
                  รายละเอียดเพิ่มเติม
                </p>
                <p className="font-medium text-gray-800 whitespace-pre-wrap">
                  {item.description || "ไม่มีรายละเอียดเพิ่มเติม"}
                </p>
              </div>
            </div>

            <hr className="my-6" />

            {/* ช่องทางติดต่อและการแจ้งพบ */}
            <div className="rounded-2xl border border-blue-100 bg-blue-50 p-5">
              <h2 className="text-lg font-bold text-gray-800">
                {isFound ? "ติดต่อผู้พบของ" : "ติดต่อเจ้าของประกาศ"}
              </h2>

              <p className="text-sm text-gray-600 mt-2">
                {isFound
                  ? "หากคิดว่าสิ่งของชิ้นนี้เป็นของคุณ สามารถส่งคำขอรับคืนสิ่งของผ่านแบบฟอร์มด้านล่าง"
                  : "หากคุณเป็นผู้พบสิ่งของชิ้นนี้ สามารถแจ้งเจ้าของประกาศได้ 2 วิธี เลือกใช้ประกาศพบของเดิมหรือสร้างประกาศพบของใหม่"}
              </p>

              {!isFound && (
                <>
                  {/* วิธีที่ 1 แจ้งพบด้วยประกาศเดิม */}
                  {!reportSuccess ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setShowReportForm((previous) => !previous);
                          setReportError("");
                        }}
                        className="flex items-center justify-center w-full mt-5 rounded-xl bg-green-600 hover:bg-green-700 text-white font-semibold py-3 px-4"
                      >
                        {showReportForm
                          ? "ยกเลิก"
                          : "แจ้งว่าพบสิ่งของชิ้นนี้"}
                      </button>

                      {showReportForm && (
                        <form
                          onSubmit={handleSubmitReport}
                          className="mt-5 space-y-4 rounded-xl border border-green-200 bg-white p-5"
                        >
                          <div>
                            <h3 className="font-bold text-gray-800">
                              แจ้งพบสิ่งของด้วยประกาศเดิม
                            </h3>

                            <p className="text-sm text-gray-500 mt-1">
                              ไม่ต้องลงประกาศใหม่ กรุณากรอกรหัสประกาศพบของและ PIN ที่ตั้งไว้ตอนลงประกาศ
                            </p>
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              รหัสประกาศพบของ *
                            </label>

                            <input
                              type="text"
                              required
                              maxLength={14}
                              value={foundReferenceId}
                              onChange={(e) =>
                                setFoundReferenceId(
                                  e.target.value.toUpperCase()
                                )
                              }
                              placeholder="เช่น FOUND-A1B2C3D4"
                              className="w-full border border-gray-300 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-green-500"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              PIN 6 หลัก *
                            </label>

                            <input
                              type="password"
                              required
                              inputMode="numeric"
                              maxLength={6}
                              pattern="[0-9]{6}"
                              value={foundPin}
                              onChange={(e) =>
                                setFoundPin(
                                  e.target.value.replace(/\D/g, "").slice(0, 6)
                                )
                              }
                              placeholder="กรอก PIN 6 หลัก"
                              className="w-full border border-gray-300 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-green-500"
                            />

                            <p className="text-xs text-gray-400 mt-1">
                              PIN ที่ใช้ตอนลงประกาศพบของ ไม่ใช่ PIN ของประกาศของหาย
                            </p>
                          </div>

                          {reportError && (
                            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
                              {reportError}
                            </div>
                          )}

                          <button
                            type="submit"
                            disabled={reportSubmitting}
                            className="w-full rounded-xl bg-green-600 hover:bg-green-700 disabled:bg-green-300 text-white font-semibold py-3 px-4"
                          >
                            {reportSubmitting
                              ? "กำลังตรวจสอบและส่งแจ้งเตือน..."
                              : "ยืนยันการแจ้งพบสิ่งของ"}
                          </button>
                        </form>
                      )}
                    </>
                  ) : (
                    <div className="mt-5 rounded-xl border border-green-200 bg-white p-5">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl text-green-600">✓</span>
                        <h3 className="font-bold text-green-800">
                          แจ้งพบสิ่งของสำเร็จแล้ว
                        </h3>
                      </div>

                      <p className="text-sm text-gray-600 mt-2">
                        ระบบส่งการแจ้งเตือนไปยังเจ้าของประกาศของหายแล้ว กรุณารอเจ้าของประกาศตรวจสอบและยืนยัน
                      </p>

                      <p className="text-sm text-gray-500 mt-3">
                        คุณไม่จำเป็นต้องลงประกาศพบของซ้ำอีก
                      </p>
                    </div>
                  )}

                  {/* วิธีที่ 2 สร้างประกาศพบของใหม่ */}
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() => {
                        if (showNewFoundForm) {
                          setShowNewFoundForm(false);
                        } else {
                          openNewFoundForm();
                        }
                      }}
                      className="w-full rounded-xl border-2 border-blue-500 bg-white hover:bg-blue-50 text-blue-700 font-semibold py-3 px-4"
                    >
                      {showNewFoundForm
                        ? "ปิดแบบฟอร์มแจ้งพบของใหม่"
                        : "เพิ่มแจ้งพบด้วย"}
                    </button>

                    {showNewFoundForm && (
                      <div className="mt-5 rounded-xl border border-blue-200 bg-white p-5">
                        {newFoundSuccess ? (
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-2xl text-green-600">✓</span>
                              <h3 className="font-bold text-green-800">
                                สร้างประกาศพบของสำเร็จแล้ว
                              </h3>
                            </div>

                            <p className="mt-3 text-sm text-gray-600">
                              ระบบเชื่อมประกาศพบของนี้กับประกาศของหายแล้ว เจ้าของประกาศสามารถเข้ามาตรวจสอบได้
                            </p>

                            <div className="mt-4 rounded-xl bg-green-50 border border-green-200 p-4">
                              <p className="text-sm text-gray-600">
                                รหัสประกาศพบของของคุณ
                              </p>

                              <p className="mt-1 text-lg font-bold text-green-800">
                                {newFoundReferenceId}
                              </p>

                              <p className="mt-2 text-xs text-gray-500">
                                กรุณาจดรหัสประกาศและเก็บ PIN ไว้สำหรับจัดการประกาศ
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => setShowNewFoundForm(false)}
                              className="mt-4 w-full rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3"
                            >
                              เสร็จสิ้น
                            </button>
                          </div>
                        ) : (
                          <form
                            onSubmit={handleSubmitNewFound}
                            className="space-y-4"
                          >
                            <div>
                              <h3 className="font-bold text-gray-800">
                                เพิ่มประกาศพบของใหม่
                              </h3>

                              <p className="mt-1 text-sm text-gray-500">
                                กรอกรายละเอียดสิ่งของที่คุณพบ พร้อมแนบรูปภาพ ระบบจะเชื่อมรายการนี้กับประกาศของหายปัจจุบัน
                              </p>
                            </div>

                            {/* รูปภาพ */}
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                รูปภาพสิ่งของที่พบ *
                              </label>

                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                required
                                onChange={(e) =>
                                  setNewFoundImage(
                                    e.target.files?.[0] || null
                                  )
                                }
                                className="w-full border border-gray-300 rounded-xl px-3 py-3 text-sm"
                              />

                              <p className="mt-1 text-xs text-gray-400">
                                รองรับ JPG, PNG, WEBP ขนาดไม่เกิน 5 MB
                              </p>

                              {newFoundImage && (
                                <p className="mt-2 text-sm text-green-700">
                                  เลือกไฟล์: {newFoundImage.name}
                                </p>
                              )}
                            </div>

                            {/* ชื่อสิ่งของ */}
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                ชื่อสิ่งของ *
                              </label>

                              <input
                                type="text"
                                required
                                maxLength={150}
                                value={newFoundName}
                                onChange={(e) =>
                                  setNewFoundName(e.target.value)
                                }
                                className="w-full border border-gray-300 rounded-xl px-4 py-3"
                              />
                            </div>

                            {/* หมวดหมู่ */}
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                หมวดหมู่ *
                              </label>

                              <input
                                type="text"
                                required
                                maxLength={100}
                                value={newFoundCategory}
                                onChange={(e) =>
                                  setNewFoundCategory(e.target.value)
                                }
                                className="w-full border border-gray-300 rounded-xl px-4 py-3"
                              />
                            </div>

                            {/* สีและยี่ห้อ */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  สี
                                </label>

                                <input
                                  type="text"
                                  maxLength={100}
                                  value={newFoundColor}
                                  onChange={(e) =>
                                    setNewFoundColor(e.target.value)
                                  }
                                  placeholder="เช่น ดำ"
                                  className="w-full border border-gray-300 rounded-xl px-4 py-3"
                                />
                              </div>

                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  ยี่ห้อ
                                </label>

                                <input
                                  type="text"
                                  maxLength={100}
                                  value={newFoundBrand}
                                  onChange={(e) =>
                                    setNewFoundBrand(e.target.value)
                                  }
                                  placeholder="ถ้าไม่มีให้เว้นว่าง"
                                  className="w-full border border-gray-300 rounded-xl px-4 py-3"
                                />
                              </div>
                            </div>

                            {/* รายละเอียดเพิ่มเติม */}
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                รายละเอียดเพิ่มเติม
                              </label>

                              <textarea
                                rows={3}
                                maxLength={2000}
                                value={newFoundDescription}
                                onChange={(e) =>
                                  setNewFoundDescription(e.target.value)
                                }
                                placeholder="รายละเอียดหรือลักษณะพิเศษของสิ่งของ"
                                className="w-full border border-gray-300 rounded-xl px-4 py-3 resize-y"
                              />
                            </div>

                            {/* วันที่พบ */}
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                วันที่พบ *
                              </label>

                              <input
                                type="date"
                                required
                                value={newFoundDate}
                                onChange={(e) =>
                                  setNewFoundDate(e.target.value)
                                }
                                className="w-full border border-gray-300 rounded-xl px-4 py-3"
                              />
                            </div>

                            {/* สถานที่พบ */}
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                สถานที่พบ *
                              </label>

                              <input
                                type="text"
                                required
                                maxLength={300}
                                value={newFoundLocation}
                                onChange={(e) =>
                                  setNewFoundLocation(e.target.value)
                                }
                                placeholder="ระบุสถานที่ที่พบสิ่งของ"
                                className="w-full border border-gray-300 rounded-xl px-4 py-3"
                              />
                            </div>

                            <hr />

                            {/* ข้อมูลติดต่อ */}
                            <div>
                              <h4 className="font-semibold text-gray-800">
                                ข้อมูลสำหรับติดต่อและจัดการประกาศ
                              </h4>

                              <p className="mt-1 text-xs text-gray-500">
                                เบอร์โทรและ PIN จะไม่แสดงต่อสาธารณะ
                              </p>
                            </div>

                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                เบอร์โทรศัพท์มือถือ *
                              </label>

                              <input
                                type="tel"
                                required
                                inputMode="numeric"
                                maxLength={10}
                                pattern="0[0-9]{9}"
                                value={newFoundContact}
                                onChange={(e) =>
                                  setNewFoundContact(
                                    e.target.value.replace(/\D/g, "").slice(0, 10)
                                  )
                                }
                                placeholder="เช่น 0812345678"
                                className="w-full border border-gray-300 rounded-xl px-4 py-3"
                              />
                            </div>

                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                ตั้ง PIN 6 หลัก *
                              </label>

                              <input
                                type="password"
                                required
                                inputMode="numeric"
                                maxLength={6}
                                pattern="[0-9]{6}"
                                value={newFoundPin}
                                onChange={(e) =>
                                  setNewFoundPin(
                                    e.target.value.replace(/\D/g, "").slice(0, 6)
                                  )
                                }
                                placeholder="ตั้ง PIN สำหรับจัดการประกาศ"
                                className="w-full border border-gray-300 rounded-xl px-4 py-3"
                              />

                              <p className="mt-1 text-xs text-gray-400">
                                จดจำ PIN นี้ไว้ เพราะต้องใช้ร่วมกับรหัสประกาศพบของ
                              </p>
                            </div>

                            {newFoundError && (
                              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
                                {newFoundError}
                              </div>
                            )}

                            <button
                              type="submit"
                              disabled={newFoundSubmitting}
                              className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-semibold py-3 px-4"
                            >
                              {newFoundSubmitting
                                ? "กำลังบันทึกและตรวจสอบรายการ..."
                                : "ยืนยันการแจ้งพบของใหม่"}
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}

              {isFound && (
                <p className="text-sm text-gray-600 mt-4">
                  เพื่อความปลอดภัย กรุณาส่งคำขอรับคืนสิ่งของผ่านแบบฟอร์ม โดยไม่เปิดเผยข้อมูลติดต่อของผู้พบของต่อสาธารณะ
                </p>
              )}
            </div>

            {/* แบบฟอร์มขอรับสิ่งของคืน */}
            {isFound && (
              <section
                id="return-request"
                className="mt-8 scroll-mt-6 border border-gray-200 rounded-2xl p-5 md:p-6"
              >
                <h2 className="text-xl font-bold text-gray-800">
                  แจ้งความประสงค์ขอรับสิ่งของคืน
                </h2>

                <p className="text-sm text-gray-500 mt-2">
                  กรอกข้อมูลเพื่อแจ้งให้ผู้พบของทราบว่าคุณต้องการติดต่อรับสิ่งของคืน
                </p>

                {requestSuccess ? (
                  <div className="mt-5 rounded-xl border border-green-200 bg-green-50 p-5">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl text-green-600">✓</span>

                      <h3 className="font-bold text-green-800">
                        ส่งคำขอรับคืนสำเร็จแล้ว
                      </h3>
                    </div>

                    <p className="mt-2 text-sm text-green-700">
                      ระบบได้รับคำขอของคุณเรียบร้อยแล้ว
                    </p>

                    <div className="mt-5 rounded-xl border border-green-200 bg-white p-4">
                      <h4 className="font-bold text-gray-800">
                        ขั้นตอนต่อไป
                      </h4>

                      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-gray-700">
                        <li>
                          กรุณารอผู้พบของติดต่อกลับตามช่องทางที่คุณแจ้งไว้
                        </li>
                        <li>
                          ติดต่อพูดคุยและนัดวัน เวลา และสถานที่รับสิ่งของ
                        </li>
                        <li>
                          ตรวจสอบรายละเอียดสิ่งของก่อนรับคืน
                        </li>
                      </ol>
                    </div>

                    <p className="mt-4 text-sm font-medium text-gray-700">
                      รหัสประกาศ: {item.reference_id}
                    </p>

                    <button
                      type="button"
                      onClick={() => setRequestSuccess(false)}
                      className="mt-4 text-sm text-blue-600 hover:underline"
                    >
                      กลับไปยังแบบฟอร์ม
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSubmitRequest}
                    className="mt-5 space-y-4"
                  >
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        ชื่อผู้ติดต่อ *
                      </label>

                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={requesterName}
                        onChange={(e) =>
                          setRequesterName(e.target.value)
                        }
                        placeholder="กรอกชื่อของคุณ"
                        className="w-full border border-gray-300 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        เบอร์โทรหรือช่องทางติดต่อกลับ *
                      </label>

                      <input
                        type="text"
                        required
                        maxLength={150}
                        value={requesterContact}
                        onChange={(e) =>
                          setRequesterContact(e.target.value)
                        }
                        placeholder="เช่น 0900000000 หรือ LINE ID"
                        className="w-full border border-gray-300 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        รายละเอียดเพื่อยืนยันความเป็นเจ้าของ *
                      </label>

                      <textarea
                        required
                        maxLength={2000}
                        rows={4}
                        value={ownershipDetails}
                        onChange={(e) =>
                          setOwnershipDetails(e.target.value)
                        }
                        placeholder="เช่น มีรอยขีดข่วนตรงมุมกระเป๋า ภายในมีพวงกุญแจ..."
                        className="w-full border border-gray-300 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500 resize-y"
                      />

                      <p className="text-xs text-gray-400 mt-1">
                        ระบุรายละเอียดที่ช่วยยืนยันว่าเป็นเจ้าของจริง
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        ข้อความเพิ่มเติม (ไม่บังคับ)
                      </label>

                      <textarea
                        maxLength={1000}
                        rows={3}
                        value={message}
                        onChange={(e) =>
                          setMessage(e.target.value)
                        }
                        placeholder="ข้อความที่ต้องการแจ้งผู้พบของ..."
                        className="w-full border border-gray-300 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500 resize-y"
                      />
                    </div>

                    {requestError && (
                      <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
                        {requestError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-semibold py-3 px-4"
                    >
                      {submitting
                        ? "กำลังส่งคำขอ..."
                        : "ส่งคำขอรับคืนสิ่งของ"}
                    </button>

                    <p className="text-xs text-gray-400">
                      ข้อมูลติดต่อจะถูกใช้เพื่อให้ผู้พบของติดต่อกลับและประสานงานการคืนสิ่งของ
                    </p>
                  </form>
                )}
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

export default function ItemDetailPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
          <p className="text-gray-600">
            กำลังโหลดหน้ารายละเอียด...
          </p>
        </main>
      }
    >
      <ItemDetailContent />
    </Suspense>
  );
}
