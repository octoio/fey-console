import { NodeProps, ReactFlowProvider } from "reactflow";
import { expect, it } from "vitest";
import { ActionPresentationFields } from "@components/node-common/action-presentation-fields";
import { BubbleNode } from "@components/nodetypes/bubble-node";
import { useSkillStore } from "@store/skill.store";
import { fireEvent, render, screen } from "@testing-library/react";

function Action() {
  const { id, data } = useSkillStore((state) => state.nodes[0]);
  return data.type === "Bubble" ? (
    <ReactFlowProvider>
      <BubbleNode {...({ id, data } as NodeProps)} />
    </ReactFlowProvider>
  ) : (
    <ActionPresentationFields id={id} type={data.type} data={data} />
  );
}

async function choose(name: string, value: string) {
  fireEvent.mouseDown(screen.getByRole("combobox", { name }));
  fireEvent.click(
    await screen.findByText(value, {
      selector: ".ant-select-item-option-content",
    }),
  );
}

const store = useSkillStore.getState;
it("edits a loaded Bubble without adding Hit fields or replacing its payload", async () => {
  const bubble = {
    type: "Bubble",
    name: "Ward",
    duration: 2,
    radius: 3,
    future: 4,
  };
  store().importFromJson(
    JSON.stringify({
      entity: { target_type: "Position", execution_root: bubble },
    }),
  );
  const { unmount } = render(<Action />);
  expect(screen.getAllByRole("combobox")).toHaveLength(1);
  fireEvent.change(screen.getByLabelText("radius"), { target: { value: "5" } });
  await choose("Presentation roles", "Preview");
  unmount();
  expect(JSON.parse(store().exportToJson()).entity.execution_root).toEqual({
    ...bubble,
    radius: 5,
    presentation_roles: ["Preview"],
  });
});

it("selects multiple Hit roles and distinguishes explicit false from unset", async () => {
  const hit = {
    type: "Hit",
    name: "Wave",
    hit_effect: { target_mechanic: { type: "Rectangle", width: 1, height: 2 } },
  };
  store().importFromJson(
    JSON.stringify({
      entity: { attack_timing: { type: "Strike" }, hit_delay: 0.1, target_type: "Position", execution_root: hit },
    }),
  );
  const { unmount } = render(<Action />);
  await choose("Combo summary", "false");
  expect(store().nodes[0].data.combo_summary).toBe(false);
  fireEvent.mouseDown(document.querySelector(".ant-select-clear")!);
  await choose("Strike cue", "RepeatsOnly");
  await choose("Presentation roles", "Preview");
  fireEvent.click(
    await screen.findByText("FlightLine", {
      selector: ".ant-select-item-option-content",
    }),
  );
  unmount();
  expect(JSON.parse(store().exportToJson()).entity.execution_root).toEqual({
    ...hit,
    strike_cue: "RepeatsOnly",
    presentation_roles: ["Preview", "FlightLine"],
  });
});
