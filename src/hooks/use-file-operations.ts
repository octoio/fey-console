import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { DraftState } from "@hooks/use-json-operations";
import { useSkillStore } from "@store/skill.store";
import { scanFolderForEntities } from "@utils/entity-scanner";
import { fileUtils } from "@utils/file-utils";
import { skillSaveProblem } from "@utils/release-status";

export const useFileOperations = (
  directoryHandle: FileSystemDirectoryHandle | null,
  jsonInput: string,
  setSuccess: (message: string | null) => void,
  setError: (message: string | null) => void,
  invalidateDraft?: () => void,
  draft: DraftState = "exported",
) => {
  const { importFromJson, comboFiles, projectiles, dominateStatuses, manaFacts, loadedStrikeId } = useSkillStore();
  const [loadedFile, setSelectedFile] = useState("");
  const [destinationFile, setDestinationFile] = useState("");

  const fileRevision = useRef(0);
  const [saving, setSaving] = useState(false);
  const pendingSave = useRef<AbortController | null>(null);
  // The loaded path belongs to the graph. A manual copy needs an explicit destination.
  const selectedFile = draft === "manual" ? "" : loadedFile;
  const filePath = destinationFile || selectedFile;

  // Cancel validation on edits. A write already in progress still owns the lock until close.
  useLayoutEffect(
    () => () => pendingSave.current?.abort(),
    [jsonInput, filePath],
  );

  const resetFile = useCallback(() => {
    fileRevision.current++;
    pendingSave.current?.abort();
    setSelectedFile("");
    setDestinationFile("");
  }, []);

  useLayoutEffect(() => {
    resetFile();
    invalidateDraft?.();
    return () => {
      fileRevision.current++;
    };
  }, [directoryHandle, resetFile, invalidateDraft]);

  const handleLoadFromFile = async (loadPath: string) => {
    resetFile();
    const request = fileRevision.current;
    invalidateDraft?.();
    if (!directoryHandle) return;
    try {
      const content = await fileUtils.readFile(directoryHandle, loadPath);
      if (request !== fileRevision.current) return;
      if (!importFromJson(content)) throw new Error("Invalid skill graph");

      setSelectedFile(loadPath);
      invalidateDraft?.();
      setSuccess(`Successfully loaded JSON from ${loadPath}.`);
    } catch {
      if (request !== fileRevision.current) return;
      invalidateDraft?.();
      setError(`Failed to load JSON from file: ${loadPath}`);
    }
  };

  const handleSaveToFile = async () => {
    if (!jsonInput || !filePath || pendingSave.current) return;
    const request = new AbortController();
    pendingSave.current = request;
    setSaving(true);
    try {
      const dirHandle =
        directoryHandle ?? (await fileUtils.requestDirectoryHandle());
      if (!dirHandle || request.signal.aborted) return;
      const facts = directoryHandle
        ? { comboFiles, projectiles, dominateStatuses, manaFacts }
        : await scanFolderForEntities(dirHandle.name, dirHandle);
      if (request.signal.aborted) return;
      const problem = await skillSaveProblem(
        dirHandle, filePath, jsonInput, facts.dominateStatuses, facts.comboFiles, facts.projectiles, facts.manaFacts, loadedStrikeId,
      );
      if (request.signal.aborted) return;
      if (problem) {
        setSuccess(null);
        setError(problem);
        return;
      }
      await fileUtils.writeFile(dirHandle, filePath, jsonInput);
      if (request.signal.aborted) return;
      setSuccess(`Successfully wrote JSON to ${filePath}.`);
    } catch {
      if (request.signal.aborted) return;
      setError(`Failed to save JSON to file: ${filePath}`);
    } finally {
      pendingSave.current = null;
      setSaving(false);
    }
  };

  return {
    saving,
    resetFile,
    selectedFile,
    setSelectedFile,
    destinationFile,
    setDestinationFile,
    handleLoadFromFile,
    handleSaveToFile,
  };
};
