import { App as AntApp, Button, Empty, Select, Space, Typography } from "antd";
import React, { useEffect, useRef, useState } from "react";
import { serializeDefinition } from "@components/stage-editor/stage-file-utils";
import { Sound, audioProblem, kindSoundsProblem } from "@models/audio.types";
import { Character, characterPresentationProblem, modelKeyProblem } from "@models/character.types";
import { EntityReferences, EntityType } from "@models/common.types";
import { Curse, ShellStatus, curseRankError } from "@models/curse.types";
import { drainProblem, Quest, QuestDifficulty, questActionProblem } from "@models/quest.types";
import { Stat } from "@models/stat.types";
import { Status, StatusEntityDefinition } from "@models/status.types";
import { useSkillStore } from "@store/skill.store";
import { FileInfo } from "@utils/entity-scanner";
import { fileUtils } from "@utils/file-utils";
import { CharacterForm } from "./character-form";
import { CurseForm } from "./curse-form";
import { DifficultyForm } from "./difficulty-form";
import { PROPERTIES_TYPES, PropertiesDefinition, checkStatusSave, parsePropertiesFile } from "./properties-file";
import { QuestForm } from "./quest-form";
import { SoundForm } from "./sound-form";
import { StatForm } from "./stat-form";
import { StatusForm } from "./status-form";

const { Text } = Typography;

function checkDestination(path: string, text: string, definition: PropertiesDefinition, original?: string) {
  const current = JSON.parse(text);
  const checkContents = definition.type === EntityType.Status || definition.type === EntityType.Character;
  if (current?.type !== definition.type || current.id !== definition.id || (checkContents && text !== original))
    throw new Error(`${path} changed. Reopen the file before saving.`);
}

interface PropertiesEditorProps {
  entityReferences: EntityReferences;
  shellStatuses: ShellStatus[];
  files: FileInfo[];
  directoryHandle: FileSystemDirectoryHandle | null;
}

export const PropertiesEditor: React.FC<PropertiesEditorProps> = ({
  entityReferences,
  shellStatuses,
  files,
  directoryHandle,
}) => {
  const { notification } = AntApp.useApp();
  const setEntityReferences = useSkillStore((state) => state.setEntityReferences);
  const [definition, setDefinition] = useState<PropertiesDefinition | null>(null);

  const [path, setPath] = useState<string | null>(null);
  const [shields, setShields] = useState(shellStatuses);
  const request = useRef(0);
  const [snapshot, setSnapshot] = useState<{ text: string; definition: PropertiesDefinition }>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPath(null);
    setSaving(false);
    setDefinition(null);
    return () => { request.current++; };
  }, [directoryHandle]);

  useEffect(() => setShields(shellStatuses), [shellStatuses]);

  // EntityReferenceSelect reads references from the shared store
  useEffect(() => {
    setEntityReferences(entityReferences);
  }, [entityReferences, setEntityReferences]);

  const propertiesFiles = files.filter(
    (file) => file.entityType && PROPERTIES_TYPES.includes(file.entityType),
  );

  const load = async (filePath: string) => {
    if (!directoryHandle) return;
    const id = ++request.current;
    setPath(filePath);
    setDefinition(null);
    try {
      const text = await fileUtils.readFile(directoryHandle, filePath);
      if (id !== request.current) return;
      const loaded = parsePropertiesFile(text);
      setDefinition(loaded);
      setSnapshot({ text, definition: loaded });
    } catch (error) {
      if (id !== request.current) return;
      setPath(null);
      notification.error({ message: "Failed to load file", description: String(error) });
    }
  };

  const invalidRank = definition?.type === EntityType.Curse &&
    (definition.entity as Curse).ranks.some((rank) => curseRankError(rank, shields));

  const save = async () => {
    if (!definition || !directoryHandle || !path || invalidRank || saving) return;
    const id = request.current;
    setSaving(true);
    try {
      if (definition.type === EntityType.Quest) {
        const { root } = definition.entity as Quest;
        const problem = drainProblem(root) ?? questActionProblem(root);
        if (problem) throw new Error(problem);
      }
      if (definition.type === EntityType.Character) {
        const { model_key, step_body } = definition.entity as Character;
        const problem = modelKeyProblem(model_key) ?? audioProblem("step_body", step_body)
          ?? characterPresentationProblem(definition.entity as Character);
        if (problem) throw new Error(problem);
      }
      if (definition.type === EntityType.Sound) {
        const sound = definition.entity as Sound;
        const problem = audioProblem("family", sound.family) ?? kindSoundsProblem(sound);
        if (problem) throw new Error(problem);
      }
      const shield = definition.type === EntityType.Status
        ? await checkStatusSave(directoryHandle, files, path, definition as StatusEntityDefinition)
        : undefined;
      if (id !== request.current) return;
      const text = await fileUtils.readFile(directoryHandle, path);
      if (id !== request.current) return;
      checkDestination(path, text, definition, snapshot?.text);
      const saved = serializeDefinition(definition);
      await fileUtils.writeFile(directoryHandle, path, saved);
      if (id !== request.current) return;
      setSnapshot({ text: saved, definition });
      if (definition.type === EntityType.Status) {
        setShields((previous) => {
          const others = previous.filter((s) => s.reference.id !== definition.id);
          return shield ? [...others, shield] : others;
        });
      }
      notification.success({ message: `Saved ${definition.key}` });
    } catch (error) {
      if (id === request.current)
        notification.error({ message: "Failed to save file", description: String(error) });
    } finally {
      if (id === request.current) setSaving(false);
    }
  };

  // The entity types are told apart by the file's own type; the forms change `entity` only
  const form = () => {
    if (!definition) return null;
    const setEntity = (entity: PropertiesDefinition["entity"]) =>
      setDefinition({ ...definition, entity } as PropertiesDefinition);
    switch (definition.type) {
      case EntityType.QuestDifficulty:
        return <DifficultyForm entity={definition.entity as QuestDifficulty} onChange={setEntity} />;
      case EntityType.Quest:
        return <QuestForm entity={definition.entity as Quest} onChange={setEntity} />;
      case EntityType.Sound:
        return <SoundForm entity={definition.entity as Sound} onChange={setEntity} />;
      case EntityType.Stat:
        return <StatForm entity={definition.entity as Stat} onChange={setEntity} />;
      case EntityType.Status:
        return <StatusForm entity={definition.entity as Status} saved={snapshot?.definition.entity as Status} onChange={setEntity} />;
      case EntityType.Curse:
        return <CurseForm shellStatuses={shields} entity={definition.entity as Curse} onChange={setEntity} />;
      default:
        return <CharacterForm entity={definition.entity as Character} onChange={setEntity} />;
    }
  };

  return (
    <Space direction="vertical" style={{ width: "100%" }}>
      <Space>
        <Select
          showSearch
          style={{ width: 320 }}
          placeholder="Open an entity file"
          aria-label="Properties file"
          disabled={!directoryHandle || saving}
          value={path}
          onChange={load}
          options={propertiesFiles.map((file) => ({
            value: file.path,
            label: `${file.name}`,
          }))}
        />
        <Button type="primary" disabled={!definition || invalidRank || saving} onClick={save}>
          Save
        </Button>
      </Space>
      {definition ? (
        <>
          <Text strong>{`${definition.type} ${definition.key}`}</Text>
          {form()}
        </>
      ) : (
        <Empty description="Load a folder, then open a file" />
      )}
    </Space>
  );
};
