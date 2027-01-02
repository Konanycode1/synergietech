import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";

import { nomClient } from "@/features/clients/nom";
import { drawCompanyFooter } from "@/features/contrats/maintenance-contract-pdf";
import {
  dessinerCachet,
  dessinerEntete,
  montantEnLettresFCFA,
  numeroProforma,
  proformaOptionsFromContrat,
} from "@/features/contrats/proforma-pdf";
import { chargerCachet } from "@/features/factures/cachet";
import { dejaVerse, resteAPayer } from "@/features/factures/versements";
import type { Client } from "@/features/interface/client.type";
import type { Contrat } from "@/features/interface/contrats.type";
import type { Facture } from "@/features/interface/facture.type";
import { apiRequest, getApiErrorMessage } from "@/lib/api/client";
import { apiEndpoints } from "@/lib/api/endpoints";
import { formatDate, formatFCFA } from "@/lib/formatters";

interface LigneRecapitulatif {
  designation: string;
  montant: number;
  /** Sommes déjà reçues. */
  verse: number;
}

interface Recapitulatif {
  titre: string;
  client?: Client;
  lignes: LigneRecapitulatif[];
}

/** Numéro et cachet, obtenus de l'API au moment de l'export. */
export interface OptionsRecapitulatif {
  numero: string;
  cachet?: string;
}

const somme = (documents: { montant: number }[]) =>
  documents.reduce((total, document) => total + document.montant, 0);

/** Les factures annulées ne sont pas dues : elles sont exclues du récapitulatif. */
export const facturesARecapituler = (factures: Facture[]) =>
  factures.filter((f) => f.statut !== "ANNULEE");

/** Les devis résiliés ou expirés ne sont plus proposés au client : ils sont exclus. */
export const devisARecapituler = (devis: Contrat[]) =>
  devis.filter((c) => c.statut !== "RESILIE" && c.statut !== "EXPIRE");

export const totauxFactures = (factures: Facture[]) => {
  const retenues = facturesARecapituler(factures);
  return {
    facture: somme(retenues),
    paye: retenues.reduce((total, f) => total + dejaVerse(f), 0),
    reste: retenues.reduce((total, f) => total + resteAPayer(f), 0),
  };
};

export function buildRecapFactures(
  client: Client | undefined,
  factures: Facture[],
  options: OptionsRecapitulatif,
) {
  const retenues = facturesARecapituler(factures).sort(
    (a, b) => +new Date(a.dateEmission) - +new Date(b.dateEmission),
  );
  return renderRecapitulatif(
    {
      titre: "RÉCAPITULATIF DES FACTURES",
      client,
      lignes: retenues.map((f) => ({
        designation: `${f.objet || "Facture"}\nFacture ${f.numero} du ${formatDate(f.dateEmission)}`,
        montant: f.montant,
        verse: dejaVerse(f),
      })),
    },
    options,
  );
}

/** `tous` sert au calcul du numéro des anciens devis. */
export function buildRecapDevis(
  client: Client | undefined,
  devis: Contrat[],
  tous: Contrat[],
  options: OptionsRecapitulatif,
) {
  const retenus = devisARecapituler(devis).sort(
    (a, b) => +new Date(a.createdAt) - +new Date(b.createdAt),
  );
  return renderRecapitulatif(
    {
      titre: "RÉCAPITULATIF DES DEVIS",
      client,
      lignes: retenus.map((c) => {
        const { objet, service } = proformaOptionsFromContrat(c);
        const libelle = objet.trim() || [c.type, service].filter(Boolean).join(" / ");
        return {
          designation: `${libelle}\nDevis ${numeroProforma(c, tous)} du ${formatDate(c.dateSignature || c.createdAt)}`,
          montant: c.montant,
          verse: 0,
        };
      }),
    },
    options,
  );
}

type Couleur = [number, number, number];
const ROUGE: Couleur = [200, 16, 16];
const BLEU: Couleur = [221, 235, 247];
const NOIR: Couleur = [0, 0, 0];
const TRAIT = 0.3;

const nombre = (montant: number) => formatFCFA(montant).replace(" FCFA", "");

