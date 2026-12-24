
"use client";

import { useEffect, useMemo, useState } from "react";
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

export default function ItemsPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    async function loadItems() {
      try {
        setLoading(true);
        setErrorMessage("");

        const response = await fetch("/api/items");
        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "โหลดรายการไม่สำเร็จ");
        }

        setItems(result.items || []);
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "เกิดข้อผิดพลาดในการโหลดข้อมูล"
        );
      } finally {
        setLoading(false);
      }
    }

    loadItems();
  }, []);

  const categories = useMemo(() => {
    return Array.from(new Set(items.map((item) => item.category))).sort();
  }, [items]);

  const filteredItems = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return items.filter((item) => {
      const matchesType =
        typeFilter === "all" || item.type === typeFilter;

      const matchesCategory =
        categoryFilter === "all" ||
        item.category === categoryFilter;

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

      const matchesSearch =
        !keyword || searchableText.includes(keyword);

      return matchesType && matchesCategory && matchesSearch;
    });
  }, [items, search, typeFilter, categoryFilter]);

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
                Lost & Found
              </p>
            </div>
          </Link>

          <Link
            href="/"
            className="text-sm font-medium text-slate-500 hover:text-blue-600"
          >
            ← กลับหน้าหลัก
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-5 py-10">
        <div className="mb-8">
          <p className="mb-2 text-sm font-semibold text-blue-600">
            LOST & FOUND
          </p>

          <h2 className="text-3xl font-bold text-slate-900">
            รายการประกาศทั้งหมด
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            ค้นหาสิ่งของที่สูญหาย หรือดูรายการสิ่งของที่มีผู้พบ
          </p>
        </div>

        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="md:col-span-1">
              <label className="mb-2 block text-sm font-semibold">
                ค้นหาสิ่งของ
              </label>

              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อ สี ยี่ห้อ หรือสถานที่..."
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold">
                ประเภทประกาศ
              </label>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
              >
                <option value="all">ทั้งหมด</option>
                <option value="lost">ประกาศของหาย</option>
                <option value="found">ประกาศพบของ</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold">
                หมวดหมู่
              </label>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
              >
                <option value="all">ทุกหมวดหมู่</option>

                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            พบ <span className="font-bold text-blue-700">{filteredItems.length}</span> รายการ
          </p>

          <div className="flex gap-2">
            <Link
              href="/lost"
              className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600"
            >
              + แจ้งของหาย
            </Link>

            <Link
              href="/found"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              + แจ้งพบของ
            </Link>
          </div>
        </div>

        {loading && (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">
            กำลังโหลดรายการประกาศ...
          </div>
        )}

        {!loading && errorMessage && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-red-700">
            {errorMessage}
            <button
              onClick={() => window.location.reload()}
              className="ml-2 font-semibold underline"
            >
              ลองอีกครั้ง
            </button>
          </div>
        )}

        {!loading && !errorMessage && filteredItems.length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <div className="text-5xl">🔎</div>

            <h3 className="mt-4 font-bold text-slate-800">
              ยังไม่พบรายการประกาศ
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              ลองเปลี่ยนคำค้นหาหรือตัวกรอง หรือเพิ่มประกาศใหม่
            </p>
          </div>
        )}

        {!loading && !errorMessage && filteredItems.length > 0 && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((item) => (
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
    {item.type === "lost" ? "ตามหาของ" : "พบของ"}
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
                    {item.color && (
                      <p>🎨 สี: {item.color}</p>
                    )}

                    {item.brand && (
                      <p>🏷️ ยี่ห้อ / รุ่น: {item.brand}</p>
                    )}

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
      </section>

      <footer className="border-t bg-white px-5 py-6 text-center text-xs text-slate-400">
        © 2026 ตามหาของ
      </footer>
    </main>
  );
}
