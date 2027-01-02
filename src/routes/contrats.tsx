import { useSearchParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { Fragment, useMemo, useState, useEffect, useRef } from "react";
import { Plus, AlertTriangle, FileDown, FileSignature, RotateCcw, Search, Trash2, Users, X } from "lucide-react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import {
  SERVICES,
  type ContratStatut,
  type ContratType,
  type ServiceType,
  totalLignes,
} from "@/types";
import {
  useContrat,
  useContratActions,
  useContratEntretiens,
  useContrats,
} from "@/features/contrats/api/use-contrats";
import { exportMaintenanceContractPDF } from "@/features/contrats/maintenance-contract-pdf";
import type {
  Contrat,
  ContratEntretien,
  CreateLigneContratDto,
  LigneContrat,
} from "@/features/interface/contrats.type";
import { MaintenanceContractDialog } from "@/features/contrats/components/MaintenanceContractDialog";
import {
  DEFAULT_PROFORMA_OPTIONS,
  estLigneAnnexe,
  exportProformaPDF,
  LIGNES_ANNEXES_PAR_DEFAUT,
  formatClientReference,
  numeroProforma,
  objetParDefaut,
  proformaOptionsFromContrat,
  type ProformaOptions,
} from "@/features/contrats/proforma-pdf";
import { CataloguePicker } from "@/features/catalogue/components/CataloguePicker";
import { BoutonPdf } from "@/features/factures/components/BoutonPdf";
import { FactureButton } from "@/features/factures/components/FactureButton";
import { FactureDevisDialog } from "@/features/factures/components/FactureDialog";
import { FieldError } from "@/components/PhoneField";
import { getApiErrorMessage } from "@/lib/api/client";
import { daysUntil, formatDate, formatFCFA } from "@/lib/formatters";
import { PageHeader } from "@/components/PageHeader";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { entrepriseClient, nomClient } from "@/features/clients/nom";
import { LigneGroupeClient } from "@/features/clients/components/LigneGroupeClient";
import { devisARecapituler, exportRecapDevis } from "@/features/clients/recapitulatif-pdf";
import { regrouperParClient } from "@/features/clients/regrouper";
import { REGLEMENT_LABEL, reglementDevis, type Reglement } from "@/features/contrats/reglement";
import { useClient, useClients } from "@/features/clients/api/use-client";
import { factureActive } from "@/features/interface/facture.type";
import { StatutContrat, TypeContrat} from "@/features/interface/enum";


const TYPES: ContratType[] = [
  "INSTALLATION",
  "MAINTENANCE",
  "ABONNEMENT",
];
const STATUTS: ContratStatut[] = ["BROUILLON", "ACTIF", "RENOUVELLEMENT", "EXPIRE", "RESILIE"];

const contratFormSchema = z.object({
  clientId: z.string().trim().min(1, "L'identifiant du client est obligatoire").max(120),
  type: z.custom<TypeContrat>(
    (value) => TYPES.includes(value as ContratType),
    "Type de contrat invalide",
  ),
  objet: z.string().trim().max(300, "L'objet est limité à 300 caractères"),
  service: z.custom<ServiceType>(
    (value) => SERVICES.includes(value as ServiceType),
    "Service invalide",
  ),
  dureeMois: z.number().int().min(1, "La durée minimale est d'un mois").max(120),
  statut: z.custom<ContratStatut>(
    (value) => STATUTS.includes(value as ContratStatut),
    "Statut invalide",
  ),
  lignes: z
    .array(
      z.object({
        description: z.string().trim().min(1, "La désignation est obligatoire"),
        quantite: z.number().int().min(1, "La quantité doit être supérieure à zéro"),
        prixUnitaire: z.number().min(0, "Le prix ne peut pas être négatif"),
      }),
    )
    .min(1, "Ajoutez au moins une ligne au devis"),
});

type ContratFormValues = z.infer<typeof contratFormSchema>;

const STATUT_STYLE: Record<ContratStatut, string> = {
  BROUILLON: "bg-muted text-muted-foreground",
  ACTIF: "bg-success/15 text-success border-success/30",
  "RENOUVELLEMENT": "bg-warning/15 text-warning border-warning/30",
  EXPIRE: "bg-destructive/15 text-destructive border-destructive/30",
  RESILIE: "bg-muted text-muted-foreground line-through",
};

