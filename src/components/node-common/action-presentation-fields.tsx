import { Select } from "antd";
import { ActionPresentation, strikeCues } from "@models/skill.types";
import { rolesFor } from "@utils/action-presentation";
import { useNodeOperations } from "@utils/node-operations";
import { NodeField } from "./node-field";
import { NodeInteractive } from "./node-interactive";

const options = (values: readonly string[]) =>
  values.map((value) => ({ value, label: value }));
const selectProps = {
  size: "small",
  allowClear: true,
  placeholder: "Unset",
  style: { width: "100%" },
} as const;

export function ActionPresentationFields({
  id,
  type,
  data,
}: {
  id: string;
  type: string;
  data: ActionPresentation;
}) {
  const { updateNodeData } = useNodeOperations(id);
  const roles = rolesFor(type);
  if (!roles.length) return null;
  return (
    <NodeInteractive>
      <NodeField label="Presentation roles">
        <Select
          {...selectProps}
          aria-label="Presentation roles"
          mode="multiple"
          options={options(roles)}
          value={
            Array.isArray(data.presentation_roles)
              ? data.presentation_roles.filter(
                  (role) => typeof role === "string",
                )
              : []
          }
          onChange={(values) =>
            updateNodeData({
              presentation_roles: values.length ? values : undefined,
            })
          }
        />
      </NodeField>
      {type === "Hit" && (
        <>
          <NodeField label="Strike cue">
            <Select
              {...selectProps}
              aria-label="Strike cue"
              options={options(strikeCues)}
              value={
                typeof data.strike_cue === "string"
                  ? data.strike_cue
                  : undefined
              }
              onChange={(strike_cue) => updateNodeData({ strike_cue })}
            />
          </NodeField>
          <NodeField label="Combo summary">
            <Select
              {...selectProps}
              aria-label="Combo summary"
              options={options(["true", "false"])}
              value={
                typeof data.combo_summary === "boolean"
                  ? String(data.combo_summary)
                  : undefined
              }
              onChange={(value) =>
                updateNodeData({
                  combo_summary:
                    value === undefined ? undefined : value === "true",
                })
              }
            />
          </NodeField>
        </>
      )}
    </NodeInteractive>
  );
}
