/**
 * What a project already knows about who its ใบเสนอราคา is for.
 * Pure, so creating a BOQ and reading an older one agree on the answer.
 */

/** Stand-in client on projects created by name alone — not a real buyer. */
const UNNAMED_CLIENT = "ยังไม่ระบุลูกค้า";

export type ProjectParty = {
  address: string | null;
  client: {
    name: string;
    taxId: string | null;
    billingAddress: string | null;
  };
};

export type QuoteParty = {
  clientName: string | null;
  clientTaxId: string | null;
  clientAddress: string | null;
  site: string | null;
};

/** One line, or null when there is nothing: the header fields are single-line. */
function oneLine(value: string | null): string | null {
  return value?.replace(/\s+/g, " ").trim() || null;
}

export function quotePartyFromProject(project: ProjectParty): QuoteParty {
  const { client } = project;
  if (client.name.trim() === UNNAMED_CLIENT) {
    return {
      clientName: null,
      clientTaxId: null,
      clientAddress: null,
      site: oneLine(project.address),
    };
  }
  const clientAddress = oneLine(client.billingAddress);
  return {
    clientName: oneLine(client.name),
    clientTaxId: oneLine(client.taxId),
    clientAddress,
    site: oneLine(project.address) ?? clientAddress,
  };
}
