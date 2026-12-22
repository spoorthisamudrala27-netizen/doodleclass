
import { NextRequest, NextResponse } from "next/server";

type Mode = "lesson" | "quiz" | "doubt";

const OLLAMA_URL = "http://127.0.0.1:11434/api/generate";
const MODEL = "qwen2.5:3b";

// ========================================
// LANGUAGE CONFIGURATION
// ========================================

const languageNames: Record<string, string> = {
  English: "English",
  Telugu: "Telugu (తెలుగు)",
  Hindi: "Hindi (हिन्दी)",
  Tamil: "Tamil (தமிழ்)",
  Kannada: "Kannada (ಕನ್ನಡ)",
  Malayalam: "Malayalam (മലയാളം)",
};

const languageRules: Record<string, string> = {
  English: `
Write entirely in English.
Use correct grammar and simple sentences.
`,

  Telugu: `
Write entirely in natural Telugu using తెలుగు script.
Do not write Kannada, Hindi, Tamil or Malayalam.
Do not translate Telugu into Kannada.
Use English only for necessary technical terms and programming keywords.
`,

  Hindi: `
Write entirely in natural Hindi using देवनागरी script.
Do not write Telugu, Kannada, Tamil or Malayalam.
Use English only for necessary technical terms and programming keywords.
`,

  Tamil: `
Write entirely in natural Tamil using தமிழ் script.
Do not write Telugu, Kannada, Hindi or Malayalam.
Use English only for necessary technical terms and programming keywords.
`,

  Kannada: `
Write entirely in natural Kannada using ಕನ್ನಡ script.
Do not write Telugu, Hindi, Tamil or Malayalam.
Use English only for necessary technical terms and programming keywords.
`,

  Malayalam: `
Write entirely in natural Malayalam using മലയാളം script.
Do not write Telugu, Kannada, Hindi or Tamil.
Use English only for necessary technical terms and programming keywords.
`,
};

// ========================================
// LOCALIZED LABELS
// ========================================

const localizedLabels: Record<string, any> = {
  English: {
    introduction: "Introduction",
    step: "Learning Step",
    summary: "Lesson Summary",
  },
  Telugu: {
    introduction: "పరిచయం",
    step: "అభ్యాస దశ",
    summary: "పాఠం సారాంశం",
  },
  Hindi: {
    introduction: "परिचय",
    step: "सीखने का चरण",
    summary: "पाठ का सारांश",
  },
  Tamil: {
    introduction: "அறிமுகம்",
    step: "கற்றல் படி",
    summary: "பாடச் சுருக்கம்",
  },
  Kannada: {
    introduction: "ಪರಿಚಯ",
    step: "ಕಲಿಕೆಯ ಹಂತ",
    summary: "ಪಾಠದ ಸಾರಾಂಶ",
  },
  Malayalam: {
    introduction: "ആമുഖം",
    step: "പഠന ഘട്ടം",
    summary: "പാഠത്തിന്റെ സംഗ്രഹം",
  },
};

// ========================================
// SCRIPT VALIDATION
// ========================================

const scriptPatterns: Record<string, RegExp> = {
  Telugu: /[\u0C00-\u0C7F]/,
  Hindi: /[\u0900-\u097F]/,
  Tamil: /[\u0B80-\u0BFF]/,
  Kannada: /[\u0C80-\u0CFF]/,
  Malayalam: /[\u0D00-\u0D7F]/,
};

const otherScriptPatterns: Record<string, RegExp[]> = {
  Telugu: [
    /[\u0900-\u097F]/,
    /[\u0B80-\u0BFF]/,
    /[\u0C80-\u0CFF]/,
    /[\u0D00-\u0D7F]/,
  ],
  Hindi: [
    /[\u0B80-\u0BFF]/,
    /[\u0C00-\u0CFF]/,
    /[\u0D00-\u0D7F]/,
  ],
  Tamil: [
    /[\u0900-\u097F]/,
    /[\u0C00-\u0CFF]/,
    /[\u0D00-\u0D7F]/,
  ],
  Kannada: [
    /[\u0900-\u097F]/,
    /[\u0B80-\u0BFF]/,
    /[\u0D00-\u0D7F]/,
  ],
  Malayalam: [
    /[\u0900-\u097F]/,
    /[\u0B80-\u0BFF]/,
    /[\u0C00-\u0CFF]/,
  ],
};

