import { Receipt } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

import { Button, type ButtonProps } from "@/components/ui/button";
import { getAppSection } from "@/config/navigation";
import { factureActive, type FactureResume } from "@/features/interface/facture.type";

/** « Facturer », ou le numéro de la facture existante qui ouvre son détail. */
export function FactureButton({
  factures,
  libelle = "Facturer",
  onFacturer,
  disabled,
  ...props
}: Omit<ButtonProps, "onClick"> & {
  factures?: FactureResume[];
  libelle?: string;
  onFacturer: () => void;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const facture = factureActive(factures);

  if (facture) {
    return (
      <Button
        type="button"
        {...props}
        variant="outline"
        title="Voir la facture"
        onClick={() => navigate(`/${getAppSection(pathname)}/factures?open=${facture.id}`)}
      >
        <Receipt className="mr-1 h-3.5 w-3.5" /> {facture.numero}
      </Button>
    );
  }

  return (
    <Button type="button" {...props} disabled={disabled} onClick={onFacturer}>
      <Receipt className="mr-1 h-3.5 w-3.5" /> {libelle}
    </Button>
  );
}
