import React from "react";
import { StyledCard } from "@components/common/styled-components";
import styled from "@emotion/styled";
import { useFileOperations } from "@hooks/use-file-operations";
import { useJsonOperations } from "@hooks/use-json-operations";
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
    draftStale,
    invalidateDraft,
    handleInputChange,
    handleExport,
    handleImport,
    error,
    success,
    setError,
    setSuccess,
  } = useJsonOperations();

  // A stale draft stays visible for editing only.
  const activeInput = draftStale ? "" : jsonInput;
  const {
    saving,
    selectedFile,
    setSelectedFile,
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

        <StatusMessages error={error} success={success} />

        <FileSelector
          files={files}
          selectedFile={selectedFile}
          onFileSelect={handleLoadFromFile}
        />

        <JsonEditor
          value={jsonInput}
          onChange={(value) => {
            // Editing a stale draft starts a manual copy. Keep any explicit Save As path.
            if (draftStale) setSelectedFile("");
            handleInputChange(value);
          }}
        />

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