function validateLanguage(text: string, language: string) {
  if (language === "English") return true;

  const expected = scriptPatterns[language];

  if (!expected || !expected.test(text)) return false;

  const otherScripts = otherScriptPatterns[language] || [];

  return !otherScripts.some((pattern) => pattern.test(text));
}

// ========================================
// OLLAMA REQUEST
// ========================================

async function generateAIResponse(
  prompt: string,
  format?: "json"
): Promise<string> {
  const response = await fetch(OLLAMA_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      prompt,
      stream: false,
      ...(format ? { format } : {}),
      options: {
        temperature: format === "json" ? 0.1 : 0.4,
        num_predict: format === "json" ? 6000 : 4096,
        top_p: 0.8,
      },
    }),
    signal: AbortSignal.timeout(240000),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Ollama error (${response.status}): ${errorText}`
    );
  }

  const data = await response.json();

  if (!data.response || typeof data.response !== "string") {
    throw new Error("AI returned an empty response.");
  }

  return data.response.trim();
}

// ========================================
// LESSON PROMPT
// ========================================

function buildLessonPrompt(topic: string, language: string) {
  return `
You are an expert engineering college professor.

Prepare complete and detailed study notes about:

TOPIC: ${topic}

SELECTED LANGUAGE: ${languageNames[language]}

LANGUAGE INSTRUCTIONS:
${languageRules[language]}

Explain these topics wherever relevant:

1. Introduction
2. Definition
3. Basic concepts
4. Important components
5. Working principle
6. Types and classifications
7. Detailed explanation
8. Algorithms and formulas
9. Programming examples
10. Code explanation
11. Sample output
12. Advantages
13. Disadvantages
14. Real-world applications
15. Practical examples
16. Important exam points
17. Conclusion

IMPORTANT:
- Explain every concept clearly.
- Use student-friendly language.
- Include examples.
- Use headings and subheadings.
- Do not provide only short notes.
- Do not mix Indian languages.
- Follow the selected language strictly.

Return normal readable text.
Do not return JSON.
`;
}

// ========================================
// QUIZ PROMPT
// ========================================

function buildQuizPrompt(
  topic: string,
  language: string,
  count: number,
  batch: number
) {
  return `
You are an expert multilingual engineering professor.

Create exactly ${count} MCQ questions.

TOPIC: ${topic}

SELECTED LANGUAGE: ${languageNames[language]}

BATCH: ${batch} of 2

MANDATORY LANGUAGE RULES:
${languageRules[language]}

ALL THESE MUST BE IN THE SELECTED LANGUAGE:
1. Quiz title
2. Every question
3. Every answer option
4. Every explanation

Do not use English sentences when another language is selected.
Do not mix Telugu and Kannada.
Do not use another Indian language.
Technical words and programming keywords may remain in English.

QUIZ REQUIREMENTS:
- Exactly ${count} questions.
- Four options per question.
- Only one correct answer.
- Include easy, medium and difficult questions.
- Every question needs an explanation.
- correctAnswer must be a number from 0 to 3.

ANSWER INDEX:
0 = First option
1 = Second option
2 = Third option
3 = Fourth option

Return ONLY valid JSON.

Required structure:

{
  "title": "Quiz title",
  "questions": [
    {
      "question": "Question",
      "options": [
        "Option one",
        "Option two",
        "Option three",
        "Option four"
      ],
      "correctAnswer": 0,
      "explanation": "Explanation"
    }
  ]
}

FINAL INSTRUCTIONS:
- Return exactly ${count} questions.
- Use ${languageNames[language]}.
- Return JSON only.
- Do not include Markdown.
- Do not write anything outside the JSON.
`;
}

// ========================================
// DOUBT PROMPT
// ========================================

function buildDoubtPrompt(
  topic: string,
  question: string,
  language: string
) {
  return `
You are an experienced engineering college professor.

TOPIC: ${topic}

STUDENT QUESTION: ${question}

SELECTED LANGUAGE: ${languageNames[language]}

LANGUAGE RULES:
${languageRules[language]}

Explain using:

1. Direct answer
2. Definition
3. Detailed explanation
4. Step-by-step working
5. Practical example
6. Formula or code where relevant
7. Conclusion

