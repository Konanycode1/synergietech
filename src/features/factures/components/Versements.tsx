import { CalendarClock, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useFactureActions } from "@/features/factures/api/use-factures";
import {
  decalerDate,
  dejaVerse,
  genererEcheances,
  resteAPayer,
  type UniteEcart,
} from "@/features/factures/versements";
import type { EcheanceFactureDto, Facture } from "@/features/interface/facture.type";
import { getApiErrorMessage } from "@/lib/api/client";
import { formatDate, formatFCFA } from "@/lib/formatters";

const ECHEANCES_MAX = 24;
const aujourdhui = () => new Date().toISOString().slice(0, 10);

/** Versements reçus, reste à payer et échéances à venir d'une facture. */
export function Versements({ facture, peutGerer }: { facture: Facture; peutGerer: boolean }) {
  const { supprimerVersement, definirEcheancier } = useFactureActions();
  const [enCours, setEnCours] = useState(false);
  const [formulaire, setFormulaire] = useState<"VERSEMENT" | "ECHEANCIER" | null>(null);
  const { versements = [], echeances = [] } = facture;
  const reste = resteAPayer(facture);
  const modifiable = peutGerer && facture.statut === "EMISE";

  const executer = async (action: () => Promise<unknown>, succes: string) => {
    setEnCours(true);
    try {
      await action();
      toast.success(succes);
      setFormulaire(null);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "L'enregistrement a échoué."));
    } finally {
      setEnCours(false);
    }
  };

  if (facture.statut === "ANNULEE") return null;

  return (
    <section className="space-y-3 rounded-md border p-3" aria-label="Versements">
      <div className="grid grid-cols-3 gap-2 text-sm">
        <Total libelle="Montant" montant={facture.montant} />
        <Total libelle="Déjà versé" montant={dejaVerse(facture)} className="text-success" />
        <Total libelle="Reste à payer" montant={reste} className="text-primary" />
      </div>

      {versements.length > 0 && (
        <div>
          <div className="text-xs font-medium text-muted-foreground">Versements reçus</div>
          <ul className="divide-y text-sm">
            {versements.map((v) => (
              <li key={v.id} className="flex items-center justify-between py-1.5">
                <span>{formatDate(v.datePaiement)}</span>
                <span className="flex items-center gap-2 font-mono text-xs">
                  {formatFCFA(v.montant)}
                  {peutGerer && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      disabled={enCours}
                      aria-label={`Supprimer le versement de ${formatFCFA(v.montant)}`}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Supprimer le versement de ${formatFCFA(v.montant)} ? À n'utiliser que pour corriger une erreur.`,
                          )
                        )
                          void executer(
                            () => supprimerVersement(facture.id, v.id),
                            "Versement supprimé",
                          );
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {facture.statut === "EMISE" && echeances.length > 0 && (
        <div>
          <div className="text-xs font-medium text-muted-foreground">Échéances à venir</div>
          <ul className="divide-y text-sm">
            {echeances.map((e) => (
              <li key={e.id} className="flex items-center justify-between py-1.5">
                <span
                  className={
                    e.dateEcheance.slice(0, 10) < aujourdhui() ? "font-medium text-destructive" : ""
                  }
                >
                  {formatDate(e.dateEcheance)}
                  {e.dateEcheance.slice(0, 10) < aujourdhui() && " · en retard"}
                </span>
                <span className="font-mono text-xs">{formatFCFA(e.montant)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {modifiable && formulaire === null && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={() => setFormulaire("VERSEMENT")}>
            <Plus className="mr-1 h-3.5 w-3.5" /> Ajouter un versement
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setFormulaire("ECHEANCIER")}
          >
            <CalendarClock className="mr-1 h-3.5 w-3.5" />
            {echeances.length > 0 ? "Modifier les échéances" : "Payer en plusieurs fois"}
          </Button>
          {echeances.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={enCours}
              onClick={() =>
                void executer(() => definirEcheancier(facture.id, []), "Échéances retirées")
              }
            >
              Retirer les échéances
            </Button>
          )}
        </div>
      )}
      {modifiable && formulaire === "VERSEMENT" && (
        <VersementForm
          facture={facture}
          enCours={enCours}
          executer={executer}
          onFermer={() => setFormulaire(null)}
        />
      )}
      {modifiable && formulaire === "ECHEANCIER" && (
        <EcheancierForm
          facture={facture}
          enCours={enCours}
          executer={executer}
          onFermer={() => setFormulaire(null)}
        />
      )}
    </section>
  );
}

function Total({
  libelle,
  montant,
  className = "",
}: {
  libelle: string;
  montant: number;
  className?: string;
}) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{libelle}</div>
      <div className={`font-mono font-medium ${className}`}>{formatFCFA(montant)}</div>
    </div>
  );
}

interface FormProps {
  facture: Facture;
  enCours: boolean;
  executer: (action: () => Promise<unknown>, succes: string) => Promise<void>;
  onFermer: () => void;
}

function VersementForm({ facture, enCours, executer, onFermer }: FormProps) {
  const { ajouterVersement } = useFactureActions();
  const reste = resteAPayer(facture);
  // L'échéance la plus proche est proposée, sinon tout le reste.
  const [montant, setMontant] = useState(facture.echeances?.[0]?.montant ?? reste);
  const [date, setDate] = useState(aujourdhui());
  const valide = Number.isInteger(montant) && montant > 0 && montant <= reste && date !== "";

  const envoyer = (event: FormEvent) => {
    event.preventDefault();
    if (!valide) return;
    void executer(
      () => ajouterVersement(facture.id, montant, date),
      montant === reste ? "Versement enregistré : facture soldée" : "Versement enregistré",
    );
  };

  return (
    <form className="space-y-2" onSubmit={envoyer}>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <Label htmlFor="versement-montant">Montant versé (FCFA)</Label>
          <Input
            id="versement-montant"
            type="number"
            min={1}
            max={reste}
            className="w-40"
            value={montant || ""}
            onChange={(event) => setMontant(Number(event.target.value))}
          />
        </div>
        <div>
          <Label htmlFor="versement-date">Date</Label>
          <Input
            id="versement-date"
            type="date"
            className="w-44"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>
        <Button type="submit" disabled={enCours || !valide}>
          Enregistrer
        </Button>
        <Button type="button" variant="ghost" onClick={onFermer}>
          Annuler
        </Button>
      </div>
      {montant > reste && (
        <p className="text-xs text-destructive">
          Le versement dépasse le reste à payer ({formatFCFA(reste)}).
        </p>
      )}
    </form>
  );
}

function EcheancierForm({ facture, enCours, executer, onFermer }: FormProps) {
  const { definirEcheancier } = useFactureActions();
  const reste = resteAPayer(facture);
  const existantes = facture.echeances ?? [];
  const [reglages, setReglages] = useState({
    nombre: existantes.length || 2,
    premiere: existantes[0]?.dateEcheance.slice(0, 10) ?? decalerDate(aujourdhui(), 1, "MOIS"),
    ecart: 1,
    unite: "MOIS" as UniteEcart,
  });
  const calculer = ({ nombre, premiere, ecart, unite }: typeof reglages) =>
    Number.isInteger(nombre) &&
    nombre >= 1 &&
    nombre <= ECHEANCES_MAX &&
    Number.isInteger(ecart) &&
    ecart >= 1 &&
    ecart <= 365 &&
    premiere
      ? genererEcheances(reste, nombre, premiere, ecart, unite)
      : [];
  const [lignes, setLignes] = useState<EcheanceFactureDto[]>(() =>
    existantes.length > 0
      ? existantes.map((e) => ({ montant: e.montant, dateEcheance: e.dateEcheance.slice(0, 10) }))
      : calculer(reglages),
  );

  // Changer un réglage recalcule toutes les lignes ; chacune reste ensuite modifiable.
  const regler = (patch: Partial<typeof reglages>) => {
    const suivants = { ...reglages, ...patch };
    setReglages(suivants);
    setLignes(calculer(suivants));
  };
  const modifier = (index: number, patch: Partial<EcheanceFactureDto>) =>
    setLignes((actuelles) => actuelles.map((l, i) => (i === index ? { ...l, ...patch } : l)));

  const ecartTotal = reste - lignes.reduce((total, l) => total + l.montant, 0);
  const valide =
    lignes.length > 0 &&
    ecartTotal === 0 &&
    lignes.every((l) => Number.isInteger(l.montant) && l.montant > 0 && l.dateEcheance);

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (valide)
          void executer(() => definirEcheancier(facture.id, lignes), "Échéances enregistrées");
      }}
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div>
          <Label htmlFor="echeancier-nombre">Versements</Label>
          <Input
            id="echeancier-nombre"
            type="number"
            min={1}
            max={ECHEANCES_MAX}
            value={reglages.nombre || ""}
            onChange={(event) => regler({ nombre: Number(event.target.value) })}
          />
        </div>
        <div>
          <Label htmlFor="echeancier-premiere">Première échéance</Label>
          <Input
            id="echeancier-premiere"
            type="date"
            value={reglages.premiere}
            onChange={(event) => regler({ premiere: event.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="echeancier-ecart">Écart</Label>
          <Input
            id="echeancier-ecart"
            type="number"
            min={1}
            max={365}
            value={reglages.ecart || ""}
            onChange={(event) => regler({ ecart: Number(event.target.value) })}
          />
        </div>
        <div>
          <Label htmlFor="echeancier-unite">Unité</Label>
          <Select
            value={reglages.unite}
            onValueChange={(unite) => regler({ unite: unite as UniteEcart })}
          >
            <SelectTrigger id="echeancier-unite">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="JOURS">Jours</SelectItem>
              <SelectItem value="MOIS">Mois</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {lignes.map((ligne, index) => (
        <div key={index} className="flex items-center gap-2">
          <span className="w-6 text-right text-xs text-muted-foreground">{index + 1}.</span>
          <Input
            type="date"
            className="w-44"
            aria-label={`Date de l'échéance ${index + 1}`}
            value={ligne.dateEcheance}
            onChange={(event) => modifier(index, { dateEcheance: event.target.value })}
          />
          <Input
            type="number"
            min={1}
            className="w-40 text-right"
            aria-label={`Montant de l'échéance ${index + 1}`}
            value={ligne.montant || ""}
            onChange={(event) => modifier(index, { montant: Number(event.target.value) })}
          />
        </div>
      ))}
      {ecartTotal !== 0 && lignes.length > 0 && (
        <p className="text-xs text-destructive">
          {ecartTotal > 0
            ? `Il manque ${formatFCFA(ecartTotal)}`
            : `Il y a ${formatFCFA(-ecartTotal)} de trop`}{" "}
          par rapport au reste à payer ({formatFCFA(reste)}).
        </p>
      )}

      <div className="flex gap-2">
        <Button type="submit" disabled={enCours || !valide}>
          Enregistrer
        </Button>
        <Button type="button" variant="ghost" onClick={onFermer}>
          Annuler
        </Button>
      </div>
    </form>
  );
}
