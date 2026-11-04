import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import logoSts from "@/assets/logo.png";
import { drawCompanyFooter } from "@/features/contrats/maintenance-contract-pdf";
import type { Contrat } from "@/features/interface/contrats.type";
import { formatDate, formatFCFA } from "@/lib/formatters";
import type { ServiceType } from "@/types";

/** Textes propres à chaque proforma, modifiables avant l'impression. */
export interface ProformaOptions {
  service: ServiceType | "";
  /** Une condition par ligne. */
  conditions: string;
  notes: string;
}

export const DEFAULT_PROFORMA_OPTIONS: ProformaOptions = {
  service: "",
  conditions: "80% à la commande\n20% à la fin des travaux",
  notes:
    "NB : Tous nos appareils sont garantis 01 an, exclus : choc, chute, surtension, foudre.\n" +
    "Un contrat d'entretien vous sera soumis après la garantie.\n" +
    "\n" +
    "Proforma valable 01 mois",
};

const storageKey = (contratId: string) => `sts:proforma:${contratId}`;

export function loadProformaOptions(contratId: string): ProformaOptions {
  try {
    const stored = localStorage.getItem(storageKey(contratId));
    return stored
      ? { ...DEFAULT_PROFORMA_OPTIONS, ...(JSON.parse(stored) as Partial<ProformaOptions>) }
      : DEFAULT_PROFORMA_OPTIONS;
  } catch {
    return DEFAULT_PROFORMA_OPTIONS;
  }
}

export function saveProformaOptions(contratId: string, options: ProformaOptions) {
  try {
    localStorage.setItem(storageKey(contratId), JSON.stringify(options));
  } catch {
    // Stockage indisponible : les textes restent utilisables pour l'impression en cours.
  }
}

function nombreEnLettres(nombre: number): string {
  const unites = [
    "",
    "un",
    "deux",
    "trois",
    "quatre",
    "cinq",
    "six",
    "sept",
    "huit",
    "neuf",
    "dix",
    "onze",
    "douze",
    "treize",
    "quatorze",
    "quinze",
    "seize",
  ];

  const dizaines = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];

  if (nombre === 0) return "zéro";

  if (nombre < 17) {
    return unites[nombre];
  }

  if (nombre < 20) {
    return `dix-${unites[nombre - 10]}`;
  }

  if (nombre < 70) {
    const dizaine = Math.floor(nombre / 10);
    const unite = nombre % 10;

    if (unite === 0) {
      return dizaines[dizaine];
    }

    if (unite === 1) {
      return `${dizaines[dizaine]} et un`;
    }

    return `${dizaines[dizaine]}-${unites[unite]}`;
  }

  if (nombre < 80) {
    if (nombre === 71) {
      return "soixante et onze";
    }

    return `soixante-${nombreEnLettres(nombre - 60)}`;
  }

  if (nombre < 100) {
    const reste = nombre - 80;

    if (reste === 0) {
      return "quatre-vingts";
    }

    return `quatre-vingt-${nombreEnLettres(reste)}`;
  }

  if (nombre < 200) {
    const reste = nombre - 100;

    if (reste === 0) {
      return "cent";
    }

    return `cent ${nombreEnLettres(reste)}`;
  }

  if (nombre < 1000) {
    const centaines = Math.floor(nombre / 100);
    const reste = nombre % 100;

    let texte = centaines === 1 ? "cent" : `${nombreEnLettres(centaines)} cent`;

    if (reste > 0) {
      texte += ` ${nombreEnLettres(reste)}`;
    }

    return texte;
  }

  if (nombre < 1000000) {
    const milliers = Math.floor(nombre / 1000);
    const reste = nombre % 1000;

    let texte = milliers === 1 ? "mille" : `${nombreEnLettres(milliers)} mille`;

    if (reste > 0) {
      texte += ` ${nombreEnLettres(reste)}`;
    }

    return texte;
  }

  if (nombre < 1000000000) {
    const millions = Math.floor(nombre / 1000000);
    const reste = nombre % 1000000;

    let texte = millions === 1 ? "un million" : `${nombreEnLettres(millions)} millions`;

    if (reste > 0) {
      texte += ` ${nombreEnLettres(reste)}`;
    }

    return texte;
  }

  return nombre.toString();
}

