import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  Coins,
  Eye,
  History,
  List,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { type Intervention } from "@/types";
import { useContrats } from "@/features/contrats/api/use-contrats";
import { useClients } from "@/features/clients/api/use-client";
import { entrepriseClient, libelleAvecEntreprise } from "@/features/clients/nom";
import { useUsers } from "@/features/equipe/api/use-equipe";
import {
  RoleSTS,
  StatutContrat,
  StatutIntervention,
  TypeIntervention,
} from "@/features/interface/enum";
import {
  useIntervention,
  useInterventionActions,
  useInterventions,
} from "@/features/interventions/api/use-interventions";
import { FactureButton } from "@/features/factures/components/FactureButton";
import { FactureInterventionDialog } from "@/features/factures/components/FactureDialog";
import { FieldError } from "@/components/PhoneField";
import { getAppSection } from "@/config/navigation";
import { ComptaInterventions } from "@/features/interventions/components/ComptaInterventions";
import {
  EtapesIntervention,
  HistoriqueInterventions,
} from "@/features/interventions/components/HistoriqueInterventions";
import { TechnicienInterventions } from "@/features/interventions/components/TechnicienInterventions";
import { STATUT_LABEL, STATUT_STYLE, TYPE_LABEL } from "@/features/interventions/labels";
import { getApiErrorMessage } from "@/lib/api/client";
import { formatDate, formatDateTime, formatFCFA } from "@/lib/formatters";
import { numeroProforma } from "@/features/contrats/proforma-pdf";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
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
import { toast } from "sonner";

const TYPES: TypeIntervention[] = [
  TypeIntervention.CONTROLE_PERIODIQUE,
  TypeIntervention.INSTALLATION,
  TypeIntervention.MAINTENANCE_PREVENTIVE,
  TypeIntervention.DEPANNAGE,
];
const STATUTS: StatutIntervention[] = [
  StatutIntervention.PLANIFIEE,
  StatutIntervention.EN_COURS,
  StatutIntervention.TERMINEE,
  StatutIntervention.ANNULEE,
];

const interventionFormSchema = z.object({
  type: z.custom<TypeIntervention>(
    (value) => TYPES.includes(value as TypeIntervention),
    "Type d'intervention invalide",
  ),
  dateHeurePrevue: z
    .string()
    .min(1, "La date et l'heure sont obligatoires")
    .refine((value) => !Number.isNaN(new Date(value).getTime()), "Date invalide"),

  description: z.string().trim().max(1000, "La description est trop longue"),

  clientId: z.string().min(1, "Choisissez un client"),

  contratId: z.string().optional(),

  technicienId: z.string().min(1, "Veuillez sélectionner un technicien"),

  // statut: z.custom<StatutIntervention>(
  //   (value) => STATUTS.includes(value as StatutIntervention),
  //   "Statut d'intervention invalide",
  // ),
});

// const interventionFormSchema = z.object({
//   clientNom: z.string().trim().min(1, "Le nom du client est obligatoire").max(120),
//   contratId: z.string().optional(),
//   type: z.custom<InterventionType>(
//     (value) => TYPES.includes(value as InterventionType),
//     "Type d'intervention invalide",
//   ),
//   technicien: z.string().min(1, "Veuillez sélectionner un technicien"),
//   dateHeure: z
//     .string()
//     .min(1, "La date et l'heure sont obligatoires")
//     .refine((value) => !Number.isNaN(new Date(value).getTime()), "Date invalide"),
//   description: z.string().trim().max(1000, "La description est trop longue"),
// });
type InterventionFormValues = z.infer<typeof interventionFormSchema>;

export function InterventionsPage() {
  const { pathname } = useLocation();
  if (getAppSection(pathname) === "technicien") return <TechnicienInterventions />;
  // Section admin = ADMIN et SUPERADMIN : compta et suppression leur sont réservées.
  return <InterventionsBoard isAdmin={getAppSection(pathname) === "admin"} />;
}

type Periode = "toutes" | "aujourdhui" | "semaine" | "avenir" | "passees";

