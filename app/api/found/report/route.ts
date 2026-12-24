
import { NextRequest, NextResponse } from "next/server";
import { randomUUID, createHash } from "crypto";
import { supabaseAdmin } from "@/app/lib/supabase";
import {
  getDetailScore,
  hasConflictingDetails,
} from "@/app/lib/matching";

type MatchItem = {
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

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export async function POST(request: NextRequest) {
  let uploadedPath: string | null = null;
  let createdFoundId: string | null = null;

  try {
    const formData = await request.formData();

    const lostItemId = String(
      formData.get("lostItemId") || ""
    ).trim();

    const name = String(formData.get("name") || "").trim();
    const category = String(formData.get("category") || "").trim();
    const color = String(formData.get("color") || "").trim();
    const brand = String(formData.get("brand") || "").trim();
    const description = String(
      formData.get("description") || ""
    ).trim();

    const date = String(formData.get("date") || "").trim();
    const location = String(
      formData.get("location") || ""
    ).trim();

    const contact = String(
      formData.get("contact") || ""
    ).trim();

    const pin = String(formData.get("pin") || "");
    const image = formData.get("image");

    // 1. ตรวจสอบข้อมูลจำเป็น
    if (
      !lostItemId ||
      !name ||
      !category ||
      !date ||
      !location ||
      !contact
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบเบอร์โทรศัพท์
    if (!/^0[0-9]{9}$/.test(contact)) {
      return NextResponse.json(
        {
          success: false,
          message: "กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลัก",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบ PIN
    if (!/^\d{6}$/.test(pin)) {
      return NextResponse.json(
        {
          success: false,
          message: "PIN ต้องเป็นตัวเลข 6 หลัก",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบความยาวข้อมูล
    if (
      name.length > 150 ||
      category.length > 100 ||
      color.length > 100 ||
      brand.length > 100 ||
      description.length > 2000 ||
      location.length > 300
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "ข้อมูลบางช่องมีความยาวเกินกำหนด",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบวันที่
    if (!validDate(date)) {
      return NextResponse.json(
        {
          success: false,
          message: "วันที่ไม่ถูกต้อง",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบรูปภาพ
    if (!(image instanceof File) || image.size === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "กรุณาแนบรูปภาพสิ่งของที่พบ",
        },
        { status: 400 }
      );
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowedTypes.includes(image.type)) {
      return NextResponse.json(
        {
          success: false,
          message: "รองรับเฉพาะไฟล์ JPG, PNG และ WEBP",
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

    // 2. ตรวจสอบประกาศของหายต้นทาง
    const { data: lostData, error: lostError } =
      await supabaseAdmin
        .from("lost_items")
        .select(
          "id, reference_id, name, category, color, brand, description, image_url, ai_analysis, status"
        )
        .eq("id", lostItemId)
        .eq("status", "active")
        .maybeSingle();

    if (lostError) {
      throw lostError;
    }

    if (!lostData) {
      return NextResponse.json(
        {
          success: false,
          message:
            "ประกาศของหายนี้ไม่มีอยู่แล้วหรือถูกปิดประกาศ",
        },
        { status: 404 }
      );
    }

    const lostItem = lostData as MatchItem;

    // 3. เตรียมข้อมูลสำหรับตรวจสอบความใกล้เคียง
    const foundItem: MatchItem = {
      id: "",
      reference_id: "",
      name,
      category,
      color: color || null,
      brand: brand || null,
      description: description || null,
      image_url: null,
      ai_analysis: null,
    };

    // ตรวจสอบประเภทและรายละเอียดที่ขัดแย้งกัน
    if (hasConflictingDetails(lostItem, foundItem)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "ประเภทหรือสีของสิ่งของไม่ตรงกับประกาศของหาย กรุณาตรวจสอบข้อมูลอีกครั้ง",
        },
        { status: 422 }
      );
    }

    // คำนวณคะแนนรายละเอียด
    const detailScore = getDetailScore(
      lostItem,
      foundItem
    );

    if (detailScore < 45) {
      return NextResponse.json(
        {
          success: false,
          message:
            "รายละเอียดของสิ่งของยังไม่ใกล้เคียงกับประกาศของหายเพียงพอ กรุณาตรวจสอบชื่อ ประเภท สี และรายละเอียด",
          detailScore,
        },
        { status: 422 }
      );
    }

    // 4. สร้างรหัสประกาศพบของ
    const referenceId = `FOUND-${randomUUID()
      .slice(0, 8)
      .toUpperCase()}`;

    const extensionMap: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    };

    const extension = extensionMap[image.type];

    uploadedPath = `found/${referenceId}.${extension}`;

    // 5. อัปโหลดรูปภาพ
    const fileBuffer = Buffer.from(
      await image.arrayBuffer()
    );

    const { error: uploadError } =
      await supabaseAdmin.storage
        .from("item-images")
        .upload(uploadedPath, fileBuffer, {
          contentType: image.type,
          upsert: false,
        });

    if (uploadError) {
      console.error(
        "REPORT FOUND UPLOAD ERROR:",
        uploadError
      );

      throw new Error("ไม่สามารถอัปโหลดรูปภาพได้");
    }

    const { data: imageData } =
      supabaseAdmin.storage
        .from("item-images")
        .getPublicUrl(uploadedPath);

    foundItem.image_url = imageData.publicUrl;

    // 6. ไม่ใช้ CLIP แล้ว ให้ใช้คะแนนรายละเอียดจากข้อมูลข้อความและผลวิเคราะห์ Ollama เป็นหลัก
  const imageScore: number | null = null;
  const totalScore = detailScore;

  // 7. ตรวจสอบเกณฑ์ความใกล้เคียง
  if (detailScore < 45) {
      // ลบรูปภาพที่อัปโหลดแล้วทันที
      if (uploadedPath) {
        const { error: removeError } =
          await supabaseAdmin.storage
            .from("item-images")
            .remove([uploadedPath]);

        if (removeError) {
          console.error(
            "REMOVE IMAGE AFTER SCORE REJECTION ERROR:",
            removeError
          );
        }

        uploadedPath = null;
      }

      return NextResponse.json(
        {
          success: false,
          message:
            "คะแนนความใกล้เคียงยังไม่ถึงเกณฑ์ จึงยังไม่สามารถส่งคำแจ้งพบรายการนี้ได้",
          imageScore,
          detailScore,
          totalScore,
        },
        { status: 422 }
      );
    }

    // 8. เข้ารหัส PIN
    const pinHash = createHash("sha256")
      .update(pin)
      .digest("hex");

    // 9. บันทึกประกาศพบของใหม่
    const { data: savedFound, error: foundError } =
      await supabaseAdmin
        .from("found_items")
        .insert({
          reference_id: referenceId,
          name,
          category,
          color: color || null,
          brand: brand || null,
          description: description || null,
          date,
          location,
          image_url: foundItem.image_url,
          ai_analysis: null,
          ai_status: "pending",
          contact,
          pin_hash: pinHash,
          status: "active",
        })
        .select("id, reference_id")
        .single();

    if (foundError) {
      console.error(
        "REPORT FOUND INSERT ERROR:",
        foundError
      );

      throw new Error("ไม่สามารถบันทึกประกาศพบของได้");
    }

    createdFoundId = savedFound.id;

    // 10. เชื่อมประกาศพบของกับประกาศของหาย
    const { data: savedMatch, error: matchError } =
      await supabaseAdmin
        .from("item_matches")
        .insert({
          lost_item_id: lostItem.id,
          found_item_id: savedFound.id,
          image_score: imageScore,
          detail_score: detailScore,
          total_score: totalScore,
          status: "pending",
          finder_reported_at: new Date().toISOString(),
        })
        .select("id")
        .single();

    if (matchError) {
      console.error(
        "REPORT FOUND MATCH ERROR:",
        matchError
      );

      throw new Error(
        "ไม่สามารถเชื่อมประกาศพบของกับประกาศของหายได้"
      );
    }

    // 11. บันทึกสำเร็จ ไม่ต้องลบข้อมูล
    uploadedPath = null;
    createdFoundId = null;

    return NextResponse.json({
      success: true,
      message:
        "ส่งประกาศพบของสำเร็จแล้ว กรุณารอเจ้าของประกาศตรวจสอบ",
      referenceId: savedFound.reference_id,
      matchId: savedMatch.id,
      imageScore,
      detailScore,
      totalScore,
    });
  } catch (error) {
    console.error(
      "REPORT FOUND API ERROR:",
      error
    );

    // 12. ลบประกาศพบของที่สร้างค้างไว้
    if (createdFoundId) {
      const { error: deleteError } =
        await supabaseAdmin
          .from("found_items")
          .delete()
          .eq("id", createdFoundId);

      if (deleteError) {
        console.error(
          "ROLLBACK FOUND ITEM ERROR:",
          deleteError
        );
      }
    }

    // 13. ลบรูปภาพเมื่อเกิดข้อผิดพลาด
    if (uploadedPath) {
      const { error: removeError } =
        await supabaseAdmin.storage
          .from("item-images")
          .remove([uploadedPath]);

      if (removeError) {
        console.error(
          "REMOVE REPORT IMAGE ERROR:",
          removeError
        );
      }
    }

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
