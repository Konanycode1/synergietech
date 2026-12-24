import { toast } from "sonner";

import { buildDocumentCommercial } from "@/features/contrats/proforma-pdf";
import type { Facture } from "@/features/interface/facture.type";
import { formatDate } from "@/lib/formatters";

/** Imprimée en rouge sur toutes les factures. */
const MENTION_MONITEUR = "Le moniteur de visualisation à la charge du client";

/** Construit la facture, avec la même mise en page que le proforma. */
export function buildFactureDoc(facture: Facture) {
  const conditions = [
    facture.conditionsPaiement,
    facture.dateEcheance && `Échéance : ${formatDate(facture.dateEcheance)}`,
  ];
  const notes = [
    facture.statut === "PAYEE" && `Facture acquittée le ${formatDate(facture.datePaiement)}`,
    facture.contrat?.numero && `Réf. proforma : ${facture.contrat.numero}`,
    facture.intervention &&
      `Intervention du ${formatDate(facture.intervention.dateHeurePrevue)}` +
        (facture.intervention.technicien ? ` - ${facture.intervention.technicien.name}` : ""),
    facture.notes,
  ];

  return buildDocumentCommercial({
    titre: facture.statut === "ANNULEE" ? "FACTURE ANNULÉE" : "FACTURE",
    designation: "FACTURE",
    numero: facture.numero,
    date: formatDate(facture.dateEmission),
    objet: facture.objet || "-",
    client: facture.client,
    lignes: facture.lignes,
    conditions: conditions.filter(Boolean).join("\n"),
    mentionRouge: MENTION_MONITEUR,
    notes: notes.filter(Boolean).join("\n"),
  });
}

export function exportFacturePDF(facture: Facture) {
  try {
    const nomClient = facture.client.name.replace(/[\\/:*?"<>|]/g, "-").trim();
    buildFactureDoc(facture).save(`facture-${facture.numero}-${nomClient}.pdf`);
  } catch (error) {
    console.error("Erreur lors de l'export PDF :", error);
    toast.error("Impossible de générer le PDF de la facture.");
  }
}
