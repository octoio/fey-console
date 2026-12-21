import { useCallback, useLayoutEffect, useState } from "react";
import { useSkillStore } from "@store/skill.store";

export type DraftState = "manual" | "exported" | "stale";
type SkillState = ReturnType<typeof useSkillStore.getState>;

// React Flow also replaces nodes and edges for selection and measurement.
// Only action data, horizontal ordering, connections and skill fields affect export.
function exportChanged(next: SkillState, previous: SkillState) {
  return (
    next.skillData !== previous.skillData ||
    next.nodes.length !== previous.nodes.length ||
    next.edges.length !== previous.edges.length ||
    next.nodes.some((node, index) => {
      const old = previous.nodes[index];
      return (
        node.id !== old.id ||
        node.data !== old.data ||
        node.position.x !== old.position.x
      );
    }) ||
    next.edges.some((edge, index) => {
      const old = previous.edges[index];
      return edge.source !== old.source || edge.target !== old.target;
    })
  );
}

export const useJsonOperations = () => {
  const { exportToJson, importFromJson } = useSkillStore();
  const [jsonInput, setJsonInput] = useState("");
  const [draft, setDraft] = useState<DraftState>("manual");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const invalidateDraft = useCallback(() => {
    setDraft("stale");
    setError(null);
    setSuccess(null);
  }, []);

  useLayoutEffect(() => {
    if (draft !== "exported") return;
    return useSkillStore.subscribe((next, previous) => {
      if (exportChanged(next, previous)) invalidateDraft();
    });
  }, [draft, invalidateDraft]);

  const handleExport = () => {
    try {
      const json = exportToJson();
      setJsonInput(json);
      setDraft("exported");
      setSuccess("JSON exported successfully.");
      setError(null);
    } catch (e) {
      setDraft("stale");
      setError(
        "Failed to export JSON: " +
          (e instanceof Error ? e.message : String(e)),
      );
      setSuccess(null);
    }
  };

  const handleImport = () => {
    try {
      if (!importFromJson(jsonInput)) throw new Error("Invalid skill graph");
      setDraft("manual");
      setSuccess("JSON imported successfully.");
      setError(null);
      return true;
    } catch (e) {
      setDraft("stale");
      setError(
        "Failed to import JSON: " +
          (e instanceof Error ? e.message : String(e)),
      );
      setSuccess(null);
      return false;
    }
  };

  const handleInputChange = (value: string | undefined) => {
    setJsonInput(value || "");
    setDraft("manual");
    setError(null);
    setSuccess(null);
  };

  return {
    jsonInput,
    draft,
    invalidateDraft,
    setJsonInput,
    error,
    setError,
    success,
    setSuccess,
    handleExport,
    handleImport,
    handleInputChange,
  };
};
