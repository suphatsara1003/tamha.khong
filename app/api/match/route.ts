
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase";
import {
  evaluateMatch,
  getItemType,
  type MatchableItem,
} from "@/app/lib/matching";

type Item = MatchableItem;

type MatchResult = {
  id: string;
  lost_reference_id: string;
  found_reference_id: string;
  lost_name: string;
  found_name: string;
  image_score: number | null;
  detail_score: number;
  total_score: number;
};

// ตรวจสอบว่าประกาศทั้งสองฝั่งยัง active อยู่หรือไม่
async function isItemsActive(
  lostId: string,
  foundId: string
): Promise<boolean> {
  const [lostResult, foundResult] = await Promise.all([
    supabaseAdmin
      .from("lost_items")
      .select("id")
      .eq("id", lostId)
      .eq("status", "active")
      .maybeSingle(),

    supabaseAdmin
      .from("found_items")
      .select("id")
      .eq("id", foundId)
      .eq("status", "active")
      .maybeSingle(),
  ]);

  if (lostResult.error) throw lostResult.error;
  if (foundResult.error) throw foundResult.error;

  return Boolean(lostResult.data && foundResult.data);
}

export async function POST() {
  try {
    const [lostResult, foundResult] = await Promise.all([
      supabaseAdmin
        .from("lost_items")
        .select(
          "id, reference_id, name, category, color, brand, description, image_url, ai_analysis"
        )
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(30),

      supabaseAdmin
        .from("found_items")
        .select(
          "id, reference_id, name, category, color, brand, description, image_url, ai_analysis"
        )
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

    if (lostResult.error) throw lostResult.error;
    if (foundResult.error) throw foundResult.error;

    const lostItems = (lostResult.data ?? []) as Item[];
    const foundItems = (foundResult.data ?? []) as Item[];

    if (lostItems.length === 0 || foundItems.length === 0) {
      return NextResponse.json({
        success: true,
        message: "ยังไม่มีรายการที่สามารถนำมาตรวจสอบจับคู่ได้",
        total: 0,
        matches: [],
      });
    }

    const matches: MatchResult[] = [];

    for (const lost of lostItems) {
      for (const found of foundItems) {
        const evaluation = await evaluateMatch(lost, found);

        console.log("MATCH EVALUATION:", {
          lost: lost.reference_id,
          found: found.reference_id,
          lostType: getItemType(lost),
          foundType: getItemType(found),
          imageScore: evaluation.image_score,
          detailScore: evaluation.detail_score,
          totalScore: evaluation.total_score,
          method: evaluation.matching_method,
          matched: evaluation.matched,
        });

        if (!evaluation.matched) continue;

        // ตรวจสอบสถานะประกาศก่อนดำเนินการต่อ
        const stillActive = await isItemsActive(
          lost.id,
          found.id
        );

        if (!stillActive) {
          console.log("SKIP INACTIVE ITEMS:", {
            lost: lost.reference_id,
            found: found.reference_id,
          });

          continue;
        }

        const {
          data: existingMatch,
          error: existingError,
        } = await supabaseAdmin
          .from("item_matches")
          .select("id, status")
          .eq("lost_item_id", lost.id)
          .eq("found_item_id", found.id)
          .maybeSingle();

        if (existingError) throw existingError;

        // ไม่สร้างคู่ใหม่หากผู้ใช้เคยปฏิเสธ
        if (existingMatch?.status === "rejected") {
          console.log("SKIP REJECTED MATCH:", {
            lost: lost.reference_id,
            found: found.reference_id,
          });

          continue;
        }

        let savedMatchId: string;

        if (existingMatch) {
          // ไม่เขียนทับสถานะหรือคะแนนเดิมของคู่ที่มีอยู่
          savedMatchId = existingMatch.id;
        } else {
          // ตรวจสอบสถานะอีกครั้งก่อนบันทึก
          const activeBeforeSave = await isItemsActive(
            lost.id,
            found.id
          );

          if (!activeBeforeSave) {
            console.log("SKIP BEFORE SAVE:", {
              lost: lost.reference_id,
              found: found.reference_id,
            });

            continue;
          }

          const { data: savedMatch, error: saveError } =
            await supabaseAdmin
              .from("item_matches")
              .insert({
                lost_item_id: lost.id,
                found_item_id: found.id,
                image_score: evaluation.image_score,
                detail_score: evaluation.detail_score,
                total_score: evaluation.total_score,
                status: "pending",
              })
              .select("id")
              .single();

          if (saveError) throw saveError;

          savedMatchId = savedMatch.id;
        }

        // ตรวจสอบสถานะก่อนส่งผลลัพธ์กลับ
        const activeBeforeResponse = await isItemsActive(
          lost.id,
          found.id
        );

        if (!activeBeforeResponse) {
          console.log("SKIP INACTIVE RESPONSE:", {
            lost: lost.reference_id,
            found: found.reference_id,
          });

          continue;
        }

        matches.push({
          id: savedMatchId,
          lost_reference_id: lost.reference_id,
          found_reference_id: found.reference_id,
          lost_name: lost.name,
          found_name: found.name,
          image_score: evaluation.image_score,
          detail_score: evaluation.detail_score,
          total_score: evaluation.total_score,
        });
      }
    }

    return NextResponse.json({
      success: true,
      message: "ตรวจสอบและจับคู่รายการเรียบร้อยแล้ว",
      total: matches.length,
      matches,
    });
  } catch (error) {
    console.error("Match API error:", error);

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "เกิดข้อผิดพลาดในการจับคู่รายการ",
      },
      { status: 500 }
    );
  }
}
