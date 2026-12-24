
import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/app/lib/supabase";

// ตรวจสอบเจ้าของประกาศด้วยรหัสประกาศและ PIN
async function verifyFoundOwner(referenceId: string, pin: string) {
  if (!referenceId || !referenceId.startsWith("FOUND-")) {
    return {
      success: false,
      message: "รหัสประกาศไม่ถูกต้อง",
      item: null,
    };
  }

  if (!/^\d{6}$/.test(pin)) {
    return {
      success: false,
      message: "กรุณากรอก PIN 6 หลัก",
      item: null,
    };
  }

  const { data: item, error } = await supabaseAdmin
    .from("found_items")
    .select("id, reference_id, name, pin_hash, status")
    .eq("reference_id", referenceId)
    .eq("status", "active")
    .maybeSingle();

  if (error) {
    console.error("Verify found owner error:", error);

    return {
      success: false,
      message: "ไม่สามารถตรวจสอบประกาศได้",
      item: null,
    };
  }

  if (!item) {
    return {
      success: false,
      message: "ไม่พบประกาศ หรือประกาศนี้ถูกปิดไปแล้ว",
      item: null,
    };
  }

  const inputHash = createHash("sha256").update(pin).digest("hex");
  const storedHash = item.pin_hash;

  if (
    !storedHash ||
    !/^[a-f0-9]{64}$/i.test(storedHash) ||
    storedHash.length !== inputHash.length ||
    !timingSafeEqual(
      Buffer.from(inputHash, "hex"),
      Buffer.from(storedHash, "hex")
    )
  ) {
    return {
      success: false,
      message: "PIN ไม่ถูกต้อง",
      item: null,
    };
  }

  return {
    success: true,
    message: "ตรวจสอบเจ้าของประกาศสำเร็จ",
    item,
  };
}

// ตรวจสอบเจ้าของและดึงรายละเอียดคำขอรับคืน
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const referenceId = String(body.referenceId ?? "")
      .trim()
      .toUpperCase();

    const pin = String(body.pin ?? "").trim();

    const verification = await verifyFoundOwner(referenceId, pin);

    if (!verification.success || !verification.item) {
      return NextResponse.json(
        {
          success: false,
          message: verification.message,
        },
        { status: 400 }
      );
    }

    const item = verification.item;

    const { data: requests, error } = await supabaseAdmin
      .from("return_requests")
      .select(
        "id, requester_name, requester_contact, ownership_details, message, status, ai_status, ai_score, ai_assessment, created_at, updated_at"
      )
      .eq("found_item_id", item.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Get return requests error:", error);

      return NextResponse.json(
        {
          success: false,
          message: "ไม่สามารถดึงข้อมูลคำขอรับคืนได้",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "ตรวจสอบเจ้าของประกาศสำเร็จ",
      item: {
        id: item.id,
        reference_id: item.reference_id,
        name: item.name,
      },
      total: requests?.length ?? 0,
      requests: requests ?? [],
    });
  } catch (error) {
    console.error("Return requests manage POST error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "เกิดข้อผิดพลาดในการตรวจสอบคำขอรับคืน",
      },
      { status: 500 }
    );
  }
}

