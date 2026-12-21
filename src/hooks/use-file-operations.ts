import { useRef, useState } from "react";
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
  const { importFromJson, dominateStatuses = [] } = useSkillStore();
  const [selectedFile, setSelectedFile] = useState("");
  const [destinationFile, setDestinationFile] = useState("");

  const latestLoad = useRef(0);

  const handleLoadFromFile = async (filePath: string) => {
    const request = ++latestLoad.current;
    setSelectedFile("");
    setDestinationFile("");
    invalidateDraft?.();
    if (!directoryHandle) return;
    try {
      const content = await fileUtils.readFile(directoryHandle, filePath);
      if (request !== latestLoad.current) return;
      // The store catches import errors internally. Only target a newly installed graph.
      const previousNodes = useSkillStore.getState().nodes;
      importFromJson(content);
      if (useSkillStore.getState().nodes === previousNodes)
        throw new Error("No graph loaded");

      setSelectedFile(filePath);
      invalidateDraft?.();
      setSuccess(`Successfully loaded JSON from ${filePath}.`);
    } catch {
      if (request !== latestLoad.current) return;
      invalidateDraft?.();
      setError(`Failed to load JSON from file: ${filePath}`);
    }
  };

  const handleSaveToFile = async () => {
    if (!jsonInput) return;

    let dirHandle = directoryHandle;
    if (!dirHandle) {
      dirHandle = await fileUtils.requestDirectoryHandle();
      if (!dirHandle) return;
    }

    const filePath = destinationFile || selectedFile;
    if (!filePath) return;

    try {
      const problem = await skillSaveProblem(dirHandle, filePath, jsonInput, dominateStatuses);
      if (problem) {
        setSuccess(null);
        setError(problem);
        return;
      }
      await fileUtils.writeFile(dirHandle, filePath, jsonInput);
      setSuccess(`Successfully wrote JSON to ${filePath}.`);
    } catch (err) {
      setError(`Failed to save JSON to file: ${filePath}`);
    }
  };

  return {
    selectedFile,
    setSelectedFile,
    destinationFile,
    setDestinationFile,
    handleLoadFromFile,
    handleSaveToFile,
  };
};
