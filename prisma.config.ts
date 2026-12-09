import "dotenv/config";
import { defineConfig } from "prisma/config";

// prisma generate reads this config but does not connect to the database.
// Use a safe placeholder so installs/builds on platforms like Vercel do not
// fail when DATABASE_URL is not injected into the install step.
const databaseUrl =
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/postgres?schema=public";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: databaseUrl,
  },
});
