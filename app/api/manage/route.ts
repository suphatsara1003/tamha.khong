
import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/app/lib/supabase";

// ตรวจสอบเจ้าของประกาศด้วยรหัสประกาศและ PIN
async function verifyOwner(referenceId: string, pin: string) {
  const isLost = referenceId.startsWith("LOST-");
  const isFound = referenceId.startsWith("FOUND-");

  if (!isLost && !isFound) {
    return { error: "รูปแบบรหัสประกาศไม่ถูกต้อง" };
  }

  const table = isLost ? "lost_items" : "found_items";

  const { data: item, error } = await supabaseAdmin
    .from(table)
    .select(
      "id, reference_id, name, category, color, brand, description, date, location, image_url, contact, status, pin_hash"
    )
    .eq("reference_id", referenceId)
    .maybeSingle();

  if (error) throw error;

  if (!item) {
    return { error: "ไม่พบประกาศนี้" };
  }

  if (item.status !== "active") {
    return { error: "ประกาศนี้ไม่อยู่ในสถานะใช้งาน" };
  }

  const submittedHash = createHash("sha256")
    .update(pin)
    .digest();

  const storedHash = Buffer.from(item.pin_hash || "", "hex");

  if (
    storedHash.length !== submittedHash.length ||
    !timingSafeEqual(storedHash, submittedHash)
  ) {
    return { error: "PIN ไม่ถูกต้อง" };
  }

  return {
    item,
    table,
    type: isLost ? "lost" : "found",
  };
}

// ตรวจสอบเจ้าของประกาศ
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const referenceId = String(body.referenceId || "")
      .trim()
      .toUpperCase();

    const pin = String(body.pin || "");

    if (!referenceId || !/^\d{6}$/.test(pin)) {
      return NextResponse.json(
        {
          success: false,
          message: "กรุณากรอกรหัสประกาศและ PIN 6 หลัก",
        },
        { status: 400 }
      );
    }

    const result = await verifyOwner(referenceId, pin);

    if (result.error) {
      return NextResponse.json(
        {
          success: false,
          message: result.error,
        },
        {
          status:
            result.error === "ไม่พบประกาศนี้" ? 404 : 401,
        }
      );
    }

    const { pin_hash, ...publicItem } = result.item!;

    // ดึงรายการ AI ที่อาจตรงกับประกาศของหาย
    let possibleMatches: any[] = [];

    if (result.type === "lost") {
      // ตรวจสอบสถานะประกาศของหายก่อนดึงรายการจับคู่
      const { data: activeLostItem, error: lostError } =
        await supabaseAdmin
          .from("lost_items")
          .select("id")
          .eq("id", result.item!.id)
          .eq("status", "active")
          .maybeSingle();

      if (lostError) throw lostError;

      if (activeLostItem) {
        const { data: matchRows, error: matchError } =
          await supabaseAdmin
            .from("item_matches")
            .select(`
              id,
              lost_item_id,
              image_score,
              detail_score,
              total_score,
              status,
              created_at,
              finder_reported_at,
              found_items!inner (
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
                status
              )
            `)
                        .eq("lost_item_id", result.item!.id)
            .not("finder_reported_at", "is", null)
            .neq("status", "rejected")
            .eq("found_items.status", "active")
            .order("total_score", { ascending: false });

        if (matchError) throw matchError;

        // ตรวจสอบสถานะประกาศทั้งสองฝั่งอีกครั้ง
        const validMatches = [];

        for (const match of matchRows ?? []) {
          const foundItem = Array.isArray(match.found_items)
            ? match.found_items[0]
            : match.found_items;

          if (!foundItem) continue;

          const { data: activeItems, error: activeError } =
            await supabaseAdmin
              .from("lost_items")
              .select("id")
              .eq("id", match.lost_item_id)
              .eq("status", "active")
              .maybeSingle();

          if (activeError) throw activeError;

          if (!activeItems) continue;

          const { data: activeFoundItem, error: foundError } =
            await supabaseAdmin
              .from("found_items")
              .select("id")
              .eq("id", foundItem.id)
              .eq("status", "active")
              .maybeSingle();

          if (foundError) throw foundError;

          if (!activeFoundItem) continue;

          validMatches.push(match);
        }

        possibleMatches = validMatches;
      }
    }

    return NextResponse.json({
      success: true,
      message: "ยืนยันเจ้าของประกาศสำเร็จ",
      item: {
        ...publicItem,
        type: result.type,
      },
      possibleMatches,
    });
  } catch (error) {
    console.error("MANAGE API ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "เกิดข้อผิดพลาดในการตรวจสอบประกาศ",
      },
      { status: 500 }
    );
  }
}

