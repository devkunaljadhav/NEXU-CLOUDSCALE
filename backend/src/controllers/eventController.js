import { eventService } from "../services/eventService.js";

export async function listEvents(req, res, next) {
  try {
    const events = await eventService.list(req.query);
    res.json({ success: true, data: events });
  } catch (error) {
    next(error);
  }
}

export async function getEvent(req, res, next) {
  try {
    const event = await eventService.getById(req.params.id);
    res.json({ success: true, data: event });
  } catch (error) {
    next(error);
  }
}
