
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase";
import { randomUUID, createHash } from "crypto";

export async function POST(request: NextRequest) {
  let uploadedPath: string | null = null;

  try {
    const formData = await request.formData();

    const name = String(formData.get("name") || "").trim();
    const category = String(formData.get("category") || "").trim();
    const color = String(formData.get("color") || "").trim();
    const brand = String(formData.get("brand") || "").trim();
    const description = String(formData.get("description") || "").trim();
    const date = String(formData.get("date") || "").trim();
    const location = String(formData.get("location") || "").trim();
    const contact = String(formData.get("contact") || "").trim();
    const pin = String(formData.get("pin") || "");
    const aiAnalysisText = String(formData.get("ai_analysis") || "");

    const image = formData.get("image");

    // ตรวจสอบข้อมูลที่จำเป็น
    if (!name || !category || !date || !location || !contact) {
      return NextResponse.json(
        {
          success: false,
          message: "กรุณากรอกชื่อสิ่งของ หมวดหมู่ วันที่ สถานที่ และเบอร์โทรศัพท์",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบเบอร์มือถือไทย 10 หลัก
    if (!/^0[0-9]{9}$/.test(contact)) {
      return NextResponse.json(
        {
          success: false,
          message: "กรุณากรอกเบอร์โทรศัพท์มือถือไทย 10 หลัก เช่น 0812345678",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบ PIN
    if (!/^\d{6}$/.test(pin)) {
      return NextResponse.json(
        {
          success: false,
          message: "กรุณาตั้ง PIN เป็นตัวเลข 6 หลัก",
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
          message: "ข้อมูลบางช่องยาวเกินกำหนด กรุณาตรวจสอบอีกครั้ง",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบวันที่
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json(
        {
          success: false,
          message: "รูปแบบวันที่ไม่ถูกต้อง",
        },
        { status: 400 }
      );
    }

    const parsedDate = new Date(`${date}T00:00:00.000Z`);

    if (
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== date
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "กรุณาระบุวันที่ให้ถูกต้อง",
        },
        { status: 400 }
      );
    }

    // รูปภาพไม่บังคับสำหรับประกาศของหาย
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

    // ตรวจสอบข้อมูล AI
    let aiAnalysis = null;

    if (aiAnalysisText) {
      try {
        aiAnalysis = JSON.parse(aiAnalysisText);
      } catch {
        return NextResponse.json(
          {
            success: false,
            message: "ข้อมูล AI ไม่ถูกต้อง",
          },
          { status: 400 }
        );
      }
    }

    const referenceId = `LOST-${randomUUID()
      .slice(0, 8)
      .toUpperCase()}`;

    const pinHash = createHash("sha256")
      .update(pin)
      .digest("hex");

    let imageUrl: string | null = null;

    // อัปโหลดรูปภาพเฉพาะกรณีที่ผู้ใช้แนบรูปมา
    if (image instanceof File) {
      const extensionMap: Record<string, string> = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
      };

      const extension = extensionMap[image.type];
      const filePath = `lost/${referenceId}.${extension}`;

      const buffer = Buffer.from(await image.arrayBuffer());

      const { error: uploadError } = await supabaseAdmin.storage
        .from("item-images")
        .upload(filePath, buffer, {
          contentType: image.type,
          upsert: false,
        });

      if (uploadError) {
        console.error("UPLOAD LOST IMAGE ERROR:", uploadError);
        throw new Error("ไม่สามารถอัปโหลดรูปภาพได้");
      }

      uploadedPath = filePath;

      const { data: publicUrlData } = supabaseAdmin.storage
        .from("item-images")
        .getPublicUrl(filePath);

      imageUrl = publicUrlData.publicUrl;
    }

    const { data, error } = await supabaseAdmin
      .from("lost_items")
      .insert({
        reference_id: referenceId,
        name,
        category,
        color: color || null,
        brand: brand || null,
        description: description || null,
        date,
        location,
        image_url: imageUrl,
        image_type: imageUrl ? "actual" : "none",
        ai_analysis: aiAnalysis,
        ai_status: aiAnalysis ? "completed" : "pending",
        contact,
        pin_hash: pinHash,
        status: "active",
      })
      .select("reference_id")
      .single();

    if (error) {
      console.error("INSERT LOST ERROR:", error);
      throw new Error("ไม่สามารถบันทึกประกาศได้");
    }

    // บันทึกสำเร็จ ไม่ต้องลบรูป
    uploadedPath = null;

    return NextResponse.json({
      success: true,
      message: "บันทึกประกาศของหายสำเร็จ",
      referenceId: data.reference_id,
    });
  } catch (error) {
    console.error("LOST API ERROR:", error);

    if (uploadedPath) {
      const { error: removeError } = await supabaseAdmin.storage
        .from("item-images")
        .remove([uploadedPath]);

      if (removeError) {
        console.error("REMOVE UPLOADED IMAGE ERROR:", removeError);
      }
    }

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "เกิดข้อผิดพลาดในการบันทึกข้อมูล",
      },
      { status: 500 }
    );
  }
}