// แก้ไขประกาศ โดยตรวจสอบ PIN ซ้ำทุกครั้ง
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();

    const referenceId = String(body.referenceId || "")
      .trim()
      .toUpperCase();

    const pin = String(body.pin || "");

    if (!referenceId || !/^\d{6}$/.test(pin)) {
      return NextResponse.json(
        {
          success: false,
          message: "กรุณากรอกรหัสประกาศและ PIN 6 หลัก",
        },
        { status: 400 }
      );
    }

    const result = await verifyOwner(referenceId, pin);

    if (result.error) {
      return NextResponse.json(
        {
          success: false,
          message: result.error,
        },
        {
          status:
            result.error === "ไม่พบประกาศนี้" ? 404 : 401,
        }
      );
    }

    const fields = [
      "name",
      "category",
      "color",
      "brand",
      "description",
      "date",
      "location",
      "contact",
    ];

    const updates: Record<string, string | null> = {};

    for (const field of fields) {
      if (typeof body[field] !== "string") {
        return NextResponse.json(
          {
            success: false,
            message: `ข้อมูล ${field} ไม่ถูกต้อง`,
          },
          { status: 400 }
        );
      }

      const value = body[field].trim();

      updates[field] = value || null;
    }

    // ตรวจสอบข้อมูลที่จำเป็น
    if (
      !updates.name ||
      !updates.category ||
      !updates.date ||
      !updates.location ||
      !updates.contact
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "กรุณากรอกข้อมูลที่จำเป็นให้ครบ",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบเบอร์โทรศัพท์มือถือไทย 10 หลัก
    if (!/^0[0-9]{9}$/.test(updates.contact)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลัก เช่น 0812345678",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบความยาวข้อมูล
    if (
      updates.name!.length > 150 ||
      updates.category!.length > 100 ||
      (updates.color?.length || 0) > 100 ||
      (updates.brand?.length || 0) > 100 ||
      (updates.description?.length || 0) > 2000 ||
      updates.location!.length > 300
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "ข้อมูลบางช่องมีความยาวเกินกำหนด",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบรูปแบบวันที่
    if (!/^\d{4}-\d{2}-\d{2}$/.test(updates.date!)) {
      return NextResponse.json(
        {
          success: false,
          message: "รูปแบบวันที่ไม่ถูกต้อง",
        },
        { status: 400 }
      );
    }

    const parsedDate = new Date(
      `${updates.date}T00:00:00.000Z`
    );

    if (
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== updates.date
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "วันที่ไม่ถูกต้อง",
        },
        { status: 400 }
      );
    }

    // บันทึกข้อมูลใหม่ลงฐานข้อมูล
    const { data, error } = await supabaseAdmin
      .from(result.table!)
      .update(updates)
      .eq("id", result.item!.id)
      .eq("reference_id", referenceId)
      .eq("status", "active")
      .select(
        "id, reference_id, name, category, color, brand, description, date, location, image_url, contact, status"
      )
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      message: "แก้ไขประกาศสำเร็จ",
      item: {
        ...data,
        type: result.type,
      },
    });
  } catch (error) {
    console.error("MANAGE UPDATE ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "เกิดข้อผิดพลาดในการแก้ไขประกาศ",
      },
      { status: 500 }
    );
  }
}

// ปิดประกาศ โดยตรวจสอบ PIN ก่อนทุกครั้ง
export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json();

    const referenceId = String(body.referenceId || "")
      .trim()
      .toUpperCase();

    const pin = String(body.pin || "");

    if (!referenceId || !/^\d{6}$/.test(pin)) {
      return NextResponse.json(
        {
          success: false,
          message: "กรุณากรอกรหัสประกาศและ PIN 6 หลัก",
        },
        { status: 400 }
      );
    }

    const result = await verifyOwner(referenceId, pin);

    if (result.error) {
      return NextResponse.json(
        {
          success: false,
          message: result.error,
        },
        {
          status:
            result.error === "ไม่พบประกาศนี้" ? 404 : 401,
        }
      );
    }

    const { error } = await supabaseAdmin
      .from(result.table!)
      .update({ status: "deleted" })
      .eq("id", result.item!.id)
      .eq("reference_id", referenceId)
      .eq("status", "active");

    if (error) throw error;

    return NextResponse.json({
      success: true,
      message: "ปิดประกาศสำเร็จ",
    });
  } catch (error) {
    console.error("MANAGE DELETE ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "เกิดข้อผิดพลาดในการปิดประกาศ",
      },
      { status: 500 }
    );
  }
}
