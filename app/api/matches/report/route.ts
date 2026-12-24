
import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/app/lib/supabase";
import {
  getDetailScore,
  hasConflictingDetails,
} from "@/app/lib/matching";

type Item = {
  id: string;
  reference_id: string;
  name: string;
  category: string;
  color: string | null;
  brand: string | null;
  description: string | null;
  image_url: string | null;
  ai_analysis: {
    features?: string[];
    description?: string;
    name?: string;
    category?: string;
    color?: string;
  } | null;
};

type MatchResult = {
  id: string;
  status: string;
  finder_reported_at: string | null;
  total_score: number;
};

// ตรวจสอบ PIN ของเจ้าของประกาศพบของ
async function verifyFoundOwner(
  referenceId: string,
  pin: string
) {
  const { data: item, error } = await supabaseAdmin
    .from("found_items")
    .select("id, reference_id, status, pin_hash")
    .eq("reference_id", referenceId)
    .maybeSingle();

  if (error) throw error;

  if (!item) {
    return {
      error: "ไม่พบประกาศพบของนี้",
      status: 404,
    };
  }

  if (item.status !== "active") {
    return {
      error: "ประกาศพบของนี้ไม่ได้อยู่ในสถานะใช้งาน",
      status: 400,
    };
  }

  const submittedHash = createHash("sha256")
    .update(pin)
    .digest();

  const storedHash = Buffer.from(item.pin_hash || "", "hex");

  if (
    storedHash.length !== submittedHash.length ||
    !timingSafeEqual(storedHash, submittedHash)
  ) {
    return {
      error: "PIN ไม่ถูกต้อง",
      status: 401,
    };
  }

  return { item };
}