/** Lignes du tableau : chaque document, puis son avance et son reste si le client a versé. */
function corpsDuTableau(lignes: LigneRecapitulatif[]) {
  const avecVersements = lignes.some((l) => l.verse > 0);
  return lignes.flatMap(({ designation, montant, verse }, index) => {
    const document = [String(index + 1), designation, "1", "Ens", nombre(montant), nombre(montant)];
    if (!avecVersements) return [document];
    const total = (libelle: string, valeur: number) => ["", libelle, "", "", "", nombre(valeur)];
    return verse > 0
      ? [document, total("DÉJÀ VERSÉ", verse), total("RESTE À PAYER", montant - verse)]
      : [document, total("SOUS-TOTAL", montant)];
  });
}

function renderRecapitulatif(
  { titre, client, lignes }: Recapitulatif,
  { numero, cachet }: OptionsRecapitulatif,
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const marge = 14;
  const largeurPage = doc.internal.pageSize.getWidth();
  const droite = largeurPage - marge;
  const margin = { left: marge, right: marge, top: 16, bottom: 28 };
  const basContenu = doc.internal.pageSize.getHeight() - margin.bottom;
  const finTableau = () =>
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 0;

  dessinerEntete(doc, marge);
  doc.setLineWidth(TRAIT);

  // Identité fiscale
  doc.setDrawColor(...ROUGE);
  doc.roundedRect(marge, 43, 62, 17, 3, 3);
  doc.setTextColor(...NOIR);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(
    ["C.C N° : 2300926 G", "Régime d'Imposition : TEE", "Centre d'impôt : Angré"],
    marge + 4,
    48.5,
  );

  // Objet
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("OBJET :", marge, 67);
  doc.setDrawColor(...NOIR);
  doc.rect(marge, 69, 84, 11);
  doc.setFontSize(10.5);
  doc.text(titre, marge + 42, 75.8, { align: "center" });

  // Adresse de facturation
  const xClient = 108;
  const largeurClient = droite - xClient;
  doc.setTextColor(...ROUGE);
  doc.setFontSize(10.5);
  doc.text("ADRESSE DE FACTURATION", xClient + largeurClient / 2, 69, { align: "center" });
  doc.setTextColor(...NOIR);
  doc.setFontSize(10);
  let yClient = 76;
  const champs: [string, string | null | undefined][] = [
    ["Client : ", nomClient(client) || "-"],
    ["Adresse : ", client?.address],
    ["Tél : ", client?.phone],
  ];
  for (const [libelle, valeur] of champs) {
    doc.setFont("helvetica", "bold");
    doc.text(libelle, xClient + 4, yClient);
    const decalage = doc.getTextWidth(libelle);
    if (libelle !== "Client : ") doc.setFont("helvetica", "normal");
    const texte = (
      doc.splitTextToSize(valeur || "", largeurClient - 8 - decalage) as string[]
    ).slice(0, 2);
    doc.text(texte, xClient + 4 + decalage, yClient);
    yClient += Math.max(texte.length, 1) * 4.6 + 0.8;
  }
  const basClient = Math.max(yClient, 97);
  doc.setDrawColor(...ROUGE);
  doc.rect(xClient, 63, largeurClient, basClient - 63);

  const styles = {
    font: "helvetica",
    fontSize: 9,
    cellPadding: 1.8,
    textColor: NOIR,
    lineColor: NOIR,
    lineWidth: TRAIT,
  };
  const headStyles = {
    fillColor: BLEU,
    textColor: NOIR,
    fontStyle: "bold" as const,
    halign: "center" as const,
  };

  // Numéro, date et page
  autoTable(doc, {
    startY: 84,
    margin: { left: marge },
    tableWidth: 84,
    head: [["RECAP N°", "DATE", "PAGE N°"]],
    body: [[numero, new Date().toLocaleDateString("fr-FR"), "1"]],
    theme: "plain",
    styles: { ...styles, halign: "center" },
    headStyles,
  });

  // Documents du client : traits horizontaux seulement autour des sous-totaux
  const corps = corpsDuTableau(lignes);
  const estTotal = (index: number) => corps[index]?.[0] === "";
  autoTable(doc, {
    startY: Math.max(finTableau(), basClient) + 6,
    margin,
    head: [["Réf", "Désignations", "Qté", "U", "Prix Unitaire", "Montant TTC"]],
    body: corps,
    theme: "plain",
    rowPageBreak: "avoid",
    styles,
    headStyles,
    tableLineColor: NOIR,
    tableLineWidth: TRAIT,
    columnStyles: {
      0: { cellWidth: 12, halign: "center" },
      1: { cellWidth: 78 },
      2: { cellWidth: 13, halign: "center" },
      3: { cellWidth: 13, halign: "center" },
      4: { cellWidth: 32, halign: "right" },
      5: { cellWidth: 34, halign: "right" },
    },
    didParseCell: ({ section, row, column, cell }) => {
      if (section !== "body") return;
      if (!estTotal(row.index)) {
        cell.styles.lineWidth = { left: TRAIT, right: TRAIT, top: 0, bottom: 0 };
        cell.styles.cellPadding = { top: 2, bottom: 3.5, left: 1.8, right: 1.8 };
        return;
      }
      cell.styles.fontStyle = "bold";
      if (column.index === 1) cell.styles.halign = "right";
      if (corps[row.index][1] !== "DÉJÀ VERSÉ") cell.styles.fillColor = BLEU;
    },
  });

  // Total, montant en lettres et signature restent ensemble
  const total = lignes.reduce((t, l) => t + l.montant - l.verse, 0);
  doc.setFont("times", "bold");
  doc.setFontSize(10.5);
  const enLettres: string[] = doc.splitTextToSize(
    `${montantEnLettresFCFA(total)}.`,
    droite - marge - 4,
  );
  const hauteurLettres = 9 + enLettres.length * 4.6;
  let y = finTableau();
  if (y + 8 + 6 + hauteurLettres + 48 > basContenu) {
    doc.addPage();
    y = margin.top;
  }
  const xTotal = marge + 90;
  doc.setFillColor(...BLEU);
  doc.setDrawColor(...NOIR);
  doc.rect(xTotal, y, droite - xTotal, 8, "FD");
  doc.line(droite - 34, y, droite - 34, y + 8);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...ROUGE);
  doc.text("TOTAL TTC", xTotal + 2, y + 5.4);
  doc.text(nombre(total), droite - 1.8, y + 5.4, { align: "right" });

  y += 12;
  doc.setTextColor(...NOIR);
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8.5);
  doc.text("Sauf erreur ou omission de notre part :", marge, y);
  y += 2;
  doc.setFillColor(...BLEU);
  doc.rect(marge, y, droite - marge, hauteurLettres, "FD");
  doc.setFont("times", "normal");
  doc.setFontSize(10.5);
  doc.text("Arrêté le présent récapitulatif à la somme de :", marge + 2, y + 5);
  doc.setFont("times", "bold");
  doc.text(enLettres, marge + 2, y + 10);

  y += hauteurLettres + 9;
  const centreSignature = droite - 35;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("La Direction", centreSignature, y, { align: "center" });
  if (cachet) dessinerCachet(doc, cachet, centreSignature, y + 2);

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    drawCompanyFooter(doc, marge, page, totalPages);
  }
  return doc;
}

