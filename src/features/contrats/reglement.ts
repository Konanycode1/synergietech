import type { Contrat } from "@/features/interface/contrats.type";
import { factureActive } from "@/features/interface/facture.type";

export type Reglement = "SOLDE" | "NON_SOLDE" | "NON_FACTURE";

export const REGLEMENT_LABEL: Record<Reglement, string> = {
  SOLDE: "Soldé",
  NON_SOLDE: "Non soldé",
  NON_FACTURE: "Non facturé",
};

/** Un devis est soldé quand sa facture en vigueur est payée. */
export function reglementDevis(contrat: Pick<Contrat, "factures">): Reglement {
  const facture = factureActive(contrat.factures);
  if (!facture) return "NON_FACTURE";
  return facture.statut === "PAYEE" ? "SOLDE" : "NON_SOLDE";
}
