import { FileDown } from "lucide-react";
import { useState } from "react";

import { Button, type ButtonProps } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** Export PDF avec le choix d'apposer ou non le cachet de la direction. */
export function BoutonPdf({
  libelle,
  onExporter,
  ...props
}: Omit<ButtonProps, "onClick" | "children"> & {
  libelle: string;
  onExporter: (avecCachet: boolean) => Promise<void>;
}) {
  const [enCours, setEnCours] = useState(false);

  const exporter = async (avecCachet: boolean) => {
    setEnCours(true);
    try {
      await onExporter(avecCachet);
    } finally {
      setEnCours(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" {...props} disabled={enCours}>
          <FileDown className="mr-1 h-3.5 w-3.5" /> {libelle}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => void exporter(true)}>Avec cachet</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void exporter(false)}>Sans cachet</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
