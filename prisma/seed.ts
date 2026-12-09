import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, QuestionCategory } from "../lib/generated/prisma/client";
import {
  EXPECTED_DISTRIBUTION,
  QUESTIONS,
  validateSeedContent,
  type QuestionCategoryName,
} from "./question-bank";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to seed the database.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

async function main(): Promise<void> {
  validateSeedContent();

  const quiz = await prisma.quiz.upsert({
    where: { slug: "pakistani-culture" },
    update: {
      title: "Pakistani Culture Quiz",
      description:
        "Twenty questions on Pakistani history, food, culture, places, languages, festivals and national symbols.",
      durationSeconds: 900,
      totalQuestions: 20,
      marksPerQuestion: 5,
      passingScore: 50,
      isActive: true,
    },
    create: {
      slug: "pakistani-culture",
      title: "Pakistani Culture Quiz",
      description:
        "Twenty questions on Pakistani history, food, culture, places, languages, festivals and national symbols.",
      durationSeconds: 900,
      totalQuestions: 20,
      marksPerQuestion: 5,
      passingScore: 50,
      isActive: true,
    },
  });

  for (const question of QUESTIONS) {
    const category = question.category as QuestionCategory;
    await prisma.question.upsert({
      where: { quizId_order: { quizId: quiz.id, order: question.order } },
      update: {
        questionText: question.questionText,
        category,
        options: question.options,
        correctAnswer: question.correctAnswer,
        explanation: question.explanation,
      },
      create: {
        quizId: quiz.id,
        order: question.order,
        questionText: question.questionText,
        category,
        options: question.options,
        correctAnswer: question.correctAnswer,
        explanation: question.explanation,
      },
    });
  }

  const [total, byCategory] = await Promise.all([
    prisma.question.count({ where: { quizId: quiz.id } }),
    prisma.question.groupBy({
      by: ["category"],
      where: { quizId: quiz.id },
      _count: { _all: true },
    }),
  ]);

  if (total !== 20) {
    throw new Error(`Expected 20 seeded questions, found ${total}.`);
  }

  for (const row of byCategory) {
    const expected = EXPECTED_DISTRIBUTION[row.category as QuestionCategoryName];
    if (row._count._all !== expected) {
      throw new Error(
        `Category ${row.category} expected ${expected}, found ${row._count._all}.`,
      );
    }
  }

  console.log(
    `Seeded quiz "${quiz.title}" with ${total} questions across ${byCategory.length} categories.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
