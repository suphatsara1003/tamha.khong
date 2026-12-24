
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Item = {
  id: string;
  reference_id: string;
  name: string;
  category: string;
  color: string | null;
  description: string | null;
  date: string;
  location: string;
  image_url: string | null;
};

type Match = {
  id: string;
  image_score: number | null;
  detail_score: number;
  total_score: number;
  status: string;
  created_at: string;
  lost_items: Item | null;
  found_items: Item | null;
};

export default function MatchesPage() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadMatches() {
      try {
        const response = await fetch("/api/matches");
        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "ไม่สามารถโหลดผลการจับคู่ได้"
          );
        }

        setMatches(result.matches || []);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "เกิดข้อผิดพลาดในการโหลดข้อมูล"
        );
      } finally {
        setLoading(false);
      }
    }

    loadMatches();
  }, []);

  function formatDate(date: string) {
    if (!date) return "-";

    const parsed = new Date(`${date}T00:00:00`);

    return parsed.toLocaleDateString("th-TH", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  function statusLabel(status: string) {
    if (status === "confirmed") return "ยืนยันการจับคู่แล้ว";
    if (status === "rejected") return "ไม่ใช่รายการที่ตรงกัน";
    return "รอตรวจสอบ";
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link href="/" className="text-xl font-bold text-blue-700">
            ตามหาของ
          </Link>

          <Link
            href="/items"
            className="text-sm font-medium text-slate-600 hover:text-blue-600"
          >
            รายการทั้งหมด
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-5 py-10">
        <div className="mb-8">
          <p className="mb-2 text-sm font-semibold text-blue-600">
            AI MATCHING
          </p>

          <h1 className="text-3xl font-bold text-slate-900">
            ผลการจับคู่สิ่งของ
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            ระบบ AI ช่วยค้นหารายการของหายที่อาจตรงกับสิ่งของที่มีผู้พบ
          </p>
        </div>

        {loading && (
          <div className="rounded-2xl border bg-white p-10 text-center text-slate-500">
            กำลังโหลดผลการจับคู่...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-red-700">
            {error}
          </div>
        )}

        {!loading && !error && matches.length === 0 && (
          <div className="rounded-2xl border bg-white p-10 text-center">
            <div className="text-5xl">🔎</div>
            <h2 className="mt-4 text-lg font-bold">
              ยังไม่พบรายการที่จับคู่ได้
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              เมื่อมีรายการที่ตรงกัน ระบบจะแสดงผลที่หน้านี้
            </p>
          </div>
        )}

        {!loading && !error && matches.length > 0 && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-blue-100 bg-blue-50 p-5">
              <p className="text-sm text-blue-700">
                พบรายการที่ AI จับคู่ได้
              </p>
              <p className="mt-1 text-3xl font-bold text-blue-800">
                {matches.length} คู่
              </p>
            </div>

            {matches.map((match) => (
              <article
                key={match.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
                  <div>
                    <p className="text-sm text-slate-500">
                      คะแนนความสอดคล้องของรายการ
                    </p>
                    <p className="text-3xl font-bold text-green-600">
                      {Number(match.total_score).toFixed(1)}
                      <span className="text-base text-slate-400">
                        {" "}/ 100
                      </span>
                    </p>
                  </div>

                  <span className="rounded-full bg-amber-100 px-4 py-2 text-sm font-semibold text-amber-700">
                    {statusLabel(match.status)}
                  </span>
                </div>

                <div className="grid gap-5 p-5 md:grid-cols-2">
                  {[
                    { label: "รายการของหาย", item: match.lost_items },
                    { label: "รายการของที่พบ", item: match.found_items },
                  ].map(({ label, item }) => (
                    <div
                      key={label}
                      className="overflow-hidden rounded-xl border"
                    >
                      <div className="bg-slate-50 px-4 py-3 font-semibold">
                        {label}
                      </div>

                      {item?.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          className="h-64 w-full bg-slate-100 object-contain"
                        />
                      ) : (
                        <div className="flex h-64 items-center justify-center bg-slate-100 text-slate-400">
                          ไม่มีรูปภาพ
                        </div>
                      )}

                      <div className="space-y-2 p-4">
                        <h3 className="text-lg font-bold">
                          {item?.name || "-"}
                        </h3>

                        <p className="text-sm text-slate-500">
                          {item?.reference_id || "-"}
                        </p>

                        <p className="text-sm">
                          <strong>หมวดหมู่:</strong>{" "}
                          {item?.category || "-"}
                        </p>

                        <p className="text-sm">
                          <strong>สี:</strong>{" "}
                          {item?.color || "-"}
                        </p>

                        <p className="text-sm">
                          <strong>สถานที่:</strong>{" "}
                          {item?.location || "-"}
                        </p>

                        <p className="text-sm">
                          <strong>วันที่:</strong>{" "}
                          {item?.date ? formatDate(item.date) : "-"}
                        </p>

                        {item?.description && (
                          <p className="border-t pt-3 text-sm leading-6 text-slate-600">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3 border-t bg-slate-50 p-5 text-center">
                  <div>
                    <p className="text-xs text-slate-500">
                      คะแนนความคล้ายของภาพ
                    </p>

                    <p className="mt-1 text-xl font-bold">
                      {match.image_score !== null
                        ? `${Number(match.image_score).toFixed(1)} / 100`
                        : "ไม่ได้ใช้รูปภาพ"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">
                      คะแนนรายละเอียด
                    </p>

                    <p className="mt-1 text-xl font-bold">
                      {Number(match.detail_score).toFixed(1)}
                    </p>
                  </div>
                </div>

                <div className="p-5">
                  <p className="text-xs leading-6 text-slate-500">
                    หมายเหตุ: คะแนนนี้เป็นเพียงผลประเมินความสอดคล้องจาก AI
                    ไม่ใช่การยืนยันว่าเป็นสิ่งของชิ้นเดียวกัน
                    โปรดตรวจสอบข้อมูลก่อนดำเนินการรับคืน
                  </p>

                  <div className="mt-4 flex flex-wrap gap-3">
                    {match.lost_items && (
                      <Link
                        href={`/items/${match.lost_items.id}`}
                        className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600"
                      >
                        ดูรายการของหาย
                      </Link>
                    )}

                    {match.found_items && (
                      <Link
                        href={`/items/${match.found_items.id}`}
                        className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                      >
                        ดูรายการของที่พบ
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <footer className="border-t bg-white px-5 py-6 text-center text-xs text-slate-400">
        © 2026 ตามหาของ | Lost & Found
      </footer>
    </main>
  );
}
