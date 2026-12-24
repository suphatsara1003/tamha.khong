
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { supabaseAdmin } from "@/app/lib/supabase";
import {
  evaluateMatch,
  type MatchableItem,
} from "@/app/lib/matching";

type ItemAnalysis = {
  name?: string;
  category?: string;
  color?: string | null;
  brand?: string | null;
  description?: string;
  features?: string[];
};

type Item = MatchableItem & {
  date: string;
  location: string;
  status?: string;
};

type Draft = {
  name: string;
  category: string;
  color: string;
  brand: string;
  description: string;
  date: string;
  location: string;
  ai_analysis: ItemAnalysis | null;
};

function normalize(value: string | null | undefined): string {
  return String(value || "")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function buildReasons(
  draft: Draft,
  item: Item,
  imageScore: number | null,
  detailScore: number,
  method: string
): string[] {
  const reasons: string[] = [];

  if (method === "image") {
    reasons.push("เปรียบเทียบทั้งรูปภาพและรายละเอียดแล้ว");
  } else if (method === "detail_fallback") {
    reasons.push("ใช้รายละเอียดช่วยพิจารณาเนื่องจากภาพยังไม่ชัดเจน");
  } else {
    reasons.push("ใช้รายละเอียดสิ่งของในการจับคู่");
  }

  if (imageScore !== null && imageScore >= 55) {
    reasons.push("ภาพมีความคล้ายคลึงกัน");
  }

  if (normalize(draft.name) === normalize(item.name)) {
    reasons.push("ชื่อสิ่งของตรงกัน");
  } else if (detailScore >= 40) {
    reasons.push("ชื่อหรือลักษณะสิ่งของมีความสัมพันธ์กัน");
  }

  if (
    draft.color &&
    item.color &&
    normalize(draft.color) === normalize(item.color)
  ) {
    reasons.push("สีตรงกัน");
  }

  if (
    draft.brand &&
    item.brand &&
    normalize(draft.brand) === normalize(item.brand)
  ) {
    reasons.push("ยี่ห้อตรงกัน");
  }

  if (
    normalize(draft.category) === normalize(item.category)
  ) {
    reasons.push("หมวดหมู่ตรงกัน");
  }

  if (
    draft.location &&
    item.location &&
    normalize(draft.location) === normalize(item.location)
  ) {
    reasons.push("สถานที่ตรงกัน");
  }

  return reasons;
}

function parseAnalysis(value: string): ItemAnalysis | null {
  if (!value) return null;

  const parsed: unknown = JSON.parse(value);

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("ข้อมูลวิเคราะห์ AI ไม่ถูกต้อง");
  }

  return parsed as ItemAnalysis;
}

