
import { NextRequest, NextResponse } from "next/server";
import { analyzeItemImage } from "@/app/lib/ollama";


export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const image = formData.get("image");

    if (!(image instanceof File) || image.size === 0) {
      return NextResponse.json(
        { success: false, message: "กรุณาเลือกรูปภาพ" },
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
        { success: false, message: "รองรับ JPG, PNG และ WEBP เท่านั้น" },
        { status: 400 }
      );
    }

    if (image.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, message: "รูปภาพต้องมีขนาดไม่เกิน 5 MB" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await image.arrayBuffer());

    const analysis = await analyzeItemImage(buffer, image.type);

    return NextResponse.json({
      success: true,
      analysis,
    });
  } catch (error) {
    console.error("ANALYZE IMAGE ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "ไม่สามารถวิเคราะห์รูปภาพได้ กรุณาลองใหม่",
      },
      { status: 500 }
    );
  }
}
