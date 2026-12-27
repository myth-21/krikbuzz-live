import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from './AppError.js';

const getJwtSecret = () => {
  if (!env.jwtSecret) {
    throw new AppError('Server authentication is not configured (missing JWT_SECRET).', 500);
  }
  return env.jwtSecret;
};

export const signToken = (user) => {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
    },
    getJwtSecret(),
    {
      expiresIn: env.jwtExpiresIn,
    }
  );
};

export const verifyToken = (token) => {
  return jwt.verify(token, getJwtSecret());
};
