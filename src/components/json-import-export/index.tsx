import { Alert } from "antd";
import React from "react";
import { StyledCard } from "@components/common/styled-components";
import styled from "@emotion/styled";
import { useFileOperations } from "@hooks/use-file-operations";
import { useJsonOperations } from "@hooks/use-json-operations";
import { useSkillStore } from "@store/skill.store";
import { weaponWarning } from "@utils/action-presentation";
import { FileInfo } from "@utils/entity-scanner";
import { FileSaver } from "./file-saver";
import { FileSelector } from "./file-selector";
import { ImportExportControls } from "./import-export-controls";
import { JsonEditor } from "./json-editor";
import { StatusMessages } from "./status-messages";

const Container = styled.div`
  padding: 16px;
`;

interface JsonImportExportProps {
  files: FileInfo[];
  directoryHandle: FileSystemDirectoryHandle | null;
}

export const JsonImportExport: React.FC<JsonImportExportProps> = ({
  files,
  directoryHandle,
}) => {
  const {
    jsonInput,
    draft,
    invalidateDraft,
    handleInputChange,
    handleExport,
    handleImport,
    error,
    success,
    setError,
    setSuccess,
  } = useJsonOperations();

  const canCheckWeapons = useSkillStore((state) => state.manaFacts.weaponScanComplete);

  // A stale draft stays visible for editing only.
  const activeInput = draft === "stale" ? "" : jsonInput;
  const {
    saving,
    selectedFile,
    resetFile,
    destinationFile,
    setDestinationFile,
    handleLoadFromFile,
    handleSaveToFile,
  } = useFileOperations(
    directoryHandle,
    activeInput,
    setSuccess,
    setError,
    invalidateDraft,
    draft,
  );

  return (
    <Container>
      <StyledCard>
        <ImportExportControls
          handleExport={handleExport}
          handleImport={() => {
            if (activeInput && handleImport()) resetFile();
          }}
          jsonInput={activeInput}
        />

        {!canCheckWeapons && <Alert type="warning" message={weaponWarning} showIcon />}
        <StatusMessages error={error} success={success} />

        <FileSelector
          files={files}
          selectedFile={selectedFile}
          onFileSelect={handleLoadFromFile}
        />

        <JsonEditor value={jsonInput} onChange={handleInputChange} />

        <FileSaver
          destinationFile={destinationFile}
          selectedFile={selectedFile}
          onChange={setDestinationFile}
          onSave={handleSaveToFile}
          disabled={!activeInput || saving}
        />
      </StyledCard>
    </Container>
  );
};
