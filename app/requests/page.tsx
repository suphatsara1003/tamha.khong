
"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";

type ReturnRequest = {
  id: string;
  requester_name: string;
  requester_contact: string;
  ownership_details: string;
  message: string | null;
  status: string;
  ai_status: string;
  ai_score: number | null;
  ai_assessment: string | null;
  created_at: string;
  updated_at: string;
};

type Item = {
  id: string;
  reference_id: string;
  name: string;
};

type ApiResponse = {
  success: boolean;
  message?: string;
  item?: Item;
  total?: number;
  requests?: ReturnRequest[];
  request?: {
    id: string;
    status: string;
    updated_at: string;
  };
};

export default function RequestsPage() {
  const [referenceId, setReferenceId] = useState("");
  const [pin, setPin] = useState("");
  const [item, setItem] = useState<Item | null>(null);
  const [requests, setRequests] = useState<ReturnRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // โหลดข้อมูลคำขอรับคืน
  const loadRequests = useCallback(async (id: string, secret: string) => {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/return-requests/manage", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          referenceId: id.trim().toUpperCase(),
          pin: secret,
        }),
      });

      const data: ApiResponse = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "ไม่สามารถดึงข้อมูลคำขอได้");
      }

      setItem(data.item ?? null);
      setRequests(data.requests ?? []);

      return true;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "เกิดข้อผิดพลาด กรุณาลองใหม่"
      );
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  // รับรหัสประกาศและ PIN จากหน้า manage อัตโนมัติ
  useEffect(() => {
    const savedAccess = sessionStorage.getItem("returnRequestAccess");

    if (!savedAccess) return;

    // อ่านแล้วลบทิ้งทันที ไม่เก็บ PIN ไว้ใน sessionStorage
    sessionStorage.removeItem("returnRequestAccess");

    try {
      const access = JSON.parse(savedAccess);

      const savedReferenceId = access.referenceId;
      const savedPin = access.pin;

      if (
        typeof savedReferenceId !== "string" ||
        typeof savedPin !== "string" ||
        !/^\d{6}$/.test(savedPin)
      ) {
        setError("ข้อมูลสำหรับตรวจสอบไม่ถูกต้อง กรุณากรอกข้อมูลใหม่");
        return;
      }

      setReferenceId(savedReferenceId);
      setPin(savedPin);

      loadRequests(savedReferenceId, savedPin);
    } catch {
      setError("ไม่สามารถอ่านข้อมูลได้ กรุณากรอกรหัสประกาศและ PIN ใหม่");
    }
  }, [loadRequests]);

  // ตรวจสอบข้อมูลด้วยตนเอง
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setItem(null);
    setRequests([]);

    await loadRequests(referenceId, pin);
  }

  // ยืนยันการส่งมอบสิ่งของ
  async function handleReturned(requestId: string) {
    if (!pin) {
      setError("กรุณากรอก PIN 6 หลักเพื่อยืนยันการส่งมอบ");
      return;
    }

    const confirmed = window.confirm(
      "คุณได้ส่งมอบสิ่งของให้ผู้ขอรับคืนเรียบร้อยแล้วใช่หรือไม่?\n\nกรุณากดยืนยันเฉพาะเมื่อส่งมอบสิ่งของจริงแล้วเท่านั้น"
    );

    if (!confirmed) return;

    setUpdatingId(requestId);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/return-requests/manage", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          referenceId,
          pin,
          requestId,
          status: "returned",
        }),
      });

      const data: ApiResponse = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "ไม่สามารถบันทึกการส่งมอบได้");
      }

      setSuccess("บันทึกการส่งมอบสิ่งของเรียบร้อยแล้ว");

      // อัปเดตสถานะบนหน้าจอทันที
      // คง PIN ไว้เพื่อให้ยืนยันคำขออื่นต่อได้
      setRequests((previous) =>
        previous.map((request) =>
          request.id === requestId
            ? { ...request, status: "returned" }
            : request
        )
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "เกิดข้อผิดพลาด กรุณาลองใหม่"
      );
    } finally {
      setUpdatingId(null);
    }
  }

  function getStatusLabel(status: string) {
    if (status === "pending") return "รอติดต่อและนัดรับ";
    if (status === "returned") return "ส่งมอบสิ่งของคืนแล้ว";
    return status;
  }

  function getAIStatusLabel(status: string) {
    if (status === "completed") return "วิเคราะห์แล้ว";
    if (status === "failed") return "AI วิเคราะห์ไม่สำเร็จ";
    if (status === "pending") return "รอวิเคราะห์";
    return status;
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6">
          <Link href="/" className="text-sm text-blue-600 hover:underline">
            ← กลับหน้าหลัก
          </Link>
        </div>

        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">
            จัดการคำขอรับคืนสิ่งของ
          </h1>
          <p className="mt-2 text-gray-600">
            ตรวจสอบข้อมูลและติดต่อผู้ขอรับสิ่งของคืน
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">
            {success}
          </div>
        )}

        {/* แสดงแบบฟอร์มเมื่อยังไม่ได้ตรวจสอบประกาศ */}
        {!item && (
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
          >
            <div className="mb-4">
              <label className="mb-2 block text-sm font-medium text-gray-700">
                รหัสประกาศของที่พบ
              </label>
              <input
                type="text"
                value={referenceId}
                onChange={(event) => setReferenceId(event.target.value)}
                placeholder="เช่น FOUND-XXXXXXXX"
                required
                className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="mb-5">
              <label className="mb-2 block text-sm font-medium text-gray-700">
                PIN 6 หลัก
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                pattern="[0-9]{6}"
                value={pin}
                onChange={(event) =>
                  setPin(event.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="กรอก PIN 6 หลัก"
                required
                className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <button
              type="submit"
              disabled={loading || pin.length !== 6 || !referenceId.trim()}
              className="w-full rounded-lg bg-blue-600 px-4 py-3 font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-400"
            >
              {loading ? "กำลังตรวจสอบ..." : "ตรวจสอบและดูคำขอ"}
            </button>
          </form>
        )}

        {loading && !item && (
          <p className="mt-5 text-center text-sm text-gray-500">
            กำลังโหลดข้อมูลคำขอรับคืน...
          </p>
        )}

        {item && (
          <section className="mt-8">
            <div className="rounded-xl border border-green-200 bg-green-50 p-5">
              <p className="text-sm text-green-700">
                ตรวจสอบเจ้าของประกาศสำเร็จ
              </p>
              <h2 className="mt-1 text-xl font-bold text-gray-900">
                {item.name}
              </h2>
              <p className="mt-1 text-sm text-gray-600">
                รหัสประกาศ: {item.reference_id}
              </p>
              <p className="mt-3 font-medium text-green-800">
                พบคำขอรับคืนทั้งหมด {requests.length} รายการ
              </p>
            </div>

            <div className="mt-4 space-y-5">
              {requests.length === 0 ? (
                <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
                  ยังไม่มีผู้แจ้งขอรับสิ่งของคืน
                </div>
              ) : (
                requests.map((request, index) => (
                  <article
                    key={request.id}
                    className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-bold text-gray-900">
                        คำขอที่ {index + 1}: {request.requester_name}
                      </h3>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          request.status === "returned"
                            ? "bg-green-100 text-green-800"
                            : "bg-yellow-100 text-yellow-800"
                        }`}
                      >
                        {getStatusLabel(request.status)}
                      </span>
                    </div>

                    <div className="mt-4 space-y-4 text-sm">
                      <div>
                        <p className="font-medium text-gray-500">
                          เบอร์โทรศัพท์ / ช่องทางติดต่อ
                        </p>
                        <a
                          href={`tel:${request.requester_contact.replace(/[^\d+]/g, "")}`}
                          className="mt-1 inline-block text-lg font-semibold text-blue-700 hover:underline"
                        >
                          {request.requester_contact}
                        </a>
                        <p className="mt-1 text-xs text-gray-500">
                          ติดต่อผู้ขอเพื่อสอบถามและนัดวัน เวลา และสถานที่รับสิ่งของ
                        </p>
                      </div>

                      <div>
                        <p className="font-medium text-gray-500">
                          รายละเอียดที่ใช้ยืนยันความเป็นเจ้าของ
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-gray-900">
                          {request.ownership_details}
                        </p>
                      </div>

                      {request.message && (
                        <div>
                          <p className="font-medium text-gray-500">
                            ข้อความเพิ่มเติม
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-gray-900">
                            {request.message}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="mt-5 rounded-lg bg-blue-50 p-4">
                      <h4 className="font-semibold text-blue-900">
                        ผลการวิเคราะห์จาก AI
                      </h4>
                      <p className="mt-2 text-sm text-blue-800">
                        สถานะ: {getAIStatusLabel(request.ai_status)}
                      </p>

                      {request.ai_score !== null && (
                        <p className="mt-1 text-sm text-blue-800">
                          คะแนนความสอดคล้อง: {request.ai_score}/100
                        </p>
                      )}

                      {request.ai_assessment && (
                        <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">
                          {request.ai_assessment}
                        </p>
                      )}

                      <p className="mt-2 text-xs text-gray-500">
                        AI เป็นเพียงตัวช่วยวิเคราะห์ ไม่สามารถยืนยันตัวตนเจ้าของได้
                        ควรติดต่อและตรวจสอบรายละเอียดก่อนส่งมอบ
                      </p>
                    </div>

                    <p className="mt-4 text-xs text-gray-400">
                      ส่งคำขอเมื่อ:{" "}
                      {new Date(request.created_at).toLocaleString("th-TH")}
                    </p>

                    <div className="mt-5 border-t border-gray-100 pt-4">
                      {request.status === "pending" && (
                        <div>
                          <div className="mb-3 rounded-lg border border-red-300 bg-red-50 p-3">
                            <p className="text-sm font-bold text-red-700">
                              ⚠ กรุณาติดต่อผู้ขอและนัดหมายรับสิ่งของ
                              เมื่อส่งมอบให้เรียบร้อยแล้วจึงกดยืนยันด้านล่าง
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={updatingId !== null || pin.length !== 6}
                            onClick={() => handleReturned(request.id)}
                            className="w-full rounded-lg bg-green-600 px-4 py-3 text-sm font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-gray-400"
                          >
                            {updatingId === request.id
                              ? "กำลังบันทึก..."
                              : "ยืนยันส่งมอบสิ่งของคืนแล้ว"}
                          </button>

                          {pin.length !== 6 && (
                            <p className="mt-2 text-xs text-orange-700">
                              กรุณากรอก PIN 6 หลักอีกครั้งก่อนยืนยันการส่งมอบ
                            </p>
                          )}
                        </div>
                      )}

                      {request.status === "returned" && (
                        <p className="text-sm font-medium text-green-700">
                          ส่งมอบสิ่งของคืนเรียบร้อยแล้ว
                        </p>
                      )}
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        )}

        <div className="mt-8 text-center">
          <Link
            href="/manage"
            className="text-sm text-blue-600 hover:underline"
          >
            ไปหน้าจัดการประกาศของฉัน
          </Link>
        </div>
      </div>
    </main>
  );
}