function montantEnLettresFCFA(value: number): string {
  return `${nombreEnLettres(Math.round(value))} francs CFA`.toUpperCase();
}

export function formatClientReference(clientId: string): string {
  const segments = clientId.split("-");
  if (segments.length >= 4) {
    return `#RC-${segments[2]}-${segments[3]}`;
  }

  return `#RC-${clientId}`;
}

/** Du plus aéré au plus serré : on garde le premier réglage qui tient sur une page. */
const DENSITES_TABLEAU = [
  { fontSize: 8.5, cellPadding: 2 },
  { fontSize: 8, cellPadding: 1.2 },
  { fontSize: 7, cellPadding: 0.7 },
];

/** Construit le document sans l'enregistrer. */
export function buildProformaDoc(contrat: Contrat, options: ProformaOptions) {
  let doc = renderProforma(contrat, options, DENSITES_TABLEAU[0]);
  for (const densite of DENSITES_TABLEAU.slice(1)) {
    if (doc.getNumberOfPages() === 1) break;
    doc = renderProforma(contrat, options, densite);
  }
  return doc;
}

function renderProforma(
  contrat: Contrat,
  options: ProformaOptions,
  densite: (typeof DENSITES_TABLEAU)[number],
) {
  const clientName = contrat.client?.companyName || contrat.client?.name || "-";
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  const rouge: [number, number, number] = [200, 16, 16];
  const gris: [number, number, number] = [70, 70, 70];

  const largeurPage = doc.internal.pageSize.getWidth();
  const hauteurPage = doc.internal.pageSize.getHeight();
  const marge = 14;
  const largeurContenu = largeurPage - marge * 2;
  const margeHautSuite = 16;
  // Le pied de page occupe les 24 derniers millimètres.
  const basContenu = hauteurPage - 28;

  const lignes = contrat.lignes ?? [];
  const total = lignes.reduce((somme, ligne) => somme + ligne.quantite * ligne.prixUnitaire, 0);

  // En-tête : logo à gauche, société centrée en rouge
  doc.addImage(logoSts, "PNG", marge, 8, 24, 24);

  doc.setTextColor(...rouge);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("SYNERGIE TECH SOLUTIONS SARL", largeurPage / 2, 15, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Sécurité électronique, informatique et services", largeurPage / 2, 21, {
    align: "center",
  });
  doc.text("La maison de la sécurité électronique", largeurPage / 2, 26, { align: "center" });

  doc.setDrawColor(...rouge);
  doc.setLineWidth(0.7);
  doc.line(marge, 34, largeurPage - marge, 34);

  // Titre, numéro et date centrés
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text("FACTURE PROFORMA", largeurPage / 2, 42, { align: "center" });

  const numeroProforma = contrat.id.slice(0, 8).toUpperCase();
  const dateProforma = contrat.dateSignature
    ? formatDate(contrat.dateSignature)
    : formatDate(new Date().toISOString());

  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.text(`N° PROFORMA : ${numeroProforma}`, largeurPage / 2, 47.5, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.text(`DATE : ${dateProforma}`, largeurPage / 2, 52, { align: "center" });

  // Informations client
  doc.setFillColor(245, 245, 245);
  doc.setDrawColor(210, 210, 210);
  doc.setLineWidth(0.2);
  doc.roundedRect(marge, 55, largeurContenu, 24, 2, 2, "FD");

  doc.setTextColor(...rouge);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("ADRESSE DE FACTURATION", 18, 60);

  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Client : ${clientName}`, 18, 65);
  doc.text("Prestataire : SYNERGIE TECH SOLUTIONS SARL", 18, 70);
  doc.text(`Référence client : ${formatClientReference(contrat.clientId)}`, 18, 75);

  // Objet
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...rouge);
  doc.setFontSize(10);
  doc.text("OBJET", marge, 85);

  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "normal");
  doc.text(`DEVIS / ${contrat.type}${options.service ? ` / ${options.service}` : ""}`, marge, 90);

  // Tableau des lignes
  autoTable(doc, {
    startY: 93,
    margin: { left: marge, right: marge, top: margeHautSuite, bottom: hauteurPage - basContenu },
    head: [["Réf", "Désignation", "Qté", "U", "Prix unitaire", "Montant TTC"]],
    body: lignes.map((ligne, index) => [
      String(index + 1),
      ligne.designation,
      String(ligne.quantite),
      "U",
      formatFCFA(ligne.prixUnitaire),
      formatFCFA(ligne.quantite * ligne.prixUnitaire),
    ]),
    foot: [["", "", "", "", "TOTAL TTC", formatFCFA(total)]],
    showFoot: "lastPage",
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: densite.fontSize,
      cellPadding: densite.cellPadding,
      textColor: [0, 0, 0],
      lineColor: [190, 190, 190],
      lineWidth: 0.2,
      valign: "middle",
    },
    headStyles: {
      fillColor: rouge,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      halign: "center",
    },
    footStyles: {
      fillColor: [245, 220, 220],
      textColor: rouge,
      fontStyle: "bold",
    },
    columnStyles: {
      0: { cellWidth: 13, halign: "center" },
      1: { cellWidth: 75 },
      2: { cellWidth: 17, halign: "center" },
      3: { cellWidth: 12, halign: "center" },
      4: { cellWidth: 32, halign: "right" },
      5: { cellWidth: 33, halign: "right" },
    },
  });

  let y =
    ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150) + 6;

  /** Passe à la page suivante si le bloc ne tient pas au-dessus du pied de page. */
  const reserver = (hauteur: number) => {
    if (y + hauteur > basContenu) {
      doc.addPage();
      y = margeHautSuite;
    }
  };

  // Montant en lettres
  const texteMontant: string[] = doc.splitTextToSize(montantEnLettresFCFA(total), largeurContenu);
  reserver(5 + texteMontant.length * 4);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.text("ARRÊTÉE LA PRÉSENTE FACTURE PROFORMA À LA SOMME DE :", marge, y);
  y += 5;

  doc.setFont("helvetica", "normal");
  doc.setTextColor(...rouge);
  doc.text(texteMontant, marge, y);
  y += texteMontant.length * 4;

  // Conditions de règlement
  const conditions = options.conditions
    .split("\n")
    .map((ligne) => ligne.trim())
    .filter(Boolean)
    .flatMap((ligne) => doc.splitTextToSize(`• ${ligne}`, largeurContenu - 8) as string[]);

  if (conditions.length > 0) {
    const hauteurCadre = 9 + conditions.length * 4.5;
    reserver(hauteurCadre);

    doc.setFillColor(248, 248, 248);
    doc.setDrawColor(210, 210, 210);
    doc.setLineWidth(0.2);
    doc.roundedRect(marge, y, largeurContenu, hauteurCadre, 2, 2, "FD");

    doc.setTextColor(...rouge);
    doc.setFont("helvetica", "bold");
    doc.text("CONDITION DE RÈGLEMENT", 18, y + 5);

    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "normal");
    conditions.forEach((ligne, index) => doc.text(ligne, 18, y + 10 + index * 4.5));
    y += hauteurCadre + 4;
  }

  // NB à gauche, place de la signature et du cachet de la direction à droite
  const largeurSignature = 70;
  const largeurNotes = largeurContenu - largeurSignature - 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  const lignesNotes = options.notes
    .trim()
    .split("\n")
    .flatMap((ligne) =>
      ligne.trim() ? (doc.splitTextToSize(ligne.trim(), largeurNotes) as string[]) : [""],
    );
  reserver(Math.max(lignesNotes.length * 4.5, 30));

  doc.setTextColor(0, 0, 0);
  lignesNotes.forEach((ligne, index) => doc.text(ligne, marge, y + 3 + index * 4.5));

  const centreSignature = largeurPage - marge - largeurSignature / 2;
  doc.setFontSize(10);
  doc.text("LA DIRECTION", centreSignature, y + 3, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...gris);
  doc.text("Signature et cachet", centreSignature, y + 8, { align: "center" });

  // Pied de page identique à celui du contrat d'entretien
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    drawCompanyFooter(doc, marge, page, totalPages);
  }

  return doc;
}

export function exportProformaPDF(contrat: Contrat, options: ProformaOptions) {
  try {
    const clientName = contrat.client?.companyName || contrat.client?.name || "";
    const nomClient = (clientName || contrat.id).replace(/[\\/:*?"<>|]/g, "-").trim();
    buildProformaDoc(contrat, options).save(`proforma-${nomClient || contrat.id}.pdf`);
  } catch (error) {
    console.error("Erreur lors de l'export PDF :", error);
    alert(
      `Impossible de générer le PDF : ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
