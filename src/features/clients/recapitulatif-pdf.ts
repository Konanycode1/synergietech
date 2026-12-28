import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";

import { nomClient } from "@/features/clients/nom";
import { drawCompanyFooter } from "@/features/contrats/maintenance-contract-pdf";
import {
  dessinerEntete,
  numeroProforma,
  proformaOptionsFromContrat,
} from "@/features/contrats/proforma-pdf";
import { REGLEMENT_LABEL, reglementDevis } from "@/features/contrats/reglement";
import type { Client } from "@/features/interface/client.type";
import type { Contrat } from "@/features/interface/contrats.type";
import type { Facture } from "@/features/interface/facture.type";
import { formatDate, formatFCFA } from "@/lib/formatters";

interface Recapitulatif {
  titre: string;
  client?: Client;
  /** La dernière colonne est le montant. */
  colonnes: string[];
  lignes: string[][];
  /** Le dernier total est mis en évidence. */
  totaux: [string, number][];
}

const somme = (documents: { montant: number }[]) =>
  documents.reduce((total, document) => total + document.montant, 0);

/** Les factures annulées ne sont pas dues : elles sont exclues du récapitulatif. */
export const facturesARecapituler = (factures: Facture[]) =>
  factures.filter((f) => f.statut !== "ANNULEE");

/** Les devis résiliés sont exclus du récapitulatif. */
export const devisARecapituler = (devis: Contrat[]) => devis.filter((c) => c.statut !== "RESILIE");

export const totauxFactures = (factures: Facture[]) => {
  const facture = somme(facturesARecapituler(factures));
  const paye = somme(factures.filter((f) => f.statut === "PAYEE"));
  return { facture, paye, reste: facture - paye };
};

export function buildRecapFactures(client: Client | undefined, factures: Facture[]) {
  const retenues = facturesARecapituler(factures).sort(
    (a, b) => +new Date(a.dateEmission) - +new Date(b.dateEmission),
  );
  const { facture, paye, reste } = totauxFactures(retenues);
  return renderRecapitulatif({
    titre: "RÉCAPITULATIF DES FACTURES",
    client,
    colonnes: ["N°", "Date", "Objet", "Échéance", "Règlement", "Montant TTC"],
    lignes: retenues.map((f) => [
      f.numero,
      formatDate(f.dateEmission),
      f.objet || "-",
      formatDate(f.dateEcheance),
      f.statut === "PAYEE" ? "Soldée" : "Non soldée",
      formatFCFA(f.montant),
    ]),
    totaux: [
      ["Total facturé", facture],
      ["Total payé", paye],
      ["RESTE À PAYER", reste],
    ],
  });
}

/** `tous` sert au calcul du numéro des anciens devis. */
export function buildRecapDevis(client: Client | undefined, devis: Contrat[], tous: Contrat[]) {
  const retenus = devisARecapituler(devis).sort(
    (a, b) => +new Date(a.createdAt) - +new Date(b.createdAt),
  );
  const parReglement = (reglement: string) =>
    somme(retenus.filter((c) => reglementDevis(c) === reglement));
  return renderRecapitulatif({
    titre: "RÉCAPITULATIF DES DEVIS",
    client,
    colonnes: ["N°", "Date", "Service", "Type", "Règlement", "Montant TTC"],
    lignes: retenus.map((c) => [
      numeroProforma(c, tous),
      formatDate(c.dateSignature || c.createdAt),
      proformaOptionsFromContrat(c).service || "-",
      c.type,
      REGLEMENT_LABEL[reglementDevis(c)],
      formatFCFA(c.montant),
    ]),
    totaux: [
      ["Devis soldés", parReglement("SOLDE")],
      ["Devis facturés, non soldés", parReglement("NON_SOLDE")],
      ["Devis non facturés", parReglement("NON_FACTURE")],
      ["TOTAL DES DEVIS", somme(retenus)],
    ],
  });
}

function renderRecapitulatif({ titre, client, colonnes, lignes, totaux }: Recapitulatif) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const rouge: [number, number, number] = [200, 16, 16];
  const marge = 14;
  const largeurPage = doc.internal.pageSize.getWidth();
  const basContenu = doc.internal.pageSize.getHeight() - 28;

  dessinerEntete(doc, marge);

  doc.setTextColor(...rouge);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(titre, marge, 48);
  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Situation au ${formatDate(new Date().toISOString())}`, largeurPage - marge, 48, {
    align: "right",
  });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  const nom: string[] = doc.splitTextToSize(
    `Client : ${nomClient(client) || "-"}`,
    largeurPage - marge * 2,
  );
  doc.text(nom, marge, 56);
  let y = 56 + nom.length * 4.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const coordonnees = [client?.phone, client?.email, client?.address].filter(Boolean).join("  |  ");
  if (coordonnees) {
    const texte: string[] = doc.splitTextToSize(coordonnees, largeurPage - marge * 2);
    doc.text(texte, marge, y);
    y += texte.length * 4.5;
  }

  const styles = {
    font: "helvetica",
    fontSize: 8.5,
    cellPadding: 2,
    textColor: [0, 0, 0] as [number, number, number],
    lineColor: [190, 190, 190] as [number, number, number],
    lineWidth: 0.2,
    valign: "middle" as const,
  };
  const margin = { left: marge, right: marge, top: 16, bottom: 28 };
  const finTableau = () =>
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;

  autoTable(doc, {
    startY: y + 1,
    margin,
    head: [colonnes],
    body: lignes,
    theme: "grid",
    rowPageBreak: "avoid",
    styles,
    headStyles: { fillColor: rouge, textColor: [255, 255, 255], halign: "center" },
    columnStyles: {
      0: { cellWidth: 28 },
      1: { cellWidth: 25 },
      3: { cellWidth: 29 },
      4: { cellWidth: 23 },
      5: { cellWidth: 33, halign: "right" },
    },
  });

  // Les totaux restent ensemble : page suivante s'ils ne tiennent pas.
  y = finTableau() + 6;
  if (y + totaux.length * 8 > basContenu) {
    doc.addPage();
    y = margin.top;
  }
  autoTable(doc, {
    startY: y,
    margin: { ...margin, left: largeurPage - marge - 95 },
    body: totaux.map(([libelle, montant]) => [libelle, formatFCFA(montant)]),
    theme: "grid",
    styles,
    columnStyles: { 0: { cellWidth: 55 }, 1: { cellWidth: 40, halign: "right" } },
    didParseCell: (data) => {
      if (data.row.index === totaux.length - 1) {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.textColor = rouge;
        data.cell.styles.fillColor = [245, 220, 220];
      }
    },
  });

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    drawCompanyFooter(doc, marge, page, totalPages);
  }
  return doc;
}

function enregistrer(prefixe: string, client: Client | undefined, construire: () => jsPDF) {
  try {
    const nom = (nomClient(client) || "client").replace(/[\\/:*?"<>|]/g, "-").trim();
    construire().save(`${prefixe}-${nom}.pdf`);
  } catch (error) {
    console.error("Erreur lors de l'export PDF :", error);
    toast.error("Impossible de générer le récapitulatif.");
  }
}

export const exportRecapFactures = (client: Client | undefined, factures: Facture[]) =>
  enregistrer("recapitulatif-factures", client, () => buildRecapFactures(client, factures));

export const exportRecapDevis = (client: Client | undefined, devis: Contrat[], tous: Contrat[]) =>
  enregistrer("recapitulatif-devis", client, () => buildRecapDevis(client, devis, tous));