const PERIODES: { value: Periode; label: string }[] = [
  { value: "toutes", label: "Toutes les dates" },
  { value: "aujourdhui", label: "Aujourd'hui" },
  { value: "semaine", label: "Cette semaine" },
  { value: "avenir", label: "À venir" },
  { value: "passees", label: "Passées" },
];

const TOUS = "tous";

function dansPeriode(iso: string, periode: Periode) {
  if (periode === "toutes") return true;
  const date = new Date(iso);
  const now = new Date();
  const debutJour = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (periode === "aujourdhui") return date.toDateString() === now.toDateString();
  if (periode === "avenir") return date >= now;
  if (periode === "passees") return date < now;
  // Semaine du lundi au dimanche
  const lundi = new Date(debutJour);
  lundi.setDate(debutJour.getDate() - ((debutJour.getDay() + 6) % 7));
  const lundiSuivant = new Date(lundi);
  lundiSuivant.setDate(lundi.getDate() + 7);
  return date >= lundi && date < lundiSuivant;
}

function InterventionsBoard({ isAdmin }: { isAdmin: boolean }) {
  const showCompta = isAdmin;
  const { interventions } = useInterventions();
  const { updateIntervention, deleteIntervention } = useInterventionActions();
  const [openNew, setOpenNew] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [aSupprimer, setASupprimer] = useState<Intervention | null>(null);
  const [aAnnuler, setAAnnuler] = useState<Intervention | null>(null);
  const [aFacturer, setAFacturer] = useState<Intervention | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statut, setStatut] = useState<StatutIntervention | typeof TOUS>(TOUS);
  const [type, setType] = useState<TypeIntervention | typeof TOUS>(TOUS);
  const [technicien, setTechnicien] = useState<string>(TOUS);
  const [periode, setPeriode] = useState<Periode>("toutes");
  const filtresActifs =
    search.trim() !== "" ||
    statut !== TOUS ||
    type !== TOUS ||
    technicien !== TOUS ||
    periode !== "toutes";

  const resetFiltres = () => {
    setSearch("");
    setStatut(TOUS);
    setType(TOUS);
    setTechnicien(TOUS);
    setPeriode("toutes");
  };

  const techniciensListe = useMemo(
    () =>
      [...new Set(interventions.map((i) => i.technicien).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "fr"),
      ),
    [interventions],
  );

  const comptes = useMemo(() => {
    const c: Record<string, number> = {};
    for (const i of interventions) c[i.statut] = (c[i.statut] ?? 0) + 1;
    return c;
  }, [interventions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("fr-FR");
    return (
      [...interventions]
        .filter((i) => statut === TOUS || i.statut === statut)
        .filter((i) => type === TOUS || i.type === type)
        .filter((i) => technicien === TOUS || i.technicien === technicien)
        .filter((i) => dansPeriode(i.dateHeure, periode))
        .filter(
          (i) =>
            !q ||
            [
              i.clientNom,
              i.clientEntreprise,
              i.technicien,
              i.description,
              TYPE_LABEL[i.type],
              STATUT_LABEL[i.statut],
            ]
              .filter(Boolean)
              .some((v) => v!.toLocaleLowerCase("fr-FR").includes(q)),
        )
        // Les dernières interventions enregistrées en haut de la liste.
        .sort(
          (a, b) =>
            +new Date(b.createdAt ?? b.dateHeure) - +new Date(a.createdAt ?? a.dateHeure) ||
            +new Date(b.dateHeure) - +new Date(a.dateHeure),
        )
    );
  }, [interventions, periode, search, statut, technicien, type]);

  const changerStatut = async (i: Intervention, nouveau: StatutIntervention) => {
    setEnCours(i.id);
    try {
      await updateIntervention(i.id, { statut: nouveau });
      toast.success(`${i.clientNom} : ${STATUT_LABEL[nouveau].toLowerCase()}`);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Le changement de statut a échoué."));
    } finally {
      setEnCours(null);
    }
  };

  const supprimer = async (i: Intervention) => {
    setEnCours(i.id);
    try {
      await deleteIntervention(i.id);
      toast.success("Intervention supprimée");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "La suppression a échoué."));
    } finally {
      setEnCours(null);
      setASupprimer(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Interventions"
        subtitle="Planning et suivi des installations, maintenances et dépannages"
        actions={
          <Dialog open={openNew} onOpenChange={setOpenNew}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-1.5" /> Nouvelle intervention
              </Button>
            </DialogTrigger>
            <NewInterventionDialog onClose={() => setOpenNew(false)} />
          </Dialog>
        }
      />

      <Tabs defaultValue="liste">
        <TabsList>
          <TabsTrigger value="liste">
            <List className="h-4 w-4 mr-1.5" /> Liste
          </TabsTrigger>
          <TabsTrigger value="cal">
            <CalendarDays className="h-4 w-4 mr-1.5" /> Calendrier
          </TabsTrigger>
          {isAdmin && (
            <TabsTrigger value="historique">
              <History className="h-4 w-4 mr-1.5" /> Historique
            </TabsTrigger>
          )}
          {showCompta && (
            <TabsTrigger value="compta">
              <Coins className="h-4 w-4 mr-1.5" /> Compta
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="liste" className="space-y-3">
          {/* Statuts rapides */}
          <div className="flex flex-wrap gap-2">
            {[TOUS, ...STATUTS].map((s) => {
              const actif = statut === s;
              const nombre = s === TOUS ? interventions.length : (comptes[s] ?? 0);
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatut(s as StatutIntervention | typeof TOUS)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    actif
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {s === TOUS ? "Toutes" : STATUT_LABEL[s as StatutIntervention]} · {nombre}
                </button>
              );
            })}
          </div>

          {/* Recherche et filtres */}
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative w-full lg:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Client, technicien, description…"
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={periode} onValueChange={(v) => setPeriode(v as Periode)}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PERIODES.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={type}
                onValueChange={(v) => setType(v as TypeIntervention | typeof TOUS)}
              >
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TOUS}>Tous les types</SelectItem>
                  {TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {TYPE_LABEL[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={technicien} onValueChange={setTechnicien}>
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TOUS}>Tous les techniciens</SelectItem>
                  {techniciensListe.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {filtresActifs && (
                <Button type="button" variant="ghost" onClick={resetFiltres}>
                  <X className="mr-1.5 h-4 w-4" /> Réinitialiser
                </Button>
              )}
            </div>
            <Badge variant="outline" className="w-fit lg:ml-auto">
              {filtered.length} / {interventions.length} intervention
              {interventions.length > 1 ? "s" : ""}
            </Badge>
          </div>

          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date & heure</TableHead>
                  <TableHead>Technicien</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="py-8 text-center text-sm text-muted-foreground"
                    >
                      {filtresActifs
                        ? "Aucune intervention ne correspond aux filtres."
                        : "Aucune intervention pour le moment."}
                    </TableCell>
                  </TableRow>
                )}
                {filtered.map((i) => {
                  const occupe = enCours === i.id;
                  return (
                    <TableRow
                      key={i.id}
                      onClick={() => setDetailId(i.id)}
                      className="cursor-pointer"
                    >
                      <TableCell className="text-xs whitespace-nowrap">
                        {formatDateTime(i.dateHeure)}
                      </TableCell>
                      <TableCell className="text-xs">{i.technicien}</TableCell>
                      <TableCell>
                        <div className="font-medium">{i.clientNom || "-"}</div>
                        {i.clientEntreprise && (
                          <div className="text-xs text-muted-foreground">{i.clientEntreprise}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">{TYPE_LABEL[i.type] ?? i.type}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={STATUT_STYLE[i.statut]}>
                          {STATUT_LABEL[i.statut] ?? i.statut}
                        </Badge>
                      </TableCell>
                      <TableCell onClick={(event) => event.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          {i.statut === StatutIntervention.PLANIFIEE && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 px-2"
                                disabled={occupe}
                                onClick={() => void changerStatut(i, StatutIntervention.EN_COURS)}
                                title="Passer en cours"
                              >
                                <Play className="h-3.5 w-3.5 lg:mr-1" />
                                <span className="hidden lg:inline">Démarrer</span>
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 px-2 text-muted-foreground"
                                disabled={occupe}
                                onClick={() => setAAnnuler(i)}
                                title="Annuler l'intervention"
                              >
                                <Ban className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                          {i.statut === StatutIntervention.EN_COURS && (
                            <Button
                              size="sm"
                              className="h-8 px-2"
                              disabled={occupe}
                              onClick={() => setDetailId(i.id)}
                              title="Saisir le rapport et clôturer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 lg:mr-1" />
                              <span className="hidden lg:inline">Terminer</span>
                            </Button>
                          )}
                          {i.statut === StatutIntervention.TERMINEE && (
                            <FactureButton
                              size="sm"
                              className="h-8 px-2"
                              factures={i.factures}
                              onFacturer={() => setAFacturer(i)}
                            />
                          )}
                          {(i.statut === StatutIntervention.TERMINEE ||
                            i.statut === StatutIntervention.ANNULEE) && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 px-2"
                              onClick={() => setDetailId(i.id)}
                              title="Voir le détail et le rapport"
                            >
                              <Eye className="h-3.5 w-3.5 lg:mr-1" />
                              <span className="hidden lg:inline">Voir</span>
                            </Button>
                          )}
                          {isAdmin && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 px-2 text-destructive hover:text-destructive"
                              disabled={occupe}
                              onClick={() => setASupprimer(i)}
                              title="Supprimer"
                              aria-label="Supprimer l'intervention"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="cal">
          <InterventionsCalendar onOpen={setDetailId} />
        </TabsContent>

        {isAdmin && (
          <TabsContent value="historique">
            <HistoriqueInterventions onOpen={setDetailId} />
          </TabsContent>
        )}

        {showCompta && (
          <TabsContent value="compta">
            <ComptaInterventions />
          </TabsContent>
        )}
      </Tabs>

      <Dialog open={!!detailId} onOpenChange={(o) => !o && setDetailId(null)}>
        {detailId && (
          <InterventionDetail
            id={detailId}
            isAdmin={isAdmin}
            onClose={() => setDetailId(null)}
            onFacturer={(intervention) => {
              setDetailId(null);
              setAFacturer(intervention);
            }}
          />
        )}
      </Dialog>

      <Dialog open={!!aFacturer} onOpenChange={(o) => !o && setAFacturer(null)}>
        {aFacturer && (
          <FactureInterventionDialog
            key={aFacturer.id}
            interventionId={aFacturer.id}
            clientNom={aFacturer.clientNom}
            onClose={() => setAFacturer(null)}
          />
        )}
      </Dialog>

      <AlertDialog open={!!aAnnuler} onOpenChange={(o) => !o && setAAnnuler(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Annuler cette intervention ?</AlertDialogTitle>
            <AlertDialogDescription>
              {aAnnuler &&
                `${aAnnuler.clientNom} · ${TYPE_LABEL[aAnnuler.type]} · ${formatDateTime(aAnnuler.dateHeure)}. `}
              Elle restera visible avec le statut « Annulée ».
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Retour</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (aAnnuler) void changerStatut(aAnnuler, StatutIntervention.ANNULEE);
                setAAnnuler(null);
              }}
            >
              Annuler l'intervention
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!aSupprimer} onOpenChange={(o) => !o && setASupprimer(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer définitivement ?</AlertDialogTitle>
            <AlertDialogDescription>
              {aSupprimer &&
                `${aSupprimer.clientNom} · ${TYPE_LABEL[aSupprimer.type]} · ${formatDateTime(aSupprimer.dateHeure)}. `}
              Cette action est irréversible. Pour garder une trace, préférez « Annuler ».
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Retour</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => aSupprimer && void supprimer(aSupprimer)}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

type VueCalendrier = "semaine" | "mois";

const heure = (iso: string) =>
  new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** Lundi (0 h) de la semaine qui contient `date`. */
function lundiDe(date: Date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

function InterventionsCalendar({ onOpen }: { onOpen: (id: string) => void }) {
  const { interventions } = useInterventions();
  const [vue, setVue] = useState<VueCalendrier>("semaine");
  const [offset, setOffset] = useState(0);

  // Interventions groupées par jour (clé : toDateString), triées par heure.
  const parJour = useMemo(() => {
    const map = new Map<string, Intervention[]>();
    for (const i of interventions) {
      const cle = new Date(i.dateHeure).toDateString();
      map.set(cle, [...(map.get(cle) ?? []), i]);
    }
    for (const liste of map.values()) {
      liste.sort((a, b) => +new Date(a.dateHeure) - +new Date(b.dateHeure));
    }
    return map;
  }, [interventions]);

  const { jours, titre, moisCourant } = useMemo(() => {
    const now = new Date();
    if (vue === "semaine") {
      const debut = lundiDe(now);
      debut.setDate(debut.getDate() + offset * 7);
      const liste = Array.from({ length: 7 }, (_, k) => {
        const d = new Date(debut);
        d.setDate(debut.getDate() + k);
        return d;
      });
      return {
        jours: liste,
        titre: `Semaine du ${formatDate(liste[0].toISOString())} au ${formatDate(liste[6].toISOString())}`,
        moisCourant: null as number | null,
      };
    }
    const premier = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const dernier = new Date(premier.getFullYear(), premier.getMonth() + 1, 0);
    const debut = lundiDe(premier);
    const fin = lundiDe(dernier);
    fin.setDate(fin.getDate() + 6);
    const liste: Date[] = [];
    for (const d = new Date(debut); d <= fin; d.setDate(d.getDate() + 1)) liste.push(new Date(d));
    const nomMois = premier.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    return {
      jours: liste,
      titre: nomMois.charAt(0).toUpperCase() + nomMois.slice(1),
      moisCourant: premier.getMonth(),
    };
  }, [offset, vue]);

  const changerVue = (v: VueCalendrier) => {
    setVue(v);
    setOffset(0);
  };
  const aujourdhui = new Date().toDateString();
  const totalPeriode = jours.reduce(
    (n, d) =>
      n +
      (moisCourant === null || d.getMonth() === moisCourant
        ? (parJour.get(d.toDateString())?.length ?? 0)
        : 0),
    0,
  );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-md border p-0.5">
            {(["semaine", "mois"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => changerVue(v)}
                className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                  vue === v
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {v === "semaine" ? "Semaine" : "Mois"}
              </button>
            ))}
          </div>
          <div className="text-sm">
            <span className="font-medium">{titre}</span>
            <span className="text-muted-foreground">
              {" "}
              · {totalPeriode} intervention{totalPeriode > 1 ? "s" : ""}
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setOffset(offset - 1)}>
            ← {vue === "semaine" ? "Précédente" : "Précédent"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setOffset(0)}>
            {vue === "semaine" ? "Cette semaine" : "Ce mois-ci"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setOffset(offset + 1)}>
            {vue === "semaine" ? "Suivante" : "Suivant"} →
          </Button>
        </div>
      </div>

      {vue === "semaine" ? (
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className="grid min-w-[840px] grid-cols-7 gap-2">
            {jours.map((d) => {
              const items = parJour.get(d.toDateString()) ?? [];
              const estAujourdhui = d.toDateString() === aujourdhui;
              return (
                <Card
                  key={d.toISOString()}
                  className={`min-h-[220px] ${estAujourdhui ? "border-primary" : ""}`}
                >
                  <CardContent className="p-2.5">
                    <div className="text-[11px] uppercase text-muted-foreground">
                      {d.toLocaleDateString("fr-FR", { weekday: "short" })}
                    </div>
                    <div
                      className={`mb-2 text-lg font-semibold ${estAujourdhui ? "text-primary" : ""}`}
                    >
                      {d.getDate()}
                    </div>
                    <div className="space-y-1.5">
                      {items.map((i) => (
                        <button
                          key={i.id}
                          onClick={() => onOpen(i.id)}
                          className="w-full rounded bg-muted/60 px-2 py-1.5 text-left text-[11px] hover:bg-muted"
                        >
                          <div className="truncate font-medium">{i.clientNom}</div>
                          <div className="text-muted-foreground">
                            {heure(i.dateHeure)} · {TYPE_LABEL[i.type] ?? i.type}
                          </div>
                          <Badge
                            variant="outline"
                            className={`${STATUT_STYLE[i.statut]} mt-1 text-[9px]`}
                          >
                            {STATUT_LABEL[i.statut] ?? i.statut}
                          </Badge>
                        </button>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className="min-w-[720px]">
            <div className="grid grid-cols-7 gap-1.5 pb-1.5">
              {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((j) => (
                <div
                  key={j}
                  className="px-1 text-[11px] font-medium uppercase text-muted-foreground"
                >
                  {j}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {jours.map((d) => {
                const items = parJour.get(d.toDateString()) ?? [];
                const horsMois = d.getMonth() !== moisCourant;
                const estAujourdhui = d.toDateString() === aujourdhui;
                const visibles = items.slice(0, 3);
                return (
                  <div
                    key={d.toISOString()}
                    className={`min-h-[104px] rounded-md border p-1.5 ${
                      horsMois ? "bg-muted/30 opacity-60" : "bg-card"
                    } ${estAujourdhui ? "border-primary" : "border-border"}`}
                  >
                    <div
                      className={`mb-1 text-xs font-semibold ${
                        estAujourdhui
                          ? "inline-grid h-5 w-5 place-items-center rounded-full bg-primary text-primary-foreground"
                          : ""
                      }`}
                    >
                      {d.getDate()}
                    </div>
                    <div className="space-y-1">
                      {visibles.map((i) => (
                        <button
                          key={i.id}
                          onClick={() => onOpen(i.id)}
                          title={`${i.clientNom} · ${TYPE_LABEL[i.type] ?? i.type} · ${STATUT_LABEL[i.statut] ?? i.statut}`}
                          className={`block w-full truncate rounded border px-1.5 py-0.5 text-left text-[10px] ${STATUT_STYLE[i.statut]}`}
                        >
                          {heure(i.dateHeure)} {i.clientNom}
                        </button>
                      ))}
                      {items.length > 3 && (
                        <button
                          type="button"
                          onClick={() => {
                            setVue("semaine");
                            const diff = Math.round(
                              (+lundiDe(d) - +lundiDe(new Date())) / (7 * 24 * 3600 * 1000),
                            );
                            setOffset(diff);
                          }}
                          className="w-full text-left text-[10px] font-medium text-primary hover:underline"
                        >
                          +{items.length - 3} autre{items.length - 3 > 1 ? "s" : ""}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InterventionDetail({
  id,
  isAdmin,
  onClose,
  onFacturer,
}: {
  id: string;
  isAdmin: boolean;
  onClose: () => void;
  onFacturer: (intervention: Intervention) => void;
}) {
  const { intervention: i } = useIntervention(id);
  const { updateIntervention: update } = useInterventionActions();
  const { users } = useUsers();
  const [rapport, setRapport] = useState("");
  const [materielRemplace, setMaterielRemplace] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const techniciens = useMemo(
    () => users.filter((user) => user.role === RoleSTS.TECHNICIEN && user.isActive),
    [users],
  );

  useEffect(() => {
    setRapport(i?.rapport ?? "");
    setMaterielRemplace(i?.materielRemplace ?? false);
  }, [id, i?.materielRemplace, i?.rapport]);

  if (!i) return null;

  const updateStatus = async (statut: StatutIntervention) => {
    const normalizedReport = rapport.trim();

    if (statut === StatutIntervention.TERMINEE && !normalizedReport) {
      toast.error("Renseignez le rapport avant de clôturer l'intervention.");
      return false;
    }

    setIsSaving(true);
    try {
      await update(id, {
        statut,
        ...(statut === StatutIntervention.TERMINEE
          ? { rapport: normalizedReport, materielRemplace }
          : {}),
      });
      toast.success("Statut mis à jour");
      return true;
    } catch (error) {
      toast.error(getApiErrorMessage(error, "La mise à jour du statut a échoué."));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const saveReport = async () => {
    setIsSaving(true);
    try {
      await update(id, { rapport: rapport.trim(), materielRemplace });
      toast.success("Modifications enregistrées");
      return true;
    } catch (error) {
      toast.error(getApiErrorMessage(error, "L'enregistrement du rapport a échoué."));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          {i.clientNom}
          <Badge variant="outline" className={STATUT_STYLE[i.statut]}>
            {STATUT_LABEL[i.statut] ?? i.statut}
          </Badge>
        </DialogTitle>
        <DialogDescription>
          {TYPE_LABEL[i.type] ?? i.type} — {formatDateTime(i.dateHeure)}
        </DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Statut</Label>
          <Select
            value={i.statut}
            onValueChange={(statut: StatutIntervention) => void updateStatus(statut)}
            disabled={isSaving}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUTS.map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUT_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Technicien</Label>
          <Select
            value={i.technicienId ?? ""}
            onValueChange={(technicienId) =>
              void update(id, { technicienId }).then(
                () => toast.success("Technicien modifié"),
                (error) =>
                  toast.error(getApiErrorMessage(error, "Le changement de technicien a échoué.")),
              )
            }
          >
            <SelectTrigger>
              <SelectValue placeholder={i.technicien} />
            </SelectTrigger>
            <SelectContent>
              {techniciens.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name ?? t.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="col-span-2">
          <Label>Date & heure</Label>
          <Input
            type="datetime-local"
            value={i.dateHeure.slice(0, 16)}
            onChange={(e) =>
              update(id, { dateHeurePrevue: new Date(e.target.value).toISOString() })
            }
          />
        </div>
        <div className="col-span-2">
          <Label>Description du travail</Label>
          <Textarea
            rows={2}
            value={i.description}
            onChange={(e) => update(id, { description: e.target.value })}
          />
        </div>
      </div>

      <div className="mt-2 space-y-2 border-t border-border pt-3">
        <Label className="text-sm">Rapport de fin d'intervention</Label>
        <Textarea
          rows={4}
          placeholder="Résumé du travail effectué, tests réalisés, observations..."
          value={rapport}
          onChange={(event) => setRapport(event.target.value)}
        />
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={materielRemplace}
            onCheckedChange={(value) => setMaterielRemplace(value === true)}
          />
          Matériel remplacé
        </label>
      </div>

      {isAdmin && <EtapesIntervention interventionId={id} />}

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Fermer
        </Button>
        <Button
          variant="secondary"
          disabled={isSaving}
          onClick={async () => {
            if (await saveReport()) {
              onClose();
            }
          }}
        >
          {isSaving ? "Enregistrement..." : "Enregistrer"}
        </Button>
        {i.statut !== "TERMINEE" && (
          <Button
            disabled={isSaving}
            onClick={async () => {
              if (await updateStatus(StatutIntervention.TERMINEE)) {
                onClose();
              }
            }}
          >
            Marquer terminée
          </Button>
        )}
        {i.statut === "TERMINEE" && (
          <FactureButton
            libelle="Facturer l'intervention"
            factures={i.factures}
            onFacturer={() => onFacturer(i)}
          />
        )}
      </DialogFooter>
    </DialogContent>
  );
}

function NewInterventionDialog({ onClose }: { onClose: () => void }) {
  const { addIntervention: add } = useInterventionActions();
  const { contrats } = useContrats();
  const { clients } = useClients();
  const { users } = useUsers();
  const clientsById = useMemo(
    () => new Map(clients.map((client) => [client.id, client])),
    [clients],
  );
  const clientsTries = useMemo(
    () => [...clients].sort((a, b) => a.name.localeCompare(b.name, "fr")),
    [clients],
  );
  const libelleClient = (contrat: (typeof contrats)[number]) => {
    const client = clientsById.get(contrat.clientId) ?? contrat.client;
    if (!client) return "Client non renseigné";
    return libelleAvecEntreprise(client);
  };
  const techniciens = useMemo(
    () => users.filter((user) => user.role === RoleSTS.TECHNICIEN && user.isActive),
    [users],
  );
  const {
    clearErrors,
    control,
    getValues,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<InterventionFormValues>({
    resolver: zodResolver(interventionFormSchema),
    defaultValues: {
      contratId: undefined,
      clientId: "",
      type: TypeIntervention.INSTALLATION,
      technicienId: techniciens[0]?.id ?? "",
      dateHeurePrevue: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16),
      description: "",
    },
  });

  useEffect(() => {
    const firstTechnicienId = techniciens[0]?.id;

    if (firstTechnicienId && !getValues("technicienId")) {
      setValue("technicienId", firstTechnicienId, { shouldValidate: true });
    }
  }, [getValues, setValue, techniciens]);

  const clientIdChoisi = useWatch({ control, name: "clientId" });
  const clientChoisi = clientIdChoisi ? clientsById.get(clientIdChoisi) : undefined;
  const contratsProposes = useMemo(
    () =>
      contrats
        .filter((c) => !clientIdChoisi || c.clientId === clientIdChoisi)
        .filter((c) => c.statut !== StatutContrat.RESILIE)
        .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)),
    [clientIdChoisi, contrats],
  );

  const submit = async (values: InterventionFormValues) => {
    clearErrors("root.server");
    try {
      await add({
        type: values.type,
        dateHeurePrevue: new Date(values.dateHeurePrevue).toISOString(),
        description: values.description,
        clientId: values.clientId,
        contratId: values.contratId || undefined,
        technicienId: values.technicienId,
        statut: StatutIntervention.PLANIFIEE,
      });
      toast.success("Intervention planifiée");
      onClose();
    } catch (error) {
      const message = getApiErrorMessage(error, "La création de l'intervention a échoué.");

      setError("root.server", {
        type: "server",
        message,
      });

      toast.error(message);
    }
  };

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Nouvelle intervention</DialogTitle>
      </DialogHeader>
      <form onSubmit={handleSubmit(submit)} className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Label>Client *</Label>
          <Controller
            name="clientId"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value || undefined}
                onValueChange={(value) => {
                  field.onChange(value);
                  // Le devis choisi doit appartenir au client choisi.
                  const contrat = contrats.find((item) => item.id === getValues("contratId"));
                  if (contrat && contrat.clientId !== value) {
                    setValue("contratId", undefined, { shouldDirty: true });
                  }
                }}
              >
                <SelectTrigger aria-invalid={!!errors.clientId}>
                  <SelectValue placeholder="Choisir un client" />
                </SelectTrigger>
                <SelectContent>
                  {clientsTries.map((client) => (
                    <SelectItem key={client.id} value={client.id}>
                      {libelleAvecEntreprise(client)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <FieldError message={errors.clientId?.message} />
          {clientChoisi && (
            <p className="mt-1 text-xs text-muted-foreground">
              {[entrepriseClient(clientChoisi), clientChoisi.phone, clientChoisi.address]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </div>
        <div className="col-span-2">
          <Label>Devis / contrat lié (optionnel)</Label>
          <Controller
            name="contratId"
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
                  const contrat = contrats.find((item) => item.id === value);
                  if (contrat) {
                    setValue("clientId", contrat.clientId, {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— Aucun devis —</SelectItem>
                  {contratsProposes.map((contrat) => (
                    <SelectItem key={contrat.id} value={contrat.id}>
                      {numeroProforma(contrat, contrats)} · {libelleClient(contrat)} ·{" "}
                      {contrat.type} · {formatFCFA(contrat.montant)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {clientIdChoisi && contratsProposes.length === 0 && (
            <p className="mt-1 text-xs text-muted-foreground">Aucun devis pour ce client.</p>
          )}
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
                      {TYPE_LABEL[type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <FieldError message={errors.type?.message} />
        </div>
        <div>
          <Label>Technicien</Label>
          <Controller
            name="technicienId"
            control={control}
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner" />
                </SelectTrigger>
                <SelectContent>
                  {techniciens.map((technicien) => (
                    <SelectItem key={technicien.id} value={technicien.id}>
                      {technicien.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <FieldError message={errors.technicienId?.message} />
        </div>
        <div className="col-span-2">
          <Label>Date & heure</Label>
          <Controller
            name="dateHeurePrevue"
            control={control}
            render={({ field }) => (
              <Input {...field} type="datetime-local" aria-invalid={!!errors.dateHeurePrevue} />
            )}
          />
          <FieldError message={errors.dateHeurePrevue?.message} />
        </div>
        <div className="col-span-2">
          <Label>Description</Label>
          <Controller
            name="description"
            control={control}
            render={({ field }) => (
              <Textarea {...field} rows={2} aria-invalid={!!errors.description} />
            )}
          />
          <FieldError message={errors.description?.message} />
        </div>
        <div className="col-span-2">
          <FieldError message={errors.root?.server?.message} />
        </div>
        <DialogFooter className="col-span-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Planification..." : "Créer"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
