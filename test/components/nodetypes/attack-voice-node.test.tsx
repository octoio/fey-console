import React from "react";
import { describe, it, expect } from "vitest";
import { vi } from "vitest";
import { AttackVoiceNode } from "@components/nodetypes/attack-voice-node";
import { SkillActionNodeType } from "@models/skill.types";
import { render, screen } from "@testing-library/react";

vi.mock("@components/node-common", () => ({
  createNodeComponent: ({
    nodeType,
    renderContent,
  }: {
    nodeType: string;
    renderContent: (props: Record<string, unknown>) => React.ReactNode;
  }) => {
    const MockedComponent = (props: Record<string, unknown>) => (
      <div data-testid="attack-voice-node" data-node-type={nodeType}>
        {renderContent(props)}
      </div>
    );
    return MockedComponent;
  },
  NODE_COLORS: { LIGHT_YELLOW_BG: "#fffbe6", YELLOW_BORDER: "#ffe58f" },
  NodeField: ({
    label,
    children,
  }: {
    label: string;
    children: React.ReactNode;
  }) => (
    <div>
      <label>{label}</label>
      {children}
    </div>
  ),
}));

describe("AttackVoiceNode", () => {
  it("is the AttackVoice node type and says whose voice it plays", () => {
    render(<AttackVoiceNode {...({} as React.ComponentProps<typeof AttackVoiceNode>)} />);
    expect(screen.getByTestId("attack-voice-node")).toHaveAttribute(
      "data-node-type",
      SkillActionNodeType.AttackVoice,
    );
    expect(screen.getByText(/attack sound of the caster/)).toBeInTheDocument();
  });
});