// ยืนยันการส่งคืนสิ่งของและปิดประกาศ
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();

    const referenceId = String(body.referenceId ?? "")
      .trim()
      .toUpperCase();

    const pin = String(body.pin ?? "").trim();
    const requestId = String(body.requestId ?? "").trim();
    const status = String(body.status ?? "").trim();

    // ตรวจสอบเจ้าของประกาศและ PIN
    const verification = await verifyFoundOwner(referenceId, pin);

    if (!verification.success || !verification.item) {
      return NextResponse.json(
        {
          success: false,
          message: verification.message,
        },
        { status: 400 }
      );
    }

    if (!requestId) {
      return NextResponse.json(
        {
          success: false,
          message: "ไม่พบรหัสคำขอรับคืน",
        },
        { status: 400 }
      );
    }

    if (status !== "returned") {
      return NextResponse.json(
        {
          success: false,
          message: "สถานะคำขอไม่ถูกต้อง",
        },
        { status: 400 }
      );
    }

    const item = verification.item;

    // ตรวจสอบว่าคำขอนี้เป็นของประกาศที่ระบุจริง
    const { data: returnRequest, error: findError } =
      await supabaseAdmin
        .from("return_requests")
        .select("id, status")
        .eq("id", requestId)
        .eq("found_item_id", item.id)
        .maybeSingle();

    if (findError) {
      console.error("Find return request error:", findError);

      return NextResponse.json(
        {
          success: false,
          message: "ไม่สามารถตรวจสอบคำขอรับคืนได้",
        },
        { status: 500 }
      );
    }

    if (!returnRequest) {
      return NextResponse.json(
        {
          success: false,
          message: "ไม่พบคำขอรับคืนรายการนี้",
        },
        { status: 404 }
      );
    }

    // รองรับกรณีคำขอถูกเปลี่ยนเป็น returned ไปแล้ว
    // แต่การปิดประกาศในครั้งก่อนยังไม่สำเร็จ
    if (
      returnRequest.status !== "pending" &&
      returnRequest.status !== "confirmed" &&
      returnRequest.status !== "returned"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "คำขอนี้ไม่สามารถยืนยันการส่งคืนได้",
        },
        { status: 400 }
      );
    }

    // เปลี่ยนสถานะคำขอ เฉพาะเมื่อยังไม่เคยยืนยัน
    if (
      returnRequest.status === "pending" ||
      returnRequest.status === "confirmed"
    ) {
      const { data: updatedRequest, error: updateRequestError } =
        await supabaseAdmin
          .from("return_requests")
          .update({
            status: "returned",
            updated_at: new Date().toISOString(),
          })
          .eq("id", requestId)
          .eq("found_item_id", item.id)
          .eq("status", returnRequest.status)
          .select("id")
          .maybeSingle();

      if (updateRequestError) {
        console.error(
          "Update return request error:",
          updateRequestError
        );

        return NextResponse.json(
          {
            success: false,
            message: "ไม่สามารถบันทึกสถานะการส่งคืนได้",
          },
          { status: 500 }
        );
      }

      if (!updatedRequest) {
        return NextResponse.json(
          {
            success: false,
            message: "สถานะคำขอเปลี่ยนแปลงแล้ว กรุณาโหลดข้อมูลใหม่",
          },
          { status: 409 }
        );
      }
    }

    // ปิดประกาศโดยไม่ใช้ updated_at
    // เนื่องจากตาราง found_items ไม่มีคอลัมน์นี้
    const { data: updatedItem, error: updateItemError } =
      await supabaseAdmin
        .from("found_items")
        .update({
          status: "deleted",
        })
        .eq("id", item.id)
        .eq("reference_id", referenceId)
        .eq("status", "active")
        .select("id")
        .maybeSingle();

    if (updateItemError) {
      console.error("Update found item error:", updateItemError);

      return NextResponse.json(
        {
          success: false,
          message:
            "บันทึกการส่งคืนแล้ว แต่ไม่สามารถปิดประกาศได้ กรุณาลองอีกครั้ง",
        },
        { status: 500 }
      );
    }

    if (!updatedItem) {
      return NextResponse.json(
        {
          success: false,
          message:
            "ไม่สามารถยืนยันการปิดประกาศได้ กรุณาตรวจสอบสถานะประกาศอีกครั้ง",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        "ยืนยันการส่งคืนสิ่งของเรียบร้อยแล้ว และปิดประกาศให้แล้ว",
      item: {
        id: item.id,
        reference_id: item.reference_id,
        status: "deleted",
      },
      request: {
        id: requestId,
        status: "returned",
      },
    });
  } catch (error) {
    console.error("Return requests manage PATCH error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "เกิดข้อผิดพลาดในการบันทึกข้อมูล",
      },
      { status: 500 }
    );
  }
}
