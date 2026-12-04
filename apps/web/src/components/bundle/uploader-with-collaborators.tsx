import { Link } from "@tanstack/react-router";
import { User } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const CARD_LINK_CLASS = "pointer-events-auto text-primary hover:underline";

export type UploaderParty = {
  id: string;
  name: string;
  slug?: string | null;
};

type RowBodyProps = Readonly<{
  uploadedBy: UploaderParty;
  collaborators?: readonly UploaderParty[];
  noLinkUserId?: string;
}>;

function jointId(party: UploaderParty) {
  return party.slug ?? party.id;
}

function UploaderWithCollaboratorsCard({
  uploadedBy,
  collaborators = [],
  noLinkUserId,
}: RowBodyProps) {
  const { t } = useTranslation();
  const collaboratorsLabel = t("ui.manage.collaborators.title");
  const collaboratorCount = `+${collaborators.length}`;

  const nameLink = (party: UploaderParty, className?: string) => {
    if (party.id === noLinkUserId) {
      return <span className={className}>{party.name}</span>;
    }

    return (
      <Link
        to="/users/$jointId"
        params={{ jointId: jointId(party) }}
        className={cn(CARD_LINK_CLASS, className)}
        onClick={(event) => event.stopPropagation()}
      >
        {party.name}
      </Link>
    );
  };

  return (
    <div className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground md:mr-12">
      <User className="size-3.5 shrink-0" aria-hidden />
      <div className="flex min-w-0 items-center">
        {nameLink(uploadedBy, "min-w-0 truncate")}
        {collaborators.length > 0 && (
          <>
            <span className="shrink-0 whitespace-pre" aria-hidden>
              {", "}
            </span>
            <Popover>
              <PopoverTrigger
                className={cn(
                  CARD_LINK_CLASS,
                  "min-h-6 min-w-6 shrink-0 cursor-pointer text-start focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-current active:text-muted-foreground aria-expanded:underline",
                )}
                aria-label={`${collaboratorCount} ${collaboratorsLabel}`}
                onClick={(event) => event.stopPropagation()}
              >
                {collaboratorCount}
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="max-h-[min(16rem,var(--available-height))] w-56 max-w-(--available-width) overflow-y-auto"
              >
                <PopoverTitle>{collaboratorsLabel}</PopoverTitle>
                <ul className="space-y-1 wrap-anywhere">
                  {collaborators.map((party) => (
                    <li key={party.id}>{nameLink(party)}</li>
                  ))}
                </ul>
              </PopoverContent>
            </Popover>
          </>
        )}
      </div>
    </div>
  );
}

function UploaderWithCollaboratorsPage({
  uploadedBy,
  collaborators = [],
  noLinkUserId,
}: RowBodyProps) {
  const isNoLink = (party: UploaderParty) => noLinkUserId != null && party.id === noLinkUserId;

  const nameLink = (party: UploaderParty) => {
    const id = jointId(party);
    if (isNoLink(party)) {
      return <span>{party.name}</span>;
    }
    return (
      <Link to="/users/$jointId" params={{ jointId: id }} className="text-primary hover:underline">
        {party.name}
      </Link>
    );
  };

  return (
    <div className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
      <User className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 wrap-anywhere">
        {nameLink(uploadedBy)}
        {collaborators.length > 0 ? (
          <>
            {" & "}
            {collaborators.map((c, index) => (
              <span key={c.id}>
                {nameLink(c)}
                {index < collaborators.length - 1 ? ", " : null}
              </span>
            ))}
          </>
        ) : null}
      </span>
    </div>
  );
}

type UploaderWithCollaboratorsRowProps = RowBodyProps &
  Readonly<{
    /**
     * `card` — bundle cards: compact type; profile targets avoid bubbling to the card.
     * `page` — bundle detail / manage header: router links.
     */
    layout: "card" | "page";
  }>;

export function UploaderWithCollaboratorsRow({
  layout,
  ...body
}: UploaderWithCollaboratorsRowProps) {
  if (layout === "card") {
    return <UploaderWithCollaboratorsCard {...body} />;
  }
  return <UploaderWithCollaboratorsPage {...body} />;
}
