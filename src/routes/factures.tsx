import { Ban, CheckCircle2, Search, Undo2, Users } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import { PageHeader } from "@/components/PageHeader";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { getAppSection } from "@/config/navigation";
import { LigneGroupeClient } from "@/features/clients/components/LigneGroupeClient";
import {
  exportRecapFactures,
  facturesARecapituler,
  totauxFactures,
} from "@/features/clients/recapitulatif-pdf";
import { regrouperParClient } from "@/features/clients/regrouper";
import { useFactureActions, useFactures } from "@/features/factures/api/use-factures";
import { BoutonPdf } from "@/features/factures/components/BoutonPdf";
import { Versements } from "@/features/factures/components/Versements";
import { exportFacturePDF } from "@/features/factures/facture-pdf";
import {
  dejaVerse,
  estEchue,
  prochaineEcheance,
  resteAPayer,
} from "@/features/factures/versements";
import type { Facture, StatutFacture } from "@/features/interface/facture.type";
import { getApiErrorMessage } from "@/lib/api/client";
import { formatDate, formatFCFA } from "@/lib/formatters";

const STATUT_LABEL: Record<StatutFacture, string> = {
  EMISE: "Émise",
  PAYEE: "Payée",
  ANNULEE: "Annulée",
};

/** Dans le filtre, le statut est formulé en règlement : une facture émise n'est pas encore soldée. */
const FILTRE_LABEL: Record<StatutFacture, string> = {
  EMISE: "Non soldées",
  PAYEE: "Soldées",
  ANNULEE: "Annulées",
};

const STATUT_STYLE: Record<StatutFacture, string> = {
  EMISE: "bg-warning/15 text-warning border-warning/30",
  PAYEE: "bg-success/15 text-success border-success/30",
  ANNULEE: "bg-muted text-muted-foreground line-through",
};

const STATUTS = Object.keys(STATUT_LABEL) as StatutFacture[];

const origine = (facture: Facture) =>
  facture.origine === "DEVIS" ? `Devis ${facture.contrat?.numero ?? ""}`.trim() : "Intervention";

