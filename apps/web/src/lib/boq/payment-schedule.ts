import type { BoqMilestone } from "./repository";

/** The instalments the company's template proposes, with what each is paid against. */
export const DEFAULT_SCHEDULE: BoqMilestone[] = [
  {
    label: "งวดที่ 1",
    percent: 40,
    note: "ชำระก่อนเริ่มงาน เพื่อจัดซื้อวัสดุหลักและเตรียมทีมงานเข้าดำเนินการ",
  },
  {
    label: "งวดที่ 2",
    percent: 30,
    note: "ชำระเมื่อส่งมอบงานแล้วเสร็จ 60% และตรวจรับงานเรียบร้อย",
  },
  {
    label: "งวดที่ 3",
    percent: 20,
    note: "ชำระเมื่อส่งมอบงานแล้วเสร็จ 80% และตรวจรับงานเรียบร้อย",
  },
  {
    label: "งวดที่ 4",
    percent: 10,
    note: "ชำระเมื่อส่งมอบงานแล้วเสร็จ 100% และตรวจรับงานเรียบร้อย",
  },
];
