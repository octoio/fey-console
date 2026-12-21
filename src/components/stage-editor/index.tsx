import {
  Alert,
  App as AntApp,
  Button,
  Card,
  Divider,
  Empty,
  Input,
  Select,
  Space,
  Typography,
} from "antd";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { EntityReferenceSelect } from "@components/common/entity-reference-select";
import { FlagField } from "@components/properties-editor/fields";
import {
  AnchorEntityDefinition,
  AnchorType,
  canBind,
  createDefaultAnchor,
} from "@models/anchor.types";
import { EntityReferences, EntityType } from "@models/common.types";
import { createDefaultGeneratorSpec } from "@models/generator.types";
import { RoomPrefab, RoomPrefabEntityDefinition } from "@models/roomprefab.types";
import {
  createDefaultObstacle,
  createDefaultGate,
  ALL_STAGE_THEMES,
  createDefaultStage,
  Gate,
  GroundZone,
  Obstacle,
  StageEntityDefinition,
  StageTheme,
} from "@models/stage.types";
import { useSkillStore } from "@store/skill.store";
import { FileInfo } from "@utils/entity-scanner";
import { fileUtils } from "@utils/file-utils";
import { bindingProblems } from "@utils/mapgen-check";
import { AnchorCard } from "./anchor-card";
import { MetadataInput } from "./field-inputs";
import { GateCard } from "./gate-card";
import { GeneratorCard } from "./generator-card";
import { GroundCard } from "./ground-card";
import { groundSpanProblem } from "./ground-span";
import { ObstacleCard } from "./obstacle-card";
import {
  createAnchorDefinition,
  createStageDefinition,
  entityFileName,
  entityFilePath,
  lightingSources,
  prepareStageWrites,
  readIfPresent,
  referenceOf,
  serializeDefinition,
  validateAnchor,
} from "./stage-file-utils";
import { stageLookProblems } from "./stage-look";
import { StageLookCard } from "./stage-look-card";

const { Text } = Typography;

interface StageEditorProps {
  entityReferences: EntityReferences;
  files: FileInfo[];
  directoryHandle: FileSystemDirectoryHandle | null;
}

