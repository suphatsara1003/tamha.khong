
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

// GET: ดึงรายละเอียดประกาศ โดยไม่เปิดเผยเบอร์โทรศัพท์
export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { id } = await context.params;

    if (!id) {
      return NextResponse.json(
        {
          success: false,
          message: "ไม่พบรหัสรายการ",
        },
        { status: 400 }
      );
    }

    // ค้นหาประกาศแจ้งของหายก่อน
    const lostResult = await supabaseAdmin
      .from("lost_items")
      .select(
        `
        id,
        reference_id,
        name,
        category,
        color,
        brand,
        description,
        date,
        location,
        image_url,
        status,
        created_at
        `
      )
      .eq("id", id)
      .eq("status", "active")
      .maybeSingle();

    if (lostResult.error) {
      console.error("GET LOST ITEM ERROR:", lostResult.error);
      throw lostResult.error;
    }

    if (lostResult.data) {
      return NextResponse.json({
        success: true,
        item: {
          ...lostResult.data,
          type: "lost",
        },
      });
    }

    // หากไม่พบ ให้ค้นหาประกาศแจ้งพบ
    const foundResult = await supabaseAdmin
      .from("found_items")
      .select(
        `
        id,
        reference_id,
        name,
        category,
        color,
        brand,
        description,
        date,
        location,
        image_url,
        status,
        created_at
        `
      )
      .eq("id", id)
      .eq("status", "active")
      .maybeSingle();

    if (foundResult.error) {
      console.error("GET FOUND ITEM ERROR:", foundResult.error);
      throw foundResult.error;
    }

    if (!foundResult.data) {
      return NextResponse.json(
        {
          success: false,
          message: "ไม่พบรายการสิ่งของนี้ หรือประกาศถูกปิดแล้ว",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      item: {
        ...foundResult.data,
        type: "found",
      },
    });
  } catch (error) {
    console.error("ITEM DETAIL API ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "เกิดข้อผิดพลาดในการโหลดรายละเอียดสิ่งของ",
      },
      { status: 500 }
    );
  }
}



// POST: เปิดเผยเบอร์โทรเจ้าของประกาศ เมื่อผู้ใช้กดติดต่อ
export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { id } = await context.params;

    if (!id) {
      return NextResponse.json(
        { success: false, message: "ไม่พบรหัสรายการ" },
        { status: 400 }
      );
    }

    // กำหนดประเภทประกาศที่ต้องการติดต่อ
    // ค่าเริ่มต้นเป็น found เพื่อรองรับหน้าแจ้งของหายเดิม
    let targetType: "lost" | "found" = "found";

    try {
      const body = await request.json();
      if (body?.targetType === "lost" || body?.targetType === "found") {
        targetType = body.targetType;
      }
    } catch {
      // ไม่มี body ให้ใช้ค่าเริ่มต้นเป็น found
    }

    const tableName =
      targetType === "lost" ? "lost_items" : "found_items";

    const { data, error } = await supabaseAdmin
      .from(tableName)
      .select("contact")
      .eq("id", id)
      .eq("status", "active")
      .maybeSingle();

    if (error) {
      console.error("GET ITEM CONTACT ERROR:", error);
      throw error;
    }

    if (!data) {
      return NextResponse.json(
        {
          success: false,
          message: "ไม่พบประกาศนี้ หรือประกาศถูกปิดแล้ว",
        },
        { status: 404 }
      );
    }

    if (!data.contact) {
      return NextResponse.json(
        {
          success: false,
          message: "ประกาศนี้ไม่มีข้อมูลติดต่อ",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      contact: data.contact,
      message: "แสดงข้อมูลติดต่อสำเร็จ",
    });
  } catch (error) {
    console.error("ITEM CONTACT API ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "ไม่สามารถแสดงข้อมูลติดต่อได้",
      },
      { status: 500 }
    );
  }
}