Use simple student-friendly language.
Explain properly.
`;
}

// ========================================
// JSON PARSER
// ========================================

function parseJSON(text: string): any {
  const cleaned = text
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    throw new Error("The AI did not return valid JSON.");
  }

  try {
    return JSON.parse(cleaned.substring(start, end + 1));
  } catch {
    throw new Error("The AI returned incomplete JSON.");
  }
}

// ========================================
// NORMALIZE ANSWER
// ========================================

function normalizeAnswer(answer: any, options: string[]): number {
  if (
    typeof answer === "number" &&
    Number.isInteger(answer) &&
    answer >= 0 &&
    answer <= 3
  ) {
    return answer;
  }

  const value = String(answer ?? "").trim();

  if (/^[0-3]$/.test(value)) {
    return Number(value);
  }

  const letter = value.match(/^([A-D])(?:[).:\s]|$)/i);

  if (letter) {
    return letter[1].toUpperCase().charCodeAt(0) - 65;
  }

  const index = options.findIndex(
    (option) => option.toLowerCase() === value.toLowerCase()
  );

  if (index !== -1) return index;

  throw new Error("Invalid correct answer from AI.");
}

// ========================================
// VALIDATE QUIZ
// ========================================

function createQuizBatch(data: any, expectedCount: number) {
  if (
    !data ||
    !Array.isArray(data.questions) ||
    data.questions.length !== expectedCount
  ) {
    throw new Error(
      `AI must generate exactly ${expectedCount} questions.`
    );
  }

  const questions = data.questions.map(
    (item: any, index: number) => {
      if (
        !item ||
        typeof item.question !== "string" ||
        !item.question.trim() ||
        !Array.isArray(item.options) ||
        item.options.length !== 4
      ) {
        throw new Error(
          `Invalid question format at question ${index + 1}.`
        );
      }

      const options = item.options.map((option: any) =>
        String(option).trim()
      );

      if (options.some((option: string) => !option)) {
        throw new Error(
          `Empty option in question ${index + 1}.`
        );
      }

      const explanation = String(
        item.explanation || ""
      ).trim();

      if (!explanation) {
        throw new Error(
          `Missing explanation in question ${index + 1}.`
        );
      }

      return {
        question: item.question.trim(),
        options,
        correctAnswer: normalizeAnswer(
          item.correctAnswer ?? item.answer,
          options
        ),
        explanation,
      };
    }
  );

  return {
    title: String(data.title || "AI Quiz"),
    questions,
  };
}

// ========================================
// GENERATE QUIZ WITH RETRY
// ========================================

async function generateQuizWithRetry(
  topic: string,
  language: string
) {
  const allQuestions: any[] = [];
  let quizTitle = "";

  const batches = [5, 5];

  for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
    const count = batches[batchIndex];

    let batchQuiz: any = null;
    let lastError = "";

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const prompt = buildQuizPrompt(
          topic,
          language,
          count,
          batchIndex + 1
        );

        const response = await generateAIResponse(
          prompt,
          "json"
        );

        const parsed = parseJSON(response);

        const result = createQuizBatch(parsed, count);

        const titleAndQuestions = [
          result.title,
          ...result.questions.map((q: any) =>
            [
              q.question,
              ...q.options,
              q.explanation,
            ].join(" ")
          ),
        ].join(" ");

        if (!validateLanguage(titleAndQuestions, language)) {
          throw new Error(
            `AI generated content in the wrong language. Selected: ${language}.`
          );
        }

        batchQuiz = result;
        break;

      } catch (error) {
        lastError =
          error instanceof Error
            ? error.message
            : "Quiz generation failed.";

        console.error(
          `Batch ${batchIndex + 1}, attempt ${attempt}:`,
          lastError
        );
      }
    }

    if (!batchQuiz) {
      throw new Error(
        `Quiz batch ${batchIndex + 1} failed: ${lastError}`
      );
    }

    if (!quizTitle) {
      quizTitle = batchQuiz.title;
    }

    allQuestions.push(...batchQuiz.questions);
  }

  if (allQuestions.length !== 10) {
    throw new Error("Could not generate all 10 questions.");
  }

  return {
    title: quizTitle,
    questions: allQuestions,
  };
}

// ========================================
// SMART WHITEBOARD DATA
// ========================================

function createLessonData(
  topic: string,
  lesson: string,
  language: string
) {
  const labels =
    localizedLabels[language] ||
    localizedLabels.English;

  const lines = lesson
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const sections: any[] = [];

  let currentHeading = labels.introduction;
  let currentContent: string[] = [];

  function saveSection() {
    const explanation = currentContent.join("\n").trim();

    if (!explanation) return;

    sections.push({
      heading: currentHeading,
      explanation,
      example: "",
      keywords: [topic],
      diagram: {
        title: currentHeading,
        steps: [
          {
            label: `${labels.step} 1`,
            description: explanation.slice(0, 350),
          },
          {
            label: `${labels.step} 2`,
            description: topic,
          },
        ],
      },
    });
  }

  for (const line of lines) {
    const isHeading =
      /^#{1,6}\s/.test(line) ||
      /^\d+[\.\)]\s/.test(line) ||
      /^[A-Z][A-Z\s:-]{3,}$/.test(line);

    if (isHeading && currentContent.length > 0) {
      saveSection();
      currentContent = [];
      currentHeading = line.replace(/^#{1,6}\s*/, "");
    } else if (isHeading) {
      currentHeading = line.replace(/^#{1,6}\s*/, "");
    } else {
      currentContent.push(line);
    }
  }

  saveSection();

  if (sections.length === 0) {
    const chunks = lesson
      .split(/\n\s*\n/)
      .map((part) => part.trim())
      .filter(Boolean);

    chunks.forEach((chunk, index) => {
      sections.push({
        heading: `${labels.step} ${index + 1}`,
        explanation: chunk,
        example: "",
        keywords: [topic],
        diagram: {
          title: topic,
          steps: [
            {
              label: labels.step,
              description: chunk.slice(0, 350),
            },
          ],
        },
      });
    });
  }

  return {
    title: topic,
    introduction: sections[0]?.explanation || topic,
    sections,
    summary: lesson.slice(-1200),
    keyPoints: sections.slice(0, 8).map(
      (section) => section.heading
    ),
  };
}

// ========================================
// MAIN POST API
// ========================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const {
      mode,
      topic,
      language = "English",
      question = "",
    } = body;

    if (!["lesson", "quiz", "doubt"].includes(mode)) {
      return NextResponse.json(
        { success: false, error: "Invalid mode." },
        { status: 400 }
      );
    }

    if (typeof topic !== "string" || !topic.trim()) {
      return NextResponse.json(
        { success: false, error: "Please enter a study topic." },
        { status: 400 }
      );
    }

    if (!languageNames[language]) {
      return NextResponse.json(
        { success: false, error: "Please select a supported language." },
        { status: 400 }
      );
    }

    const cleanTopic = topic.trim();

    // LESSON MODE

    if (mode === "lesson") {
      let lesson = "";
      let validLanguage = false;

      for (let attempt = 1; attempt <= 2; attempt++) {
        let prompt = buildLessonPrompt(cleanTopic, language);

        if (attempt === 2) {
          prompt += `
