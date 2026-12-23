import { Alert, Button, Space, Typography } from "antd";
import React from "react";
import { AudioField } from "@components/common/audio-field";
import { EntityReferenceSelect } from "@components/common/entity-reference-select";
import {
  ALL_CHARACTER_TYPES,
  ALL_FACTIONS,
  ALL_MONSTER_RANKS,
  BODY_RIGS,
  PLAYER_FLAGS,
  CarriedBody,
  CarriedProp,
  Character,
  Faction,
  MAX_CARRIED_BODIES,
  MonsterRank,
  modelKeyProblem,
  Skittish,
} from "@models/character.types";
import { EntityType } from "@models/common.types";
import { dropUndefined } from "@models/generator.types";
import { useSkillStore } from "@store/skill.store";
import { characterFreeSkillProblems } from "@utils/free-skill-check";
import { FlagField, NumberField, SelectField, TextField, withField } from "./fields";

const { Text } = Typography;

/** What ticking "skittish" starts from; the numbers are then edited beside it. */
const DEFAULT_SKITTISH: Skittish = { alarm_radius: 6, stroll_pace: 0.4 };

/** What fey-data says of the auto attack (auto_attack_error_messages in validate.ml): a structure or an animal
 * names none, every other character names one. Undefined when the character is valid. */
const autoAttackProblem = (entity: Character): string | undefined => {
  const neverAttacks = entity.structure === true || entity.skittish !== undefined;
  if (neverAttacks && entity.auto_attack)
    return `A structure or an animal never attacks, so it names no auto attack (it names ${entity.auto_attack.key})`;
  if (!neverAttacks && !entity.auto_attack)
    return "Names no auto attack; only a structure or an animal (skittish) goes without one";
  return undefined;
};

/** What "Add body disc" starts from: right behind the walker, clear of an Adventurer's 0.4 body. */
const DEFAULT_CARRIED_BODY: CarriedBody = { x: 0, z: -1, radius: 0.5 };

/** One disc of the carried prop's body: its centre and radius, and its Remove button. */
const CarriedBodyRow: React.FC<{
  label: string;
  body: CarriedBody;
  onChange: (body: CarriedBody) => void;
  onRemove: () => void;
}> = ({ label, body, onChange, onRemove }) => (
  <Space wrap>
    <NumberField label={`${label} x`} value={body.x} step={0.05} onChange={(x) => onChange({ ...body, x: x ?? 0 })} />
    <NumberField label={`${label} z`} value={body.z} step={0.05} onChange={(z) => onChange({ ...body, z: z ?? 0 })} />
    <NumberField
      label={`${label} radius`}
      value={body.radius}
      min={0.05}
      step={0.05}
      onChange={(radius) => onChange({ ...body, radius: radius ?? DEFAULT_CARRIED_BODY.radius })}
    />
    <Button danger size="small" onClick={onRemove}>
      Remove body disc
    </Button>
  </Space>
);

/** The discs of the carried prop's body, the pattern of the tier's affix list: an empty list is passed as undefined,
 * so the optional field is saved as no field at all. */
const CarriedBodyList: React.FC<{
  bodies: CarriedBody[] | undefined;
  onChange: (bodies: CarriedBody[] | undefined) => void;
}> = ({ bodies = [], onChange }) => {
  const set = (next: CarriedBody[]) => onChange(next.length > 0 ? next : undefined);
  return (
    <>
      {bodies.map((body, index) => (
        <CarriedBodyRow
          key={index}
          label={`carried body ${index}`}
          body={body}
          onChange={(next) => set(bodies.map((b, i) => (i === index ? next : b)))}
          onRemove={() => set(bodies.filter((_, i) => i !== index))}
        />
      ))}
      <Button
        size="small"
        disabled={bodies.length >= MAX_CARRIED_BODIES}
        onClick={() => set([...bodies, DEFAULT_CARRIED_BODY])}
      >
        Add body disc
      </Button>
    </>
  );
};

/** The carried prop's row: naming a prop adds it at the character's feet, clearing the name removes it; its place
 * (x, z, yaw), scale and body discs are edited beside it, an optional one cleared drops its key. */
