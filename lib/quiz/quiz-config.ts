import "server-only";
import { prisma } from "@/lib/db";

export type ActiveQuiz = {
  id: string;
  title: string;
  description: string;
  durationSeconds: number;
  totalQuestions: number;
  marksPerQuestion: number;
  passingScore: number;
};

export async function getActiveQuiz(): Promise<ActiveQuiz | null> {
  return prisma.quiz.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      title: true,
      description: true,
      durationSeconds: true,
      totalQuestions: true,
      marksPerQuestion: true,
      passingScore: true,
    },
  });
}

export async function getQuizQuestions(quizId: string) {
  return prisma.question.findMany({
    where: { quizId },
    orderBy: { order: "asc" },
    select: {
      id: true,
      order: true,
      category: true,
      questionText: true,
      options: true,
    },
  });
}

export async function getSavedAnswers(
  sessionId: string,
): Promise<Record<string, number>> {
  const rows = await prisma.quizAnswer.findMany({
    where: { sessionId, selectedOption: { not: null } },
    select: { questionId: true, selectedOption: true },
    orderBy: { answeredAt: "asc" },
  });

  const answers: Record<string, number> = {};
  for (const row of rows) {
    if (row.selectedOption !== null) {
      answers[row.questionId] = row.selectedOption;
    }
  }
  return answers;
}
