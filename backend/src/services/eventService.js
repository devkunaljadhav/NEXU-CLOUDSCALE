import { repository } from "../repositories/repository.js";
import { ApiError } from "../utils/ApiError.js";

export const eventService = {
  list(filters) {
    return repository.listEvents(filters);
  },
  getById(id) {
    return repository.getEvent(id);
  },
  create(payload) {
    if (typeof repository.createEvent !== "function") {
      return Promise.reject(new Error("Event creation requires PostgreSQL mode"));
    }
    return repository.createEvent(payload);
  },
  update(id, payload) {
    if (typeof repository.updateEvent !== "function") {
      return Promise.reject(new Error("Event updates require PostgreSQL mode"));
    }
    return repository.updateEvent(id, payload);
  },
  remove(id) {
    if (typeof repository.deleteEvent !== "function") {
      return Promise.reject(new Error("Event deletion requires PostgreSQL mode"));
    }
    return repository.deleteEvent(id);
  },
  async uploadBanner(id, file) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
      throw new ApiError(400, "Banner must be JPEG, PNG, or WebP");
    }
    if (typeof repository.updateEvent !== "function") {
      throw new ApiError(501, "Banner upload requires PostgreSQL mode");
    }
    await repository.getEvent(id);
    const { uploadBanner } = await import("../utils/storage.js");
    const bannerUrl = await uploadBanner(id, file);
    return repository.updateEvent(id, { bannerUrl });
  }
};
