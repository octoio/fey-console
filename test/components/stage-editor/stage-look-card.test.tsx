import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { StageLookCard } from "@components/stage-editor/stage-look-card";
import { StageEntityDefinition } from "@models/stage.types";
import { SHIPPED_JSON_DIR, hasShippedData, shippedTitle } from "@test-utils/shipped-data";
import { fireEvent, render } from "@testing-library/react";

it.skipIf(!hasShippedData)(shippedTitle("opening every stage look section leaves shipped data untouched"), () => {
  const dir = join(SHIPPED_JSON_DIR ?? "", "stage");
  const files = readdirSync(dir).filter((name) => name.endsWith(".stage.json"));
  expect(files.length).toBeGreaterThan(0);
  for (const name of files) {
    const definition: StageEntityDefinition = JSON.parse(readFileSync(join(dir, name), "utf8"));
    const look = definition.entity.look;
    const before = JSON.stringify(look);
    const onChange = vi.fn();
    const card = render(<StageLookCard loadSources={vi.fn()} look={look} onChange={onChange} />);
    if (look) {
      for (const label of ["Ground and steps", "Lighting", "Grass and water", "Dressing", "Torches and brazier"])
        fireEvent.click(card.getByText(label));
    }
    expect(onChange, name).not.toHaveBeenCalled();
    expect(JSON.stringify(look), name).toBe(before);
    card.unmount();
  }
}, 30000);
