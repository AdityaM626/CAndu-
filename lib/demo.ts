export const example =
  "Opening se logo animation hata do, ₹999 offer end card pe daalo, aur reel thodi premium lagni chahiye.";
export const limit = 5000;
export type Brief = import("./gemini").BriefResult;
export const demo: Brief = {
  verdict: "changes_requested",
  approvals: [],
  schedule_notes: [],
  edit_tasks: [
    {
      component: "creative",
      task: "Remove the logo animation from the opening.",
      source_quote: "Opening se logo animation hata do",
    },
    {
      component: "creative",
      task: "Add the ₹999 offer to the end card.",
      source_quote: "₹999 offer end card pe daalo",
    },
  ],
  clarifying_questions: [
    {
      component: "creative",
      conflict: false,
      question: "What would make this reel feel more premium to you?",
      source_quote: "reel thodi premium lagni chahiye.",
    },
  ],
};

export const samples: { name: string; feedback: string; brief: Brief }[] = [
  {
    name: "Explicit approval",
    feedback: "Approved 👍",
    brief: {
      verdict: "approved",
      approvals: [
        {
          component: "whole_post",
          source_quote: "Approved 👍",
          informal: false,
        },
      ],
      edit_tasks: [],
      schedule_notes: [],
      clarifying_questions: [],
    },
  },
  { name: "Launch reel", feedback: example, brief: demo },
  {
    name: "Product teaser",
    feedback:
      "Trim the intro at 00:03. Keep the voiceover. Remove the voiceover.",
    brief: {
      verdict: "changes_requested",
      approvals: [],
      schedule_notes: [],
      edit_tasks: [
        {
          component: "creative",
          task: "Trim the intro at 00:03.",
          source_quote: "Trim the intro at 00:03.",
        },
      ],
      clarifying_questions: [
        {
          question: "Should we keep or remove the voiceover?",
          component: "creative",
          conflict: true,
          source_quote: "Keep the voiceover. Remove the voiceover.",
        },
      ],
    },
  },
  {
    name: "Summer campaign",
    feedback:
      "Don’t change the music. Show ₹1,299 at 00:07. Make the ending stronger.",
    brief: {
      verdict: "changes_requested",
      approvals: [],
      schedule_notes: [],
      edit_tasks: [
        {
          component: "creative",
          task: "Don’t change the music.",
          source_quote: "Don’t change the music.",
        },
        {
          component: "creative",
          task: "Show ₹1,299 at 00:07.",
          source_quote: "Show ₹1,299 at 00:07.",
        },
      ],
      clarifying_questions: [
        {
          question: "What would you like viewers to take away from the ending?",
          component: "creative",
          conflict: false,
          source_quote: "Make the ending stronger.",
        },
      ],
    },
  },
  {
    name: "Cover image",
    feedback: "Replace the cover photo.",
    brief: {
      verdict: "changes_requested",
      approvals: [],
      edit_tasks: [
        {
          task: "Replace the cover photo.",
          component: "creative",
          source_quote: "Replace the cover photo.",
        },
      ],
      schedule_notes: [],
      clarifying_questions: [],
    },
  },
  {
    name: "Emoji approval",
    feedback: "👍",
    brief: {
      verdict: "approved",
      approvals: [
        { component: "whole_post", source_quote: "👍", informal: true },
      ],
      edit_tasks: [],
      schedule_notes: [],
      clarifying_questions: [],
    },
  },
  {
    name: "Soft approval",
    feedback: "Looks good",
    brief: {
      verdict: "approved",
      approvals: [
        { component: "whole_post", source_quote: "Looks good", informal: true },
      ],
      edit_tasks: [],
      schedule_notes: [],
      clarifying_questions: [],
    },
  },
  {
    name: "Festival post",
    feedback:
      "Looks good 👍 bas caption thoda chhota karo. Sir ne bola logo bada karo but mujhe lagta hai theek hai. Friday ko post mat karna, festival hai. Baaki approved.",
    brief: {
      verdict: "approved_with_changes",
      approvals: [
        {
          component: "whole_post",
          source_quote: "Baaki approved",
          informal: false,
        },
      ],
      edit_tasks: [
        {
          component: "caption",
          task: "Shorten the caption.",
          source_quote: "caption thoda chhota karo",
        },
      ],
      schedule_notes: [
        {
          note: "Do not post on Friday.",
          source_quote: "Friday ko post mat karna",
        },
      ],
      clarifying_questions: [
        {
          component: "creative",
          question: "Should we enlarge the logo or keep its current size?",
          conflict: true,
          source_quote:
            "Sir ne bola logo bada karo but mujhe lagta hai theek hai.",
        },
      ],
    },
  },
  {
    name: "Pending review",
    feedback: "Theek hai, sir se pooch ke batata hoon",
    brief: {
      verdict: "unclear",
      approvals: [],
      edit_tasks: [],
      schedule_notes: [],
      clarifying_questions: [
        {
          component: "whole_post",
          question:
            "Can you confirm approval after checking with your manager?",
          conflict: false,
          source_quote: "sir se pooch ke batata hoon",
        },
      ],
    },
  },
  {
    name: "Unrelated",
    feedback: "Thanks for lunch yesterday!",
    brief: {
      verdict: "none",
      approvals: [],
      edit_tasks: [],
      schedule_notes: [],
      clarifying_questions: [],
    },
  },
];
export type ImportInfo = {
  source: "WhatsApp export" | "Gmail";
  client: string;
  time?: string;
};
export type Draft = {
  clientName?: string;
  caption?: string;
  creative?: import("./creative").Creative;
  replacesId?: string;
  generation?: { model: string; prompt_version: string };
  imported?: ImportInfo;
  unread?: boolean;
  mail?: import("./gmail").Origin;
  sent?: boolean;
  id?: string;
  asset: string;
  feedback: string;
  live: boolean;
  brief?: Brief;
  done: boolean[];
  reply?: string;
};
export function replyFor(brief: Brief, asset = "") {
  if (brief.verdict === "none") return "";
  if (brief.verdict === "approved" && !brief.schedule_notes.length) {
    if (brief.approvals.some((a) => a.informal))
      return (
        "Thanks! Confirming we’re going live with " +
        (asset.trim() || "the post") +
        " and its caption as sent."
      );
    return "Thanks for confirming your approval.";
  }
  const tasks = brief.edit_tasks.map((x) => "• " + x.task.trim());
  const questions = brief.clarifying_questions.map(
    (x) => "• " + x.question.trim(),
  );
  return [
    "Hi! Thanks for the feedback.",
    tasks.length
      ? "Here’s what I’ve noted for the edit:\n" + tasks.join("\n")
      : "",
    ...brief.schedule_notes.map((n) => "• " + n.note),
    questions.length
      ? "Could you clarify the following?\n" + questions.join("\n")
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