export function ContratsPage() {
  const { contrats } = useContrats();
  const { clients } = useClients();
  const [openNew, setOpenNew] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [contratEntretienId, setContratEntretienId] = useState<string | null>(null);
  const contratEntretien = contrats.find((c) => c.id === contratEntretienId);
  const [aFacturerId, setAFacturerId] = useState<string | null>(null);
  const aFacturer = contrats.find((c) => c.id === aFacturerId);
  const [searchParams] = useSearchParams();
  const openContratId = searchParams.get("open");

  useEffect(() => {
    if (openContratId) setDetailId(openContratId);
  }, [openContratId]);

 const sorted = useMemo(
  () =>
    [...contrats].sort(
      (a, b) =>
        +(b.dateSignature ? new Date(b.dateSignature) : new Date(0)) -
        +(a.dateSignature ? new Date(a.dateSignature) : new Date(0))
    ),
  [contrats]
);
  const echeanceCount = contrats.filter((c) => {
   const j = c.dateEcheance ? daysUntil(c.dateEcheance) : -1;
    return j >= 0 && j <= 30 && c.statut !== "RESILIE" && c.statut !== "BROUILLON";
  }).length;
  const clientsById = useMemo(
    () => new Map(clients.map((client) => [client.id, client])),
    [clients],
  );

  const [search, setSearch] = useState("");
  const [statutFiltre, setStatutFiltre] = useState<ContratStatut | "TOUS">("TOUS");
  const [typeFiltre, setTypeFiltre] = useState<ContratType | "TOUS">("TOUS");
  const [echeanceSeule, setEcheanceSeule] = useState(false);
  const [reglementFiltre, setReglementFiltre] = useState<Reglement | "TOUS">("TOUS");
  const [parClient, setParClient] = useState(false);
  const filtresActifs =
    search.trim() !== "" ||
    statutFiltre !== "TOUS" ||
    typeFiltre !== "TOUS" ||
    reglementFiltre !== "TOUS" ||
    echeanceSeule;

  const resetFiltres = () => {
    setSearch("");
    setStatutFiltre("TOUS");
    setTypeFiltre("TOUS");
    setEcheanceSeule(false);
    setReglementFiltre("TOUS");
  };

  const clientDe = (c: (typeof contrats)[number]) => {
    const client = clientsById.get(c.clientId) ?? c.client;
    return { nom: client?.name || "", entreprise: entrepriseClient(client) };
  };

  const filtered = sorted.filter((c) => {
    if (statutFiltre !== "TOUS" && c.statut !== statutFiltre) return false;
    if (typeFiltre !== "TOUS" && c.type !== typeFiltre) return false;
    if (reglementFiltre !== "TOUS" && reglementDevis(c) !== reglementFiltre) return false;
    if (echeanceSeule) {
      const j = c.dateEcheance ? daysUntil(c.dateEcheance) : -1;
      if (!(j >= 0 && j <= 30 && c.statut !== "RESILIE" && c.statut !== "BROUILLON")) return false;
    }
    const q = search.trim().toLocaleLowerCase("fr-FR");
    if (!q) return true;
    const { nom, entreprise } = clientDe(c);
    return [
      numeroProforma(c, contrats),
      nom,
      entreprise,
      c.type,
      c.statut,
      proformaOptionsFromContrat(c).service,
      c.objet,
      String(c.montant),
    ]
      .filter(Boolean)
      .some((v) => String(v).toLocaleLowerCase("fr-FR").includes(q));
  });

  // Sans regroupement, un seul groupe sans en-tête : le tableau garde le même rendu.
  const groupes = parClient
    ? regrouperParClient(filtered, (c) => clientsById.get(c.clientId) ?? c.client)
    : [{ clientId: "", client: undefined, documents: filtered }];

  return (
    <div className="p-6 lg:p-8">
      <PageHeader
        title="Devis"
        subtitle={`${contrats.length} devis · ${echeanceCount} échéance(s) dans les 30 jours`}
        actions={
          <Dialog open={openNew} onOpenChange={setOpenNew}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-1.5" /> Nouveau devis
              </Button>
            </DialogTrigger>
            <NewContratDialog onClose={() => setOpenNew(false)} />
          </Dialog>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Client, entreprise, service, montant…"
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statutFiltre}
            onValueChange={(v) => setStatutFiltre(v as ContratStatut | "TOUS")}
          >
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="TOUS">Tous les statuts</SelectItem>
              {STATUTS.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={typeFiltre} onValueChange={(v) => setTypeFiltre(v as ContratType | "TOUS")}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="TOUS">Tous les types</SelectItem>
              {TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={reglementFiltre}
            onValueChange={(v) => setReglementFiltre(v as Reglement | "TOUS")}
          >
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="TOUS">Tous les règlements</SelectItem>
              {(Object.keys(REGLEMENT_LABEL) as Reglement[]).map((r) => (
                <SelectItem key={r} value={r}>
                  {REGLEMENT_LABEL[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant={parClient ? "default" : "outline"}
            aria-pressed={parClient}
            onClick={() => setParClient((v) => !v)}
          >
            <Users className="mr-1.5 h-4 w-4" /> Regrouper par client
          </Button>
          <Button
            type="button"
            variant={echeanceSeule ? "default" : "outline"}
            onClick={() => setEcheanceSeule((v) => !v)}
          >
            <AlertTriangle className="mr-1.5 h-4 w-4" /> Échéance ≤ 30 j
          </Button>
          {filtresActifs && (
            <Button type="button" variant="ghost" onClick={resetFiltres}>
              <X className="mr-1.5 h-4 w-4" /> Réinitialiser
            </Button>
          )}
        </div>
        <Badge variant="outline" className="w-fit lg:ml-auto">
          {filtered.length} / {contrats.length} devis
        </Badge>
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>N°</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Service</TableHead>
              <TableHead className="text-right">Montant</TableHead>
              <TableHead>Signature</TableHead>
              <TableHead>Échéance</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead className="text-right">Exporter</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className="py-8 text-center text-sm text-muted-foreground">
                  {filtresActifs ? "Aucun devis ne correspond aux filtres." : "Aucun devis pour le moment."}
                </TableCell>
              </TableRow>
            )}
            {groupes.map(({ clientId, client, documents }) => {
              const duClient = contrats.filter((c) => c.clientId === clientId);
              const total = devisARecapituler(duClient).reduce((t, c) => t + c.montant, 0);
              return (
                <Fragment key={clientId}>
                  {parClient && (
                    <LigneGroupeClient
                      client={client}
                      colSpan={9}
                      resume={`${documents.length} devis affiché(s) sur ${duClient.length} · total hors résiliés et expirés : ${formatFCFA(total)}`}
                      onRecapitulatif={
                        devisARecapituler(duClient).length > 0
                          ? (avecCachet) => exportRecapDevis(client, duClient, contrats, avecCachet)
                          : undefined
                      }
                    />
                  )}
                  {documents.map((c) => {
                    const { nom, entreprise } = clientDe(c);
                    const j =c.dateEcheance ? daysUntil(c.dateEcheance) : -1;
                    const alerte =
                      j >= 0 && j <= 30 && c.statut !== "RESILIE" && c.statut !== "BROUILLON";
                    return (
                      <TableRow key={c.id} onClick={() => setDetailId(c.id)} className="cursor-pointer">
                        <TableCell className="whitespace-nowrap font-mono text-xs">
                          {numeroProforma(c, contrats)}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{nom || "-"}</div>
                          {entreprise && (
                            <div className="text-xs text-muted-foreground">{entreprise}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">{c.type}</TableCell>
                        <TableCell className="text-xs">{proformaOptionsFromContrat(c).service || "-"}</TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          {formatFCFA(c.montant)}
                        </TableCell>
                        <TableCell className="text-xs">{formatDate(c.dateSignature)}</TableCell>
                        <TableCell className="text-xs">
                          <div className="flex items-center gap-1.5">
                            {c.dateEcheance ? formatDate(c.dateEcheance) : "-"}
                            {alerte && (
                              <Badge
                                variant="outline"
                                className="bg-warning/15 text-warning border-warning/30 text-[10px]"
                              >
                                <AlertTriangle className="h-2.5 w-2.5 mr-0.5" />
                                {j}j
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={STATUT_STYLE[c.statut]}>
                            {c.statut}
                          </Badge>
                          {c.statut === "BROUILLON" && c.dateExpiration && !factureActive(c.factures) && (
                            <div className="mt-0.5 whitespace-nowrap text-[10px] text-muted-foreground">
                              expire le {formatDate(c.dateExpiration)}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right" onClick={(event) => event.stopPropagation()}>
                          <div className="flex justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setDetailId(c.id)}
                              title="Ouvrir le devis pour l'exporter en PDF"
                            >
                              <FileDown className="mr-1 h-3.5 w-3.5" /> Devis
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setContratEntretienId(c.id)}
                              title="Générer le contrat d'entretien en PDF"
                            >
                              <FileSignature className="mr-1 h-3.5 w-3.5" /> Contrat
                            </Button>
                            {c.statut === "EXPIRE" && !factureActive(c.factures) ? (
                              <ReactiverButton size="sm" contratId={c.id} />
                            ) : (
                              <FactureButton
                                size="sm"
                                factures={c.factures}
                                disabled={c.statut === "RESILIE" || c.montant <= 0}
                                onFacturer={() => setAFacturerId(c.id)}
                              />
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={!!detailId} onOpenChange={(o) => !o && setDetailId(null)}>
        {detailId && <ContratDetail key={detailId} id={detailId} onClose={() => setDetailId(null)} />}
      </Dialog>

      <Dialog
        open={!!contratEntretien}
        onOpenChange={(o) => !o && setContratEntretienId(null)}
      >
        {contratEntretien && (
          <MaintenanceContractDialog
            key={contratEntretien.id}
            source={contratEntretien}
            onClose={() => setContratEntretienId(null)}
          />
        )}
      </Dialog>

      <Dialog open={!!aFacturer} onOpenChange={(o) => !o && setAFacturerId(null)}>
        {aFacturer && (
          <FactureDevisDialog contrat={aFacturer} onClose={() => setAFacturerId(null)} />
        )}
      </Dialog>
    </div>
  );
}

/** Remet un devis expiré à ACTIF ; il n'expire plus ensuite. */
function ReactiverButton({ contratId, ...props }: { contratId: string } & ButtonProps) {
  const { updateContrat } = useContratActions();
  const [enCours, setEnCours] = useState(false);

  const reactiver = async () => {
    setEnCours(true);
    try {
      await updateContrat(contratId, { statut: StatutContrat.ACTIF });
      toast.success("Devis réactivé");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "La réactivation du devis a échoué."));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <Button type="button" {...props} disabled={enCours} onClick={() => void reactiver()}>
      <RotateCcw className="mr-1 h-3.5 w-3.5" /> Réactiver
    </Button>
  );
}

function ContratDetail({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const { contrat } = useContrat(id);
  const { contrats: tousLesContrats } = useContrats();
  const { client: linkedClient } = useClient(contrat?.clientId);
  const {
    updateContrat,
    addLigne,
    updateLigne,
    removeLigne,
  } = useContratActions();

  const [newLigne, setNewLigne] = useState({
    description: "",
    quantite: 1,
    prixUnitaire: 0,
  });
  const [openMaintenance, setOpenMaintenance] = useState(false);
  const [openFacture, setOpenFacture] = useState(false);
  const { entretiens } = useContratEntretiens(id);
  const [proforma, setProforma] = useState<ProformaOptions | null>(null);
  const proformaRef = useRef<ProformaOptions | null>(null);

  // Les options du proforma viennent du devis chargé depuis l'API (une seule fois).
  useEffect(() => {
    if (contrat && !proformaRef.current) {
      const initial = proformaOptionsFromContrat(contrat);
      proformaRef.current = initial;
      setProforma(initial);
    }
  }, [contrat]);

  const updateProforma = (patch: Partial<ProformaOptions>) => {
    setProforma((current) => (current ? { ...current, ...patch } : current));
  };

  /** Enregistre en base les options qui ont changé. */
  const enregistrerProforma = async (options = proforma) => {
    if (!contrat || !options) return true;
    const patch: Partial<Contrat> = {};
    if (options.objet.trim() !== (contrat.objet ?? "")) patch.objet = options.objet.trim();
    if (options.service !== (contrat.service ?? "")) patch.service = options.service || null;
    if (options.conditions !== (contrat.conditionsPaiement ?? ""))
      patch.conditionsPaiement = options.conditions;
    if (options.notes !== (contrat.notes ?? "")) patch.notes = options.notes;
    if (Object.keys(patch).length === 0) return true;
    try {
      await updateContrat(id, patch);
      return true;
    } catch (error) {
      toast.error(getApiErrorMessage(error, "L'enregistrement du proforma a échoué."));
      return false;
    }
  };

  /** Ajoute les produits l'un après l'autre pour garder leur ordre. */
  const ajouterProduits = async (produits: CreateLigneContratDto[]) => {
    let ajoutes = 0;
    try {
      for (const p of produits) {
        await addLigne(id, p.designation, p.quantite, p.prixUnitaire);
        ajoutes += 1;
      }
      toast.success(`${ajoutes} produit(s) ajouté(s) au devis`);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "L'ajout des produits a échoué."), {
        // Évite de rajouter en double les produits déjà passés.
        description:
          ajoutes > 0
            ? `${ajoutes} produit(s) sur ${produits.length} déjà ajouté(s) au devis.`
            : undefined,
      });
    }
  };

  if (!contrat || !proforma) return null;

  const client = linkedClient ?? contrat.client;
  const clientName = nomClient(client) || "Client non renseigné";
  const contratWithClient = { ...contrat, client };
  const j = daysUntil(contrat.dateEcheance);
  return (
    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          {clientName}
          <Badge variant="outline" className={STATUT_STYLE[contrat.statut]}>
            {contrat.statut}
          </Badge>
        </DialogTitle>
        <DialogDescription>
          {contrat.type} · Référence client : {formatClientReference(contrat.clientId)} ·
          Prestataire : SYNERGIE TECH SOLUTIONS SARL
        </DialogDescription>
      </DialogHeader>

      {contrat.statut === "EXPIRE" && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          Ce devis est expiré. Réactivez-le pour pouvoir le facturer.
          <ReactiverButton size="sm" contratId={id} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label>Montant total (calculé)</Label>
          <div className="h-9 px-3 flex items-center rounded-md border border-input bg-muted/40 font-mono text-sm">
            {formatFCFA(contrat.montant)}
          </div>
        </div>
        <div>
          <Label>Statut</Label>
          <Select
            value={contrat.statut}
            onValueChange={(v: StatutContrat) => updateContrat(id, { statut: v })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUTS.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Type</Label>
          <Select
            value={contrat.type}
            onValueChange={(v: TypeContrat) => updateContrat(id, { type: v })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Durée (mois)</Label>
          <Input
            type="number"
           value={contrat.dureeMois ?? ""}
            onChange={(e) => updateContrat(id, { dureeMois: Number(e.target.value) })}
          />
        </div>
        <div>
          <Label>Date de signature</Label>
          <Input
            type="date"
          value={contrat.dateSignature?.slice(0, 10) ?? ""}
            onChange={(e) =>
              updateContrat(id, { dateSignature: new Date(e.target.value).toISOString() })
            }
          />
        </div>
        <div>
          <Label>Échéance</Label>
          <Input
            type="date"
           value={contrat.dateEcheance ? contrat.dateEcheance.slice(0, 10) : ""}
            onChange={(e) =>
              updateContrat(id, { dateEcheance: new Date(e.target.value).toISOString() })
            }
          />
        </div>
      </div>

      {j >= 0 && j <= 30 && contrat.statut !== "RESILIE" && contrat.statut !== "BROUILLON" && (
        <div className="flex items-center gap-2 text-sm bg-warning/10 border border-warning/30 rounded-md p-3 text-warning">
          <AlertTriangle className="h-4 w-4" />
          Ce devis arrive à échéance dans {j} jour(s).
        </div>
      )}

      <div>
        <Label className="text-sm mb-2 block">Devis — équipements & services</Label>
        <div className="rounded-md border overflow-hidden">
          <div className="grid grid-cols-[1fr_80px_130px_130px_36px] gap-2 px-3 py-2 bg-muted/50 text-[11px] uppercase tracking-wide text-muted-foreground font-medium">
            <div>Désignation</div>
            <div className="text-center">Qté</div>
            <div className="text-right">P.U. (FCFA)</div>
            <div className="text-right">Total</div>
            <div />
          </div>
          {trierLignes(contrat.lignes ?? []).map((l) => (
            <LigneDevisRow
              key={`${l.id}-${l.designation}-${l.quantite}-${l.prixUnitaire}`}
              ligne={l}
              onSave={(patch) => updateLigne(id, l.id, patch)}
              onRemove={() => removeLigne(id, l.id)}
            />
          ))}
          {(contrat.lignes ?? []).length === 0 && (
            <div className="px-3 py-3 text-xs text-muted-foreground border-t">
              Aucune ligne. Ajoutez du matériel ou une prestation ci-dessous.
            </div>
          )}
          <div className="grid grid-cols-[1fr_80px_130px_130px_36px] gap-2 px-3 py-2 border-t bg-muted/30 items-center font-medium">
            <div className="text-right text-sm">Total devis</div>
            <div />
            <div />
            <div className="text-right font-mono text-sm text-primary">
              {formatFCFA(totalLignes(contrat.lignes ?? []))}
            </div>
            <div />
          </div>
        </div>

        <div className="flex gap-2 mt-3">
          <Input
            placeholder="Désignation (ex : 4 caméras IP 4MP)"
            value={newLigne.description}
            onChange={(e) => setNewLigne({ ...newLigne, description: e.target.value })}
          />
          <Input
            type="number"
            min={1}
            className="w-20"
            placeholder="Qté"
            value={newLigne.quantite}
            onChange={(e) => setNewLigne({ ...newLigne, quantite: Number(e.target.value) })}
          />
          <Input
            type="number"
            min={0}
            className="w-32"
            placeholder="P.U."
            value={newLigne.prixUnitaire}
            onChange={(e) => setNewLigne({ ...newLigne, prixUnitaire: Number(e.target.value) })}
          />
          <Button
            onClick={() => {
              if (!newLigne.description.trim()) return;
              addLigne(id, newLigne.description, newLigne.quantite, newLigne.prixUnitaire);
              setNewLigne({ description: "", quantite: 1, prixUnitaire: 0 });
            }}
          >
            Ajouter
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-2">
          <CataloguePicker onAjouter={(produits) => void ajouterProduits(produits)} />
          <span className="text-xs text-muted-foreground">Lignes types :</span>
          {LIGNES_ANNEXES_PAR_DEFAUT.map((description) => (
            <Button
              key={description}
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setNewLigne({ description, quantite: 1, prixUnitaire: 0 })}
            >
              <Plus className="h-3 w-3 mr-1" />
              {description.startsWith("Consommables") ? "Consommables" : description}
            </Button>
          ))}
        </div>
      </div>

      <div className="space-y-3 rounded-lg border p-4">
        <div className="text-sm font-medium">Impression du proforma</div>
        <div>
          <Label htmlFor="proforma-objet">Objet (facultatif)</Label>
          <Input
            id="proforma-objet"
            maxLength={300}
            value={proforma.objet}
            placeholder={objetParDefaut(contrat.type, proforma.service)}
            onChange={(e) => updateProforma({ objet: e.target.value })}
            onBlur={() => void enregistrerProforma()}
          />
        </div>
        <div>
          <Label>Service</Label>
          <Select
            value={proforma.service}
            onValueChange={(service: ServiceType) => {
              updateProforma({ service });
              void enregistrerProforma({ ...proforma, service });
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Choisir un service" />
            </SelectTrigger>
            <SelectContent>
              {SERVICES.map((service) => (
                <SelectItem key={service} value={service}>
                  {service}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="proforma-conditions">Condition de règlement (une par ligne)</Label>
          <Textarea
            id="proforma-conditions"
            rows={3}
            value={proforma.conditions}
            onChange={(e) => updateProforma({ conditions: e.target.value })}
            onBlur={() => void enregistrerProforma()}
          />
        </div>
        <div>
          <Label htmlFor="proforma-notes">NB, garantie et validité</Label>
          <Textarea
            id="proforma-notes"
            rows={5}
            value={proforma.notes}
            onChange={(e) => updateProforma({ notes: e.target.value })}
            onBlur={() => void enregistrerProforma()}
          />
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-primary/20 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-sm font-medium">Transformer ce devis en contrat d’entretien</div>
          <div className="text-xs text-muted-foreground">
            Le client et les informations du devis seront repris automatiquement.
          </div>
        </div>
        <Button variant="secondary" onClick={() => setOpenMaintenance(true)}>
          <FileSignature className="h-4 w-4" />
          Créer le contrat d’entretien
        </Button>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-primary/20 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-sm font-medium">Facturation</div>
          <div className="text-xs text-muted-foreground">
            Le client et les lignes du devis seront repris dans la facture.
          </div>
        </div>
        <FactureButton
          libelle="Convertir en facture"
          factures={contrat.factures}
          disabled={
            contrat.statut === "RESILIE" || contrat.statut === "EXPIRE" || contrat.montant <= 0
          }
          onFacturer={() => setOpenFacture(true)}
        />
      </div>

      {entretiens.length > 0 && (
        <EntretiensList entretiens={entretiens} clientName={clientName} client={client} />
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Fermer
        </Button>
        <BoutonPdf
          variant="outline"
          libelle="Exporter en PDF"
          onExporter={(avecCachet) => {
            void enregistrerProforma();
            return exportProformaPDF(
              contratWithClient,
              proforma,
              numeroProforma(contratWithClient, tousLesContrats),
              avecCachet,
            );
          }}
        />
        <Button
          onClick={async () => {
            if (await enregistrerProforma()) {
              toast.success("Devis enregistré");
              onClose();
            }
          }}
        >
          Enregistrer
        </Button>
      </DialogFooter>

      <Dialog open={openMaintenance} onOpenChange={setOpenMaintenance}>
        {openMaintenance && (
          <MaintenanceContractDialog
            source={contratWithClient}
            onClose={() => setOpenMaintenance(false)}
          />
        )}
      </Dialog>

      <Dialog open={openFacture} onOpenChange={setOpenFacture}>
        {openFacture && (
          // Les textes affichés à l'écran, même si leur enregistrement est encore en cours.
          <FactureDevisDialog
            contrat={{
              ...contratWithClient,
              objet: proforma.objet.trim(),
              service: proforma.service || null,
              conditionsPaiement: proforma.conditions,
              notes: proforma.notes,
            }}
            onClose={() => setOpenFacture(false)}
          />
        )}
      </Dialog>
    </DialogContent>
  );
}

/** Matériel d'abord, puis consommables et pose (même ordre que sur le proforma). */
function trierLignes<T extends { designation: string }>(lignes: T[]): T[] {
  return [
    ...lignes.filter((ligne) => !estLigneAnnexe(ligne.designation)),
    ...lignes
      .filter((ligne) => estLigneAnnexe(ligne.designation))
      .sort(
        (a, b) =>
          Number(/consommable/i.test(b.designation)) - Number(/consommable/i.test(a.designation)),
      ),
  ];
}

function NewContratDialog({ onClose }: { onClose: () => void }) {
  const { addContrat } = useContratActions();
  const { clients}=useClients();
  const {
    clearErrors,
    control,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ContratFormValues>({
    resolver: zodResolver(contratFormSchema),
    defaultValues: {
     clientId : "",
     type: TypeContrat.INSTALLATION_PONCTUELLE,
      objet: "",
      service: "VIDÉOSURVEILLANCE",
      dureeMois: 12,
      statut: StatutContrat.BROUILLON,
      lignes: [
        { description: "", quantite: 1, prixUnitaire: 0 },
        ...LIGNES_ANNEXES_PAR_DEFAUT.map((description) => ({
          description,
          quantite: 1,
          prixUnitaire: 0,
        })),
      ],
    },
  });
  const {
    fields: lignes,
    insert: insertLigne,
    remove: removeLigne,
    replace: replaceLignes,
  } = useFieldArray({ control, name: "lignes" });
  const lignesValues = watch("lignes");
  const total = lignesValues.reduce(
    (somme, ligne) => somme + (ligne.quantite || 0) * (ligne.prixUnitaire || 0),
    0,
  );

  /** Produits du catalogue placés avant les consommables et la pose ; les lignes vides sont retirées. */
  const ajouterProduits = (produits: CreateLigneContratDto[]) => {
    const remplies = lignesValues.filter((ligne) => ligne.description.trim() !== "");
    const indexAnnexe = remplies.findIndex((ligne) => estLigneAnnexe(ligne.description));
    const position = indexAnnexe === -1 ? remplies.length : indexAnnexe;
    replaceLignes([
      ...remplies.slice(0, position),
      ...produits.map(({ designation, quantite, prixUnitaire }) => ({
        description: designation,
        quantite,
        prixUnitaire,
      })),
      ...remplies.slice(position),
    ]);
    clearErrors("lignes");
  };

  const submit = async (values: ContratFormValues) => {
    clearErrors("root.server");

    const lignesValides = values.lignes
  .filter((ligne) => ligne.description && ligne.quantite > 0)
  // Consommables / pose laissés à 0 : non facturés, donc non imprimés
  .filter((ligne) => ligne.prixUnitaire > 0 || !estLigneAnnexe(ligne.description))
  .map((ligne) => ({
    designation: ligne.description,
    quantite: ligne.quantite,
    prixUnitaire: ligne.prixUnitaire,
  }));
    const now = new Date();
    const echeance = new Date(now);
    echeance.setMonth(echeance.getMonth() + values.dureeMois);

    try {
     const contratId = await addContrat({
  type: values.type,
  clientId: values.clientId,
  statut: values.statut as StatutContrat,
  montant: lignesValides.reduce(
    (somme, ligne) => somme + ligne.quantite * ligne.prixUnitaire,
    0
  ),
  dateSignature: now.toISOString(),
  dateEcheance: echeance.toISOString(),
  dureeMois: values.dureeMois,
  objet: values.objet || undefined,
  service: values.service,
  conditionsPaiement: DEFAULT_PROFORMA_OPTIONS.conditions,
  notes: DEFAULT_PROFORMA_OPTIONS.notes,
  lignes: lignesValides,
});
      toast.success("Devis créé — CA dashboard mis à jour");
      onClose();
    } catch (error) {
      const message = getApiErrorMessage(error, "La création du devis a échoué.");
      setError("root.server", { type: "server", message });
      toast.error(message);
    }
  };

  return (
    <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Nouveau devis</DialogTitle>
        <DialogDescription>
          Le montant du devis est calculé automatiquement à partir des lignes du devis.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={handleSubmit(submit)}>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Label>Client *</Label>
          <Controller
  name="clientId"
  control={control}
  render={({ field }) => (
    <Select
      value={field.value || "none"}
      onValueChange={(value) => {
        if (value === "none") {
          field.onChange(undefined);
          return;
        }
        field.onChange(value);
      }}
    >
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">— Client hors contrat —</SelectItem>
        {clients.map((client) => (
          <SelectItem key={client.id} value={client.id}>
            {client.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )}
/>
            <FieldError message={errors.clientId?.message} />
          </div>
          <div className="col-span-2">
            <Label htmlFor="devis-objet">Objet (facultatif)</Label>
            <Controller
              name="objet"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  id="devis-objet"
                  placeholder={objetParDefaut(watch("type"), watch("service"))}
                  aria-invalid={!!errors.objet}
                />
              )}
            />
            <FieldError message={errors.objet?.message} />
          </div>
          <div>
            <Label>Type</Label>
            <Controller
              name="type"
              control={control}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger aria-invalid={!!errors.type}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldError message={errors.type?.message} />
          </div>
          <div>
            <Label>Service</Label>
            <Controller
              name="service"
              control={control}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger aria-invalid={!!errors.service}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SERVICES.map((service) => (
                      <SelectItem key={service} value={service}>
                        {service}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldError message={errors.service?.message} />
          </div>
          <div>
            <Label>Durée (mois)</Label>
            <Controller
              name="dureeMois"
              control={control}
              render={({ field }) => (
                <Input
                  type="number"
                  min={1}
                  max={120}
                  value={field.value}
                  onChange={(event) => field.onChange(Number(event.target.value))}
                  aria-invalid={!!errors.dureeMois}
                />
              )}
            />
            <FieldError message={errors.dureeMois?.message} />
          </div>
          <div>
            <Label>Statut initial</Label>
            <Controller
              name="statut"
              control={control}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger aria-invalid={!!errors.statut}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUTS.map((statut) => (
                      <SelectItem key={statut} value={statut}>
                        {statut}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldError message={errors.statut?.message} />
          </div>
        </div>

        <div className="mt-2">
          <div className="flex items-center justify-between mb-2">
            <Label>Lignes du devis</Label>
            <div className="flex gap-2">
              <CataloguePicker onAjouter={ajouterProduits} />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  // Nouvelle ligne juste au-dessus des consommables / de la pose
                  const indexAnnexe = lignesValues.findIndex((ligne) =>
                    estLigneAnnexe(ligne.description ?? ""),
                  );
                  insertLigne(indexAnnexe === -1 ? lignesValues.length : indexAnnexe, {
                    description: "",
                    quantite: 1,
                    prixUnitaire: 0,
                  });
                }}
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Ajouter une ligne
              </Button>
            </div>
          </div>
          <div className="rounded-md border overflow-hidden">
            <div className="grid grid-cols-[1fr_80px_130px_130px_36px] gap-2 px-3 py-2 bg-muted/50 text-[11px] uppercase tracking-wide text-muted-foreground font-medium">
              <div>Désignation</div>
              <div className="text-center">Qté</div>
              <div className="text-right">P.U. (FCFA)</div>
              <div className="text-right">Total</div>
              <div />
            </div>
            {lignes.map((ligne, index) => (
              <div
                key={ligne.id}
                className="grid grid-cols-[1fr_80px_130px_130px_36px] gap-2 px-3 py-1.5 items-start border-t"
              >
                <div>
                  <Controller
                    name={`lignes.${index}.description`}
                    control={control}
                    render={({ field }) => (
                      <Input {...field} className="h-8" placeholder="Ex : 4 caméras IP 4MP" />
                    )}
                  />
                  <FieldError message={errors.lignes?.[index]?.description?.message} />
                </div>
                <div>
                  <Controller
                    name={`lignes.${index}.quantite`}
                    control={control}
                    render={({ field }) => (
                      <Input
                        type="number"
                        min={1}
                        className="h-8 text-center"
                        value={field.value}
                        onChange={(event) => field.onChange(Number(event.target.value))}
                      />
                    )}
                  />
                  <FieldError message={errors.lignes?.[index]?.quantite?.message} />
                </div>
                <div>
                  <Controller
                    name={`lignes.${index}.prixUnitaire`}
                    control={control}
                    render={({ field }) => (
                      <Input
                        type="number"
                        min={0}
                        className="h-8 text-right font-mono"
                        value={field.value}
                        onChange={(event) => field.onChange(Number(event.target.value))}
                      />
                    )}
                  />
                  <FieldError message={errors.lignes?.[index]?.prixUnitaire?.message} />
                </div>
                <div className="text-right font-mono text-sm pt-2">
                  {formatFCFA(
                    (lignesValues[index]?.quantite || 0) * (lignesValues[index]?.prixUnitaire || 0),
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeLigne(index)}
                  className="text-muted-foreground hover:text-destructive justify-self-center mt-2"
                  aria-label="Supprimer la ligne"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {lignes.length === 0 && (
              <div className="border-t px-3 py-2">
                <FieldError message={errors.lignes?.message} />
              </div>
            )}
            <div className="grid grid-cols-[1fr_80px_130px_130px_36px] gap-2 px-3 py-2 border-t bg-muted/30 items-center font-medium">
              <div className="text-right text-sm">Total devis</div>
              <div />
              <div />
              <div className="text-right font-mono text-sm text-primary">{formatFCFA(total)}</div>
              <div />
            </div>
          </div>
        </div>
        <FieldError message={errors.root?.server?.message} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Création..." : "Créer le devis"}
          </Button>
        </DialogFooter>

        </form>
        </DialogContent>
      
        
  );
}

/** Ligne du devis : modifiable librement, enregistrée quand on quitte le champ. */
function LigneDevisRow({
  ligne,
  onSave,
  onRemove,
}: {
  ligne: LigneContrat;
  onSave: (patch: Partial<LigneContrat>) => Promise<unknown>;
  onRemove: () => Promise<unknown>;
}) {
  const [designation, setDesignation] = useState(ligne.designation);
  const [quantite, setQuantite] = useState(String(ligne.quantite));
  const [prix, setPrix] = useState(String(ligne.prixUnitaire));

  const enregistrer = async () => {
    const patch: Partial<LigneContrat> = {};
    const q = Number(quantite);
    const pu = Number(prix);
    if (designation.trim() && designation.trim() !== ligne.designation)
      patch.designation = designation.trim();
    if (Number.isInteger(q) && q >= 1 && q !== ligne.quantite) patch.quantite = q;
    if (Number.isInteger(pu) && pu >= 0 && pu !== ligne.prixUnitaire) patch.prixUnitaire = pu;

    if (Object.keys(patch).length === 0) {
      // Valeur invalide ou inchangée : on revient à la valeur enregistrée.
      setDesignation(ligne.designation);
      setQuantite(String(ligne.quantite));
      setPrix(String(ligne.prixUnitaire));
      return;
    }
    try {
      await onSave(patch);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "La modification de la ligne a échoué."));
      setDesignation(ligne.designation);
      setQuantite(String(ligne.quantite));
      setPrix(String(ligne.prixUnitaire));
    }
  };

  const valider = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") event.currentTarget.blur();
  };

  return (
    <div className="grid grid-cols-[1fr_80px_130px_130px_36px] gap-2 px-3 py-1.5 items-center border-t">
      <Input
        className="h-8"
        value={designation}
        onChange={(e) => setDesignation(e.target.value)}
        onBlur={() => void enregistrer()}
        onKeyDown={valider}
      />
      <Input
        type="number"
        min={1}
        className="h-8 text-center"
        value={quantite}
        onChange={(e) => setQuantite(e.target.value)}
        onBlur={() => void enregistrer()}
        onKeyDown={valider}
      />
      <Input
        type="number"
        min={0}
        className="h-8 text-right font-mono"
        value={prix}
        onChange={(e) => setPrix(e.target.value)}
        onBlur={() => void enregistrer()}
        onKeyDown={valider}
      />
      <div className="text-right font-mono text-sm">
        {formatFCFA((Number(quantite) || 0) * (Number(prix) || 0))}
      </div>
      <button
        type="button"
        onClick={() =>
          void onRemove().catch((error) =>
            toast.error(getApiErrorMessage(error, "La suppression de la ligne a échoué.")),
          )
        }
        className="text-muted-foreground hover:text-destructive justify-self-center"
        aria-label="Supprimer la ligne"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

const PERIODICITE_LABEL: Record<ContratEntretien["periodicite"], string> = {
  MENSUELLE: "mois",
  TRIMESTRIELLE: "trimestre",
  SEMESTRIELLE: "semestre",
  ANNUELLE: "an",
};

/** Contrats d'entretien déjà générés pour ce devis, téléchargeables à nouveau. */
function EntretiensList({
  entretiens,
  clientName,
  client,
}: {
  entretiens: ContratEntretien[];
  clientName: string;
  client?: Contrat["client"];
}) {
  const telecharger = (e: ContratEntretien) => {
    exportMaintenanceContractPDF({
      title: e.titre,
      clientName,
      clientRepresentative: entrepriseClient(client) ? client?.name : undefined,
      clientAddress: e.siteDescription || client?.address || undefined,
      service: e.service,
      siteDescription: e.siteDescription ?? "",
      frequency: e.frequence,
      periodAmount: e.montantPeriode,
      billingPeriod: e.periodicite,
      durationMonths: e.dureeMois,
      startDate: e.dateDebut,
      tacitRenewal: e.reconductionTacite,
      outOfContractFee: e.fraisHorsContrat,
    });
  };

  return (
    <div className="space-y-2 rounded-lg border p-4">
      <div className="text-sm font-medium">Contrats d'entretien générés ({entretiens.length})</div>
      <ul className="divide-y">
        {entretiens.map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <div className="truncate text-sm">{e.titre}</div>
              <div className="text-xs text-muted-foreground">
                {formatFCFA(e.montantPeriode)} / {PERIODICITE_LABEL[e.periodicite]} ·{" "}
                {e.dureeMois} mois · début {formatDate(e.dateDebut)} · créé le{" "}
                {formatDate(e.createdAt)}
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => telecharger(e)}>
              <FileDown className="mr-1 h-3.5 w-3.5" /> PDF
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
