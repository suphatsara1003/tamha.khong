
import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/app/lib/supabase";

// ตรวจสอบเจ้าของประกาศของหายด้วยรหัสประกาศและ PIN
async function verifyLostOwner(referenceId: string, pin: string) {
  const { data: lostItem, error } = await supabaseAdmin
    .from("lost_items")
    .select("id, reference_id, pin_hash, status")
    .eq("reference_id", referenceId)
    .maybeSingle();

  if (error) throw error;

  if (!lostItem) {
    return {
      error: "ไม่พบประกาศของหายนี้",
      status: 404,
    };
  }

  if (lostItem.status !== "active") {
    return {
      error: "ประกาศนี้ไม่อยู่ในสถานะใช้งาน",
      status: 400,
    };
  }

  const submittedHash = createHash("sha256")
    .update(pin)
    .digest();

  const storedHash = Buffer.from(lostItem.pin_hash || "", "hex");

  if (
    storedHash.length !== submittedHash.length ||
    !timingSafeEqual(storedHash, submittedHash)
  ) {
    return {
      error: "PIN ไม่ถูกต้อง",
      status: 401,
    };
  }

  return { lostItem };
}

// ปฏิเสธรายการจับคู่ โดยไม่ลบประกาศพบของจริง
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const referenceId = String(body.referenceId || "")
      .trim()
      .toUpperCase();

    const pin = String(body.pin || "");
    const matchId = String(body.matchId || "").trim();

    if (
      !referenceId.startsWith("LOST-") ||
      !/^\d{6}$/.test(pin) ||
      !matchId
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบรหัสประกาศและ PIN",
        },
        { status: 400 }
      );
    }

    const ownerResult = await verifyLostOwner(referenceId, pin);

    if (ownerResult.error) {
      return NextResponse.json(
        {
          success: false,
          message: ownerResult.error,
        },
        { status: ownerResult.status }
      );
    }

    const lostItem = ownerResult.lostItem!;

    const { data: existingMatch, error: matchError } =
      await supabaseAdmin
        .from("item_matches")
        .select("id, status")
        .eq("id", matchId)
        .eq("lost_item_id", lostItem.id)
        .maybeSingle();

    if (matchError) throw matchError;

    if (!existingMatch) {
      return NextResponse.json(
        {
          success: false,
          message: "ไม่พบรายการจับคู่ที่ต้องการปฏิเสธ",
        },
        { status: 404 }
      );
    }

    if (existingMatch.status === "rejected") {
      return NextResponse.json({
        success: true,
        message: "รายการนี้ถูกปฏิเสธไปแล้ว",
      });
    }

    // ปฏิเสธได้เฉพาะรายการที่ยังเป็น pending
    if (existingMatch.status !== "pending") {
      return NextResponse.json(
        {
          success: false,
          message: "รายการนี้ไม่อยู่ในสถานะที่สามารถปฏิเสธได้",
        },
        { status: 409 }
      );
    }

    const { data: updatedMatch, error: updateError } =
      await supabaseAdmin
        .from("item_matches")
        .update({ status: "rejected" })
        .eq("id", matchId)
        .eq("lost_item_id", lostItem.id)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();

    if (updateError) throw updateError;

    if (!updatedMatch) {
      return NextResponse.json(
        {
          success: false,
          message: "ไม่สามารถเปลี่ยนสถานะรายการจับคู่ได้",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "ปฏิเสธรายการจับคู่ออกจากรายการของคุณแล้ว",
    });
  } catch (error) {
    console.error("Manage match reject error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "เกิดข้อผิดพลาดในการปฏิเสธรายการจับคู่",
      },
      { status: 500 }
    );
  }
}

// ยืนยันรายการจับคู่และเปิดเผยเบอร์โทรผู้พบของ
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();

    const referenceId = String(body.referenceId || "")
      .trim()
      .toUpperCase();

    const pin = String(body.pin || "");
    const matchId = String(body.matchId || "").trim();

    if (
      !referenceId.startsWith("LOST-") ||
      !/^\d{6}$/.test(pin) ||
      !matchId
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบรหัสประกาศและ PIN",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบเจ้าของประกาศของหาย
    const ownerResult = await verifyLostOwner(referenceId, pin);

    if (ownerResult.error) {
      return NextResponse.json(
        {
          success: false,
          message: ownerResult.error,
        },
        { status: ownerResult.status }
      );
    }

    const lostItem = ownerResult.lostItem!;

    // ตรวจสอบว่ารายการจับคู่นี้เป็นของประกาศของหายที่ยืนยันจริง
    const { data: match, error: matchError } = await supabaseAdmin
      .from("item_matches")
      .select("id, lost_item_id, found_item_id, status")
      .eq("id", matchId)
      .eq("lost_item_id", lostItem.id)
      .maybeSingle();

    if (matchError) throw matchError;

    if (!match) {
      return NextResponse.json(
        {
          success: false,
          message: "ไม่พบรายการจับคู่นี้",
        },
        { status: 404 }
      );
    }

    if (match.status === "rejected") {
      return NextResponse.json(
        {
          success: false,
          message: "รายการนี้ถูกปฏิเสธไปแล้ว",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบประกาศพบก่อนยืนยันรายการจับคู่
    const { data: foundItem, error: foundError } = await supabaseAdmin
      .from("found_items")
      .select("id, reference_id, name, contact, status")
      .eq("id", match.found_item_id)
      .maybeSingle();

    if (foundError) throw foundError;

    if (!foundItem || foundItem.status !== "active") {
      return NextResponse.json(
        {
          success: false,
          message: "ประกาศพบของนี้ไม่อยู่ในสถานะใช้งาน",
        },
        { status: 404 }
      );
    }

    if (!foundItem.contact) {
      return NextResponse.json(
        {
          success: false,
          message: "ไม่พบช่องทางติดต่อของผู้พบ",
        },
        { status: 404 }
      );
    }

    // ยืนยันรายการจับคู่ เฉพาะรายการที่ยังเป็น pending
    if (match.status === "pending") {
      const { data: updatedMatch, error: updateError } =
        await supabaseAdmin
          .from("item_matches")
          .update({ status: "confirmed" })
          .eq("id", matchId)
          .eq("lost_item_id", lostItem.id)
          .eq("status", "pending")
          .select("id")
          .maybeSingle();

      if (updateError) throw updateError;

      if (!updatedMatch) {
        return NextResponse.json(
          {
            success: false,
            message: "ไม่สามารถยืนยันรายการจับคู่ได้ กรุณาลองใหม่อีกครั้ง",
          },
          { status: 409 }
        );
      }
    } else if (match.status !== "confirmed") {
      return NextResponse.json(
        {
          success: false,
          message: "สถานะรายการจับคู่ไม่ถูกต้อง",
        },
        { status: 400 }
      );
    }

    // เปิดเผยข้อมูลติดต่อเมื่อเจ้าของยืนยันแล้วเท่านั้น
    return NextResponse.json({
      success: true,
      message: "ยืนยันว่าเป็นสิ่งของของคุณเรียบร้อยแล้ว",
      matchId: match.id,
      status: "confirmed",
      contact: foundItem.contact,
      foundItem: {
        reference_id: foundItem.reference_id,
        name: foundItem.name,
      },
    });
  } catch (error) {
    console.error("Manage match confirm error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "เกิดข้อผิดพลาดในการยืนยันรายการจับคู่",
      },
      { status: 500 }
    );
  }
}
