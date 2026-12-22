
"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

type DiagramStep = {
  label: string;
  description: string;
};

type LessonSection = {
  heading: string;
  explanation: string;
  example: string;
  keywords: string[];
  diagram: {
    title: string;
    steps: DiagramStep[];
  };
};

type LessonData = {
  title: string;
  introduction: string;
  sections: LessonSection[];
  summary: string;
  keyPoints: string[];
};

type QuizQuestion = {
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
};

type QuizData = {
  title: string;
  questions: QuizQuestion[];
};

type ApiResponse = {
  success?: boolean;
  answer?: string;
  lesson?: string;
  error?: string;
  lessonData?: LessonData;
  quiz?: QuizData;
};

const languages = [
  "English",
  "Telugu",
  "Hindi",
  "Tamil",
  "Kannada",
  "Malayalam",
];

const languageCodes: Record<string, string> = {
  English: "en-IN",
  Telugu: "te-IN",
  Hindi: "hi-IN",
  Tamil: "ta-IN",
  Kannada: "kn-IN",
  Malayalam: "ml-IN",
};

async function readResponse(response: Response): Promise<ApiResponse> {
  const data = await response.json();

  if (!response.ok || data.success === false) {
    throw new Error(data.error || "Something went wrong.");
  }

  return data;
}

function fallbackLessonData(topic: string, lesson: string): LessonData {
  return {
    title: topic,
    introduction: `Introduction to ${topic}`,
    sections: [
      {
        heading: topic,
        explanation: lesson,
        example: "Refer to the examples in the lesson.",
        keywords: [topic],
        diagram: {
          title: "Lesson Overview",
          steps: [
            {
              label: "Introduction",
              description: `Learn the basics of ${topic}.`,
            },
            {
              label: "Explanation",
              description: `Understand the main concepts of ${topic}.`,
            },
            {
              label: "Conclusion",
              description: `Revise the important points of ${topic}.`,
            },
          ],
        },
      },
    ],
    summary: lesson,
    keyPoints: [topic],
  };
}

