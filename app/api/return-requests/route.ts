
import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/app/lib/supabase";
import { generateJsonFromText } from "@/app/lib/ollama";

// ตรวจสอบเจ้าของประกาศด้วยรหัสประกาศและ PIN
async function verifyFoundOwner(referenceId: string, pin: string) {
  if (!referenceId.startsWith("FOUND-") || !/^\d{6}$/.test(pin)) {
    return {
      error: "กรุณากรอกรหัสประกาศของที่พบและ PIN 6 หลัก",
      status: 400,
    };
  }

  const { data: item, error } = await supabaseAdmin
    .from("found_items")
    .select("id, reference_id, name, status, pin_hash")
    .eq("reference_id", referenceId)
    .maybeSingle();

  if (error) throw error;

  if (!item) {
    return { error: "ไม่พบประกาศนี้", status: 404 };
  }

  if (item.status !== "active") {
    return {
      error: "ประกาศนี้ไม่ได้อยู่ในสถานะใช้งาน",
      status: 403,
    };
  }

  const submittedHash = createHash("sha256").update(pin).digest();
  const storedHash = Buffer.from(item.pin_hash || "", "hex");

  if (
    storedHash.length !== submittedHash.length ||
    !timingSafeEqual(storedHash, submittedHash)
  ) {
    return { error: "PIN ไม่ถูกต้อง", status: 401 };
  }

  return { item };
}

// ดึงคำขอรับคืนหลังตรวจสอบ PIN
export async function GET(request: NextRequest) {
  try {
    const body = await request.json();

    const referenceId = String(body.referenceId || "")
      .trim()
      .toUpperCase();
    const pin = String(body.pin || "");

    const result = await verifyFoundOwner(referenceId, pin);

    if ("error" in result) {
      return NextResponse.json(
        { success: false, message: result.error },
        { status: result.status }
      );
    }

    const item = result.item;

    const { data: requests, error } = await supabaseAdmin
      .from("return_requests")
      .select(
        "id, requester_name, requester_contact, ownership_details, message, status, ai_status, ai_score, ai_assessment, created_at, updated_at"
      )
      .eq("found_item_id", item.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    return NextResponse.json({
      success: true,
      item: {
        id: item.id,
        reference_id: item.reference_id,
        name: item.name,
      },
      total: requests?.length ?? 0,
      requests: requests ?? [],
    });
  } catch (error) {
    console.error("GET RETURN REQUESTS ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "ไม่สามารถดึงข้อมูลคำขอรับคืนได้",
      },
      { status: 500 }
    );
  }
}

