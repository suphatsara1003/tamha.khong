
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase";
import { generateJsonFromText } from "@/app/lib/ollama";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { id } = await context.params;

    if (!id) {
      return NextResponse.json(
        { success: false, message: "ไม่พบรหัสคำขอ" },
        { status: 400 }
      );
    }

    // 1. อ่านคำขอรับคืน
    const { data: claim, error: claimError } =
      await supabaseAdmin
        .from("return_requests")
        .select(
          "id, found_item_id, ownership_details, message, status, ai_status"
        )
        .eq("id", id)
        .maybeSingle();

    if (claimError) throw claimError;

    if (!claim) {
      return NextResponse.json(
        { success: false, message: "ไม่พบคำขอรับคืนสิ่งของ" },
        { status: 404 }
      );
    }

    if (claim.status !== "pending") {
      return NextResponse.json(
        { success: false, message: "คำขอนี้ถูกตรวจสอบหรือปิดไปแล้ว" },
        { status: 409 }
      );
    }

    // 2. อ่านข้อมูลสิ่งของที่พบ
    const { data: item, error: itemError } =
      await supabaseAdmin
        .from("found_items")
        .select("name, category, color, brand, description")
        .eq("id", claim.found_item_id)
        .maybeSingle();

    if (itemError) throw itemError;

    if (!item) {
      return NextResponse.json(
        { success: false, message: "ไม่พบข้อมูลสิ่งของ" },
        { status: 404 }
      );
    }

    // 3. ส่งเฉพาะข้อมูลสิ่งของและคำอธิบายให้ Gemini
    const prompt = `
คุณเป็น AI ผู้ช่วยคัดกรองคำขอรับคืนสิ่งของที่สูญหาย

หน้าที่ของคุณคือเปรียบเทียบข้อมูลสิ่งของกับรายละเอียดที่ผู้ขอรับคืนให้มา

ข้อมูลสิ่งของที่พบ:
ชื่อ: ${item.name}
หมวดหมู่: ${item.category}
สี: ${item.color || "ไม่ได้ระบุ"}
ยี่ห้อ: ${item.brand || "ไม่ได้ระบุ"}
รายละเอียด: ${item.description || "ไม่ได้ระบุ"}

รายละเอียดที่ผู้ขออ้างว่าเป็นเจ้าของ:
${claim.ownership_details}

ข้อความเพิ่มเติม:
${claim.message || "ไม่มี"}

ประเมินความสอดคล้องโดยพิจารณารายละเอียดเฉพาะ เช่น ตำหนิ ลักษณะเฉพาะ
และข้อมูลที่ตรงกันหรือขัดแย้งกัน

ห้ามถือว่าการบอกชื่อหรือหมวดหมู่ทั่วไปเป็นหลักฐานยืนยันความเป็นเจ้าของ
ห้ามแต่งข้อมูลที่ไม่มีอยู่จริง
หากข้อมูลไม่เพียงพอ ให้ระบุว่าไม่สามารถประเมินได้อย่างมั่นใจ

ตอบกลับเป็น JSON เท่านั้น รูปแบบ:
{
  "score": 0,
  "assessment": "สรุปเหตุผลภาษาไทย",
  "recommendation": "ควรตรวจสอบเพิ่มเติม"
}

score ต้องเป็นจำนวนเต็ม 0-100
recommendation เลือกได้เฉพาะ:
"มีข้อมูลสอดคล้อง"
"ควรตรวจสอบเพิ่มเติม"
"ข้อมูลไม่เพียงพอ"
`;

    // 4. เรียก Ollama (Local AI)
 const resultText = await generateJsonFromText(prompt);

 const cleanedText = resultText
   .replace(/```json/gi, "")
   .replace(/```/g, "")
   .trim();

 const result = JSON.parse(cleanedText);

    const score = Number(result.score);
    const allowedRecommendations = [
      "มีข้อมูลสอดคล้อง",
      "ควรตรวจสอบเพิ่มเติม",
      "ข้อมูลไม่เพียงพอ",
    ];

    if (
      !Number.isInteger(score) ||
      score < 0 ||
      score > 100 ||
      typeof result.assessment !== "string" ||
      !allowedRecommendations.includes(result.recommendation)
    ) {
      throw new Error("รูปแบบผลการวิเคราะห์จาก Gemini ไม่ถูกต้อง");
    }

    const assessment =
      `${result.assessment}\nผลประเมิน: ${result.recommendation}`;

    // 5. บันทึกผลลง Supabase
    const { error: updateError } = await supabaseAdmin
      .from("return_requests")
      .update({
        ai_score: score,
        ai_assessment: assessment,
        ai_status: "completed",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("status", "pending");

    if (updateError) throw updateError;

    return NextResponse.json({
      success: true,
      message: "AI วิเคราะห์คำขอรับคืนสำเร็จ",
      result: {
        score,
        assessment,
        recommendation: result.recommendation,
      },
    });
  } catch (error) {
    console.error("AI ANALYZE ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "AI ไม่สามารถวิเคราะห์คำขอได้ กรุณาลองใหม่",
      },
      { status: 500 }
    );
  }
}
