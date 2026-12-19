import { cases, assess } from "./cases";
import { generate } from "../lib/gemini";
async function run() {
  if (!process.env.GEMINI_API_KEY) throw Error("Set GEMINI_API_KEY first");
  for (const c of cases) {
    try {
      const result = await generate(c[1]);
      console.log(
        c[0],
        result.edit_tasks.map((x) => x.task),
        result.clarifying_questions.map((x) => x.question),
      );
      assess(c, result);
    } catch (e) {
      console.error(c[0], e instanceof Error ? e.message : "Failed");
      process.exitCode = 1;
    }
  }
}
void run();
