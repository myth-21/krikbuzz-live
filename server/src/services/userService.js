import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

export const getUserAccount = (user) => ({
  user: user.toPublicJSON(),
});

export const updateUserProfile = async (userId, { name }) => {
  // Whitelist strictly `name` — users can never change their own email or role.
  const updatedUser = await User.findByIdAndUpdate(
    userId,
    { $set: { name } },
    { returnDocument: 'after', runValidators: true }
  );

  if (!updatedUser) {
    throw new AppError('Account not found.', 404);
  }

  return {
    message: 'Profile updated successfully.',
    user: updatedUser.toPublicJSON(),
  };
};

export const changeUserPassword = async (userId, { currentPassword, newPassword }) => {
  const user = await User.findById(userId).select('+password');
  if (!user) {
    throw new AppError('Account not found.', 404);
  }

  const isCurrentPasswordValid = await user.comparePassword(currentPassword);
  if (!isCurrentPasswordValid) {
    throw new AppError('Current password is incorrect.', 401);
  }

  // Assigning triggers the User schema pre('save') bcrypt hashing hook (12 salt rounds).
  user.password = newPassword;
  await user.save();

  return {
    message: 'Password updated successfully.',
  };
};
