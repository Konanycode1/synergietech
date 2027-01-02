import { TableCell, TableRow } from "@/components/ui/table";
import { libelleAvecEntreprise } from "@/features/clients/nom";
import { BoutonPdf } from "@/features/factures/components/BoutonPdf";
import type { Client } from "@/features/interface/client.type";

/** En-tête d'un client dans une liste regroupée, avec l'export de son récapitulatif. */
export function LigneGroupeClient({
  client,
  resume,
  colSpan,
  onRecapitulatif,
}: {
  client?: Client;
  resume: string;
  colSpan: number;
  /** Absent quand le client n'a aucun document à récapituler. */
  onRecapitulatif?: (avecCachet: boolean) => Promise<void>;
}) {
  return (
    <TableRow className="bg-muted/50 hover:bg-muted/50">
      <TableCell colSpan={colSpan}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-semibold">
              {client ? libelleAvecEntreprise(client) : "Client inconnu"}
            </div>
            <div className="text-xs text-muted-foreground">{resume}</div>
          </div>
          {onRecapitulatif && (
            <BoutonPdf
              size="sm"
              variant="outline"
              libelle="Récapitulatif"
              onExporter={onRecapitulatif}
              title="Tous les documents du client, même ceux masqués par les filtres"
            />
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
