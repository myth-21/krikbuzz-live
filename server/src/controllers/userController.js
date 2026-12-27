import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  validatePasswordChangeInput,
  validateProfileUpdateInput,
} from '../utils/validators.js';
import {
  changeUserPassword,
  getUserAccount,
  updateUserProfile,
} from '../services/userService.js';

export const getAccount = asyncHandler(async (req, res) => {
  res.status(200).json(getUserAccount(req.user));
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { valid, errors, data } = validateProfileUpdateInput(req.body);
  if (!valid) {
    throw new AppError(errors.join(' '), 400);
  }

  const result = await updateUserProfile(req.user._id, data);
  res.status(200).json(result);
});

export const updatePassword = asyncHandler(async (req, res) => {
  const { valid, errors, data } = validatePasswordChangeInput(req.body);
  if (!valid) {
    throw new AppError(errors.join(' '), 400);
  }

  const result = await changeUserPassword(req.user._id, data);
  res.status(200).json(result);
});