const CarriedPropFields: React.FC<{
  value: CarriedProp | undefined;
  onChange: (value: CarriedProp | undefined) => void;
}> = ({ value, onChange }) => {
  const set = (patch: Partial<CarriedProp>) => value && onChange(dropUndefined({ ...value, ...patch }));
  return (
    <Space wrap>
      <TextField
        label="carried prop"
        value={value?.prop}
        onChange={(prop) => onChange(prop ? { ...(value ?? { x: 0, z: 0 }), prop } : undefined)}
      />
      {value && (
        <>
          <NumberField label="carried x" value={value.x} onChange={(x) => set({ x: x ?? 0 })} />
          <NumberField label="carried z" value={value.z} onChange={(z) => set({ z: z ?? 0 })} />
          <NumberField label="carried yaw" value={value.yaw} onChange={(yaw) => set({ yaw })} />
          <NumberField
            label="carried scale"
            value={value.scale}
            min={0.1}
            max={10}
            step={0.1}
            onChange={(scale) => set({ scale })}
          />
          <CarriedBodyList bodies={value.bodies} onChange={(bodies) => set({ bodies })} />
        </>
      )}
    </Space>
  );
};

interface CharacterFormProps {
  entity: Character;
  onChange: (entity: Character) => void;
}

// Only the top-level plain fields; every nested structure is saved as read.
export const CharacterForm: React.FC<CharacterFormProps> = ({ entity, onChange }) => {
  const set = (patch: Partial<Character>) => onChange(withField(entity, patch));
  const problem = autoAttackProblem(entity);
  const freeSkills = characterFreeSkillProblems(entity, useSkillStore((state) => state.manaFacts));
  return (
    <Space direction="vertical" style={{ width: "100%" }}>
      <Space wrap>
        <SelectField
          label="type"
          value={entity.type}
          options={ALL_CHARACTER_TYPES}
          onChange={(type) => type && set({ type })}
        />
        <SelectField
          label="faction"
          value={entity.faction}
          options={ALL_FACTIONS}
          allowClear
          onChange={(faction: Faction | undefined) => set({ faction })}
        />
        <SelectField
          label="rank"
          value={entity.rank}
          options={ALL_MONSTER_RANKS}
          allowClear
          onChange={(rank: MonsterRank | undefined) => set({ rank })}
        />
        <AudioField field="step_body" label="Step body" value={entity.step_body}
          onChange={(step_body) => set({ step_body })} />
        {entity.body_rig != null && !BODY_RIGS.includes(entity.body_rig) ? (
          <Button danger onClick={() => set({ body_rig: undefined })}>Clear invalid body_rig</Button>
        ) : (
          <SelectField label="body rig" options={BODY_RIGS} allowClear value={entity.body_rig ?? undefined}
            onChange={(body_rig) => set({ body_rig })} />
        )}
        <Text type="secondary">Defaults to Fixed. Hero requires an empty model family.</Text>
        <TextField label="model family" value={entity.model_family} onChange={(model_family) => set({ model_family })} />
        <Space direction="vertical" size={0}>
          <TextField label="model key" value={typeof entity.model_key === "string" ? entity.model_key : undefined}
            onChange={(model_key) => set({ model_key })} />
          {modelKeyProblem(entity.model_key)
            ? <Button danger onClick={() => set({ model_key: undefined })}>Clear invalid model_key</Button>
            : <Text type="secondary">Defaults to the resolved family.</Text>}
        </Space>
      </Space>
      <CarriedPropFields value={entity.carried_prop} onChange={(carried_prop) => set({ carried_prop })} />
      <Space wrap>
        <NumberField label="level" value={entity.level} min={1} onChange={(level) => set({ level })} />
        <NumberField
          label="damage growth"
          value={entity.damage_growth}
          min={0}
          max={3}
          step={0.1}
          onChange={(damage_growth) => set({ damage_growth })}
        />
        <NumberField
          label="health growth"
          value={entity.health_growth}
          min={0}
          max={3}
          step={0.1}
          onChange={(health_growth) => set({ health_growth })}
        />
        <NumberField
          label="vision range"
          value={entity.vision_range}
          min={0}
          onChange={(vision_range) => set({ vision_range: vision_range ?? 0 })}
        />
        <NumberField
          label="body radius"
          value={entity.body_radius}
          min={0.1}
          onChange={(body_radius) => set({ body_radius })}
        />
        <NumberField
          label="director cost"
          value={entity.director_cost}
          min={1}
          onChange={(director_cost) => set({ director_cost })}
        />
      </Space>
      <Space wrap>
        {PLAYER_FLAGS.map((field) =>
          entity[field] != null && typeof entity[field] !== "boolean" ? (
            <Button key={field} danger onClick={() => set({ [field]: undefined })}>Clear invalid {field}</Button>
          ) : (
            <FlagField key={field} label={field.replaceAll("_", " ")} value={entity[field] ?? undefined}
              onChange={(value) => set({ [field]: value })} />
          )
        )}
        <FlagField label="hunts healers" value={entity.hunts_healers} onChange={(hunts_healers) => set({ hunts_healers })} />
        <FlagField label="hit and run" value={entity.hit_and_run} onChange={(hit_and_run) => set({ hit_and_run })} />
        <FlagField label="swims" value={entity.swims} onChange={(swims) => set({ swims })} />
        <FlagField label="lurks" value={entity.lurks} onChange={(lurks) => set({ lurks })} />
        <FlagField label="structure" value={entity.structure} onChange={(structure) => set({ structure })} />
        <FlagField label="ambient" value={entity.ambient} onChange={(ambient) => set({ ambient })} />
        <FlagField
          label="skittish"
          value={entity.skittish ? true : undefined}
          onChange={(on) => set({ skittish: on && DEFAULT_SKITTISH })}
        />
      </Space>
      <Space direction="vertical">
        <Text strong>auto attack</Text>
        <EntityReferenceSelect
          entityType={EntityType.Skill}
          value={entity.auto_attack?.key}
          placeholder="none"
          // Clearing the key leaves no auto attack: the field is removed
          onChange={(auto_attack) => set({ auto_attack: auto_attack.key ? auto_attack : undefined })}
        />
        {problem && <Alert type="error" showIcon message={problem} />}
        {freeSkills.map((message) => (
          <Alert key={message} type="error" showIcon message={message} />
        ))}
      </Space>
      <Space wrap>
        <Space direction="vertical">
          <Text strong>effort sound</Text>
          <EntityReferenceSelect
            entityType={EntityType.Sound}
            value={entity.effort_sound?.key}
            placeholder="effort sound"
            // Clearing the key leaves no grunt: the field is removed
            onChange={(effort_sound) => set({ effort_sound: effort_sound.key ? effort_sound : undefined })}
          />
        </Space>
        <Space direction="vertical">
          <Text strong>female effort sound</Text>
          <EntityReferenceSelect
            entityType={EntityType.Sound}
            value={entity.female_effort_sound?.key}
            placeholder="female effort sound"
            onChange={(female_effort_sound) =>
              set({ female_effort_sound: female_effort_sound.key ? female_effort_sound : undefined })
            }
          />
        </Space>
        <Space direction="vertical">
          <Text strong>aggro sound</Text>
          <EntityReferenceSelect
            entityType={EntityType.Sound}
            value={entity.aggro_sound?.key}
            placeholder="aggro sound"
            // Clearing the key leaves the monster silent: the field is removed
            onChange={(aggro_sound) => set({ aggro_sound: aggro_sound.key ? aggro_sound : undefined })}
          />
        </Space>
        <Space direction="vertical">
          <Text strong>attack sound</Text>
          <EntityReferenceSelect
            entityType={EntityType.Sound}
            value={entity.attack_sound?.key}
            placeholder="attack sound"
            onChange={(attack_sound) => set({ attack_sound: attack_sound.key ? attack_sound : undefined })}
          />
        </Space>
        <Space direction="vertical">
          <Text strong>call sound</Text>
          <EntityReferenceSelect
            entityType={EntityType.Sound}
            value={entity.call_sound?.key}
            placeholder="call sound"
            onChange={(call_sound) => set({ call_sound: call_sound.key ? call_sound : undefined })}
          />
        </Space>
      </Space>
      {entity.skittish && (
        <Space wrap>
          <NumberField
            label="alarm radius"
            value={entity.skittish.alarm_radius}
            min={1}
            onChange={(alarm_radius) => set({ skittish: { ...entity.skittish!, alarm_radius: alarm_radius ?? 1 } })}
          />
          <NumberField
            label="stroll pace"
            value={entity.skittish.stroll_pace}
            min={0.1}
            max={1}
            step={0.1}
            onChange={(stroll_pace) => set({ skittish: { ...entity.skittish!, stroll_pace: stroll_pace ?? 0.1 } })}
          />
          <FlagField
            label="wild"
            value={entity.skittish.wild}
            onChange={(wild) => {
              const { alarm_radius, stroll_pace } = entity.skittish!;
              set({ skittish: { alarm_radius, stroll_pace, ...(wild ? { wild } : {}) } });
            }}
          />
        </Space>
      )}
    </Space>
  );
};
