import { jest } from "@jest/globals";

process.env.DATABASE_MODE = "mock";
process.env.FRONTEND_URL = "http://localhost:5173";
process.env.NODE_ENV = "test";

const { createApp } = await import("../src/app.js");
const { mockRepository } = await import("../src/repositories/mockRepository.js");
const request = (await import("supertest")).default;

const app = createApp();

describe("MongoDB integration configuration", () => {
  test("Mongo mode is optional and mock mode remains the default", async () => {
    expect(process.env.DATABASE_MODE).toBe("mock");
    const { repository } = await import("../src/repositories/repository.js");
    expect(repository.health).toBeDefined();
  });
});

beforeEach(async () => {
  await mockRepository.reset();
});

describe("NEXU CloudScale API", () => {
  test("health endpoint reports a healthy mock database", async () => {
    const response = await request(app).get("/health");
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("healthy");
    expect(response.body.databaseMode).toBe("mock");
    expect(response.body.databaseConnected).toBe(true);
  });

  test("readiness endpoint reports database availability", async () => {
    const response = await request(app).get("/health/ready");
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ready");
    expect(response.body.databaseConnected).toBe(true);
  });

  test("lists events and supports filters", async () => {
    const response = await request(app).get("/api/events").query({ category: "music", city: "Mumbai" });
    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeGreaterThan(0);
    expect(response.body.data.every((event) => event.category === "Music")).toBe(true);
  });

  test("gets event details", async () => {
    const response = await request(app).get("/api/events/event-001");
    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe("event-001");
  });

  test("returns 404 for an invalid event", async () => {
    const response = await request(app).get("/api/events/does-not-exist");
    expect(response.status).toBe(404);
  });

  test("creates a booking successfully", async () => {
    const response = await request(app).post("/api/bookings").send({
      eventId: "event-001",
      customer: { name: "Test User", email: "test@example.com", phone: "9876543210" },
      seats: ["D1", "D2"]
    });
    expect(response.status).toBe(201);
    expect(response.body.data.seats).toEqual(["D1", "D2"]);
    expect(response.body.data.totalAmount).toBe(4998);
  });

  test("rejects a seat pre-booked in the seed data", async () => {
    const response = await request(app).post("/api/bookings").send({
      eventId: "event-001",
      customer: { name: "Test User", email: "test@example.com", phone: "9876543210" },
      seats: ["A2"]
    });
    expect(response.status).toBe(409);
  });

  test("rejects invalid email", async () => {
    const response = await request(app).post("/api/bookings").send({
      eventId: "event-001",
      customer: { name: "Test User", email: "bad-email", phone: "9876543210" },
      seats: ["A1"]
    });
    expect(response.status).toBe(400);
  });

  test("rejects invalid phone", async () => {
    const response = await request(app).post("/api/bookings").send({
      eventId: "event-001",
      customer: { name: "Test User", email: "test@example.com", phone: "123" },
      seats: ["A1"]
    });
    expect(response.status).toBe(400);
  });

  test("rejects missing seats", async () => {
    const response = await request(app).post("/api/bookings").send({
      eventId: "event-001",
      customer: { name: "Test User", email: "test@example.com", phone: "9876543210" },
      seats: []
    });
    expect(response.status).toBe(400);
  });

  test("rejects invalid seat number", async () => {
    const response = await request(app).post("/api/bookings").send({
      eventId: "event-001",
      customer: { name: "Test User", email: "test@example.com", phone: "9876543210" },
      seats: ["Z99"]
    });
    expect(response.status).toBe(400);
  });

  test("rejects duplicate seats in one request", async () => {
    const response = await request(app).post("/api/bookings").send({
      eventId: "event-001",
      customer: { name: "Test User", email: "test@example.com", phone: "9876543210" },
      seats: ["A1", "A1"]
    });
    expect(response.status).toBe(400);
  });

  test("rejects an already booked seat", async () => {
    await request(app).post("/api/bookings").send({
      eventId: "event-001",
      customer: { name: "First User", email: "first@example.com", phone: "9876543210" },
      seats: ["B2"]
    });
    const response = await request(app).post("/api/bookings").send({
      eventId: "event-001",
      customer: { name: "Second User", email: "second@example.com", phone: "9876543211" },
      seats: ["B2"]
    });
    expect(response.status).toBe(409);
  });

  test("looks up a booking", async () => {
    const created = await request(app).post("/api/bookings").send({
      eventId: "event-001",
      customer: { name: "Lookup User", email: "lookup@example.com", phone: "9876543212" },
      seats: ["D5"]
    });
    const response = await request(app).get(`/api/bookings/${created.body.data.id}`);
    expect(response.status).toBe(200);
    expect(response.body.data.customer.email).toBe("lookup@example.com");
  });

  test("rejects invalid booking status", async () => {
    const created = await request(app).post("/api/bookings").send({
      eventId: "event-001",
      customer: { name: "Status User", email: "status@example.com", phone: "9876543213" },
      seats: ["D4"]
    });
    const response = await request(app).patch(`/api/bookings/${created.body.data.id}/status`).send({ status: "UNKNOWN" });
    expect(response.status).toBe(400);
  });

  test("cancelling a booking releases its seats for reuse", async () => {
    const created = await request(app).post("/api/bookings").send({
      eventId: "event-001",
      customer: { name: "Cancelled User", email: "cancelled@example.com", phone: "9876543214" },
      seats: ["D6"]
    });
    expect(created.status).toBe(201);

    const cancelled = await request(app)
      .patch(`/api/bookings/${created.body.data.id}/status`)
      .send({ status: "CANCELLED" });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).toBe("CANCELLED");

    const reused = await request(app).post("/api/bookings").send({
      eventId: "event-001",
      customer: { name: "Next User", email: "next@example.com", phone: "9876543215" },
      seats: ["D6"]
    });
    expect(reused.status).toBe(201);
  });

  test("allows only one concurrent request to reserve the same seat", async () => {
    const payload = (name, email) => ({
      eventId: "event-001",
      customer: { name, email, phone: "9876543210" },
      seats: ["E5"]
    });
    const responses = await Promise.all([
      request(app).post("/api/bookings").send(payload("User One", "one@example.com")),
      request(app).post("/api/bookings").send(payload("User Two", "two@example.com"))
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
  });
});
