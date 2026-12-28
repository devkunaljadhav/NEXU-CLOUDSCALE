import { repository } from "../repositories/repository.js";

export const eventService = {
  list(filters) {
    return repository.listEvents(filters);
  },
  getById(id) {
    return repository.getEvent(id);
  }
};
