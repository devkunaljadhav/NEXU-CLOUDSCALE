import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { events } from "../src/data/events.js";

const prisma = new PrismaClient();

async function main() {
  for (const event of events) {
    await prisma.event.upsert({
      where: { id: event.id },
      update: {},
      create: {
        id: event.id,
        title: event.name,
        description: event.description,
        category: event.category,
        city: event.city,
        venue: event.venue,
        eventDate: new Date(`${event.date}T${event.time}:00.000Z`),
        totalSeats: event.totalSeats,
        availableSeats: event.totalSeats,
        price: event.ticketPrice,
        bannerUrl: event.imageUrl,
        status: "PUBLISHED"
      }
    });
  }

  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    await prisma.user.upsert({
      where: { email: process.env.ADMIN_EMAIL.toLowerCase() },
      update: {},
      create: {
        name: "Administrator",
        email: process.env.ADMIN_EMAIL.toLowerCase(),
        passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12),
        role: "ADMIN"
      }
    });
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
