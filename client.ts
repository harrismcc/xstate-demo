import {
  BoxRenderable,
  createCliRenderer,
  SelectRenderable,
  SelectRenderableEvents,
  TextAttributes,
  TextRenderable,
  type SelectOption,
} from "@opentui/core";
import { Workflow, type WorkflowMachineInput } from "./class";

const defaultWorkflowConfig: WorkflowMachineInput = {
  id: "permitWorkflow",
  initial: "intake",
  states: {
    intake: {
      on: {
        IntakeComplete: [
          {
            target: "review",
            actions: [],
          },
        ],
      },
    },
    review: {
      meta: {
        assignedGroups: ["A", "B", "C"],
      },
      on: {
        ReviewComplete: [
          {
            target: "done",
            guard: "isAllReviewGroupsComplete",
            actions: [
              {
                type: "markReviewComplete",
              },
            ],
            meta: {},
          },
          {
            target: "review",
            actions: [
              {
                type: "markReviewComplete",
              },
            ],
            meta: {},
          },
        ],
      },
    },
    done: {
      type: "final",
    },
  },
};

const workflowId = `local-client-test-${Date.now()}`;
const workflow = new Workflow(defaultWorkflowConfig);
const renderer = await createCliRenderer({
  exitOnCtrlC: true,
});

type WorkflowSnapshot = ReturnType<Workflow["getSnapshot"]>;
type StateNodeConfig = {
  meta?: Record<string, unknown>;
  type?: string;
  on?: Record<string, unknown>;
};

function getReviewNode() {
  return (defaultWorkflowConfig.states ?? {})["review"] as
    | StateNodeConfig
    | undefined;
}

function getAssignedGroups() {
  const assignedGroups = getReviewNode()?.meta?.assignedGroups;
  return Array.isArray(assignedGroups) ? assignedGroups.filter((group) => typeof group === "string") : [];
}

function getCompletedGroups(snapshot: WorkflowSnapshot) {
  return [...(snapshot.state.completeReviews.default ?? new Set<string>())];
}

function formatValue(value: unknown) {
  return typeof value === "string" ? value : JSON.stringify(value);
}

function getStateNodes() {
  return Object.entries(defaultWorkflowConfig.states ?? {}) as Array<
    [string, StateNodeConfig]
  >;
}

function formatMetadata(meta: Record<string, unknown> | undefined) {
  if (!meta || Object.keys(meta).length === 0) {
    return "metadata: none";
  }

  return [
    "metadata:",
    ...Object.entries(meta).map(([key, value]) => `  ${key}: ${formatValue(value)}`),
  ].join("\n");
}

function createStatusContent(snapshot: WorkflowSnapshot) {
  return [
    `Workflow class: ${workflowId}`,
    "",
    `Status: ${snapshot.status}`,
    `State: ${formatValue(snapshot.value)}`,
    "",
    "Controls:",
    "  Up/Down: choose action",
    "  Enter: run action",
    "  q: quit",
  ].join("\n");
}

function createReviewContent(snapshot: WorkflowSnapshot) {
  const assignedGroups = getAssignedGroups();
  const completedGroups = new Set(getCompletedGroups(snapshot));

  return [
    "Assigned reviews",
    ...assignedGroups.map((group) => {
      const marker = completedGroups.has(group) ? "[x]" : "[ ]";
      return `  ${marker} ${group}`;
    }),
    "",
    "Completed",
    completedGroups.size === 0
      ? "  None"
      : [...completedGroups].map((group) => `  - ${group}`).join("\n"),
  ].join("\n");
}

function createStateNodesContent(snapshot: WorkflowSnapshot) {
  const activeState = formatValue(snapshot.value);

  return getStateNodes()
    .map(([name, node]) => {
      const marker = name === activeState ? ">" : " ";
      const events = Object.keys(node.on ?? {});

      return [
        `${marker} node: ${name}`,
        `  type: ${node.type ?? "state"}`,
        `  events: ${events.length > 0 ? events.join(", ") : "none"}`,
        formatMetadata(node.meta)
          .split("\n")
          .map((line) => `  ${line}`)
          .join("\n"),
      ].join("\n");
    })
    .join("\n\n");
}