RETRY: Write the entire lesson in ${languageNames[language]}.
Do not use another Indian language.
`;
        }

        lesson = await generateAIResponse(prompt);

        if (validateLanguage(lesson, language)) {
          validLanguage = true;
          break;
        }
      }

      if (!validLanguage) {
        throw new Error(
          `Could not generate the lesson in ${languageNames[language]}.`
        );
      }

      const lessonData = createLessonData(
        cleanTopic,
        lesson,
        language
      );

      return NextResponse.json({
        success: true,
        mode: "lesson",
        topic: cleanTopic,
        language,
        lesson,
        answer: lesson,
        lessonData,
      });
    }

    // QUIZ MODE

    if (mode === "quiz") {
      const quiz = await generateQuizWithRetry(
        cleanTopic,
        language
      );

      return NextResponse.json({
        success: true,
        mode: "quiz",
        topic: cleanTopic,
        language,
        quiz,
      });
    }

    // DOUBT MODE

    if (mode === "doubt") {
      if (
        typeof question !== "string" ||
        !question.trim()
      ) {
        return NextResponse.json(
          { success: false, error: "Please enter your doubt." },
          { status: 400 }
        );
      }

      let answer = await generateAIResponse(
        buildDoubtPrompt(
          cleanTopic,
          question.trim(),
          language
        )
      );

      if (!validateLanguage(answer, language)) {
        answer = await generateAIResponse(
          buildDoubtPrompt(
            cleanTopic,
            question.trim(),
            language
          ) +
          `
Rewrite the complete answer in ${languageNames[language]}.
Do not mix other Indian languages.
`
        );
      }

      if (!validateLanguage(answer, language)) {
        throw new Error(
          `Could not generate the answer in ${languageNames[language]}.`
        );
      }

      return NextResponse.json({
        success: true,
        mode: "doubt",
        topic: cleanTopic,
        language,
        answer,
      });
    }

    return NextResponse.json(
      { success: false, error: "Unable to process request." },
      { status: 400 }
    );

  } catch (error) {
    console.error("DoodleClass API Error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Something went wrong. Please try again.",
      },
      { status: 500 }
    );
  }
}