function cleanSpeechText(text: string) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s*/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "")
    .replace(/[*_~>#|]/g, " ")
    .replace(/[\[\]{}]/g, " ")
    .replace(/[=+\/\\^]/g, " ")
    .replace(/[^\p{L}\p{N}\p{M}\s.,?!:;'"()\-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function speakText(
  text: string,
  language: string,
  onEnd?: () => void
) {
  if (!("speechSynthesis" in window)) {
    alert("Your browser does not support voice playback.");
    return;
  }

  window.speechSynthesis.cancel();

  const cleaned = cleanSpeechText(text);

  if (!cleaned) {
    alert("No readable content found.");
    onEnd?.();
    return;
  }

  const chunks: string[] = [];
  let remaining = cleaned;

  while (remaining.length > 0) {
    if (remaining.length <= 1800) {
      chunks.push(remaining);
      break;
    }

    let splitAt = remaining.lastIndexOf(". ", 1800);

    if (splitAt < 900) {
      splitAt = remaining.lastIndexOf(" ", 1800);
    }

    if (splitAt <= 0) splitAt = 1800;

    chunks.push(remaining.slice(0, splitAt + 1).trim());
    remaining = remaining.slice(splitAt + 1).trim();
  }

  function speakNext(index: number) {
    if (index >= chunks.length) {
      onEnd?.();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(chunks[index]);

    utterance.lang = languageCodes[language] || "en-IN";
    utterance.rate = 0.9;
    utterance.pitch = 1;

    utterance.onend = () => speakNext(index + 1);

    utterance.onerror = (event) => {
      if (
        event.error !== "canceled" &&
        event.error !== "interrupted"
      ) {
        console.error("Speech playback error:", event.error);
      }
      onEnd?.();
    };

    window.speechSynthesis.speak(utterance);
  }

  speakNext(0);
}

function HomeContent() {
  const searchParams = useSearchParams();

  const [topic, setTopic] = useState("");
  const [language, setLanguage] = useState("English");

  const [lesson, setLesson] = useState("");
  const [lessonData, setLessonData] = useState<LessonData | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [currentSection, setCurrentSection] = useState(0);
  const [currentStep, setCurrentStep] = useState(0);

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [doubtLoading, setDoubtLoading] = useState(false);

  const [quiz, setQuiz] = useState<QuizData | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);

  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<number, number>
  >({});

  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const requestRef = useRef(0);

  useEffect(() => {
    const queryTopic = searchParams.get("topic");

    if (queryTopic) {
      setTopic(queryTopic);
    }
  }, [searchParams]);

  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function stopLecture() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    setSpeaking(false);
  }

  function playSpeech(text: string) {
    setSpeaking(true);

    speakText(text, language, () => {
      setSpeaking(false);
    });
  }

  async function generateLesson(targetLanguage = language) {
    if (!topic.trim()) {
      setError("Please enter a topic first.");
      return;
    }

    const requestId = ++requestRef.current;

    setLoading(true);
    setError("");
    setLesson("");
    setLessonData(null);
    setCurrentSection(0);
    setCurrentStep(0);
    setQuiz(null);
    setSelectedAnswers({});
    setQuizSubmitted(false);
    setAnswer("");

    stopLecture();

    try {
      const response = await fetch("/api/lesson", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          topic: topic.trim(),
          mode: "lesson",
          language: targetLanguage,
        }),
      });

      const data = await readResponse(response);

      if (requestId !== requestRef.current) return;

      const generatedLesson = data.lesson || data.answer || "";

      if (!generatedLesson.trim()) {
        throw new Error("The AI did not generate lesson content.");
      }

      setLesson(generatedLesson);

      setLessonData(
        data.lessonData ||
          fallbackLessonData(topic.trim(), generatedLesson)
      );
    } catch (err) {
      if (requestId !== requestRef.current) return;

      setError(
        err instanceof Error
          ? err.message
          : "Lesson generation failed."
      );
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
      }
    }
  }

  async function generateQuiz(targetLanguage = language) {
    if (!topic.trim()) {
      setError("Please enter a topic first.");
      return;
    }

    setQuizLoading(true);
    setError("");
    setQuiz(null);
    setSelectedAnswers({});
    setQuizSubmitted(false);

    try {
      const response = await fetch("/api/lesson", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          topic: topic.trim(),
          mode: "quiz",
          language: targetLanguage,
        }),
      });

      const data = await readResponse(response);

      if (
        !data.quiz ||
        !Array.isArray(data.quiz.questions) ||
        data.quiz.questions.length === 0
      ) {
        throw new Error("The AI did not generate a valid quiz.");
      }

      const normalizedQuestions = data.quiz.questions.map((item) => {
        if (
          !item.question ||
          !Array.isArray(item.options) ||
          item.options.length !== 4 ||
          !Number.isInteger(Number(item.correctAnswer)) ||
          Number(item.correctAnswer) < 0 ||
          Number(item.correctAnswer) > 3
        ) {
          throw new Error("The AI returned an invalid quiz question.");
        }

        return {
          question: item.question,
          options: item.options,
          correctAnswer: Number(item.correctAnswer),
          explanation: item.explanation || "",
        };
      });

      setQuiz({
        title: data.quiz.title || "Practice Quiz",
        questions: normalizedQuestions,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Quiz generation failed."
      );
    } finally {
      setQuizLoading(false);
    }
  }

  async function sendQuestion() {
    if (!topic.trim()) {
      setError("Please enter a topic first.");
      return;
    }

    if (!question.trim()) {
      setError("Please enter your doubt.");
      return;
    }

    setDoubtLoading(true);
    setError("");
    setAnswer("");

    try {
      const response = await fetch("/api/lesson", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          topic: topic.trim(),
          question: question.trim(),
          mode: "doubt",
          language,
        }),
      });

      const data = await readResponse(response);

      setAnswer(data.answer || "No answer was generated.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to answer your doubt."
      );
    } finally {
      setDoubtLoading(false);
    }
  }

  function submitQuiz() {
    if (!quiz) return;

    if (
      Object.keys(selectedAnswers).length < quiz.questions.length
    ) {
      setError("Please answer all questions before submitting.");
      return;
    }

    setError("");
    setQuizSubmitted(true);
  }

  function getQuizScore() {
    if (!quiz) return 0;

    return quiz.questions.reduce(
      (score, item, index) =>
        score +
        (selectedAnswers[index] === item.correctAnswer ? 1 : 0),
      0
    );
  }

  async function handleLanguageChange(nextLanguage: string) {
    const hadLesson = Boolean(lesson);
    const hadQuiz = Boolean(quiz);

    setLanguage(nextLanguage);
    stopLecture();

    if (hadLesson) {
      await generateLesson(nextLanguage);
    }

    if (hadQuiz) {
      await generateQuiz(nextLanguage);
    }
  }

  function playLecture() {
    if (!lesson) return;

    if (speaking) {
      stopLecture();
      return;
    }

    playSpeech(lesson);
  }

  function speakCurrentSection() {
    const section = lessonData?.sections[currentSection];

    if (!section) return;

    const text = [
      section.heading,
      section.explanation,
      section.example,
    ].join(". ");

    playSpeech(text);
  }

  const activeSection = lessonData?.sections[currentSection];
  const activeSteps = activeSection?.diagram?.steps || [];
  const score = getQuizScore();

  return (
    <main className="min-h-screen bg-[#f4f6fc] text-slate-800">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-violet-700">
              DoodleClass
            </h1>
            <p className="text-xs text-slate-500">
              Your AI-powered smart classroom
            </p>
          </div>

          <div className="flex items-center gap-3">
            <label className="text-sm font-semibold text-slate-600">
              Language
            </label>

            <select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value)}
              className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-2 text-sm font-semibold outline-none focus:ring-2 focus:ring-violet-400"
            >
              {languages.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-8">
        <section className="mb-8 rounded-3xl bg-gradient-to-r from-violet-700 via-purple-600 to-blue-600 p-7 text-white shadow-xl">
          <div className="grid gap-6 md:grid-cols-2 md:items-center">
            <div>
              <span className="rounded-full bg-white/20 px-4 py-2 text-xs font-semibold">
                SMART LEARNING PLATFORM
              </span>

              <h2 className="mt-5 text-3xl font-black leading-tight md:text-4xl">
                Learn Smarter with Your AI Lecturer
              </h2>

              <p className="mt-3 max-w-lg text-sm leading-6 text-white/85">
                Generate detailed lessons, understand concepts
                through a Smart Whiteboard, practise quizzes
                and clear your doubts.
              </p>
            </div>

            <div className="rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur">
              <label className="mb-2 block text-sm font-semibold">
                Enter Your Study Topic
              </label>

              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") generateLesson();
                }}
                placeholder="Example: Data Structures - Linked List"
                className="w-full rounded-xl border border-white/30 bg-white px-4 py-3 text-sm text-slate-800 outline-none placeholder:text-slate-400"
              />

              <button
                onClick={() => generateLesson()}
                disabled={loading}
                className="mt-4 w-full rounded-xl bg-white px-5 py-3 font-bold text-violet-700 transition hover:bg-violet-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Generating Lesson..." : "Generate Full Lesson"}
              </button>
            </div>
          </div>
        </section>

        {error && (
          <div className="mb-6 flex items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p>{error}</p>
            <button onClick={() => setError("")} className="font-bold">
              ✕
            </button>
          </div>
        )}

        {loading && (
          <div className="mb-8 rounded-2xl border border-violet-100 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-violet-200 border-t-violet-700" />
            <h3 className="font-bold text-violet-700">
              Your AI Lecturer is preparing the lesson...
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              Creating explanations and Smart Whiteboard content.
              This may take a few minutes.
            </p>
          </div>
        )}

        {lessonData && (
          <>
            <section className="mb-8 grid gap-5 md:grid-cols-3">
              <div className="rounded-2xl border border-violet-100 bg-white p-5 shadow-sm md:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-violet-600">
                      AI Lecturer
                    </span>
                    <h2 className="mt-1 text-xl font-bold">
                      {lessonData.title}
                    </h2>
                  </div>

                  <button
                    onClick={playLecture}
                    className="rounded-xl bg-violet-100 px-4 py-2 text-sm font-bold text-violet-700 hover:bg-violet-200"
                  >
                    {speaking ? "Stop Lecture" : "▶ Play Lecture"}
                  </button>
                </div>

                <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-600">
                  {lessonData.introduction}
                </p>

                <div className="mt-5 flex flex-wrap gap-2">
                  <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
                    Lesson Generated
                  </span>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                    {lessonData.sections.length} Sections
                  </span>
                  <span className="rounded-full bg-purple-50 px-3 py-1 text-xs font-semibold text-purple-700">
                    {language}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
                <div className="text-3xl">🎓</div>
                <h3 className="mt-3 font-bold text-slate-800">
                  Your Learning Progress
                </h3>

                <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-violet-600 transition-all"
                    style={{
                      width: `${
                        ((currentSection + 1) /
                          lessonData.sections.length) *
                        100
                      }%`,
                    }}
                  />
                </div>

                <p className="mt-2 text-sm text-slate-500">
                  Section {currentSection + 1} of{" "}
                  {lessonData.sections.length}
                </p>

                <button
                  onClick={() => generateQuiz()}
                  disabled={quizLoading}
                  className="mt-5 w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {quizLoading ? "Preparing Quiz..." : "Start Practice Quiz"}
                </button>
              </div>
            </section>

            <section className="mb-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
                    Interactive Learning
                  </span>
                  <h2 className="mt-1 text-2xl font-black">
                    Smart Whiteboard
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Explore each lesson section and its visual steps.
                  </p>
                </div>

                <span className="rounded-full bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700">
                  {currentSection + 1} / {lessonData.sections.length}
                </span>
              </div>

              <div className="mb-6 flex gap-2 overflow-x-auto pb-2">
                {lessonData.sections.map((section, index) => (
                  <button
                    key={index}
                    onClick={() => {
                      setCurrentSection(index);
                      setCurrentStep(0);
                    }}
                    className={`shrink-0 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                      currentSection === index
                        ? "bg-violet-700 text-white shadow-md"
                        : "bg-slate-100 text-slate-600 hover:bg-violet-100"
                    }`}
                  >
                    {index + 1}. {section.heading}
                  </button>
                ))}
              </div>

              {activeSection && (
                <div className="grid gap-6 lg:grid-cols-5">
                  <div className="rounded-2xl bg-[#f8faff] p-5 lg:col-span-2">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-bold text-violet-800">
                        {activeSection.heading}
                      </h3>

                      <button
                        onClick={speakCurrentSection}
                        className="rounded-lg bg-violet-100 px-3 py-2 text-xs font-bold text-violet-700"
                      >
                        🔊 Listen
                      </button>
                    </div>

                    <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-600">
                      {activeSection.explanation}
                    </p>

                    <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <h4 className="text-sm font-bold text-amber-800">
                        💡 Practical Example
                      </h4>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-amber-900">
                        {activeSection.example}
                      </p>
                    </div>

                    {activeSection.keywords?.length > 0 && (
                      <div className="mt-5">
                        <h4 className="mb-2 text-sm font-bold">
                          Important Keywords
                        </h4>
                        <div className="flex flex-wrap gap-2">
                          {activeSection.keywords.map((word, index) => (
                            <span
                              key={index}
                              className="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-700"
                            >
                              {word}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border-2 border-dashed border-blue-200 bg-[#fafdff] p-5 lg:col-span-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
                          Visual Learning Board
                        </span>
                        <h3 className="mt-1 text-lg font-black text-slate-800">
                          {activeSection.diagram?.title || "Lesson Diagram"}
                        </h3>
                      </div>

                      <span className="text-3xl">🧠</span>
                    </div>

                    {activeSteps.length > 0 ? (
                      <>
                        <div className="mt-6 space-y-3">
                          {activeSteps.map((step, index) => (
                            <div key={index}>
                              <button
                                onClick={() => setCurrentStep(index)}
                                className={`w-full rounded-xl border p-4 text-left transition ${
                                  currentStep === index
                                    ? "border-violet-400 bg-violet-100 shadow-sm"
                                    : "border-slate-200 bg-white hover:border-blue-300"
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <span
                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-black ${
                                      currentStep === index
                                        ? "bg-violet-700 text-white"
                                        : "bg-blue-100 text-blue-700"
                                    }`}
                                  >
                                    {index + 1}
                                  </span>

                                  <span className="font-bold text-slate-800">
                                    {step.label}
                                  </span>
                                </div>

                                {currentStep === index && (
                                  <p className="mt-3 pl-12 text-sm leading-6 text-slate-600">
                                    {step.description}
                                  </p>
                                )}
                              </button>

                              {index < activeSteps.length - 1 && (
                                <div className="ml-8 h-4 border-l-2 border-dashed border-blue-300" />
                              )}
                            </div>
                          ))}
                        </div>

                        <div className="mt-6 flex items-center justify-between gap-3">
                          <button
                            onClick={() =>
                              setCurrentStep((value) =>
                                Math.max(0, value - 1)
                              )
                            }
                            disabled={currentStep === 0}
                            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold disabled:opacity-40"
                          >
                            ← Previous Step
                          </button>

                          <span className="text-xs text-slate-500">
                            Step {currentStep + 1} of {activeSteps.length}
                          </span>

                          <button
                            onClick={() =>
                              setCurrentStep((value) =>
                                Math.min(activeSteps.length - 1, value + 1)
                              )
                            }
                            disabled={currentStep >= activeSteps.length - 1}
                            className="rounded-xl bg-violet-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
                          >
                            Next Step →
                          </button>
                        </div>
                      </>
                    ) : (
                      <p className="mt-6 text-sm text-slate-500">
                        No diagram steps were generated for this section.
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-6 flex justify-between gap-3 border-t border-slate-100 pt-5">
                <button
                  onClick={() => {
                    setCurrentSection((value) => Math.max(0, value - 1));
                    setCurrentStep(0);
                  }}
                  disabled={currentSection === 0}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold disabled:opacity-40"
                >
                  ← Previous Section
                </button>

                <button
                  onClick={() => {
                    setCurrentSection((value) =>
                      Math.min(lessonData.sections.length - 1, value + 1)
                    );
                    setCurrentStep(0);
                  }}
                  disabled={currentSection >= lessonData.sections.length - 1}
                  className="rounded-xl bg-violet-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-40"
                >
                  Next Section →
                </button>
              </div>
            </section>

            <section className="mb-8 grid gap-5 md:grid-cols-2">
              <div className="rounded-2xl border border-green-100 bg-white p-6 shadow-sm">
                <h2 className="text-xl font-black text-green-700">
                  Exam Important Points
                </h2>

                <ul className="mt-4 space-y-3">
                  {lessonData.keyPoints?.map((point, index) => (
                    <li
                      key={index}
                      className="flex gap-3 text-sm leading-6 text-slate-600"
                    >
                      <span className="font-bold text-green-600">✓</span>
                      {point}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-amber-100 bg-white p-6 shadow-sm">
                <h2 className="text-xl font-black text-amber-700">
                  Lesson Summary
                </h2>

                <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-600">
                  {lessonData.summary}
                </p>
              </div>
            </section>

            <section className="mb-8 rounded-2xl border border-violet-100 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-black text-violet-800">
                    Complete Lecture Notes
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Read or listen to the full AI-generated lesson.
                  </p>
                </div>

                <button
                  onClick={playLecture}
                  className="rounded-xl bg-violet-100 px-4 py-2 text-sm font-bold text-violet-700 hover:bg-violet-200"
                >
                  {speaking ? "Stop Audio" : "▶ Listen to Full Notes"}
                </button>
              </div>

              <div className="mt-5 max-h-[650px] overflow-y-auto rounded-xl bg-slate-50 p-5">
                <p className="whitespace-pre-wrap text-sm leading-7 text-slate-700">
                  {lesson}
                </p>
              </div>
            </section>
          </>
        )}

        <section className="mb-8 rounded-3xl border border-blue-100 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
                Test Your Knowledge
              </span>
              <h2 className="mt-1 text-2xl font-black">Smart Quiz</h2>
              <p className="mt-1 text-sm text-slate-500">
                Test your understanding with AI-generated questions.
              </p>
            </div>

            <button
              onClick={() => generateQuiz()}
              disabled={quizLoading}
              className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {quizLoading
                ? "Generating..."
                : quiz
                  ? "Generate New Quiz"
                  : "Generate Quiz"}
            </button>
          </div>

          {quizLoading && (
            <p className="mt-6 text-center text-sm text-blue-600">
              Preparing your quiz questions...
            </p>
          )}

          {quiz && (
            <div className="mt-6">
              <h3 className="text-lg font-bold text-blue-800">
                {quiz.title}
              </h3>

              <div className="mt-5 space-y-6">
                {quiz.questions.map((item, index) => (
                  <div
                    key={index}
                    className="rounded-2xl border border-slate-200 p-5"
                  >
                    <p className="font-bold leading-7 text-slate-800">
                      {index + 1}. {item.question}
                    </p>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {item.options.map((option, optionIndex) => {
                        const selected =
                          selectedAnswers[index] === optionIndex;

                        const correct =
                          item.correctAnswer === optionIndex;

                        let style =
                          "border-slate-200 bg-white hover:border-blue-300";

                        if (quizSubmitted && correct) {
                          style =
                            "border-green-400 bg-green-50 text-green-800";
                        } else if (quizSubmitted && selected && !correct) {
                          style =
                            "border-red-400 bg-red-50 text-red-800";
                        } else if (selected) {
                          style = "border-blue-500 bg-blue-50 text-blue-800";
                        }

                        return (
                          <button
                            key={optionIndex}
                            disabled={quizSubmitted}
                            onClick={() =>
                              setSelectedAnswers((previous) => ({
                                ...previous,
                                [index]: optionIndex,
                              }))
                            }
                            className={`rounded-xl border p-4 text-left text-sm transition ${style}`}
                          >
                            <span className="mr-2 font-black">
                              {String.fromCharCode(65 + optionIndex)}.
                            </span>
                            {option}
                          </button>
                        );
                      })}
                    </div>

                    {quizSubmitted && (
                      <div className="mt-4 rounded-xl bg-blue-50 p-4">
                        <p
                          className={`text-sm font-bold ${
                            selectedAnswers[index] === item.correctAnswer
                              ? "text-green-700"
                              : "text-red-700"
                          }`}
                        >
                          {selectedAnswers[index] === item.correctAnswer
                            ? "Correct Answer!"
                            : "Incorrect Answer"}
                        </p>

                        <p className="mt-2 text-sm leading-6 text-slate-700">
                          {item.explanation}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {!quizSubmitted ? (
                <button
                  onClick={submitQuiz}
                  className="mt-6 w-full rounded-xl bg-violet-700 px-5 py-4 font-bold text-white hover:bg-violet-800"
                >
                  Submit Quiz
                </button>
              ) : (
                <div className="mt-6 rounded-2xl bg-gradient-to-r from-violet-700 to-blue-600 p-6 text-center text-white">
                  <h3 className="text-2xl font-black">Quiz Completed!</h3>

                  <p className="mt-3 text-4xl font-black">
                    {score} / {quiz.questions.length}
                  </p>

                  <p className="mt-2 text-sm text-white/85">
                    You answered {score} questions correctly.
                  </p>

                  <button
                    onClick={() => generateQuiz()}
                    className="mt-5 rounded-xl bg-white px-5 py-3 text-sm font-bold text-violet-700"
                  >
                    Try Another Quiz
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="mb-8 rounded-3xl border border-purple-100 bg-white p-6 shadow-sm">
          <span className="text-xs font-bold uppercase tracking-wider text-purple-600">
            AI Learning Assistant
          </span>

          <h2 className="mt-1 text-2xl font-black">Ask Your Doubts</h2>

          <p className="mt-2 text-sm text-slate-500">
            Ask any question related to your topic. Your AI lecturer
            will explain it step by step.
          </p>

          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Type your question here..."
            rows={4}
            className="mt-5 w-full resize-y rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
          />

          <button
            onClick={sendQuestion}
            disabled={doubtLoading}
            className="mt-4 rounded-xl bg-purple-700 px-6 py-3 text-sm font-bold text-white hover:bg-purple-800 disabled:opacity-50"
          >
            {doubtLoading ? "Finding Answer..." : "Ask AI Lecturer"}
          </button>

          {answer && (
            <div className="mt-6 rounded-2xl border border-purple-100 bg-purple-50 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-bold text-purple-800">
                  AI Lecturer's Answer
                </h3>

                <button
                  onClick={() => playSpeech(answer)}
                  className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-purple-700"
                >
                  🔊 Listen
                </button>
              </div>

              <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-700">
                {answer}
              </p>
            </div>
          )}
        </section>

        <footer className="border-t border-slate-200 py-8 text-center">
          <h3 className="font-black text-violet-700">DoodleClass</h3>
          <p className="mt-2 text-xs text-slate-500">
            Smart Learning. Visual Understanding. Better Education.
          </p>
        </footer>
      </div>
    </main>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f4f6fc]">
          <p className="font-semibold text-violet-700">
            Loading DoodleClass...
          </p>
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
