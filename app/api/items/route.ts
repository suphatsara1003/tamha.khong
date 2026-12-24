
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase";

export async function GET() {
  try {
    const [lostResult, foundResult] = await Promise.all([
      supabaseAdmin
        .from("lost_items")
        .select(
          "id, reference_id, name, category, color, brand, description, date, location, image_url, status, created_at"
        )
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(100),

      supabaseAdmin
        .from("found_items")
        .select(
          "id, reference_id, name, category, color, brand, description, date, location, image_url, status, created_at"
        )
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    if (lostResult.error || foundResult.error) {
      console.error("GET ITEMS ERROR:", {
        lostError: lostResult.error,
        foundError: foundResult.error,
      });

      return NextResponse.json(
        {
          success: false,
          message: "ไม่สามารถโหลดรายการประกาศได้",
        },
        { status: 500 }
      );
    }

    const lostItems = (lostResult.data || []).map((item) => ({
      ...item,
      type: "lost" as const,
    }));

    const foundItems = (foundResult.data || []).map((item) => ({
      ...item,
      type: "found" as const,
    }));

    const items = [...lostItems, ...foundItems].sort(
      (a, b) =>
        new Date(b.created_at).getTime() -
        new Date(a.created_at).getTime()
    );

    return NextResponse.json({
      success: true,
      items,
    });
  } catch (error) {
    console.error("ITEMS API ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "เกิดข้อผิดพลาดในการโหลดรายการประกาศ",
      },
      { status: 500 }
    );
  }
}
