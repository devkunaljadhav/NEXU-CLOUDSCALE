import mongoose from "mongoose";
import { env } from "./env.js";
import { MongoEvent } from "../models/MongoEvent.js";
import { MongoBooking } from "../models/MongoBooking.js";
import { SeatReservation } from "../models/SeatReservation.js";
import { events as seedEvents } from "../data/events.js";

export async function connectDatabase() {
  if (!env.isMongoMode) return;
  if (!env.mongoUri) {
    throw new Error("MONGODB_URI is required when DATABASE_MODE=mongodb");
  }

  await mongoose.connect(env.mongoUri, {
    serverSelectionTimeoutMS: 10000
  });
  await Promise.all([
    MongoEvent.syncIndexes(),
    MongoBooking.syncIndexes(),
    SeatReservation.syncIndexes()
  ]);

  await Promise.all(
    seedEvents.map((event) =>
      MongoEvent.updateOne(
        { id: event.id },
        { $setOnInsert: event },
        { upsert: true }
      )
    )
  );
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}

export function getDatabaseHealth() {
  const connected = mongoose.connection.readyState === 1;
  return {
    databaseMode: env.databaseMode,
    databaseConnected: connected
  };
}
