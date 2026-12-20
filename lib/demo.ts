export const example =
  "Opening se logo animation hata do, ₹999 offer end card pe daalo, aur reel thodi premium lagni chahiye.";
export const limit = 5000;
export type Brief = {
  edit_tasks: { task: string; source_quote: string }[];
  clarifying_questions: {
    question: string;
    conflict: boolean;
    source_quote: string;
  }[];
};
export const demo: Brief = {
  edit_tasks: [
    {
      task: "Remove the logo animation from the opening.",
      source_quote: "Opening se logo animation hata do",
    },
    {
      task: "Add the ₹999 offer to the end card.",
      source_quote: "₹999 offer end card pe daalo",
    },
  ],
  clarifying_questions: [
    {
      conflict: false,
      question: "What would make this reel feel more premium to you?",
      source_quote: "reel thodi premium lagni chahiye.",
    },
  ],
};

export const samples: { name: string; feedback: string; brief: Brief }[] = [
  { name: "Launch reel", feedback: example, brief: demo },
  {
    name: "Product teaser",
    feedback:
      "Trim the intro at 00:03. Keep the voiceover. Remove the voiceover.",
    brief: {
      edit_tasks: [
        {
          task: "Trim the intro at 00:03.",
          source_quote: "Trim the intro at 00:03.",
        },
      ],
      clarifying_questions: [
        {
          question: "Should we keep or remove the voiceover?",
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
      edit_tasks: [
        {
          task: "Don’t change the music.",
          source_quote: "Don’t change the music.",
        },
        {
          task: "Show ₹1,299 at 00:07.",
          source_quote: "Show ₹1,299 at 00:07.",
        },
      ],
      clarifying_questions: [
        {
          question: "What would you like viewers to take away from the ending?",
          conflict: false,
          source_quote: "Make the ending stronger.",
        },
      ],
    },
  },
];
export type Draft = {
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
export function replyFor(brief: Brief) {
  const tasks = brief.edit_tasks.map((x) => "• " + x.task.trim());
  const questions = brief.clarifying_questions.map(
    (x) => "• " + x.question.trim(),
  );
  return [
    "Hi! Thanks for the feedback.",
    tasks.length
      ? "Here’s what I’ve noted for the edit:\n" + tasks.join("\n")
      : "",
    questions.length
      ? "Could you clarify the following?\n" + questions.join("\n")
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
