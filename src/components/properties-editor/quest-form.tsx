import { Alert, Checkbox, InputNumber, Select, Space, Typography } from "antd";
import React from "react";
import { EntityReferenceSelect } from "@components/common/entity-reference-select";
import { ALL_ACHIEVEMENT_TYPES, AchievementType } from "@models/achievement.types";
import { EntityType } from "@models/common.types";
import { ALL_PROTECT_COSTS, ALL_QUEST_ORIGINS, Quest, QuestActionNode, QuestActionStartReinforcements, QuestNode, QuestObjectiveNode, QuestProtectNode, questNodesDepthFirst } from "@models/quest.types";
import { Spawn } from "@models/spawn.types";
import { useSkillStore } from "@store/skill.store";
import { FlagField, NumberField, SelectField, withField } from "./fields";
import { EDITABLE_ACTIONS, QuestActionFields, ReferenceList } from "./quest-action-fields";

const { Text } = Typography;

interface QuestFormProps {
  entity: Quest;
  onChange: (entity: Quest) => void;
}

export const QuestForm: React.FC<QuestFormProps> = ({ entity, onChange }) => {
  const set = (patch: Partial<Quest>) => onChange(withField(entity, patch));
  const characterReferences = useSkillStore((state) => state.getEntityReferencesByType(EntityType.Character));
  const anchorReferences = useSkillStore((state) => state.getEntityReferencesByType(EntityType.Anchor));
  const editableObjectives = questNodesDepthFirst(entity.root).filter(
    (node): node is QuestObjectiveNode => node.type === "Objective" && ["KillSpecific", "RemainingAtMost", "LitAtLeast", "Escort"].includes(node.condition.type),
  );
  const actionNodes = questNodesDepthFirst(entity.root).filter(
    (node): node is QuestActionNode => node.type === "Action" && EDITABLE_ACTIONS.includes(node.action.type),
  );
  const reinforcementNodes = questNodesDepthFirst(entity.root).filter(
    (node): node is QuestActionNode & { action: QuestActionStartReinforcements } => node.type === "Action" && node.action.type === "StartReinforcements",
  );
  const updateAction = (nodeId: number, action: QuestActionNode["action"]) => {
    const update = (node: QuestNode): QuestNode => {
      if (node.type === "Action" && node.id === nodeId) return { ...node, action };
      if (node.type === "Sequence" || node.type === "Parallel") return { ...node, children: node.children.map(update) };
      if (node.type === "Protect") return { ...node, child: update(node.child) };
      return node;
    };
    set({ root: update(entity.root) });
  };
  const protectNodes = questNodesDepthFirst(entity.root).filter((node): node is QuestProtectNode => node.type === "Protect");
  const updateProtect = (nodeId: number, patch: Partial<QuestProtectNode>) => {
    const update = (node: QuestNode): QuestNode => {
      if (node.type === "Protect") return node.id === nodeId ? { ...node, ...patch, child: update(node.child) } : { ...node, child: update(node.child) };
      if (node.type === "Sequence" || node.type === "Parallel") return { ...node, children: node.children.map(update) };
      return node;
    };
    set({ root: update(entity.root) });
  };
  const updateCondition = (nodeId: number, condition: QuestObjectiveNode["condition"]) => {
    const update = (node: QuestNode): QuestNode => {
      if (node.type === "Objective" && node.id === nodeId) return { ...node, condition };
      if (node.type === "Sequence" || node.type === "Parallel") return { ...node, children: node.children.map(update) };
      if (node.type === "Protect") return { ...node, child: update(node.child) };
      return node;
    };
    set({ root: update(entity.root) });
  };
  const spawnNodes = questNodesDepthFirst(entity.root).flatMap((node) => {
    if (node.type === "Action" && (node.action.type === "Spawn" || node.action.type === "StartReinforcements")) return [{ name: node.name, spawn: node.action.spawn }];
    if (node.type === "Objective" && node.condition.type === "Channel") {
      return node.condition.spawns.map((spawn, index) => ({ name: `${node.name} channel spawn ${index + 1}`, spawn }));
    }
    return [];
  });
  const updateSpawn = (index: number, change: (spawn: Spawn) => Spawn) => {
    let cursor = 0;
    const update = (node: QuestNode): QuestNode => {
      if (node.type === "Action" && (node.action.type === "Spawn" || node.action.type === "StartReinforcements")) {
        const current = cursor++;
        return current === index ? { ...node, action: { ...node.action, spawn: change(node.action.spawn) } } : node;
      }
      if (node.type === "Objective" && node.condition.type === "Channel") {
        const spawns = node.condition.spawns.map((spawn) => {
          const current = cursor++;
          return current === index ? change(spawn) : spawn;
        });
        return { ...node, condition: { ...node.condition, spawns } };
      }
      if (node.type === "Sequence" || node.type === "Parallel") return { ...node, children: node.children.map(update) };
      if (node.type === "Protect") return { ...node, child: update(node.child) };
      return node;
    };
    set({ root: update(entity.root) });
  };
  return (
    <Space direction="vertical" style={{ width: "100%" }}>
      <Alert type="info" showIcon message="The objective tree structure stays read-only; KillSpecific, RemainingAtMost, LitAtLeast and Escort conditions, what a Protect's fall costs, the reinforcements and some actions can be edited below." />
      {editableObjectives.map((node) => {
        const condition = node.condition;
        if (condition.type === "KillSpecific") return (
          <Space key={node.id} wrap aria-label={`KillSpecific ${node.name}`}>
            <Text strong>{node.name}</Text>
            <Text>only deaths of</Text>
            <ReferenceList label={`${node.name} characters`} types={[EntityType.Character]} value={condition.characters}
              // Empty counts every character of the types: the field is removed
              onChange={(characters) => updateCondition(node.id, withField(condition, {
                characters: characters.length ? characters : undefined,
              }))} />
          </Space>
        );
        if (condition.type === "LitAtLeast") return (
          <Space key={node.id} wrap aria-label={`LitAtLeast ${node.name}`}>
            <Text strong>{node.name}</Text>
            <Select mode="multiple" aria-label={`${node.name} anchors`} value={condition.anchors.map((anchor) => anchor.key)}
              options={anchorReferences.map((anchor) => ({ value: anchor.key, label: anchor.key }))}
              onChange={(keys: string[]) => {
                const anchors = keys.map((key) => anchorReferences.find((reference) => reference.key === key)).filter((reference) => reference !== undefined);
                if (anchors.length > 0) updateCondition(node.id, { ...condition, anchors, amount: Math.min(condition.amount, anchors.length) });
              }} />
            <Text>at least</Text>
            <InputNumber aria-label={`${node.name} amount`} min={1} max={condition.anchors.length} value={condition.amount}
              onChange={(amount) => amount !== null && updateCondition(node.id, { ...condition, amount })} />
          </Space>
        );
        if (condition.type === "Escort") {
          return (
            <Space key={node.id} wrap aria-label={`Escort ${node.name}`}>
              <Text strong>{node.name}</Text>
              <Select aria-label={`${node.name} character`} value={condition.character.key}
                options={characterReferences.map((character) => ({ value: character.key, label: character.key }))}
                onChange={(key: string) => {
                  const character = characterReferences.find((reference) => reference.key === key);
                  if (character) updateCondition(node.id, { ...condition, character });
                }} />
              <Text>along</Text>
              <Select mode="multiple" aria-label={`${node.name} route`} value={condition.route.map((anchor) => anchor.key)}
                options={anchorReferences.map((anchor) => ({ value: anchor.key, label: anchor.key }))}
                onChange={(keys: string[]) => {
                  const route = keys.map((key) => anchorReferences.find((reference) => reference.key === key)).filter((reference) => reference !== undefined);
                  if (route.length > 0) updateCondition(node.id, { ...condition, route });
                }} />
              <Text>while a member is within</Text>
              <InputNumber aria-label={`${node.name} near`} min={1} value={condition.near}
                onChange={(near) => near !== null && updateCondition(node.id, { ...condition, near })} />
            </Space>
          );
        }
        if (condition.type !== "RemainingAtMost") return null;
        return (
          <Space key={node.id} wrap aria-label={`RemainingAtMost ${node.name}`}>
            <Text strong>{node.name}</Text>
            <Select
              mode="multiple"
              aria-label={`${node.name} characters`}
              value={condition.characters.map((character) => character.key)}
              options={characterReferences.map((character) => ({ value: character.key, label: character.key }))}
              onChange={(keys: string[]) => {
                const characters = keys.map((key) => characterReferences.find((reference) => reference.key === key)).filter((reference) => reference !== undefined);
                if (characters.length > 0) updateCondition(node.id, { ...condition, characters });
              }}
            />
            <Text>at most</Text>
            <InputNumber
              aria-label={`${node.name} at most`}
              min={0}
              value={condition.at_most}
              onChange={(at_most) => at_most !== null && updateCondition(node.id, { ...condition, at_most })}
            />
          </Space>
        );
      })}
      {reinforcementNodes.map((node) => {
        const action = node.action;
        return (
          <Space key={node.id} wrap aria-label={`StartReinforcements ${node.name}`}>
            <Text strong>{node.name}</Text>
            <Text>{action.spawn.spawn_count} {action.spawn.character.key} every</Text>
            <InputNumber aria-label={`${node.name} interval`} min={10} value={action.interval}
              onChange={(interval) => interval !== null && updateAction(node.id, { ...action, interval })} />
            <Text>seconds, at most</Text>
            <InputNumber aria-label={`${node.name} cap`} min={1} value={action.cap}
              onChange={(cap) => cap !== null && updateAction(node.id, { ...action, cap })} />
            <Checkbox checked={action.rewards} onChange={(event) => updateAction(node.id, { ...action, rewards: event.target.checked })}>rewards</Checkbox>
          </Space>
        );
      })}
      {actionNodes.map((node) => (
        <QuestActionFields key={node.id} node={node} onChange={(action) => updateAction(node.id, action)} />
      ))}
      {protectNodes.map((node) => (
        <Space key={node.id} wrap aria-label={`Protect ${node.name}`}>
          <Text strong>{node.name}</Text>
          {/* quest.atd: absent costs the run; only the quest = the party goes home alive (fey-rs#675) */}
          <SelectField label={`${node.name} fall costs`} value={node.costs ?? "Run"} options={ALL_PROTECT_COSTS}
            onChange={(costs) => updateProtect(node.id, { costs: costs === "Quest" ? "Quest" : undefined })} />
        </Space>
      ))}
      {spawnNodes.length > 0 && <Space direction="vertical">
        <Text strong>Tier adds</Text>
        {spawnNodes.map(({ name, spawn }, index) => <div key={`${name}-${index}`}>
          <Checkbox checked={spawn.tier_adds ?? false} onChange={(event) => updateSpawn(index, (current) => ({ ...current, tier_adds: event.target.checked || undefined }))}>{name}</Checkbox>
        </div>)}
      </Space>}
      <Space wrap>
        <SelectField
          label="origin"
          value={entity.origin}
          options={ALL_QUEST_ORIGINS}
          onChange={(origin) => origin && set({ origin })}
        />
        <SelectField
          label="achievement on complete"
          value={entity.achievement_on_complete}
          options={ALL_ACHIEVEMENT_TYPES}
          onChange={(achievement_on_complete) => achievement_on_complete && set({ achievement_on_complete })}
        />
      </Space>
      <Space wrap>
        <FlagField label="ends run" value={entity.ends_run} onChange={(ends_run) => set({ ends_run })} />
        <NumberField label="reward gold" value={entity.reward_gold} min={1} onChange={(reward_gold) => set({ reward_gold })} />
      </Space>
      <Space>
        <Text strong>required achievements</Text>
        <Select<AchievementType[]>
          size="small"
          mode="multiple"
          style={{ minWidth: 260 }}
          value={entity.required_achievements}
          aria-label="required achievements"
          // quest.atd: at least one required achievement, so the last tag stays
          onChange={(required_achievements) =>
            required_achievements.length > 0 && set({ required_achievements })
          }
          options={ALL_ACHIEVEMENT_TYPES.map((a) => ({ value: a, label: a }))}
        />
      </Space>
      <Space align="start" size="large">
        <Space direction="vertical">
          <Text strong>difficulty</Text>
          <EntityReferenceSelect
            entityType={EntityType.QuestDifficulty}
            value={entity.difficulty.key}
            onChange={(difficulty) => set({ difficulty })}
          />
        </Space>
        <Space direction="vertical">
          <Text strong>stage</Text>
          <EntityReferenceSelect
            entityType={EntityType.Stage}
            value={entity.stage.key}
            onChange={(stage) => set({ stage })}
          />
        </Space>
      </Space>
    </Space>
  );
};
