import { useCallback, useState } from "react";
import { useSkillStore } from "@store/skill.store";

export const useJsonOperations = () => {
  const { exportToJson, importFromJson } = useSkillStore();
  const [jsonInput, setJsonInput] = useState("");
  const [draftStale, setDraftStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const invalidateDraft = useCallback(() => {
    setDraftStale(true);
    setError(null);
    setSuccess(null);
  }, []);

  const handleExport = () => {
    try {
      const json = exportToJson();
      setJsonInput(json);
      setDraftStale(false);
      setSuccess("JSON exported successfully.");
      setError(null);
    } catch (e) {
      setDraftStale(true);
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
      setSuccess("JSON imported successfully.");
      setError(null);
      return true;
    } catch (e) {
      setDraftStale(true);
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
    setDraftStale(false);
    setError(null);
    setSuccess(null);
  };

  return {
    jsonInput,
    draftStale,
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
