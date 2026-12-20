import { readFileSync, realpathSync } from "node:fs";
import { relative, isAbsolute, sep } from "node:path";
import { z } from "zod";
import { components, verdicts } from "../lib/verdict";
import type { Case } from "./cases";

const component = z.enum(components);
const pattern = z
  .string()
  .min(1)
  .refine((value) => {
    try {
      new RegExp(value, "i");
      return true;
    } catch {
      return false;
    }
  });
const regex = pattern.transform((value) => new RegExp(value, "i"));
const definition = z.strictObject({
  name: z.string().trim().min(1),
  feedback: z
    .string()
    .max(5000)
    .refine((text) => !!text.trim()),
  verdict: z.enum(verdicts),
  components: z.array(component),
  informal: z.boolean(),
  heldOut: z.boolean().optional(),
  conflict: z.boolean().optional(),
  tasks: z.array(pattern).optional(),
  questions: z.array(pattern).optional(),
  notes: z.array(pattern).optional(),
  superseded: z.array(pattern).optional(),
  forbidden: regex.optional(),
  schedule: regex.optional(),
  evidence: z
    .array(
      z.tuple([
        z.enum([
          "approvals",
          "edit_tasks",
          "clarifying_questions",
          "schedule_notes",
        ]),
        component,
        z.string().min(1),
      ]),
    )
    .optional(),
});

export function loadHoldout(path: string): Case[] {
  try {
    const file = realpathSync(path);
    const rel = relative(realpathSync(process.cwd()), file);
    if (!rel.startsWith(".." + sep) && !isAbsolute(rel)) throw Error();
    return z
      .array(definition)
      .min(1)
      .parse(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    throw Error(
      "Expected a readable, nonempty JSON array of valid cases outside the repository.",
    );
  }
}
