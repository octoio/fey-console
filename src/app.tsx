import {
  ConfigProvider,
  theme as antdTheme,
  Space,
  Typography,
  App as AntApp,
  Tabs,
} from "antd";
import React, { useState, useRef, Suspense, lazy } from "react";
import { FileList } from "@components/file-list";
import { FolderSelector } from "@components/folder-selector";
import { LoadingSpinner } from "@components/loading-spinner";
import styled from "@emotion/styled";
import { getDefaultEntityReferences } from "@models/common.types";
import { useSkillStore } from "@store/skill.store";
import { armourProblems } from "@utils/armour-check";
import { balanceTuningProblems } from "@utils/balance-check";
import { scanFolderForEntities } from "@utils/entity-scanner";
import { emptyManaFacts } from "@utils/free-skill-check";
import { passiveProblems } from "@utils/passive-check";
import { prefixProblems } from "@utils/prefix-check";

// Lazy load the heavy SkillEditor component
const SkillEditor = lazy(() =>
  import("@components/skill-editor").then((module) => ({
    default: module.SkillEditor,
  })),
);

const StageEditor = lazy(() =>
  import("@components/stage-editor").then((module) => ({
    default: module.StageEditor,
  })),
);

const PrefabEditor = lazy(() =>
  import("@components/prefab-editor").then((module) => ({
    default: module.PrefabEditor,
  })),
);

const PropertiesEditor = lazy(() =>
  import("@components/properties-editor").then((module) => ({
    default: module.PropertiesEditor,
  })),
);

// Ant Design custom theme configuration
const theme = {
  token: {
    colorPrimary: "#3f51b5",
    colorSecondary: "#f50057",
  },
  algorithm: antdTheme.defaultAlgorithm,
};

const AppContainer = styled(Space)`
  width: 100%;
  padding: 16px;
`;

const HeaderContainer = styled(Space)`
  width: 100%;
  justify-content: space-between;
`;

// Publish a folder handle only together with the facts scanned from that handle.
const emptyFolder = {
  id: 0,
  directoryHandle: null,
  entityReferences: getDefaultEntityReferences(),
  files: [],
  shellStatuses: [],
};

type ScannedFolder = Pick<Awaited<ReturnType<typeof scanFolderForEntities>>, "files" | "shellStatuses"> & {
  id: number;
  directoryHandle: FileSystemDirectoryHandle | null;
  entityReferences: ReturnType<typeof getDefaultEntityReferences>;
};

const AppContent: React.FC = () => {
  const { notification } = AntApp.useApp();
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [folder, setFolder] = useState<ScannedFolder>(emptyFolder);
  const { directoryHandle, entityReferences, files, shellStatuses } = folder;
  const scanId = useRef(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<string>("1");

  const handleFolderSelect = async (
    folderPath: string,
    dirHandle: FileSystemDirectoryHandle | null,
  ) => {
    const id = ++scanId.current;
    setSelectedFolder(folderPath);
    setFolder(emptyFolder);
    useSkillStore.setState({ dominateStatuses: [], comboFiles: [], projectiles: [], damageTicks: {}, manaFacts: emptyManaFacts() });
    setLoading(!!dirHandle);
    if (!dirHandle) return;
    try {
      const result = await scanFolderForEntities(folderPath, dirHandle);
      if (id !== scanId.current) return;
      useSkillStore.getState().setManaFacts(result.manaFacts);
      useSkillStore.getState().setStatusDurations(result.statusDurations);
      useSkillStore.setState({ dominateStatuses: result.dominateStatuses, comboFiles: result.comboFiles, projectiles: result.projectiles, damageTicks: result.damageTicks });
      if (result.releaseProblems.length)
        notification.warning({ message: "Invalid release shortcuts", description: result.releaseProblems.join("\n") });
      const facts = result.armourFacts;
      const balanceProblems = [
        ...result.balanceProblems,
        ...armourProblems(facts),
        ...prefixProblems(facts),
        ...passiveProblems(facts),
        ...(facts.balance !== undefined && facts.tuning
          ? balanceTuningProblems(facts.balance, facts.tuning)
          : []),
      ];
      if (balanceProblems.length > 0)
        notification.warning({ message: "Balance data refused by fey-data", description: balanceProblems.join("\n") });
      if (result.blockProblems.length > 0)
        notification.warning({ message: "Block data refused by fey-data", description: result.blockProblems.join("\n") });
      setFolder({
        id,
        directoryHandle: dirHandle,
        entityReferences: result.entities,
        files: result.files,
        shellStatuses: result.shellStatuses,
      });
      setLoading(false);

      notification.success({
        message: "Entities Loaded",
        description: `Successfully loaded ${result.files.length} files from ${folderPath}`,
      });
    } catch (error) {
      if (id !== scanId.current) return;
      setLoading(false);
      notification.error({
        message: "Error Loading Entities",
        description: String(error),
      });
    }
  };

  const tabItems = [
    {
      key: "1",
      label: "Load Files",
      children: (
        <FolderSelector
          onFolderSelect={handleFolderSelect}
          selectedFolder={selectedFolder}
          loading={loading}
        />
      ),
    },
    {
      key: "2",
      label: "File List",
      children: <FileList files={files} />,
    },
    {
      key: "3",
      label: "Skill Editor",
      children: (
        <Suspense fallback={<LoadingSpinner tip="Loading Skill Editor..." />}>
          <SkillEditor
            entityReferences={entityReferences}
            files={files}
            directoryHandle={directoryHandle}
          />
        </Suspense>
      ),
    },
    {
      key: "4",
      label: "Stage Editor",
      children: (
        <Suspense fallback={<LoadingSpinner tip="Loading Stage Editor..." />}>
          <StageEditor
            entityReferences={entityReferences}
            files={files}
            directoryHandle={directoryHandle}
          />
        </Suspense>
      ),
    },
    {
      key: "5",
      label: "Room Prefab Editor",
      children: (
        <Suspense fallback={<LoadingSpinner tip="Loading Prefab Editor..." />}>
          <PrefabEditor files={files} directoryHandle={directoryHandle} />
        </Suspense>
      ),
    },
    {
      key: "6",
      label: "Properties Editor",
      children: (
        <Suspense fallback={<LoadingSpinner tip="Loading Properties Editor..." />}>
          <PropertiesEditor
            key={folder.id}
            shellStatuses={shellStatuses}
            entityReferences={entityReferences}
            files={files}
            directoryHandle={directoryHandle}
          />
        </Suspense>
      ),
    },
  ];

  return (
    <AppContainer direction="vertical">
      <HeaderContainer>
        <Typography.Title level={4}>Skill Editor</Typography.Title>
      </HeaderContainer>

      <Tabs activeKey={activeTab} onChange={setActiveTab} items={tabItems} />
    </AppContainer>
  );
};

export const App: React.FC = () => {
  return (
    <ConfigProvider theme={theme}>
      <AntApp>
        <AppContent />
      </AntApp>
    </ConfigProvider>
  );
};
