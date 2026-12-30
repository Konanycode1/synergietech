import { ArrowRight, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { libelleAvecEntreprise } from "@/features/clients/nom";
import type { HistoriqueIntervention } from "@/features/interface/intervention.type";
import { useHistoriqueInterventions } from "@/features/interventions/api/use-interventions";
import { STATUT_LABEL, STATUT_STYLE, TYPE_LABEL } from "@/features/interventions/labels";
import { getApiErrorMessage } from "@/lib/api/client";
import type { InterventionStatut } from "@/types";

const TOUS = "tous";
const STATUTS = Object.keys(STATUT_LABEL) as InterventionStatut[];

const formatMoment = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

function BadgeStatut({ statut }: { statut: InterventionStatut }) {
  return (
    <Badge variant="outline" className={STATUT_STYLE[statut]}>
      {STATUT_LABEL[statut]}
    </Badge>
  );
}

function Changement({ etape: e }: { etape: HistoriqueIntervention }) {
  if (e.ancienStatut === e.nouveauStatut) {
    return <span className="text-xs">Rapport modifié</span>;
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {e.ancienStatut ? (
        <>
          <BadgeStatut statut={e.ancienStatut} />
          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-label="devient" />
        </>
      ) : (
        <span className="text-xs">Créée</span>
      )}
      <BadgeStatut statut={e.nouveauStatut} />
    </div>
  );
}

/** Journal de toutes les interventions : qui a changé quoi, quand, avec le rapport. */
export function HistoriqueInterventions({ onOpen }: { onOpen: (id: string) => void }) {
  const { historique, error, isLoading } = useHistoriqueInterventions();
  const [recherche, setRecherche] = useState("");
  const [technicien, setTechnicien] = useState(TOUS);
  const [statut, setStatut] = useState<InterventionStatut | typeof TOUS>(TOUS);

  const techniciens = useMemo(
    () =>
      [
        ...new Map(
          historique.flatMap(({ intervention: { technicien: t } }) =>
            t ? [[t.id, t.name] as const] : [],
          ),
        ),
      ].sort((a, b) => a[1].localeCompare(b[1], "fr")),
    [historique],
  );

  const filtered = useMemo(() => {
    const q = recherche.trim().toLocaleLowerCase("fr-FR");
    return historique.filter(
      ({ intervention: i, ...e }) =>
        (technicien === TOUS || i.technicien?.id === technicien) &&
        (statut === TOUS || (e.nouveauStatut === statut && e.ancienStatut !== statut)) &&
        (!q ||
          [i.client.name, i.client.companyName, i.technicien?.name, e.auteurNom, e.rapport].some(
            (v) => v?.toLocaleLowerCase("fr-FR").includes(q),
          )),
    );
  }, [historique, recherche, statut, technicien]);

  const messageVide = error
    ? getApiErrorMessage(error, "Le chargement de l'historique a échoué.")
    : isLoading
      ? "Chargement…"
      : historique.length === 0
        ? "Aucun changement enregistré pour le moment."
        : "Aucun changement ne correspond aux filtres.";

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={recherche}
            onChange={(event) => setRecherche(event.target.value)}
            placeholder="Client, auteur, rapport…"
            aria-label="Rechercher dans l'historique"
            className="pl-9"
          />
        </div>
        <Select value={technicien} onValueChange={setTechnicien}>
          <SelectTrigger className="lg:w-52" aria-label="Technicien">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TOUS}>Tous les techniciens</SelectItem>
            {techniciens.map(([id, nom]) => (
              <SelectItem key={id} value={id}>
                {nom}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={statut}
          onValueChange={(v) => setStatut(v as InterventionStatut | typeof TOUS)}
        >
          <SelectTrigger className="lg:w-52" aria-label="Nouveau statut">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TOUS}>Tous les changements</SelectItem>
            {STATUTS.map((s) => (
              <SelectItem key={s} value={s}>
                Passées à « {STATUT_LABEL[s]} »
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Badge variant="outline" className="w-fit lg:ml-auto">
          {filtered.length} / {historique.length}
        </Badge>
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Fait par</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Technicien</TableHead>
              <TableHead>Changement</TableHead>
              <TableHead>Rapport</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                  {messageVide}
                </TableCell>
              </TableRow>
            )}
            {filtered.map((e) => (
              <TableRow
                key={e.id}
                className="cursor-pointer align-top"
                onClick={() => onOpen(e.interventionId)}
              >
                <TableCell className="whitespace-nowrap text-xs">
                  {formatMoment(e.createdAt)}
                </TableCell>
                <TableCell className="text-xs">{e.auteurNom ?? "Inconnu"}</TableCell>
                <TableCell>
                  <div className="font-medium">{libelleAvecEntreprise(e.intervention.client)}</div>
                  <div className="text-xs text-muted-foreground">
                    {TYPE_LABEL[e.intervention.type]}
                  </div>
                </TableCell>
                <TableCell className="text-xs">
                  {e.intervention.technicien?.name ?? "Non assigné"}
                </TableCell>
                <TableCell>
                  <Changement etape={e} />
                </TableCell>
                <TableCell className="max-w-md whitespace-pre-wrap text-xs">
                  {e.rapport || "-"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

/** Étapes d'une seule intervention, dans sa fiche. */
export function EtapesIntervention({ interventionId }: { interventionId: string }) {
  const { historique, error, isLoading } = useHistoriqueInterventions();
  const etapes = historique.filter((e) => e.interventionId === interventionId);

  return (
    <div className="space-y-2 border-t border-border pt-3">
      <div className="text-sm font-medium">Historique</div>
      {etapes.length === 0 && (
        <p className="text-xs text-muted-foreground">
          {error
            ? getApiErrorMessage(error, "Le chargement de l'historique a échoué.")
            : isLoading
              ? "Chargement…"
              : "Aucun changement enregistré."}
        </p>
      )}
      <ol className="space-y-3">
        {etapes.map((e) => (
          <li key={e.id} className="border-l-2 border-border pl-3">
            <Changement etape={e} />
            <div className="mt-1 text-xs text-muted-foreground">
              {formatMoment(e.createdAt)} · {e.auteurNom ?? "Inconnu"}
            </div>
            {e.rapport && <p className="mt-1 whitespace-pre-wrap text-xs">{e.rapport}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
