import { Alert, Button, Form, Input, Select, Switch, Tag } from "antd";
import React from "react";
import { IconFields } from "@components/common/icon-fields";
import {
  StyledCard,
  FullWidthInputNumber,
} from "@components/common/styled-components";
import { withField } from "@components/properties-editor/fields";
import { ALL_DAMAGE_KINDS } from "@models/effect.types";
import {
  ALL_SKILL_CATEGORIES,
  ALL_SKILL_TARGET_TYPES,
  fallbackClipProblem,
  SkillCategory,
  SkillTargetType,
} from "@models/skill.types";
import { useSkillStore } from "@store/skill.store";
import { learnableFreeSkillProblem, triggerFreeSkillProblems } from "@utils/free-skill-check";
import { releaseError, releaseTarget } from "@utils/release-status";
import { CardComboFields } from "./card-combo-fields";
import { SkillPresentationFields } from "./skill-presentation-fields";

const { Option } = Select;

export const SkillPropertiesSection: React.FC = () => {
  const {
    skillData,
    updateBasicInfo,
    updateSkillEntity,
    dominateStatuses = [],
    updateCost,
    updateEffort,
    updateBreaksOnHit,
    updateKind,
    manaFacts,
  } = useSkillStore();

  if (!skillData) return null;
  const { entity } = skillData;
  const setClip = (fallback_clip?: string) =>
    updateSkillEntity((skill) => withField(skill, { fallback_clip }));
  const release = entity.releases_status;
  const target = release != null && releaseTarget(release, dominateStatuses);
  const freeProblems = [
    learnableFreeSkillProblem(skillData.id, skillData.key, entity, manaFacts),
    ...triggerFreeSkillProblems(skillData.id, skillData.key, entity, manaFacts),
  ].filter((p): p is string => Boolean(p));

  const handleCategoriesChange = (value: SkillCategory[]) => {
    try {
      updateBasicInfo(
        entity.quality,
        value,
        entity.cooldown,
        entity.target_type,
      );
    } catch (error) {
      console.error("Failed to update categories:", error);
    }
  };

  const handleCooldownChange = (value: number | string | null) => {
    try {
      updateBasicInfo(
        entity.quality,
        entity.categories,
        typeof value === "string" ? parseFloat(value) || 0 : value || 0,
        entity.target_type,
      );
    } catch (error) {
      console.error("Failed to update cooldown:", error);
    }
  };

  const handleTargetTypeChange = (value: SkillTargetType) => {
    try {
      updateBasicInfo(
        entity.quality,
        entity.categories,
        entity.cooldown,
        value,
      );
    } catch (error) {
      console.error("Failed to update target type:", error);
    }
  };

  const handleManaChange = (value: number | string | null) => {
    try {
      updateCost(
        typeof value === "string" ? parseFloat(value) || 0 : value || 0,
      );
    } catch (error) {
      console.error("Failed to update mana cost:", error);
    }
  };

  return (
    <StyledCard title="Skill Properties">
      <Form.Item label="Categories">
        <Select
          id="categories-select"
          mode="multiple"
          value={entity.categories}
          onChange={handleCategoriesChange}
          aria-label="Categories"
          // eslint-disable-next-line react/prop-types
          tagRender={(props) => <Tag color="blue">{props.label}</Tag>}
        >
          {ALL_SKILL_CATEGORIES.map((category) => (
            <Option key={category} value={category}>
              {category}
            </Option>
          ))}
        </Select>
      </Form.Item>

      <Form.Item label="Target Type">
        <Select
          id="target-type-select"
          value={entity.target_type}
          onChange={handleTargetTypeChange}
          style={{ width: "100%" }}
          aria-label="Target Type"
        >
          {ALL_SKILL_TARGET_TYPES.map((type) => (
            <Option key={type} value={type}>
              {type}
            </Option>
          ))}
        </Select>
      </Form.Item>

      <Form.Item
        label="Damage Kind"
        tooltip="The family of the skill's hits (its glyph and colour); the resistance comes from the school, not from the kind"
      >
        <Select
          id="damage-kind-select"
          value={entity.kind}
          onChange={updateKind}
          style={{ width: "100%" }}
          aria-label="Damage Kind"
        >
          {ALL_DAMAGE_KINDS.map((kind) => (
            <Option key={kind} value={kind}>
              {kind}
            </Option>
          ))}
        </Select>
      </Form.Item>

      <Form.Item
        label="Fallback clip"
        extra="Used only when no ordered animation mapping is available. Leave blank for the normal cast or attack."
      >
        {fallbackClipProblem(entity.fallback_clip)
          ? <Button danger onClick={() => setClip()}>Clear invalid fallback_clip</Button>
          : <Input aria-label="Fallback clip" allowClear value={entity.fallback_clip ?? ""}
              onChange={(event) => setClip(event.target.value || undefined)} />}
      </Form.Item>

      <SkillPresentationFields entity={entity}
        onChange={(patch) => updateSkillEntity((current) => withField(current, patch))} />

      <Form.Item label="Skill icon">
        <IconFields kind="skill" entity={entity}
          onChange={(patch) => updateSkillEntity((current) => withField(current, patch))} />
      </Form.Item>

      <Form.Item
        label="Release status"
        extra="While this Dominate status is active, the idle skill shortcut releases all control groups on the driven body."
        validateStatus={release != null && !target ? "error" : undefined}
        help={release != null && !target ? releaseError : undefined}
      >
        <Select
          aria-label="Release status"
          allowClear
          showSearch
          placeholder="No release shortcut"
          value={release == null ? undefined : target ? target.reference.id : "Invalid reference"}
          options={dominateStatuses.map(({ reference }) => ({ value: reference.id, label: reference.id }))}
          onChange={(id) => {
            const releases_status = dominateStatuses.find(({ reference }) => reference.id === id)?.reference;
            updateSkillEntity((skill) => withField(skill, { releases_status }));
          }}
        />
      </Form.Item>

      <CardComboFields />

      <Form.Item label="Mana Cost">
        <FullWidthInputNumber
          id="mana-cost-input"
          min={0}
          value={entity.cost?.mana || 0}
          onChange={handleManaChange}
          aria-label="Mana Cost"
        />
        {freeProblems.map((problem) => (
          <Alert key={problem} type="error" showIcon message={problem} />
        ))}
      </Form.Item>

      <Form.Item label="Cooldown (seconds)">
        <FullWidthInputNumber
          id="cooldown-input"
          min={0}
          step={0.1}
          value={entity.cooldown}
          onChange={handleCooldownChange}
          aria-label="Cooldown"
        />
      </Form.Item>

      <Form.Item label="Effort" tooltip="The caster grunts (its effort sound) when this skill's swing starts">
        <Switch
          checked={entity.effort === true}
          onChange={updateEffort}
          aria-label="Effort"
        />
      </Form.Item>

      <Form.Item label="Breaks on hit" tooltip="A hit that costs the caster Health during the cast cancels it">
        <Switch
          checked={entity.breaks_on_hit === true}
          onChange={updateBreaksOnHit}
          aria-label="Breaks on hit"
        />
      </Form.Item>
    </StyledCard>
  );
};
