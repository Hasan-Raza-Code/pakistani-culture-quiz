import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";

const connectionString = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("TEST_DATABASE_URL is required for database-backed tests.");
}

export const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: 5000 }),
});

export async function resetSessions(): Promise<void> {
  await db.securityEvent.deleteMany();
  await db.quizAnswer.deleteMany();
  await db.quizSession.deleteMany();
}

export async function expireSession(sessionId: string): Promise<void> {
  // Keep the original 15 minute window intact while moving it into the past,
  // so time-taken clamps to 900 s and answers stay inside the deadline.
  const expiresAt = new Date(Date.now() - 60_000);
  const startedAt = new Date(expiresAt.getTime() - 900_000);

  await db.quizSession.update({
    where: { id: sessionId },
    data: { startedAt, expiresAt },
  });
  await db.quizAnswer.updateMany({
    where: { sessionId },
    data: { answeredAt: new Date(expiresAt.getTime() - 1_000) },
  });
}

export async function shortenSession(sessionId: string, seconds: number): Promise<void> {
  await db.quizSession.update({
    where: { id: sessionId },
    data: { expiresAt: new Date(Date.now() + seconds * 1000) },
  });
}

export async function latestSessionId(): Promise<string | null> {
  const row = await db.quizSession.findFirst({
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  return row?.id ?? null;
}

export async function correctAnswerByOrder(): Promise<Map<number, number>> {
  const quiz = await db.quiz.findFirst({
    where: { isActive: true },
    select: { id: true },
  });
  if (!quiz) throw new Error("No active quiz seeded.");

  const questions = await db.question.findMany({
    where: { quizId: quiz.id },
    orderBy: { order: "asc" },
    select: { order: true, correctAnswer: true },
  });

  return new Map(questions.map((q) => [q.order, q.correctAnswer]));
}

export async function countSessionRows(sessionId: string): Promise<{
  answers: number;
  events: number;
}> {
  const [answers, events] = await Promise.all([
    db.quizAnswer.count({ where: { sessionId } }),
    db.securityEvent.count({ where: { sessionId } }),
  ]);
  return { answers, events };
}
