import { FileDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { libelleAvecEntreprise } from "@/features/clients/nom";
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
  onRecapitulatif?: () => void;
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
            <Button
              size="sm"
              variant="outline"
              onClick={onRecapitulatif}
              title="Tous les documents du client, même ceux masqués par les filtres"
            >
              <FileDown className="mr-1 h-3.5 w-3.5" /> Récapitulatif
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
