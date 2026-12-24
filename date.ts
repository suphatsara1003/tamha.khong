
/**
 * ฟังก์ชันจัดการวันที่ของระบบ "ตามหาของ"
 *
 * รูปแบบที่ผู้ใช้กรอกและเห็น: DD/MM/YYYY (พ.ศ.)
 * รูปแบบที่จัดเก็บในฐานข้อมูล: YYYY-MM-DD (ค.ศ.)
 */

/**
 * แปลงวันที่ DD/MM/YYYY (พ.ศ. หรือ ค.ศ.)
 * เป็น YYYY-MM-DD (ค.ศ.) สำหรับส่ง API และฐานข้อมูล
 *
 * ตัวอย่าง:
 * 09/12/2569 -> 2026-12-09
 * 09/12/2026 -> 2026-12-09
 *
 * คืนค่า null เมื่อวันที่ไม่ถูกต้อง
 */
export function thaiDateToISO(value: string): string | null {
  const input = value.trim();

  const match = input.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);

  if (!match) {
    return null;
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  let year = Number(match[3]);

  // ถ้าเป็นปี พ.ศ. ให้แปลงเป็น ค.ศ.
  if (year >= 2400) {
    year -= 543;
  }

  // ตรวจสอบช่วงปี
  if (year < 1900 || year > 2100) {
    return null;
  }

  // ตรวจสอบวันที่จริง รวมถึงปีอธิกสุรทิน
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  const yyyy = String(year).padStart(4, "0");
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");

  return `${yyyy}-${mm}-${dd}`;
}

/**
 * แปลง YYYY-MM-DD (ค.ศ.)
 * เป็น DD/MM/YYYY (พ.ศ.) สำหรับแสดงผล
 *
 * ตัวอย่าง:
 * 2026-12-09 -> 09/12/2569
 *
 * ไม่ใช้ toLocaleDateString เพื่อป้องกันปัญหา
 * วันที่คลาดเคลื่อนจาก timezone และการบวกปี พ.ศ. ซ้ำ
 */
export function formatThaiDate(value: string | null | undefined): string {
  if (!value) {
    return "-";
  }

  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (!match) {
    return value;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return value;
  }

  return [
    String(day).padStart(2, "0"),
    String(month).padStart(2, "0"),
    String(year + 543),
  ].join("/");
}

/**
 * คืนค่าวันที่ปัจจุบันในรูปแบบ DD/MM/YYYY (พ.ศ.)
 * โดยอ้างอิงเวลาท้องถิ่นของเครื่องผู้ใช้
 */
export function getTodayThaiDate(): string {
  const now = new Date();

  const day = String(now.getDate()).padStart(2, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const year = String(now.getFullYear() + 543);

  return `${day}/${month}/${year}`;
}

/**
 * ตรวจสอบว่าข้อความเป็นวันที่ DD/MM/YYYY ที่ถูกต้องหรือไม่
 */
export function isValidThaiDate(value: string): boolean {
  return thaiDateToISO(value) !== null;
}
