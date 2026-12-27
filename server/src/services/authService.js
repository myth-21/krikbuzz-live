import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { ROLES } from '../utils/constants.js';
import { signToken } from '../utils/jwt.js';

const buildAuthResponse = (user) => ({
  token: signToken(user),
  user: user.toPublicJSON(),
});

export const registerUser = async ({ name, email, password }) => {
  const existingUser = await User.findOne({ email }).lean();
  if (existingUser) {
    throw new AppError('An account with this email already exists.', 409);
  }

  // Always enforce the default `fan` role regardless of any client-supplied fields
  const user = await User.create({
    name,
    email,
    password,
    role: ROLES.FAN,
  });

  return buildAuthResponse(user);
};

export const loginUser = async ({ email, password }) => {
  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password.', 401);
  }

  return buildAuthResponse(user);
};
