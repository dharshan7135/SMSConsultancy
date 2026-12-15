const { z } = require('zod');

const loginSchema = z.object({
  email: z.string().trim().min(3, 'Valid Employee ID or Staff Email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters'),
});

module.exports = {
  loginSchema,
  changePasswordSchema,
};