export const StageEditor: React.FC<StageEditorProps> = ({
  entityReferences,
  files,
  directoryHandle,
}) => {
  const { notification } = AntApp.useApp();
  const setEntityReferences = useSkillStore(
    (state) => state.setEntityReferences,
  );

  const [stageDefinition, setStageDefinition] =
    useState<StageEntityDefinition | null>(null);
  const [anchorDefinitions, setAnchorDefinitions] = useState<
    AnchorEntityDefinition[]
  >([]);
  // Only paths loaded successfully or written by this selection may be overwritten.
  const [savedPaths, setSavedPaths] = useState<Map<string, string>>(new Map());
  const [prefabs, setPrefabs] = useState<Map<string, RoomPrefab>>(
    new Map(),
  );
  const [newStageKey, setNewStageKey] = useState("");
  const [newAnchorKey, setNewAnchorKey] = useState("");
  const [newAnchorType, setNewAnchorType] = useState<AnchorType>(
    AnchorType.Zone,
  );

  // EntityReferenceSelect reads references from the shared store
  useEffect(() => {
    setEntityReferences(entityReferences);
  }, [entityReferences, setEntityReferences]);

  // Load generator kinds and slots, to check the prefabs a spec names
  useEffect(() => {
    if (!directoryHandle) return;
    let cancelled = false;
    (async () => {
      const loaded = new Map<string, RoomPrefab>();
      for (const file of files.filter(
        (f) => f.entityType === EntityType.RoomPrefab,
      )) {
        try {
          const def: RoomPrefabEntityDefinition = JSON.parse(
            await fileUtils.readFile(directoryHandle, file.path),
          );
          loaded.set(def.key, def.entity);
        } catch {
          // an unreadable prefab counts as unknown
        }
      }
      if (!cancelled) setPrefabs(loaded);
    })();
    return () => {
      cancelled = true;
    };
  }, [files, directoryHandle]);

  const stageFiles = files.filter(
    (file) => file.entityType === EntityType.Stage,
  );

  const stage = stageDefinition?.entity;
  const spanProblem = groundSpanProblem(stage?.ground);
  const problems = stageLookProblems(stage?.look);
  stage?.gates?.forEach((gate, i) => {
    if (gate.opening_cue != null && gate.opening_cue !== "FenceBreak")
      problems.push(`Invalid gates[${i}].opening_cue. Only FenceBreak can open a gate.`);
  });
  if (spanProblem) problems.push(spanProblem);
  if (stage?.opens_lobby != null && typeof stage.opens_lobby !== "boolean")
    problems.push("opens_lobby must be a boolean or null.");

  const updateStage = (entity: StageEntityDefinition["entity"]) => {
    if (stageDefinition) setStageDefinition({ ...stageDefinition, entity });
  };

  const selection = useRef(0);

  useLayoutEffect(() => {
    selection.current++;
    setStageDefinition(null);
    setAnchorDefinitions([]);
    setSavedPaths(new Map());
  }, [directoryHandle]);

  const loadStage = async (filePath: string) => {
    if (!directoryHandle) return;
    const request = ++selection.current;
    setStageDefinition(null);
    let loading = filePath;
    try {
      const definition: StageEntityDefinition = JSON.parse(
        await fileUtils.readFile(directoryHandle, filePath),
      );

      const anchors: AnchorEntityDefinition[] = [];
      const paths = new Map([
        [entityFileName(EntityType.Stage, definition.key), filePath],
      ]);
      for (const reference of definition.entity.anchors) {
        loading = entityFilePath(files, EntityType.Anchor, reference.key);
        const content = await readIfPresent(directoryHandle, loading);
        if (content !== null)
          paths.set(entityFileName(EntityType.Anchor, reference.key), loading);

        const anchor =
          content === null
            ? {
                ...reference,
                entity: createDefaultAnchor(AnchorType.SpawnPoint),
              }
            : JSON.parse(content);
        anchors.push(validateAnchor(anchor, reference));
      }

      if (request !== selection.current) return;
      setStageDefinition(definition);
      setAnchorDefinitions(anchors);
      setSavedPaths(paths);
    } catch (error) {
      if (request !== selection.current) return;
      notification.error({
        message: "Failed to load stage",
        description: `${loading}: ${String(error)}`,
      });
    }
  };

  const canCreate = (type: EntityType, key: string) => {
    const name = entityFileName(type, key);
    if (
      !savedPaths.has(name) &&
      !files.some((file) => file.name.toLowerCase() === name)
    )
      return true;
    notification.warning({ message: `${name} already exists` });
    return false;
  };

  const createStage = () => {
    const key = newStageKey.trim();
    if (!key || !canCreate(EntityType.Stage, key)) return;
    selection.current++;
    setStageDefinition(createStageDefinition(key, createDefaultStage()));
    setAnchorDefinitions([]);
    setSavedPaths(new Map());
    setNewStageKey("");
  };

  const addAnchor = () => {
    const key = newAnchorKey.trim();
    if (!key || !stage || !stageDefinition) return;
    if (
      anchorDefinitions.some(
        (definition) => definition.key.toLowerCase() === key.toLowerCase(),
      )
    ) {
      notification.warning({
        message: `Anchor ${key} is already in the stage`,
      });
      return;
    }
    if (!canCreate(EntityType.Anchor, key)) return;
    const definition = createAnchorDefinition(
      key,
      createDefaultAnchor(newAnchorType),
    );
    setAnchorDefinitions([...anchorDefinitions, definition]);
    updateStage({
      ...stage,
      anchors: [...stage.anchors, referenceOf(definition, EntityType.Anchor)],
    });
    setNewAnchorKey("");
  };

  const obstacles: Obstacle[] = stage?.obstacles ?? [];

  const setObstacles = (next: Obstacle[]) => {
    if (!stage) return;
    // An empty list is saved as no field at all (the ATD field is optional)
    updateStage({ ...stage, obstacles: next.length > 0 ? next : undefined });
  };

  const gates: Gate[] = stage?.gates ?? [];

  const setGates = (next: Gate[]) => {
    if (!stage) return;
    // An empty list is saved as no field at all (the ATD field is optional)
    updateStage({ ...stage, gates: next.length > 0 ? next : undefined });
  };

  const setGround = (next: GroundZone[]) => {
    if (!stage) return;
    // An empty list is saved as no field at all (the ATD field is optional)
    updateStage({ ...stage, ground: next.length > 0 ? next : undefined });
  };

  const updateAnchor = (index: number, definition: AnchorEntityDefinition) => {
    const next = [...anchorDefinitions];
    next[index] = definition;
    setAnchorDefinitions(next);
  };

  const removeAnchor = (index: number) => {
    if (!stage) return;
    const removed = anchorDefinitions[index];
    setAnchorDefinitions(anchorDefinitions.filter((_, i) => i !== index));
    updateStage({
      ...stage,
      anchors: stage.anchors.filter(
        (reference) => reference.key !== removed.key,
      ),
    });
  };

  const saveStage = async () => {
    if (!stageDefinition || !directoryHandle || problems.length) return;
    const request = selection.current;
    try {
      const { paths, writes } = await prepareStageWrites(
        directoryHandle,
        files,
        savedPaths,
        stageDefinition,
        anchorDefinitions,
      );
      for (const { path, definition } of writes) {
        if (request !== selection.current) return;
        await fileUtils.writeFile(
          directoryHandle,
          path,
          serializeDefinition(definition),
        );
      }
      if (request !== selection.current) return;
      setSavedPaths(paths);
      notification.success({
        message: `Saved ${stageDefinition.key}`,
        description: `Wrote the stage and ${anchorDefinitions.length} anchor(s). Run the fey-data pipeline to validate and regenerate indices.`,
      });
    } catch (error) {
      notification.error({
        message: "Failed to save stage",
        description: String(error),
      });
    }
  };

  return (
    <Space direction="vertical" size="large" style={{ width: "100%" }}>
      <Card size="small" title="Stage selection">
        <Space wrap>
          <Select
            style={{ minWidth: 260 }}
            placeholder="Open stage file"
            aria-label="Stage file"
            value={null}
            onChange={(path: string) => loadStage(path)}
            options={stageFiles.map((file) => ({
              value: file.path,
              label: file.name,
            }))}
          />
          <Divider type="vertical" />
          <Input
            style={{ width: 200 }}
            placeholder="New stage key (e.g. TheSwamp)"
            value={newStageKey}
            onChange={(event) => setNewStageKey(event.target.value)}
          />
          <Button onClick={createStage} disabled={!newStageKey.trim()}>
            Create Stage
          </Button>
        </Space>
      </Card>

      {!stageDefinition || !stage ? (
        <Empty description="Open a stage file or create a new stage" />
      ) : (
        <>
          <Card size="small" title={`Stage: ${stageDefinition.key}`}>
            <Space direction="vertical" style={{ width: "100%" }}>
              <MetadataInput
                value={stage.metadata}
                onChange={(metadata) => updateStage({ ...stage, metadata })}
              />
              <Input
                prefix={<Text strong>scene</Text>}
                placeholder="Scenes/TheSwamp/TheSwamp"
                value={stage.scene_name}
                aria-label="Scene name"
                onChange={(event) =>
                  updateStage({ ...stage, scene_name: event.target.value })
                }
              />
              <Space>
                <Text strong>theme</Text>
                <Select
                  style={{ width: 140 }}
                  value={stage.theme}
                  aria-label="Theme"
                  onChange={(theme: StageTheme) =>
                    updateStage({ ...stage, theme })
                  }
                  options={ALL_STAGE_THEMES.map((theme) => ({
                    value: theme,
                    label: theme,
                  }))}
                />
              </Space>
              <FlagField
                label="open lobby on launch"
                value={stage.opens_lobby === true}
                onChange={(opens_lobby) => updateStage({ ...stage, opens_lobby })}
              />
              <FlagField
                label="walls block sight"
                value={stage.walls_block_sight}
                onChange={(walls_block_sight) =>
                  updateStage({ ...stage, walls_block_sight })
                }
              />

              <Text strong>Thumbnail (optional)</Text>
              <EntityReferenceSelect
                entityType={EntityType.Image}
                value={stage.thumbnail_reference?.key}
                onChange={(reference) =>
                  updateStage({
                    ...stage,
                    thumbnail_reference: reference.key ? reference : undefined,
                  })
                }
              />

              <Text strong>Ambience (optional: empty = the bed of the theme)</Text>
              <EntityReferenceSelect
                entityType={EntityType.Sound}
                value={stage.ambience?.key}
                placeholder="ambience"
                onChange={(reference) =>
                  updateStage({
                    ...stage,
                    ambience: reference.key ? reference : undefined,
                  })
                }
              />

              <Text strong>Quest (optional)</Text>
              <EntityReferenceSelect
                entityType={EntityType.Quest}
                value={stage.quest?.key}
                onChange={(reference) =>
                  updateStage({
                    ...stage,
                    quest: reference.key ? reference : undefined,
                  })
                }
              />
            </Space>
          </Card>

          <StageLookCard
            key={stageDefinition.id}
            look={stage.look}
            loadSources={() => lightingSources(directoryHandle, stageFiles)}
            onChange={(look) => updateStage({ ...stage, look })}
          />

          <Card
            size="small"
            title={`Anchors (${anchorDefinitions.length})`}
            extra={
              <Space>
                <Input
                  size="small"
                  style={{ width: 200 }}
                  placeholder="New anchor key"
                  value={newAnchorKey}
                  onChange={(event) => setNewAnchorKey(event.target.value)}
                />
                <Select
                  size="small"
                  style={{ width: 130 }}
                  value={newAnchorType}
                  aria-label="New anchor type"
                  onChange={setNewAnchorType}
                  options={Object.values(AnchorType).map((type) => ({
                    value: type,
                    label: type,
                  }))}
                />
                <Button
                  size="small"
                  onClick={addAnchor}
                  disabled={!newAnchorKey.trim()}
                >
                  Add Anchor
                </Button>
              </Space>
            }
          >
            <Space direction="vertical" style={{ width: "100%" }}>
              {anchorDefinitions.length === 0 && (
                <Empty description="No anchors in this stage" />
              )}
              {anchorDefinitions.map((definition, index) => (
                <AnchorCard
                  key={definition.key}
                  definition={definition}
                  isNew={
                    !savedPaths.has(
                      entityFileName(EntityType.Anchor, definition.key),
                    )
                  }
                  onChange={(updated) => updateAnchor(index, updated)}
                  onRemove={() => removeAnchor(index)}
                />
              ))}
            </Space>
          </Card>

          <Card
            size="small"
            title={`Obstacles (${obstacles.length})`}
            extra={
              <Button
                size="small"
                onClick={() =>
                  setObstacles([...obstacles, createDefaultObstacle()])
                }
              >
                Add Obstacle
              </Button>
            }
          >
            <Space direction="vertical" style={{ width: "100%" }}>
              {obstacles.length === 0 && (
                <Empty description="No obstacles: the stage is open ground" />
              )}
              {obstacles.map((obstacle, index) => (
                <ObstacleCard
                  key={index}
                  index={index}
                  obstacle={obstacle}
                  onChange={(updated) =>
                    setObstacles(
                      obstacles.map((o, i) => (i === index ? updated : o)),
                    )
                  }
                  onRemove={() =>
                    setObstacles(obstacles.filter((_, i) => i !== index))
                  }
                />
              ))}
            </Space>
          </Card>

          <GroundCard ground={stage.ground ?? []} onChange={setGround} />

          <Card
            size="small"
            title={`Gates (${gates.length})`}
            extra={
              <Button
                size="small"
                onClick={() => setGates([...gates, createDefaultGate()])}
              >
                Add Gate
              </Button>
            }
          >
            <Space direction="vertical" style={{ width: "100%" }}>
              {gates.length === 0 && (
                <Empty description="No gates: nothing opens during the stage" />
              )}
              {gates.map((gate, index) => (
                <GateCard
                  key={index}
                  index={index}
                  gate={gate}
                  onChange={(updated) =>
                    setGates(gates.map((g, i) => (i === index ? updated : g)))
                  }
                  onRemove={() => setGates(gates.filter((_, i) => i !== index))}
                />
              ))}
            </Space>
          </Card>

          {stage.generator ? (
            <>
              <GeneratorCard
                spec={stage.generator}
                lookupPrefab={(reference) => prefabs.get(reference.key)}
                onChange={(generator) => updateStage({ ...stage, generator })}
                onRemove={() => updateStage({ ...stage, generator: undefined })}
              />
              <Space direction="vertical" style={{ width: "100%" }}>
                {bindingProblems(
                  anchorDefinitions.map((d) => ({
                    key: d.key,
                    binding: canBind(d.entity) ? d.entity.binding : undefined,
                  })),
                ).map((problem) => (
                  <Alert key={problem} type="error" showIcon message={problem} />
                ))}
              </Space>
            </>
          ) : (
            <Button
              onClick={() =>
                updateStage({ ...stage, generator: createDefaultGeneratorSpec() })
              }
            >
              Add Generator
            </Button>
          )}

          {problems.map((problem) => (
            <Alert key={problem} type="error" showIcon message={problem} />
          ))}
          <Button
            type="primary"
            onClick={saveStage}
            disabled={!directoryHandle || problems.length > 0}
          >
            Save Stage & Anchors
          </Button>
        </>
      )}
    </Space>
  );
};
