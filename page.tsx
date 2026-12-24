
"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { formatThaiDate, thaiDateToISO } from "@/app/lib/date";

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
  contact: string;
  status: string;
  type: "lost" | "found";
};

type PossibleMatch = {
  id: string;
  image_score: number | null;
  detail_score: number;
  total_score: number;
  status: string;
  created_at: string;
  found_items: {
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
  };
};

type ItemForm = {
  name: string;
  category: string;
  color: string;
  brand: string;
  description: string;
  date: string;
  location: string;
  contact: string;
};

const emptyForm: ItemForm = {
  name: "",
  category: "",
  color: "",
  brand: "",
  description: "",
  date: "",
  location: "",
  contact: "",
};

export default function ManagePage() {
  const [referenceId, setReferenceId] = useState("");
  const [pin, setPin] = useState("");
  const [item, setItem] = useState<Item | null>(null);
  const [possibleMatches, setPossibleMatches] = useState<PossibleMatch[]>([]);
  const [form, setForm] = useState<ItemForm>(emptyForm);

  const [visibleContacts, setVisibleContacts] = useState<
    Record<string, string>
  >({});

  const [matchActionLoading, setMatchActionLoading] = useState<string | null>(
    null
  );

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [returnTotal, setReturnTotal] = useState<number | null>(null);
  const [returnError, setReturnError] = useState("");

  function updateForm(field: keyof ItemForm, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  // ยืนยันว่าเป็นสิ่งของของตนเอง และแสดงเบอร์โทรผู้แจ้งพบ
  async function handleConfirmMatch(match: PossibleMatch) {
    if (
      match.status !== "confirmed" &&
      !window.confirm(
        "คุณยืนยันหรือไม่ว่าสิ่งของที่พบนี้เป็นของคุณ? เมื่อยืนยันแล้วระบบจะแสดงเบอร์โทรของผู้แจ้งพบ"
      )
    ) {
      return;
    }

    setMatchActionLoading(match.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/manage/matches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          referenceId,
          pin,
          matchId: match.id,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "ไม่สามารถยืนยันรายการจับคู่ได้"
        );
      }

      if (!data.contact) {
        throw new Error("ไม่พบเบอร์โทรศัพท์ของผู้แจ้งพบ");
      }

      setPossibleMatches((prev) =>
        prev.map((item) =>
          item.id === match.id
            ? { ...item, status: "confirmed" }
            : item
        )
      );

      setVisibleContacts((prev) => ({
        ...prev,
        [match.id]: data.contact,
      }));

      setMessage(
        data.message || "ยืนยันรายการจับคู่เรียบร้อยแล้ว"
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "เกิดข้อผิดพลาดในการยืนยันรายการจับคู่"
      );
    } finally {
      setMatchActionLoading(null);
    }
  }

  // ปฏิเสธรายการจับคู่ โดยไม่ลบประกาศพบของจริง
  async function handleRejectMatch(match: PossibleMatch) {
    const confirmed = window.confirm(
      "ต้องการลบรายการนี้ออกจากรายการที่ AI พบใช่หรือไม่? ประกาศพบของจริงจะยังอยู่ในระบบ"
    );

    if (!confirmed) return;

    setMatchActionLoading(match.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/manage/matches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          referenceId,
          pin,
          matchId: match.id,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "ไม่สามารถลบรายการจับคู่ได้");
      }

      setPossibleMatches((prev) =>
        prev.filter((item) => item.id !== match.id)
      );

      setVisibleContacts((prev) => {
        const updated = { ...prev };
        delete updated[match.id];
        return updated;
      });

      setMessage(data.message || "ลบรายการจับคู่เรียบร้อยแล้ว");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "เกิดข้อผิดพลาดในการลบรายการจับคู่"
      );
    } finally {
      setMatchActionLoading(null);
    }
  }

  // ตรวจสอบเจ้าของประกาศ
  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setLoading(true);
    setError("");
    setMessage("");
    setItem(null);
    setPossibleMatches([]);
    setVisibleContacts({});
    setReturnTotal(null);
    setReturnError("");

    try {
      const id = referenceId.trim().toUpperCase();

      const response = await fetch("/api/manage", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          referenceId: id,
          pin,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "ไม่สามารถตรวจสอบประกาศได้");
      }

      const foundItem: Item = data.item;

      setPossibleMatches(
        foundItem.type === "lost" ? data.possibleMatches ?? [] : []
      );

      setItem(foundItem);
      setReferenceId(foundItem.reference_id);

      // แปลงวันที่ ค.ศ. จากฐานข้อมูลเป็น พ.ศ. สำหรับแบบฟอร์ม
      setForm({
        name: foundItem.name || "",
        category: foundItem.category || "",
        color: foundItem.color || "",
        brand: foundItem.brand || "",
        description: foundItem.description || "",
        date: formatThaiDate(foundItem.date),
        location: foundItem.location || "",
        contact: foundItem.contact || "",
      });

      setMessage("ตรวจสอบเจ้าของประกาศสำเร็จ");

      // ตรวจสอบคำขอรับคืนเฉพาะประกาศพบของ
      if (foundItem.type === "found") {
        try {
          const requestResponse = await fetch(
            "/api/return-requests/manage",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                referenceId: foundItem.reference_id,
                pin,
              }),
            }
          );

          const requestData = await requestResponse.json();

          if (!requestResponse.ok || !requestData.success) {
            throw new Error(
              requestData.message || "ไม่สามารถตรวจสอบคำขอรับคืนได้"
            );
          }

          setReturnTotal(requestData.total ?? 0);
        } catch (err) {
          setReturnError(
            err instanceof Error
              ? err.message
              : "ไม่สามารถตรวจสอบคำขอรับคืนได้"
          );
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "เกิดข้อผิดพลาดในการตรวจสอบประกาศ"
      );
    } finally {
      setLoading(false);
    }
  }

  // แก้ไขประกาศ
  async function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!item) return;

    // แปลงวันที่ พ.ศ. เป็น ค.ศ. ก่อนส่ง API
    const isoDate = thaiDateToISO(form.date);

    if (!isoDate) {
      setError(
        "กรุณากรอกวันที่ให้ถูกต้องในรูปแบบ วัน/เดือน/ปี เช่น 09/12/2569"
      );
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/manage", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          referenceId: item.reference_id,
          pin,
          ...form,
          date: isoDate,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "ไม่สามารถแก้ไขประกาศได้");
      }

      // เก็บวันที่ใน state ของประกาศเป็น ค.ศ.
      setItem((prev) =>
        prev
          ? {
              ...prev,
              ...data.item,
              ...form,
              date: isoDate,
            }
          : null
      );

      // แสดงวันที่ในช่องกรอกเป็น พ.ศ.
      setForm((prev) => ({
        ...prev,
        date: formatThaiDate(isoDate),
      }));

      setMessage("แก้ไขประกาศสำเร็จ");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "เกิดข้อผิดพลาดในการแก้ไขประกาศ"
      );
    } finally {
      setLoading(false);
    }
  }

  // ปิดประกาศ
  async function handleDelete() {
    if (!item) return;

    const confirmed = window.confirm(
      "คุณต้องการปิดประกาศนี้ใช่หรือไม่?\nเมื่อปิดแล้ว ประกาศจะไม่แสดงในหน้ารายการอีก"
    );

    if (!confirmed) return;

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/manage", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          referenceId: item.reference_id,
          pin,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "ไม่สามารถปิดประกาศได้");
      }

      setItem(null);
      setPin("");
      setForm(emptyForm);
      setPossibleMatches([]);
      setVisibleContacts({});
      setReturnTotal(null);
      setMessage("ปิดประกาศเรียบร้อยแล้ว");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "เกิดข้อผิดพลาดในการปิดประกาศ"
      );
    } finally {
      setLoading(false);
    }
  }

  function getMatchStatus(status: string) {
    switch (status) {
      case "confirmed":
        return {
          label: "ยืนยันแล้ว",
          className: "bg-green-100 text-green-700",
        };

      case "rejected":
        return {
          label: "ไม่ตรงกัน",
          className: "bg-gray-100 text-gray-600",
        };

      default:
        return {
          label: "รอตรวจสอบ",
          className: "bg-amber-100 text-amber-700",
        };
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8">
          <Link
            href="/"
            className="text-sm text-blue-600 hover:underline"
          >
            ← กลับหน้าหลัก
          </Link>

          <h1 className="mt-4 text-3xl font-bold text-gray-900">
            จัดการรายการของฉัน
          </h1>

          <p className="mt-2 text-gray-600">
            กรอกรหัสประกาศและ PIN 6 หลักที่ตั้งไว้ตอนลงประกาศ
            เพื่อตรวจสอบ แก้ไข หรือปิดประกาศ
          </p>
        </div>

        {!item && (
          <section className="rounded-2xl border bg-white p-6 shadow-sm">
            <h2 className="mb-5 text-xl font-semibold text-gray-900">
              ตรวจสอบเจ้าของประกาศ
            </h2>

            <form onSubmit={handleVerify} className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  รหัสประกาศ
                </label>

                <input
                  type="text"
                  value={referenceId}
                  onChange={(e) => setReferenceId(e.target.value)}
                  placeholder="เช่น LOST-XXXXXXXX"
                  required
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  PIN 6 หลัก
                </label>

                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  value={pin}
                  onChange={(e) =>
                    setPin(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="กรอก PIN 6 หลัก"
                  required
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "กำลังตรวจสอบ..." : "ตรวจสอบประกาศ"}
              </button>
            </form>
          </section>
        )}

        {message && (
          <div className="my-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            {message}
          </div>
        )}

        {error && (
          <div className="my-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {item && (
          <div className="space-y-6">
            {/* แจ้งเตือนรายการที่ AI จับคู่ได้ */}
            {item.type === "lost" && (
              <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
                <div>
                  <h2 className="text-lg font-bold text-amber-900">
                    แจ้งเตือน: พบสิ่งของที่อาจตรงกับของที่คุณแจ้งหาย
                  </h2>

                  <p className="mt-2 text-sm text-amber-800">
                    ระบบ AI ช่วยค้นหารายการที่มีลักษณะใกล้เคียงกับสิ่งของของคุณ
                    กรุณาตรวจสอบรายละเอียด หากเป็นสิ่งของของคุณให้กดยืนยัน
                    เพื่อแสดงเบอร์โทรศัพท์ของผู้แจ้งพบ
                  </p>
                </div>

                {possibleMatches.length > 0 ? (
                  <div className="mt-5 space-y-4">
                    <p className="text-sm font-medium text-amber-900">
                      พบรายการที่อาจตรงกัน {possibleMatches.length} รายการ
                    </p>

                    {possibleMatches.map((match) => {
                      const found = match.found_items;
                      const matchStatus = getMatchStatus(match.status);

                      return (
                        <article
                          key={match.id}
                          className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 p-4">
                            <div>
                              <p className="text-xs text-gray-500">
                                รายการที่อาจตรงกัน
                              </p>

                              <p className="mt-1 font-semibold text-gray-900">
                                {found.name}
                              </p>
                            </div>

                            <span
                              className={`rounded-full px-3 py-1 text-xs font-semibold ${matchStatus.className}`}
                            >
                              {matchStatus.label}
                            </span>
                          </div>

                          {found.image_url ? (
                            <div className="flex max-h-64 justify-center bg-gray-50 p-3">
                              <img
                                src={found.image_url}
                                alt={found.name}
                                className="max-h-60 w-full rounded-lg object-contain"
                              />
                            </div>
                          ) : (
                            <div className="flex h-40 items-center justify-center bg-gray-50 text-sm text-gray-400">
                              ไม่มีรูปภาพสิ่งของ
                            </div>
                          )}

                          <div className="p-4">
                            <p className="text-sm text-gray-500">
                              รหัสประกาศ
                            </p>

                            <p className="font-medium text-gray-900">
                              {found.reference_id}
                            </p>

                            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <p className="text-xs text-gray-500">
                                  ประเภทสิ่งของ
                                </p>

                                <p className="text-sm font-medium text-gray-800">
                                  {found.category || "ไม่ระบุ"}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs text-gray-500">
                                  สี
                                </p>

                                <p className="text-sm font-medium text-gray-800">
                                  {found.color || "ไม่ระบุ"}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs text-gray-500">
                                  ยี่ห้อ
                                </p>

                                <p className="text-sm font-medium text-gray-800">
                                  {found.brand || "ไม่ระบุ"}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs text-gray-500">
                                  วันที่พบ
                                </p>

                                <p className="text-sm font-medium text-gray-800">
                                  {found.date
                                    ? formatThaiDate(found.date)
                                    : "ไม่ระบุ"}
                                </p>
                              </div>

                              <div className="sm:col-span-2">
                                <p className="text-xs text-gray-500">
                                  สถานที่พบ
                                </p>

                                <p className="text-sm font-medium text-gray-800">
                                  {found.location || "ไม่ระบุ"}
                                </p>
                              </div>
                            </div>

                            {found.description && (
                              <div className="mt-4 rounded-xl bg-gray-50 p-3">
                                <p className="text-xs text-gray-500">
                                  รายละเอียดเพิ่มเติม
                                </p>

                                <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">
                                  {found.description}
                                </p>
                              </div>
                            )}

                            {/* คะแนน AI */}
                            <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-4">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-medium text-blue-900">
                                  คะแนนความใกล้เคียงจาก AI
                                </span>

                                <span className="text-lg font-bold text-blue-700">
                                  {match.total_score}%
                                </span>
                              </div>

                              <div className="mt-2 h-2 overflow-hidden rounded-full bg-blue-100">
                                <div
                                  className="h-full rounded-full bg-blue-600"
                                  style={{
                                    width: `${Math.min(
                                      100,
                                      Math.max(0, match.total_score)
                                    )}%`,
                                  }}
                                />
                              </div>

                              <p className="mt-2 text-xs text-blue-700">
                                คะแนนนี้เป็นเพียงการประเมินความคล้ายคลึง
                                ไม่ใช่การยืนยันว่าเป็นสิ่งของของคุณ
                              </p>
                            </div>

                            {/* ปุ่มยืนยันและปฏิเสธรายการจับคู่ */}
                            <div className="mt-5 space-y-3">
                              {visibleContacts[match.id] ? (
                                <div className="rounded-xl border border-green-200 bg-green-50 p-4">
                                  <p className="font-semibold text-green-800">
                                    ยืนยันแล้วว่าเป็นสิ่งของของคุณ
                                  </p>

                                  <p className="mt-2 text-sm text-green-700">
                                    เบอร์โทรศัพท์ผู้แจ้งพบ
                                  </p>

                                  <p className="mt-1 text-lg font-bold text-green-800">
                                    {visibleContacts[match.id]}
                                  </p>

                                  <a
                                    href={`tel:${visibleContacts[match.id]}`}
                                    className="mt-3 flex w-full items-center justify-center rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-green-700"
                                  >
                                    โทรหาผู้แจ้งพบ
                                  </a>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleConfirmMatch(match)}
                                  disabled={matchActionLoading === match.id}
                                  className="flex w-full items-center justify-center rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {matchActionLoading === match.id
                                    ? "กำลังยืนยัน..."
                                    : match.status === "confirmed"
                                      ? "แสดงเบอร์โทรผู้แจ้งพบ"
                                      : "ใช่ เป็นของฉัน"}
                                </button>
                              )}

                              {match.status !== "confirmed" && (
                                <button
                                  type="button"
                                  onClick={() => handleRejectMatch(match)}
                                  disabled={matchActionLoading === match.id}
                                  className="flex w-full items-center justify-center rounded-xl border border-red-500 px-4 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {matchActionLoading === match.id
                                    ? "กำลังดำเนินการ..."
                                    : "ไม่ใช่ของฉัน / ลบออก"}
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-white p-5 text-center">
                    <p className="font-medium text-gray-800">
                      ขณะนี้ยังไม่พบรายการที่อาจตรงกัน
                    </p>

                    <p className="mt-2 text-sm text-gray-500">
                      หากมีรายการใหม่ กรุณากลับมาตรวจสอบอีกครั้ง
                    </p>
                  </div>
                )}
              </section>
            )}

            {/* คำขอรับคืนเฉพาะประกาศพบของ */}
            {item.type === "found" && (
              <section className="rounded-2xl border border-blue-200 bg-blue-50 p-5">
                <h2 className="font-semibold text-blue-900">
                  คำขอรับคืนสิ่งของ
                </h2>

                {returnTotal !== null ? (
                  <>
                    <p className="mt-2 text-sm text-blue-800">
                      มีคำขอรับคืนทั้งหมด {returnTotal} รายการ
                    </p>

                    <button
                      type="button"
                      onClick={() => {
                        sessionStorage.setItem(
                          "returnRequestAccess",
                          JSON.stringify({
                            referenceId: item.reference_id,
                            pin,
                          })
                        );

                        window.location.href = "/requests";
                      }}
                      className="mt-4 inline-block rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                      ตรวจสอบคำขอรับคืน
                    </button>
                  </>
                ) : returnError ? (
                  <p className="mt-2 text-sm text-red-600">
                    {returnError}
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-blue-800">
                    กำลังตรวจสอบคำขอรับคืน...
                  </p>
                )}
              </section>
            )}

            {/* รายละเอียดและแก้ไขประกาศ */}
            <section className="rounded-2xl border bg-white p-6 shadow-sm">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">
                    รายละเอียดประกาศ
                  </h2>

                  <p className="mt-1 text-sm text-gray-500">
                    รหัสประกาศ: {item.reference_id}
                  </p>
                </div>

                <span
                  className={`rounded-full px-3 py-1 text-sm font-medium ${
                    item.type === "lost"
                      ? "bg-orange-100 text-orange-700"
                      : "bg-green-100 text-green-700"
                  }`}
                >
                  {item.type === "lost" ? "แจ้งของหาย" : "แจ้งพบของ"}
                </span>
              </div>

              {item.image_url && (
                <div className="mb-6">
                  <img
                    src={item.image_url}
                    alt={item.name}
                    className="max-h-72 w-full rounded-xl object-contain"
                  />
                </div>
              )}

              <form onSubmit={handleUpdate} className="space-y-5">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    ชื่อสิ่งของ *
                  </label>

                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => updateForm("name", e.target.value)}
                    required
                    maxLength={150}
                    className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    ประเภทสิ่งของ *
                  </label>

                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => updateForm("category", e.target.value)}
                    required
                    maxLength={100}
                    className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-blue-500"
                  />
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-gray-700">
                      สี
                    </label>

                    <input
                      type="text"
                      value={form.color}
                      onChange={(e) => updateForm("color", e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-gray-700">
                      ยี่ห้อ
                    </label>

                    <input
                      type="text"
                      value={form.brand}
                      onChange={(e) => updateForm("brand", e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    รายละเอียดเพิ่มเติม
                  </label>

                  <textarea
                    value={form.description}
                    onChange={(e) =>
                      updateForm("description", e.target.value)
                    }
                    rows={4}
                    maxLength={2000}
                    className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-blue-500"
                  />
                </div>

                {/* วันที่แบบ วัน/เดือน/ปี พ.ศ. */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    วันที่ *
                  </label>

                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    pattern="\d{2}/\d{2}/\d{4}"
                    value={form.date}
                    onChange={(e) => updateForm("date", e.target.value)}
                    placeholder="วว/ดด/ปปปป เช่น 09/12/2569"
                    required
                    className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-blue-500"
                  />

                  <p className="mt-2 text-xs text-gray-500">
                    กรุณากรอกวันที่เป็น วัน/เดือน/ปี เช่น 09/12/2569
                  </p>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    สถานที่ *
                  </label>

                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => updateForm("location", e.target.value)}
                    required
                    maxLength={200}
                    className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    ช่องทางติดต่อ *
                  </label>

                  <input
                    type="text"
                    value={form.contact}
                    onChange={(e) => updateForm("contact", e.target.value)}
                    required
                    maxLength={150}
                    className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-blue-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {loading ? "กำลังบันทึก..." : "บันทึกการแก้ไข"}
                </button>
              </form>
            </section>

            {/* ปิดประกาศ */}
            <section className="rounded-2xl border border-red-200 bg-white p-6">
              <h2 className="font-semibold text-red-700">
                ปิดประกาศ
              </h2>

              <p className="mt-2 text-sm text-gray-600">
                เมื่อปิดประกาศแล้ว รายการจะไม่แสดงในหน้าค้นหาและไม่ถูกนำไปจับคู่ใหม่
              </p>

              <button
                type="button"
                onClick={handleDelete}
                disabled={loading}
                className="mt-4 rounded-xl border border-red-300 px-5 py-2.5 font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                ปิดประกาศนี้
              </button>
            </section>

            {/* กลับไปตรวจสอบประกาศอื่น */}
            <button
              type="button"
              onClick={() => {
                setItem(null);
                setPin("");
                setForm(emptyForm);
                setPossibleMatches([]);
                setVisibleContacts({});
                setReturnTotal(null);
                setReturnError("");
                setMessage("");
                setError("");
              }}
              className="w-full rounded-xl border border-gray-300 bg-white px-5 py-3 font-medium text-gray-700 hover:bg-gray-100"
            >
              กลับไปตรวจสอบประกาศอื่น
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
