import { useMemo, useState } from "react";
import { Coins, Package, TrendingDown, TrendingUp } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useContrats } from "@/features/contrats/api/use-contrats";
import { StatutContrat } from "@/features/interface/enum";
import { TypeMouvementStock } from "@/features/interface/stock.type";
import { useInterventions } from "@/features/interventions/api/use-interventions";
import { STATUT_LABEL, TYPE_LABEL } from "@/features/interventions/labels";
import { useArticles, useMouvements } from "@/features/stock/api/use-stock";
import { formatDate, formatFCFA } from "@/lib/formatters";

type Periode = "mois" | "trimestre" | "tout";

const PERIODES: { value: Periode; label: string }[] = [
  { value: "mois", label: "Ce mois-ci" },
  { value: "trimestre", label: "3 derniers mois" },
  { value: "tout", label: "Tout" },
];

/** Début de la période choisie (null = pas de limite). */
function debutPeriode(periode: Periode): Date | null {
  const now = new Date();
  if (periode === "mois") return new Date(now.getFullYear(), now.getMonth(), 1);
  if (periode === "trimestre") return new Date(now.getFullYear(), now.getMonth() - 2, 1);
  return null;
}

const dansPeriode = (iso: string | null | undefined, debut: Date | null) =>
  !!iso && (debut === null || new Date(iso) >= debut);

/**
 * Compta simple, calculée avec l'API actuelle :
 * - recettes : montant des contrats signés sur la période (hors brouillons et résiliés) ;
 * - coût matériel : sorties de stock rattachées à une intervention × prix unitaire actuel de l'article.
 * Les autres dépenses (carburant, main-d'œuvre…) ne sont pas encore enregistrées par l'API.
 */
export function ComptaInterventions() {
  const [periode, setPeriode] = useState<Periode>("mois");
  const { interventions } = useInterventions();
  const { contrats } = useContrats();
  const { articles } = useArticles({ inactifs: true });
  const { mouvements } = useMouvements({ type: TypeMouvementStock.SORTIE });

  const data = useMemo(() => {
    const debut = debutPeriode(periode);
    const prix = new Map(articles.map((a) => [a.id, a.prixUnitaire]));

    const recettes = contrats
      .filter(
        (c) =>
          c.statut !== StatutContrat.BROUILLON &&
          c.statut !== StatutContrat.RESILIE &&
          dansPeriode(c.dateSignature, debut),
      )
      .reduce((total, c) => total + c.montant, 0);

    // Coût matériel par intervention
    const parIntervention = new Map<string, { cout: number; lignes: string[] }>();
    let prixManquants = 0;
    for (const m of mouvements) {
      if (!m.interventionId || !dansPeriode(m.createdAt, debut)) continue;
      const pu = prix.get(m.articleId);
      if (pu === undefined) prixManquants++;
      const entry = parIntervention.get(m.interventionId) ?? { cout: 0, lignes: [] };
      entry.cout += Math.abs(m.quantite) * (pu ?? 0);
      entry.lignes.push(
        `${Math.abs(m.quantite)} × ${m.article?.designation ?? "article supprimé"}`,
      );
      parIntervention.set(m.interventionId, entry);
    }

    const lignes = interventions
      .filter((i) => parIntervention.has(i.id) || dansPeriode(i.dateHeure, debut))
      .map((i) => ({ ...i, materiel: parIntervention.get(i.id) ?? { cout: 0, lignes: [] } }))
      .sort((a, b) => +new Date(b.dateHeure) - +new Date(a.dateHeure));

    const coutMateriel = [...parIntervention.values()].reduce((t, e) => t + e.cout, 0);
    const terminees = lignes.filter((l) => l.statut === "TERMINEE").length;

    return { recettes, coutMateriel, lignes, terminees, prixManquants };
  }, [articles, contrats, interventions, mouvements, periode]);

  const solde = data.recettes - data.coutMateriel;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {PERIODES.map((p) => (
          <button
            key={p.value}
            type="button"
            onClick={() => setPeriode(p.value)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              periode === p.value
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          icon={TrendingUp}
          label="Recettes (contrats signés)"
          value={formatFCFA(data.recettes)}
        />
        <Kpi icon={Package} label="Coût matériel" value={formatFCFA(data.coutMateriel)} />
        <Kpi
          icon={solde >= 0 ? Coins : TrendingDown}
          label="Solde"
          value={formatFCFA(solde)}
          tone={solde >= 0 ? "text-success" : "text-destructive"}
        />
        <Kpi
          icon={Coins}
          label="Interventions terminées"
          value={`${data.terminees} / ${data.lignes.length}`}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Coût matériel par intervention</CardTitle>
          <p className="text-xs text-muted-foreground">
            Sorties de stock rattachées à l'intervention, valorisées au prix unitaire actuel de
            l'article. Les autres dépenses ne sont pas encore enregistrées.
            {data.prixManquants > 0 &&
              ` ${data.prixManquants} sortie(s) sans prix connu comptée(s) à 0.`}
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead>Matériel utilisé</TableHead>
                <TableHead className="text-right">Coût</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.lignes.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-6 text-center text-sm text-muted-foreground">
                    Aucune intervention sur cette période.
                  </TableCell>
                </TableRow>
              )}
              {data.lignes.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="whitespace-nowrap text-xs">
                    {formatDate(l.dateHeure)}
                  </TableCell>
                  <TableCell className="font-medium">{l.clientNom || "—"}</TableCell>
                  <TableCell className="text-xs">{TYPE_LABEL[l.type]}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{STATUT_LABEL[l.statut]}</Badge>
                  </TableCell>
                  <TableCell className="max-w-72 text-xs text-muted-foreground">
                    {l.materiel.lignes.length ? l.materiel.lignes.join(", ") : "Aucun"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right font-medium">
                    {formatFCFA(l.materiel.cout)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function Kpi({
  icon: Icon,
  label,
  value,
  tone = "",
}: {
  icon: typeof Coins;
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          {label}
          <Icon className="h-4 w-4" />
        </div>
        <div className={`mt-1.5 text-lg font-semibold ${tone}`}>{value}</div>
      </CardContent>
    </Card>
  );
}