// POST: ผู้พบของส่งคำแจ้งพบจากประกาศเดิม
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const lostItemId = String(body.lostItemId || "").trim();

    const foundReferenceId = String(
      body.foundReferenceId || ""
    )
      .trim()
      .toUpperCase();

    const pin = String(body.pin || "");

    if (
      !lostItemId ||
      !foundReferenceId ||
      !/^\d{6}$/.test(pin)
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "กรุณาระบุรายการของหาย รหัสประกาศพบของ และ PIN 6 หลัก",
        },
        { status: 400 }
      );
    }

    if (!/^FOUND-[A-F0-9]{8}$/.test(foundReferenceId)) {
      return NextResponse.json(
        {
          success: false,
          message: "รูปแบบรหัสประกาศพบของไม่ถูกต้อง",
        },
        { status: 400 }
      );
    }

    // 1. ตรวจสอบเจ้าของประกาศพบของ
    const ownerResult = await verifyFoundOwner(
      foundReferenceId,
      pin
    );

    if (ownerResult.error) {
      return NextResponse.json(
        {
          success: false,
          message: ownerResult.error,
        },
        { status: ownerResult.status }
      );
    }

    const foundItemId = ownerResult.item!.id;

    // 2. โหลดข้อมูลประกาศทั้งสองรายการ
    const [lostResult, foundResult] = await Promise.all([
      supabaseAdmin
        .from("lost_items")
        .select(
          "id, reference_id, name, category, color, brand, description, image_url, ai_analysis"
        )
        .eq("id", lostItemId)
        .eq("status", "active")
        .maybeSingle(),

      supabaseAdmin
        .from("found_items")
        .select(
          "id, reference_id, name, category, color, brand, description, image_url, ai_analysis"
        )
        .eq("id", foundItemId)
        .eq("status", "active")
        .maybeSingle(),
    ]);

    if (lostResult.error) throw lostResult.error;
    if (foundResult.error) throw foundResult.error;

    if (!lostResult.data) {
      return NextResponse.json(
        {
          success: false,
          message: "ไม่พบประกาศของหาย หรือประกาศถูกปิดแล้ว",
        },
        { status: 404 }
      );
    }

    if (!foundResult.data) {
      return NextResponse.json(
        {
          success: false,
          message: "ไม่พบประกาศพบของ หรือประกาศถูกปิดแล้ว",
        },
        { status: 404 }
      );
    }

    const lostItem = lostResult.data as Item;
    const foundItem = foundResult.data as Item;

    // 3. ตรวจสอบคู่จับคู่เดิมก่อน
    const { data: existingMatch, error: matchError } =
      await supabaseAdmin
        .from("item_matches")
        .select(
          "id, status, finder_reported_at, total_score"
        )
        .eq("lost_item_id", lostItem.id)
        .eq("found_item_id", foundItem.id)
        .maybeSingle();

    if (matchError) throw matchError;

    let match: MatchResult | null = existingMatch as MatchResult | null;

    if (match?.status === "rejected") {
      return NextResponse.json(
        {
          success: false,
          message: "รายการจับคู่นี้ถูกปฏิเสธแล้ว",
        },
        { status: 400 }
      );
    }

    if (match?.status === "confirmed") {
      return NextResponse.json({
        success: true,
        alreadyConfirmed: true,
        message: "รายการจับคู่นี้ได้รับการยืนยันแล้ว",
      });
    }

    if (match?.finder_reported_at) {
      return NextResponse.json({
        success: true,
        alreadyReported: true,
        message: "คุณส่งคำแจ้งพบรายการนี้ไปแล้ว",
      });
    }

        // 4. หากยังไม่มีคู่ ให้ AI วิเคราะห์เฉพาะสองประกาศนี้
    if (!match) {
      if (hasConflictingDetails(lostItem, foundItem)) {
        return NextResponse.json(
          {
            success: false,
            message:
              "รายละเอียดของสิ่งของทั้งสองรายการแตกต่างกัน จึงไม่สามารถจับคู่ได้",
          },
          { status: 422 }
        );
      }

      const detailScore = getDetailScore(lostItem, foundItem);

      if (detailScore < 45) {
        return NextResponse.json(
          {
            success: false,
            message:
              "รายละเอียดของสิ่งของยังไม่ใกล้เคียงกันเพียงพอสำหรับการจับคู่",
            detailScore,
          },
          { status: 422 }
        );
      }

      // ไม่ใช้ CLIP แล้ว ให้ใช้คะแนนรายละเอียดเป็นหลัก
    const imageScore: number | null = null;
    const totalScore = detailScore;

      console.log("REPORT MATCH EVALUATION:", {
        lost: lostItem.reference_id,
        found: foundItem.reference_id,
        imageScore,
        detailScore,
        totalScore,
        method: imageScore === null ? "details_only" : "image_and_details",
      });

      // บันทึกผลจับคู่ใหม่เป็น pending
      const { data: savedMatch, error: saveError } =
        await supabaseAdmin
          .from("item_matches")
          .insert({
            lost_item_id: lostItem.id,
            found_item_id: foundItem.id,
            image_score: imageScore,
            detail_score: detailScore,
            total_score: totalScore,
            status: "pending",
          })
          .select(
            "id, status, finder_reported_at, total_score"
          )
          .single();

      if (saveError) {
        // กรณีมีคำขออื่นสร้างคู่เดียวกันพร้อมกัน
        if (saveError.code === "23505") {
          const { data: duplicateMatch, error: duplicateError } =
            await supabaseAdmin
              .from("item_matches")
              .select(
                "id, status, finder_reported_at, total_score"
              )
              .eq("lost_item_id", lostItem.id)
              .eq("found_item_id", foundItem.id)
              .maybeSingle();

          if (duplicateError) throw duplicateError;

          if (!duplicateMatch) throw saveError;

          match = duplicateMatch as MatchResult;
        } else {
          throw saveError;
        }
      } else {
        match = savedMatch as MatchResult;
      }
    }

    if (!match) {
      throw new Error("ไม่สามารถสร้างผลการจับคู่ได้");
    }

    // 5. ตรวจสอบสถานะอีกครั้งก่อนแจ้งพบ
    if (match.status === "rejected") {
      return NextResponse.json(
        {
          success: false,
          message: "รายการจับคู่นี้ถูกปฏิเสธแล้ว",
        },
        { status: 400 }
      );
    }

    if (match.status === "confirmed") {
      return NextResponse.json({
        success: true,
        alreadyConfirmed: true,
        message: "รายการจับคู่นี้ได้รับการยืนยันแล้ว",
      });
    }

    if (match.finder_reported_at) {
      return NextResponse.json({
        success: true,
        alreadyReported: true,
        message: "คุณส่งคำแจ้งพบรายการนี้ไปแล้ว",
      });
    }

    // 6. บันทึกเวลาที่ผู้พบของส่งคำแจ้ง
    const { data: updatedMatch, error: updateError } =
      await supabaseAdmin
        .from("item_matches")
        .update({
          finder_reported_at: new Date().toISOString(),
        })
        .eq("id", match.id)
        .is("finder_reported_at", null)
        .eq("status", "pending")
        .select("id, finder_reported_at")
        .maybeSingle();

    if (updateError) throw updateError;

    if (!updatedMatch) {
      return NextResponse.json(
        {
          success: false,
          message:
            "รายการนี้ถูกส่งแจ้งพบไปแล้ว หรือสถานะการจับคู่เปลี่ยนแปลง กรุณาโหลดหน้าใหม่",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        "AI จับคู่สำเร็จและส่งคำแจ้งพบแล้ว รอเจ้าของประกาศของหายตรวจสอบ",
      matchId: updatedMatch.id,
    });
  } catch (error) {
    console.error("REPORT MATCH API ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "เกิดข้อผิดพลาดในการส่งคำแจ้งพบ",
      },
      { status: 500 }
    );
  }
}