async function enregistrer(
  type: "FACTURES" | "DEVIS",
  client: Client | undefined,
  avecCachet: boolean,
  construire: (options: OptionsRecapitulatif) => jsPDF,
) {
  try {
    // Le cachet d'abord : s'il manque, aucun numéro n'est réservé pour rien.
    const cachet = avecCachet ? await chargerCachet() : undefined;
    const { numero } = await apiRequest<{ numero: string }>(apiEndpoints.numeroRecapitulatif, {
      method: "POST",
      body: { type },
    });
    const nom = (nomClient(client) || "client").replace(/[\\/:*?"<>|]/g, "-").trim();
    construire({ numero, cachet }).save(`recapitulatif-${type.toLowerCase()}-${nom}.pdf`);
  } catch (error) {
    console.error("Erreur lors de l'export PDF :", error);
    toast.error(getApiErrorMessage(error, "Impossible de générer le récapitulatif."));
  }
}

export const exportRecapFactures = (
  client: Client | undefined,
  factures: Facture[],
  avecCachet: boolean,
) =>
  enregistrer("FACTURES", client, avecCachet, (options) =>
    buildRecapFactures(client, factures, options),
  );

export const exportRecapDevis = (
  client: Client | undefined,
  devis: Contrat[],
  tous: Contrat[],
  avecCachet: boolean,
) =>
  enregistrer("DEVIS", client, avecCachet, (options) =>
    buildRecapDevis(client, devis, tous, options),
  );
