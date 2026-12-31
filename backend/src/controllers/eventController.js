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

export async function createEvent(req, res, next) {
  try {
    const event = await eventService.create(req.body);
    res.status(201).json({ success: true, data: event });
  } catch (error) { next(error); }
}

export async function updateEvent(req, res, next) {
  try {
    const event = await eventService.update(req.params.id, req.body);
    res.json({ success: true, data: event });
  } catch (error) { next(error); }
}

export async function deleteEvent(req, res, next) {
  try {
    await eventService.remove(req.params.id);
    res.status(204).send();
  } catch (error) { next(error); }
}

export async function uploadBanner(req, res, next) {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: "Banner file is required" });
    const event = await eventService.uploadBanner(req.params.id, req.file);
    res.json({ success: true, data: event });
  } catch (error) { next(error); }
}
