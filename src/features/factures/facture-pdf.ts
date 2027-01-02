import { toast } from "sonner";

import { buildDocumentCommercial } from "@/features/contrats/proforma-pdf";
import { chargerCachet } from "@/features/factures/cachet";
import { dejaVerse, resteAPayer } from "@/features/factures/versements";
import type { Facture } from "@/features/interface/facture.type";
import { getApiErrorMessage } from "@/lib/api/client";
import { formatDate, formatFCFA } from "@/lib/formatters";

/** Construit la facture, avec la même mise en page que le proforma. */
export function buildFactureDoc(facture: Facture, cachet?: string) {
  const emise = facture.statut === "EMISE";
  const echeances = emise ? (facture.echeances ?? []) : [];
  const notes = [
    emise &&
      dejaVerse(facture) > 0 &&
      `Déjà versé : ${formatFCFA(dejaVerse(facture))}\nReste à payer : ${formatFCFA(resteAPayer(facture))}`,
    ...echeances.map(
      (e, index) =>
        `Échéance ${index + 1} : ${formatFCFA(e.montant)} le ${formatDate(e.dateEcheance)}`,
    ),
    echeances.length === 0 &&
      facture.dateEcheance &&
      `Échéance : ${formatDate(facture.dateEcheance)}`,
    facture.statut === "PAYEE" && `Facture acquittée le ${formatDate(facture.datePaiement)}`,
    facture.contrat?.numero && `Réf. proforma : ${facture.contrat.numero}`,
    facture.intervention &&
      `Intervention du ${formatDate(facture.intervention.dateHeurePrevue)}` +
        (facture.intervention.technicien ? ` - ${facture.intervention.technicien.name}` : ""),
    facture.notes,
  ];

  return buildDocumentCommercial({
    libelleNumero: "FACTURE N°",
    mention: facture.statut === "ANNULEE" ? "FACTURE ANNULÉE" : undefined,
    designation: "FACTURE",
    numero: facture.numero,
    date: new Date(facture.dateEmission).toLocaleDateString("fr-FR"),
    objet: facture.objet || "-",
    client: facture.client,
    lignes: facture.lignes,
    notes: notes.filter(Boolean).join("\n"),
    cachet,
  });
}

export async function exportFacturePDF(facture: Facture, avecCachet = false) {
  try {
    const cachet = avecCachet ? await chargerCachet() : undefined;
    const nomClient = facture.client.name.replace(/[\\/:*?"<>|]/g, "-").trim();
    buildFactureDoc(facture, cachet).save(`facture-${facture.numero}-${nomClient}.pdf`);
  } catch (error) {
    console.error("Erreur lors de l'export PDF :", error);
    toast.error(getApiErrorMessage(error, "Impossible de générer le PDF de la facture."));
  }
}
