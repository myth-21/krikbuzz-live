import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateLoginInput, validateSignupInput } from '../utils/validators.js';
import { loginUser, registerUser } from '../services/authService.js';

export const signup = asyncHandler(async (req, res) => {
  const { valid, errors, data } = validateSignupInput(req.body);
  if (!valid) {
    throw new AppError(errors.join(' '), 400);
  }

  const result = await registerUser(data);
  res.status(201).json(result);
});

export const login = asyncHandler(async (req, res) => {
  const { valid, errors, data } = validateLoginInput(req.body);
  if (!valid) {
    throw new AppError(errors.join(' '), 400);
  }

  const result = await loginUser(data);
  res.status(200).json(result);
});

export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    user: req.user.toPublicJSON(),
  });
});

export const getAdminCheck = asyncHandler(async (req, res) => {
  res.status(200).json({
    message: 'Admin access granted.',
    user: req.user.toPublicJSON(),
  });
});
