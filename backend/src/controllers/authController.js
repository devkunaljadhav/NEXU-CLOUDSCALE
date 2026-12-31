import { authService } from "../services/authService.js";

export async function register(req, res, next) {
  try { res.status(201).json({ success: true, data: await authService.register(req.body) }); }
  catch (error) { next(error); }
}

export async function login(req, res, next) {
  try { res.json({ success: true, data: await authService.login(req.body) }); }
  catch (error) { next(error); }
}

export async function me(req, res, next) {
  try { res.json({ success: true, data: await authService.me(req.user.sub) }); }
  catch (error) { next(error); }
}

export async function refresh(req, res, next) {
  try { res.json({ success: true, data: await authService.refresh(req.body.refreshToken) }); }
  catch (error) { next(error); }
}

export async function logout(req, res, next) {
  try { await authService.logout(req.body.refreshToken); res.json({ success: true, message: "Logged out" }); }
  catch (error) { next(error); }
}