export async function POST(request: NextRequest) {
  let temporaryPath: string | null = null;

  try {
    const formData = await request.formData();

    const itemType = String(formData.get("itemType") || "");

    if (itemType !== "lost" && itemType !== "found") {
      return NextResponse.json(
        { success: false, message: "ประเภทประกาศไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const draft: Draft = {
      name: String(formData.get("name") || "").trim(),
      category: String(formData.get("category") || "").trim(),
      color: String(formData.get("color") || "").trim(),
      brand: String(formData.get("brand") || "").trim(),
      description: String(formData.get("description") || "").trim(),
      date: String(formData.get("date") || "").trim(),
      location: String(formData.get("location") || "").trim(),
      ai_analysis: null,
    };

    if (!draft.name || !draft.category) {
      return NextResponse.json(
        {
          success: false,
          message: "กรุณากรอกชื่อสิ่งของและหมวดหมู่ก่อนตรวจสอบ",
        },
        { status: 400 }
      );
    }

    try {
      draft.ai_analysis = parseAnalysis(
        String(formData.get("ai_analysis") || "")
      );
    } catch {
      return NextResponse.json(
        { success: false, message: "ข้อมูลวิเคราะห์ AI ไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const image = formData.get("image");

    if (
      image !== null &&
      (!(image instanceof File) || image.size === 0)
    ) {
      return NextResponse.json(
        { success: false, message: "ไฟล์รูปภาพไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    if (image instanceof File) {
      const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp",
      ];

      if (!allowedTypes.includes(image.type)) {
        return NextResponse.json(
          {
            success: false,
            message: "รองรับ JPG, PNG และ WEBP เท่านั้น",
          },
          { status: 400 }
        );
      }

      if (image.size > 5 * 1024 * 1024) {
        return NextResponse.json(
          {
            success: false,
            message: "รูปภาพต้องมีขนาดไม่เกิน 5 MB",
          },
          { status: 400 }
        );
      }
    }

    // แจ้งพบของต้องแนบรูป ส่วนแจ้งหายสามารถไม่มีรูปได้
    if (itemType === "found" && !(image instanceof File)) {
      return NextResponse.json(
        {
          success: false,
          message: "กรุณาเลือกรูปภาพสิ่งของที่พบ",
        },
        { status: 400 }
      );
    }

    let draftImageUrl: string | null = null;

    // อัปโหลดรูปชั่วคราวเพื่อเปรียบเทียบเท่านั้น
    if (image instanceof File) {
      const extensionMap: Record<string, string> = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
      };

      temporaryPath = `preview/${randomUUID()}.${extensionMap[image.type]}`;

      const buffer = Buffer.from(await image.arrayBuffer());

      const { error: uploadError } = await supabaseAdmin.storage
        .from("item-images")
        .upload(temporaryPath, buffer, {
          contentType: image.type,
          upsert: false,
        });

      if (uploadError) {
        console.error("PREVIEW IMAGE UPLOAD ERROR:", uploadError);
        throw new Error("ไม่สามารถเตรียมรูปภาพเพื่อตรวจสอบได้");
      }

      const { data } = supabaseAdmin.storage
        .from("item-images")
        .getPublicUrl(temporaryPath);

      draftImageUrl = data.publicUrl;
    }

    const draftMatchable: MatchableItem = {
      id: "preview",
      reference_id: "PREVIEW",
      name: draft.name,
      category: draft.category,
      color: draft.color || null,
      brand: draft.brand || null,
      description: draft.description || null,
      image_url: draftImageUrl,
      ai_analysis: draft.ai_analysis,
    };

    // ค้นหาเฉพาะประกาศฝั่งตรงข้ามที่ยัง active
    const tableName =
      itemType === "lost" ? "found_items" : "lost_items";

    const { data: candidates, error: queryError } =
      await supabaseAdmin
        .from(tableName)
        .select(
          "id, reference_id, name, category, color, brand, description, date, location, image_url, ai_analysis, status"
        )
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(100);

    if (queryError) {
      console.error("PREVIEW MATCH QUERY ERROR:", queryError);
      throw new Error("ไม่สามารถค้นหารายการประกาศได้");
    }

    const results: {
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
      score: number;
      image_score: number | null;
      text_score: number;
      reasons: string[];
      type: "lost" | "found";
    }[] = [];

    for (const candidate of (candidates || []) as Item[]) {
      // ป้องกันข้อมูลที่ไม่ active หลุดเข้ามา
      if (candidate.status !== "active") continue;

      const evaluation =
        itemType === "lost"
          ? await evaluateMatch(draftMatchable, candidate)
          : await evaluateMatch(candidate, draftMatchable);

      console.log("PREVIEW MATCH EVALUATION:", {
        draft: draft.name,
        candidate: candidate.reference_id,
        imageScore: evaluation.image_score,
        detailScore: evaluation.detail_score,
        totalScore: evaluation.total_score,
        method: evaluation.matching_method,
        matched: evaluation.matched,
      });

      if (!evaluation.matched) continue;

      results.push({
        id: candidate.id,
        reference_id: candidate.reference_id,
        name: candidate.name,
        category: candidate.category,
        color: candidate.color,
        brand: candidate.brand,
        description: candidate.description,
        date: candidate.date,
        location: candidate.location,
        image_url: candidate.image_url,
        score: evaluation.total_score,
        image_score: evaluation.image_score,
        text_score: evaluation.detail_score,
        reasons: buildReasons(
          draft,
          candidate,
          evaluation.image_score,
          evaluation.detail_score,
          evaluation.matching_method
        ),
        type: itemType === "lost" ? "found" : "lost",
      });
    }

    results.sort((a, b) => b.score - a.score);

    const matches = results.slice(0, 5);

    return NextResponse.json({
      success: true,
      matches,
      total: matches.length,
      message:
        matches.length > 0
          ? "พบรายการที่มีความใกล้เคียง กรุณาตรวจสอบก่อนบันทึก"
          : "ไม่พบรายการที่ตรงตามเกณฑ์ สามารถดำเนินการบันทึกประกาศได้",
    });
  } catch (error) {
    console.error("PREVIEW MATCH ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "เกิดข้อผิดพลาดในการตรวจสอบรายการ",
      },
      { status: 500 }
    );
  } finally {
    // ลบรูปชั่วคราวทุกครั้ง
    if (temporaryPath) {
      const { error } = await supabaseAdmin.storage
        .from("item-images")
        .remove([temporaryPath]);

      if (error) {
        console.error("REMOVE PREVIEW IMAGE ERROR:", error);
      }
    }
  }
}
