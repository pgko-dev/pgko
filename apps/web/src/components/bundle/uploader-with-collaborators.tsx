import { Link } from "@tanstack/react-router";
import { ChevronRight, User, Users } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const CARD_LINK_CLASS = "pointer-events-auto text-link underline-offset-4 hover:underline";
const COLLABORATOR_ROW_CLASS = "flex min-h-8 items-center gap-2 px-2 py-1.5";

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

type CardRowBodyProps = RowBodyProps & Readonly<{ profileUserId?: string }>;

function jointId(party: UploaderParty) {
  return party.slug ?? party.id;
}

function CollaboratorsPopover({
  collaborators,
  noLinkUserId,
}: Readonly<{ collaborators: readonly UploaderParty[]; noLinkUserId?: string }>) {
  const { t } = useTranslation();
  const collaboratorsLabel = t("ui.manage.collaborators.title");
  const collaboratorCount = `+${collaborators.length}`;

  return (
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
        className="max-h-[min(22rem,var(--available-height))] w-60 max-w-(--available-width) gap-0 overflow-hidden p-0"
      >
        <PopoverHeader className="flex-row items-center gap-2 border-b border-border px-3 py-2.5">
          <Users className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <PopoverTitle>{collaboratorsLabel}</PopoverTitle>
        </PopoverHeader>
        <ul className="min-h-0 overflow-y-auto overscroll-contain p-1">
          {collaborators.map((party) => (
            <li key={party.id}>
              {party.id === noLinkUserId ? (
                <span className={cn(COLLABORATOR_ROW_CLASS, "wrap-anywhere text-muted-foreground")}>
                  {party.name}
                </span>
              ) : (
                <Link
                  to="/users/$jointId"
                  params={{ jointId: jointId(party) }}
                  className={cn(
                    COLLABORATOR_ROW_CLASS,
                    "pointer-events-auto justify-between hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-current",
                  )}
                  onClick={(event) => event.stopPropagation()}
                >
                  <span className="min-w-0 wrap-anywhere">{party.name}</span>
                  <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              )}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function UploaderWithCollaboratorsCard({
  uploadedBy,
  collaborators = [],
  noLinkUserId,
  profileUserId,
}: CardRowBodyProps) {
  const profileCollaborator =
    profileUserId === uploadedBy.id
      ? undefined
      : collaborators.find((party) => party.id === profileUserId);
  const remainingCollaborators = profileCollaborator
    ? collaborators.filter((party) => party.id !== profileCollaborator.id)
    : collaborators;
  const nameClass = "min-w-0 truncate";

  return (
    <div className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground md:mr-12">
      <User className="size-3.5 shrink-0" aria-hidden />
      <div className="flex min-w-0 items-center">
        {uploadedBy.id === noLinkUserId ? (
          <span className={nameClass}>{uploadedBy.name}</span>
        ) : (
          <Link
            to="/users/$jointId"
            params={{ jointId: jointId(uploadedBy) }}
            className={cn(CARD_LINK_CLASS, nameClass)}
            onClick={(event) => event.stopPropagation()}
          >
            {uploadedBy.name}
          </Link>
        )}
        {profileCollaborator && (
          <>
            <span className="shrink-0 whitespace-pre" aria-hidden>
              {" & "}
            </span>
            <span className={nameClass}>{profileCollaborator.name}</span>
          </>
        )}
        {remainingCollaborators.length > 0 && (
          <>
            <span className="shrink-0 whitespace-pre" aria-hidden>
              {", "}
            </span>
            <CollaboratorsPopover
              collaborators={remainingCollaborators}
              noLinkUserId={noLinkUserId}
            />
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
      <Link
        to="/users/$jointId"
        params={{ jointId: id }}
        className="text-link underline-offset-4 hover:underline"
      >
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

type UploaderWithCollaboratorsRowProps = CardRowBodyProps &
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
