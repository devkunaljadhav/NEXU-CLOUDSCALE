import api from "./client";

export const getEvents = (params) => api.get("/events", { params });
export const getEvent = (id) => api.get(`/events/${id}`);
