import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import Changelog from "@/components/about/changelog.mdx";
import { Todo } from "@/components/about/todo";
import { Site } from "@/components/site";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/about")({
  component: About,
});

const todoData: string[] = [];

function SectionCard({ title, children }: Readonly<{ title?: ReactNode; children: ReactNode }>) {
  return (
    <Card>
      {title != null && (
        <CardHeader>
          {title != null && (
            <CardTitle className="text-lg font-semibold tracking-tight">{title}</CardTitle>
          )}
        </CardHeader>
      )}
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function About() {
  const { t } = useTranslation();

  return (
    <Site.Page title={t("ui.aboutPage.title")} layout="narrow">
      <SectionCard title={t("ui.aboutPage.authorHeading")}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-muted-foreground">GitHub</dt>
          <dd>
            <a
              href="https://github.com/pgko-dev/pgko/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="text-link underline underline-offset-4 hover:decoration-2"
            >
              pgko-dev/pgko/issues
            </a>
          </dd>
          <dt className="text-muted-foreground">{t("ui.aboutPage.authorQQ")}</dt>
          <dd>
            <code className="rounded bg-muted px-1.5 py-0.5">281262885</code>
          </dd>
          <dt className="text-muted-foreground">{t("ui.aboutPage.authorDiscord")}</dt>
          <dd>
            <code className="rounded bg-muted px-1.5 py-0.5">@niflhevier</code>
          </dd>
        </dl>
      </SectionCard>

      {todoData.length > 0 && (
        <SectionCard title={t("ui.aboutPage.todoHeading")}>
          <Todo todoItems={todoData} />
        </SectionCard>
      )}

      <SectionCard title={t("ui.aboutPage.changelogHeading")}>
        <div className="typeset typeset-docs">
          <Changelog />
        </div>
      </SectionCard>
    </Site.Page>
  );
}