export function FacturesPage() {
  const { factures, error, isLoading } = useFactures();
  const { paye, reste } = totauxFactures(factures);
  const [search, setSearch] = useState("");
  const [statut, setStatut] = useState<StatutFacture | "TOUS">("TOUS");
  const [parClient, setParClient] = useState(false);
  // Le détail suit l'adresse : les devis et les interventions y mènent avec ?open=<id>.
  const [searchParams, setSearchParams] = useSearchParams();
  const ouverte = factures.find((f) => f.id === searchParams.get("open"));

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("fr-FR");
    return factures.filter(
      (f) =>
        (statut === "TOUS" || f.statut === statut) &&
        (!q ||
          [f.numero, f.client.name, f.client.companyName, f.objet, f.contrat?.numero].some((v) =>
            v?.toLocaleLowerCase("fr-FR").includes(q),
          )),
    );
  }, [factures, search, statut]);

  // Sans regroupement, un seul groupe sans en-tête : le tableau garde le même rendu.
  const groupes = parClient
    ? regrouperParClient(filtered, (f) => f.client)
    : [{ clientId: "", client: undefined, documents: filtered }];

  const messageVide = error
    ? getApiErrorMessage(error, "Le chargement des factures a échoué.")
    : isLoading
      ? "Chargement…"
      : factures.length === 0
        ? "Aucune facture. Créez-en une depuis un devis ou une intervention terminée."
        : "Aucune facture ne correspond aux filtres.";

  return (
    <div className="p-6 lg:p-8">
      <PageHeader
        title="Factures"
        subtitle={`${factures.length} facture(s) · à encaisser : ${formatFCFA(reste)} · encaissé : ${formatFCFA(paye)}`}
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Numéro, client, objet…"
            className="pl-9"
          />
        </div>
        <Select value={statut} onValueChange={(v) => setStatut(v as StatutFacture | "TOUS")}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="TOUS">Tous les statuts</SelectItem>
            {STATUTS.map((s) => (
              <SelectItem key={s} value={s}>
                {FILTRE_LABEL[s]}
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
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>N°</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Origine</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Échéance</TableHead>
              <TableHead className="text-right">Montant TTC</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead className="text-right">Exporter</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">
                  {messageVide}
                </TableCell>
              </TableRow>
            )}
            {groupes.map(({ clientId, client, documents }) => {
              const duClient = factures.filter((f) => f.clientId === clientId);
              return (
                <Fragment key={clientId}>
                  {parClient && (
                    <LigneGroupeClient
                      client={client}
                      colSpan={8}
                      resume={`${documents.length} facture(s) affichée(s) sur ${duClient.length} · reste à payer : ${formatFCFA(totauxFactures(duClient).reste)}`}
                      onRecapitulatif={
                        facturesARecapituler(duClient).length > 0
                          ? (avecCachet) => exportRecapFactures(client, duClient, avecCachet)
                          : undefined
                      }
                    />
                  )}
                  {documents.map((f) => (
                    <TableRow
                      key={f.id}
                      className="cursor-pointer"
                      onClick={() => setSearchParams({ open: f.id })}
                    >
                      <TableCell className="whitespace-nowrap font-mono text-xs">
                        {f.numero}
                      </TableCell>
                      <TableCell className="font-medium">{f.client.name}</TableCell>
                      <TableCell className="text-xs">{origine(f)}</TableCell>
                      <TableCell className="text-xs">{formatDate(f.dateEmission)}</TableCell>
                      <TableCell className="text-xs">
                        {formatDate(prochaineEcheance(f))}
                        {estEchue(f) && <div className="font-medium text-destructive">Échue</div>}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {formatFCFA(f.montant)}
                        {f.statut === "EMISE" && dejaVerse(f) > 0 && (
                          <div className="text-muted-foreground">
                            Reste : {formatFCFA(resteAPayer(f))}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={STATUT_STYLE[f.statut]}>
                          {STATUT_LABEL[f.statut]}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className="text-right"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <BoutonPdf
                          size="sm"
                          variant="outline"
                          libelle="PDF"
                          onExporter={(avecCachet) => exportFacturePDF(f, avecCachet)}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={!!ouverte} onOpenChange={(o) => !o && setSearchParams({})}>
        {ouverte && <FactureDetail facture={ouverte} />}
      </Dialog>
    </div>
  );
}

function FactureDetail({ facture }: { facture: Facture }) {
  const { pathname } = useLocation();
  // L'API réserve le suivi des paiements à l'administration et au secrétariat.
  const peutGerer = getAppSection(pathname) !== "commercial";
  const { changerStatutFacture } = useFactureActions();
  const soldeeParVersements =
    (facture.versements ?? []).reduce((t, v) => t + v.montant, 0) >= facture.montant;
  const [enCours, setEnCours] = useState(false);
  const [confirmerAnnulation, setConfirmerAnnulation] = useState(false);

  const changer = async (statut: StatutFacture) => {
    setEnCours(true);
    try {
      await changerStatutFacture(facture.id, statut);
      toast.success(`Facture ${facture.numero} : ${STATUT_LABEL[statut].toLowerCase()}`);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Le changement de statut a échoué."));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          Facture {facture.numero}
          <Badge variant="outline" className={STATUT_STYLE[facture.statut]}>
            {STATUT_LABEL[facture.statut]}
          </Badge>
        </DialogTitle>
        <DialogDescription>
          {facture.client.name} · {origine(facture)} · émise le {formatDate(facture.dateEmission)}
          {facture.dateEcheance && ` · échéance le ${formatDate(facture.dateEcheance)}`}
          {facture.datePaiement && ` · payée le ${formatDate(facture.datePaiement)}`}
        </DialogDescription>
      </DialogHeader>

      <Versements facture={facture} peutGerer={peutGerer} />

      {/* Avec plusieurs échéances, la dernière fixe déjà celle de la facture. */}
      {peutGerer && facture.statut === "EMISE" && !facture.echeances?.length && (
        // La clé recharge le champ quand l'échéance enregistrée change.
        <EcheanceForm key={facture.dateEcheance} facture={facture} />
      )}

      {facture.objet && <p className="text-sm">Objet : {facture.objet}</p>}

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Désignation</TableHead>
              <TableHead className="text-center">Qté</TableHead>
              <TableHead className="text-right">P.U.</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {facture.lignes.map((l) => (
              <TableRow key={l.id}>
                <TableCell>{l.designation}</TableCell>
                <TableCell className="text-center">{l.quantite}</TableCell>
                <TableCell className="whitespace-nowrap text-right font-mono text-xs">
                  {formatFCFA(l.prixUnitaire)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right font-mono text-xs">
                  {formatFCFA(l.quantite * l.prixUnitaire)}
                </TableCell>
              </TableRow>
            ))}
            <TableRow className="font-medium">
              <TableCell colSpan={3} className="text-right">
                Total TTC
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-mono text-primary">
                {formatFCFA(facture.montant)}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>

      {[facture.conditionsPaiement, facture.notes].filter(Boolean).map((texte, index) => (
        <p key={index} className="whitespace-pre-line text-xs text-muted-foreground">
          {texte}
        </p>
      ))}

      <DialogFooter>
        {peutGerer && facture.statut === "EMISE" && (
          <>
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={enCours || !!facture.versements?.length}
              title={
                facture.versements?.length
                  ? "Supprimez d'abord les versements de la facture"
                  : undefined
              }
              onClick={() => setConfirmerAnnulation(true)}
            >
              <Ban className="mr-1 h-4 w-4" /> Annuler la facture
            </Button>
            <Button variant="secondary" disabled={enCours} onClick={() => void changer("PAYEE")}>
              <CheckCircle2 className="mr-1 h-4 w-4" /> Marquer payée
            </Button>
          </>
        )}
        {/* Soldée par ses versements, la facture se rouvre en supprimant l'un d'eux. */}
        {peutGerer && facture.statut === "PAYEE" && !soldeeParVersements && (
          <Button variant="ghost" disabled={enCours} onClick={() => void changer("EMISE")}>
            <Undo2 className="mr-1 h-4 w-4" /> Marquer non payée
          </Button>
        )}
        <BoutonPdf
          libelle="Exporter en PDF"
          onExporter={(avecCachet) => exportFacturePDF(facture, avecCachet)}
        />
      </DialogFooter>

      <AlertDialog open={confirmerAnnulation} onOpenChange={setConfirmerAnnulation}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Annuler la facture {facture.numero} ?</AlertDialogTitle>
            <AlertDialogDescription>
              L'annulation est définitive. La facture reste visible et une nouvelle pourra être
              créée.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Retour</AlertDialogCancel>
            <AlertDialogAction onClick={() => void changer("ANNULEE")}>
              Annuler la facture
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DialogContent>
  );
}

/** Seule l'échéance d'une facture émise reste modifiable ; vide, elle est retirée. */
function EcheanceForm({ facture }: { facture: Facture }) {
  const { changerEcheanceFacture } = useFactureActions();
  const actuelle = facture.dateEcheance?.slice(0, 10) ?? "";
  const [date, setDate] = useState(actuelle);
  const [enCours, setEnCours] = useState(false);

  const enregistrer = async () => {
    setEnCours(true);
    try {
      await changerEcheanceFacture(facture.id, date || null);
      toast.success(date ? `Échéance fixée au ${formatDate(date)}` : "Échéance retirée");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "La modification de l'échéance a échoué."));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void enregistrer();
      }}
    >
      <div>
        <Label htmlFor="facture-detail-echeance">Échéance</Label>
        <Input
          id="facture-detail-echeance"
          type="date"
          className="w-44"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
      </div>
      <Button type="submit" variant="outline" disabled={enCours || date === actuelle}>
        {enCours ? "Enregistrement..." : "Enregistrer"}
      </Button>
    </form>
  );
}
