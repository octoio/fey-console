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
import React, { useEffect, useRef, useState } from "react";
import { EntityReferenceSelect } from "@components/common/entity-reference-select";
import { FlagField } from "@components/properties-editor/fields";
import {
  ALL_ANCHOR_TYPES,
  AnchorEntityDefinition,
  AnchorType,
  canBind,
  createDefaultAnchor,
} from "@models/anchor.types";
import { EntityReferences, EntityType } from "@models/common.types";
import { GeneratorKind, createDefaultGeneratorSpec } from "@models/generator.types";
import { RoomPrefabEntityDefinition } from "@models/roomprefab.types";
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
  entityFilePath,
  referenceOf,
  serializeDefinition,
} from "./stage-file-utils";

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
  const [unsavedKeys, setUnsavedKeys] = useState<Set<string>>(new Set());
  const [prefabKinds, setPrefabKinds] = useState<Map<string, GeneratorKind>>(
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

  // The generator kind of every RoomPrefab file, to check the prefabs a spec names
  useEffect(() => {
    if (!directoryHandle) return;
    let cancelled = false;
    (async () => {
      const kinds = new Map<string, GeneratorKind>();
      for (const file of files.filter(
        (f) => f.entityType === EntityType.RoomPrefab,
      )) {
        try {
          const def: RoomPrefabEntityDefinition = JSON.parse(
            await fileUtils.readFile(directoryHandle, file.path),
          );
          kinds.set(def.key, def.entity.generator);
        } catch {
          // an unreadable prefab counts as unknown
        }
      }
      if (!cancelled) setPrefabKinds(kinds);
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

  const updateStage = (entity: StageEntityDefinition["entity"]) => {
    if (stageDefinition) setStageDefinition({ ...stageDefinition, entity });
  };

  const selection = useRef(0);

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
      const missing = new Set<string>();
      for (const reference of definition.entity.anchors) {
        loading = entityFilePath(files, EntityType.Anchor, reference.key);
        let content: string;
        try {
          content = await fileUtils.readFile(directoryHandle, loading);
        } catch (error) {
          if (!(error instanceof DOMException && error.name === "NotFoundError"))
            throw error;
          missing.add(reference.key);
          anchors.push(
            createAnchorDefinition(
              reference.key,
              createDefaultAnchor(AnchorType.SpawnPoint),
            ),
          );
          continue;
        }

        const anchor: AnchorEntityDefinition = JSON.parse(content);
        if (
          anchor?.key !== reference.key ||
          anchor.type !== EntityType.Anchor ||
          !ALL_ANCHOR_TYPES.includes(anchor.entity?.type)
        ) {
          throw new Error(`Expected an anchor named ${reference.key}`);
        }
        anchors.push(anchor);
      }

      if (request !== selection.current) return;
      setStageDefinition(definition);
      setAnchorDefinitions(anchors);
      setUnsavedKeys(missing);
    } catch (error) {
      if (request !== selection.current) return;
      notification.error({
        message: "Failed to load stage",
        description: `${loading}: ${String(error)}`,
      });
    }
  };

  const createStage = () => {
    const key = newStageKey.trim();
    if (!key) return;
    selection.current++;
    setStageDefinition(createStageDefinition(key, createDefaultStage()));
    setAnchorDefinitions([]);
    setUnsavedKeys(new Set());
    setNewStageKey("");
  };

  const addAnchor = () => {
    const key = newAnchorKey.trim();
    if (!key || !stage || !stageDefinition) return;
    if (anchorDefinitions.some((definition) => definition.key === key)) {
      notification.warning({ message: `Anchor ${key} is already in the stage` });
      return;
    }
    const definition = createAnchorDefinition(
      key,
      createDefaultAnchor(newAnchorType),
    );
    setAnchorDefinitions([...anchorDefinitions, definition]);
    setUnsavedKeys(new Set([...unsavedKeys, key]));
    updateStage({
      ...stage,
      anchors: [
        ...stage.anchors,
        referenceOf(definition, EntityType.Anchor),
      ],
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
    if (!stageDefinition || !directoryHandle || spanProblem) return;
    try {
      await fileUtils.writeFile(
        directoryHandle,
        entityFilePath(files, EntityType.Stage, stageDefinition.key),
        serializeDefinition(stageDefinition),
      );
      for (const definition of anchorDefinitions) {
        await fileUtils.writeFile(
          directoryHandle,
          entityFilePath(files, EntityType.Anchor, definition.key),
          serializeDefinition(definition),
        );
      }
      setUnsavedKeys(new Set());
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
                  isNew={unsavedKeys.has(definition.key)}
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
                prefabKind={(reference) => prefabKinds.get(reference.key)}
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

          {spanProblem && <Alert type="error" showIcon message={spanProblem} />}
          <Button
            type="primary"
            onClick={saveStage}
            disabled={!directoryHandle || !!spanProblem}
          >
            Save Stage & Anchors
          </Button>
        </>
      )}
    </Space>
  );
};
