import { cache } from "react";

import { prisma } from "@/lib/db";

/**
 * The company a document is issued by.
 *
 * This used to be four string constants compiled into the bundle, so the
 * address on a tax invoice could only be changed by a deploy — and the same
 * facts were spelt three different ways across the three document
 * components. They now come from the `companies` row, read once per request.
 */
export type CompanyProfile = {
  nameTh: string;
  nameEn: string;
  taxId: string;
  branch: string;
  /** Lines as the office writes them; newline-separated in the record. */
  addressTh: string[];
  addressEn: string[];
  phone: string;
  email: string;
  logoUrl: string;
  signatureUrl: string;
  sealUrl: string | null;
  authorisedName: string;
  authorisedTitle: string;
  /** "234-8-609389 ธนาคารกสิกรไทย บริษัท…", or "" when no account is set. */
  bankLine: string;
  vatRegistered: boolean;
  vatRate: number;
  whtRate: number;
  feeRate: number;
};

/**
 * What a document shows before anyone has filled the company in.
 *
 * A blank letterhead is a worse failure than a stale one: the page still
 * prints, and the gap is obvious to whoever reads it.
 */
const UNSET: CompanyProfile = {
  nameTh: "— ยังไม่ได้ตั้งค่าบริษัท —",
  nameEn: "",
  taxId: "",
  branch: "สำนักงานใหญ่",
  addressTh: [],
  addressEn: [],
  phone: "",
  email: "",
  logoUrl: "/artiverges-next-logo.png",
  signatureUrl: "/authorized-signature.jpg",
  sealUrl: null,
  authorisedName: "",
  authorisedTitle: "กรรมการผู้มีอำนาจลงนาม",
  bankLine: "",
  vatRegistered: true,
  vatRate: 7,
  whtRate: 3,
  feeRate: 10,
};

const lines = (s: string | null | undefined): string[] =>
  (s ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "");

/**
 * The company this installation issues documents as.
 *
 * `cache` keeps it to one query per request even though every document
 * component asks for it independently.
 */
export const getCompany = cache(async (): Promise<CompanyProfile> => {
  const c = await prisma.company.findFirst({
    where: { isDefault: true },
    orderBy: { createdAt: "asc" },
  });
  if (!c) return UNSET;

  const bank = [c.bankAccountNo, c.bankName, c.bankAccountName]
    .map((p) => p?.trim())
    .filter(Boolean)
    .join(" ");

  return {
    nameTh: c.nameTh,
    nameEn: c.nameEn ?? "",
    taxId: c.taxId,
    branch: c.branch,
    addressTh: lines(c.addressTh),
    addressEn: lines(c.addressEn),
    phone: c.phone ?? "",
    email: c.email ?? "",
    logoUrl: c.logoUrl ?? UNSET.logoUrl,
    signatureUrl: c.signatureUrl ?? UNSET.signatureUrl,
    sealUrl: c.sealUrl,
    authorisedName: c.authorisedName ?? "",
    authorisedTitle: c.authorisedTitle,
    bankLine: bank,
    vatRegistered: c.vatRegistered,
    vatRate: c.vatRate.toNumber(),
    whtRate: c.whtRate.toNumber(),
    feeRate: c.feeRate.toNumber(),
  };
});