// เปลี่ยนสถานะคำขอรับคืน

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();

    const referenceId = String(body.referenceId || "")
      .trim()
      .toUpperCase();
    const pin = String(body.pin || "");
    const requestId = String(body.requestId || "").trim();
    const newStatus = String(body.status || "").trim();

    if (!requestId) {
      return NextResponse.json(
        { success: false, message: "ไม่พบรหัสคำขอ" },
        { status: 400 }
      );
    }

    if (newStatus !== "returned") {
      return NextResponse.json(
        { success: false, message: "อนุญาตเฉพาะการยืนยันส่งมอบสิ่งของคืนแล้ว" },
        { status: 400 }
      );
    }

    const result = await verifyFoundOwner(referenceId, pin);

    if ("error" in result) {
      return NextResponse.json(
        { success: false, message: result.error },
        { status: result.status }
      );
    }

    const item = result.item;

    const { data: existingRequest, error: findError } =
      await supabaseAdmin
        .from("return_requests")
        .select("id, status")
        .eq("id", requestId)
        .eq("found_item_id", item.id)
        .maybeSingle();

    if (findError) throw findError;

    if (!existingRequest) {
      return NextResponse.json(
        { success: false, message: "ไม่พบคำขอรับคืนนี้" },
        { status: 404 }
      );
    }

    if (!["pending", "confirmed"].includes(existingRequest.status)) {
      return NextResponse.json(
        {
          success: false,
          message: "คำขอนี้ไม่สามารถยืนยันการส่งมอบได้",
        },
        { status: 409 }
      );
    }

    const { data: updatedRequest, error: updateError } =
      await supabaseAdmin
        .from("return_requests")
        .update({
          status: "returned",
          updated_at: new Date().toISOString(),
        })
        .eq("id", requestId)
        .eq("found_item_id", item.id)
        .eq("status", existingRequest.status)
        .select("id, status, updated_at")
        .maybeSingle();

    if (updateError) throw updateError;

    if (!updatedRequest) {
      return NextResponse.json(
        {
          success: false,
          message: "สถานะคำขอเปลี่ยนไปแล้ว กรุณาโหลดข้อมูลใหม่",
        },
        { status: 409 }
      );
    }

    const { error: closeError } = await supabaseAdmin
      .from("found_items")
      .update({ status: "deleted" })
      .eq("id", item.id)
      .eq("status", "active");

    if (closeError) throw closeError;

    return NextResponse.json({
      success: true,
      message: "บันทึกการส่งมอบสิ่งของและปิดประกาศเรียบร้อยแล้ว",
      request: updatedRequest,
    });
  } catch (error) {
    console.error("UPDATE RETURN REQUEST ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "ไม่สามารถเปลี่ยนสถานะคำขอได้",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let createdRequestId = "";

  try {
    const body = await request.json();

    const foundItemId = String(body.foundItemId || "").trim();
    const requesterName = String(body.requesterName || "").trim();
    const requesterContact = String(body.requesterContact || "").trim();
    const ownershipDetails = String(body.ownershipDetails || "").trim();
    const message = String(body.message || "").trim();

    if (
      !foundItemId ||
      !requesterName ||
      !requesterContact ||
      !ownershipDetails
    ) {
      return NextResponse.json(
        { success: false, message: "กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน" },
        { status: 400 }
      );
    }

    if (
      requesterName.length > 100 ||
      requesterContact.length > 150 ||
      ownershipDetails.length > 2000 ||
      message.length > 1000
    ) {
      return NextResponse.json(
        { success: false, message: "ข้อมูลมีความยาวเกินกำหนด" },
        { status: 400 }
      );
    }

    // ตรวจสอบว่าประกาศยังเปิดใช้งานอยู่
    const { data: item, error: itemError } = await supabaseAdmin
      .from("found_items")
      .select("id, name, category, color, brand, description, status")
      .eq("id", foundItemId)
      .eq("status", "active")
      .maybeSingle();

    if (itemError) throw itemError;

    if (!item) {
      return NextResponse.json(
        { success: false, message: "ไม่พบประกาศหรือประกาศนี้ปิดแล้ว" },
        { status: 404 }
      );
    }

    // บันทึกคำขอก่อน เพื่อป้องกันข้อมูลสูญหายหาก AI ขัดข้อง
    const { data: newRequest, error: insertError } = await supabaseAdmin
      .from("return_requests")
      .insert({
        found_item_id: foundItemId,
        requester_name: requesterName,
        requester_contact: requesterContact,
        ownership_details: ownershipDetails,
        message: message || null,
        status: "pending",
        ai_status: "pending",
      })
      .select("id, status, ai_status")
      .single();

    if (insertError) throw insertError;

    createdRequestId = newRequest.id;

    let aiStatus = "failed";
    let aiScore: number | null = null;
    let aiAssessment: string | null =
      "ไม่สามารถวิเคราะห์ข้อมูลได้ กรุณาตรวจสอบรายละเอียดด้วยตนเอง";

    try {
      const prompt = `
คุณเป็น AI ผู้ช่วยคัดกรองคำขอรับคืนสิ่งของ

ข้อมูลสิ่งของที่พบ:
ชื่อ: ${item.name}
หมวดหมู่: ${item.category}
สี: ${item.color || "ไม่ได้ระบุ"}
ยี่ห้อ: ${item.brand || "ไม่ได้ระบุ"}
รายละเอียด: ${item.description || "ไม่ได้ระบุ"}

รายละเอียดที่ผู้ขออ้างว่าเป็นเจ้าของ:
${ownershipDetails}

ข้อความเพิ่มเติม:
${message || "ไม่มี"}

เปรียบเทียบข้อมูลโดยพิจารณารายละเอียดเฉพาะ
ห้ามแต่งข้อมูล และห้ามสรุปว่าผู้ขอเป็นเจ้าของแน่นอน
หากข้อมูลไม่เพียงพอให้ระบุอย่างชัดเจน

ตอบกลับเป็น JSON เท่านั้น:
{
  "score": 0,
  "assessment": "สรุปเหตุผลภาษาไทย",
  "recommendation": "ควรตรวจสอบเพิ่มเติม"
}

score เป็นจำนวนเต็ม 0-100
recommendation เลือกได้เฉพาะ:
"มีข้อมูลสอดคล้อง"
"ควรตรวจสอบเพิ่มเติม"
"ข้อมูลไม่เพียงพอ"
`;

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
        throw new Error("รูปแบบผลวิเคราะห์ไม่ถูกต้อง");
      }

      aiScore = score;
      aiAssessment =
        `${result.assessment}\nผลประเมิน: ${result.recommendation}`;
      aiStatus = "completed";
    } catch (aiError) {
      console.error("OLLAMA RETURN REQUEST ERROR:", aiError);
    }
    // บันทึกผล AI หรือสถานะ failed
    const { error: updateError } = await supabaseAdmin
      .from("return_requests")
      .update({
        ai_status: aiStatus,
        ai_score: aiScore,
        ai_assessment: aiAssessment,
        updated_at: new Date().toISOString(),
      })
      .eq("id", createdRequestId);

    if (updateError) throw updateError;

    return NextResponse.json({
      success: true,
      message: "ส่งคำขอรับคืนสิ่งของสำเร็จ",
      request: {
        id: createdRequestId,
        status: "pending",
        ai_status: aiStatus,
      },
    });
  } catch (error) {
    console.error("CREATE RETURN REQUEST ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "ไม่สามารถส่งคำขอรับคืนได้ กรุณาลองใหม่",
      },
      { status: 500 }
    );
  }
}
