import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useSkillStore } from "@store/skill.store";
import { fileUtils } from "@utils/file-utils";
import { skillSaveProblem } from "@utils/release-status";

export const useFileOperations = (
  directoryHandle: FileSystemDirectoryHandle | null,
  jsonInput: string,
  setSuccess: (message: string | null) => void,
  setError: (message: string | null) => void,
  invalidateDraft?: () => void,
) => {
  const { importFromJson, comboFiles, dominateStatuses = [] } = useSkillStore();
  const [selectedFile, setSelectedFile] = useState("");
  const [destinationFile, setDestinationFile] = useState("");

  const fileRevision = useRef(0);

  const resetFile = useCallback(() => {
    fileRevision.current++;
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

  const handleLoadFromFile = async (filePath: string) => {
    resetFile();
    const request = fileRevision.current;
    invalidateDraft?.();
    if (!directoryHandle) return;
    try {
      const content = await fileUtils.readFile(directoryHandle, filePath);
      if (request !== fileRevision.current) return;
      if (!importFromJson(content)) throw new Error("Invalid skill graph");

      setSelectedFile(filePath);
      invalidateDraft?.();
      setSuccess(`Successfully loaded JSON from ${filePath}.`);
    } catch {
      if (request !== fileRevision.current) return;
      invalidateDraft?.();
      setError(`Failed to load JSON from file: ${filePath}`);
    }
  };

  const handleSaveToFile = async () => {
    const request = fileRevision.current;
    const filePath = destinationFile || selectedFile;
    if (!jsonInput || !filePath) return;

    let dirHandle = directoryHandle;
    if (!dirHandle) {
      dirHandle = await fileUtils.requestDirectoryHandle();
      if (!dirHandle || request !== fileRevision.current) return;
    }

    try {
      const problem = await skillSaveProblem(dirHandle, filePath, jsonInput, dominateStatuses, comboFiles);
      if (request !== fileRevision.current) return;
      if (problem) {
        setSuccess(null);
        setError(problem);
        return;
      }
      await fileUtils.writeFile(dirHandle, filePath, jsonInput);
      if (request !== fileRevision.current) return;
      setSuccess(`Successfully wrote JSON to ${filePath}.`);
    } catch (err) {
      if (request !== fileRevision.current) return;
      setError(`Failed to save JSON to file: ${filePath}`);
    }
  };

  return {
    resetFile,
    selectedFile,
    setSelectedFile,
    destinationFile,
    setDestinationFile,
    handleLoadFromFile,
    handleSaveToFile,
  };
};
