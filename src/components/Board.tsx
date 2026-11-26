"use client";

import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { Badge } from "@astryxdesign/core/Badge";
import { useState } from "react";
import { formatDateTimeIST, formatRegNo, JOB_STAGES, STAGE_LABELS } from "@/domain";
import { post, useLive } from "@/lib/client";
import type { listBoard } from "@/server/store";
import { ErrorBanner, StageBadge } from "./common";

type BoardData = Awaited<ReturnType<typeof listBoard>>;
type Job = BoardData["jobs"][number];

const STAGES = JOB_STAGES.filter((s) => s !== "delivered");

function JobCardTile({ job, mechanic, bay }: { job: Job; mechanic?: string; bay?: string }) {
  return (
    <Card padding={3}>
      <VStack gap={1}>
        <HStack gap={2} hAlign="between" vAlign="center">
          <Link href={`/app/jobs/${job.id}`} weight="semibold">
            {formatRegNo(job.regNo)}
          </Link>
          {bay ? <Badge variant="neutral" label={bay} /> : null}
        </HStack>
        <Text type="supporting">
          {[job.make, job.model].filter(Boolean).join(" ")} · {job.customerName}
        </Text>
        <Text type="supporting" color="secondary">
          {job.number}
          {mechanic ? ` · ${mechanic}` : " · unassigned"}
          {job.tasksTotal ? ` · tasks ${job.tasksTotal - job.tasksOpen}/${job.tasksTotal}` : ""}
        </Text>
        {job.promisedAt ? (
          <Text type="supporting" color="secondary">
            Promised {formatDateTimeIST(job.promisedAt)}
          </Text>
        ) : null}
      </VStack>
    </Card>
  );
}

export function Board() {
  const { data, error, refresh } = useLive<BoardData>("/api/board");
  const [actionError, setActionError] = useState<string>();
  if (!data) return <ErrorBanner error={error} />;
  const mech = (id: string | null) => data.mechanics.find((m) => m.id === id)?.name;
  const bayName = (id: string | null) => data.bays.find((b) => b.id === id)?.name;
  const desk = data.role !== "mechanic";

  const bayRows = data.bays.map((b) => ({ ...b, job: data.jobs.find((j) => j.bayId === b.id) }));

  return (
    <VStack gap={6}>
      <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
        <VStack gap={1}>
          <Heading level={1}>Workshop board</Heading>
          <Text color="secondary">
            {data.jobs.length} open job card{data.jobs.length === 1 ? "" : "s"}. Updates every few seconds.
          </Text>
        </VStack>
        {desk ? <Button label="New check-in" variant="primary" href="/app/check-in" /> : null}
      </HStack>
      <ErrorBanner error={error ?? actionError} />

      {data.myTasks.length > 0 ? (
        <VStack gap={0}>
          <VStack gap={2}>
            <Heading level={2}>My tasks</Heading>
            <List hasDividers>
              {data.myTasks.map((t) => (
                <ListItem
                  key={t.id}
                  label={t.title}
                  description={`${t.job} · ${t.status === "doing" ? "In progress" : "To do"}`}
                  endContent={
                    <Button
                      size="sm"
                      variant={t.status === "doing" ? "primary" : "secondary"}
                      label={t.status === "doing" ? "Mark done" : "Start"}
                      clickAction={async () => {
                        try {
                          await post(`/api/tasks/${t.id}`, { status: t.status === "doing" ? "done" : "doing" });
                          setActionError(undefined);
                          refresh();
                        } catch (e) {
                          setActionError((e as Error).message);
                        }
                      }}
                    />
                  }
                />
              ))}
            </List>
          </VStack>
        </VStack>
      ) : null}

      <VStack gap={0}>
        <VStack gap={3}>
          <Heading level={2}>Jobs by stage</Heading>
          <Grid columns={{ minWidth: 220 }} gap={4}>
            {STAGES.map((s) => {
              const jobs = data.jobs.filter((j) => j.stage === s);
              return (
                <VStack key={s} gap={2}>
                  <HStack gap={2} vAlign="center">
                    <StageBadge stage={s} />
                    <Text type="supporting" color="secondary">
                      {jobs.length}
                    </Text>
                  </HStack>
                  {jobs.length === 0 ? (
                    <Text type="supporting" color="secondary">
                      No vehicles {STAGE_LABELS[s].toLowerCase()}
                    </Text>
                  ) : (
                    jobs.map((j) => <JobCardTile key={j.id} job={j} mechanic={mech(j.mechanicId)} bay={bayName(j.bayId)} />)
                  )}
                </VStack>
              );
            })}
          </Grid>
        </VStack>
      </VStack>

      <VStack gap={0}>
        <VStack gap={3}>
          <Heading level={2}>Bay board</Heading>
          <Table
            data={bayRows}
            idKey="id"
            density="compact"
            columns={[
              { key: "name", header: "Bay", renderCell: (b) => <Text weight="semibold">{b.name}</Text> },
              {
                key: "job",
                header: "Vehicle",
                renderCell: (b) =>
                  b.job ? <Link href={`/app/jobs/${b.job.id}`}>{formatRegNo(b.job.regNo)}</Link> : <Text color="secondary">Free</Text>,
              },
              { key: "stage", header: "Stage", renderCell: (b) => (b.job ? <StageBadge stage={b.job.stage} /> : null) },
              { key: "mechanic", header: "Mechanic", renderCell: (b) => <Text>{b.job ? (mech(b.job.mechanicId) ?? "Unassigned") : ""}</Text> },
            ]}
          />
        </VStack>
      </VStack>
    </VStack>
  );
}
