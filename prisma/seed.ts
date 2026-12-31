import { Prisma, PrismaClient } from "@prisma/client";
import { DEFAULT_BASEPLATE_SCENE } from "../src/lib/default-scene";
import { hashPassword } from "../src/lib/password";

const prisma = new PrismaClient();

async function main() {
  const demoPassword = process.env.DEMO_USER_PASSWORD ?? "builder-demo-123";
  const demo = await prisma.user.upsert({
    where: { usernameKey: "builder" },
    update: {},
    create: {
      username: "Builder",
      usernameKey: "builder",
      passwordHash: hashPassword(demoPassword),
      status: "OFFLINE",
    },
  });

  const existing = await prisma.game.findFirst({
    where: { ownerId: demo.id, title: "Baseplate" },
  });

  if (existing) {
    console.log("Demo user and Baseplate already exist:", existing.id);
    return;
  }

  const game = await prisma.game.create({
    data: {
      ownerId: demo.id,
      title: "Baseplate",
      description: "Simple gray grid baseplate with a spawn location.",
      thumbnailUrl: "/assets/baseplate-thumb.jpg",
      isPublished: true,
    },
  });

  const version = await prisma.gameVersion.create({
    data: {
      gameId: game.id,
      label: "publish",
      sceneData: DEFAULT_BASEPLATE_SCENE as unknown as Prisma.InputJsonValue,
    },
  });

  await prisma.game.update({
    where: { id: game.id },
    data: { currentVersionId: version.id },
  });

  console.log("Seeded demo user:", demo.username, "and Baseplate game:", game.id);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