function createActionOptions(snapshot: WorkflowSnapshot): SelectOption[] {
  const assignedGroups = getAssignedGroups();
  const completedGroups = new Set(getCompletedGroups(snapshot));

  if (snapshot.value === "intake") {
    return [{
      name: "IntakeComplete",
      description: "Move from intake to review",
      value: { type: "IntakeComplete" },
    }];
  }

  if (snapshot.value === "review") {
    return assignedGroups
      .filter((group) => !completedGroups.has(group))
      .map((group) => ({
        name: `ReviewComplete ${group}`,
        description: `Mark review group ${group} complete`,
        value: { type: "ReviewComplete", group },
      }));
  }

  return [{
    name: "No actions available",
    description: "Workflow is complete",
    value: undefined,
  }];
}

const root = new BoxRenderable(renderer, {
  width: "100%",
  height: "100%",
  flexDirection: "column",
  padding: 1,
  gap: 1,
});

const title = new TextRenderable(renderer, {
  content: "Class Workflow",
  fg: "#7dd3fc",
  attributes: TextAttributes.BOLD,
  height: 1,
});

const content = new BoxRenderable(renderer, {
  flexGrow: 1,
  flexDirection: "column",
  gap: 1,
});

const topRow = new BoxRenderable(renderer, {
  flexGrow: 1,
  flexDirection: "row",
  gap: 2,
});

const bottomRow = new BoxRenderable(renderer, {
  flexGrow: 1,
  flexDirection: "row",
});

const statusPanel = new BoxRenderable(renderer, {
  title: "Status",
  border: true,
  borderColor: "#475569",
  flexGrow: 1,
  padding: 1,
});

const statusText = new TextRenderable(renderer, {
  content: "",
  fg: "#e2e8f0",
  wrapMode: "word",
});

const reviewPanel = new BoxRenderable(renderer, {
  title: "Reviews",
  border: true,
  borderColor: "#475569",
  flexGrow: 1,
  padding: 1,
});

const reviewText = new TextRenderable(renderer, {
  content: "",
  fg: "#e2e8f0",
  wrapMode: "word",
});

const nodesPanel = new BoxRenderable(renderer, {
  title: "State Nodes",
  border: true,
  borderColor: "#475569",
  flexGrow: 1,
  padding: 1,
});

const nodesText = new TextRenderable(renderer, {
  content: "",
  fg: "#e2e8f0",
  wrapMode: "word",
});

const actionPanel = new BoxRenderable(renderer, {
  title: "Actions",
  border: true,
  borderColor: "#475569",
  height: 9,
  padding: 1,
});

const actions = new SelectRenderable(renderer, {
  options: [],
  height: 5,
  showDescription: true,
  wrapSelection: true,
  selectedBackgroundColor: "#2563eb",
  selectedTextColor: "#ffffff",
});

function refresh() {
  const snapshot = workflow.getSnapshot();
  statusText.content = createStatusContent(snapshot);
  reviewText.content = createReviewContent(snapshot);
  nodesText.content = createStateNodesContent(snapshot);
  actions.options = createActionOptions(snapshot);

  if (actions.getSelectedIndex() >= actions.options.length) {
    actions.setSelectedIndex(Math.max(actions.options.length - 1, 0));
  }

  renderer.requestRender();
}

function runAction(option: SelectOption | null) {
  const workflowEvent = option?.value;
  if (workflowEvent) {
    workflow.trigger(workflowEvent);
    refresh();
  }
}

actions.on(SelectRenderableEvents.ITEM_SELECTED, (_index: number, option?: SelectOption) => {
  runAction(option ?? null);
});

renderer.addInputHandler((sequence) => {
  if (sequence === "q") {
    renderer.destroy();
    return true;
  }

  if (sequence === "\x1B[A" || sequence === "k") {
    actions.moveUp();
    renderer.requestRender();
    return true;
  }

  if (sequence === "\x1B[B" || sequence === "j") {
    actions.moveDown();
    renderer.requestRender();
    return true;
  }

  if (sequence === "\r" || sequence === "\n") {
    runAction(actions.getSelectedOption());
    return true;
  }

  return false;
});

statusPanel.add(statusText);
reviewPanel.add(reviewText);
nodesPanel.add(nodesText);
topRow.add(statusPanel);
topRow.add(reviewPanel);
bottomRow.add(nodesPanel);
content.add(topRow);
content.add(bottomRow);
actionPanel.add(actions);
root.add(title);
root.add(content);
root.add(actionPanel);
renderer.root.add(root);
renderer.focusRenderable(actions);

refresh();
renderer.start();
