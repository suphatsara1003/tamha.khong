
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
          message: "กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบเบอร์โทรศัพท์มือถือไทย 10 หลัก
    if (!/^0[0-9]{9}$/.test(contact)) {
      return NextResponse.json(
        {
          success: false,
          message: "กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลัก เช่น 0812345678",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบ PIN 6 หลัก
    if (!/^\d{6}$/.test(pin)) {
      return NextResponse.json(
        {
          success: false,
          message: "PIN ต้องเป็นตัวเลข 6 หลัก",
        },
        { status: 400 }
      );
    }

    // จำกัดความยาวข้อมูล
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

    // ตรวจสอบรูปแบบวันที่และวันที่จริง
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
          message: "วันที่ไม่ถูกต้อง",
        },
        { status: 400 }
      );
    }

    // ประกาศพบของต้องแนบรูปภาพ
    if (!(image instanceof File) || image.size === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "กรุณาเลือกรูปภาพสิ่งของที่พบ",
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
          message: "รองรับเฉพาะ JPG, PNG และ WEBP",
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

    // ตรวจสอบข้อมูลจาก AI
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

    // สร้างรหัสประกาศ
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

    // อัปโหลดรูปภาพ
    const fileBuffer = Buffer.from(await image.arrayBuffer());

    const { error: uploadError } = await supabaseAdmin.storage
      .from("item-images")
      .upload(uploadedPath, fileBuffer, {
        contentType: image.type,
        upsert: false,
      });

    if (uploadError) {
      console.error("UPLOAD FOUND IMAGE ERROR:", uploadError);
      throw new Error("ไม่สามารถอัปโหลดรูปภาพได้");
    }

    const { data: imageData } = supabaseAdmin.storage
      .from("item-images")
      .getPublicUrl(uploadedPath);

    // เข้ารหัส PIN ก่อนบันทึก
    const pinHash = createHash("sha256")
      .update(pin)
      .digest("hex");

    // บันทึกประกาศลงฐานข้อมูล
    const { data, error } = await supabaseAdmin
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
        image_url: imageData.publicUrl,
        ai_analysis: aiAnalysis,
        ai_status: aiAnalysis ? "completed" : "pending",
        contact,
        pin_hash: pinHash,
        status: "active",
      })
      .select("reference_id")
      .single();

    if (error) {
      console.error("INSERT FOUND ERROR:", error);
      throw new Error("ไม่สามารถบันทึกประกาศได้");
    }

    // บันทึกสำเร็จ ไม่ต้องลบรูปภาพ
    uploadedPath = null;

    return NextResponse.json({
      success: true,
      message: "บันทึกประกาศพบของสำเร็จ",
      referenceId: data.reference_id,
    });
  } catch (error) {
    console.error("FOUND API ERROR:", error);

    // หากบันทึกไม่สำเร็จ ให้ลบรูปภาพที่อัปโหลดไว้
    if (uploadedPath) {
      const { error: removeError } = await supabaseAdmin.storage
        .from("item-images")
        .remove([uploadedPath]);

      if (removeError) {
        console.error("REMOVE FOUND IMAGE ERROR:", removeError);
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
