import React from "react";
import { describe, it, expect, vi } from "vitest";
import { CleanseNode } from "@components/nodetypes/cleanse-node";
import { EffectTargetMechanicType } from "@models/effect.types";
import { SkillActionNodeType } from "@models/skill.types";
import { fireEvent, render, screen } from "@testing-library/react";

const updateNodeData = vi.fn();
vi.mock("@utils/node-operations", () => ({
  useNodeOperations: () => ({ updateNodeData }),
}));

vi.mock("@components/node-common", () => ({
  createNodeComponent: ({
    nodeType,
    renderContent,
  }: {
    nodeType: string;
    renderContent: (props: Record<string, unknown>) => React.ReactNode;
  }) => {
    const MockedComponent = (props: Record<string, unknown>) => (
      <div data-testid="cleanse-node" data-node-type={nodeType}>
        {renderContent(props)}
      </div>
    );
    return MockedComponent;
  },
  NODE_COLORS: { LIGHT_BLUE_BG: "#e6f7ff", BLUE_BORDER: "#91d5ff" },
  TargetMechanicEditor: ({
    target,
    targetMechanic,
    onTargetChange,
  }: {
    target: string;
    targetMechanic: { type: string };
    onTargetChange: (t: string) => void;
  }) => (
    <div>
      <span data-testid="target">{target}</span>
      <span data-testid="mechanic">{targetMechanic.type}</span>
      <button onClick={() => onTargetChange("Self")}>to self</button>
    </div>
  ),
}));

describe("CleanseNode", () => {
  const props = {
    id: "n1",
    data: {
      name: "Cleanse",
      target: "Ally",
      target_mechanic: { type: EffectTargetMechanicType.Selected },
    },
  } as unknown as React.ComponentProps<typeof CleanseNode>;

  it("is the Cleanse node type and edits its target and mechanic", () => {
    render(<CleanseNode {...props} />);
    expect(screen.getByTestId("cleanse-node")).toHaveAttribute(
      "data-node-type",
      SkillActionNodeType.Cleanse,
    );
    expect(screen.getByTestId("target")).toHaveTextContent("Ally");
    expect(screen.getByTestId("mechanic")).toHaveTextContent("Selected");
    fireEvent.click(screen.getByText("to self"));
    expect(updateNodeData).toHaveBeenCalledWith({ target: "Self" });
  });
});
