# XState Workflow Demo

Tiny Bun + XState workflow wrapper with a terminal UI.

Design: [Stately editor](https://stately.ai/registry/editor/6e31745a-5dbb-45c0-b4bd-fc5bb0d3c8fb?machineId=3f305460-8d68-4dde-b93e-600773444363&mode=Design)

## Run

```sh
bun install
bun ./client.ts
```

## Workflow config

```ts
{
  id: "permitWorkflow",
  initial: "intake",
  states: {
    intake: { on: { IntakeComplete: { target: "review" } } },
    review: {
      meta: { assignedGroups: ["A", "B", "C"] },
      on: { ReviewComplete: [
        { target: "done", guard: "isAllReviewGroupsComplete", actions: "markReviewComplete" },
        { target: "review", actions: "markReviewComplete" },
      ] },
    },
    done: { type: "final" },
  },
}
```
