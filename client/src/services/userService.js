import api from './api.js';

export const fetchAccountDetails = async () => {
  const { data } = await api.get('/users/me');
  return data;
};

export const updateProfileName = async ({ name }) => {
  const { data } = await api.patch('/users/me', { name });
  return data;
};

export const changePassword = async ({ currentPassword, newPassword, confirmPassword }) => {
  const { data } = await api.patch('/users/me/password', {
    currentPassword,
    newPassword,
    confirmPassword,
  });
  return data;
};
