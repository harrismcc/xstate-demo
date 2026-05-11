import {
  createActor,
  createMachine,
  type AnyEventObject,
  type Snapshot,
} from "xstate";

export type WorkflowMachineInput = Parameters<typeof createMachine>[0];
export type WorkflowMachineConfig = Parameters<typeof createMachine>[1];
type WorkflowMachine = ReturnType<typeof createMachine>;

type JsonObject = Record<string, unknown>;
type WorkflowConfigStateNode = {
  meta?: {
    assignedGroups?: unknown;
  };
};

type WorkflowEvent = AnyEventObject & {
  group?: string;
  reviewId?: string;
};

interface WorkflowState {
  completeReviews: Record<string, Set<string>>;
}


export class Workflow {
  /** The JSON-ified workflow config */
  private workflowConfig: WorkflowMachineInput;

  /** The live state of the workflow */
  private state: WorkflowState;

  private machine: WorkflowMachine;

  private snapshot: Snapshot<unknown>;

  private machineConfig: WorkflowMachineConfig = {
    actions: {
      markReviewComplete: ({ event }) => {
        const { group, reviewId = "default" } = event as WorkflowEvent;

        if (!group) {
          return;
        }

        const completeReviews =
          this.state.completeReviews[reviewId] ?? new Set<string>();

        completeReviews.add(group);
        this.setState({
          ...this.state,
          completeReviews: {
            ...this.state.completeReviews,
            [reviewId]: completeReviews,
          },
        });
      },
    },
    guards: {
      isAllReviewGroupsComplete: ({ context, event }) => {
        const review = (context as JsonObject).review as JsonObject | undefined;
        const reviewNode = ((this.workflowConfig as JsonObject).states as
          | Record<string, WorkflowConfigStateNode>
          | undefined)?.review;
        const assignedGroups = review?.assignedGroups ?? reviewNode?.meta?.assignedGroups;
        const { group, reviewId = "default" } = event as WorkflowEvent;

        if (!Array.isArray(assignedGroups)) {
          return false;
        }

        const completeReviews = new Set(
          this.state.completeReviews[reviewId] ?? [],
        );
        if (group) {
          completeReviews.add(group);
        }

        return assignedGroups.every((assignedGroup) =>
          typeof assignedGroup === "string" && completeReviews.has(assignedGroup),
        );
      },
    },
  };

  constructor(workflowConfig: WorkflowMachineInput, machineConfig?: WorkflowMachineConfig) {
    this.workflowConfig = workflowConfig;
    this.state = { completeReviews: {} };

    // Allow for overrides of the machine config, if needed
    this.machineConfig = {
      ...this.machineConfig,
      ...machineConfig,
      actions: {
        ...this.machineConfig?.actions,
        ...machineConfig?.actions,
      },
      guards: {
        ...this.machineConfig?.guards,
        ...machineConfig?.guards,
      },
    };

    this.machine = createMachine(workflowConfig, this.machineConfig);

    const workflow = createActor(this.machine);
    workflow.start();
    this.snapshot = workflow.getPersistedSnapshot();
  }

  trigger(workflowEvent: WorkflowEvent) {
    const workflow = createActor(this.machine, {
      snapshot: this.snapshot,
    });
    workflow.start();
    workflow.send(workflowEvent);

    const snapshot = workflow.getSnapshot();
    this.snapshot = workflow.getPersistedSnapshot();

    return {
      status: snapshot.status,
      value: snapshot.value,
      context: snapshot.context,
      state: this.state,
    };
  }

  getSnapshot() {
    const workflow = createActor(this.machine, {
      snapshot: this.snapshot,
    });
    workflow.start();
    const snapshot = workflow.getSnapshot();

    return {
      status: snapshot.status,
      value: snapshot.value,
      context: snapshot.context,
      state: this.state,
    };
  }

  /** Method to set the state of a workflow, and eventually persist it */
  setState(state: WorkflowState) {
    this.state = state;
  }

  getState() {
    return this.state;
  }
}

