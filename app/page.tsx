
"use client";

import { useState } from "react";
import Link from "next/link";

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

export default function Home() {
  const [keyword, setKeyword] = useState("");
  const [type, setType] = useState("all");
  const [searched, setSearched] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setLoading(true);
    setErrorMessage("");
    setSearched(true);

    try {
      const response = await fetch("/api/items");
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "ไม่สามารถโหลดรายการได้");
      }

      const allItems: Item[] = result.items || [];
      const searchKeyword = keyword.trim().toLowerCase();

      const filteredItems = allItems.filter((item) => {
        const matchesType =
          type === "all" || item.type === type;

        const searchableText = [
          item.name,
          item.category,
          item.color || "",
          item.brand || "",
          item.description || "",
          item.location,
        ]
          .join(" ")
          .toLowerCase();

        const matchesKeyword =
          !searchKeyword || searchableText.includes(searchKeyword);

        return matchesType && matchesKeyword;
      });

      setItems(filteredItems);
    } catch (error) {
      setItems([]);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "เกิดข้อผิดพลาดในการค้นหา"
      );
    } finally {
      setLoading(false);
    }
  }

  function formatDate(date: string) {
    if (!date) return "-";

    return new Date(`${date}T00:00:00`).toLocaleDateString("th-TH", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-800">
      {/* Header */}
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-2xl text-white">
              🔎
            </div>

            <div>
              <h1 className="text-xl font-bold text-blue-700">
                ตามหาของ
              </h1>
              <p className="text-xs text-slate-500">
                ระบบค้นหาสิ่งของสูญหาย
              </p>
            </div>
          </Link>

          <nav className="flex items-center gap-4 text-sm font-medium">
            <Link href="/" className="text-blue-700">
              หน้าหลัก
            </Link>

            <Link href="/lost" className="hidden hover:text-blue-700 sm:block">
              แจ้งของหาย
            </Link>

            <Link href="/found" className="hidden hover:text-blue-700 sm:block">
              แจ้งพบของ
            </Link>

            <Link href="/manage" className="hidden hover:text-blue-700 sm:block">
              จัดการรายการ
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-800 px-5 py-16 text-center text-white sm:py-20">
        <div className="mx-auto max-w-3xl">
          <span className="inline-block rounded-full border border-white/30 bg-white/10 px-4 py-2 text-sm">
            ✨ ช่วยให้การตามหาของง่ายขึ้น
          </span>

          <h2 className="mt-7 text-3xl font-bold leading-tight sm:text-5xl">
            ของหาย ตามหาได้
            <br />
            ของที่พบ ส่งคืนเจ้าของ
          </h2>

          <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-blue-100 sm:text-base">
            พื้นที่สำหรับแจ้งสิ่งของสูญหายและแจ้งพบสิ่งของ
            พร้อมระบบช่วยค้นหารายการที่ตรงกัน
          </p>

          {/* Search */}
          <form
            onSubmit={handleSearch}
            className="mx-auto mt-9 max-w-2xl rounded-2xl bg-white p-4 text-left shadow-xl"
          >
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              คุณกำลังตามหาสิ่งของอะไร?
            </label>

            <input
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="เช่น โทรศัพท์ กระเป๋าเงิน กุญแจ..."
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />

            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none focus:border-blue-500"
              >
                <option value="all">ทั้งหมด</option>
                <option value="lost">ของหาย</option>
                <option value="found">ของที่พบ</option>
              </select>

              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-blue-600 px-8 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "กำลังค้นหา..." : "🔍 ค้นหา"}
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Search Results */}
      <section className="mx-auto max-w-6xl px-5 py-12">
        {!searched && (
          <div className="py-8 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-blue-100 text-4xl">
              📦
            </div>

            <h3 className="mt-5 text-lg font-bold">
              ค้นหาสิ่งของที่คุณต้องการ
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              เลือกประเภทหรือพิมพ์ชื่อสิ่งของ แล้วกดค้นหา
            </p>
          </div>
        )}

        {loading && (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">
            กำลังโหลดรายการประกาศ...
          </div>
        )}

        {!loading && searched && errorMessage && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-red-700">
            {errorMessage}
          </div>
        )}

        {!loading && searched && !errorMessage && (
          <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold text-slate-900">
                  ผลการค้นหา
                </h3>

                <p className="mt-1 text-sm text-slate-500">
                  พบ {items.length} รายการ
                  {keyword.trim() && ` สำหรับ "${keyword.trim()}"`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSearched(false);
                  setItems([]);
                  setErrorMessage("");
                }}
                className="text-sm font-medium text-blue-600 hover:underline"
              >
                ล้างผลการค้นหา
              </button>
            </div>

            {items.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center">
                <div className="text-5xl">🔎</div>

                <h3 className="mt-4 text-lg font-bold">
                  ไม่พบรายการประกาศ
                </h3>

                <p className="mt-2 text-sm text-slate-500">
                  ลองเปลี่ยนคำค้นหาหรือเลือกประเภทประกาศอื่น
                </p>
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((item) => (
                  <article
                    key={`${item.type}-${item.id}`}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-md"
                  >
                    
<Link
  href={`/items/${item.id}`}
  className="relative flex h-52 items-center justify-center bg-slate-100"
>
  {item.image_url ? (
    <img
      src={item.image_url}
      alt={item.name}
      className="h-full w-full object-cover"
    />
  ) : (
    <div className="text-5xl">📦</div>
  )}

  <span
    className={`absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-semibold ${
      item.type === "lost"
        ? "bg-orange-100 text-orange-700"
        : "bg-blue-100 text-blue-700"
    }`}
  >
    {item.type === "lost" ? "ของหาย" : "พบของ"}
  </span>
</Link>


                    <div className="p-5">
                      <div className="flex items-start justify-between gap-2">
                        <Link
  href={`/items/${item.id}`}
  className="text-lg font-bold text-slate-900 hover:text-blue-600 hover:underline"
>
  {item.name}
</Link>

                        <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-600">
                          {item.category}
                        </span>
                      </div>

                      <div className="mt-3 space-y-2 text-sm text-slate-600">
                        {item.color && <p>🎨 สี: {item.color}</p>}
                        {item.brand && <p>🏷️ ยี่ห้อ / รุ่น: {item.brand}</p>}
                        <p>📍 สถานที่: {item.location}</p>
                        <p>📅 วันที่: {formatDate(item.date)}</p>
                      </div>

                      {item.description && (
                        <p className="mt-3 line-clamp-2 text-sm leading-6 text-slate-500">
                          {item.description}
                        </p>
                      )}

                      <div className="mt-4 border-t border-slate-100 pt-3">
                        <p className="text-xs text-slate-400">
                          รหัสอ้างอิง: {item.reference_id}
                        </p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      {/* Actions */}
      <section className="mx-auto max-w-6xl px-5 pb-16">
        <h3 className="mb-7 text-center text-xl font-bold">
          คุณต้องการทำอะไร?
        </h3>

        <div className="grid gap-5 sm:grid-cols-2">
          <Link
            href="/lost"
            className="group rounded-2xl border border-slate-200 bg-white p-7 transition hover:-translate-y-1 hover:border-orange-300 hover:shadow-lg"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-orange-50 text-3xl">
              😥
            </div>

            <h4 className="mt-5 text-lg font-bold group-hover:text-blue-700">
              แจ้งของหาย
            </h4>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              แจ้งรายละเอียดสิ่งของที่คุณทำหาย
              เพื่อช่วยให้ผู้ที่พบเห็นสามารถตามหาเจ้าของได้
            </p>

            <span className="mt-5 inline-block font-semibold text-blue-600">
              เริ่มแจ้งของหาย →
            </span>
          </Link>

          <Link
            href="/found"
            className="group rounded-2xl border border-slate-200 bg-white p-7 transition hover:-translate-y-1 hover:border-green-300 hover:shadow-lg"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-green-50 text-3xl">
              🎁
            </div>

            <h4 className="mt-5 text-lg font-bold group-hover:text-blue-700">
              แจ้งพบของ
            </h4>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              แจ้งสิ่งของที่คุณพบ เพื่อช่วยให้เจ้าของสามารถค้นหาและติดต่อขอรับคืนได้
            </p>

            <span className="mt-5 inline-block font-semibold text-blue-600">
              เริ่มแจ้งพบของ →
            </span>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white px-5 py-7 text-center">
        <h3 className="font-bold text-blue-700">ตามหาของ</h3>

        <p className="mt-2 text-xs text-slate-500">
          ระบบค้นหาและจับคู่สิ่งของสูญหาย
        </p>

        <p className="mt-2 text-xs text-slate-400">
          © 2026 ตามหาของ สงวนลิขสิทธิ์
        </p>
      </footer>
    </main>
  );
}
